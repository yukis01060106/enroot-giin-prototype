/**
 * 顔写真（プロフィール／ねっこの会デジタル会員証で共用する avatarPhotoUrl）を
 * localStorageに収まる大きさに変換する。
 *
 * このアプリのプロフィールは zustand の persist（localStorage）に入る。
 * localStorageの上限はブラウザ実装で概ね5MBしかない一方、スマートフォンで撮った
 * 写真は1枚3〜5MBあり、data URL化するとbase64で約1.33倍に膨らむ。選んだ画像を
 * FileReaderでそのままdata URL化すると1枚で上限を超え、保存が丸ごと失敗して
 * 「写真を設定したのに再起動したら名前まで元に戻っている」という壊れ方をする。
 *
 * 表示側は最大でも96px四方なので、長辺512pxまで縮めれば高精細ディスプレイでも
 * 足りる。512px・JPEG品質0.82で概ね50〜80KB（data URLで70〜110KB）に収まる。
 */

/** 保存する画像の長辺の上限。表示は96px四方だが、高精細ディスプレイ用に余裕を持たせる。 */
const MAX_EDGE_PX = 512;

/** JPEG品質。0.82は顔写真で劣化が分からず、かつサイズが跳ねない境目。 */
const JPEG_QUALITY = 0.82;

/**
 * 選択された画像ファイルを、縮小・JPEG化したdata URLに変換する。
 * 画像として読めない場合は例外を投げるので、呼び出し側でトースト等を出すこと。
 */
export async function fileToProfilePhotoDataUrl(file: File): Promise<string> {
  /*
   * imageOrientation:"from-image" を付けないと、スマートフォンの縦持ち写真が
   * EXIFの回転情報を無視して横倒しのまま描画される（canvasはEXIFを見ないため）。
   */
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });

  try {
    const scale = Math.min(1, MAX_EDGE_PX / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvasの2Dコンテキストを取得できませんでした");
    ctx.drawImage(bitmap, 0, 0, width, height);

    // JPEG固定。PNGだと写真では圧縮が効かず、縮めてもMB級のまま残ることがある。
    return canvas.toDataURL("image/jpeg", JPEG_QUALITY);
  } finally {
    bitmap.close();
  }
}
