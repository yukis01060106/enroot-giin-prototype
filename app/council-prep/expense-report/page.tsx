"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { WizardShell } from "@/components/gikai/WizardShell";
import { AttachmentsField } from "@/components/gikai/AttachmentsField";
import { TemplateReferenceBanner } from "@/components/gikai/TemplateReferenceBanner";
import { SuspenseBoundary } from "@/components/SuspenseBoundary";
import { useDetailId } from "@/lib/useDetailId";
import { useAppStore } from "@/store/appStore";
import { showToast } from "@/lib/notReady";
import { copyToClipboard } from "@/lib/clipboard";
import * as gikai from "@/lib/gikaiDraftMockService";
import { PrintAllowed } from "@/components/PrintAllowed";
import type { DeliverableAttachment } from "@/types/models";

const stepTitles = ["対象期間の確認", "メモから選ぶ", "収支報告書プレビュー"];
const secretaryTips = [
  "対象期間を選んでください。記録済みの経費データから自動で集計しますね。",
  "「議会準備・政務活動費用収支報告書」に紐づけたメモがあれば選んでください。備考として報告書に盛り込みますね。",
  "収支報告書ができました。証憑との突合をお忘れなく。",
];
const periods = ["今月", "先月", "今年度"] as const;
type Period = (typeof periods)[number];

/** 「今年度」は4月始まり・翌年3月末までの日本の年度基準。 */
function periodRange(period: Period, now: Date): { start: Date; end: Date } {
  if (period === "今月") {
    return { start: new Date(now.getFullYear(), now.getMonth(), 1), end: new Date(now.getFullYear(), now.getMonth() + 1, 1) };
  }
  if (period === "先月") {
    return { start: new Date(now.getFullYear(), now.getMonth() - 1, 1), end: new Date(now.getFullYear(), now.getMonth(), 1) };
  }
  const fiscalYearStart = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return { start: new Date(fiscalYearStart, 3, 1), end: new Date(fiscalYearStart + 1, 3, 1) };
}

