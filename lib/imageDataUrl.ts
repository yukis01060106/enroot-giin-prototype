/**
 * 画像ファイルを、localStorageに収まる大きさのdata URLへ変換する共通処理。
 *
 * このアプリの保存先は zustand persist（localStorage）で、上限はブラウザ実装で
 * 概ね5MBしかない。一方スマートフォンで撮った写真は1枚3〜5MBあり、data URL化
 * すると base64 で約1.33倍に膨らむ。FileReader でそのまま data URL 化して
 * 保存すると1〜2枚で上限を超え、保存が丸ごと失敗して「入力したのに次に開いたら
 * 何も残っていない」という壊れ方をする。
 *
 * 顔写真だけは以前から lib/profilePhoto.ts で縮小していたが、業務データを
 * 永続化するようになって領収書・記録写真も同じ危険を持つようになったため、
 * 変換処理をここへ集約して用途ごとに上限を変えられるようにする。
 */

export interface DownscaleOptions {
  /** 保存する画像の長辺の上限（px）。 */
  maxEdgePx: number;
  /** JPEG品質（0〜1）。 */
  quality: number;
}

/**
 * 顔写真向け。表示は最大96px四方なので、高精細ディスプレイを考慮しても
 * 512pxあれば足りる。512px・品質0.82で概ね50〜80KB（data URLで70〜110KB）。
 */
export const PROFILE_PHOTO_OPTIONS: DownscaleOptions = { maxEdgePx: 512, quality: 0.82 };

/**
 * 領収書・記録写真向け。後から金額や日付を目視で読み返す用途があるため、
 * 顔写真より大きい1024pxを上限にする。品質0.8で概ね150〜250KB
 * （data URLで200〜330KB）。5MBの上限に対して十数枚は収まる計算だが、
 * それでも足りなくなり得るので、保存側（appStore）で容量超過を検知して
 * 安全に失敗させている。
 */
export const DOCUMENT_PHOTO_OPTIONS: DownscaleOptions = { maxEdgePx: 1024, quality: 0.8 };

/**
 * 選択された画像ファイルを、縮小・JPEG化したdata URLに変換する。
 * 画像として読めない場合は例外を投げるので、呼び出し側でトースト等を出すこと。
 */
export async function fileToDownscaledDataUrl(
  file: File,
  { maxEdgePx, quality }: DownscaleOptions
): Promise<string> {
  /*
   * imageOrientation:"from-image" を付けないと、スマートフォンの縦持ち写真が
   * EXIFの回転情報を無視して横倒しのまま描画される（canvasはEXIFを見ないため）。
   */
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });

  try {
    const scale = Math.min(1, maxEdgePx / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvasの2Dコンテキストを取得できませんでした");
    ctx.drawImage(bitmap, 0, 0, width, height);

    // JPEG固定。PNGだと写真では圧縮が効かず、縮めてもMB級のまま残ることがある。
    return canvas.toDataURL("image/jpeg", quality);
  } finally {
    bitmap.close();
  }
}
