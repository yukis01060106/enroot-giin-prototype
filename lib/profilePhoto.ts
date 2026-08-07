/**
 * 顔写真（プロフィール／ねっこの会デジタル会員証で共用する avatarPhotoUrl）を
 * localStorageに収まる大きさに変換する。
 *
 * 縮小処理そのものは lib/imageDataUrl.ts に共通化してある（領収書・記録写真も
 * 同じ理由で縮小が要るようになったため）。ここは顔写真という用途の名前と
 * 上限値の選択だけを担う薄い入口として残している。
 */

import { fileToDownscaledDataUrl, PROFILE_PHOTO_OPTIONS } from "@/lib/imageDataUrl";

/**
 * 選択された画像ファイルを、縮小・JPEG化したdata URLに変換する。
 * 画像として読めない場合は例外を投げるので、呼び出し側でトースト等を出すこと。
 */
export async function fileToProfilePhotoDataUrl(file: File): Promise<string> {
  return fileToDownscaledDataUrl(file, PROFILE_PHOTO_OPTIONS);
}
