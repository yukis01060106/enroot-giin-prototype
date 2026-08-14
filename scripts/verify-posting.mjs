/**
 * SNS発信まわり（選挙運動期間の判定・ハッシュタグ提案・モック開示）の検証。
 *
 * 1. 選挙運動ブロック
 *    以前は「投票日または公示日の当日」だけを見て投稿を全面ブロックしていた。
 *    公職選挙法が全面的に禁止しているのは投票日当日だけで、公示日から投票日
 *    前日までは候補者本人のSNS発信が認められている。つまり旧実装は
 *    「期間の大半が素通りするのに、一番発信したい公示日当日は投稿できない」
 *    という二重に噛み合わない状態だった。ここでは4つの日付をプロフィールに
 *    仕込んで、それぞれの見え方を確かめる。
 *
 * 2. ハッシュタグ提案
 *    先頭が「#大牟田市」で決め打ちだったため、他自治体の議員に誤った地名が
 *    出ていた。議会名から自治体名を導けること、明示設定が優先されること、
 *    どちらも取れないときは自治体タグを出さないことを確かめる。
 *
 * 3. モック開示
 *    音声入力・音声メモ・声で名刺追加は、録音UIだけ本物で結果は固定文からの
 *    乱択。名刺スキャンにはあった注記が無く、認識されたように見えていた。
 *
 * 使い方:
 *   npm run build && npm run verify:posting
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

const today = new Date();
const dayKey = (offset) => {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const baseProfile = {
  displayName: "山田太郎",
  honorific: "先生",
  councilName: "大牟田市議会",
  termYears: 3,
  briefingTime: "07:30",
  briefingEnabled: true,
  notifyReminder: true,
  notifyTodoDue: true,
  notifyNekko: true,
  reminderDays: 30,
};

const browser = await chromium.launch();

/** プロフィールを差し替えた状態で /posting/edit/ を開く。 */
async function openPostingEdit(profileOverrides) {
  const context = await browser.newContext({ viewport: { width: 390, height: 900 } });
  await context.addInitScript(
    ({ storageKey, profile }) => {
      if (window.localStorage.getItem("enroot-verify-seeded")) return;
      window.localStorage.setItem("enroot-verify-seeded", "1");
      window.localStorage.setItem(
        storageKey,
        JSON.stringify({
          state: {
            onboardingComplete: true,
            hasOpenedHome: true,
            // ログインが要るようになったので、認証済みの状態から始める
            isAuthenticated: true,
            sessionStartedAt: new Date().toISOString(),
            privacyNoticeAcknowledged: true,
            // 選挙日の判定にサンプルの予定が混ざらないよう、業務データは空で投入済みにする
            dataSeeded: true,
            persons: [],
            records: [],
            schedules: [],
            todos: [],
            expenses: [],
            postDrafts: [],
            profile,
          },
          version: 1,
        })
      );
    },
    { storageKey: STORAGE_KEY, profile: { ...baseProfile, ...profileOverrides } }
  );
  const page = await context.newPage();
  page.on("pageerror", (err) => fail(`画面でエラーが出ている: ${err.message}`));
  await page.goto(`${origin}/posting/edit/`, { waitUntil: "networkidle" });
  return { context, page };
}

const seen = (page, text) => page.getByText(text, { exact: false }).first().isVisible().catch(() => false);

console.log(`\nSNS発信まわりの検証 (${origin})\n`);

// ===========================================================================
// 1. 選挙運動期間の判定
// ===========================================================================
console.log("1. 選挙運動期間の判定");

const cases = [
  {
    label: "投票日当日",
    profile: { publicNoticeDay: dayKey(-6), electionDay: dayKey(0) },
    expectBlocked: true,
    expectWarning: false,
    note: "投稿できないこと",
  },
  {
    label: "公示日当日",
    profile: { publicNoticeDay: dayKey(0), electionDay: dayKey(6) },
    expectBlocked: false,
    expectWarning: true,
    note: "ブロックせず注意だけ出ること（旧実装はここをブロックしていた）",
  },
  {
    label: "選挙運動期間の途中",
    profile: { publicNoticeDay: dayKey(-3), electionDay: dayKey(3) },
    expectBlocked: false,
    expectWarning: true,
    note: "注意が出ること（旧実装はここが素通りだった）",
  },
  {
    label: "投票日の翌日",
    profile: { publicNoticeDay: dayKey(-7), electionDay: dayKey(-1) },
    expectBlocked: false,
    expectWarning: false,
    note: "選挙が終わっているので何も出ないこと",
  },
  {
    label: "選挙日程の設定なし",
    profile: {},
    expectBlocked: false,
    expectWarning: false,
    note: "何も出ないこと",
  },
  {
    label: "前回の公示日が残ったまま次の投票日を設定",
    profile: { publicNoticeDay: dayKey(-400), electionDay: dayKey(90) },
    expectBlocked: false,
    expectWarning: false,
    note: "無関係な2つを組にして注意を出しっぱなしにしないこと",
  },
];

