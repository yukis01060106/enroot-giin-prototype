"use client";

import { useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { isHoliday } from "@/lib/holidays";
import { formatHM, toYmd } from "@/lib/formatDate";
import { memoHeadline, type MemoModel, type ScheduleModel } from "@/types/models";

/** 1時間ぶんの高さ(px)。24時間で1152pxになる。 */
const HOUR_PX = 48;
/** 予定ブロックの最小の高さ。15分の予定でもタイトルが1行読める程度は確保する。 */
const MIN_BLOCK_PX = 22;
/** 予定が無い日に最初に見せたい時刻。朝の活動から始まる想定。 */
const DEFAULT_SCROLL_HOUR = 8;

const weekdayJa = ["日", "月", "火", "水", "木", "金", "土"];

function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function minutesOfDay(d: Date): number {
  return d.getHours() * 60 + d.getMinutes();
}

type Block = {
  schedule: ScheduleModel;
  startMin: number;
  endMin: number;
  /** 何列目に置くか（0始まり）。 */
  lane: number;
  /** その予定が属する重なりの塊の列数。 */
  laneCount: number;
};

/**
 * 1日ぶんの予定を、重なりを避けて横に並べるための配置を求める。
 *
 * 時間が重なっている予定どうしを1つの塊にまとめ、塊ごとに列数を決める。
 * 全体で一律に列数を決めると、朝に2件重なっているだけで、夕方の単独の予定まで
 * 半分の幅になってしまう。
 */
function layoutDay(schedules: ScheduleModel[]): Block[] {
  const items = schedules
    .map((schedule) => {
      const start = new Date(schedule.startAt);
      const end = schedule.endAt ? new Date(schedule.endAt) : new Date(start.getTime() + 3600000);
      const startMin = minutesOfDay(start);
      // 日をまたぐ予定はその日の終わりで切る（翌日側には出さない。開始日で1本として読む）
      const rawEnd = isSameDay(start, end) ? minutesOfDay(end) : 1440;
      return { schedule, startMin, endMin: Math.max(rawEnd, startMin + 15) };
    })
    .sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

  const out: Block[] = [];
  let group: Omit<Block, "laneCount">[] = [];
  let groupEnd = -1;
  let laneEnds: number[] = [];

  const flush = () => {
    if (group.length === 0) return;
    const laneCount = Math.max(...group.map((b) => b.lane)) + 1;
    for (const b of group) out.push({ ...b, laneCount });
    group = [];
    laneEnds = [];
  };

  for (const item of items) {
    // 直前までの塊とまったく重ならないなら、そこで塊を区切る
    if (item.startMin >= groupEnd) flush();
    let lane = laneEnds.findIndex((end) => end <= item.startMin);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = item.endMin;
    group.push({ ...item, lane });
    groupEnd = Math.max(groupEnd, item.endMin);
  }
  flush();
  return out;
}

/**
 * 1日・3日・1週間で使う時間軸のカレンダー。
 *
 * 縦が時刻（0〜24時）、横が日。予定は開始時刻の位置に、長さぶんの高さで置く。
 * 時刻を持たないメモは時間軸に載せられないので、上部の帯にまとめる
 * （Googleカレンダー等の「終日」の行と同じ考え方）。
 *
 * 表示を切り替えたときに初期スクロール位置へ戻したいので、呼び出し側は
 * `key={view}` を付けてビューごとに作り直す。日送りでは位置を保つ
 * （同じ表示のまま前後の日を見ていくとき、毎回8時へ飛ぶと落ち着かない）。
 */
export function TimeGridCalendar({
  days,
  schedules,
  memos,
  selectedDay,
  onSelectDay,
  onSelectSchedule,
  onCreateAt,
  onSelectMemo,
  onCreateMemo,
}: {
  days: Date[];
  schedules: ScheduleModel[];
  memos: MemoModel[];
  selectedDay: Date;
  onSelectDay: (day: Date) => void;
  onSelectSchedule: (schedule: ScheduleModel) => void;
  /** 空いている時間帯を押したとき（hhmm は "09:00" 形式）。 */
  onCreateAt: (day: Date, hhmm: string) => void;
  onSelectMemo: (memo: MemoModel) => void;
  onCreateMemo: (day: Date) => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const today = new Date();

  const dayColumns = days.map((day) => {
    const daySchedules = schedules.filter((s) => isSameDay(new Date(s.startAt), day));
    return {
      day,
      blocks: layoutDay(daySchedules),
      memos: memos.filter((m) => m.date === toYmd(day)),
    };
  });

  // 最初に見せる時刻。その日いちばん早い予定の1時間前まで戻す（無ければ8時）。
  const earliestMin = Math.min(
    ...dayColumns.flatMap((c) => c.blocks.map((b) => b.startMin)),
    DEFAULT_SCROLL_HOUR * 60
  );
  // 10px 余分に戻すのは、その時刻の目盛りが上端で切れないようにするため
  const initialScroll = Math.max(0, (earliestMin / 60 - 1) * HOUR_PX - 10);
  const initialScrollRef = useRef(initialScroll);
  useEffect(() => {
    // マウント時だけ。以降は議員がスクロールした位置をそのままにする。
    if (scrollRef.current) scrollRef.current.scrollTop = initialScrollRef.current;
  }, []);

  /*
   * 日付行・メモ行はスクロール領域の外に置いているので、そのままだと
   * 縦スクロールバーのぶん（PCで15px前後）だけ時間グリッドより横に広くなり、
   * 右の曜日ほど日付と列がずれる。スクロールバーの実寸を測って、
   * 同じ幅を上の2行の右側に空ける。
   * 幅はOSやブラウザ、オーバーレイ表示かどうかで変わるので決め打ちにしない。
   */
  const [gutterPx, setGutterPx] = useState(0);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const sync = () => setGutterPx(el.offsetWidth - el.clientWidth);
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-card bg-white shadow-card">
      {/* 日付の行。スクロールしても消えないよう、スクロール領域の外に置く。 */}
      <div className="flex shrink-0 border-b border-line" style={{ paddingRight: gutterPx }}>
        <div className="w-11 shrink-0" />
        {dayColumns.map(({ day }) => {
          const isToday = isSameDay(day, today);
          const isSelected = isSameDay(day, selectedDay);
          const weekday = day.getDay();
          return (
            <button
              key={day.toISOString()}
              onClick={() => onSelectDay(day)}
              className="flex flex-1 flex-col items-center gap-0.5 border-l border-line py-1.5"
            >
              <span
                className={`text-[11px] ${
                  weekday === 0 || isHoliday(day) ? "text-error" : weekday === 6 ? "text-primary-blue" : "text-text-secondary"
                }`}
              >
                {weekdayJa[weekday]}
              </span>
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold ${
                  isSelected
                    ? "bg-primary-blue text-white"
                    : isToday
                      ? "bg-light-green text-white"
                      : "text-text-primary"
                }`}
              >
                {day.getDate()}
              </span>
            </button>
          );
        })}
      </div>

      {/* メモの帯。メモは時刻を持たないので時間軸には置かない。 */}
      <div
        className="flex shrink-0 border-b border-line bg-neutral-gray/50"
        style={{ paddingRight: gutterPx }}
      >
        <div className="flex w-11 shrink-0 items-start justify-end pr-1 pt-2 text-[10px] text-text-secondary">
          メモ
        </div>
        {dayColumns.map(({ day, memos: dayMemos }) => (
          <div
            key={day.toISOString()}
            className="flex min-h-8 min-w-0 flex-1 flex-col gap-1 border-l border-line p-1"
          >
            {dayMemos.map((m) => (
              <button
                key={m.id}
                onClick={() => onSelectMemo(m)}
                className="truncate rounded-chip bg-warning/15 px-1.5 py-0.5 text-left text-[11px] text-text-primary"
              >
                {memoHeadline(m)}
              </button>
            ))}
            {/*
             * 「＋」はどの日にも出す。日を選び直さずにその場で書けるようにする
             * ため（3日表示では日を選ぶと表示範囲がその日から3日ぶんに動くので、
             * 「メモを書くために日を選ぶ」と見ている範囲まで変わってしまう）。
             * 7つ並んでも埋もれないよう、色は薄くしてメモ本体を目立たせる。
             */}
            <button
              onClick={() => onCreateMemo(day)}
              aria-label={`${day.getMonth() + 1}月${day.getDate()}日にメモを書く`}
              className="flex items-center justify-center rounded-chip py-0.5 text-text-secondary/50"
            >
              <Plus size={13} />
            </button>
          </div>
        ))}
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
        <div className="flex" style={{ height: 24 * HOUR_PX }}>
          {/* 時刻の目盛り。線の位置に合わせて上端へ寄せる。 */}
          <div className="w-11 shrink-0">
            {Array.from({ length: 24 }, (_, h) => (
              <div key={h} className="relative" style={{ height: HOUR_PX }}>
                {h > 0 && (
                  <span className="absolute -top-2 right-1 text-[10px] text-text-secondary">
                    {String(h).padStart(2, "0")}:00
                  </span>
                )}
              </div>
            ))}
          </div>

          {dayColumns.map(({ day, blocks }) => (
            <div key={day.toISOString()} className="relative min-w-0 flex-1 border-l border-line">
              {/* 1時間ごとの枠。押すとその時刻で予定を追加する。 */}
              {Array.from({ length: 24 }, (_, h) => (
                <button
                  key={h}
                  onClick={() => onCreateAt(day, `${String(h).padStart(2, "0")}:00`)}
                  aria-label={`${day.getMonth() + 1}月${day.getDate()}日 ${h}時に予定を追加`}
                  className="block w-full border-b border-line/60"
                  style={{ height: HOUR_PX }}
                />
              ))}

              {blocks.map(({ schedule, startMin, endMin, lane, laneCount }) => (
                <button
                  key={schedule.id}
                  onClick={() => onSelectSchedule(schedule)}
                  style={{
                    top: (startMin / 60) * HOUR_PX,
                    height: Math.max(((endMin - startMin) / 60) * HOUR_PX, MIN_BLOCK_PX),
                    left: `${(lane / laneCount) * 100}%`,
                    width: `${(1 / laneCount) * 100}%`,
                  }}
                  className={`absolute overflow-hidden rounded-[4px] border-l-[3px] px-1 py-0.5 text-left text-[11px] leading-tight ${
                    schedule.scheduleType
                      ? "border-l-error bg-error/12 text-error"
                      : "border-l-primary-blue bg-blue-weak text-text-primary"
                  }`}
                >
                  <span className="block truncate font-bold">{schedule.title}</span>
                  <span className="block truncate text-[10px] text-text-secondary">
                    {formatHM(new Date(schedule.startAt))}
                    {schedule.location ? ` ${schedule.location}` : ""}
                  </span>
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
