"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowLeft, Plus, SquarePen } from "lucide-react";
import { useAppStore } from "@/store/appStore";
import { MemoFormDialog } from "@/components/memo/MemoFormDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { formatMDWeekday, fromYmd, toYmd } from "@/lib/formatDate";
import { memoBody, memoHeadline, type MemoModel } from "@/types/models";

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

export default function MemoPage() {
  const router = useRouter();
  const memos = useAppStore((s) => s.memos);
  const [dialogOpen, setDialogOpen] = useState(false);
  /** 編集中のメモのID。null なら新規。ストアから都度引き直す（削除後に古い実体を掴まないため）。 */
  const [editingId, setEditingId] = useState<string | null>(null);
  const editingMemo = editingId ? (memos.find((m) => m.id === editingId) ?? null) : null;

  const groups = useMemo(() => {
    const sorted = [...memos].sort((a, b) => {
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
  }, [memos]);

  const today = new Date();
  const todayYmd = toYmd(today);
  const yesterdayYmd = toYmd(new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1));

  function openAdd() {
    setEditingId(null);
    setDialogOpen(true);
  }

  return (
    <div className="relative flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 app-header px-2 text-white">
        <button onClick={() => router.push("/")} aria-label="戻る" className="rounded-full p-2">
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-lg font-bold">メモ</h1>
      </header>

      <div className="flex-1 overflow-y-auto p-4 pb-24">
        {groups.length === 0 ? (
          <EmptyState
            icon={SquarePen}
            message="メモはまだありません"
            actionHint="「メモを書く」から書き留められます"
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
        onClick={openAdd}
        className="absolute bottom-5 right-5 flex h-tap-target items-center gap-2 rounded-input border border-blue-dark bg-primary-blue px-5 text-[17px] font-bold text-white"
      >
        <Plus size={20} />
        メモを書く
      </button>

      <MemoFormDialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) setEditingId(null);
        }}
        editingMemo={editingMemo}
      />
    </div>
  );
}
