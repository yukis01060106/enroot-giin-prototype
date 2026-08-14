/**
 * カレンダーの予定編集・削除と、相談記録の人物への紐付けの検証。
 *
 * どちらも「作れるのに直せない／繋げない」行き止まりだった箇所。
 *   - 予定は一度登録すると編集も削除もできず、時間を間違えたら入れ直すしかなかった
 *   - 相談記録に人物を紐付ける手段が無く、人物詳細の「関連する相談」は
 *     サンプルの1件を除いて恒久的に空だった
 *
 * 使い方:
 *   npm run build && npm run verify:calendar-records
 */

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const projectRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(projectRoot, "out");
const STORAGE_KEY = "enroot-app-storage";

const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".ttf": "font/ttf",
  ".woff2": "font/woff2",
};

const server = createServer(async (req, res) => {
  const urlPath = decodeURIComponent(req.url.split("?")[0]);
  const candidates = urlPath.endsWith("/")
    ? [path.join(outDir, urlPath, "index.html")]
    : [path.join(outDir, urlPath), path.join(outDir, `${urlPath}.html`), path.join(outDir, urlPath, "index.html")];
  for (const file of candidates) {
    try {
      const body = await readFile(file);
      res.writeHead(200, { "content-type": mime[path.extname(file)] ?? "application/octet-stream" });
      res.end(body);
      return;
    } catch {
      // 次の候補へ
    }
  }
  res.writeHead(404).end("not found");
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

const failures = [];
const fail = (msg) => {
  failures.push(msg);
  console.log(`  ✗ ${msg}`);
};
const pass = (msg) => console.log(`  ✓ ${msg}`);

const browser = await chromium.launch();
const today = new Date();
const at = (h, m) => new Date(today.getFullYear(), today.getMonth(), today.getDate(), h, m).toISOString();

async function newSession(stateOverrides = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 900 } });
  await context.addInitScript(
    ({ key, s }) => {
      if (window.localStorage.getItem("enroot-verify-seeded")) return;
      window.localStorage.setItem("enroot-verify-seeded", "1");
      window.localStorage.setItem(key, JSON.stringify({ state: s, version: 1 }));
    },
    {
      key: STORAGE_KEY,
      s: {
        onboardingComplete: true,
        hasOpenedHome: true,
        isAuthenticated: true,
        sessionStartedAt: new Date().toISOString(),
        privacyNoticeAcknowledged: true,
        ...stateOverrides,
      },
    }
  );
  const page = await context.newPage();
  page.on("pageerror", (err) => fail(`画面でエラーが出ている: ${err.message}`));
  return { context, page };
}

const readState = (page) =>
  page.evaluate((key) => JSON.parse(window.localStorage.getItem(key) ?? "{}")?.state ?? {}, STORAGE_KEY);

const emptyBusinessData = {
  dataSeeded: true,
  persons: [],
  records: [],
  schedules: [],
  todos: [],
  expenses: [],
  postDrafts: [],
  residents: [],
};

console.log(`\nカレンダーの編集・削除と相談の紐付けの検証 (${origin})\n`);

// ===========================================================================
// 1. 予定の編集
// ===========================================================================
console.log("1. 予定の編集");
{
  const { context, page } = await newSession({
    ...emptyBusinessData,
    schedules: [{ id: "s_edit", title: "編集前の会議", location: "旧会場", startAt: at(10, 0), endAt: at(11, 0) }],
  });
  await page.goto(`${origin}/calendar/`, { waitUntil: "networkidle" });

  await page.getByRole("button", { name: "編集前の会議 を編集" }).click();
  await page.waitForTimeout(300);

  // 現在値がフォームに入っていること
  const titleField = page.getByPlaceholder("予定名");
  if ((await titleField.inputValue()) !== "編集前の会議") {
    fail("編集を開いても現在のタイトルが入っていない");
  } else {
    pass("編集を開くと現在の内容が入っている");
  }

  await titleField.fill("編集後の会議");
  await page.getByPlaceholder("場所（任意）").fill("新会場");
  await page.locator('input[type="time"]').first().fill("14:00");
  await page.getByRole("button", { name: "保存" }).click();
  await page.waitForTimeout(500);

  const schedules = (await readState(page)).schedules ?? [];
  if (schedules.length !== 1) fail(`編集したのに予定が増減している（${schedules.length}件）`);
  const edited = schedules[0];
  if (edited?.title !== "編集後の会議") fail(`タイトルが編集されていない（${edited?.title}）`);
  else if (edited?.location !== "新会場") fail(`場所が編集されていない（${edited?.location}）`);
  else if (new Date(edited.startAt).getHours() !== 14) fail("開始時刻が編集されていない");
  else pass("タイトル・場所・時刻を編集できる");

  // 編集で日付が動いていないこと
  if (new Date(edited.startAt).getDate() !== today.getDate()) {
    fail("編集しただけで予定の日付が動いている");
  } else {
    pass("編集しても日付は動かない");
  }

  await context.close();
}

