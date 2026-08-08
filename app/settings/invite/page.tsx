"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft, Copy, FlaskConical, RefreshCw, Ticket } from "lucide-react";
import { useAppStore } from "@/store/appStore";
import { showToast } from "@/lib/notReady";
import { copyToClipboard } from "@/lib/clipboard";
import { withBasePath } from "@/lib/basePath";

/**
 * 他の議員を招待するためのコード・リンクを発行する画面。
 *
 * 認証がモックのうちは、受け取った側でコードの照合までは行わない
 * （登録画面に入力済みの状態で表示するところまで）。本実装では発行・失効・
 * 照合をすべてサーバー側へ移す。ここで作っているのは「誰に何を配るか」という
 * 運用の形と、その導線。
 */
export default function InvitePage() {
  const router = useRouter();
  const activeInviteCode = useAppStore((s) => s.activeInviteCode);
  const issueInviteCode = useAppStore((s) => s.issueInviteCode);

  /*
   * 招待リンクは受け取った議員が別の端末で開くものなので、相対パスではなく
   * 実際に配れる絶対URLを組み立てる。gh-pages ビルドでは配信元が
   * /<リポジトリ名>/ 配下になるため basePath を通す。
   */
  const inviteUrl = activeInviteCode
    ? `${typeof window === "undefined" ? "" : window.location.origin}${withBasePath("/signup/")}?invite=${activeInviteCode}`
    : null;

  async function copy(text: string, label: string) {
    if (await copyToClipboard(text)) {
      showToast(`${label}をコピーしました`);
    } else {
      // 下の表示には data-copy-allowed を付けてあり、選択してのコピーもできる
      showToast("コピーできませんでした。表示されている文字を選択してコピーしてください");
    }
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 bg-gradient-primary px-2 text-white">
        <button onClick={() => router.push("/settings")} aria-label="戻る" className="rounded-full p-2">
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-lg font-bold">議員を招待する</h1>
      </header>

      <div className="content-prose flex-1 overflow-y-auto p-4">
        <div className="mb-4 flex items-start gap-2 rounded-input bg-warning/10 p-3 text-sm text-warning">
          <FlaskConical size={16} className="mt-0.5 shrink-0" />
          <span>
            招待コードの照合は未接続です。現在はコードが無くても登録できるため、リンクの配布先にはご注意ください。
          </span>
        </div>

        <p className="leading-relaxed">
          招待リンクを発行して、一緒に使いたい議員の方へお送りください。受け取った方がリンクを開くと、招待コードが入力された状態でアカウント作成画面が開きます。
        </p>

        {activeInviteCode && inviteUrl ? (
          <div className="mt-5 flex flex-col gap-4">
            <div>
              <p className="mb-1.5 font-bold">招待コード</p>
              <div className="flex items-center gap-2">
                <p
                  data-copy-allowed
                  className="flex-1 rounded-input bg-white p-3 font-mono text-lg tracking-wide shadow-card"
                >
                  {activeInviteCode}
                </p>
                <button
                  onClick={() => copy(activeInviteCode, "招待コード")}
                  aria-label="招待コードをコピー"
                  className="flex h-tap-target w-12 shrink-0 items-center justify-center rounded-input border border-primary-blue text-primary-blue"
                >
                  <Copy size={18} />
                </button>
              </div>
            </div>

            <div>
              <p className="mb-1.5 font-bold">招待リンク</p>
              <div className="flex items-center gap-2">
                <p data-copy-allowed className="flex-1 break-all rounded-input bg-white p-3 text-sm shadow-card">
                  {inviteUrl}
                </p>
                <button
                  onClick={() => copy(inviteUrl, "招待リンク")}
                  aria-label="招待リンクをコピー"
                  className="flex h-tap-target w-12 shrink-0 items-center justify-center rounded-input border border-primary-blue text-primary-blue"
                >
                  <Copy size={18} />
                </button>
              </div>
            </div>

            <button
              onClick={() => {
                issueInviteCode();
                showToast("招待コードを発行し直しました");
              }}
              className="flex h-tap-target items-center justify-center gap-2 rounded-input border border-neutral-gray font-semibold text-text-secondary"
            >
              <RefreshCw size={18} />
              発行し直す
            </button>
            <p className="text-sm leading-relaxed text-text-secondary">
              発行し直すと、これまでのコードとリンクは表示されなくなります。配布済みのものを使えなくする仕組み（失効）は、認証機能の本実装と合わせて対応します。
            </p>
          </div>
        ) : (
          <button
            onClick={() => {
              issueInviteCode();
              showToast("招待コードを発行しました");
            }}
            className="mt-5 flex h-tap-target w-full items-center justify-center gap-2 rounded-input bg-brand-green font-bold text-white"
          >
            <Ticket size={20} />
            招待リンクを発行する
          </button>
        )}
      </div>
    </div>
  );
}
