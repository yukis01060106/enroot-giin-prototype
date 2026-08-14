/**
 * PWAアイコン生成スクリプト（ワンショット実行。ビルドフローには組み込まない）。
 *
 * 生成物（public/icons/配下のPNG・SVG）はリポジトリにコミットするため、
 * `npm run build` はこのスクリプトにもsharpにも依存しない。デザインを変えたいときだけ
 * `npm run icons` で再生成する。ビルド時生成にしなかったのは、output:'export'の
 * 静的ビルドを外部バイナリ（sharpのネイティブアドオン）に依存させると、CI環境の
 * プラットフォーム差でビルドが落ちるリスクを負うため。
 *
 * sharpはNext.jsの画像最適化用オプショナル依存として既にnode_modulesに存在するが、
 * 「たまたま入っている」状態に依存すると将来Next.js側の都合で消えたときに再生成
 * できなくなるため、package.jsonのdevDependenciesにも明示的に宣言している。
 *
 * デザイン: アプリ名「En Root（根を張る）」と、アプリ内の「ねっこの会」モチーフに
 * 合わせた新芽＋根のシルエット。ブランドカラー--raw-primary-blue-light(#1e88e5)から
 * --raw-gradient-blue-end(#0d3f8f)へのグラデーション上に白のシルエットを置く。
 * 白単色にしたのは、グラデーションの明るい側（左上）にも暗い側（右下）にも図形が
 * かかるため、有彩色だと明るい側でコントラストが落ちて192px時に潰れるから。
 */

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const outDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "icons");

/** globals.cssの--raw-primary-blue-light / --raw-gradient-blue-end と同じ値 */
const GRADIENT_START = "#1e88e5";
const GRADIENT_END = "#0d3f8f";

/**
 * 新芽＋根のシルエット。512pxのキャンバス中央に、およそ縦51%・横34%の大きさで収まる
 * 座標で定義してある。呼び出し側はartScaleで拡縮するだけでよい。
 */
const ARTWORK = `
    <g fill="none" stroke="#ffffff" stroke-linecap="round" stroke-linejoin="round">
      <path d="M256 176 V 296" stroke-width="30" />
      <path d="M256 296 V 392" stroke-width="22" />
      <path d="M250 306 C 228 332, 198 338, 174 366" stroke-width="17" />
      <path d="M262 306 C 284 332, 314 338, 338 366" stroke-width="17" />
      <path d="M252 328 C 243 350, 230 358, 216 380" stroke-width="12" />
      <path d="M260 328 C 269 350, 282 358, 296 380" stroke-width="12" />
    </g>
    <g fill="#ffffff">
      <path d="M250 208 C 196 206, 162 170, 162 128 C 216 130, 250 166, 250 208 Z" />
      <path d="M262 208 C 316 206, 350 170, 350 128 C 296 130, 262 166, 262 208 Z" />
    </g>`;

/*
 * 全バリアントを角丸なしの全面塗りにしている。
 *
 * 当初は通常アイコンだけ角丸22%にしていたが、角の透明部分を不透明化する際に
 * グラデーションではなく終端色の単色で埋まるため、左上・右上の角だけが濃紺に
 * 沈んで「角の汚れた四角」になっていた（実測: 角(2,2)=#0d3f8f に対し、
 * すぐ内側の(140,20)=#1b7dd7）。角丸を残して透過にする手もあるが、
 * 角丸はiOSもAndroidもOS側が自前で処理するため、こちら側は全面塗りに統一して
 * SVG版とPNG版の見た目も揃える方が事故が少ない。
 */
function buildSvg({ size, artScale }) {
  // viewBoxは512基準に固定し、width/heightだけ出力サイズにする。こうすると
  // sharpが目的の解像度で直接ラスタライズするため、512で描いてから縮小するより
  // エッジが綺麗に出る（192pxや180pxで効いてくる）。
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512" role="img" aria-label="En Root">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${GRADIENT_START}" />
      <stop offset="1" stop-color="${GRADIENT_END}" />
    </linearGradient>
  </defs>
  <rect width="512" height="512" fill="url(#bg)" />
  <g transform="translate(256 256) scale(${artScale}) translate(-256 -256)">${ARTWORK}
  </g>
</svg>
`;
}

/*
 * artScaleは全バリアント1.15で統一する。
 * maskableのセーフゾーンは中央80%の円（半径204.8px）。artScale=1.15のとき
 * シルエットの中心からの最大半径は約182pxで収まる（verify:pwaで機械的に検査する）。
 * ここだけ小さくすると、マスクを掛けるAndroidランチャーでのみロゴが一回り
 * 小さく見えて他の面と揃わなくなる。
 */
const ART_SCALE = 1.15;

const variants = [
  { file: "icon-192.png", size: 192 },
  { file: "icon-512.png", size: 512 },
  { file: "icon-maskable-512.png", size: 512 },
  { file: "apple-touch-icon.png", size: 180 },
];

await mkdir(outDir, { recursive: true });

// ベクタ版も置いておく（manifestのsizes:"any"用。高DPI環境で最も綺麗に出る）
await writeFile(path.join(outDir, "icon.svg"), buildSvg({ size: 512, artScale: ART_SCALE }), "utf8");

for (const { file, size } of variants) {
  const svg = buildSvg({ size, artScale: ART_SCALE });
  await sharp(Buffer.from(svg))
    // PWAアイコンに透過は不要。iOSが透過を黒く潰す問題を根本から避けるため、
    // 全バリアントを不透明PNGとして書き出す。全面塗りなのでこのflattenは
    // 実際には何も塗り替えないが、透過が紛れ込んだ場合の保険として残す。
    .flatten({ background: GRADIENT_END })
    .png()
    .toFile(path.join(outDir, file));
  console.log(`generated: public/icons/${file} (${size}x${size})`);
}

console.log("generated: public/icons/icon.svg");
