/**
 * ナビの「選択中ハイライト」を検証するスクリプト。
 *
 * trailingSlash:true のため usePathname() は "/settings/" と末尾スラッシュ付きで返る。
 * href 側は "/settings" なので素の === で比べると永久に一致せず、"/" だけが偶然
 * 一致してホームタブしか光らない、という不具合を踏んだ。同じ踏み方を二度としないよう、
 * 実際にビルド成果物をブラウザで開いて aria-current="page" の付き方を機械的に確認する。
 *
 * 見るのは3点。
 *   1. その画面に居るとき、対応するナビ項目が光っていること
 *   2. 子ページ（/settings/profile/ など）でも親項目が光ること（前方一致）
 *   3. ナビ項目の配下でない画面（/contacts/ など）では何も光らないこと
 *      ＝ ホームを前方一致にすると全画面で光ってしまうので、その退行を検出する
 *
 * SideNav と BottomNav で検査範囲が違う点に注意。
 *   SideNav  … app/layout.tsx（ルート）にあるので全画面に出る。子ページも検査できる
 *   BottomNav… app/(tabs)/layout.tsx にあるので4つのタブ画面と、404画面
 *               （app/not-found.tsx が (tabs) の外にあるため自前で置いている）に出る。
 *               通常の子ページには下部タブが無いので、前方一致は404経由でのみ検査できる
 *
 * 使い方:
 *   npm run build && npm run verify:nav
 */

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const projectRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(projectRoot, "out");

const normalizePath = (p) => p.replace(/\/+$/, "") || "/";

/**
 * SideNav（全画面に出る）で検査するケース。
 * expect は光っているべきナビ項目の href。null なら「どれも光らないこと」。
 */
const sidebarCases = [
  // --- タブ画面そのもの ---
  { url: "/", expect: "/", note: "ホーム" },
  { url: "/secretary/", expect: "/secretary", note: "秘書" },
  { url: "/council-prep/", expect: "/council-prep", note: "議会準備" },
  { url: "/settings/", expect: "/settings", note: "設定" },

  // --- 子ページ。前方一致で親項目が光ること ---
  { url: "/settings/profile/", expect: "/settings", note: "設定の子（プロフィール）" },
  { url: "/settings/plan/", expect: "/settings", note: "設定の子（プラン）" },
  { url: "/settings/plan/invoice/", expect: "/settings", note: "設定の孫（インボイス）" },
  { url: "/settings/legal/tokushoho/", expect: "/settings", note: "設定の孫（特商法）" },
  { url: "/council-prep/expense-report/", expect: "/council-prep", note: "議会準備の子（経費報告書）" },
  { url: "/council-prep/templates/", expect: "/council-prep", note: "議会準備の子（テンプレート）" },
  { url: "/council-prep/general-question/", expect: "/council-prep", note: "議会準備の子（一般質問）" },

  // --- ナビ項目の配下でない画面。ホームが前方一致で光る退行を検出する ---
  { url: "/contacts/", expect: null, note: "連絡先（どのタブの配下でもない）" },
  { url: "/todo/", expect: null, note: "TODO" },
  { url: "/expense/", expect: null, note: "経費" },
  { url: "/posting/", expect: null, note: "投稿" },
  { url: "/calendar/", expect: null, note: "カレンダー" },
  { url: "/notifications/", expect: null, note: "通知" },
];

/**
 * BottomNav で検査するケース。通常の子ページには下部タブが出ないが、
 * 404画面（app/not-found.tsx）だけは自前で BottomNav を置いているので、
 * 前方一致の挙動もそこで検査できる。
 */
const bottomNavCases = [
  // --- タブ画面そのもの ---
  { url: "/", expect: "/", note: "ホーム" },
  { url: "/secretary/", expect: "/secretary", note: "秘書" },
  { url: "/council-prep/", expect: "/council-prep", note: "議会準備" },
  { url: "/settings/", expect: "/settings", note: "設定" },

  // --- 404画面。タブの配下なら親が光り、そうでなければ何も光らない ---
  { url: "/settings/no-such-page/", expect: "/settings", note: "404（設定の配下）" },
  { url: "/council-prep/no-such-page/", expect: "/council-prep", note: "404（議会準備の配下）" },
  { url: "/no-such-page/", expect: null, note: "404（どのタブの配下でもない）" },
];

/**
 * 前方一致がスラッシュ区切りで判定されていることを確認するパス。
 * いずれも「タブのhrefで始まるが別物」で、実在しないので404画面になる。
 * 素の startsWith で判定しているとここでタブが光る。
 */
const misMatchUrls = ["/settings-foo/", "/council-prep-x/", "/secretaryy/"];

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

  /*
   * 見つからないパスは 404.html を返す。存在しないURLでもナビは描画されるので、
   * "/settings-foo/" のような「項目名で始まるが別物」のパスで誤ってハイライトが
   * 点かないこと（前方一致をスラッシュ区切りで判定できていること）を検査するために使う。
   */
  try {
    const body = await readFile(path.join(outDir, "404.html"));
    res.writeHead(404, { "content-type": mime[".html"] });
    res.end(body);
    return;
  } catch {
    res.writeHead(404).end("not found");
  }
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch();
const failures = [];
const fail = (msg) => {
  failures.push(msg);
  console.log(`  ✗ ${msg}`);
};