// ===========================================================================
// 2. 予定の削除（二段確認）
// ===========================================================================
console.log("\n2. 予定の削除");
{
  const { context, page } = await newSession({
    ...emptyBusinessData,
    schedules: [{ id: "s_del", title: "消す予定", startAt: at(9, 0), endAt: at(10, 0) }],
  });
  await page.goto(`${origin}/calendar/`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "消す予定 を編集" }).click();

  // 1回押しただけでは消えない
  await page.getByRole("button", { name: "削除", exact: true }).click();
  await page.waitForTimeout(300);
  if (((await readState(page)).schedules ?? []).length === 0) {
    fail("「削除」を1回押しただけで消えている（押し間違いで予定が飛ぶ）");
  } else {
    pass("「削除」を1回押しただけでは消えない");
  }

  await page.getByRole("button", { name: "本当に削除する" }).click();
  await page.waitForTimeout(500);
  if (((await readState(page)).schedules ?? []).length !== 0) fail("確認しても予定が削除されない");
  else pass("確認すると予定を削除できる");

  await page.reload({ waitUntil: "networkidle" });
  if (((await readState(page)).schedules ?? []).length !== 0) fail("削除した予定が再読み込みで復活している");
  else pass("削除した予定は再読み込み後も消えたまま");

  await context.close();
}

// ===========================================================================
// 3. 投票日・公示日の予定も編集・削除できる
// ===========================================================================
console.log("\n3. 投票日・公示日の予定");
{
  const { context, page } = await newSession({
    ...emptyBusinessData,
    schedules: [
      { id: "s_vote", title: "市議会議員選挙 投票日", startAt: at(8, 0), scheduleType: "election_day" },
    ],
  });
  await page.goto(`${origin}/calendar/`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /投票日 を編集/ }).click();
  await page.waitForTimeout(300);

  // 通常の予定へ戻せること（間違えて投票日にしてしまった場合の救済）
  await page.getByRole("button", { name: "通常の予定" }).click();
  await page.getByRole("button", { name: "保存" }).click();
  await page.waitForTimeout(500);

  const schedule = ((await readState(page)).schedules ?? [])[0];
  if (schedule?.scheduleType) {
    fail(`投票日から通常の予定へ戻せない（${schedule.scheduleType}）`);
  } else {
    pass("投票日の予定を通常の予定へ戻せる");
  }

  await context.close();
}

// ===========================================================================
// 3.5. 日をまたぐ予定
// ===========================================================================
console.log("\n3.5. 日をまたぐ予定");
{
  /*
   * 23:30開始・翌01:00終了のような予定は会議作成から実際に入る。
   * 終了を同じ日のHH:MMとして大小比較していたため、その予定を開くと保存が
   * 押せず、タイトルの打ち直しすらできなかった。
   */
  const { context, page } = await newSession({
    ...emptyBusinessData,
    schedules: [
      {
        id: "s_night",
        title: "深夜の打ち合わせ",
        startAt: at(23, 30),
        endAt: new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1, 1, 0).toISOString(),
      },
    ],
  });
  await page.goto(`${origin}/calendar/`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "深夜の打ち合わせ を編集" }).click();
  await page.waitForTimeout(300);

  const saveButton = page.getByRole("button", { name: "保存" });
  if (!(await saveButton.isEnabled())) {
    fail("日をまたぐ予定を開くと保存できない（タイトルの直しすらできない）");
  } else {
    pass("日をまたぐ予定でも保存できる");
  }

  await page.getByPlaceholder("予定名").fill("深夜の打ち合わせ（改）");
  await saveButton.click();
  await page.waitForTimeout(500);

  const schedule = ((await readState(page)).schedules ?? [])[0];
  const durationMin = (new Date(schedule.endAt) - new Date(schedule.startAt)) / 60000;
  if (schedule?.title !== "深夜の打ち合わせ（改）") fail("日をまたぐ予定のタイトルを編集できない");
  else if (durationMin !== 90) fail(`保存し直したら長さが変わった（${durationMin}分。90分のはず）`);
  else pass("日をまたぐ予定を編集しても長さが縮まない");

  await context.close();
}

