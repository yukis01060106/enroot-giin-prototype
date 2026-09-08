"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Send } from "lucide-react";
import { useAppStore } from "@/store/appStore";
import { useShallow } from "zustand/react/shallow";
import { EmptyState } from "@/components/ui/EmptyState";
import { MessageSquare } from "lucide-react";
import { formatMDWeekday, formatHM } from "@/lib/formatDate";

/** コミュニティ（会）ごとのグループチャットのモック。実際の送受信は行わず、この端末内だけで完結する。 */
export function ChatThreadView({ groupId }: { groupId: string }) {
  const router = useRouter();
  const group = useAppStore((s) => s.communityGroups.find((g) => g.id === groupId));
  const messages = useAppStore(
    useShallow((s) => s.communityChatMessages.filter((m) => m.groupId === groupId))
  );
  const addCommunityChatMessage = useAppStore((s) => s.addCommunityChatMessage);
  const [text, setText] = useState("");

  if (!group) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-text-secondary">このチャットルームは見つかりませんでした。</p>
        <button onClick={() => router.push("/chat")} className="font-semibold text-primary-blue">
          一覧へ戻る
        </button>
      </div>
    );
  }

  function send() {
    if (!text.trim()) return;
    addCommunityChatMessage({ groupId, content: text.trim() });
    setText("");
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 app-header px-2 text-white">
        <button onClick={() => router.push("/chat")} aria-label="戻る" className="rounded-full p-2">
          <ArrowLeft size={20} />
        </button>
        <h1 className="flex-1 truncate text-lg font-bold">{group.name}</h1>
      </header>

      <div className="flex-1 overflow-y-auto p-4">
        {messages.length === 0 ? (
          <EmptyState icon={MessageSquare} message="まだメッセージがありません" actionHint="下の入力欄から最初のメッセージを送れます" />
        ) : (
          <div className="flex flex-col gap-3">
            {messages.map((m) => (
              <div key={m.id} className={`flex flex-col ${m.isMe ? "items-end" : "items-start"}`}>
                {!m.isMe && <p className="mb-0.5 px-1 text-xs text-text-secondary">{m.authorName}</p>}
                <div
                  className={`max-w-[80%] rounded-card px-3 py-2 text-sm leading-relaxed ${
                    m.isMe ? "bg-primary-blue text-white" : "bg-white text-text-primary shadow-card"
                  }`}
                >
                  {m.content}
                </div>
                <p className="mt-0.5 px-1 text-[10px] text-text-secondary">
                  {formatMDWeekday(new Date(m.createdAt))} {formatHM(new Date(m.createdAt))}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2 border-t border-line-strong bg-white p-3">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") send();
          }}
          placeholder="メッセージを入力"
          className="h-tap-target flex-1 rounded-input border border-line-strong bg-white px-3 outline-none focus:ring-2 focus:ring-primary-blue"
        />
        <button
          onClick={send}
          disabled={!text.trim()}
          aria-label="送信"
          className="flex h-tap-target w-tap-target shrink-0 items-center justify-center rounded-full bg-primary-blue text-white disabled:opacity-40"
        >
          <Send size={18} />
        </button>
      </div>
    </div>
  );
}
