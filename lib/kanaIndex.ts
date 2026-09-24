/**
 * 五十音の行インデックス（あかさたなはまやらわ）。
 *
 * 町民一覧の右端に出す索引バー用。ふりがな（ひらがな想定）の先頭文字から
 * 行を求める。濁音・半濁音・拗音・促音は清音の行にまとめる（辞書の索引と同じ扱い）。
 */
export const gojuonRows = ["あ", "か", "さ", "た", "な", "は", "ま", "や", "ら", "わ"] as const;
export type GojuonRow = (typeof gojuonRows)[number];
/** ふりがな未入力、または五十音に含まれない文字（漢字など）で始まる場合の受け皿。 */
export const otherRow = "他";

const rowByChar: Record<string, GojuonRow> = {};
const rowChars: Record<GojuonRow, string> = {
  あ: "あいうえおぁぃぅぇぉゔ",
  か: "かきくけこがぎぐげご",
  さ: "さしすせそざじずぜぞ",
  た: "たちつてとだぢづでどっ",
  な: "なにぬねの",
  は: "はひふへほばびぶべぼぱぴぷぺぽ",
  ま: "まみむめも",
  や: "やゆよゃゅょ",
  ら: "らりるれろ",
  わ: "わをんゎ",
};
for (const row of gojuonRows) {
  for (const ch of rowChars[row]) rowByChar[ch] = row;
}

/** カタカナ1文字をひらがなへ（Unicode上は0x60ずらすだけで対応できる）。 */
function toHiragana(ch: string): string {
  const code = ch.charCodeAt(0);
  if (code >= 0x30a1 && code <= 0x30f6) return String.fromCharCode(code - 0x60);
  return ch;
}

/** ふりがな（無ければ名前）の先頭文字から行を求める。判定できなければ「他」。 */
export function kanaRowOf(kana: string | undefined): GojuonRow | typeof otherRow {
  const first = kana?.trim().charAt(0);
  if (!first) return otherRow;
  return rowByChar[toHiragana(first)] ?? otherRow;
}
