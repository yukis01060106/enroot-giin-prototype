/**
 * 認証まわり（ログイン・アカウント作成・招待・自動ログアウト）の検証。
 *
 * 認証そのものは「見た目のモック」で、入力内容の検証もサーバー通信も行わない。
 * それでも状態としては本物として持つので、次の一連が実際に成立することを見る。
 *
 *   1. 未ログインではアプリ本体に入れず、ログイン画面へ送られる
 *   2. ログインするとオンボーディング／ホームへ進む
 *   3. アカウント作成で姓名がプロフィールに入る。招待リンクからだとコードが入る
 *   4. ログアウトでログイン画面へ戻り、業務データは消えない
 *   5. 無操作が続くと自動ログアウトする（閉じている間の経過も見る）
 *   6. アカウント削除の行き先がログイン画面になっている
 *
 * 使い方:
 *   npm run build && npm run verify:auth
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
const pathOf = (page) => new URL(page.url()).pathname.replace(/\/+$/, "") || "/";
const readState = (page) =>
  page.evaluate((key) => JSON.parse(window.localStorage.getItem(key) ?? "{}")?.state ?? {}, STORAGE_KEY);

/** 保存済みの状態を仕込んだうえで新しいタブを開く。 */
async function newSession(seedState) {
  const context = await browser.newContext({ viewport: { width: 390, height: 900 } });
  if (seedState) {
    await context.addInitScript(
      ({ key, state }) => {
        if (window.localStorage.getItem("enroot-verify-seeded")) return;
        window.localStorage.setItem("enroot-verify-seeded", "1");
        window.localStorage.setItem(key, JSON.stringify({ state, version: 1 }));
      },
      { key: STORAGE_KEY, state: seedState }
    );
  }
  const page = await context.newPage();
  page.on("pageerror", (err) => fail(`画面でエラーが出ている: ${err.message}`));
  return { context, page };
}

const loggedInState = (overrides = {}) => ({
  isAuthenticated: true,
  authEmail: "giin@example.jp",
  onboardingComplete: true,
  hasOpenedHome: true,
  dataSeeded: true,
  autoLogoutMinutes: 15,
  privacyNoticeAcknowledged: true,
  lastActiveAt: new Date().toISOString(),
  persons: [{ id: "keep1", name: "残るべき名刺", tags: [], createdAt: new Date().toISOString() }],
  records: [],
  schedules: [],
  todos: [],
  expenses: [],
  postDrafts: [],
  profile: {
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
  },
  ...overrides,
});

console.log(`\n認証まわりの検証 (${origin})\n`);

// ===========================================================================
// 1. 未ログインではアプリ本体に入れない
// ===========================================================================
console.log("1. 未ログイン時の締め出し");
{
  const { context, page } = await newSession(null);

  for (const target of ["/", "/contacts/", "/settings/", "/secretary/"]) {
    await page.goto(`${origin}${target}`, { waitUntil: "networkidle" });
    await page.waitForTimeout(300);
    if (pathOf(page) !== "/login") fail(`未ログインで ${target} を開けてしまう（現在地 ${pathOf(page)}）`);
  }
  pass("未ログインではどの画面もログイン画面へ送られる");

  // ログイン画面・登録画面は当然開ける
  await page.goto(`${origin}/signup/`, { waitUntil: "networkidle" });
  await page.waitForTimeout(300);
  if (pathOf(page) !== "/signup") fail("未ログインでアカウント作成画面を開けない");
  else pass("アカウント作成画面は未ログインでも開ける");

  await context.close();
}

