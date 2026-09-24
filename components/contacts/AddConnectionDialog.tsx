"use client";

import { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { useAppStore } from "@/store/appStore";
import { showToast } from "@/lib/notReady";

/**
 * メールアドレスでの名刺交換ダイアログ。
 *
 * 「つながり」一覧の＋ボタンと、プロフィール画面の「名刺を共有する」ボタンの
 * 両方から開く共通の入り口（相手にメールが送られるわけではなく、実際の相手
 * アプリとは通信しないモック。送信すると「承諾待ち」としてつながり一覧に並び、
 * 相手が承諾するとつながりに加わる。相手は実在しないため、承諾・辞退は
 * ConnectionDetail 側でこちらが代わりに操作する）。
 */
export function AddConnectionDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const addConnection = useAppStore((s) => s.addConnection);
  const [email, setEmail] = useState("");

  function reset() {
    setEmail("");
  }

  function send() {
    const trimmed = email.trim();
    if (!trimmed) return;
    addConnection(trimmed);
    reset();
    onOpenChange(false);
    showToast("交換リクエストを送信しました（承諾待ち）");
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
      title="メールアドレスで名刺交換"
      footer={
        <>
          <button onClick={() => onOpenChange(false)} className="rounded-input border border-line-strong bg-white px-4 py-2 font-bold text-text-secondary">
            キャンセル
          </button>
          <button
            onClick={send}
            disabled={!email.trim()}
            className="rounded-input border border-blue-dark bg-primary-blue px-4 py-2 font-bold text-white disabled:opacity-40"
          >
            送信
          </button>
        </>
      }
    >
      <p className="text-sm text-text-secondary">
        相手のメールアドレスを入力すると、交換リクエストを送信します。相手が承諾すると「つながり」に追加されます。
      </p>
      <input
        autoFocus
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="相手のメールアドレス"
        className="h-tap-target rounded-input border border-line-strong bg-white px-3 outline-none focus:ring-2 focus:ring-primary-blue"
      />
    </Dialog>
  );
}
