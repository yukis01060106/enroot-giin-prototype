"use client";

import { useEffect, useState } from "react";
import { EyeOff } from "lucide-react";
import { DETERRENCE_ENABLED } from "@/lib/deterrence";
import { showToast } from "@/lib/notReady";

/**
 * スクリーンショット・画面の写り込みに対する抑止策。
 *
 * 先に断っておくと、**ブラウザからOSのスクリーンショットを禁止する方法は無い**。
 * Android の FLAG_SECURE に相当するものはWebに存在せず、完全に防ぐにはネイティブ
 * アプリ化するしかない。ここで実装しているのは、あくまで
 *
 *   - うっかり写り込む経路をふさぐ（アプリ切替のプレビュー、印刷）
 *   - 意図的に撮ろうとしたときに手を止めさせる（警告・クリップボード上書き）
 *
 * の2点であって、決められた相手を止める仕組みではない。この画面には住民の
 * 相談内容・連絡先が出ているため、できる範囲は全部やる、という位置づけ。
 *
 * 具体的には次の4つを担当する（残りはCSS側。globals.css の抑止策の節を参照）。
 *   1. タブが隠れたとき・フォーカスを失ったときに全画面をマスクする
 *   2. 右クリック（コンテキストメニュー）を止める
 *   3. コピーを止める。ただし入力欄の中は除く
 *   4. PrintScreen キーでクリップボードを上書きし、警告を出す
 *
 * まとめて lib/deterrence.ts の DETERRENCE_ENABLED で切れるようにしてある。
 * 現在は false（停止中）。CSS側もここから <html> に .deterrence-on を付けて
 * 効かせているので、このフラグ1つで両方止まる。
 */
export function ScreenshotDeterrence() {
  const [masked, setMasked] = useState(false);

  useEffect(() => {
    if (!DETERRENCE_ENABLED) return;

    // CSS側（globals.css の抑止策の節）はこの目印が付いているときだけ効く
    document.documentElement.classList.add("deterrence-on");

    /*
     * アプリ切替時のプレビュー（iOSのApp Switcher、Androidの最近のアプリ）や、
     * 画面キャプチャツールを起動した瞬間の描画に、住民の情報が残らないようにする。
     *
     * visibilitychange はタブの切り替え・ホームに戻る操作で、blur は他ウィンドウ
     * （切り取り＆スケッチ等）にフォーカスが移ったときに発火する。両方を見る。
     */
    const hide = () => setMasked(true);
    const show = () => setMasked(false);
    const onVisibility = () => (document.visibilityState === "hidden" ? hide() : show());

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", hide);
    window.addEventListener("focus", show);

    /*
     * 取り出しを許す場所かどうか。
     *
     * 入力欄は必ず通す。ここまで止めると、議員が自分で書いた投稿文や相談メモを
     * 別のアプリへ持っていけず、そもそも文字入力の補助（貼り付け・切り取り・
     * スペルチェック）まで死んで業務が回らない。
     *
     * data-copy-allowed は招待コードのように「相手に渡すために取り出す」ことが
     * 目的の値に付ける目印。
     */
    const isExtractable = (target: EventTarget | null): boolean => {
      const el = target as HTMLElement | null;
      if (!el || typeof el.closest !== "function") return false;
      return (
        el.tagName === "INPUT" ||
        el.tagName === "TEXTAREA" ||
        el.isContentEditable ||
        !!el.closest("input, textarea, [contenteditable='true'], [data-copy-allowed]")
      );
    };

    // 右クリックからの「名前を付けて画像を保存」「印刷」を止める。
    // 入力欄の上では止めない（貼り付け・切り取りができなくなるため）。
    const onContextMenu = (e: MouseEvent) => {
      if (isExtractable(e.target)) return;
      e.preventDefault();
    };
    document.addEventListener("contextmenu", onContextMenu);

    const onCopy = (e: ClipboardEvent) => {
      if (isExtractable(e.target)) return;
      e.preventDefault();
      showToast("この画面の内容はコピーできません（住民の個人情報が含まれるため）");
    };
    document.addEventListener("copy", onCopy);

    /*
     * PrintScreen は keydown が飛ばないブラウザがあるため keyup で拾う。
     * 押された時点でOSがクリップボードへ画像を入れてしまっているので、
     * 上書きして無効化する（撮影そのものは止められない）。
     */
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key !== "PrintScreen") return;
      navigator.clipboard
        ?.writeText("En Root: 住民の個人情報が含まれるため、この画面の撮影はご遠慮ください")
        .catch(() => {
          // クリップボードへの書き込みが許可されていない場合は警告だけ出す
        });
      showToast("この画面には住民の個人情報が含まれます。撮影・共有はご遠慮ください");
    };
    document.addEventListener("keyup", onKeyUp);

    return () => {
      document.documentElement.classList.remove("deterrence-on");
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", hide);
      window.removeEventListener("focus", show);
      document.removeEventListener("contextmenu", onContextMenu);
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  if (!masked) return null;

  return (
    <div
      data-testid="screenshot-mask"
      aria-hidden
      /*
       * no-print を付けているのは、window.print() がウィンドウのフォーカスを外す
       * ブラウザ（Firefox・Safari）があるため。付けないと、報告書を印刷したときに
       * 書類ではなくこの目隠しが1枚印刷される。
       */
      className="no-print fixed inset-0 z-[100] flex flex-col items-center justify-center gap-3 bg-primary-blue text-white"
    >
      <EyeOff size={40} />
      <p className="text-lg font-bold">En Root</p>
      <p className="px-8 text-center text-sm leading-relaxed text-white/85">
        画面を離れている間は内容を隠しています。
        <br />
        戻ると元の画面が表示されます。
      </p>
    </div>
  );
}
