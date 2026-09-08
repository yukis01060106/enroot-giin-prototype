"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Plus, Pencil, Sparkles, Share2, MessageCircle, Trash2, ChevronRight, Star } from "lucide-react";
import { useAppStore } from "@/store/appStore";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { MockDataNotice } from "@/components/MockDataNotice";
import { formatMD } from "@/lib/formatDate";
import { benchmarkPlatforms } from "@/types/models";

/** アカウントのSNS種別によって文体の傾向が違って見えるよう、参考投稿例を出し分ける（すべてダミー文言）。 */
function examplePostsFor(platform: string): string[] {
  switch (platform) {
    case "X":
      return [
        "本日、地域の防災訓練に参加しました。日頃の備えの大切さを改めて実感。#地域防災 #議員活動",
        "商店街の皆さんと意見交換。空き店舗対策について具体的な提案をいただきました。",
      ];
    case "Instagram":
      return [
        "今日は市内の小学校を訪問📷 子どもたちの元気な様子をお届けします。",
        "地元のお祭りに参加しました！地域のつながりを感じる一日でした。",
      ];
    case "LINE公式":
      return [
        "【活動報告】本日の議会質問の内容をまとめました。詳しくはブログをご覧ください。",
        "今週末のイベント情報をお知らせします。ぜひお越しください。",
      ];
    default:
      return [
        "本日は市民相談会を開催しました。いただいたご意見は今後の政策提言に活かします。",
        "地域の課題について、関係団体の皆さまと意見交換を行いました。",
      ];
  }
}

