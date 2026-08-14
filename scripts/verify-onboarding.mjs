/**
 * 初期設定画面（/onboarding）の検証スクリプト。
 *
 * 初回ログインで最初に出る画面なので、ここが壊れているとアプリに入れない。
 * 特に次の2点は、素朴に実装すると静かに壊れる：
 *
 *   ・名前と議会名の初期値。defaultProfile はデモ用に「山田太郎」「大牟田市議会」を
 *     持っている。/login から入った初回ユーザーは startNewAccount() を通らないので、
 *     profile をそのまま初期値にすると他人の名前が入った状態で始まり、そのまま
 *     保存すると以後ずっと「山田太郎先生」と呼ばれる。
 *   ・議員歴は任意項目。空欄のまま先へ進めて、未入力として保存されること。
 *
 * 使い方:
 *   npm run build && npm run verify:onboarding
 */

import { createServer } from "node:http";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import sharp from "sharp";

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

/** 後片付けをして結果を返す。フォームが出ないときは途中からでもここへ抜ける。 */
async function finish() {
  await browser.close();
  server.close();
  if (failures.length > 0) {
    console.error(`\n初期設定画面の不備: ${failures.length}件\n`);
    process.exit(1);
  }
  console.log("\n初期設定画面はすべて期待どおり\n");
  process.exit(0);
}

const pathOf = (page) => new URL(page.url()).pathname.replace(/\/+$/, "") || "/";
const readState = (page) =>
  page.evaluate((key) => JSON.parse(window.localStorage.getItem(key) ?? "{}")?.state ?? {}, STORAGE_KEY);

/**
 * 入力欄の現在値を読む。欄そのものが無いときは既定の30秒待たずに諦める
 * （実装前に流すと全項目で30秒ずつ待たされ、何が落ちたのか読めなくなる）。
 */
const valueOf = (locator) => locator.inputValue({ timeout: 3000 }).catch(() => null);

/**
 * フォームが描かれるまで待つ。描かれないまま先へ進むと、この後の操作が
 * 一つずつ30秒待たされて、実装前に流したときに何も読めなくなる。
 */
async function waitForForm(page) {
  try {
    await page.getByLabel("名前", { exact: true }).waitFor({ state: "visible", timeout: 5000 });
    return true;
  } catch {
    fail("初期設定フォームが表示されない（以降の検査を飛ばす）");
    return false;
  }
}

/**
 * 保存済みの状態を仕込んだうえで新しいタブを開く。
 *
 * addInitScript は再読み込みのたびに走るため、印を付けて初回だけ書く。
 * 無条件に書くと、保存した内容をリロード直前に初期値で上書きしてしまい
 * 「保存されていない」と誤検出する。
 */
async function newSession(seedState) {
  const context = await browser.newContext({ viewport: { width: 390, height: 900 } });
  await context.addInitScript(
    ({ key, state }) => {
      if (window.localStorage.getItem("enroot-verify-seeded")) return;
      window.localStorage.setItem("enroot-verify-seeded", "1");
      window.localStorage.setItem(key, JSON.stringify({ state, version: 1 }));
    },
    { key: STORAGE_KEY, state: seedState }
  );
  const page = await context.newPage();
  page.on("pageerror", (err) => fail(`画面でエラーが出ている: ${err.message}`));
  return { context, page };
}

/*
 * persist のマージは浅い。profile を部分的に書くと defaultProfile とマージされず
 * displayName 等が欠けた不完全なプロフィールで画面が組まれるため、
 * types/models.ts の defaultProfile 相当を毎回そろえて渡す。
 */
const sampleProfile = (overrides = {}) => ({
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
  ...overrides,
});

/** 初回ログイン直後（オンボーディング未完了）の状態。 */
const freshState = (profile) => ({
  isAuthenticated: true,
  authEmail: "giin@example.jp",
  onboardingComplete: false,
  hasOpenedHome: false,
  dataSeeded: true,
  privacyNoticeAcknowledged: true,
  sessionStartedAt: new Date().toISOString(),
  profile,
});