for (const c of cases) {
  const { context, page } = await openPostingEdit(c.profile);
  const blocked = await seen(page, "本日は投票日のため投稿できません");
  const warned = await seen(page, "選挙運動期間中です");

  if (blocked !== c.expectBlocked || warned !== c.expectWarning) {
    fail(
      `${c.label}: ${c.note} を満たさない（ブロック=${blocked} 想定${c.expectBlocked} / 注意=${warned} 想定${c.expectWarning}）`
    );
  } else {
    pass(`${c.label}: ${c.note}`);
  }
  await context.close();
}

// ===========================================================================
// 2. ハッシュタグ提案の自治体名
// ===========================================================================
console.log("\n2. ハッシュタグ提案の自治体名");

const hashtagCases = [
  { label: "議会名から推定（市）", profile: { councilName: "大牟田市議会" }, expect: "#大牟田市", civic: "#市政" },
  { label: "議会名から推定（町）", profile: { councilName: "苅田町議会" }, expect: "#苅田町", civic: "#町政" },
  { label: "議会名から推定（県）", profile: { councilName: "福岡県議会" }, expect: "#福岡県", civic: "#県政" },
  {
    label: "明示設定が議会名より優先",
    profile: { councilName: "大牟田市議会", municipality: "三池村" },
    expect: "#三池村",
    civic: "#村政",
  },
];

for (const c of hashtagCases) {
  const { context, page } = await openPostingEdit(c.profile);
  const found = await seen(page, c.expect);
  if (!found) fail(`${c.label}: ${c.expect} が提案されていない`);
  else pass(`${c.label}: ${c.expect} が提案される`);

  // 汎用タグも自治体の種別に合っていること（県議会に「#市政」が出ない）
  if (!(await seen(page, c.civic))) {
    fail(`${c.label}: 汎用タグが ${c.civic} になっていない`);
  } else if (c.civic !== "#市政" && (await seen(page, "#市政"))) {
    fail(`${c.label}: 「#市政」の決め打ちが残っている`);
  } else {
    pass(`${c.label}: 汎用タグが ${c.civic} になっている`);
  }

  // 「#大牟田市」の決め打ちが残っていないこと
  if (c.expect !== "#大牟田市" && (await seen(page, "#大牟田市"))) {
    fail(`${c.label}: 「#大牟田市」の決め打ちが残っている`);
  }
  await context.close();
}

{
  // 自治体名を決められない場合は、誤った地名を出すより何も出さない
  const { context, page } = await openPostingEdit({ councilName: "みらい会議", municipality: "" });
  const wrong = (await seen(page, "#大牟田市")) || (await seen(page, "#市政"));
  if (wrong) fail("自治体名を決められないのに、決め打ちのタグが出ている");
  else pass("自治体名を決められないときは自治体タグも汎用タグも出さない");
  await context.close();
}

// ===========================================================================
// 3. モックである旨の開示
// ===========================================================================
console.log("\n3. 音声機能のモック開示");

const NOTICE = "音声認識は未接続です";

{
  const context = await browser.newContext({ viewport: { width: 390, height: 900 } });
  // 秘書画面は (tabs) 配下にあり、オンボーディング未完了だと /onboarding へ
  // 飛ばされてしまうので、済ませた状態にしておく
  await context.addInitScript(
    ({ storageKey, profile }) => {
      if (window.localStorage.getItem("enroot-verify-seeded")) return;
      window.localStorage.setItem("enroot-verify-seeded", "1");
      window.localStorage.setItem(
        storageKey,
        JSON.stringify({
          state: { onboardingComplete: true, hasOpenedHome: true, isAuthenticated: true, sessionStartedAt: new Date().toISOString(), privacyNoticeAcknowledged: true, profile },
          version: 1,
        })
      );
    },
    { storageKey: STORAGE_KEY, profile: baseProfile }
  );
  const page = await context.newPage();
  page.on("pageerror", (err) => fail(`画面でエラーが出ている: ${err.message}`));

  // 音声メモ（記録）
  await page.goto(`${origin}/record/?mode=voice`, { waitUntil: "networkidle" });
  if (await seen(page, NOTICE)) pass("音声メモにモック開示がある");
  else fail("音声メモにモック開示が無い");

  // 声で名刺追加
  await page.goto(`${origin}/contacts/voice/`, { waitUntil: "networkidle" });
  if (await seen(page, NOTICE)) pass("声で名刺追加にモック開示がある");
  else fail("声で名刺追加にモック開示が無い");

  // 秘書チャットの音声入力（マイクを押している間だけ出す）
  await page.goto(`${origin}/secretary/`, { waitUntil: "networkidle" });
  if (await seen(page, NOTICE)) {
    fail("秘書チャットで、録音していないのにモック開示が出ている（常設は邪魔になる）");
  }
  await page.getByRole("button", { name: "音声入力" }).click();
  if (await seen(page, NOTICE)) pass("秘書チャットは録音中にモック開示が出る");
  else fail("秘書チャットの音声入力にモック開示が無い");

  await context.close();
}

await browser.close();
server.close();

if (failures.length > 0) {
  console.error(`\nSNS発信まわりの不備: ${failures.length}件\n`);
  process.exit(1);
}
console.log("\n選挙運動期間の判定・ハッシュタグ提案・モック開示はすべて期待どおり\n");
