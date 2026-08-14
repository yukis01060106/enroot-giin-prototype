/**
 * メモ機能・ToDoの内容欄・カレンダーの5表示切替の検証。
 *
 *   - ToDoは「タイトル」と「内容」を分けて持つ。一覧に出るのはタイトルだけで、
 *     内容は開いたときに残っている必要がある
 *   - メモは一覧（/memo）とカレンダーのどちらから書いても同じ1件で、
 *     日付で結び付く
 *   - カレンダーは1日・3日・週・月・年の5通りで、時間軸のビューでは
 *     空いている枠を押した時刻から予定を作れる
 *
 * 使い方:
 *   npm run build && npm run verify:memo-views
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
const ymd = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

async function newSession(stateOverrides = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 900 } });
  await context.addInitScript(
    ({ key, s }) => {
      if (window.localStorage.getItem("enroot-verify-seeded")) return;
      window.localStorage.setItem("enroot-verify-seeded", "1");
      window.localStorage.setItem(key, JSON.stringify({ state: s, version: 2 }));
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
  memos: [],
  expenses: [],
  postDrafts: [],
  residents: [],
};

console.log(`\nメモ・ToDoの内容欄・カレンダー5表示の検証 (${origin})\n`);

// ===========================================================================
// 1. ToDoのタイトルと内容
// ===========================================================================
console.log("1. ToDoのタイトルと内容");
{
  const { context, page } = await newSession(emptyBusinessData);
  await page.goto(`${origin}/todo/`, { waitUntil: "networkidle" });

  await page.getByRole("button", { name: "やることを追加する" }).click();
  await page.getByPlaceholder("タイトル").fill("道路課に連絡する");
  await page.getByPlaceholder("内容（任意）").fill("有明町の街灯。担当は佐藤さん。\n前回は2週間かかった。");
  await page.getByRole("button", { name: "保存" }).click();
  await page.waitForTimeout(400);

  const todo = ((await readState(page)).todos ?? [])[0];
  if (todo?.title !== "道路課に連絡する") fail(`タイトルが保存されていない（${todo?.title}）`);
  else if (!todo?.description?.includes("佐藤さん")) fail("内容が保存されていない");
  else pass("タイトルと内容を分けて保存できる");

  // 一覧に出るのはタイトルだけ
  const listText = await page.locator("main, body").innerText();
  if (listText.includes("前回は2週間かかった")) fail("一覧に内容まで出ている（タイトルだけのはず）");
  else if (!listText.includes("道路課に連絡する")) fail("一覧にタイトルが出ていない");
  else pass("一覧にはタイトルだけが出る");

  // 開き直すと内容が入っている
  await page.getByText("道路課に連絡する").click();
  await page.waitForTimeout(300);
  const body = await page.getByPlaceholder("内容（任意）").inputValue();
  if (!body.includes("佐藤さん")) fail("開き直すと内容が消えている");
  else pass("開き直すと内容が入っている");

  // 内容は任意（空でも保存できる）
  await page.getByPlaceholder("内容（任意）").fill("");
  await page.getByRole("button", { name: "保存" }).click();
  await page.waitForTimeout(400);
  const cleared = ((await readState(page)).todos ?? [])[0];
  if (cleared?.description) fail("内容を空にしても消えない");
  else if (cleared?.title !== "道路課に連絡する") fail("内容を空にしたらタイトルまで変わった");
  else pass("内容は任意（空にできる）");

  await context.close();
}

// ===========================================================================
// 2. メモ一覧からの登録
// ===========================================================================
console.log("\n2. メモ一覧からの登録");
{
  const { context, page } = await newSession(emptyBusinessData);
  await page.goto(`${origin}/memo/`, { waitUntil: "networkidle" });

  await page.getByRole("button", { name: "メモを書く" }).click();
  await page.getByPlaceholder("聞いた話、気づいたこと").fill("公民館の空調の件\n夏場に使えないと相談があった。");
  await page.getByRole("button", { name: "保存" }).click();
  await page.waitForTimeout(400);

  const memos = (await readState(page)).memos ?? [];
  if (memos.length !== 1) fail(`メモが保存されていない（${memos.length}件）`);
  else if (memos[0].date !== ymd(today)) fail(`日付が今日になっていない（${memos[0].date}）`);
  else pass("一覧画面からメモを登録できる");

  const listText = await page.locator("body").innerText();
  if (!listText.includes("公民館の空調の件")) fail("登録したメモが一覧に出ない");
  else pass("登録したメモが一覧に出る");

  await page.reload({ waitUntil: "networkidle" });
  if (!(await page.locator("body").innerText()).includes("公民館の空調の件")) {
    fail("再読み込みでメモが消えている");
  } else {
    pass("メモは再読み込み後も残る");
  }

  // 編集と削除
  await page.getByText("公民館の空調の件").click();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "削除", exact: true }).click();
  await page.waitForTimeout(200);
  if (((await readState(page)).memos ?? []).length === 0) {
    fail("「削除」を1回押しただけで消えている");
  } else {
    pass("「削除」を1回押しただけでは消えない");
  }
  await page.getByRole("button", { name: "本当に削除する" }).click();
  await page.waitForTimeout(400);
  if (((await readState(page)).memos ?? []).length !== 0) fail("確認してもメモを削除できない");
  else pass("確認するとメモを削除できる");

  await context.close();
}

// ===========================================================================
// 3. カレンダーの5表示切替
// ===========================================================================
console.log("\n3. カレンダーの5表示切替");
{
  const { context, page } = await newSession({
    ...emptyBusinessData,
    schedules: [{ id: "s_view", title: "本会議", location: "議会棟", startAt: at(10, 0), endAt: at(11, 0) }],
  });
  await page.goto(`${origin}/calendar/`, { waitUntil: "networkidle" });

  for (const label of ["1日", "3日", "週", "月", "年"]) {
    await page.getByRole("button", { name: label, exact: true }).click();
    await page.waitForTimeout(300);
    const pressed = await page.getByRole("button", { name: label, exact: true }).getAttribute("aria-pressed");
    if (pressed !== "true") fail(`「${label}」に切り替わらない`);
  }
  pass("1日・3日・週・月・年の5通りに切り替わる");

  // 時間軸のビューに予定が載っていること
  await page.getByRole("button", { name: "1日", exact: true }).click();
  await page.waitForTimeout(300);
  if (!(await page.locator("body").innerText()).includes("本会議")) {
    fail("1日表示に予定が出ていない");
  } else {
    pass("時間軸の表示に予定が載る");
  }

  // 空いている枠を押すと、その時刻で予定を追加できる
  await page.getByRole("button", { name: /15時に予定を追加/ }).click();
  await page.waitForTimeout(300);
  const startValue = await page.locator('input[type="time"]').first().inputValue();
  if (startValue !== "15:00") fail(`押した時刻が開始に入らない（${startValue}）`);
  else pass("空き枠を押すとその時刻から予定を作れる");
  await page.getByPlaceholder("予定名").fill("現地確認");
  await page.getByRole("button", { name: "保存" }).click();
  await page.waitForTimeout(400);
  const created = ((await readState(page)).schedules ?? []).find((s) => s.title === "現地確認");
  if (!created) fail("空き枠から予定を保存できない");
  else if (new Date(created.startAt).getHours() !== 15) fail("押した時刻と違う時刻で保存される");
  else pass("空き枠から作った予定が押した時刻で保存される");

  // 年表示から日を選ぶと1日表示へ移る
  await page.getByRole("button", { name: "年", exact: true }).click();
  await page.waitForTimeout(300);
  await page
    .getByRole("button", { name: String(today.getDate()), exact: true })
    .nth(today.getMonth())
    .click();
  await page.waitForTimeout(300);
  const dayPressed = await page.getByRole("button", { name: "1日", exact: true }).getAttribute("aria-pressed");
  if (dayPressed !== "true") fail("年表示で日を押しても1日表示に移らない");
  else pass("年表示で日を押すと1日表示へ移る");

  await context.close();
}

// ===========================================================================
// 4. カレンダーからのメモ登録
// ===========================================================================
console.log("\n4. カレンダーからのメモ登録");
{
  const { context, page } = await newSession(emptyBusinessData);
  await page.goto(`${origin}/calendar/`, { waitUntil: "networkidle" });

  // 月表示の「この日のメモ」から
  await page.getByRole("button", { name: "メモを書く" }).click();
  await page.getByPlaceholder("聞いた話、気づいたこと").fill("駅前の駐輪場があふれている");
  await page.getByRole("button", { name: "保存" }).click();
  await page.waitForTimeout(400);

  const memos = (await readState(page)).memos ?? [];
  if (memos.length !== 1) fail(`カレンダーからメモを登録できない（${memos.length}件）`);
  else if (memos[0].date !== ymd(today)) fail(`選んだ日の日付にならない（${memos[0].date}）`);
  else pass("カレンダーからメモを登録できる");

  if (!(await page.locator("body").innerText()).includes("駅前の駐輪場")) {
    fail("登録したメモがカレンダーに出ない");
  } else {
    pass("登録したメモがその日のカレンダーに出る");
  }

  // 同じメモがメモ一覧にも出る（1つのデータを2つの画面から見ている）
  await page.goto(`${origin}/memo/`, { waitUntil: "networkidle" });
  if (!(await page.locator("body").innerText()).includes("駅前の駐輪場")) {
    fail("カレンダーで書いたメモがメモ一覧に出ない");
  } else {
    pass("カレンダーで書いたメモがメモ一覧にも出る");
  }

  await context.close();
}

await browser.close();
server.close();

if (failures.length > 0) {
  console.error(`\nメモ・ToDo・カレンダー表示の不備: ${failures.length}件\n`);
  process.exit(1);
}
console.log("\nメモ・ToDoの内容欄・カレンダーの5表示はすべて期待どおり\n");
