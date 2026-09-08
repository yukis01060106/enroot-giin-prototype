"use client";

import { isHoliday } from "@/lib/holidays";

const weekdayJa = ["日", "月", "火", "水", "木", "金", "土"];

function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** その月の1日から末日までを、日曜始まりの空白込みで返す（空白は null）。 */
function buildMonthCells(year: number, month: number): (Date | null)[] {
  const first = new Date(year, month, 1);
  const lastDate = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = Array.from({ length: first.getDay() }, () => null);
  for (let d = 1; d <= lastDate; d++) cells.push(new Date(year, month, d));
  return cells;
}

/**
 * 1年表示。12ヶ月ぶんのミニカレンダーを並べる。
 *
 * この大きさでは予定の中身は読めないので、載せるのは「その日に何かあるか」
 * だけにする（点や件数を詰め込むと、どの月も同じ模様に見えて年間の
 * 繁閑が読めなくなる）。日を押すとその日の1日表示へ移る。
 */
export function YearCalendar({
  year,
  hasEvents,
  onSelectDay,
  onSelectMonth,
}: {
  year: number;
  hasEvents: (day: Date) => boolean;
  onSelectDay: (day: Date) => void;
  onSelectMonth: (month: Date) => void;
}) {
  const today = new Date();

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: 12 }, (_, month) => (
        <div key={month} className="rounded-card bg-white p-2 shadow-card">
          <button
            onClick={() => onSelectMonth(new Date(year, month, 1))}
            className="mb-1 w-full text-left text-sm font-bold text-primary-blue"
          >
            {month + 1}月
          </button>
          <div className="grid grid-cols-7 text-center">
            {weekdayJa.map((w, i) => (
              <span
                key={w}
                className={`text-[9px] ${i === 0 ? "text-error" : i === 6 ? "text-primary-blue" : "text-text-secondary"}`}
              >
                {w}
              </span>
            ))}
            {buildMonthCells(year, month).map((day, i) =>
              day === null ? (
                <span key={`blank-${i}`} />
              ) : (
                <button
                  key={day.getDate()}
                  onClick={() => onSelectDay(day)}
                  className="flex items-center justify-center py-[1px]"
                >
                  <span
                    className={`flex h-[18px] w-[18px] items-center justify-center rounded-full text-[10px] ${
                      isSameDay(day, today)
                        ? "bg-light-green font-bold text-white"
                        : hasEvents(day)
                          ? "bg-blue-weak font-bold text-primary-blue"
                          : day.getDay() === 0 || isHoliday(day)
                            ? "text-error"
                            : "text-text-primary"
                    }`}
                  >
                    {day.getDate()}
                  </span>
                </button>
              )
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
