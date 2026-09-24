"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft, MessageSquare } from "lucide-react";
import { useAppStore } from "@/store/appStore";
import { EmptyState } from "@/components/ui/EmptyState";
import { SuspenseBoundary } from "@/components/SuspenseBoundary";
import { useDetailId } from "@/lib/useDetailId";
import { ChatThreadView } from "@/components/chat/ChatThreadView";
import type { CommunityChatMessageModel } from "@/types/models";

function lastMessagePreview(m: CommunityChatMessageModel): string {
  if (m.isStamp) return `${m.content}（スタンプ）`;
  if (m.photoUrl) return "（写真）";
  if (m.attachmentName) return `（${m.attachmentKind === "video" ? "動画" : "ファイル"}）${m.attachmentName}`;
  return m.content;
}

function ChatRoomList() {
  const router = useRouter();
  const groups = useAppStore((s) => s.communityGroups);
  const messages = useAppStore((s) => s.communityChatMessages);

  return (
    <div className="flex-1 overflow-y-auto p-4">
      {groups.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          message="まだチャットルームがありません"
          actionHint="コミュニティで会に参加・作成するとルームが表示されます"
        />
      ) : (
        <div className="flex flex-col gap-2">
          {groups.map((g) => {
            const last = [...messages].filter((m) => m.groupId === g.id).sort(
              (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            )[0];
            return (
              <button
                key={g.id}
                onClick={() => router.push(`/chat?id=${g.id}`)}
                className="flex items-center gap-3 rounded-card bg-white p-3.5 text-left shadow-card"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-weak text-primary-blue">
                  <MessageSquare size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{g.name}</p>
                  <p className="truncate text-sm text-text-secondary">
                    {last
                      ? `${last.isMe ? "自分" : last.authorName}：${lastMessagePreview(last)}`
                      : "まだメッセージがありません"}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ChatInner() {
  const router = useRouter();
  const groupId = useDetailId();

  if (groupId) {
    return <ChatThreadView groupId={groupId} />;
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 app-header px-2 text-white">
        <button onClick={() => router.push("/")} aria-label="戻る" className="rounded-full p-2">
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-lg font-bold">チャット</h1>
      </header>

      <ChatRoomList />
    </div>
  );
}

export default function ChatPage() {
  return (
    <SuspenseBoundary>
      <ChatInner />
    </SuspenseBoundary>
  );
}
