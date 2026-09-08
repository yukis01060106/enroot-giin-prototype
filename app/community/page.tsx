"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { SuspenseBoundary } from "@/components/SuspenseBoundary";
import { useDetailId } from "@/lib/useDetailId";
import { CommunityListView } from "@/components/community/CommunityListView";
import { CommunityDetailView } from "@/components/community/CommunityDetailView";

function CommunityInner() {
  const router = useRouter();
  const groupId = useDetailId();

  if (groupId) {
    return <CommunityDetailView groupId={groupId} />;
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 app-header px-2 text-white">
        <button onClick={() => router.push("/")} aria-label="戻る" className="rounded-full p-2">
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-lg font-bold">コミュニティ</h1>
      </header>

      <CommunityListView />
    </div>
  );
}

export default function CommunityPage() {
  return (
    <SuspenseBoundary>
      <CommunityInner />
    </SuspenseBoundary>
  );
}