console.log(`\n初期設定画面の検証 (${origin})\n`);

// ===========================================================================
// 1. チャットではなくフォームが出る
// ===========================================================================
console.log("1. 画面の形");
{
  const { context, page } = await newSession(freshState(sampleProfile()));
  await page.goto(`${origin}/onboarding/`, { waitUntil: "networkidle" });

  // 旧実装のチャットは「お名前を入力」欄から始まっていた
  const chatInput = await page.getByPlaceholder("お名前を入力").isVisible().catch(() => false);
  if (chatInput) fail("チャット形式のオンボーディングがまだ出ている");
  else pass("チャットではなくフォームが表示される");

  let allPresent = true;
  for (const label of ["名前", "議会名", "議員歴（任意）"]) {
    if (!(await page.getByLabel(label, { exact: true }).isVisible().catch(() => false))) {
      fail(`初期設定フォームに「${label}」の入力欄が無い`);
      allPresent = false;
    }
  }
  for (const name of ["先生", "さん"]) {
    if (!(await page.getByRole("button", { name, exact: true }).isVisible().catch(() => false))) {
      fail(`敬称「${name}」の選択肢が無い`);
      allPresent = false;
    }
  }
  if (allPresent) pass("名前・議会名・議員歴・敬称の項目がそろっている");

  // AI利用の同意チェックは廃止した（初期設定は登録だけで済ませる）
  const consentShown = await page
    .getByText("AIによる処理に同意", { exact: false })
    .first()
    .isVisible()
    .catch(() => false);
  if (consentShown) fail("廃止したAI同意チェックがまだ出ている");
  else pass("AI同意チェックは表示されない");

  await context.close();
}

// ===========================================================================
// 2. 初期値：デモ用のサンプル名を持ち込まない
// ===========================================================================
console.log("\n2. 初期値");
{
  /*
   * /login から入った初回ユーザー。startNewAccount() を通らないので profile は
   * defaultProfile（＝サンプルの山田太郎）のまま。ここを埋めて出すと、
   * そのまま保存した議員が以後ずっと「山田太郎先生」と呼ばれる。
   */
  const { context, page } = await newSession(freshState(sampleProfile()));
  await page.goto(`${origin}/onboarding/`, { waitUntil: "networkidle" });

  const name = await valueOf(page.getByLabel("名前", { exact: true }));
  if (name !== "") fail(`ログインで入った初回に、サンプルの名前が初期値として入っている（${name}）`);
  else pass("サンプルの名前は初期値にしない");

  const council = await valueOf(page.getByLabel("議会名", { exact: true }));
  if (council !== "") fail(`サンプルの議会名が初期値として入っている（${council}）`);
  else pass("サンプルの議会名も初期値にしない");

  const term = await valueOf(page.getByLabel("議員歴（任意）", { exact: true }));
  if (term !== "") fail(`サンプルの議員歴が初期値として入っている（${term}）`);
  else pass("議員歴は空欄から始まる");

  await context.close();
}
{
  // アカウント作成から入った場合は、入力済みの姓名が初期値として入る
  const { context, page } = await newSession(freshState(sampleProfile({ displayName: "佐藤花子" })));
  await page.goto(`${origin}/onboarding/`, { waitUntil: "networkidle" });

  const name = await valueOf(page.getByLabel("名前", { exact: true }));
  if (name !== "佐藤花子") fail(`アカウント作成で入力した姓名が初期値になっていない（${name}）`);
  else pass("アカウント作成で入力した姓名が初期値として入る");

  await context.close();
}
{
  /*
   * サンプル値の読み替えを効かせてよいのは初回だけ。設定を終えた議員が
   * このURLを直接開いたとき、たまたまサンプルと同じ議会・同じ議員歴だと
   * 空欄や1年目に化け、そのまま保存すると本物の値が消える。
   */
  const { context, page } = await newSession({
    ...freshState(sampleProfile({ displayName: "山田太郎" })),
    onboardingComplete: true,
    hasOpenedHome: true,
  });
  await page.goto(`${origin}/onboarding/`, { waitUntil: "networkidle" });

  const name = await valueOf(page.getByLabel("名前", { exact: true }));
  const council = await valueOf(page.getByLabel("議会名", { exact: true }));
  const term = await valueOf(page.getByLabel("議員歴（任意）", { exact: true }));
  if (name !== "山田太郎" || council !== "大牟田市議会" || term !== "3") {
    fail(`設定済みで開き直すと保存済みの値が消える（${name} / ${council} / ${term}）`);
  } else {
    pass("設定済みで開き直しても保存済みの値がそのまま出る");
  }

  await context.close();
}

