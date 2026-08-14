/**
 * PC幅のサイドバーナビを検証するスクリプト。
 *
 * レスポンシブの回帰は audit:responsive（横スクロールの有無）と
 * verify:narrow（スマホ幅の画素一致）で見ているが、どちらも
 * 「PC幅でサイドバーが出ていて、下部タブが消えていて、4画面に飛べる」
 * ことまでは見ない。ブレークポイントの指定ミスは目視だと
 * 「たまたま今見ている幅では正しい」で通ってしまうので、境界の
 * 1023/1024px をまたいで機械的に確認する。
 *
 * 使い方:
 *   npm run build && npm run verify:sidebar
 */

import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const projectRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(projectRoot, "out");

/** サイドバーに出る4項目。components/navItems.ts と同じ順・同じ href であること */
const navItems = [
  { href: "/secretary", label: "秘書" },
  { href: "/", label: "ホーム" },
  { href: "/council-prep", label: "議会準備" },
  { href: "/settings", label: "設定" },
];

/*
 * 末尾スラッシュを落として比較する。trailingSlash:true のビルドでは
 * 静的ファイルが /settings/ に置かれる一方、クライアント側のルーター遷移では
 * pathname が /settings になるため、そのまま比較すると別物として扱われてしまう。
 */
const normalizePath = (p) => p.replace(/\/+$/, "") || "/";

/*
 * 1023 : サイドバー化の直前。ここまでは従来どおり下部タブだけ
 * 1024 : サイドバー化の境界ちょうど
 * 1440 : 一般的なノートPC
 */
const desktopWidths = [1024, 1440];
const mobileWidths = [375, 768, 1023];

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

const sidebarSel = '[data-testid="side-nav"]';
const bottomNavSel = '[data-testid="bottom-nav"]';

console.log(`\nPC幅のサイドバー検証 (${origin})\n`);

// --- 1024px未満: 下部タブのみ・本文は画面いっぱい -------------------------
for (const width of mobileWidths) {
  const context = await newContext(width);
  const page = await context.newPage();
  await page.goto(`${origin}/`, { waitUntil: "networkidle" });

  if (await page.locator(sidebarSel).isVisible()) {
    fail(`${width}px: サイドバーが表示されている（1024px未満では出さない）`);
  }
  if (!(await page.locator(bottomNavSel).isVisible())) {
    fail(`${width}px: 下部タブが表示されていない（1024px未満では従来どおり出す）`);
  }

  /*
   * 本文が画面幅いっぱいであること。かつて480/640/768pxで中央寄せしていた名残が
   * 復活すると、768/1023pxのようなタブレット幅で左右に何もない帯が出る。
   * 幅の合計だけ見ると padding と区別が付かないので、左右の端で判定する。
   */
  const geom = await page.evaluate(() => {
    const content = document.querySelector('[data-testid="app-shell-content"]');
    if (!content) return null;
    const r = content.getBoundingClientRect();
    return { left: Math.round(r.left), right: Math.round(r.right), viewport: document.documentElement.clientWidth };
  });

  if (!geom) {
    fail(`${width}px: 本文コンテナが見つからない`);
  } else if (geom.left > 1 || Math.abs(geom.right - geom.viewport) > 1) {
    fail(`${width}px: 本文が画面いっぱいでない（左端 ${geom.left} / 右端 ${geom.right} / 画面 ${geom.viewport}）`);
  }

  await context.close();
}
console.log(`  1024px未満(${mobileWidths.join("/")}px): 検査完了`);

