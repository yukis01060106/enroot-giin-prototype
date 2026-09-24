"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowLeft, ChevronLeft, FileText, IdCard, Receipt, Megaphone, ChevronRight } from "lucide-react";
import { useAppStore, weeklyPostingTarget } from "@/store/appStore";
import { formatYen } from "@/lib/currencyFormat";
import { formatMDWeekday, toYmd } from "@/lib/formatDate";
import { Dialog } from "@/components/ui/Dialog";
import { MonthCalendar } from "@/components/calendar/MonthCalendar";

/** 月の移動。末日は移動先の月に合わせて詰める（1/31の翌月は2/28）。 */
function addMonths(d: Date, n: number): Date {
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const lastDate = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return new Date(target.getFullYear(), target.getMonth(), Math.min(d.getDate(), lastDate));
}

type ViewMode = "month" | "day";

/** 月表示で矢印を押して遡れる範囲。0=今月〜11=11か月前まで、過去1年ぶん。 */
const MAX_MONTH_OFFSET = 11;

/** 日表示で矢印で遡れる範囲。0=今日〜365=365日前まで、過去1年ぶん。 */
const MAX_DAY_OFFSET = 365;

function monthOffsetLabel(offset: number, d: Date): string {
  const ym = `${d.getFullYear()}年${d.getMonth() + 1}月`;
  if (offset === 0) return `今月（${ym}）`;
  if (offset === 1) return `先月（${ym}）`;
  return ym;
}

function dayOffsetLabel(offset: number, d: Date): string {
  const md = formatMDWeekday(d);
  if (offset === 0) return `今日（${md}）`;
  if (offset === 1) return `昨日（${md}）`;
  return md;
}

function monthRange(offset: number): { start: Date; end: Date } {
  const now = new Date();
  return {
    start: new Date(now.getFullYear(), now.getMonth() - offset, 1),
    end: new Date(now.getFullYear(), now.getMonth() - offset + 1, 1),
  };
}

function dayRange(offset: number): { start: Date; end: Date } {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
  return { start, end: new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1) };
}

function inRange(iso: string, range: { start: Date; end: Date }): boolean {
  const d = new Date(iso);
  return d >= range.start && d < range.end;
}