// ===========================================================================
// 4. 記録を人物に紐付ける（記録フローから）
// ===========================================================================
console.log("\n4. 記録フローから人物に紐付ける");
{
  const { context, page } = await newSession({
    ...emptyBusinessData,
    persons: [
      { id: "p_test", name: "紐付け 太郎", tags: [], createdAt: new Date().toISOString() },
      { id: "p_other", name: "別の 花子", tags: [], createdAt: new Date().toISOString() },
    ],
  });
  await page.goto(`${origin}/record/`, { waitUntil: "networkidle" });
  await page.getByPlaceholder("今日あったことを書いてください").fill("紐付けテストの相談内容");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "次へ" }).click();
  await page.waitForTimeout(300);

  const picker = page.getByText("関連する人物（任意）");
  if (!(await picker.isVisible().catch(() => false))) {
    fail("分類確認の画面に「関連する人物」の選択が無い");
  } else {
    await page.getByRole("button", { name: "紐付け 太郎" }).click();
    await page.getByRole("button", { name: "この内容で保存する" }).click();
    await page.waitForTimeout(600);

    const record = ((await readState(page)).records ?? [])[0];
    if (record?.relatedPersonId !== "p_test") {
      fail(`記録に人物が紐付いていない（${record?.relatedPersonId}）`);
    } else {
      pass("記録するその場で人物を紐付けられる");
    }
  }

  // 人物詳細の「関連する相談」に出ること
  await page.goto(`${origin}/contacts/?id=p_test`, { waitUntil: "networkidle" });
  await page.waitForTimeout(400);
  if (!(await page.getByText("紐付けテストの相談内容").first().isVisible().catch(() => false))) {
    fail("紐付けた相談が人物詳細の「関連する相談」に出ていない");
  } else {
    pass("紐付けた相談が人物詳細に出る");
  }

  // 別の人物には出ないこと
  await page.goto(`${origin}/contacts/?id=p_other`, { waitUntil: "networkidle" });
  await page.waitForTimeout(400);
  if (await page.getByText("紐付けテストの相談内容").first().isVisible().catch(() => false)) {
    fail("紐付けていない人物の詳細にも相談が出ている");
  } else {
    pass("紐付けていない人物には出ない");
  }

  await context.close();
}

// ===========================================================================
// 5. 人物詳細から相談を追加する／紐付けを外す
// ===========================================================================
console.log("\n5. 人物詳細から相談を追加する");
{
  const { context, page } = await newSession({
    ...emptyBusinessData,
    persons: [{ id: "p_add", name: "追加先 次郎", tags: [], createdAt: new Date().toISOString() }],
  });
  await page.goto(`${origin}/contacts/?id=p_add`, { waitUntil: "networkidle" });

  await page.getByRole("button", { name: "相談を追加" }).click();
  await page.getByLabel("相談の内容").fill("人物詳細から足した相談");
  await page.getByRole("button", { name: "保存" }).click();
  await page.waitForTimeout(600);

  const record = ((await readState(page)).records ?? [])[0];
  if (record?.relatedPersonId !== "p_add") {
    fail("人物詳細から追加した相談が、その人物に紐付いていない");
  } else if (!record.categories?.includes("consultation")) {
    fail("人物詳細から追加した記録が相談メモとして分類されていない");
  } else {
    pass("人物詳細から相談を追加できる");
  }

  if (!(await page.getByText("人物詳細から足した相談").first().isVisible().catch(() => false))) {
    fail("追加した相談がその場で一覧に出ていない");
  } else {
    pass("追加した相談がその場で一覧に出る");
  }

  // 紐付けを外す操作は確認をはさむこと（小さなアイコンの誤タップで消えないように）
  await page.getByRole("button", { name: "この人物との紐付けを外す" }).click();
  await page.waitForTimeout(300);
  if (((await readState(page)).records ?? [])[0]?.relatedPersonId !== "p_add") {
    fail("アイコンを1回押しただけで紐付けが外れる（誤タップで消える）");
  } else {
    pass("アイコンを1回押しただけでは紐付けは外れない");
  }

  await page.getByRole("button", { name: "外す", exact: true }).click();
  await page.waitForTimeout(500);
  const after = ((await readState(page)).records ?? [])[0];
  if (after?.relatedPersonId) fail("確認しても紐付けを外せない");
  else pass("確認すると紐付けを外せる");

  // 記録そのものは残っていること（外す＝消すではない）
  if (((await readState(page)).records ?? []).length !== 1) {
    fail("紐付けを外したら記録ごと消えている");
  } else {
    pass("紐付けを外しても記録自体は残る");
  }

  await context.close();
}

await browser.close();
server.close();

if (failures.length > 0) {
  console.error(`\nカレンダー編集・相談紐付けの不備: ${failures.length}件\n`);
  process.exit(1);
}
console.log("\n予定の編集・削除と、相談の人物への紐付けはすべて期待どおり\n");
