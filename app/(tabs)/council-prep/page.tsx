"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronRight, PenLine, FileText, ClipboardList, Headset, FolderArchive, Archive } from "lucide-react";

function LiveCard({
  icon: Icon,
  title,
  subtitle,
  href,
  tone = "bg-primary-blue",
}: {
  icon: typeof PenLine;
  title: string;
  subtitle: string;
  href: string;
  /** カードの塗り。案Aはグラデーションを使わないので単色クラスを渡す。 */
  tone?: string;
}) {
  return (
    <Link
      href={href}
      className={`flex items-center gap-3 rounded-card ${tone} p-4 text-white`}
    >
      <Icon size={32} />
      <div className="min-w-0 flex-1">
        <p className="font-bold">{title}</p>
        <p className="text-xs text-white/70">{subtitle}</p>
      </div>
      <ChevronRight size={20} />
    </Link>
  );
}

export default function CouncilPrepPage() {
  const router = useRouter();
  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 app-header px-2 text-white">
        <button onClick={() => router.push("/")} aria-label="戻る" className="rounded-full p-2">
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-lg font-bold">議会準備</h1>
      </header>

      <div className="flex-1 overflow-y-auto p-4">
        <h2 className="mb-2 sec-title">つくる</h2>
        <div className="flex flex-col gap-2">
          <LiveCard
            icon={PenLine}
            title="一般質問を作る"
            subtitle="美咲と一緒に、テーマ設定から通告書まで6ステップで作成"
            href="/council-prep/general-question"
          />
        </div>

        <h2 className="mb-2 mt-6 sec-title">報告する</h2>
        <div className="flex flex-col gap-2">
          <LiveCard
            icon={FileText}
            title="視察報告書を作る"
            subtitle="視察先・目的とメモから、報告書の草案を3ステップで作成"
            href="/council-prep/inspection-report"
            tone="bg-accent-teal"
          />
          <LiveCard
            icon={ClipboardList}
            title="政務活動費収支報告書を作る"
            subtitle="記録済みの経費データから収支報告書を自動集計"
            href="/council-prep/expense-report"
            tone="bg-accent-teal"
          />
        </div>

        <h2 className="mb-2 mt-6 sec-title">管理する</h2>
        <div className="flex flex-col gap-2">
          <LiveCard
            icon={Headset}
            title="住民相談を管理"
            subtitle="相談メモの対応状況（未対応・対応中・完了）を一覧管理"
            href="/council-prep/consultations"
            tone="bg-accent-indigo"
          />
          <LiveCard
            icon={FolderArchive}
            title="テンプレート管理"
            subtitle="通告書・報告書等の書式を議会ごとに保存"
            href="/council-prep/templates"
            tone="bg-accent-indigo"
          />
          <LiveCard
            icon={Archive}
            title="成果物管理"
            subtitle="作成した通告書・報告書をまとめて確認"
            href="/council-prep/deliverables"
            tone="bg-accent-indigo"
          />
        </div>

        <div className="h-4" />
      </div>
    </div>
  );
}
