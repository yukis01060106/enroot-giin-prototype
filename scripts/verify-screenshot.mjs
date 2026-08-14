/**
 * スクリーンショット・画面の写り込みに対する抑止策の検証。
 *
 * 先に前提を書いておく。**ブラウザからOSのスクリーンショットを禁止する方法は無い**。
 * Android の FLAG_SECURE に相当するものはWebに無く、完全に防ぐにはネイティブ
 * アプリ化するしかない。このスクリプトが確かめているのは「うっかり持ち出される
 * 経路がふさがれているか」であって、撮影を阻止できているかではない。
 *
 * 検査するのは6点：
 *   1. タブが隠れると全画面がマスクされ、戻すと元に戻る
 *   2. 本文は選択できないが、入力欄は選択・編集できる
 *   3. 右クリック（コンテキストメニュー）が出ない
 *   4. 本文のコピーは止まるが、入力欄からのコピーは通る
 *   5. 報告書・請求書以外の画面は印刷しても本文が出ない
 *   6. 初回だけ、画面の取り扱いについての注意が出る
 *
 * このうち 1〜4 は lib/deterrence.ts の DETERRENCE_ENABLED で ON/OFF できる。
 * false のときは「効いていないこと」を確かめる側に切り替える（止めたつもりが
 * 残っている、の逆パターンを拾うため）。5・6 はフラグと無関係に常に検査する。
 *
 * 使い方:
 *   npm run build && npm run verify:screenshot
 */

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const projectRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(projectRoot, "out");
const STORAGE_KEY = "enroot-app-storage";

// 抑止策のON/OFF。実体は lib/deterrence.ts の1行なので、そこから直接読む
const deterrenceSource = await readFile(path.join(projectRoot, "lib", "deterrence.ts"), "utf8");
const DETERRENCE_ENABLED = /DETERRENCE_ENABLED\s*=\s*true/.test(deterrenceSource);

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

const seededState = (overrides = {}) => ({
  onboardingComplete: true,
  hasOpenedHome: true,
  isAuthenticated: true,
  sessionStartedAt: new Date().toISOString(),
  privacyNoticeAcknowledged: true,
  dataSeeded: true,
  ...overrides,
});

const browser = await chromium.launch();

async function newSession(state) {
  const context = await browser.newContext({ viewport: { width: 390, height: 900 } });
  await context.addInitScript(
    ({ key, s }) => {
      if (window.localStorage.getItem("enroot-verify-seeded")) return;
      window.localStorage.setItem("enroot-verify-seeded", "1");
      window.localStorage.setItem(key, JSON.stringify({ state: s, version: 1 }));
    },
    { key: STORAGE_KEY, s: state }
  );
  const page = await context.newPage();
  page.on("pageerror", (err) => fail(`画面でエラーが出ている: ${err.message}`));
  return { context, page };
}

console.log(`\nスクリーンショット抑止策の検証 (${origin})\n`);
console.log("  ※ OSのスクリーンショット自体はWebから禁止できません。持ち出し経路の遮断だけを見ます");
console.log(
  DETERRENCE_ENABLED
    ? "  ※ 抑止策は有効（lib/deterrence.ts）。効いていることを確かめます\n"
    : "  ※ 抑止策は停止中（lib/deterrence.ts）。効いていないことを確かめます\n"
);

// ===========================================================================
// 1. 画面を離れたときのマスク
// ===========================================================================
console.log("1. 画面を離れたときのマスク");
{
  const { context, page } = await newSession(seededState());
  await page.goto(`${origin}/contacts/`, { waitUntil: "networkidle" });

  const mask = page.locator('[data-testid="screenshot-mask"]');
  if (await mask.isVisible().catch(() => false)) fail("通常表示なのにマスクが出ている");
  else pass("通常表示ではマスクが出ていない");

  // タブが隠れた状態を作る（アプリ切替・ホームに戻る操作に相当）
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(200);
  const maskedWhileHidden = await mask.isVisible().catch(() => false);

  if (DETERRENCE_ENABLED) {
    if (!maskedWhileHidden) fail("タブが隠れてもマスクが出ない");
    else pass("タブが隠れるとマスクが出る");

    // 名前など画面の中身がマスクの上から見えていないこと
    const leaked = await page.getByText("田中太郎").first().isVisible().catch(() => false);
    if (leaked) fail("マスクが出ていても画面の内容が見えている");
    else pass("マスク中は画面の内容が見えない");
  } else {
    if (maskedWhileHidden) fail("抑止策は停止中なのにマスクが出る");
    else pass("タブが隠れてもマスクは出ない（停止中）");
  }

  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.waitForTimeout(200);
  if (await mask.isVisible().catch(() => false)) fail("画面に戻ってもマスクが消えない");
  else pass("画面に戻るとマスクは出ていない");

  await context.close();
}