// --- オンボーディングはPC幅でもナビを出さない ---------------------------
{
  const context = await newContext(1440);
  const page = await context.newPage();
  /*
   * オンボーディング未完了の状態に差し替えてから開く。完了済みだと(tabs)側へ
   * 弾かれる可能性があり、オンボーディング画面自体を検査できない。
   *
   * ストレージごと消してしまうとログインもしていない扱いになり、AuthGateに
   * /login へ送られてしまうので、ログイン済みのままオンボーディングだけ
   * 未完了にする。
   */
  await page.addInitScript(() =>
    window.localStorage.setItem(
      "enroot-app-storage",
      JSON.stringify({
        state: { onboardingComplete: false, hasOpenedHome: false, isAuthenticated: true, sessionStartedAt: new Date().toISOString(), privacyNoticeAcknowledged: true },
        version: 1,
      })
    )
  );
  await page.goto(`${origin}/onboarding/`, { waitUntil: "networkidle" });

  if (await page.locator(sidebarSel).isVisible()) {
    fail("1440px /onboarding: サイドバーが表示されている（初期設定中は各機能への導線を出さない）");
  }
  console.log("  1440px /onboarding: 検査完了");
  await context.close();
}

// --- 1024px以上: サイドバー表示・下部タブ非表示・本文全幅 -----------------
for (const width of desktopWidths) {
  const context = await newContext(width);
  const page = await context.newPage();
  await page.goto(`${origin}/`, { waitUntil: "networkidle" });

  if (!(await page.locator(sidebarSel).isVisible())) {
    fail(`${width}px: サイドバーが表示されていない`);
  }
  if (await page.locator(bottomNavSel).isVisible()) {
    fail(`${width}px: 下部タブが表示されている（サイドバーと重複するため隠す）`);
  }

  /*
   * 本文がサイドバーの右端から画面右端までを占めていること。
   * 「896pxで頭打ち」の状態を退行として検出する。
   */
  const geom = await page.evaluate((sel) => {
    const side = document.querySelector(sel);
    const content = document.querySelector('[data-testid="app-shell-content"]');
    if (!side || !content) return null;
    return {
      sideRight: Math.round(side.getBoundingClientRect().right),
      contentLeft: Math.round(content.getBoundingClientRect().left),
      contentRight: Math.round(content.getBoundingClientRect().right),
      viewport: document.documentElement.clientWidth,
    };
  }, sidebarSel);

  if (!geom) {
    fail(`${width}px: サイドバーか本文コンテナが見つからない`);
  } else {
    if (Math.abs(geom.contentLeft - geom.sideRight) > 1) {
      fail(`${width}px: 本文の左端(${geom.contentLeft})がサイドバー右端(${geom.sideRight})と接していない`);
    }
    if (Math.abs(geom.contentRight - geom.viewport) > 1) {
      fail(`${width}px: 本文が画面右端まで広がっていない（右端 ${geom.contentRight} / 画面 ${geom.viewport}）`);
    }
  }

  // 4項目すべてに遷移でき、遷移先で自分がハイライトされること
  for (const { href, label } of navItems) {
    const link = page.locator(`${sidebarSel} a`).filter({ hasText: label }).first();
    /*
     * count() は locator の他のメソッドと違い auto-wait しない。直前の項目をクリックした
     * 直後はクライアントルーターがDOMを差し替えている最中で、そこで数えると実際には
     * リンクがあるのに0件になる（実測で4回中3回failする程度には起きる）。
     * 出現を待ってから先へ進める。
     */
    try {
      await link.waitFor({ state: "visible", timeout: 5000 });
    } catch {
      fail(`${width}px: サイドバーに ${label} のリンクが無い`);
      continue;
    }
    const linkHref = normalizePath(new URL(await link.getAttribute("href"), origin).pathname);
    if (linkHref !== normalizePath(href)) {
      fail(`${width}px: ${label} のリンク先が ${linkHref}（期待 ${href}）`);
      continue;
    }

    await link.click();
    try {
      // クライアント側ルーターの遷移はページ読み込みを伴わないので、
      // URLがその場で書き換わるのを待つ（待たずに読むと1つ前のパスを見てしまう）。
      await page.waitForURL((url) => normalizePath(url.pathname) === normalizePath(href), { timeout: 5000 });
    } catch {
      fail(`${width}px: ${label} をクリックしたが ${normalizePath(new URL(page.url()).pathname)} に居る（期待 ${href}）`);
      continue;
    }

    /*
     * ハイライトが「ちょうど1件、遷移先の項目に付く」ところまで待つ。
     *
     * aria-current の付け替えはURLの書き換えより後の再レンダリングで起き、しかも
     * 前の項目から外れるのと次の項目に付くのが同時ではない。その谷間で数えると
     * 0件になるため、locator の件数を一度きり読む書き方だと実装が正しくても落ちる
     * （実測で6回中5回）。最終的に落ち着いた状態を待ってから判定する。
     */
    try {
      await page.waitForFunction(
        ({ sel, want }) => {
          const els = document.querySelectorAll(`${sel} a[aria-current="page"]`);
          if (els.length !== 1) return false;
          const path = new URL(els[0].getAttribute("href"), location.origin).pathname;
          return (path.replace(/\/+$/, "") || "/") === want;
        },
        { sel: sidebarSel, want: normalizePath(href) },
        { timeout: 5000 }
      );
    } catch {
      // 落ちたときに原因を追えるよう、その時点で実際に何が居るのかを添える
      const state = await page.evaluate((sel) => {
        const els = [...document.querySelectorAll(`${sel} a[aria-current="page"]`)];
        return {
          path: location.pathname,
          sidebar: !!document.querySelector(sel),
          highlighted: els.map((e) => e.getAttribute("href")),
        };
      }, sidebarSel);
      fail(
        `${width}px: ${label} のハイライトが期待どおりにならない` +
          ` [実際のパス=${state.path} サイドバー有無=${state.sidebar}` +
          ` 光っている項目=${state.highlighted.length ? state.highlighted.join(", ") : "なし"}]`
      );
    }
  }

  console.log(`  ${width}px: 検査完了`);
  await context.close();
}

