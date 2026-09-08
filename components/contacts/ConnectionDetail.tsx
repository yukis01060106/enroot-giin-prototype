"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, IdCard, Mail, Unlink } from "lucide-react";
import { useAppStore } from "@/store/appStore";
import { Dialog } from "@/components/ui/Dialog";
import { BusinessCardFrame } from "@/components/profile/BusinessCardFrame";

export function ConnectionDetail({ connectionId }: { connectionId: string }) {
  const router = useRouter();
  const connection = useAppStore((s) => s.connections.find((c) => c.id === connectionId));
  const removeConnection = useAppStore((s) => s.removeConnection);
  const [confirmingRemove, setConfirmingRemove] = useState(false);

  if (!connection) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-text-secondary">このつながりは見つかりませんでした。</p>
        <button onClick={() => router.push("/contacts")} className="font-semibold text-primary-blue">
          一覧へ戻る
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 app-header px-2 text-white">
        <button onClick={() => router.push("/contacts")} aria-label="戻る" className="rounded-full p-2">
          <ArrowLeft size={20} />
        </button>
        <h1 className="flex-1 truncate text-lg font-bold">{connection.name}</h1>
      </header>

      <div className="flex-1 overflow-y-auto p-4">
        <BusinessCardFrame>
          <div className="relative flex items-center gap-1.5">
            <IdCard size={17} />
            <span className="text-xs font-bold tracking-[0.15em]">名刺</span>
          </div>
          <div className="relative mt-5 flex items-center gap-4">
            {connection.avatarPhotoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={connection.avatarPhotoUrl}
                alt=""
                className="h-16 w-16 shrink-0 rounded-card object-cover"
              />
            ) : (
              <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-card bg-white/15 text-2xl font-bold">
                {connection.name.slice(0, 1) || "?"}
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate text-2xl font-bold">{connection.name}</p>
              {connection.councilName && <p className="truncate text-sm text-white/85">{connection.councilName}</p>}
            </div>
          </div>
        </BusinessCardFrame>

        <div className="mt-4 flex items-center gap-2 rounded-card bg-white p-3 shadow-card">
          <Mail size={18} className="shrink-0 text-primary-blue" />
          <a href={`mailto:${connection.email}`} className="truncate text-primary-blue">
            {connection.email}
          </a>
        </div>

        <button
          onClick={() => setConfirmingRemove(true)}
          className="mt-6 flex h-tap-target w-full items-center justify-center gap-2 rounded-input border border-error font-bold text-error"
        >
          <Unlink size={18} />
          つながりを解除
        </button>
      </div>

      <Dialog
        open={confirmingRemove}
        onOpenChange={setConfirmingRemove}
        title="つながりを解除"
        footer={
          <>
            <button onClick={() => setConfirmingRemove(false)} className="rounded-input border border-line-strong bg-white px-4 py-2 font-bold text-text-secondary">
              キャンセル
            </button>
            <button
              onClick={() => {
                removeConnection(connection.id);
                router.push("/contacts");
              }}
              className="rounded-input bg-error px-4 py-2 font-semibold text-white"
            >
              解除する
            </button>
          </>
        }
      >
        <p className="leading-relaxed">「{connection.name}」さんとのつながりを解除しますか？</p>
      </Dialog>
    </div>
  );
}
