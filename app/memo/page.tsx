"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowLeft, Camera, Edit, Mic, Plus, SquarePen } from "lucide-react";
import { useAppStore } from "@/store/appStore";
import { MemoFormDialog } from "@/components/memo/MemoFormDialog";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { SuspenseBoundary } from "@/components/SuspenseBoundary";
import { useDetailId } from "@/lib/useDetailId";
import { formatMDWeekday, fromYmd, toYmd } from "@/lib/formatDate";
import { hasGikaiMemoLinkTarget, memoBody, memoHeadline, type MemoModel } from "@/types/models";

type CategoryFilter = "all" | "memo" | "calendar" | "todo" | "gikai" | "consultation";

const categoryFilters: { key: CategoryFilter; label: string }[] = [
  { key: "all", label: "すべて" },
  { key: "memo", label: "メモ" },
  { key: "calendar", label: "予定" },
  { key: "todo", label: "Todo" },
  { key: "gikai", label: "議会準備" },
  { key: "consultation", label: "住民相談" },
];

function matchesCategory(memo: MemoModel, filter: CategoryFilter): boolean {
  if (filter === "all") return true;
  if (filter === "memo") return !memo.linkTargets?.length || memo.linkTargets.includes("memo");
  if (filter === "gikai") return hasGikaiMemoLinkTarget(memo.linkTargets);
  return !!memo.linkTargets?.includes(filter);
}

/**
 * メモの一覧。日付の新しい順に並べ、同じ日のメモは1つの見出しの下にまとめる。
 *
 * 一覧に出すのは1行目（見出し）と、続きがあれば2行だけ。全文は開いて読む。
 * 長いメモが数件あるだけで一覧が画面を埋め、「いつ何を書いたか」を追う
 * ためのビューとして機能しなくなるため。
 */
function dayLabel(ymd: string, todayYmd: string, yesterdayYmd: string): string {
  if (ymd === todayYmd) return "今日";
  if (ymd === yesterdayYmd) return "昨日";
  const d = fromYmd(ymd);
  return `${d.getFullYear() === new Date().getFullYear() ? "" : `${d.getFullYear()}年`}${formatMDWeekday(d)}`;
}

/** "2026-09" のようなYYYY-MM文字列を「2026年9月」に整形する（活用レポートの月別集計から来た場合に使う）。 */
function formatYm(ym: string): string {
  const [y, m] = ym.split("-");
  return `${y}年${Number(m)}月`;
}

function MemoPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const month = searchParams.get("month");
  /** 活用レポートの日ごと表示から「?date=YYYY-MM-DD」で来た場合、その日だけに絞り込む。 */
  const date = searchParams.get("date");
  const idParam = useDetailId("id");
  const memos = useAppStore((s) => s.memos);
  const [dialogOpen, setDialogOpen] = useState(false);
  /** 編集中のメモのID。null なら新規。ストアから都度引き直す（削除後に古い実体を掴まないため）。 */
  const [editingId, setEditingId] = useState<string | null>(null);
  const editingMemo = editingId ? (memos.find((m) => m.id === editingId) ?? null) : null;
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");

  /*
   * ホーム・検索・活用レポート等の「/memo?id=」付きリンクから開いた場合、
   * そのメモの編集ダイアログを自動で開く（このリポジトリで一貫して使っている
   * 「前回値との比較」パターンで、初回描画時にも効くようにする）。
   */
  const [openedIdParam, setOpenedIdParam] = useState<string | null>(null);
  if (idParam !== openedIdParam) {
    setOpenedIdParam(idParam);
    if (idParam) {
      setEditingId(idParam);
      setDialogOpen(true);
    }
  }

  const groups = useMemo(() => {
    const byPeriod = date
      ? memos.filter((m) => m.date === date)
      : month
        ? memos.filter((m) => m.date.slice(0, 7) === month)
        : memos;
    const filtered = byPeriod.filter((m) => matchesCategory(m, categoryFilter));
    const sorted = [...filtered].sort((a, b) => {
      // 日付が同じなら、あとで書いた方を上に
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
    const out: { date: string; memos: MemoModel[] }[] = [];
    for (const m of sorted) {
      const last = out[out.length - 1];
      if (last && last.date === m.date) last.memos.push(m);
      else out.push({ date: m.date, memos: [m] });
    }
    return out;
  }, [memos, month, date, categoryFilter]);

  const today = new Date();
  const todayYmd = toYmd(today);
  const yesterdayYmd = toYmd(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1));

  return (
    <div className="relative flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 app-header px-2 text-white">
        <button onClick={() => router.push("/")} aria-label="戻る" className="rounded-full p-2">
          <ArrowLeft size={20} />
        </button>
        <h1 className="flex-1 text-lg font-bold">
          メモ{date ? `（${formatMDWeekday(fromYmd(date))}）` : month ? `（${formatYm(month)}）` : ""}
        </h1>
      </header>

      {/* 横スクロールにはせず、3列×2行のグリッドで画面幅に収める（6カテゴリぶん）。 */}
      <div className="grid shrink-0 grid-cols-3 gap-1.5 border-b border-line-strong bg-white px-4 py-2.5">
        {categoryFilters.map((f) => (
          <button
            key={f.key}
            onClick={() => setCategoryFilter(f.key)}
            className={`truncate rounded-chip px-2 py-1.5 text-sm font-semibold ${
              categoryFilter === f.key ? "bg-primary-blue text-white" : "bg-neutral-gray text-text-secondary"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-4 pb-24">
        {groups.length === 0 ? (
          <EmptyState
            icon={SquarePen}
            message={
              categoryFilter !== "all"
                ? "このカテゴリのメモはありません"
                : date || month
                  ? "この期間のメモはありません"
                  : "メモはまだありません"
            }
            actionHint="「メモを残す」から書き留められます"
          />
        ) : (
          groups.map((g) => (
            <div key={g.date} className="mb-4">
              <h2 className="mb-2 sec-title">{dayLabel(g.date, todayYmd, yesterdayYmd)}</h2>
              <div className="flex flex-col gap-2">
                {g.memos.map((m) => {
                  const body = memoBody(m);
                  return (
                    <button
                      key={m.id}
                      onClick={() => {
                        setEditingId(m.id);
                        setDialogOpen(true);
                      }}
                      className="w-full rounded-card bg-white p-3 text-left shadow-card"
                    >
                      <p className="truncate font-bold">{memoHeadline(m)}</p>
                      {body && (
                        <p className="mt-1 line-clamp-2 whitespace-pre-wrap text-sm text-text-secondary">{body}</p>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      <button
        onClick={() => setAddSheetOpen(true)}
        className="absolute bottom-5 right-5 flex h-tap-target items-center gap-2 rounded-input border border-blue-dark bg-primary-blue px-5 text-[17px] font-bold text-white"
      >
        <Plus size={20} />
        メモを残す
      </button>

      <MemoFormDialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setEditingId(null);
        }}
        editingMemo={editingMemo}
      />

      <BottomSheet open={addSheetOpen} onOpenChange={setAddSheetOpen}>
        <div className="flex flex-col gap-4 pb-2">
          <button
            onClick={() => {
              setAddSheetOpen(false);
              router.push("/memo/capture?mode=text");
            }}
            className="flex h-tap-target items-center justify-center gap-3 rounded-input bg-primary-blue text-lg font-bold text-white"
          >
            <Edit size={28} />
            文字で書く
          </button>
          <button
            onClick={() => {
              setAddSheetOpen(false);
              router.push("/memo/capture?mode=voice");
            }}
            className="flex h-tap-target items-center justify-center gap-3 rounded-input bg-primary-blue text-lg font-bold text-white"
          >
            <Mic size={28} />
            音声で記録
          </button>
          <button
            onClick={() => {
              setAddSheetOpen(false);
              router.push("/memo/capture?mode=photo");
            }}
            className="flex h-tap-target items-center justify-center gap-3 rounded-input bg-primary-blue text-lg font-bold text-white"
          >
            <Camera size={28} />
            写真で記録
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}

export default function MemoPage() {
  return (
    <SuspenseBoundary>
      <MemoPageInner />
    </SuspenseBoundary>
  );
}