// ===========================================================================
// 2〜4. 選択・右クリック・コピー
// ===========================================================================
console.log("\n2. 選択とコピーの制限");
{
  const { context, page } = await newSession(seededState());
  await page.goto(`${origin}/todo/`, { waitUntil: "networkidle" });

  const bodyUserSelect = await page.evaluate(() => getComputedStyle(document.body).userSelect);
  if (DETERRENCE_ENABLED) {
    if (bodyUserSelect !== "none") fail(`本文が選択できてしまう（user-select: ${bodyUserSelect}）`);
    else pass("本文は選択できない");
  } else {
    if (bodyUserSelect === "none") fail("抑止策は停止中なのに本文を選択できない");
    else pass("本文を選択できる（停止中）");
  }

  // 入力欄は必ず選択・編集できること（ここまで止めると文字入力自体ができなくなる）
  await page.getByRole("button", { name: "やることを追加する" }).click();
  const input = page.getByPlaceholder("タイトル");
  const inputUserSelect = await input.evaluate((el) => getComputedStyle(el).userSelect);
  if (inputUserSelect === "none") fail("入力欄まで選択できなくなっている");
  else pass("入力欄は選択できる");

  await input.fill("入力できるかの確認");
  if ((await input.inputValue()) !== "入力できるかの確認") fail("入力欄に文字を入力できない");
  else pass("入力欄に文字を入力できる");

  // 右クリックでコンテキストメニューが抑止されていること。
  // ただし入力欄の上では止めない（貼り付け・切り取りができなくなるため）
  const contextResults = await page.evaluate(() => {
    const fire = (target) => {
      const e = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
      target.dispatchEvent(e);
      return e.defaultPrevented;
    };
    const field = document.querySelector("input, textarea");
    return { onBody: fire(document.body), onInput: field ? fire(field) : null };
  });
  if (DETERRENCE_ENABLED) {
    if (!contextResults.onBody) fail("右クリックのコンテキストメニューが止まっていない");
    else pass("右クリックのメニューが出ない");
  } else {
    if (contextResults.onBody) fail("抑止策は停止中なのに右クリックが止まっている");
    else pass("右クリックのメニューが出る（停止中）");
  }
  if (contextResults.onInput !== false) fail("入力欄の上でも右クリックを止めている（貼り付けができなくなる）");
  else pass("入力欄の上では右クリックできる");

  // コピーは本文で止まり、入力欄では通ること
  const copyResults = await page.evaluate(() => {
    const fire = (target) => {
      const e = new Event("copy", { bubbles: true, cancelable: true });
      target.dispatchEvent(e);
      return e.defaultPrevented;
    };
    const field = document.querySelector("input, textarea");
    return { fromBody: fire(document.body), fromInput: field ? fire(field) : null };
  });
  if (DETERRENCE_ENABLED) {
    if (!copyResults.fromBody) fail("本文のコピーが止まっていない");
    else pass("本文はコピーできない");
  } else {
    if (copyResults.fromBody) fail("抑止策は停止中なのに本文のコピーが止まっている");
    else pass("本文をコピーできる（停止中）");
  }
  if (copyResults.fromInput !== false) fail("入力欄からのコピーまで止めている");
  else pass("入力欄からはコピーできる");

  await context.close();
}

