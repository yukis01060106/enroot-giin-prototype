/**
 * スマホ幅での見た目が変わっていないことを画素単位で確認するスクリプト。
 *
 * レスポンシブ対応の要件は「480px以下では従来と同一の見た目を保つ」こと。
 * ブレークポイントの指定ミス（sm:を付け忘れて全幅に適用してしまう等）は
 * 目視だと気付きにくいので、変更前後のスクリーンショットを直接比較する。
 *
 * 使い方:
 *   1. 変更前のコミットで   npm run build && npm run audit:responsive -- --shots
 *      → .responsive-shots を .responsive-shots-base にリネーム
 *   2. 変更後で             npm run build && npm run audit:responsive -- --shots
 *   3. node scripts/compare-narrow-shots.mjs
 */

import { readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const projectRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const baseDir = path.join(projectRoot, ".responsive-shots-base");
const headDir = path.join(projectRoot, ".responsive-shots");

// 「従来と同一」を保証したいのはシェル幅が据え置きの範囲＝480px以下
const narrowWidths = ["375", "480"];

/*
 * 秘書チャットは画面に現在時刻（メッセージのタイムスタンプ）を描画するため、
 * 撮影した時刻が違うだけで画素が変わる。レイアウトの比較には使えないので除外する。
 * 除外した分は、他の39ルートと1280px側のスクリーンショット目視で担保する。
 */
const timeDependentRoutes = ["_secretary_"];

const files = (await readdir(baseDir)).filter(
  (f) => narrowWidths.includes(f.split("_")[0]) && !timeDependentRoutes.some((r) => f.includes(r))
);
const diffs = [];

for (const file of files) {
  const [a, b] = await Promise.all([
    sharp(path.join(baseDir, file)).raw().toBuffer({ resolveWithObject: true }),
    sharp(path.join(headDir, file))
      .raw()
      .toBuffer({ resolveWithObject: true })
      .catch(() => null),
  ]);

  if (!b) {
    diffs.push({ file, reason: "変更後のスクリーンショットが無い" });
    continue;
  }
  if (a.info.width !== b.info.width || a.info.height !== b.info.height) {
    diffs.push({ file, reason: `サイズが違う ${a.info.width}x${a.info.height} → ${b.info.width}x${b.info.height}` });
    continue;
  }

  let changed = 0;
  for (let i = 0; i < a.data.length; i++) {
    // JPEG的な誤差は無いPNG同士なので、わずかな差もアンチエイリアスの位置ずれを意味する。
    // ただしフォント描画の1階調差までは拾わないよう、しきい値を少しだけ持たせる。
    if (Math.abs(a.data[i] - b.data[i]) > 2) changed++;
  }
  const ratio = changed / a.data.length;
  if (ratio > 0.0005) {
    diffs.push({ file, reason: `画素の${(ratio * 100).toFixed(3)}%が変化` });
  }
}

console.log(`\nスマホ幅(${narrowWidths.join("/")}px)の変更前後比較: ${files.length}枚\n`);
if (diffs.length > 0) {
  for (const d of diffs) console.log(`  ✗ ${d.file} — ${d.reason}`);
  console.error(`\n${diffs.length}件で差分あり\n`);
  process.exit(1);
}
console.log("  差分なし（従来の見た目を維持）\n");