// --- 印刷時はサイドバーもシェルの幅制限も消えること -----------------------
{
  const context = await newContext(1280);
  const page = await context.newPage();
  // 経費報告書はPC幅から印刷される画面。report-print-area を持つ代表として使う。
  await page.goto(`${origin}/expense/report/`, { waitUntil: "networkidle" });
  await page.emulateMedia({ media: "print" });

  const printed = await page.evaluate(() => {
    const style = (sel) => {
      const el = document.querySelector(sel);
      return el ? getComputedStyle(el) : null;
    };
    const side = style('[data-testid="side-nav"]');
    const content = style(".app-shell-content");
    const frame = style(".app-frame");
    return {
      sideDisplay: side ? side.display : "(要素なし)",
      contentMaxWidth: content ? content.maxWidth : null,
      contentOverflow: content ? content.overflow : null,
      frameMaxWidth: frame ? frame.maxWidth : null,
      hasPrintArea: !!document.querySelector(".report-print-area"),
    };
  });

  if (printed.sideDisplay !== "none") {
    fail(`印刷時にサイドバーが残っている（display: ${printed.sideDisplay}）。紙の左端にナビ帯が載る`);
  }
  if (printed.contentMaxWidth !== "none") {
    fail(`印刷時に本文コンテナの max-width が ${printed.contentMaxWidth} で残っている`);
  }
  if (printed.contentOverflow !== "visible") {
    fail(`印刷時に本文コンテナの overflow が ${printed.contentOverflow} のまま（1ページ目で切れる）`);
  }
  if (printed.frameMaxWidth !== "none") {
    fail(`印刷時に app-frame の max-width が ${printed.frameMaxWidth} で残っている`);
  }
  if (!printed.hasPrintArea) {
    fail("経費報告書に report-print-area が無い（検査対象の前提が崩れている）");
  }

  console.log("  印刷(1280px /expense/report): 検査完了");
  await context.close();
}

await browser.close();
server.close();

if (failures.length > 0) {
  console.error(`\nサイドバーの不備: ${failures.length}件\n`);
  process.exit(1);
}
console.log("\nサイドバーの表示・遷移・ハイライトすべて期待どおり\n");
