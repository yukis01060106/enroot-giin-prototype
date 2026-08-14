/**
 * スクリーンショット・持ち出し抑止策の ON/OFF。
 *
 * ここを true にすると、components/ScreenshotDeterrence.tsx の
 *   - 画面を離れている間の全画面マスク
 *   - 右クリック（コンテキストメニュー）の抑止
 *   - 本文のコピー禁止
 *   - PrintScreen でのクリップボード上書きと警告
 * と、app/globals.css の「持ち出し抑止（CSS側）」の節
 *   - 本文の文字選択禁止・iOSの長押しメニュー抑止
 *   - 画像のドラッグ保存禁止
 * がまとめて有効になる。CSS側は、有効なときだけこのコンポーネントが
 * <html> に .deterrence-on を付けることで効く仕組み。
 *
 * 現在は false（停止中）。画面を離れるたびに目隠しが出るのが実運用で邪魔だ、
 * という判断で止めている。印刷の制限と初回の注意表示（PrivacyNoticeDialog）は
 * 別の仕組みなので、このフラグの影響を受けず動いたままになっている。
 */
export const DETERRENCE_ENABLED = false;