// ===========================================================================
// 5. 印刷の制限
// ===========================================================================
console.log("\n3. 印刷の制限");
{
  const { context, page } = await newSession(seededState());

  /**
   * 印刷メディアを当てたときに、body直下に表示されたままの要素があるか。
   *
   * .app-frame だけを見ると、ボトムシートやダイアログ（Radix/Vaul）が body 直下の
   * ポータルへ描画される分を見落とす。人物詳細のシートを開いたまま印刷すると
   * 住民の氏名・電話・相談履歴がそのまま紙に出る、という抜け方をしていた。
   */
  const printsBody = async () => {
    await page.emulateMedia({ media: "print" });
    const visible = await page.evaluate(() =>
      [...document.body.children].some((el) => getComputedStyle(el).display !== "none")
    );
    await page.emulateMedia({ media: "screen" });
    return visible;
  };

  // 通常の画面は印刷しても本文が出ない
  let blockedAll = true;
  for (const route of ["/contacts/", "/todo/", "/secretary/"]) {
    await page.goto(`${origin}${route}`, { waitUntil: "networkidle" });
    if (await printsBody()) {
      fail(`${route} を印刷すると本文が出てしまう`);
      blockedAll = false;
    }
  }
  if (blockedAll) pass("通常の画面は印刷しても本文が出ない");

  /*
   * ボトムシート・ダイアログを開いたまま印刷しても中身が出ないこと。
   * これらは body 直下のポータルに描かれるため、.app-frame だけ隠す実装だと
   * 住民の氏名・電話・相談履歴がそのまま紙に出る。
   */
  await page.goto(`${origin}/todo/`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "やることを追加する" }).click();
  await page.getByPlaceholder("タイトル").waitFor({ timeout: 5000 });
  if (await printsBody()) fail("ダイアログを開いたまま印刷すると中身が出てしまう");
  else pass("ダイアログを開いたままでも印刷では出ない");

  // 報告書・請求書は印刷そのものが機能なので出る
  // （請求書はフリープランだと請求自体が無い画面になるため、有料プランにしておく）
  await page.evaluate((key) => {
    const raw = JSON.parse(window.localStorage.getItem(key));
    raw.state.planTier = "standard";
    window.localStorage.setItem(key, JSON.stringify(raw));
  }, STORAGE_KEY);

  let allowedAll = true;
  for (const route of ["/expense/report/", "/settings/plan/invoice/"]) {
    await page.goto(`${origin}${route}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(300);
    if (!(await printsBody())) {
      fail(`${route} は印刷できる必要があるのに本文が出ない`);
      allowedAll = false;
    }
  }
  if (allowedAll) pass("報告書・請求書は従来どおり印刷できる");

  /*
   * 報告書から通常画面へ移ったあとに印刷ブロックが戻ること。
   * 解除の目印を付けっぱなしにすると、以後どの画面でも印刷できてしまう。
   */
  await page.goto(`${origin}/expense/report/`, { waitUntil: "networkidle" });
  await page.waitForTimeout(300);
  await page.goto(`${origin}/contacts/`, { waitUntil: "networkidle" });
  await page.waitForTimeout(300);
  if (await printsBody()) fail("報告書を開いたあと、通常画面でも印刷できるままになっている");
  else pass("報告書から離れると印刷ブロックが戻る");

  await context.close();
}

// ===========================================================================
// 6. 初回の注意表示
// ===========================================================================
console.log("\n4. 初回の注意表示");
{
  const { context, page } = await newSession(seededState({ privacyNoticeAcknowledged: false }));
  await page.goto(`${origin}/`, { waitUntil: "networkidle" });

  const notice = page.getByText("画面の取り扱いについて", { exact: false }).first();
  if (!(await notice.isVisible().catch(() => false))) fail("初回なのに画面の取り扱いの注意が出ない");
  else pass("初回は画面の取り扱いの注意が出る");

  /*
   * 一度きりの告知なので、枠外のタップや Esc では既読にしないこと。
   * 誤って閉じただけで二度と出せなくなる。
   */
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  if (!(await notice.isVisible().catch(() => false))) {
    fail("Escキーだけで注意が閉じてしまう（読まずに既読になる）");
  } else {
    pass("Escキーでは閉じない");
  }
  await page.mouse.click(5, 5);
  await page.waitForTimeout(300);
  if (!(await notice.isVisible().catch(() => false))) {
    fail("枠外のタップだけで注意が閉じてしまう（読まずに既読になる）");
  } else {
    pass("枠外をタップしても閉じない");
  }

  await page.getByRole("button", { name: "確認しました" }).click();
  await page.waitForTimeout(300);

  await page.reload({ waitUntil: "networkidle" });
  await page.waitForTimeout(300);
  if (await notice.isVisible().catch(() => false)) fail("一度確認したのに毎回注意が出る");
  else pass("一度確認すれば次からは出ない");

  await context.close();
}

// ===========================================================================
// 7. 招待コードは手でも取り出せる
// ===========================================================================
console.log("\n5. 招待コードの取り出し");
{
  /*
   * クリップボードAPIが使えない環境（社内LANのhttp配信など）では、コピーボタンが
   * 効かない。本文が一律で選択禁止だと招待コードを取り出す手段が無くなるため、
   * ここだけは選択・コピーを通す。
   */
  const { context, page } = await newSession(seededState());
  await page.goto(`${origin}/settings/invite/`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "招待リンクを発行する" }).click();
  await page.waitForTimeout(400);

  const result = await page.evaluate(() => {
    const el = document.querySelector("[data-copy-allowed]");
    if (!el) return null;
    const e = new Event("copy", { bubbles: true, cancelable: true });
    el.dispatchEvent(e);
    return { userSelect: getComputedStyle(el).userSelect, copyPrevented: e.defaultPrevented };
  });

  if (!result) fail("招待コードに取り出しを許す目印（data-copy-allowed）が無い");
  else if (result.userSelect === "none") fail("招待コードを選択できない（コピーボタンが効かない環境で取り出せない）");
  else if (result.copyPrevented) fail("招待コードのコピーまで止めている");
  else pass("招待コードは選択・コピーできる");

  await context.close();
}

// 未ログインでは出さない（伝える相手がまだ決まっていない）
{
  const { context, page } = await newSession({ privacyNoticeAcknowledged: false, isAuthenticated: false });
  await page.goto(`${origin}/login/`, { waitUntil: "networkidle" });
  await page.waitForTimeout(300);
  const shown = await page.getByText("画面の取り扱いについて", { exact: false }).first().isVisible().catch(() => false);
  if (shown) fail("ログイン前から画面の取り扱いの注意が出ている");
  else pass("ログイン前には注意を出さない");
  await context.close();
}

await browser.close();
server.close();

if (failures.length > 0) {
  console.error(`\nスクリーンショット抑止策の不備: ${failures.length}件\n`);
  process.exit(1);
}
console.log(
  DETERRENCE_ENABLED
    ? "\nマスク・選択/コピー制限・印刷制限・初回の注意はすべて期待どおり\n"
    : "\n抑止策（マスク・選択/コピー制限）は停止中。印刷制限・初回の注意は期待どおり動いている\n"
);