function toYm(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/**
 * 「活用レポート」。メモ・つながり・投稿・経費のこれまでの本物の記録データから
 * 集計する（AI生成ではない、単純な集計）。月ごと（過去1年ぶん、プルダウン）と
 * 日ごと（過去1年ぶん、左右矢印で1日ずつ）をタブで切り替えられる。
 */
export default function UsageReportPage() {
  const router = useRouter();
  const records = useAppStore((s) => s.memos);
  const persons = useAppStore((s) => s.persons);
  const connections = useAppStore((s) => s.connections);
  const expenses = useAppStore((s) => s.expenses);
  const weeklyFacebookCount = useAppStore((s) => s.weeklyFacebookCount);
  const weeklyLineCount = useAppStore((s) => s.weeklyLineCount);

  const [viewMode, setViewMode] = useState<ViewMode>("month");
  const [monthOffset, setMonthOffset] = useState<number>(0);
  const [dayOffset, setDayOffset] = useState<number>(0);
  const [dayPickerOpen, setDayPickerOpen] = useState(false);
  /** ピッカー内で表示している月（選んだ日と別に、月送りだけできるように独立させる）。 */
  const [pickerFocusedMonth, setPickerFocusedMonth] = useState(() => new Date());

  const target = useMemo(
    () => (viewMode === "month" ? monthRange(monthOffset).start : dayRange(dayOffset).start),
    [viewMode, monthOffset, dayOffset]
  );
  const range = useMemo(
    () => (viewMode === "month" ? monthRange(monthOffset) : dayRange(dayOffset)),
    [viewMode, monthOffset, dayOffset]
  );
  /** 「今」を含む期間を見ているか（今月／今日）。SNS発信の週次集計はここでのみ出す。 */
  const isCurrentPeriod = viewMode === "month" ? monthOffset === 0 : dayOffset === 0;
  const periodLabel = viewMode === "month" ? (isCurrentPeriod ? "今月" : "この月") : isCurrentPeriod ? "今日" : "この日";

  const acceptedConnections = useMemo(() => connections.filter((c) => c.status === "accepted"), [connections]);

  const periodRecords = useMemo(() => records.filter((r) => inRange(r.createdAt, range)), [records, range]);
  // 「つながり」は、これまでどおりの名刺（persons）とメールアドレスで交換した
  // アプリ利用者（connections、承諾済みのみ）の合計で数える。
  const periodPersons = useMemo(() => persons.filter((p) => inRange(p.createdAt, range)), [persons, range]);
  const periodConnections = useMemo(
    () => acceptedConnections.filter((c) => c.connectedAt && inRange(c.connectedAt, range)),
    [acceptedConnections, range]
  );
  const totalConnectionsCount = persons.length + acceptedConnections.length;
  const periodConnectionsCount = periodPersons.length + periodConnections.length;

  const periodExpenses = useMemo(() => expenses.filter((e) => inRange(e.date, range)), [expenses, range]);
  const periodExpenseTotal = useMemo(() => periodExpenses.reduce((sum, e) => sum + e.amount, 0), [periodExpenses]);
  const periodExpenseByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of periodExpenses) map[e.category] = (map[e.category] ?? 0) + e.amount;
    return map;
  }, [periodExpenses]);

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 app-header px-2 text-white">
        <button onClick={() => router.push("/")} aria-label="戻る" className="rounded-full p-2">
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-lg font-bold">活用レポート</h1>
      </header>

      <div className="flex shrink-0 gap-2 border-b border-line-strong bg-white px-4 pt-3">
        {(["month", "day"] as const).map((mode) => (
          <button
            key={mode}
            onClick={() => setViewMode(mode)}
            className={`flex-1 rounded-t-input px-2 pb-2.5 pt-1.5 text-sm font-bold ${
              viewMode === mode
                ? "border-b-2 border-primary-blue text-primary-blue"
                : "border-b-2 border-transparent text-text-secondary"
            }`}
          >
            {mode === "month" ? "月ごと" : "日ごと"}
          </button>
        ))}
      </div>

      {viewMode === "month" ? (
        <div className="flex shrink-0 items-center gap-2 border-b border-line-strong bg-white px-4 py-3">
          <button
            onClick={() => setMonthOffset((o) => Math.min(o + 1, MAX_MONTH_OFFSET))}
            disabled={monthOffset >= MAX_MONTH_OFFSET}
            aria-label="前の月"
            className="flex h-tap-target w-tap-target shrink-0 items-center justify-center rounded-input border border-line-strong bg-white disabled:opacity-30"
          >
            <ChevronLeft size={20} />
          </button>
          {/*
            表示中の月の文字自体をタップしても、プルダウンで一気に別の月へ
            飛べるようにする（矢印は1か月ずつ、これは遠い月へのショートカット）。
            見た目はテキストのまま、実体はネイティブのselectを重ねる。
          */}
          <select
            aria-label="対象月を選ぶ"
            value={monthOffset}
            onChange={(e) => setMonthOffset(Number(e.target.value))}
            className="flex-1 bg-transparent text-center text-sm font-bold outline-none"
          >
            {Array.from({ length: MAX_MONTH_OFFSET + 1 }, (_, offset) => (
              <option key={offset} value={offset}>
                {monthOffsetLabel(offset, monthRange(offset).start)}
              </option>
            ))}
          </select>
          <button
            onClick={() => setMonthOffset((o) => Math.max(o - 1, 0))}
            disabled={monthOffset <= 0}
            aria-label="次の月"
            className="flex h-tap-target w-tap-target shrink-0 items-center justify-center rounded-input border border-line-strong bg-white disabled:opacity-30"
          >
            <ChevronRight size={20} />
          </button>
        </div>
      ) : (
        <div className="flex shrink-0 items-center gap-2 border-b border-line-strong bg-white px-4 py-3">
          <button
            onClick={() => setDayOffset((o) => Math.min(o + 1, MAX_DAY_OFFSET))}
            disabled={dayOffset >= MAX_DAY_OFFSET}
            aria-label="前の日"
            className="flex h-tap-target w-tap-target shrink-0 items-center justify-center rounded-input border border-line-strong bg-white disabled:opacity-30"
          >
            <ChevronLeft size={20} />
          </button>
          {/*
            表示中の日付をタップすると、アプリ内で自前に描く月間カレンダーの
            ポップアップを開いて別の日を選べるようにする（矢印は1日ずつ、
            これは遠い日へのショートカット）。以前はネイティブのinput[type=date]に
            重ねていたが、タップしてもOS標準のピッカーが開かない環境があり、
            機種・ブラウザに左右されないよう自前のカレンダーに置き換えた。
          */}
          <button
            onClick={() => {
              setPickerFocusedMonth(target);
              setDayPickerOpen(true);
            }}
            className="h-tap-target flex-1 rounded-input text-center text-sm font-bold"
          >
            {dayOffsetLabel(dayOffset, target)}
          </button>
          <button
            onClick={() => setDayOffset((o) => Math.max(o - 1, 0))}
            disabled={dayOffset <= 0}
            aria-label="次の日"
            className="flex h-tap-target w-tap-target shrink-0 items-center justify-center rounded-input border border-line-strong bg-white disabled:opacity-30"
          >
            <ChevronRight size={20} />
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4">
        {/* 数値4つの指標カード。広い画面では2×2だと1枚が400px超になって
            数字の右が空くだけなので、横1列に並べる。 */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <button
            onClick={() =>
              router.push(
                viewMode === "month" ? `/memo?month=${toYm(target)}` : `/memo?date=${toYmd(target)}`
              )
            }
            className="rounded-card bg-white p-4 text-left shadow-card"
          >
            <FileText size={22} className="text-primary-blue" />
            <p className="mt-2 text-2xl font-bold">{periodRecords.length}件</p>
            <p className="text-sm text-text-secondary">{periodLabel}のメモ</p>
          </button>
          <button onClick={() => router.push("/contacts")} className="rounded-card bg-white p-4 text-left shadow-card">
            <IdCard size={22} className="text-primary-blue" />
            <p className="mt-2 text-2xl font-bold">{periodConnectionsCount}件</p>
            <p className="text-sm text-text-secondary">{periodLabel}増えたつながり</p>
          </button>
          {isCurrentPeriod ? (
            <button onClick={() => router.push("/posting")} className="rounded-card bg-white p-4 text-left shadow-card">
              <Megaphone size={22} className="text-accent-rose" />
              <p className="mt-2 text-2xl font-bold">{weeklyFacebookCount + weeklyLineCount}件</p>
              <p className="text-sm text-text-secondary">今週のSNS発信（目標{weeklyPostingTarget}件）</p>
            </button>
          ) : (
            <div className="rounded-card bg-white p-4 shadow-card opacity-60">
              <Megaphone size={22} className="text-accent-rose" />
              <p className="mt-2 text-2xl font-bold">―</p>
              <p className="text-sm text-text-secondary">
                SNS発信は週次集計のため{viewMode === "month" ? "過去月" : "過去の日"}は表示できません
              </p>
            </div>
          )}
          <button onClick={() => router.push("/expense")} className="rounded-card bg-white p-4 text-left shadow-card">
            <Receipt size={22} className="text-accent-amber" />
            <p className="mt-2 text-2xl font-bold">{formatYen(periodExpenseTotal)}</p>
            <p className="text-sm text-text-secondary">{periodLabel}の経費</p>
          </button>
        </div>

        {Object.keys(periodExpenseByCategory).length > 0 && (
          <>
            <h2 className="mb-2 mt-6 sec-title">経費の内訳</h2>
            <button
              onClick={() => router.push("/expense")}
              className="flex w-full flex-col gap-1 rounded-card bg-white p-4 text-left shadow-card"
            >
              {Object.entries(periodExpenseByCategory).map(([cat, amount]) => (
                <div key={cat} className="flex justify-between py-1">
                  <span>{cat}</span>
                  <span className="font-semibold">{formatYen(amount)}</span>
                </div>
              ))}
            </button>
          </>
        )}

        <h2 className="mb-2 mt-6 sec-title">総計</h2>
        <div className="rounded-card bg-white p-4 shadow-card">
          <button
            onClick={() => router.push("/memo")}
            className="flex w-full items-center justify-between py-1"
          >
            <span>累計のメモ件数</span>
            <span className="flex items-center gap-1 font-semibold">
              {records.length}件
              <ChevronRight size={16} className="text-text-secondary" />
            </span>
          </button>
          <button onClick={() => router.push("/contacts")} className="flex w-full items-center justify-between py-1">
            <span>累計のつながり件数</span>
            <span className="flex items-center gap-1 font-semibold">
              {totalConnectionsCount}件
              <ChevronRight size={16} className="text-text-secondary" />
            </span>
          </button>
        </div>
      </div>

      <DayPickerDialog
        open={dayPickerOpen}
        onOpenChange={setDayPickerOpen}
        focusedMonth={pickerFocusedMonth}
        onFocusedMonthChange={setPickerFocusedMonth}
        selectedDay={target}
        minDay={dayRange(MAX_DAY_OFFSET).start}
        maxDay={dayRange(0).start}
        onSelectDay={(day) => {
          const today = dayRange(0).start;
          const diffDays = Math.round((today.getTime() - day.getTime()) / 86400000);
          setDayOffset(Math.min(Math.max(diffDays, 0), MAX_DAY_OFFSET));
          setDayPickerOpen(false);
        }}
      />
    </div>
  );
}

/**
 * 活用レポート「日ごと」用の日付選択ポップアップ。
 *
 * ネイティブのinput[type=date]に頼ると、OS・ブラウザによってピッカーの
 * 見た目や開き方（グリッド／ホイール等）が変わり、タップしても何も起きない
 * 環境もあった。機種に依存しないよう、カレンダー画面と同じMonthCalendarを
 * ここでも使う（以前はisDisabledが無く月グリッド一式を丸ごと複製していたが、
 * MonthCalendar側にisDisabledを足したことで、月送りの枠だけのラッパーになった）。
 */
function DayPickerDialog({
  open,
  onOpenChange,
  focusedMonth,
  onFocusedMonthChange,
  selectedDay,
  minDay,
  maxDay,
  onSelectDay,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  focusedMonth: Date;
  onFocusedMonthChange: (month: Date) => void;
  selectedDay: Date;
  minDay: Date;
  maxDay: Date;
  onSelectDay: (day: Date) => void;
}) {
  const canGoEarlier = addMonths(focusedMonth, -1) >= new Date(minDay.getFullYear(), minDay.getMonth(), 1);
  const canGoLater = addMonths(focusedMonth, 1) <= new Date(maxDay.getFullYear(), maxDay.getMonth(), 1);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="日付を選ぶ"
      footer={
        <button
          onClick={() => onOpenChange(false)}
          className="rounded-input border border-blue-dark bg-primary-blue px-4 py-2 font-bold text-white"
        >
          閉じる
        </button>
      }
    >
      <div className="flex items-center justify-between">
        <button
          onClick={() => onFocusedMonthChange(addMonths(focusedMonth, -1))}
          disabled={!canGoEarlier}
          aria-label="前の月"
          className="flex h-tap-target w-tap-target items-center justify-center rounded-input disabled:opacity-30"
        >
          <ChevronLeft size={20} />
        </button>
        <p className="font-bold">
          {focusedMonth.getFullYear()}年{focusedMonth.getMonth() + 1}月
        </p>
        <button
          onClick={() => onFocusedMonthChange(addMonths(focusedMonth, 1))}
          disabled={!canGoLater}
          aria-label="次の月"
          className="flex h-tap-target w-tap-target items-center justify-center rounded-input disabled:opacity-30"
        >
          <ChevronRight size={20} />
        </button>
      </div>

      <MonthCalendar
        focusedMonth={focusedMonth}
        selectedDay={selectedDay}
        hasEvents={() => false}
        isDisabled={(day) => day < minDay || day > maxDay}
        onSelectDay={onSelectDay}
      />
    </Dialog>
  );
}
