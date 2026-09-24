"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Send, Smile, Paperclip, Search, X, Pin, File as FileIcon, Video } from "lucide-react";
import { useAppStore } from "@/store/appStore";
import { useShallow } from "zustand/react/shallow";
import { EmptyState } from "@/components/ui/EmptyState";
import { MessageSquare } from "lucide-react";
import { formatMDWeekday, formatHM } from "@/lib/formatDate";
import { StampPicker } from "@/components/chat/StampPicker";
import { AttachmentPicker } from "@/components/chat/AttachmentPicker";
import { PinScopeSheet } from "@/components/chat/PinScopeSheet";
import type { ChatAttachmentKind } from "@/types/models";

/** 入力欄が自動で伸びる最大の高さ（目安5行分）。これを超えたら入力欄内でスクロールする。 */
const TEXTAREA_MAX_HEIGHT = 120;

/** コミュニティ（会）ごとのグループチャットのモック。実際の送受信は行わず、この端末内だけで完結する。 */
export function ChatThreadView({ groupId }: { groupId: string }) {
  const router = useRouter();
  const group = useAppStore((s) => s.communityGroups.find((g) => g.id === groupId));
  const messages = useAppStore(
    useShallow((s) => s.communityChatMessages.filter((m) => m.groupId === groupId))
  );
  const addCommunityChatMessage = useAppStore((s) => s.addCommunityChatMessage);
  const setCommunityChatMessagePinScope = useAppStore((s) => s.setCommunityChatMessagePinScope);
  const [text, setText] = useState("");
  const [stampPickerOpen, setStampPickerOpen] = useState(false);
  const [attachmentPickerOpen, setAttachmentPickerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchKeyword, setSearchKeyword] = useState("");
  const [pinBarOpen, setPinBarOpen] = useState(false);
  const [pinTargetId, setPinTargetId] = useState<string | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const messageRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const highlightTimerRef = useRef<number | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const pinnedMessages = useMemo(() => messages.filter((m) => m.pinScope), [messages]);
  const pinTarget = messages.find((m) => m.id === pinTargetId) ?? null;

  /*
   * 入力欄の自動リサイズ。textareaはheightをCSSだけで内容量に追従させられないため、
   * 一度autoに戻してscrollHeightを測ってから反映する（React管理下でstyleを直接触る
   * 数少ない箇所）。テキストが変わるたびに走るので、送信後のsetText("")でも高さが戻る。
   */
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, TEXTAREA_MAX_HEIGHT)}px`;
  }, [text]);
  const searchResults = useMemo(() => {
    const kw = searchKeyword.trim();
    if (!kw) return [];
    return messages.filter((m) => m.content.includes(kw) || m.attachmentName?.includes(kw));
  }, [messages, searchKeyword]);

  /**
   * 検索結果・ピン留めからのジャンプ。メッセージを絞り込んで隠すのではなく、
   * 会話の流れの中でその発言まで実際にスクロールして見せる（前後の文脈が読める）。
   */
  function jumpToMessage(id: string) {
    setSearchOpen(false);
    setSearchKeyword("");
    setPinBarOpen(false);
    messageRefs.current[id]?.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedId(id);
    if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = window.setTimeout(() => setHighlightedId(null), 1600);
  }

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

  function sendStamp(emoji: string) {
    addCommunityChatMessage({ groupId, content: emoji, isStamp: true });
  }

  function sendPhoto(photoUrl: string) {
    addCommunityChatMessage({ groupId, content: "", photoUrl });
  }

  function sendFile(name: string, kind: ChatAttachmentKind) {
    addCommunityChatMessage({ groupId, content: "", attachmentName: name, attachmentKind: kind });
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 app-header px-2 text-white">
        <button onClick={() => router.push("/chat")} aria-label="戻る" className="rounded-full p-2">
          <ArrowLeft size={20} />
        </button>
        <h1 className="flex-1 truncate text-lg font-bold">{group.name}</h1>
        <button
          onClick={() => {
            setSearchOpen((o) => !o);
            if (searchOpen) setSearchKeyword("");
          }}
          aria-label="メッセージを検索"
          className="rounded-full p-2"
        >
          <Search size={18} />
        </button>
      </header>

      {searchOpen && (
        <div className="shrink-0 border-b border-line-strong bg-white">
          <div className="flex items-center gap-2 px-3 py-2">
            <Search size={16} className="shrink-0 text-text-secondary" />
            <input
              autoFocus
              value={searchKeyword}
              onChange={(e) => setSearchKeyword(e.target.value)}
              placeholder="このルームのメッセージを検索"
              className="h-9 flex-1 bg-transparent text-sm outline-none"
            />
            {searchKeyword && (
              <button onClick={() => setSearchKeyword("")} aria-label="検索をクリア" className="shrink-0 text-text-secondary">
                <X size={16} />
              </button>
            )}
          </div>
          {searchKeyword && (
            <div className="max-h-60 overflow-y-auto border-t border-line-strong">
              {searchResults.length === 0 ? (
                <p className="p-3 text-sm text-text-secondary">一致するメッセージがありません</p>
              ) : (
                searchResults.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => jumpToMessage(m.id)}
                    className="flex w-full flex-col items-start gap-0.5 border-b border-line px-3 py-2 text-left last:border-b-0"
                  >
                    <span className="text-xs text-text-secondary">
                      {m.isMe ? "自分" : m.authorName} ・ {formatMDWeekday(new Date(m.createdAt))} {formatHM(new Date(m.createdAt))}
                    </span>
                    <span className="truncate text-sm">
                      {m.isStamp ? m.content : (m.attachmentName ?? (m.content || "（写真）"))}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {pinnedMessages.length > 0 && (
        <div className="shrink-0 border-b border-line-strong bg-blue-weak">
          <button
            onClick={() => setPinBarOpen((o) => !o)}
            className="flex h-9 w-full items-center gap-1.5 px-3 text-sm font-bold text-primary-blue"
          >
            <Pin size={14} />
            ピン留め（{pinnedMessages.length}件）
          </button>
          {pinBarOpen && (
            <div className="flex flex-col gap-1 px-3 pb-2">
              {pinnedMessages.map((m) => (
                <div key={m.id} className="flex items-center gap-2 rounded-input bg-white px-2.5 py-1.5 text-sm">
                  <button onClick={() => jumpToMessage(m.id)} className="flex min-w-0 flex-1 items-center gap-1.5 text-left">
                    <span className="truncate">{m.isStamp ? m.content : (m.attachmentName ?? (m.content || "（写真）"))}</span>
                    <span className="shrink-0 text-[10px] text-text-secondary">
                      {m.pinScope === "me" ? "自分のみ" : "全員"}
                    </span>
                  </button>
                  <button
                    onClick={() => setCommunityChatMessagePinScope(m.id, null)}
                    aria-label="ピン留めを解除"
                    className="shrink-0 text-text-secondary"
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4">
        {messages.length === 0 ? (
          <EmptyState
            icon={MessageSquare}
            message="まだメッセージがありません"
            actionHint="下の入力欄から最初のメッセージを送れます"
          />
        ) : (
          <div className="flex flex-col gap-3">
            {messages.map((m) => (
              <div
                key={m.id}
                ref={(el) => {
                  messageRefs.current[m.id] = el;
                }}
                className={`flex flex-col rounded-card transition-colors duration-500 ${m.isMe ? "items-end" : "items-start"} ${
                  highlightedId === m.id ? "bg-warning/15" : ""
                }`}
              >
                {!m.isMe && <p className="mb-0.5 px-1 text-xs text-text-secondary">{m.authorName}</p>}
                {m.isStamp ? (
                  <span className="text-6xl leading-none">{m.content}</span>
                ) : m.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={m.photoUrl} alt="" className="max-w-[70%] rounded-card object-cover shadow-card" />
                ) : m.attachmentName ? (
                  <div className="flex max-w-[80%] items-center gap-2 rounded-card bg-white px-3 py-2.5 shadow-card">
                    {m.attachmentKind === "video" ? (
                      <Video size={18} className="shrink-0 text-primary-blue" />
                    ) : (
                      <FileIcon size={18} className="shrink-0 text-primary-blue" />
                    )}
                    <span className="min-w-0 truncate text-sm">{m.attachmentName}</span>
                  </div>
                ) : (
                  <div
                    className={`max-w-[80%] whitespace-pre-wrap rounded-card px-3 py-2 text-sm leading-relaxed ${
                      m.isMe ? "bg-primary-blue text-white" : "bg-white text-text-primary shadow-card"
                    }`}
                  >
                    {m.content}
                  </div>
                )}
                <div className="mt-0.5 flex items-center gap-1.5 px-1">
                  <p className="text-[10px] text-text-secondary">
                    {formatMDWeekday(new Date(m.createdAt))} {formatHM(new Date(m.createdAt))}
                  </p>
                  <button
                    onClick={() => setPinTargetId(m.id)}
                    aria-label={m.pinScope ? "ピン留めを変更" : "ピン留めする"}
                    className={`-my-1 p-1 ${m.pinScope ? "text-primary-blue" : "text-text-secondary/50"}`}
                  >
                    <Pin size={11} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-end gap-2 border-t border-line-strong bg-white p-3">
        <button
          onClick={() => setAttachmentPickerOpen(true)}
          aria-label="添付して送る"
          className="flex h-tap-target w-tap-target shrink-0 items-center justify-center rounded-full text-text-secondary active:bg-blue-weak"
        >
          <Paperclip size={22} />
        </button>
        <button
          onClick={() => setStampPickerOpen(true)}
          aria-label="スタンプを送る"
          className="flex h-tap-target w-tap-target shrink-0 items-center justify-center rounded-full text-text-secondary active:bg-blue-weak"
        >
          <Smile size={22} />
        </button>
        <textarea
          ref={textareaRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="メッセージを入力（エンターで改行）"
          rows={1}
          className="min-h-tap-target max-h-[120px] flex-1 resize-none overflow-y-auto rounded-input border border-line-strong bg-white px-3 py-2.5 leading-tight outline-none focus:ring-2 focus:ring-primary-blue"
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

      <StampPicker open={stampPickerOpen} onOpenChange={setStampPickerOpen} onSelect={sendStamp} />
      <PinScopeSheet
        open={pinTargetId !== null}
        onOpenChange={(o) => !o && setPinTargetId(null)}
        currentScope={pinTarget?.pinScope}
        onSelect={(scope) => {
          if (pinTargetId) setCommunityChatMessagePinScope(pinTargetId, scope);
        }}
      />
      <AttachmentPicker
        open={attachmentPickerOpen}
        onOpenChange={setAttachmentPickerOpen}
        onSendPhoto={sendPhoto}
        onSendFile={sendFile}
      />
    </div>
  );
}
