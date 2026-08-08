/**
 * 公職選挙法にもとづくSNS投稿の制限判定。
 *
 * 以前は「投票日または公示日の当日」だけを見て投稿を全面ブロックしていた。
 * これは2つの意味で実態と合っていない。
 *
 *   1. 選挙運動期間（公示日〜投票日前日）の大半が素通りする。この時期こそ
 *      通常の活動報告と選挙運動の線引きが難しく、注意が要る。
 *   2. 公示日当日をブロックしてしまう。公示日から投票日前日までは候補者本人の
 *      SNS発信が公職選挙法上認められており、むしろ一番発信したい時期にあたる。
 *
 * そこで判定を3段階に分ける。
 *
 *   - voting_day  : 投票日当日。選挙運動が全面的に禁止されるため投稿をブロックする
 *   - campaign    : 公示日〜投票日前日。投稿は可能だが注意を表示する
 *   - normal      : それ以外。制限なし
 */

import type { ScheduleModel, UserProfileModel } from "@/types/models";

export type ElectionPhase = "voting_day" | "campaign" | "normal";

/**
 * 公示日と投票日を「同じ選挙の組」と見なす日数の上限。
 * 実際の選挙運動期間は市町村議選の7日から参議院・知事選の17日までなので、
 * 余裕を見た値。これを超える組み合わせは、前回の選挙の日付が残っているもの
 * として無視する。
 */
const MAX_CAMPAIGN_DAYS = 31;

/** YYYY-MM-DD 同士の日数差。 */
function daysBetween(from: string, to: string): number {
  const parse = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d).getTime();
  };
  return Math.round((parse(to) - parse(from)) / 86400000);
}

export interface ElectionPeriodStatus {
  phase: ElectionPhase;
  /** phase==="voting_day" の投票日、または phase==="campaign" のときの投票予定日（YYYY-MM-DD）。 */
  electionDay?: string;
  /** phase==="campaign" のときの公示日（YYYY-MM-DD）。 */
  publicNoticeDay?: string;
}

/**
 * Dateからローカル日付のYYYY-MM-DDを組み立てる。
 * toISOString()はUTC基準になり日本時間の日付とずれ得るため使わない
 * （他画面のtoDateInputValueと同じ方針）。
 */
export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/**
 * 投票日・公示日は「設定＞プロフィール」と「カレンダーに登録した予定」の
 * どちらからでも設定できる（運用の仕方が議員によって違うため両方の入口を
 * サポートしている）。両方から集めて重複を除いた日付一覧を返す。
 */
function collectDays(
  profile: Pick<UserProfileModel, "electionDay" | "publicNoticeDay">,
  schedules: ScheduleModel[]
): { votingDays: string[]; noticeDays: string[] } {
  const votingDays = new Set<string>();
  const noticeDays = new Set<string>();

  if (profile.electionDay) votingDays.add(profile.electionDay);
  if (profile.publicNoticeDay) noticeDays.add(profile.publicNoticeDay);

  for (const s of schedules) {
    if (!s.scheduleType) continue;
    const key = toDateKey(new Date(s.startAt));
    if (s.scheduleType === "election_day") votingDays.add(key);
    else if (s.scheduleType === "public_notice_day") noticeDays.add(key);
  }

  return { votingDays: [...votingDays].sort(), noticeDays: [...noticeDays].sort() };
}

export function getElectionPeriodStatus(
  profile: Pick<UserProfileModel, "electionDay" | "publicNoticeDay">,
  schedules: ScheduleModel[],
  now = new Date()
): ElectionPeriodStatus {
  const today = toDateKey(now);
  const { votingDays, noticeDays } = collectDays(profile, schedules);

  // 投票日当日が最優先。この日は選挙運動が全面的に禁止される
  if (votingDays.includes(today)) {
    return { phase: "voting_day", electionDay: today };
  }

  /*
   * 選挙運動期間中かどうかは「すでに始まっている公示日」と「これから来る投票日」が
   * 両方あるかで見る。日付は複数登録され得る（前回の選挙が残っている、次の選挙も
   * 入れてある等）ので、直近の1組を取る。
   *
   * 公示日を過ぎていても投票日が来ていなければ期間中、投票日を過ぎていれば
   * その選挙は終わっているので通常に戻る。
   */
  const upcomingVoting = votingDays.find((d) => d > today);
  if (!upcomingVoting) return { phase: "normal" };

  /*
   * その投票日より前で、かつすでに到来している公示日のうち最も新しいもの。
   *
   * ただし「同じ選挙の公示日か」を距離で確かめる。前回の選挙の公示日が
   * プロフィールやカレンダーに残ったまま次の投票日を設定すると、無関係な
   * 2つが組になって「選挙運動期間中です」が何年も出っぱなしになるため。
   * 公職選挙法の選挙運動期間は最長でも17日（参議院・都道府県知事）なので、
   * 余裕を見て31日を上限とする。
   */
  const startedNotice = noticeDays
    .filter((d) => d <= today && d < upcomingVoting && daysBetween(d, upcomingVoting) <= MAX_CAMPAIGN_DAYS)
    .at(-1);
  if (!startedNotice) return { phase: "normal" };

  return { phase: "campaign", electionDay: upcomingVoting, publicNoticeDay: startedNotice };
}
