"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus, MapPin, Video, CalendarX2, Vote, ChevronLeft, ChevronRight, SquarePen } from "lucide-react";
import { MonthCalendar } from "@/components/calendar/MonthCalendar";
import { TimeGridCalendar } from "@/components/calendar/TimeGridCalendar";
import { YearCalendar } from "@/components/calendar/YearCalendar";
import { AddScheduleDialog } from "@/components/calendar/AddScheduleDialog";
import { MemoFormDialog } from "@/components/memo/MemoFormDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAppStore } from "@/store/appStore";
import { formatHM, formatMDWeekday, toYmd } from "@/lib/formatDate";
import { memoBody, memoHeadline, type MemoModel } from "@/types/models";

/**
 * カレンダーの表示単位。EnRoot本体と同じ5つ。
 *
 * 1日・3日・1週間は時間軸（TimeGridCalendar）で、1ヶ月・1年は日付のグリッドで
 * 見せる。1ヶ月を時間軸にすると1日あたりの高さが数pxになって何も読めないため、
 * 「予定の時間配置を見る」ビューと「日付をたどる」ビューで作りを分けている。
 */
const views = [
  { key: "day", label: "1日", days: 1 },
  { key: "days3", label: "3日", days: 3 },
  { key: "week", label: "週", days: 7 },
  { key: "month", label: "月", days: 0 },
  { key: "year", label: "年", days: 0 },
] as const;
type CalendarView = (typeof views)[number]["key"];

function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

/** 月・年の移動。末日は移動先の月に合わせて詰める（1/31の翌月は2/28）。 */
function addMonths(d: Date, n: number): Date {
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const lastDate = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return new Date(target.getFullYear(), target.getMonth(), Math.min(d.getDate(), lastDate));
}

/** 表示に含まれる日の並び。月・年ビューでは使わない。 */
function visibleDays(view: CalendarView, anchor: Date): Date[] {
  if (view === "week") {
    const start = addDays(anchor, -anchor.getDay());
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }
  const count = views.find((v) => v.key === view)?.days ?? 1;
  return Array.from({ length: count }, (_, i) => addDays(anchor, i));
}

