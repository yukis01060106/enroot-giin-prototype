/**
 * 日本の祝日判定（1980〜2099年）。
 *
 * 固定日祝日・ハッピーマンデー・春分の日/秋分の日（既知の近似式）・振替休日・
 * 国民の休日を計算する。内閣府の祝日法に基づく一般的なアルゴリズムのモック実装で、
 * 将来の法改正（祝日の新設・移動）までは追随しない。
 */

function nthMonday(year: number, month: number, n: number): Date {
  const first = new Date(year, month - 1, 1);
  const firstMondayDate = 1 + ((8 - first.getDay()) % 7);
  return new Date(year, month - 1, firstMondayDate + (n - 1) * 7);
}

/** 春分の日。既知の近似式（1980〜2099年で有効）。 */
function vernalEquinoxDay(year: number): number {
  return Math.floor(20.8431 + 0.242194 * (year - 1980) - Math.floor((year - 1980) / 4));
}

/** 秋分の日。既知の近似式（1980〜2099年で有効）。 */
function autumnalEquinoxDay(year: number): number {
  return Math.floor(23.2488 + 0.242194 * (year - 1980) - Math.floor((year - 1980) / 4));
}

function toKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

/** その年の祝日（振替休日・国民の休日を含まない基本祝日）を計算する。 */
function baseHolidaysOfYear(year: number): Map<string, string> {
  const map = new Map<string, string>();
  const add = (date: Date, name: string) => map.set(toKey(date), name);

  add(new Date(year, 0, 1), "元日");
  add(nthMonday(year, 1, 2), "成人の日");
  add(new Date(year, 1, 11), "建国記念の日");
  add(new Date(year, 1, 23), "天皇誕生日");
  add(new Date(year, 2, vernalEquinoxDay(year)), "春分の日");
  add(new Date(year, 3, 29), "昭和の日");
  add(new Date(year, 4, 3), "憲法記念日");
  add(new Date(year, 4, 4), "みどりの日");
  add(new Date(year, 4, 5), "こどもの日");
  add(nthMonday(year, 7, 3), "海の日");
  add(new Date(year, 7, 11), "山の日");
  add(nthMonday(year, 9, 3), "敬老の日");
  add(new Date(year, 8, autumnalEquinoxDay(year)), "秋分の日");
  add(nthMonday(year, 10, 2), "スポーツの日");
  add(new Date(year, 10, 3), "文化の日");
  add(new Date(year, 10, 23), "勤労感謝の日");

  return map;
}

/**
 * 振替休日・国民の休日を含めた、その年の祝日一覧を計算する。
 * 前後の年の祝日も一部絡む（1/1の振替判定に前年12/31は関係しないが、
 * 年末年始の国民の休日判定のため隣接年のデータも参照する）。
 */
function fullHolidaysOfYear(year: number): Map<string, string> {
  const base = new Map([
    ...baseHolidaysOfYear(year - 1),
    ...baseHolidaysOfYear(year),
    ...baseHolidaysOfYear(year + 1),
  ]);

  const result = new Map(base);

  // 振替休日：祝日が日曜なら、その後の直近の「祝日でない日」を振替休日にする。
  for (const [key, name] of base) {
    const [y, m, d] = key.split("-").map(Number);
    const date = new Date(y, m, d);
    if (date.getDay() !== 0) continue;
    const substitute = new Date(date);
    do {
      substitute.setDate(substitute.getDate() + 1);
    } while (base.has(toKey(substitute)));
    if (!result.has(toKey(substitute))) result.set(toKey(substitute), "振替休日");
    void name;
  }

  // 国民の休日：前後を祝日に挟まれた平日（日曜以外）を休日にする。
  for (const [key] of base) {
    const [y, m, d] = key.split("-").map(Number);
    const middle = new Date(y, m, d + 1);
    if (middle.getDay() === 0) continue;
    if (result.has(toKey(middle))) continue;
    const prev = new Date(middle);
    prev.setDate(prev.getDate() - 1);
    const next = new Date(middle);
    next.setDate(next.getDate() + 1);
    if (base.has(toKey(prev)) && base.has(toKey(next))) {
      result.set(toKey(middle), "国民の休日");
    }
  }

  return result;
}

const yearCache = new Map<number, Map<string, string>>();

function holidaysOfYear(year: number): Map<string, string> {
  const cached = yearCache.get(year);
  if (cached) return cached;
  const computed = fullHolidaysOfYear(year);
  yearCache.set(year, computed);
  return computed;
}

/** 指定日が祝日（振替休日・国民の休日を含む）なら、その名称を返す。祝日でなければnull。 */
export function getHolidayName(date: Date): string | null {
  return holidaysOfYear(date.getFullYear()).get(toKey(date)) ?? null;
}

export function isHoliday(date: Date): boolean {
  return getHolidayName(date) !== null;
}