// ===========================================================================
// 2. ログイン
// ===========================================================================
console.log("\n2. ログイン");
{
  const { context, page } = await newSession(null);
  await page.goto(`${origin}/login/`, { waitUntil: "networkidle" });

  // 何も入れないうちは押せない
  const submit = page.getByRole("button", { name: "ログイン", exact: true });
  if (await submit.isEnabled()) fail("メールもパスワードも空なのにログインできる");
  else pass("必須項目が空のうちはログインできない");

  // モックである旨が画面に書かれていること
  if (!(await page.getByText("認証機能は未接続です", { exact: false }).first().isVisible())) {
    fail("ログイン画面に、認証が未接続である旨の断りが無い");
  } else {
    pass("ログイン画面にモック開示がある");
  }

  await page.getByLabel("メールアドレス").fill("giin@example.jp");
  await page.getByRole("textbox", { name: "パスワード" }).fill("whatever");
  await submit.click();

  // 初回なのでオンボーディングへ
  await page.waitForURL((url) => url.pathname.includes("/onboarding"), { timeout: 5000 }).catch(() => {
    fail(`ログイン後にオンボーディングへ進まない（現在地 ${pathOf(page)}）`);
  });
  if (pathOf(page) === "/onboarding") pass("初回ログインはオンボーディングへ進む");

  const state = await readState(page);
  if (state.isAuthenticated !== true) fail("ログイン状態が保存されていない");
  else if (state.authEmail !== "giin@example.jp") fail("ログイン中のメールアドレスが保存されていない");
  else pass("ログイン状態が保存される");

  await context.close();
}

// オンボーディング済みならホームへ
{
  const { context, page } = await newSession({ onboardingComplete: true, hasOpenedHome: true, dataSeeded: true });
  await page.goto(`${origin}/login/`, { waitUntil: "networkidle" });
  await page.getByLabel("メールアドレス").fill("giin@example.jp");
  await page.getByRole("textbox", { name: "パスワード" }).fill("whatever");
  await page.getByRole("button", { name: "ログイン", exact: true }).click();
  await page.waitForTimeout(600);
  if (pathOf(page) === "/onboarding") fail("2回目以降のログインでもオンボーディングをやり直させている");
  else pass("2回目以降のログインはオンボーディングを飛ばす");
  await context.close();
}

// ログイン済みでもログイン画面に辿り着けること
{
  /*
   * 端末を貸したり引き継いだりすると前の議員のセッションが残る。そこから
   * 機械的にアプリへ送り返すと、次の議員はログイン画面に辿り着けず、
   * 前の議員のアカウント（住民の相談内容つき）にそのまま入ってしまう。
   */
  const { context, page } = await newSession(loggedInState());
  await page.goto(`${origin}/login/`, { waitUntil: "networkidle" });
  await page.waitForTimeout(600);

  if (pathOf(page) !== "/login") {
    fail(`ログイン済みだとログイン画面に留まれない（現在地 ${pathOf(page)}）`);
  } else {
    pass("ログイン済みでもログイン画面を開ける");
  }

  const switchButton = page.getByRole("button", { name: "別のアカウントでログイン" });
  if (!(await switchButton.isVisible().catch(() => false))) {
    fail("ログイン画面に「別のアカウントでログイン」が無い（前の議員のセッションから抜けられない）");
  } else {
    await switchButton.click();
    await page.waitForTimeout(400);
    if ((await readState(page)).isAuthenticated !== false) fail("「別のアカウントでログイン」でログアウトされない");
    else pass("「別のアカウントでログイン」で前のセッションから抜けられる");
  }
  await context.close();
}

