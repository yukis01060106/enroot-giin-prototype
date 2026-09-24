"use client";

import { useState } from "react";
import { Plus, X, ChevronDown, Check, Users } from "lucide-react";
import { useAppStore } from "@/store/appStore";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { RoleBadge } from "@/components/community/RoleBadge";
import { communityRoleLabels, type CommunityGroupModel, type CommunityRole } from "@/types/models";

const avatarColors = [
  "bg-primary-blue",
  "bg-light-green",
  "bg-accent-indigo",
  "bg-accent-teal",
  "bg-accent-rose",
  "bg-accent-amber",
];

/** 名前から決定的に色を選ぶ。写真を持たない参加者を毎回同じ色のイニシャル円で表示するため。 */
function colorFor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return avatarColors[hash % avatarColors.length];
}

function InitialAvatar({ name }: { name: string }) {
  return (
    <span
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-bold text-white ${colorFor(name)}`}
    >
      {name.slice(0, 1) || "?"}
    </span>
  );
}

/**
 * 参加者一覧。自分の行を先頭に合成して表示する（membersには「自分」を含めないため）。
 * 役職変更は主催者のみ、招待・削除は主催者・運営メンバーのみに絞る。
 */
export function CommunityMembersSection({ group }: { group: CommunityGroupModel }) {
  const profile = useAppStore((s) => s.profile);
  const addCommunityMember = useAppStore((s) => s.addCommunityMember);
  const removeCommunityMember = useAppStore((s) => s.removeCommunityMember);
  const updateCommunityMemberRole = useAppStore((s) => s.updateCommunityMemberRole);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [roleMenuFor, setRoleMenuFor] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<{ id: string; name: string } | null>(null);

  const canManage = group.myRole === "organizer" || group.myRole === "manager";
  const canChangeRole = group.myRole === "organizer";

  return (
    <section>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="sec-title">参加者（{group.members.length + 1}人）</h2>
        {canManage && (
          <button
            onClick={() => setInviteOpen(true)}
            className="flex items-center gap-1 text-sm font-semibold text-primary-blue"
          >
            <Plus size={14} />
            招待
          </button>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2.5 rounded-card bg-white p-2.5 shadow-card">
          <InitialAvatar name={profile.displayName} />
          <p className="min-w-0 flex-1 truncate text-sm font-semibold">{profile.displayName}（自分）</p>
          <RoleBadge role={group.myRole} />
        </div>

        {group.members.map((m) => (
          <div key={m.id} className="flex items-center gap-2.5 rounded-card bg-white p-2.5 shadow-card">
            <InitialAvatar name={m.name} />
            <p className="min-w-0 flex-1 truncate text-sm font-semibold">{m.name}</p>
            {canChangeRole ? (
              <button onClick={() => setRoleMenuFor(m.id)} className="flex shrink-0 items-center gap-0.5">
                <RoleBadge role={m.role} />
                <ChevronDown size={12} className="text-text-secondary" />
              </button>
            ) : (
              <RoleBadge role={m.role} />
            )}
            {canManage && (
              <button
                onClick={() => setRemoveTarget({ id: m.id, name: m.name })}
                aria-label="参加者を削除"
                className="shrink-0 text-text-secondary"
              >
                <X size={16} />
              </button>
            )}
          </div>
        ))}
      </div>

      <InviteMemberDialog groupId={group.id} open={inviteOpen} onOpenChange={setInviteOpen} onAdd={addCommunityMember} />

      <Dialog
        open={roleMenuFor !== null}
        onOpenChange={(o) => !o && setRoleMenuFor(null)}
        title="役職を変更"
        footer={
          <button
            onClick={() => setRoleMenuFor(null)}
            className="rounded-input border border-line-strong bg-white px-4 py-2 font-bold text-text-secondary"
          >
            閉じる
          </button>
        }
      >
        <div className="flex flex-col gap-2">
          {(Object.keys(communityRoleLabels) as CommunityRole[]).map((role) => (
            <button
              key={role}
              onClick={() => {
                if (roleMenuFor) updateCommunityMemberRole(group.id, roleMenuFor, role);
                setRoleMenuFor(null);
              }}
              className="flex items-center justify-between rounded-input border border-line-strong px-3 py-2.5 text-left"
            >
              <span>{communityRoleLabels[role]}</span>
              <RoleBadge role={role} />
            </button>
          ))}
        </div>
      </Dialog>

      <Dialog
        open={removeTarget !== null}
        onOpenChange={(o) => !o && setRemoveTarget(null)}
        title="参加者を削除"
        footer={
          <>
            <button
              onClick={() => setRemoveTarget(null)}
              className="rounded-input border border-line-strong bg-white px-4 py-2 font-bold text-text-secondary"
            >
              キャンセル
            </button>
            <button
              onClick={() => {
                if (removeTarget) removeCommunityMember(group.id, removeTarget.id);
                setRemoveTarget(null);
              }}
              className="rounded-input bg-error px-4 py-2 font-semibold text-white"
            >
              削除する
            </button>
          </>
        }
      >
        <p className="leading-relaxed">「{removeTarget?.name}」をこの会から削除しますか？</p>
      </Dialog>
    </section>
  );
}

/**
 * 参加者の招待は「つながり」登録済みの相手からのみ選べる（メールアドレス等の
 * 自由入力は不可）。選んだ時点で承認フロー無しに即座に参加者となる。
 */
function InviteMemberDialog({
  groupId,
  open,
  onOpenChange,
  onAdd,
}: {
  groupId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (groupId: string, name: string, role: CommunityRole) => void;
}) {
  const allConnections = useAppStore((s) => s.connections);
  const connections = allConnections.filter((c) => c.status === "accepted");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [role, setRole] = useState<CommunityRole>("member");

  function reset() {
    setSelectedIds([]);
    setRole("member");
  }

  function toggle(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function save() {
    if (selectedIds.length === 0) return;
    for (const id of selectedIds) {
      const connection = connections.find((c) => c.id === id);
      if (connection) onAdd(groupId, connection.name, role);
    }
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
      title="参加者を招待"
      footer={
        <>
          <button onClick={() => onOpenChange(false)} className="rounded-input border border-line-strong bg-white px-4 py-2 font-bold text-text-secondary">
            キャンセル
          </button>
          <button
            onClick={save}
            disabled={selectedIds.length === 0}
            className="rounded-input border border-blue-dark bg-primary-blue px-4 py-2 font-bold text-white disabled:opacity-40"
          >
            招待（{selectedIds.length}人）
          </button>
        </>
      }
    >
      {connections.length === 0 ? (
        <EmptyState
          icon={Users}
          message="つながりを追加してから招待できます"
          actionHint="「つながり」画面でメールアドレスから名刺交換してください"
        />
      ) : (
        <>
          <p className="text-xs text-text-secondary">つながりの中から招待する人を選んでください</p>
          <div className="flex flex-col gap-2">
            {connections.map((c) => {
              const selected = selectedIds.includes(c.id);
              return (
                <button
                  key={c.id}
                  onClick={() => toggle(c.id)}
                  className={`flex items-center gap-3 rounded-input border px-3 py-2.5 text-left ${
                    selected ? "border-primary-blue bg-blue-weak" : "border-line-strong"
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      selected ? "border-primary-blue bg-primary-blue text-white" : "border-line-strong"
                    }`}
                  >
                    {selected && <Check size={13} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{c.name}</p>
                    {c.councilName && <p className="truncate text-xs text-text-secondary">{c.councilName}</p>}
                  </span>
                </button>
              );
            })}
          </div>
          <div>
            <span className="mb-1.5 block text-xs text-text-secondary">招待後の役職</span>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as CommunityRole)}
              className="h-tap-target w-full rounded-input border border-line-strong bg-white px-3"
            >
              {(Object.keys(communityRoleLabels) as CommunityRole[]).map((r) => (
                <option key={r} value={r}>
                  {communityRoleLabels[r]}
                </option>
              ))}
            </select>
          </div>
        </>
      )}
    </Dialog>
  );
}
