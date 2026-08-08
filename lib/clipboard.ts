"use client";

/**
 * 文字列をクリップボードへコピーする。
 *
 * navigator.clipboard は https（またはlocalhost）でしか使えない。社内LANでの
 * http 配信や、権限を落としたブラウザでは undefined になる。以前はそこで
 * 「文章を選択してコピーしてください」と案内していたが、スクリーンショット
 * 抑止で body 全体を user-select:none にしたため、その案内は実行不可能に
 * なっていた（選択そのものができない）。
 *
 * そこで、非表示の textarea を置いて execCommand("copy") で写す経路を用意する。
 * textarea は入力欄なので選択禁止・コピー禁止の対象外であり、この経路なら
 * 抑止策と両立する。
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 権限が無い・セキュアコンテキストでない。下の経路を試す
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    // 画面に見えず、かつスクロール位置を動かさない置き方
    textarea.style.position = "fixed";
    textarea.style.top = "0";
    textarea.style.left = "0";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