// ===========================================================================
// 3. アカウント作成と招待リンク
// ===========================================================================
console.log("\n3. アカウント作成と招待");
{
  const { context, page } = await newSession(null);
  await page.goto(`${origin}/signup/?invite=ABCD-EFGH-JKMN`, { waitUntil: "networkidle" });

  const inviteField = page.getByLabel("招待コード（任意）");
  if ((await inviteField.inputValue()) !== "ABCD-EFGH-JKMN") {
    fail("招待リンクから開いても招待コードが入力されていない");
  } else {
    pass("招待リンクから開くと招待コードが入力済みになる");
  }

  await page.getByLabel("姓").fill("佐藤");
  await page.getByLabel("名").fill("花子");
  await page.getByLabel("メールアドレス").fill("hanako@example.jp");
  await page.getByRole("textbox", { name: "パスワード" }).fill("whatever");
  await page.getByRole("button", { name: "アカウントを作成する" }).click();

  await page.waitForURL((url) => url.pathname.includes("/onboarding"), { timeout: 5000 }).catch(() => {
    fail(`アカウント作成後にオンボーディングへ進まない（現在地 ${pathOf(page)}）`);
  });

  const state = await readState(page);
  if (state.profile?.displayName !== "佐藤花子") {
    fail(`入力した姓名がプロフィールに入っていない（${state.profile?.displayName}）`);
  } else {
    pass("入力した姓名がプロフィールに入る");
  }
  await context.close();
}

// 前のアカウントのデータを引き継がないこと
{
  /*
   * ログアウトしてもこの端末のデータは残す仕様なので、同じ端末で別の議員が
   * 登録したときに前の議員の名刺・相談記録・経費がそのまま見えては困る。
   */
  const { context, page } = await newSession(loggedInState({ isAuthenticated: false }));
  await page.goto(`${origin}/signup/`, { waitUntil: "networkidle" });
  await page.getByLabel("姓").fill("鈴木");
  await page.getByLabel("名").fill("次郎");
  await page.getByLabel("メールアドレス").fill("jiro@example.jp");
  await page.getByRole("textbox", { name: "パスワード" }).fill("whatever");
  await page.getByRole("button", { name: "アカウントを作成する" }).click();
  await page.waitForTimeout(800);

  const state = await readState(page);
  if (state.persons?.some((p) => p.name === "残るべき名刺")) {
    fail("新規アカウントに前の議員の名刺が引き継がれている");
  } else if (state.profile?.displayName !== "鈴木次郎") {
    fail(`新規アカウントのプロフィールが差し替わっていない（${state.profile?.displayName}）`);
  } else {
    pass("新規アカウントは前の議員のデータを引き継がない");
  }
  await context.close();
}

// 招待リンクの発行
{
  const { context, page } = await newSession(loggedInState());
  await page.goto(`${origin}/settings/invite/`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "招待リンクを発行する" }).click();
  await page.waitForTimeout(300);

  const state = await readState(page);
  if (!state.activeInviteCode) {
    fail("招待リンクを発行しても招待コードが保存されない");
  } else if (!/^[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/.test(state.activeInviteCode)) {
    fail(`招待コードの形式が想定と違う（${state.activeInviteCode}）`);
  } else {
    pass(`招待コードが発行される（${state.activeInviteCode}）`);
  }

  const linkShown = await page.getByText("/signup/?invite=", { exact: false }).first().isVisible().catch(() => false);
  if (!linkShown) fail("招待リンクのURLが画面に表示されない");
  else pass("招待リンクのURLが表示される");

  await context.close();
}

// ===========================================================================
// 4. ログアウト
// ===========================================================================
console.log("\n4. ログアウト");
{
  const { context, page } = await newSession(loggedInState());
  await page.goto(`${origin}/settings/`, { waitUntil: "networkidle" });
  await page.getByText("ログアウト", { exact: true }).first().click();
  await page.getByRole("button", { name: "ログアウトする" }).click();

  await page.waitForURL((url) => url.pathname.includes("/login"), { timeout: 5000 }).catch(() => {
    fail(`ログアウトしてもログイン画面へ戻らない（現在地 ${pathOf(page)}）`);
  });
  if (pathOf(page) === "/login") pass("ログアウトでログイン画面へ戻る");

  const state = await readState(page);
  if (state.isAuthenticated !== false) fail("ログアウトしてもログイン状態が残っている");
  else if (!state.persons?.some((p) => p.name === "残るべき名刺")) {
    fail("ログアウトで業務データまで消えている");
  } else {
    pass("ログアウトしても業務データは残る");
  }
  await context.close();
}

