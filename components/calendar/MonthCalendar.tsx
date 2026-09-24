"use client";

import { getHolidayName } from "@/lib/holidays";

const weekdayJa = ["日", "月", "火", "水", "木", "金", "土"];

function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function buildWeeks(focusedMonth: Date): Date[][] {
  const year = focusedMonth.getFullYear();
  const month = focusedMonth.getMonth();
  const firstOfMonth = new Date(year, month, 1);
  const start = new Date(year, month, 1 - firstOfMonth.getDay());
  const weeks: Date[][] = [];
  let cursor = start;
  for (let w = 0; w < 6; w++) {
    const week: Date[] = [];
    for (let d = 0; d < 7; d++) {
      week.push(cursor);
      cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 1);
    }
    weeks.push(week);
  }
  return weeks;
}

/**
 * table_calendarの代替として自前実装した月表示カレンダー。calendar_view.dart相当。
 *
 * 年月の表示と前後の移動は持たない。カレンダー画面が5つの表示単位に共通の
 * ナビ（‹ 2026年8月 ›）を上に持つようになり、ここにも同じものがあると
 * 同じ画面に矢印が2組並ぶため。
 */
export function MonthCalendar({
  focusedMonth,
  selectedDay,
  hasEvents,
  onSelectDay,
  isDisabled,
}: {
  focusedMonth: Date;
  selectedDay: Date;
  hasEvents: (day: Date) => boolean;
  onSelectDay: (day: Date) => void;
  /** 選べない日（範囲外等）を薄く表示し、タップを無効にする。省略時はすべて選べる。 */
  isDisabled?: (day: Date) => boolean;
}) {
  const weeks = buildWeeks(focusedMonth);
  const today = new Date();

  return (
    <div className="rounded-card bg-white py-2 shadow-card">
      <div className="grid grid-cols-7 px-1 text-center text-xs">
        {weekdayJa.map((w, i) => (
          <div
            key={w}
            className={`py-1 ${i === 0 ? "text-error" : i === 6 ? "text-primary-blue" : "text-text-secondary"}`}
          >
            {w}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-y-1 px-1">
        {weeks.flat().map((day, i) => {
          const inMonth = day.getMonth() === focusedMonth.getMonth();
          const isToday = isSameDay(day, today);
          const isSelected = isSameDay(day, selectedDay);
          const disabled = isDisabled?.(day) ?? false;
          const weekday = day.getDay();
          const holidayName = inMonth ? getHolidayName(day) : null;
          // 土日・祝日は数字を色分け（日本のカレンダーUIの慣習）。選択中/今日はそちらの
          // 色を優先し、月外の日はどのみち薄グレーのままにする。
          const weekendColor =
            inMonth && !isSelected && !isToday
              ? weekday === 0 || holidayName
                ? "text-error"
                : weekday === 6
                  ? "text-primary-blue"
                  : ""
              : "";
          return (
            <button
              key={i}
              onClick={() => !disabled && onSelectDay(day)}
              disabled={disabled}
              className="flex flex-col items-center gap-0.5 py-1 disabled:opacity-30"
            >
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full text-sm ${
                  isSelected
                    ? "bg-primary-blue font-bold text-white"
                    : isToday
                      ? "bg-light-green text-white"
                      : inMonth
                        ? weekendColor || "text-text-primary"
                        : "text-text-secondary/40"
                }`}
              >
                {day.getDate()}
              </span>
              <span className={`h-1 w-1 rounded-full ${hasEvents(day) ? "bg-accent-crimson" : "bg-transparent"}`} />
              {holidayName && (
                <span className="w-full truncate px-0.5 text-center text-[8px] leading-none text-error">
                  {holidayName}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