// ===========================================================================
// 3. 必須項目のゲート
// ===========================================================================
console.log("\n3. 必須項目");
{
  const { context, page } = await newSession(freshState(sampleProfile()));
  await page.goto(`${origin}/onboarding/`, { waitUntil: "networkidle" });
  if (!(await waitForForm(page))) {
    await context.close();
    await finish();
  }

  const start = page.getByRole("button", { name: "はじめる", exact: true });
  const nameField = page.getByLabel("名前", { exact: true });
  const councilField = page.getByLabel("議会名", { exact: true });

  if (await start.isEnabled()) fail("何も入力していないのに「はじめる」が押せる");
  else pass("未入力のうちは「はじめる」が押せない");

  await nameField.fill("佐藤花子");
  if (await start.isEnabled()) fail("議会名が空でも「はじめる」が押せる");
  else pass("議会名が空なら「はじめる」が押せない");

  await councilField.fill("苅田町議会");
  // 議員歴は任意。空欄のままでも先へ進めること
  if (!(await start.isEnabled())) fail("議員歴が空欄だと「はじめる」が押せない");
  else pass("議員歴が空欄でも「はじめる」が押せる");

  // 空白だけの名前を通さない
  await nameField.fill("   ");
  if (await start.isEnabled()) fail("名前が空白だけでも「はじめる」が押せる");
  else pass("空白だけの名前は通さない");

  await context.close();
}

