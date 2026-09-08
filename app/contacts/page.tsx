"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Settings2 } from "lucide-react";
import { SuspenseBoundary } from "@/components/SuspenseBoundary";
import { useDetailId } from "@/lib/useDetailId";
import { PersonListView } from "@/components/contacts/PersonListView";
import { PersonDetail } from "@/components/contacts/PersonDetail";
import { ConnectionListView } from "@/components/contacts/ConnectionListView";
import { ConnectionDetail } from "@/components/contacts/ConnectionDetail";

type ContactsTab = "connections" | "cards";

function ContactsInner() {
  const router = useRouter();
  const personId = useDetailId("id");
  const connectionId = useDetailId("connectionId");
  const [tab, setTab] = useState<ContactsTab>("connections");

  if (personId) {
    return <PersonDetail personId={personId} />;
  }
  if (connectionId) {
    return <ConnectionDetail connectionId={connectionId} />;
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 app-header px-2 text-white">
        <button onClick={() => router.push("/")} aria-label="戻る" className="rounded-full p-2">
          <ArrowLeft size={20} />
        </button>
        <h1 className="flex-1 text-lg font-bold">つながり</h1>
        <button
          onClick={() => router.push("/settings/tags")}
          aria-label="タグ設定"
          className="rounded-full p-2"
        >
          <Settings2 size={20} />
        </button>
      </header>

      <div className="flex gap-2 border-b border-line-strong bg-white px-4 pt-2">
        {(
          [
            { key: "connections", label: "つながり" },
            { key: "cards", label: "その他の名刺" },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-2 pb-2.5 text-sm font-bold border-b-2 ${
              tab === t.key ? "border-primary-blue text-primary-blue" : "border-transparent text-text-secondary"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto">
        {tab === "connections" ? <ConnectionListView /> : <PersonListView />}
      </div>
    </div>
  );
}

export default function ContactsPage() {
  return (
    <SuspenseBoundary>
      <ContactsInner />
    </SuspenseBoundary>
  );
}
