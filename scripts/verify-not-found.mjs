/**
 * 404画面の検証スクリプト。
 *
 * app/not-found.tsx が無いとNext.js組み込みのフォールバック（英語・白背景・ナビ無し）に
 * 戻ってしまうが、その状態でもビルドは通るしlintも黙っている。存在しないURLを実際に
 * 開いて「日本語で・アプリの枠の中に・ホームへの導線付きで」出ることを機械的に見る。
 *
 * 使い方:
 *   npm run build && npm run verify:not-found
 */

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const projectRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(projectRoot, "out");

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

/*
 * out/ を配信し、どのファイルにも当たらないパスでは 404.html を返す。
 * 静的ホスティング（GitHub Pages・Nginx等）が未知のパスで 404.html を出すのと
 * 同じ挙動にしないと、この画面自体を検査できない。
 */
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

  try {
    const body = await readFile(path.join(outDir, "404.html"));
    res.writeHead(404, { "content-type": "text/html; charset=utf-8" });
    res.end(body);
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

console.log(`\n404画面の検証 (${origin})\n`);

/*
 * 375px: スマホ。下部タブが出ること
 * 1280px: PC。サイドバーが出ること
 */
for (const width of [375, 1280]) {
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
  const page = await context.newPage();
  await page.goto(`${origin}/kono-page-wa-sonzai-shinai/`, { waitUntil: "networkidle" });

  const seen = await page.evaluate(() => ({
    heading: document.querySelector("h1")?.textContent?.trim() ?? "",
    bodyText: document.body.innerText,
    bg: getComputedStyle(document.body).backgroundColor,
    homeLink: [...document.querySelectorAll("a")].some((a) => new URL(a.href).pathname.replace(/\/+$/, "") === ""),
    hasBottomNav: !!document.querySelector('[data-testid="bottom-nav"]'),
    bottomNavVisible: (() => {
      const el = document.querySelector('[data-testid="bottom-nav"]');
      return el ? getComputedStyle(el).display !== "none" : false;
    })(),
    sideNavVisible: (() => {
      const el = document.querySelector('[data-testid="side-nav"]');
      return el ? getComputedStyle(el).display !== "none" : false;
    })(),
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }));

  // 日本語で出ていること（組み込みフォールバックは "This page could not be found."）
  if (!/[ぁ-んァ-ヶ一-龠]/.test(seen.heading)) {
    fail(`${width}px: 見出しが日本語でない（"${seen.heading}"）`);
  }
  if (seen.bodyText.includes("This page could not be found")) {
    fail(`${width}px: Next.js組み込みの英語フォールバックが出ている`);
  }
  if (!seen.homeLink) {
    fail(`${width}px: ホームへ戻るリンクが無い`);
  }
  // 他画面と同じ背景（scaffold-bg #f4f6f9）であること。組み込みは白。
  if (seen.bg !== "rgb(244, 246, 249)") {
    fail(`${width}px: 背景が他画面と違う（${seen.bg}／期待 rgb(244, 246, 249)）`);
  }
  if (seen.overflow > 0) {
    fail(`${width}px: 横スクロールが出ている（${seen.overflow}px）`);
  }

  if (width < 1024) {
    if (!seen.bottomNavVisible) fail(`${width}px: 下部タブが出ていない`);
    if (seen.sideNavVisible) fail(`${width}px: サイドバーが出ている`);
  } else {
    if (!seen.sideNavVisible) fail(`${width}px: サイドバーが出ていない`);
    if (seen.bottomNavVisible) fail(`${width}px: 下部タブが出ている（PC幅では隠す）`);
  }

  console.log(`  ${width}px: 検査完了`);
  await context.close();
}

await browser.close();
server.close();

if (failures.length > 0) {
  console.error(`\n404画面の不備: ${failures.length}件\n`);
  process.exit(1);
}
console.log("\n404画面は日本語・アプリの枠内・ホーム導線あり\n");
