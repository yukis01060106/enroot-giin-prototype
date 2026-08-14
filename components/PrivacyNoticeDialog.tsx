"use client";

import { Dialog } from "@/components/ui/Dialog";
import { useAppStore } from "@/store/appStore";

/**
 * 初回だけ出す、画面の取り扱いについての注意。
 *
 * この端末には住民の相談内容・連絡先が入っており、画面をそのまま撮って共有すると
 * 議員本人が個人情報の持ち出しをしたことになる。OSのスクリーンショット自体は
 * Webからは止められず、目隠し・コピー制限（components/ScreenshotDeterrence.tsx）も
 * 現在は停止中（lib/deterrence.ts）なので、最後は運用で気をつけてもらうしかない。
 * その前提を最初に一度だけ伝える。
 *
 * ログインしていない画面では出さない（伝える相手がまだ決まっていないため）。
 */
export function PrivacyNoticeDialog() {
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const acknowledged = useAppStore((s) => s.privacyNoticeAcknowledged);
  const acknowledge = useAppStore((s) => s.acknowledgePrivacyNotice);

  const open = isAuthenticated && !acknowledged;

  return (
    <Dialog
      open={open}
      /*
       * 閉じる操作では既読にしない。一度きりの告知なので、枠外を誤ってタップした
       * だけ・Escキーが当たっただけで「読んだ」ことにしてしまうと、二度と出せない。
       * 既読にするのは下のボタンを押したときだけ。
       */
      onOpenChange={() => {}}
      title="画面の取り扱いについて"
      footer={
        <button onClick={acknowledge} className="rounded-input border border-blue-dark bg-primary-blue px-4 py-2 font-bold text-white">
          確認しました
        </button>
      }
    >
      <p className="leading-relaxed">
        このアプリの画面には、住民の方の相談内容・氏名・連絡先が表示されます。撮影・録画・画面共有はお控えください。
      </p>
      <p className="text-sm leading-relaxed text-text-secondary">
        アプリ側でも、印刷の制限を行っています。ただし端末そのもののスクリーンショット機能は、ブラウザから止めることができません。
      </p>
    </Dialog>
  );
}