// ===========================================================================
// 5. 自動ログアウト
// ===========================================================================
console.log("\n5. 自動ログアウト");
{
  // 最後の操作が30分前＝15分の設定を超えている状態でアプリを開き直す
  const staleAt = new Date(Date.now() - 30 * 60_000).toISOString();
  const { context, page } = await newSession(loggedInState({ lastActiveAt: staleAt, autoLogoutMinutes: 15 }));
  await page.goto(`${origin}/`, { waitUntil: "networkidle" });
  await page.waitForTimeout(800);

  if (pathOf(page) !== "/login") {
    fail(`無操作30分後に開き直してもログアウトされていない（現在地 ${pathOf(page)}）`);
  } else {
    pass("閉じている間に時間切れになっていればログアウトされる");
  }
  await context.close();
}
{
  // 制限内なら当然ログインしたまま
  const recentAt = new Date(Date.now() - 60_000).toISOString();
  const { context, page } = await newSession(loggedInState({ lastActiveAt: recentAt, autoLogoutMinutes: 15 }));
  await page.goto(`${origin}/`, { waitUntil: "networkidle" });
  await page.waitForTimeout(800);
  if (pathOf(page) === "/login") fail("まだ制限時間内なのにログアウトされている");
  else pass("制限時間内ならログインしたまま");
  await context.close();
}
{
  // 「しない」に設定していれば、どれだけ経ってもログアウトしない
  const ancientAt = new Date(Date.now() - 7 * 86400_000).toISOString();
  const { context, page } = await newSession(loggedInState({ lastActiveAt: ancientAt, autoLogoutMinutes: null }));
  await page.goto(`${origin}/`, { waitUntil: "networkidle" });
  await page.waitForTimeout(800);
  if (pathOf(page) === "/login") fail("自動ログアウトを「しない」にしてもログアウトされる");
  else pass("自動ログアウトを「しない」にすれば維持される");

  /*
   * 「しない」から「15分」へ戻したときに、その場でログアウトさせられないこと。
   * 「しない」の間は操作時刻を記録していないので、素朴に実装すると何時間も前の
   * 記録と比べられて、選んだ瞬間にログアウトする。
   */
  await page.goto(`${origin}/settings/`, { waitUntil: "networkidle" });
  await page.getByText("自動ログアウト").first().click();
  await page.getByRole("button", { name: "15分" }).click();
  await page.waitForTimeout(1000);
  if (pathOf(page) === "/login") fail("自動ログアウトを「しない」から戻した瞬間にログアウトされる");
  else pass("自動ログアウトを設定し直してもその場でログアウトされない");
  await context.close();
}

// ===========================================================================
// 6. アカウント削除の行き先
// ===========================================================================
console.log("\n6. アカウント削除の行き先");
{
  const { context, page } = await newSession(loggedInState());
  await page.goto(`${origin}/settings/`, { waitUntil: "networkidle" });
  await page.getByText("アカウント削除").first().click();
  await page.getByRole("button", { name: "削除に進む" }).click();
  await page.getByPlaceholder("削除").fill("削除");
  await page.getByRole("button", { name: "完全に削除する" }).click();

  await page.waitForURL((url) => url.pathname.includes("/login"), { timeout: 5000 }).catch(() => {
    fail(`アカウント削除後にログイン画面へ行かない（現在地 ${pathOf(page)}）`);
  });
  if (pathOf(page) === "/login") pass("アカウント削除の行き先がログイン画面になっている");

  const state = await readState(page);
  if (state.persons?.length) fail("アカウント削除後も業務データが残っている");
  else pass("アカウント削除で業務データも消える");
  await context.close();
}

await browser.close();
server.close();

if (failures.length > 0) {
  console.error(`\n認証まわりの不備: ${failures.length}件\n`);
  process.exit(1);
}
console.log("\nログイン・アカウント作成・招待・自動ログアウトはすべて期待どおり\n");
