"use client";

import { useState } from "react";
import Link from "next/link";
import { Users, Plus } from "lucide-react";
import { useAppStore } from "@/store/appStore";
import { EmptyState } from "@/components/ui/EmptyState";
import { AddConnectionDialog } from "@/components/contacts/AddConnectionDialog";

/** つながり（アプリ利用者）タブ。メールアドレスで名刺交換した相手の一覧。 */
export function ConnectionListView() {
  const connections = useAppStore((s) => s.connections);
  const [addDialogOpen, setAddDialogOpen] = useState(false);

  return (
    <div className="p-4">
      <button
        onClick={() => setAddDialogOpen(true)}
        className="flex h-tap-target w-full items-center justify-center gap-2 rounded-input border border-primary-blue font-semibold text-primary-blue"
      >
        <Plus size={18} />
        メールアドレスで名刺交換
      </button>

      <h2 className="mb-2 mt-5 sec-title">つながり一覧（{connections.length}件）</h2>
      {connections.length === 0 ? (
        <EmptyState
          icon={Users}
          message="まだつながりがありません"
          actionHint="上のボタンからメールアドレスで名刺交換できます"
        />
      ) : (
        <div className="flex flex-col gap-2">
          {connections.map((c) => (
            <Link
              key={c.id}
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
              <span className="min-w-0">
                <p className="truncate">{c.name}</p>
                <p className="truncate text-sm text-text-secondary">
                  {[c.councilName, c.email].filter(Boolean).join(" ・ ")}
                </p>
              </span>
            </Link>
          ))}
        </div>
      )}

      <AddConnectionDialog open={addDialogOpen} onOpenChange={setAddDialogOpen} />
    </div>
  );
}