export default function PostingPage() {
  const router = useRouter();
  const drafts = useAppStore((s) => s.postDrafts);
  const removePostDraft = useAppStore((s) => s.removePostDraft);
  const accounts = useAppStore((s) => s.benchmarkAccounts);
  const removeBenchmarkAccount = useAppStore((s) => s.removeBenchmarkAccount);

  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [deleteAccountTarget, setDeleteAccountTarget] = useState<{ id: string; name: string } | null>(null);

  const selectedAccount = accounts.find((a) => a.id === selectedAccountId) ?? accounts[0] ?? null;

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 app-header px-2 text-white">
        <button onClick={() => router.push("/")} aria-label="戻る" className="rounded-full p-2">
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-lg font-bold">SNS発信</h1>
      </header>

      <div className="flex-1 overflow-y-auto p-4">
        <h2 className="mb-4 text-xl font-bold">SNSで活動の報告をしましょう！</h2>

        <div className="flex flex-col gap-3">
          <button
            onClick={() => router.push("/posting/create")}
            className="flex items-center gap-3 rounded-card bg-white p-4 text-left text-text-primary shadow-card"
          >
            <Sparkles size={26} className="text-primary-blue" />
            <span className="flex-1 font-bold leading-snug">秘書の美咲といっしょに投稿文を作成する</span>
            <ChevronRight size={20} className="text-text-secondary" />
          </button>
          <button
            onClick={() => router.push("/posting/edit")}
            className="flex items-center gap-3 rounded-card bg-white p-4 text-left text-text-primary shadow-card"
          >
            <Pencil size={26} className="text-primary-blue" />
            <span className="flex-1 font-bold leading-snug">自分で投稿文を作成する</span>
            <ChevronRight size={20} className="text-text-secondary" />
          </button>
        </div>

        {drafts.length > 0 && (
          <>
            <h2 className="mb-2 mt-6 sec-title">下書き（{drafts.length}件）</h2>
            <div className="flex flex-col gap-2">
              {drafts.map((d) => (
                <div key={d.id} className="rounded-card bg-white p-3 shadow-card">
                  <button onClick={() => router.push(`/posting/edit?draftId=${d.id}`)} className="w-full text-left">
                    <p className="line-clamp-3">{d.content}</p>
                    {d.sourceSummary && (
                      <p className="mt-1 text-xs text-text-secondary">元の記録: {d.sourceSummary}</p>
                    )}
                  </button>
                  <div className="mt-2 flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-text-secondary">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary-blue/12 text-primary-blue">
                        <Share2 size={11} />
                      </span>
                      {d.lineContent && (
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-weak text-primary-blue">
                          <MessageCircle size={11} />
                        </span>
                      )}
                      <span className="text-xs">{formatMD(new Date(d.createdAt))}作成</span>
                    </div>
                    <button
                      onClick={() => setDeleteTargetId(d.id)}
                      aria-label="下書きを削除"
                      className="p-1 text-text-secondary"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        <h2 className="mb-1 mt-6 sec-title">ベンチマークアカウント</h2>
        <p className="mb-3 text-sm text-text-secondary">参考にしたいアカウントを登録しましょう！</p>

        <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
          {accounts.map((a) => (
            <button
              key={a.id}
              onClick={() => setSelectedAccountId(a.id)}
              className={`shrink-0 rounded-chip border px-3 py-1.5 text-sm font-semibold ${
                selectedAccount?.id === a.id
                  ? "border-primary-blue bg-blue-weak text-primary-blue"
                  : "border-line-strong text-text-secondary"
              }`}
            >
              {a.name}
            </button>
          ))}
          <button
            onClick={() => setAddDialogOpen(true)}
            aria-label="ベンチマークアカウントを追加"
            className="flex shrink-0 items-center justify-center rounded-chip border border-dashed border-line-strong px-3 py-1.5 text-text-secondary"
          >
            <Plus size={16} />
          </button>
        </div>

        {selectedAccount ? (
          <div className="flex flex-col gap-3 rounded-card bg-white p-3 shadow-card">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-light-green font-bold text-white">
                {selectedAccount.platform.slice(0, 1) || "?"}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-bold">{selectedAccount.name}</p>
                <p className="truncate text-sm text-text-secondary">
                  {[selectedAccount.platform, selectedAccount.handle].filter(Boolean).join(" ・ ")}
                </p>
                {selectedAccount.note && <p className="text-xs text-text-secondary">{selectedAccount.note}</p>}
              </div>
              <button
                onClick={() => setDeleteAccountTarget({ id: selectedAccount.id, name: selectedAccount.name })}
                aria-label="このアカウントを削除"
                className="shrink-0 p-1 text-text-secondary"
              >
                <Trash2 size={18} />
              </button>
            </div>

            <MockDataNotice>
              表示している参考投稿はサンプルです。実際にこのアカウントの投稿を取得しているわけではありません。
            </MockDataNotice>

            <div className="flex flex-col gap-2">
              {examplePostsFor(selectedAccount.platform).map((text, i) => (
                <div key={i} className="rounded-input bg-neutral-gray/50 p-2.5 text-sm leading-relaxed">
                  {text}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <EmptyState
            icon={Star}
            message="まだ登録されていません"
            actionHint="上の「＋」から参考にしたいアカウントを登録できます"
          />
        )}
      </div>

      <Dialog
        open={deleteTargetId !== null}
        onOpenChange={(o) => !o && setDeleteTargetId(null)}
        title="下書きを削除"
        footer={
          <>
            <button onClick={() => setDeleteTargetId(null)} className="rounded-input border border-line-strong bg-white px-4 py-2 font-bold text-text-secondary">
              キャンセル
            </button>
            <button
              onClick={() => {
                if (deleteTargetId) removePostDraft(deleteTargetId);
                setDeleteTargetId(null);
              }}
              className="rounded-input bg-error px-4 py-2 font-semibold text-white"
            >
              削除する
            </button>
          </>
        }
      >
        <p className="leading-relaxed">この下書きを削除しますか？この操作は取り消せません。</p>
      </Dialog>

      <AddBenchmarkDialog open={addDialogOpen} onOpenChange={setAddDialogOpen} />

      <Dialog
        open={deleteAccountTarget !== null}
        onOpenChange={(o) => !o && setDeleteAccountTarget(null)}
        title="アカウントを削除"
        footer={
          <>
            <button onClick={() => setDeleteAccountTarget(null)} className="rounded-input border border-line-strong bg-white px-4 py-2 font-bold text-text-secondary">
              キャンセル
            </button>
            <button
              onClick={() => {
                if (deleteAccountTarget) {
                  removeBenchmarkAccount(deleteAccountTarget.id);
                  setSelectedAccountId(null);
                }
                setDeleteAccountTarget(null);
              }}
              className="rounded-input bg-error px-4 py-2 font-semibold text-white"
            >
              削除する
            </button>
          </>
        }
      >
        <p className="leading-relaxed">「{deleteAccountTarget?.name}」を削除しますか？</p>
      </Dialog>
    </div>
  );
}

function AddBenchmarkDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const addBenchmarkAccount = useAppStore((s) => s.addBenchmarkAccount);
  const [name, setName] = useState("");
  const [platform, setPlatform] = useState<string>(benchmarkPlatforms[0]);
  const [handle, setHandle] = useState("");
  const [note, setNote] = useState("");

  function reset() {
    setName("");
    setPlatform(benchmarkPlatforms[0]);
    setHandle("");
    setNote("");
  }

  function save() {
    if (!name.trim()) return;
    addBenchmarkAccount({ name: name.trim(), platform, handle: handle.trim() || undefined, note: note.trim() || undefined });
    reset();
    onOpenChange(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
      title="ベンチマークアカウントを追加"
      footer={
        <>
          <button onClick={() => onOpenChange(false)} className="rounded-input border border-line-strong bg-white px-4 py-2 font-bold text-text-secondary">
            キャンセル
          </button>
          <button onClick={save} className="rounded-input border border-blue-dark bg-primary-blue px-4 py-2 font-bold text-white">
            追加
          </button>
        </>
      }
    >
      <p className="text-sm text-text-secondary">参考にしたいアカウントを登録しましょう！</p>
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="アカウント名 / 議員名"
        className="h-tap-target rounded-input border border-line-strong bg-white px-3 outline-none focus:ring-2 focus:ring-primary-blue"
      />
      <select
        value={platform}
        onChange={(e) => setPlatform(e.target.value)}
        className="h-tap-target rounded-input border border-line-strong bg-white px-3"
      >
        {benchmarkPlatforms.map((p) => (
          <option key={p} value={p}>
            {p}
          </option>
        ))}
      </select>
      <input
        value={handle}
        onChange={(e) => setHandle(e.target.value)}
        placeholder="アカウントID（任意）"
        className="h-tap-target rounded-input border border-line-strong bg-white px-3 outline-none focus:ring-2 focus:ring-primary-blue"
      />
      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="参考にしたい点（任意）"
        className="h-tap-target rounded-input border border-line-strong bg-white px-3 outline-none focus:ring-2 focus:ring-primary-blue"
      />
    </Dialog>
  );
}
