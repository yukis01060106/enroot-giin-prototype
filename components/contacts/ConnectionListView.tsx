"use client";

import { useState } from "react";
import Link from "next/link";
import { Users, Plus, Clock } from "lucide-react";
import { useAppStore } from "@/store/appStore";
import { EmptyState } from "@/components/ui/EmptyState";
import { ConnectionExchangeSheet } from "@/components/contacts/ConnectionExchangeSheet";
import type { ConnectionModel } from "@/types/models";

function ConnectionRow({ c }: { c: ConnectionModel }) {
  return (
    <Link
      href={`/contacts?connectionId=${c.id}`}
      className="flex items-center gap-3 rounded-card bg-white p-3 shadow-card"
    >
      {c.avatarPhotoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={c.avatarPhotoUrl} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
      ) : (
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-blue/12 font-semibold text-primary-blue">
          {c.name.slice(0, 1) || "?"}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <p className="truncate">{c.name}</p>
        <p className="truncate text-sm text-text-secondary">
          {[c.councilName, c.email].filter(Boolean).join(" ・ ")}
        </p>
      </span>
      {c.status === "pending" && (
        <span className="flex shrink-0 items-center gap-1 rounded-chip bg-warning/15 px-2 py-1 text-xs font-bold text-warning">
          <Clock size={12} />
          保留中
        </span>
      )}
    </Link>
  );
}

/** つながり（アプリ利用者）タブ。メールアドレスで名刺交換した相手の一覧。 */
export function ConnectionListView() {
  const connections = useAppStore((s) => s.connections);
  const [addDialogOpen, setAddDialogOpen] = useState(false);

  const pending = connections.filter((c) => c.status === "pending");
  const accepted = connections.filter((c) => c.status === "accepted");

  return (
    <div className="p-4">
      <button
        onClick={() => setAddDialogOpen(true)}
        className="flex h-tap-target w-full items-center justify-center gap-2 rounded-input border border-primary-blue font-semibold text-primary-blue"
      >
        <Plus size={18} />
        名刺交換する
      </button>

      {pending.length > 0 && (
        <>
          <h2 className="mb-2 mt-5 sec-title">承諾待ち（{pending.length}件）</h2>
          <div className="flex flex-col gap-2">
            {pending.map((c) => (
              <ConnectionRow key={c.id} c={c} />
            ))}
          </div>
        </>
      )}

      <h2 className="mb-2 mt-5 sec-title">つながり一覧（{accepted.length}件）</h2>
      {accepted.length === 0 ? (
        <EmptyState
          icon={Users}
          message="まだつながりがありません"
          actionHint="上のボタンから名刺交換できます"
        />
      ) : (
        <div className="flex flex-col gap-2">
          {accepted.map((c) => (
            <ConnectionRow key={c.id} c={c} />
          ))}
        </div>
      )}

      <ConnectionExchangeSheet open={addDialogOpen} onOpenChange={setAddDialogOpen} />
    </div>
  );
}