export default function CalendarPage() {
  const router = useRouter();
  const schedules = useAppStore((s) => s.schedules);
  const memos = useAppStore((s) => s.memos);

  const [view, setView] = useState<CalendarView>("month");
  /** 表示の基準日。どのビューでも「いま見ている日」はこれ1つで持つ。 */
  const [selectedDay, setSelectedDay] = useState(() => new Date());

  const [dialogOpen, setDialogOpen] = useState(false);
  /** 編集中の予定のID。null なら新規追加。ストアから都度引き直す。 */
  const [editingId, setEditingId] = useState<string | null>(null);
  const editingSchedule = editingId ? (schedules.find((s) => s.id === editingId) ?? null) : null;
  /** 空き枠から追加するときの開始時刻（"09:00"）。通常の追加ボタンでは付けない。 */
  const [pendingStartTime, setPendingStartTime] = useState<string | undefined>(undefined);

  const [memoDialogOpen, setMemoDialogOpen] = useState(false);
  const [editingMemoId, setEditingMemoId] = useState<string | null>(null);
  const editingMemo = editingMemoId ? (memos.find((m) => m.id === editingMemoId) ?? null) : null;
  const [memoDate, setMemoDate] = useState(() => toYmd(new Date()));

  const isTimeGrid = view === "day" || view === "days3" || view === "week";
  const days = useMemo(() => visibleDays(view, selectedDay), [view, selectedDay]);

  const selectedSchedules = useMemo(
    () =>
      schedules
        .filter((s) => isSameDay(new Date(s.startAt), selectedDay))
        .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime()),
    [schedules, selectedDay]
  );
  const selectedMemos = useMemo(
    () => memos.filter((m) => m.date === toYmd(selectedDay)),
    [memos, selectedDay]
  );

  /** 予定かメモが1件でもある日。カレンダーの印に使う。 */
  const hasEvents = (day: Date) =>
    schedules.some((s) => isSameDay(new Date(s.startAt), day)) || memos.some((m) => m.date === toYmd(day));

  const today = new Date();
  const isTodayVisible = isTimeGrid
    ? days.some((d) => isSameDay(d, today))
    : view === "month"
      ? selectedDay.getFullYear() === today.getFullYear() && selectedDay.getMonth() === today.getMonth()
      : selectedDay.getFullYear() === today.getFullYear();

  /** 前後の移動幅は表示単位に合わせる（3日表示なら3日ずつ動く）。 */
  function shift(direction: 1 | -1) {
    if (view === "month") setSelectedDay(addMonths(selectedDay, direction));
    else if (view === "year") setSelectedDay(addMonths(selectedDay, direction * 12));
    else setSelectedDay(addDays(selectedDay, direction * (views.find((v) => v.key === view)?.days ?? 1)));
  }

  const rangeLabel = (() => {
    if (view === "month") return `${selectedDay.getFullYear()}年${selectedDay.getMonth() + 1}月`;
    if (view === "year") return `${selectedDay.getFullYear()}年`;
    if (view === "day") return `${selectedDay.getFullYear()}年${formatMDWeekday(selectedDay)}`;
    const first = days[0];
    const last = days[days.length - 1];
    return `${formatMDWeekday(first)} 〜 ${formatMDWeekday(last)}`;
  })();

  function openAddSchedule(startTime?: string) {
    setEditingId(null);
    setPendingStartTime(startTime);
    setDialogOpen(true);
  }
  function openEditSchedule(id: string) {
    setEditingId(id);
    setPendingStartTime(undefined);
    setDialogOpen(true);
  }
  function openAddMemo(day: Date) {
    setEditingMemoId(null);
    setMemoDate(toYmd(day));
    setMemoDialogOpen(true);
  }
  function openEditMemo(memo: MemoModel) {
    setEditingMemoId(memo.id);
    setMemoDate(memo.date);
    setMemoDialogOpen(true);
  }

  return (
    <div className="relative flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 app-header px-2 text-white">
        <button onClick={() => router.push("/")} aria-label="戻る" className="rounded-full p-2">
          <ArrowLeft size={20} />
        </button>
        <h1 className="flex-1 text-lg font-bold">カレンダー</h1>
        {!isTodayVisible && (
          <button
            onClick={() => setSelectedDay(new Date())}
            className="rounded-chip bg-white/20 px-3 py-1.5 text-sm font-semibold"
          >
            今日
          </button>
        )}
      </header>

      {/* 表示の切り替え。5つとも同じ幅で並べ、今どの単位で見ているかを1行で示す。 */}
      <div className="shrink-0 border-b border-line bg-white px-3 pt-2">
        <div className="content-action flex rounded-input border border-line-strong p-0.5">
          {views.map((v) => (
            <button
              key={v.key}
              onClick={() => setView(v.key)}
              aria-pressed={view === v.key}
              className={`flex-1 rounded-input py-1.5 text-sm font-semibold transition-colors ${
                view === v.key ? "bg-blue-weak text-primary-blue" : "text-text-secondary"
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between py-1.5">
          <button onClick={() => shift(-1)} aria-label="前へ" className="p-2 text-text-secondary">
            <ChevronLeft size={20} />
          </button>
          <span className="text-sm font-bold">{rangeLabel}</span>
          <button onClick={() => shift(1)} aria-label="次へ" className="p-2 text-text-secondary">
            <ChevronRight size={20} />
          </button>
        </div>
      </div>

      {/*
       * 時間軸のビューは自前でスクロールする（日付の行を出したままにするため）ので、
       * 外側は伸ばさずに高さを渡す。月・年は中身の高さぶんだけ縦に伸びるので、
       * これまでどおり外側でスクロールさせる。
       */}
      <div className={`flex-1 ${isTimeGrid ? "flex min-h-0 flex-col p-3 pb-20" : "overflow-y-auto p-4"}`}>
        {isTimeGrid ? (
          <TimeGridCalendar
            key={view}
            days={days}
            schedules={schedules}
            memos={memos}
            selectedDay={selectedDay}
            onSelectDay={setSelectedDay}
            onSelectSchedule={(s) => openEditSchedule(s.id)}
            onCreateAt={(day, hhmm) => {
              setSelectedDay(day);
              openAddSchedule(hhmm);
            }}
            onSelectMemo={openEditMemo}
            onCreateMemo={openAddMemo}
          />
        ) : view === "year" ? (
          <>
            <YearCalendar
              year={selectedDay.getFullYear()}
              hasEvents={hasEvents}
              onSelectDay={(day) => {
                setSelectedDay(day);
                setView("day");
              }}
              onSelectMonth={(month) => {
                setSelectedDay(month);
                setView("month");
              }}
            />
            {/* 12月が「予定を追加する」の下に隠れないための余白（月表示の末尾と同じ扱い）。 */}
            <div className="h-20" />
          </>
        ) : (
          <>
            <MonthCalendar
              focusedMonth={selectedDay}
              selectedDay={selectedDay}
              hasEvents={hasEvents}
              onSelectDay={setSelectedDay}
            />

            <h2 className="mb-2 mt-4 sec-title">選択した日の予定</h2>
            {selectedSchedules.length === 0 ? (
              <EmptyState icon={CalendarX2} message="この日の予定はありません" />
            ) : (
              <div className="flex flex-col gap-2">
                {selectedSchedules.map((s) => (
                  <div key={s.id} className="flex items-start gap-3 rounded-card bg-white p-3 shadow-card">
                    <div className="pt-0.5 text-right">
                      <p className="font-bold text-primary-blue">{formatHM(new Date(s.startAt))}</p>
                      {s.endAt && <p className="text-xs text-text-secondary">〜{formatHM(new Date(s.endAt))}</p>}
                    </div>
                    {/* 予定そのものを押すと編集に入る（時間を間違えたときに入れ直さずに直せる） */}
                    <button
                      onClick={() => openEditSchedule(s.id)}
                      aria-label={`${s.title} を編集`}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        <p className="truncate">{s.title}</p>
                        {s.scheduleType && (
                          <span className="flex shrink-0 items-center gap-1 rounded-chip bg-error/12 px-1.5 py-0.5 text-[10px] font-bold text-error">
                            <Vote size={10} />
                            {s.scheduleType === "election_day" ? "投票日" : "公示日"}
                          </span>
                        )}
                      </div>
                      {s.location && (
                        <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-text-secondary">
                          <MapPin size={12} className="shrink-0" />
                          {s.location}
                        </p>
                      )}
                    </button>
                    {s.meetingUrl && (
                      <button
                        onClick={() => window.open(s.meetingUrl, "_blank", "noopener,noreferrer")}
                        aria-label="オンライン会議に参加"
                        className="flex shrink-0 items-center gap-1 rounded-chip bg-accent-indigo/12 px-2 py-1 text-xs font-semibold text-accent-indigo"
                      >
                        <Video size={13} />
                        参加
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="mb-2 mt-5 flex items-center justify-between">
              <h2 className="sec-title">この日のメモ</h2>
              <button
                onClick={() => openAddMemo(selectedDay)}
                className="flex items-center gap-1 text-sm font-semibold text-primary-blue"
              >
                <SquarePen size={14} />
                メモを書く
              </button>
            </div>
            {selectedMemos.length === 0 ? (
              <p className="rounded-card bg-white p-3 text-sm text-text-secondary shadow-card">
                この日のメモはありません
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {selectedMemos.map((m) => {
                  const body = memoBody(m);
                  return (
                    <button
                      key={m.id}
                      onClick={() => openEditMemo(m)}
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
            )}
            <div className="h-20" />
          </>
        )}
      </div>

      <button
        onClick={() => openAddSchedule()}
        className="absolute bottom-5 right-5 flex h-tap-target items-center gap-2 rounded-input border border-blue-dark bg-primary-blue px-5 text-[17px] font-bold text-white"
      >
        <Plus size={20} />
        予定を追加する
      </button>

      <AddScheduleDialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) {
            setEditingId(null);
            setPendingStartTime(undefined);
          }
        }}
        selectedDay={selectedDay}
        editingSchedule={editingSchedule}
        initialStartTime={pendingStartTime}
      />

      <MemoFormDialog
        open={memoDialogOpen}
        onOpenChange={(open) => {
          setMemoDialogOpen(open);
          if (!open) setEditingMemoId(null);
        }}
        editingMemo={editingMemo}
        defaultDate={memoDate}
      />
    </div>
  );
}