// ===========================================================================
// 4. 保存内容の反映と、やり直しにならないこと
// ===========================================================================
console.log("\n4. 保存と反映");
{
  const { context, page } = await newSession(freshState(sampleProfile()));
  await page.goto(`${origin}/onboarding/`, { waitUntil: "networkidle" });
  if (!(await waitForForm(page))) {
    await context.close();
    await finish();
  }

  const workDir = await mkdtemp(path.join(tmpdir(), "enroot-onboarding-"));
  const photoPath = path.join(workDir, "face.png");
  /*
   * スマホで撮った写真に近い大きさの画像を用意する。ノイズを入れているのは、
   * 単色だとJPEGが極端に縮んでしまい「縮小できている」の検証にならないため。
   */
  const noise = Buffer.alloc(3000 * 2000 * 3);
  for (let i = 0; i < noise.length; i++) noise[i] = (i * 37 + (i % 251)) % 256;
  await writeFile(photoPath, await sharp(noise, { raw: { width: 3000, height: 2000, channels: 3 } }).png().toBuffer());

  await page.getByLabel("名前", { exact: true }).fill("佐藤花子");
  await page.getByRole("button", { name: "さん", exact: true }).click();
  await page.getByLabel("議会名", { exact: true }).fill("苅田町議会");
  await page.getByLabel("議員歴（任意）", { exact: true }).fill("2");
  await page.locator('input[type="file"]').first().setInputFiles(photoPath);
  // 縮小はcanvas経由の非同期処理。サムネイルが差し替わるまで待つ
  await page
    .waitForFunction(() => !!document.querySelector('img[alt=""]'), null, { timeout: 10000 })
    .catch(() => fail("顔写真を選んでもサムネイルが表示されない"));

  await page.getByRole("button", { name: "はじめる", exact: true }).click();

  /*
   * 初回起動は (tabs) レイアウトが "/" から /secretary へ振り替える
   * （hasOpenedHome が false のあいだだけ。従来のオンボーディングと同じ挙動）。
   */
  await page
    .waitForURL((url) => !url.pathname.replace(/\/+$/, "").endsWith("/onboarding"), { timeout: 5000 })
    .catch(() => fail(`「はじめる」を押しても初期設定画面から出ない（現在地 ${pathOf(page)}）`));
  await page.waitForTimeout(600);
  if (pathOf(page) === "/onboarding") fail("初期設定画面に留まっている");
  else pass(`保存するとアプリ本体へ進む（着地: ${pathOf(page)}）`);

  const state = await readState(page);
  if (state.onboardingComplete !== true) fail("onboardingComplete が立っていない");
  else pass("オンボーディング完了として記録される");

  const p = state.profile ?? {};
  if (p.displayName !== "佐藤花子") fail(`名前が保存されていない（${p.displayName}）`);
  else if (p.honorific !== "さん") fail(`敬称が保存されていない（${p.honorific}）`);
  else if (p.councilName !== "苅田町議会") fail(`議会名が保存されていない（${p.councilName}）`);
  else if (p.termYears !== 2) fail(`議員歴が保存されていない（${p.termYears}）`);
  else pass("名前・敬称・議会名・議員歴が保存される");

  if (!(p.avatarPhotoUrl ?? "").startsWith("data:image/jpeg")) {
    fail(`顔写真がJPEGとして保存されていない（${(p.avatarPhotoUrl ?? "").slice(0, 30)}）`);
  } else if (p.avatarPhotoUrl.length >= 1_000_000) {
    // localStorageの上限は概ね5MB。縮小が効いていなければ必ず超える
    fail(`顔写真が縮小されていない（${(p.avatarPhotoUrl.length / 1024 / 1024).toFixed(2)}MB）`);
  } else {
    pass(`顔写真が縮小して保存される（${(p.avatarPhotoUrl.length / 1024).toFixed(0)}KB）`);
  }

  // 呼び名がアプリ本体に反映されているか
  await page.goto(`${origin}/`, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  const called = await page.getByText("佐藤花子さん", { exact: false }).first().isVisible().catch(() => false);
  if (!called) fail("保存した呼び名がアプリ本体に反映されていない");
  else pass("「佐藤花子さん」と呼ばれるようになる");

  // 完了後、アプリ本体から初期設定へ送り返されないこと
  await page.goto(`${origin}/settings/`, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  if (pathOf(page) === "/onboarding") fail("完了後もアプリ本体から初期設定へ送り返される");
  else pass("完了後は初期設定をやり直させない");

  await context.close();
  await rm(workDir, { recursive: true, force: true });
}

// ===========================================================================
// 5. 議員歴は入れずに済ませられる
// ===========================================================================
console.log("\n5. 議員歴を入れない場合");
{
  const { context, page } = await newSession(freshState(sampleProfile()));
  await page.goto(`${origin}/onboarding/`, { waitUntil: "networkidle" });
  if (!(await waitForForm(page))) {
    await context.close();
    await finish();
  }

  await page.getByLabel("名前", { exact: true }).fill("佐藤花子");
  await page.getByLabel("議会名", { exact: true }).fill("苅田町議会");
  await page.getByRole("button", { name: "はじめる", exact: true }).click();
  await page
    .waitForURL((url) => !url.pathname.replace(/\/+$/, "").endsWith("/onboarding"), { timeout: 5000 })
    .catch(() => fail("議員歴を空欄にすると初期設定画面から出られない"));
  await page.waitForTimeout(600);

  const p = (await readState(page)).profile ?? {};
  // サンプルの3年目が残っていると、入れていない議員歴が入ったことになる
  if (p.termYears !== undefined) fail(`議員歴を入れていないのに保存されている（${p.termYears}）`);
  else pass("議員歴は未入力のまま保存できる");

  await page.goto(`${origin}/settings/`, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  const shown = await page.getByText("未設定", { exact: true }).first().isVisible().catch(() => false);
  if (!shown) fail("未入力の議員歴が設定画面で「未設定」と表示されない");
  else pass("設定画面では「未設定」と表示される");

  await context.close();
}

await finish();
