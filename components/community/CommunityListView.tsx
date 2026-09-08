"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Users } from "lucide-react";
import { useAppStore } from "@/store/appStore";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { RoleBadge } from "@/components/community/RoleBadge";

/** コミュニティ（会）の一覧。会ごとに自分の役職バッジを添えて表示する。 */
export function CommunityListView() {
  const router = useRouter();
  const groups = useAppStore((s) => s.communityGroups);
  const [createOpen, setCreateOpen] = useState(false);

  return (
    <div className="flex flex-1 flex-col p-4">
      {groups.length === 0 ? (
        <EmptyState
          icon={Users}
          message="まだ参加している会がありません"
          actionHint="下のボタンから会を作成できます"
        />
      ) : (
        <div className="flex flex-1 flex-col gap-2 overflow-y-auto">
          {groups.map((g) => (
            <button
              key={g.id}
              onClick={() => router.push(`/community?id=${g.id}`)}
              className="flex flex-col gap-1.5 rounded-card bg-white p-3.5 text-left shadow-card"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-bold">{g.name}</p>
                <RoleBadge role={g.myRole} />
              </div>
              {g.description && <p className="line-clamp-2 text-sm text-text-secondary">{g.description}</p>}
              <div className="flex items-center gap-1 text-xs text-text-secondary">
                <Users size={12} />
                {g.members.length + 1}人が参加
              </div>
            </button>
          ))}
        </div>
      )}

      <button
        onClick={() => setCreateOpen(true)}
        className="mt-3 flex h-tap-target items-center justify-center gap-2 rounded-input bg-primary-blue font-bold text-white"
      >
        <Plus size={18} />
        会を作成する
      </button>

      <CreateCommunityDialog open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  );
}

function CreateCommunityDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const addCommunityGroup = useAppStore((s) => s.addCommunityGroup);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  function reset() {
    setName("");
    setDescription("");
  }

  function save() {
    if (!name.trim()) return;
    const created = addCommunityGroup({
      name: name.trim(),
      description: description.trim() || undefined,
    });
    reset();
    onOpenChange(false);
    router.push(`/community?id=${created.id}`);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
      title="会を作成する"
      footer={
        <>
          <button onClick={() => onOpenChange(false)} className="rounded-input border border-line-strong bg-white px-4 py-2 font-bold text-text-secondary">
            キャンセル
          </button>
          <button
            onClick={save}
            disabled={!name.trim()}
            className="rounded-input border border-blue-dark bg-primary-blue px-4 py-2 font-bold text-white disabled:opacity-40"
          >
            作成
          </button>
        </>
      }
    >
      <input
        autoFocus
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
      <p className="text-xs text-text-secondary">会議URLは作成後に設定から登録できます</p>
    </Dialog>
  );
}