/** オンボーディング済みの状態で開く。未完了だと (tabs) 配下が /onboarding へ飛ぶ */
async function newContext(width) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
  await context.addInitScript(() => {
    window.localStorage.setItem(
      "enroot-app-storage",
      JSON.stringify({
        // ログインが要るようになったので、認証済みの状態から始める
        state: { onboardingComplete: true, hasOpenedHome: true, isAuthenticated: true, sessionStartedAt: new Date().toISOString(), privacyNoticeAcknowledged: true },
        version: 1,
      })
    );
  });
  return context;
}

/**
 * 指定のナビ内で aria-current="page" が付いているリンクの href を返す。
 * 0件なら null、2件以上なら例外的な状態として配列をそのまま返す。
 */
async function highlightedHrefs(page, navSel) {
  const links = await page.locator(`${navSel} a[aria-current="page"]`).all();
  const hrefs = [];
  for (const link of links) {
    hrefs.push(normalizePath(new URL(await link.getAttribute("href"), origin).pathname));
  }
  return hrefs;
}

async function runCases({ width, navSel, navName, cases, requireNavVisible = true }) {
  const context = await newContext(width);
  const page = await context.newPage();

  for (const { url, expect, note } of cases) {
    await page.goto(`${origin}${url}`, { waitUntil: "networkidle" });

    if (requireNavVisible && !(await page.locator(navSel).isVisible())) {
      fail(`${navName} ${width}px ${url}: ナビ自体が表示されていない（${note}）`);
      continue;
    }

    const hrefs = await highlightedHrefs(page, navSel);

    if (expect === null) {
      if (hrefs.length !== 0) {
        fail(`${navName} ${width}px ${url}: 何も光らないはずが ${hrefs.join(", ")} が光っている（${note}）`);
      }
      continue;
    }

    if (hrefs.length === 0) {
      fail(`${navName} ${width}px ${url}: ${expect} が光っていない（${note}）`);
    } else if (hrefs.length > 1) {
      fail(`${navName} ${width}px ${url}: ${hrefs.length}件光っている[${hrefs.join(", ")}]（1件であること・${note}）`);
    } else if (hrefs[0] !== normalizePath(expect)) {
      fail(`${navName} ${width}px ${url}: 光っているのは ${hrefs[0]}（期待 ${expect}・${note}）`);
    }
  }

  await context.close();
}

console.log(`\nナビの選択中ハイライト検証 (${origin})\n`);

// --- PC幅: サイドバー。全画面に出るので子ページまで検査する -----------------
await runCases({
  width: 1280,
  navSel: '[data-testid="side-nav"]',
  navName: "サイドバー",
  cases: sidebarCases,
});
console.log(`  サイドバー 1280px: ${sidebarCases.length}件 検査完了`);

// --- スマホ幅: 下部タブ。(tabs)配下の4画面のみ ------------------------------
await runCases({
  width: 375,
  navSel: '[data-testid="bottom-nav"]',
  navName: "下部タブ",
  cases: bottomNavCases,
});
console.log(`  下部タブ 375px: ${bottomNavCases.length}件 検査完了`);

// --- 前方一致がスラッシュ区切りで判定されていること -------------------------
/*
 * "/settings-foo/" は "/settings" で始まるが別のパス。単純な startsWith で
 * 判定していると設定タブが光ってしまう。実在しないルートなので404画面になるが、
 * サイドバーはルートレイアウト、下部タブは not-found.tsx が自前で置いているため、
 * どちらもそこに描画される。両方を検査する。
 */
for (const { width, navSel, navName } of [
  { width: 1280, navSel: '[data-testid="side-nav"]', navName: "サイドバー" },
  { width: 375, navSel: '[data-testid="bottom-nav"]', navName: "下部タブ" },
]) {
  const context = await newContext(width);
  const page = await context.newPage();
  for (const url of misMatchUrls) {
    await page.goto(`${origin}${url}`, { waitUntil: "networkidle" });

    // ナビ自体が出ていないと、光っていないことの検査が素通りしてしまう
    if (!(await page.locator(navSel).isVisible())) {
      fail(`${navName} ${width}px ${url}: ナビ自体が表示されていない（誤マッチ検査が成立しない）`);
      continue;
    }

    const hrefs = await highlightedHrefs(page, navSel);
    if (hrefs.length !== 0) {
      fail(`${navName} ${width}px ${url}: 別パスなのに ${hrefs.join(", ")} が光っている（前方一致はスラッシュ区切りで判定すること）`);
    }
  }
  console.log(`  ${navName} ${width}px: 前方一致の誤マッチ検査 ${misMatchUrls.length}件 完了`);
  await context.close();
}

await browser.close();
server.close();

if (failures.length > 0) {
  console.error(`\nハイライトの不備: ${failures.length}件\n`);
  process.exit(1);
}
console.log("\nナビのハイライトはすべて期待どおり\n");
