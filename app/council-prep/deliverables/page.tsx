"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowLeft, Archive, FileText, Trash2 } from "lucide-react";
import { SuspenseBoundary } from "@/components/SuspenseBoundary";
import { useDetailId } from "@/lib/useDetailId";
import { useAppStore } from "@/store/appStore";
import { EmptyState } from "@/components/ui/EmptyState";
import { Dialog } from "@/components/ui/Dialog";
import { copyToClipboard } from "@/lib/clipboard";
import { showToast } from "@/lib/notReady";
import { formatYMD } from "@/lib/formatDate";
import { gikaiTemplateTypes, type GikaiTemplateType } from "@/types/models";

const deliverableTypeOrder = Object.keys(gikaiTemplateTypes) as GikaiTemplateType[];

function DeliverableList() {
  const router = useRouter();
  const deliverables = useAppStore((s) => s.deliverables);
  const [typeFilter, setTypeFilter] = useState<GikaiTemplateType | null>(null);

  const sorted = useMemo(
    () => [...deliverables].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [deliverables]
  );
  const filtered = useMemo(
    () => (typeFilter ? sorted.filter((d) => d.type === typeFilter) : sorted),
    [sorted, typeFilter]
  );
  const counts = useMemo(() => {
    const map = {} as Record<GikaiTemplateType, number>;
    for (const type of deliverableTypeOrder) map[type] = 0;
    for (const d of deliverables) {
      if (d.type in map) map[d.type as GikaiTemplateType] += 1;
    }
    return map;
  }, [deliverables]);
  // 一度も作られたことのない種別のチップまで常に並べると選びにくいので、実在するものだけ出す
  const typesInUse = deliverableTypeOrder.filter((type) => counts[type] > 0);

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 app-header px-2 text-white">
        <button onClick={() => router.push("/council-prep")} aria-label="戻る" className="rounded-full p-2">
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-lg font-bold">成果物管理</h1>
      </header>

      {typesInUse.length > 1 && (
        <div className="flex shrink-0 flex-wrap gap-2 border-b border-line-strong bg-white p-3">
          <button
            onClick={() => setTypeFilter(null)}
            className={`rounded-chip border px-3 py-1.5 text-sm font-bold ${
              typeFilter === null ? "border-primary-blue bg-blue-weak text-primary-blue" : "border-line-strong text-text-secondary"
            }`}
          >
            すべて {deliverables.length}
          </button>
          {typesInUse.map((type) => (
            <button
              key={type}
              onClick={() => setTypeFilter(type)}
              className={`rounded-chip border px-3 py-1.5 text-sm font-bold ${
                typeFilter === type ? "border-primary-blue bg-blue-weak text-primary-blue" : "border-line-strong text-text-secondary"
              }`}
            >
              {gikaiTemplateTypes[type]} {counts[type]}
            </button>
          ))}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4">
        {filtered.length === 0 ? (
          <EmptyState
            icon={Archive}
            message={deliverables.length === 0 ? "まだ成果物がありません" : "この種別の成果物はまだありません"}
            actionHint="「一般質問を作る」「視察報告書を作る」等を完了すると、ここに保存されます"
          />
        ) : (
          <div className="flex flex-col gap-2">
            {filtered.map((d) => (
              <button
                key={d.id}
                onClick={() => router.push(`/council-prep/deliverables?id=${d.id}`)}
                className="rounded-card bg-white p-3.5 text-left shadow-card"
              >
                <div className="flex items-center gap-1.5">
                  <span className="rounded-chip bg-blue-weak px-2 py-0.5 text-xs font-semibold text-primary-blue">
                    {gikaiTemplateTypes[d.type as GikaiTemplateType] ?? d.type}
                  </span>
                  {!!d.attachments?.length && (
                    <span className="flex items-center gap-0.5 text-xs text-text-secondary">
                      <FileText size={12} />
                      {d.attachments.length}
                    </span>
                  )}
                </div>
                <p className="mt-1.5 truncate font-bold">{d.title}</p>
                <p className="line-clamp-2 text-sm text-text-secondary">{d.body}</p>
                <p className="mt-1.5 text-xs text-text-secondary">作成日：{formatYMD(new Date(d.createdAt))}</p>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function DeliverableDetail({ id }: { id: string }) {
  const router = useRouter();
  const deliverable = useAppStore((s) => s.deliverables.find((d) => d.id === id));
  const removeDeliverable = useAppStore((s) => s.removeDeliverable);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  if (!deliverable) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-text-secondary">この成果物は見つかりませんでした。</p>
        <button onClick={() => router.push("/council-prep/deliverables")} className="font-semibold text-primary-blue">
          一覧へ戻る
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 app-header px-2 text-white">
        <button
          onClick={() => router.push("/council-prep/deliverables")}
          aria-label="戻る"
          className="rounded-full p-2"
        >
          <ArrowLeft size={20} />
        </button>
        <h1 className="flex-1 truncate text-lg font-bold">{deliverable.title}</h1>
      </header>

      <div className="flex-1 overflow-y-auto p-4">
        <span className="rounded-chip bg-blue-weak px-2 py-0.5 text-xs font-semibold text-primary-blue">
          {gikaiTemplateTypes[deliverable.type as GikaiTemplateType] ?? deliverable.type}
        </span>
        <div className="mt-3 rounded-card bg-white p-4 shadow-card">
          <p className="whitespace-pre-wrap leading-relaxed">{deliverable.body}</p>
        </div>

        {deliverable.attachments && deliverable.attachments.length > 0 && (
          <>
            <h2 className="mb-2 mt-4 sec-title">添付ファイル</h2>
            <div className="flex flex-col gap-2">
              {deliverable.attachments.map((a) =>
                a.kind === "photo" && a.dataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={a.id}
                    src={a.dataUrl}
                    alt={a.name}
                    className="max-h-64 w-full rounded-card object-cover shadow-card"
                  />
                ) : (
                  <div
                    key={a.id}
                    className="flex items-center gap-2 rounded-card bg-white p-3 shadow-card"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-input bg-primary-blue/12 text-primary-blue">
                      <FileText size={18} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{a.name}</p>
                      <p className="text-xs text-text-secondary">PDF（中身は保存されていません）</p>
                    </div>
                  </div>
                )
              )}
            </div>
          </>
        )}

        <p className="mt-3 text-sm text-text-secondary">作成日：{formatYMD(new Date(deliverable.createdAt))}</p>

        <div className="mt-4 flex gap-2">
          <button
            onClick={async () => {
              if (await copyToClipboard(deliverable.body)) showToast("テキストをコピーしました");
              else showToast("コピーできませんでした");
            }}
            className="h-tap-target flex-1 rounded-input border border-line-strong font-semibold"
          >
            テキストをコピー
          </button>
          <button
            onClick={() => setConfirmingDelete(true)}
            aria-label="削除"
            className="flex h-tap-target w-tap-target shrink-0 items-center justify-center rounded-input border border-error text-error"
          >
            <Trash2 size={18} />
          </button>
        </div>
      </div>

      <Dialog
        open={confirmingDelete}
        onOpenChange={setConfirmingDelete}
        title="成果物を削除"
        footer={
          <>
            <button
              onClick={() => setConfirmingDelete(false)}
              className="rounded-input border border-line-strong bg-white px-4 py-2 font-bold text-text-secondary"
            >
              キャンセル
            </button>
            <button
              onClick={() => {
                removeDeliverable(deliverable.id);
                router.push("/council-prep/deliverables");
              }}
              className="rounded-input bg-error px-4 py-2 font-semibold text-white"
            >
              削除する
            </button>
          </>
        }
      >
        <p className="leading-relaxed">「{deliverable.title}」を削除しますか？この操作は取り消せません。</p>
      </Dialog>
    </div>
  );
}

function DeliverablesInner() {
  const id = useDetailId();
  if (id) return <DeliverableDetail id={id} />;
  return <DeliverableList />;
}

/**
 * 成果物管理。議会準備の各ウィザード（一般質問・視察報告書・政務活動費収支報告書）を
 * 完了すると、生成された完成文書がここに自動保存される。以前はウィザードを
 * 終えるとコピー・印刷した分しか手元に残らず、あとから見返す手段が無かった。
 */
export default function DeliverablesPage() {
  return (
    <SuspenseBoundary>
      <DeliverablesInner />
    </SuspenseBoundary>
  );
}
