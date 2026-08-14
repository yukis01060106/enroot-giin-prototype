/**
 * PWA関連のビルド成果物を検証するスクリプト。`npm run build` 後に実行する。
 *
 * このリポジトリにはテストランナーが無く、PWAの成否は「out/配下に何がどのパスで
 * 出たか」でしか確認できない（manifestの中身もbasePathの付き方もビルド後に確定する）。
 * とくにGitHub Pages配信（DEPLOY_TARGET=gh-pages）ではパスが/enroot-giin-prototype/
 * 配下にずれるため、通常ビルドで通ってもgh-pagesビルドで壊れる、という取りこぼしが
 * 起きやすい。両方のビルドで機械的に確かめられるようにしておく。
 *
 * 使い方:
 *   npm run build && npm run verify:pwa
 *   DEPLOY_TARGET=gh-pages npm run build && DEPLOY_TARGET=gh-pages npm run verify:pwa
 */

import { readFile, access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const projectRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(projectRoot, "out");

// next.config.ts と同じ判定。ここがずれると検証にならないので値も揃えておく。
const isGhPages = process.env.DEPLOY_TARGET === "gh-pages";
const basePath = isGhPages ? "/enroot-giin-prototype" : "";

const failures = [];
const checks = [];

function check(label, condition, detail = "") {
  if (condition) {
    checks.push(`  ok   ${label}`);
  } else {
    failures.push(`${label}${detail ? ` — ${detail}` : ""}`);
    checks.push(`  FAIL ${label}${detail ? ` — ${detail}` : ""}`);
  }
}

async function exists(relPath) {
  try {
    await access(path.join(outDir, relPath));
    return true;
  } catch {
    return false;
  }
}

/** manifest内の絶対パス（/foo）を out/ 配下の相対パスに直す */
function toOutPath(urlPath) {
  if (!urlPath.startsWith(`${basePath}/`)) return null;
  return urlPath.slice(basePath.length + 1);
}

console.log(`\nPWAビルド検証 (basePath: "${basePath || "(なし)"}")\n`);

// ---- manifest ----
const manifestRaw = await readFile(path.join(outDir, "manifest.webmanifest"), "utf8").catch(() => null);
check("out/manifest.webmanifest が出力されている", manifestRaw !== null);

if (manifestRaw) {
  let manifest = null;
  try {
    manifest = JSON.parse(manifestRaw);
  } catch (e) {
    check("manifest.webmanifest がJSONとして妥当", false, e.message);
  }

  if (manifest) {
    check("name が仕様どおり", manifest.name === "En Root ─ 議員エディション", `actual: ${manifest.name}`);
    check("short_name が仕様どおり", manifest.short_name === "En Root", `actual: ${manifest.short_name}`);
    check(
      "description が仕様どおり",
      manifest.description === "地方議員のための活動管理・AI秘書アプリ",
      `actual: ${manifest.description}`
    );
    check("lang が ja", manifest.lang === "ja", `actual: ${manifest.lang}`);
    check("display が standalone", manifest.display === "standalone", `actual: ${manifest.display}`);
    check("theme_color が #1565c0", manifest.theme_color === "#1565c0", `actual: ${manifest.theme_color}`);
    check(
      "background_color が #f4f6f9",
      manifest.background_color === "#f4f6f9",
      `actual: ${manifest.background_color}`
    );

    // basePath解決。gh-pagesでは/enroot-giin-prototype/、通常は/になる。
    const expectedRoot = `${basePath}/`;
    check("start_url が basePath 配下", manifest.start_url === expectedRoot, `actual: ${manifest.start_url}`);
    check("scope が basePath 配下", manifest.scope === expectedRoot, `actual: ${manifest.scope}`);
    check("id が basePath 配下", manifest.id === expectedRoot, `actual: ${manifest.id}`);

    // アイコン: 宣言されたsrcが実際に out/ に存在するかまで見る。
    // パスが正しくてもファイルが無ければインストールできないため。
    const icons = manifest.icons ?? [];
    check("icons が4件宣言されている", icons.length === 4, `actual: ${icons.length}`);
    check(
      "192x192 のPNGアイコンがある（インストール可能判定の必須条件）",
      icons.some((i) => i.sizes === "192x192" && i.type === "image/png" && i.purpose === "any")
    );
    check("maskable アイコンが宣言されている", icons.some((i) => i.purpose === "maskable"));

    /*
     * 存在確認だけでは「192x192と宣言したPNGが実は512pxだった」「0バイトだった」を
     * 見逃す。宣言と実体の食い違いはインストール可能判定に直接効くので、
     * PNGは実寸と不透明性まで見る。
     */
    for (const icon of icons) {
      const rel = toOutPath(icon.src);
      if (rel === null) {
        check(`icon "${icon.src}" が basePath 配下`, false, `期待するprefix: ${basePath}/`);
        continue;
      }
      const found = await exists(rel);
      check(`icon "${icon.src}" の実体が out/ にある`, found);
      if (!found || icon.type !== "image/png") continue;

      const image = sharp(path.join(outDir, rel));
      const meta = await image.metadata();
      const [declaredW, declaredH] = icon.sizes.split("x").map(Number);
      check(
        `icon "${icon.src}" の実寸が宣言(${icon.sizes})と一致`,
        meta.width === declaredW && meta.height === declaredH,
        `actual: ${meta.width}x${meta.height}`
      );
      // iOS/Androidは透過部分を黒や白で埋めるため、透過が残っていると意図しない縁が出る
      check(`icon "${icon.src}" が不透明`, (await image.stats()).isOpaque);
    }

    /*
     * maskableのセーフゾーン検査。OSは中央80%の円（半径204.8px）の外側を
     * 切り落とす可能性がある。図柄（背景より明るい画素）が全てその円に収まるか、
     * 画素を走査して中心からの最大距離で判定する。
     */
    const maskable = icons.find((i) => i.purpose === "maskable");
    if (maskable && (await exists(toOutPath(maskable.src) ?? ""))) {
      const maskPath = path.join(outDir, toOutPath(maskable.src));
      const { data, info } = await sharp(maskPath)
        .greyscale()
        .raw()
        .toBuffer({ resolveWithObject: true });
      const cx = info.width / 2;
      const cy = info.height / 2;
      // 図柄は白(#ffffff)、背景は青系グラデーション。グレースケール値220超を図柄とみなす。
      let maxRadius = 0;
      for (let y = 0; y < info.height; y++) {
        for (let x = 0; x < info.width; x++) {
          if (data[y * info.width + x] <= 220) continue;
          const r = Math.hypot(x - cx, y - cy);
          if (r > maxRadius) maxRadius = r;
        }
      }
      const safeRadius = (info.width * 0.8) / 2;
      check(
        "maskable の図柄がセーフゾーン（中央80%円）に収まっている",
        maxRadius <= safeRadius,
        `図柄の最大半径 ${maxRadius.toFixed(1)}px / セーフゾーン半径 ${safeRadius.toFixed(1)}px`
      );
    }
  }
}

// ---- HTML側のmeta/link ----
const html = await readFile(path.join(outDir, "index.html"), "utf8").catch(() => null);
check("out/index.html が出力されている", html !== null);

if (html) {
  const manifestHref = `${basePath}/manifest.webmanifest`;
  check(
    `<link rel="manifest"> が ${manifestHref} を指している`,
    html.includes(`rel="manifest"`) && html.includes(`href="${manifestHref}"`)
  );
  // basePathの二重付与はgh-pagesビルドでのみ起こりうる典型的な事故なので明示的に潰す。
  check(
    "manifest の href に basePath が二重付与されていない",
    !html.includes(`${basePath}${basePath}/manifest.webmanifest`) || basePath === ""
  );

  check("apple-touch-icon が出力されている", html.includes(`rel="apple-touch-icon"`));
  /*
   * href=" でアンカーする。部分一致にすると、basePathが二重付与された
   * "/enroot-giin-prototype/enroot-giin-prototype/icons/..." も期待文字列を
   * 部分文字列として含むため通過してしまう。
   */
  check(
    `apple-touch-icon が ${basePath}/icons/apple-touch-icon.png を指している`,
    html.includes(`href="${basePath}/icons/apple-touch-icon.png"`)
  );
  // PNGアイコンのlinkもhrefでアンカーして二重付与を検出する
  for (const name of ["icon-192.png", "icon-512.png"]) {
    check(`<link rel="icon"> が ${basePath}/icons/${name} を指している`, html.includes(`href="${basePath}/icons/${name}"`));
  }

  // Next.js 16は新名称しか出さないため、旧名称はmetadata.otherで明示追加している。
  // 両方が出ていることを別々に確認する（OR判定にすると片方の欠落を見逃す）。
  check("mobile-web-app-capable が出力されている", html.includes(`name="mobile-web-app-capable" content="yes"`));
  check(
    "apple-mobile-web-app-capable（iOS16.3以前向け）が出力されている",
    html.includes(`name="apple-mobile-web-app-capable" content="yes"`)
  );
  /*
   * name属性まで含めて見る。content="En Root" の部分一致だと、同時に出力される
   * <meta name="application-name" content="En Root"> を拾ってしまい、
   * appleWebApp.title を消しても検査が通ってしまう。
   */
  check(
    "apple-mobile-web-app-title が En Root",
    html.includes(`name="apple-mobile-web-app-title" content="En Root"`)
  );
  check(
    "apple-mobile-web-app-status-bar-style が default",
    html.includes(`name="apple-mobile-web-app-status-bar-style" content="default"`)
  );
  check("theme-color meta が #1565c0", html.includes(`name="theme-color" content="#1565c0"`));
  /*
   * favicon。basePathの有無で出方が変わるので分けて見る。
   * - basePathなし: Next.jsのファイル規約がハッシュ付きhrefでlinkを出す
   * - basePathあり: Next.jsのisFavicon()がリテラル'/favicon.ico'一致で判定するため
   *   規約側のlinkが消える。layout.tsx側で明示宣言して補っている
   * 単なる文字列一致だとRSCペイロード側の記述を拾って通ってしまうため、
   * link要素のhrefとして出ていることまで見る。
   */
  check(
    "favicon への link が出力されている",
    html.includes(`<link rel="icon" href="${basePath}/favicon.ico`)
  );
  check("out/favicon.ico が出力されている", await exists("favicon.ico"));
  if (!basePath) {
    // 明示宣言と規約の二重出力に戻っていないか（条件付き宣言が効いているか）を見る
    const faviconLinks = (html.match(/<link rel="icon" href="\/favicon\.ico/g) ?? []).length;
    check("favicon の link が重複していない", faviconLinks === 1, `actual: ${faviconLinks}本`);
  }
}

console.log(checks.join("\n"));

if (failures.length > 0) {
  console.error(`\n${failures.length}件の検証に失敗しました:\n` + failures.map((f) => `  - ${f}`).join("\n") + "\n");
  process.exit(1);
}
console.log(`\nすべて通過（${checks.length}件）\n`);
