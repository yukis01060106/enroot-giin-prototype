"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Copy, ExternalLink, Link2, MessageSquare, Settings2 } from "lucide-react";
import { useAppStore } from "@/store/appStore";
import { Dialog } from "@/components/ui/Dialog";
import { NekkoSection } from "@/components/contacts/NekkoSection";
import { CommunityMembersSection } from "@/components/community/CommunityMembersSection";
import { showToast } from "@/lib/notReady";

/** シード投入されている「ねっこの会」のID。この会だけ既存の会員証UIを内包表示する。 */
const NEKKO_GROUP_ID = "cg_nekko";

export function CommunityDetailView({ groupId }: { groupId: string }) {
  const router = useRouter();
  const group = useAppStore((s) => s.communityGroups.find((g) => g.id === groupId));
  const [settingsOpen, setSettingsOpen] = useState(false);

  if (!group) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-text-secondary">この会は見つかりませんでした。</p>
        <button onClick={() => router.push("/community")} className="font-semibold text-primary-blue">
          一覧へ戻る
        </button>
      </div>
    );
  }

  const canManage = group.myRole === "organizer" || group.myRole === "manager";

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 app-header px-2 text-white">
        <button onClick={() => router.push("/community")} aria-label="戻る" className="rounded-full p-2">
          <ArrowLeft size={20} />
        </button>
        <h1 className="flex-1 truncate text-lg font-bold">{group.name}</h1>
        {canManage && (
          <button onClick={() => setSettingsOpen(true)} aria-label="会の設定" className="rounded-full p-2">
            <Settings2 size={18} />
          </button>
        )}
      </header>

      <div className="flex-1 overflow-y-auto p-4">
        <div className="flex flex-col gap-5">
          {group.id === NEKKO_GROUP_ID && <NekkoSection />}

          {group.id !== NEKKO_GROUP_ID && group.description && (
            <p className="text-text-secondary">{group.description}</p>
          )}

          <section>
            <h2 className="mb-2 sec-title">会議URL</h2>
            {group.meetingUrl ? (
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2 rounded-input border border-line-strong bg-white p-3">
                  <Link2 size={16} className="shrink-0 text-primary-blue" />
                  <span className="truncate text-sm text-primary-blue">{group.meetingUrl}</span>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      navigator.clipboard?.writeText(group.meetingUrl ?? "");
                      showToast("リンクをコピーしました");
                    }}
                    className="flex h-tap-target flex-1 items-center justify-center gap-2 rounded-input border border-line-strong font-semibold"
                  >
                    <Copy size={16} />
                    コピー
                  </button>
                  <button
                    onClick={() => window.open(group.meetingUrl, "_blank", "noopener,noreferrer")}
                    className="flex h-tap-target flex-1 items-center justify-center gap-2 rounded-input bg-primary-blue font-bold text-white"
                  >
                    <ExternalLink size={16} />
                    開く
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-sm text-text-secondary">
                {canManage ? "まだ会議URLが登録されていません。右上の設定から登録できます。" : "まだ会議URLが登録されていません。"}
              </p>
            )}
          </section>

          <CommunityMembersSection group={group} />

          <button
            onClick={() => router.push(`/chat?id=${group.id}`)}
            className="flex h-tap-target items-center justify-center gap-2 rounded-input border border-line-strong font-bold text-text-primary"
          >
            <MessageSquare size={18} className="text-primary-blue" />
            チャットを開く
          </button>
        </div>
      </div>

      {canManage && <CommunitySettingsDialog group={group} open={settingsOpen} onOpenChange={setSettingsOpen} />}
    </div>
  );
}

function CommunitySettingsDialog({
  group,
  open,
  onOpenChange,
}: {
  group: { id: string; name: string; description?: string; meetingUrl?: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const updateCommunityGroup = useAppStore((s) => s.updateCommunityGroup);
  const removeCommunityGroup = useAppStore((s) => s.removeCommunityGroup);
  const router = useRouter();
  const [name, setName] = useState(group.name);
  const [description, setDescription] = useState(group.description ?? "");
  const [meetingUrl, setMeetingUrl] = useState(group.meetingUrl ?? "");
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setName(group.name);
      setDescription(group.description ?? "");
      setMeetingUrl(group.meetingUrl ?? "");
      setConfirmingDelete(false);
    }
  }

  function save() {
    if (!name.trim()) return;
    updateCommunityGroup(group.id, {
      name: name.trim(),
      description: description.trim() || undefined,
      meetingUrl: meetingUrl.trim() || null,
    });
    onOpenChange(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="会の設定"
      footer={
        <>
          {confirmingDelete ? (
            <button
              onClick={() => {
                removeCommunityGroup(group.id);
                onOpenChange(false);
                router.push("/community");
              }}
              className="mr-auto px-3 py-2 font-bold text-error"
            >
              本当に削除する
            </button>
          ) : (
            <button onClick={() => setConfirmingDelete(true)} className="mr-auto px-3 py-2 font-semibold text-error">
              会を削除
            </button>
          )}
          <button onClick={() => onOpenChange(false)} className="rounded-input border border-line-strong bg-white px-4 py-2 font-bold text-text-secondary">
            キャンセル
          </button>
          <button
            onClick={save}
            disabled={!name.trim()}
            className="rounded-input border border-blue-dark bg-primary-blue px-4 py-2 font-bold text-white disabled:opacity-40"
          >
            保存
          </button>
        </>
      }
    >
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="会の名前"
        className="h-tap-target rounded-input border border-line-strong bg-white px-3 outline-none focus:ring-2 focus:ring-primary-blue"
      />
      <textarea
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        rows={2}
        placeholder="説明（任意）"
        className="rounded-input border border-line-strong bg-white px-3 py-2 outline-none focus:ring-2 focus:ring-primary-blue"
      />
      <input
        type="url"
        value={meetingUrl}
        onChange={(e) => setMeetingUrl(e.target.value)}
        placeholder="会議URL（任意）"
        className="h-tap-target rounded-input border border-line-strong bg-white px-3 outline-none focus:ring-2 focus:ring-primary-blue"
      />
    </Dialog>
  );
}