function ExpenseReportPageInner() {
  const router = useRouter();
  const templateId = useDetailId("templateId");
  const template = useAppStore((s) => s.gikaiTemplates.find((t) => t.id === templateId) ?? null);
  const addTodo = useAppStore((s) => s.addTodo);
  const addDeliverable = useAppStore((s) => s.addDeliverable);
  const expenses = useAppStore((s) => s.expenses);
  const allMemos = useAppStore((s) => s.memos);
  /** メモ作成時に「議会準備・政務活動費用収支報告書」に紐づけたものだけが、ここでの材料候補になる。 */
  const expenseMemos = useMemo(
    () => allMemos.filter((m) => m.linkTargets?.includes("gikai_expense")),
    [allMemos]
  );

  const [step, setStep] = useState(0);
  const [processing, setProcessing] = useState(false);
  const [period, setPeriod] = useState<Period>(periods[0]);
  const [selectedMemoIds, setSelectedMemoIds] = useState<Set<string>>(new Set());
  const [report, setReport] = useState("");
  const [attachments, setAttachments] = useState<DeliverableAttachment[]>([]);

  const { total, byCategory, count } = useMemo(() => {
    const { start, end } = periodRange(period, new Date());
    const target = expenses.filter((e) => {
      const d = new Date(e.date);
      return d >= start && d < end;
    });
    const byCat: Record<string, number> = {};
    for (const e of target) byCat[e.category] = (byCat[e.category] ?? 0) + e.amount;
    return { total: target.reduce((sum, e) => sum + e.amount, 0), byCategory: byCat, count: target.length };
  }, [expenses, period]);

  function toggleMemo(id: string) {
    setSelectedMemoIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function goNext() {
    if (step === stepTitles.length - 1) {
      finish();
      return;
    }
    setProcessing(true);
    await new Promise((r) => setTimeout(r, 600));
    if (step === 1) {
      const notes = expenseMemos.filter((m) => selectedMemoIds.has(m.id)).map((m) => m.content);
      setReport(gikai.generateSeimuKatsudouhiReport({ periodLabel: period, total, byCategory, count, notes }));
    }
    setProcessing(false);
    setStep((s) => s + 1);
  }

  function finish() {
    addDeliverable({
      type: "seimu_katsudo",
      title: `${period}分`,
      body: report,
      attachments: attachments.length > 0 ? attachments : undefined,
    });
    addTodo({
      title: `政務活動費収支報告書（${period}分）の提出`,
      dueDate: new Date(Date.now() + 10 * 86400000).toISOString(),
    });
    router.push("/council-prep");
    showToast("収支報告書の草案が完成しました。成果物に保存し、提出のToDoを追加しました。");
  }

  return (
    <WizardShell
      title="政務活動費収支報告書"
      stepTitles={stepTitles}
      step={step}
      processing={processing}
      tip={secretaryTips[step]}
      canAdvance
      onBack={() => setStep((s) => s - 1)}
      onNext={goNext}
    >
      {/* 報告書の印刷は機能そのものなので、既定の印刷ブロックを解除する */}
      <PrintAllowed />
      <TemplateReferenceBanner template={template} />
      {step === 0 && (
        <div className="flex flex-wrap gap-2">
          {periods.map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={`rounded-chip px-3 py-1.5 text-sm font-semibold ${
                period === p ? "bg-primary-blue text-white" : "bg-white text-text-secondary shadow-card"
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      )}

      {step === 1 && (
        <div>
          <p className="mb-2 font-bold">収支報告書向けのメモ（複数選択可）</p>
          {expenseMemos.length === 0 ? (
            <p className="text-text-secondary">
              「議会準備・政務活動費用収支報告書」に紐づけたメモがまだありません。備考なしで報告書を作成します。
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {expenseMemos.map((m) => {
                const selected = selectedMemoIds.has(m.id);
                const label = m.content.length > 16 ? `${m.content.slice(0, 16)}…` : m.content;
                return (
                  <button
                    key={m.id}
                    onClick={() => toggleMemo(m.id)}
                    className={`rounded-chip px-3 py-1.5 text-sm font-semibold ${
                      selected ? "bg-primary-blue text-white" : "bg-white text-text-secondary shadow-card"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {step === 2 && (
        <div className="flex flex-col gap-3">
          <div className="rounded-card bg-white p-4 shadow-card">
            <textarea
              value={report}
              onChange={(e) => setReport(e.target.value)}
              rows={12}
              className="no-print w-full rounded-input border border-line-strong bg-white p-3 leading-relaxed outline-none focus:ring-2 focus:ring-primary-blue"
            />
            {/* textareaは印刷時にレイアウトが崩れる（一部ブラウザで空欄・切れる）ため、
                印刷時だけ現在の内容を通常のテキストとして表示する */}
            <p className="hidden whitespace-pre-wrap leading-relaxed print:block">{report}</p>
          </div>
          <div className="no-print flex gap-2">
            <button
              onClick={() => window.print()}
              className="h-tap-target flex-1 rounded-input border border-line-strong font-semibold"
            >
              PDF出力
            </button>
            <button
              onClick={async () => {
                // 失敗しても黙って終わらせない。クリップボードAPIが使えない環境では
                // copyToClipboard 側が非表示のtextarea経由で写す
                if (await copyToClipboard(report)) showToast("テキストをコピーしました");
                else showToast("コピーできませんでした。お手数ですが印刷をご利用ください");
              }}
              className="h-tap-target flex-1 rounded-input border border-line-strong font-semibold"
            >
              テキストをコピー
            </button>
          </div>
          <AttachmentsField attachments={attachments} onChange={setAttachments} />
        </div>
      )}
    </WizardShell>
  );
}

export default function ExpenseReportPage() {
  return (
    <SuspenseBoundary>
      <ExpenseReportPageInner />
    </SuspenseBoundary>
  );
}
