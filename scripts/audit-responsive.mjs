/**
 * レスポンシブ検証スクリプト。out/（静的ビルド成果物）を実際にブラウザで開き、
 * 全ルート×各画面幅で「横スクロールが出ていないか」を機械的に検査する。
 *
 * 目視だけだと40画面×5幅=200通りを見落としなく確認するのが現実的でないため、
 * 破綻の代表的な症状である横方向のはみ出しだけでも自動で潰せるようにしておく。
 * はみ出している場合は原因になっている要素まで特定して出力する。
 *
 * 使い方:
 *   npm run build && npm run audit:responsive
 *   npm run audit:responsive -- --shots   （併せてスクリーンショットも保存）
 */

import { createServer } from "node:http";
import { readFile, mkdir, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const projectRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(projectRoot, "out");
const shotDir = path.join(projectRoot, ".responsive-shots");
const saveShots = process.argv.includes("--shots");

/*
 * 検証する画面幅。
 * 375 : iPhone SE/13 mini 相当。最も狭い実機
 * 480 : シェルの据え置き上限。ここまでは従来と1px も変わらないこと
 * 640 : 1段目のブレークポイント直後
 * 768 : 2段目。タブレット縦
 * 1023: サイドバー化の直前。下部タブ＋幅制限のままである最後の幅
 * 1024: サイドバー化の境界ちょうど。本文が最も狭くなる（1024-240=784px）ので
 *       PC幅ではみ出しが起きるならまずここに出る
 * 1280: 一般的なノートPC。サイドバー＋全幅
 */
const widths = [375, 480, 640, 768, 1023, 1024, 1280];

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

/** out/ を配信する最小の静的サーバー。trailingSlash:true なので dir/index.html を返す */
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

/** out/ を走査して、index.html を持つディレクトリ＝ルートとして列挙する */
async function collectRoutes(dir = outDir, prefix = "/") {
  const entries = await readdir(dir, { withFileTypes: true });
  const routes = entries.some((e) => e.isFile() && e.name === "index.html") ? [prefix] : [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name === "_next") continue;
    routes.push(...(await collectRoutes(path.join(dir, entry.name), `${prefix}${entry.name}/`)));
  }
  return routes;
}

const routes = (await collectRoutes()).sort();

/** 地図タイルの代わりに返す透明な1x1のPNG。 */
const BLANK_TILE = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);
if (saveShots) await mkdir(shotDir, { recursive: true });

const browser = await chromium.launch();
const findings = [];

console.log(`\n${routes.length}ルート × ${widths.length}幅 を検査します (${origin})\n`);

for (const width of widths) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
  /*
   * オンボーディング未完了だと (tabs) 配下が /onboarding へリダイレクトされてしまい、
   * 本来見たい画面が検査できない。zustandのpersistキーに完了済み状態を先に入れておく。
   */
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

  /*
   * 町民管理の地図（Leaflet）は OpenStreetMap のタイルを取りに行く。レイアウトの
   * 検査に外部サービスの可用性と回線速度を持ち込みたくないので、透明な1x1画像を
   * 返して代える。地図コンテナの大きさは変わらないため、はみ出しの検査には影響しない。
   */
  await context.route("**://*.tile.openstreetmap.org/**", (route) =>
    route.fulfill({ status: 200, contentType: "image/png", body: BLANK_TILE })
  );
  await context.route("**://tile.openstreetmap.org/**", (route) =>
    route.fulfill({ status: 200, contentType: "image/png", body: BLANK_TILE })
  );

  const page = await context.newPage();
  for (const route of routes) {
    await page.goto(`${origin}${route}`, { waitUntil: "networkidle" });

    const result = await page.evaluate(() => {
      const doc = document.documentElement;
      const overflow = doc.scrollWidth - doc.clientWidth;
      if (overflow <= 0) return { overflow: 0, culprits: [] };
      // はみ出しているときは、ビューポート右端を超えている要素を特定する
      const culprits = [];
      for (const el of document.querySelectorAll("body *")) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.right <= doc.clientWidth + 1) continue;
        culprits.push({
          tag: el.tagName.toLowerCase(),
          cls: (typeof el.className === "string" ? el.className : "").slice(0, 90),
          right: Math.round(r.right),
        });
        if (culprits.length >= 3) break;
      }
      return { overflow, culprits };
    });

    if (result.overflow > 0) {
      findings.push({ route, width, ...result });
      console.log(`  ✗ ${width}px ${route} — ${result.overflow}px はみ出し`);
      for (const c of result.culprits) console.log(`      <${c.tag} class="${c.cls}"> right=${c.right}`);
    }

    if (saveShots) {
      /*
       * networkidle だけだと、秘書アバターのように後から差し込まれる画像が
       * 間に合わずプレースホルダのまま写ることがある。撮影ごとに写ったり
       * 写らなかったりすると compare-narrow-shots の画素比較が誤検出するため、
       * 読み込み中の画像が無くなるまで待ってから撮る。
       */
      await page
        .waitForFunction(() => [...document.images].every((img) => img.complete), null, { timeout: 5000 })
        .catch(() => {});
      const name = `${width}_${route.replace(/\//g, "_") || "_root"}.png`;
      await page.screenshot({ path: path.join(shotDir, name), fullPage: false });
    }
  }
  console.log(`  ${width}px: 検査完了`);
  await context.close();
}

await browser.close();
server.close();

if (findings.length > 0) {
  console.error(`\n横スクロールの発生: ${findings.length}件\n`);
  process.exit(1);
}
console.log(`\n横スクロールの発生なし（${routes.length * widths.length}通り）\n`);
