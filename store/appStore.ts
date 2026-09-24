import { useEffect, useState } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { useShallow } from "zustand/react/shallow";
import { showToast } from "@/lib/notReady";
import { toYmd } from "@/lib/formatDate";
import { googleCalendarService } from "@/lib/googleCalendarService";
import type {
  ChatAttachmentKind,
  CommunityChatMessageModel,
  CommunityGroupModel,
  CommunityRole,
  ConnectionModel,
  DeliverableAttachment,
  DeliverableModel,
  ExpenseModel,
  GikaiTemplateModel,
  GikaiTemplateType,
  MemoModel,
  MemoLinkTarget,
  PersonModel,
  PostDraftModel,
  ResidentModel,
  ResidentSupportLevel,
  ResidentVisitModel,
  ScheduleModel,
  SchedulePresetModel,
  ScheduleSpecialType,
  SecretaryMessageDraft,
  SecretaryMessageModel,
  TodoModel,
  TodoPriority,
  UserProfileModel,
} from "@/types/models";
import { defaultProfile, normalizeMemoLinkTargets } from "@/types/models";

/** 経費画面の月次予算（政務活動費のモック上限）。 */
export const monthlyExpenseBudget = 100000;
/** 発信の週次目標回数。 */
export const weeklyPostingTarget = 2;

const DEFAULT_PRESET_PERSON_TAGS = ["町内会", "PTA", "商工会", "後援会", "支援者", "議員", "行政"];

/** AI秘書チャットで保持する会話の上限件数（超えた分は古い方から捨てる）。 */
const MAX_SECRETARY_MESSAGES = 200;

/**
 * ログインしてから自動ログアウトするまでの時間。
 *
 * 起点はログイン時刻で、操作しても延びない（＝丸一日開きっぱなしにはならない）。
 * 議員の1日の活動（朝から議会・視察・訪問まで）が途中で切れない長さとして8時間。
 * 設定では変えられない。
 */
export const SESSION_MAX_HOURS = 8;
export const SESSION_MAX_MS = SESSION_MAX_HOURS * 3_600_000;

/**
 * 町民管理（/residents）の離席自動ロックまでの時間（分）の選択肢。設定画面で
 * profile.residentsLockMinutes として自分で選べる（既定2分、最大30分）。
 * 操作（タップ・キー入力・スクロール）が無いまま経過するか、アプリが
 * バックグラウンドに回ったら、その場でロックし直す（ResidentsAutoLock参照）。
 */
export const RESIDENTS_LOCK_MINUTES_OPTIONS = [1, 2, 5, 10, 15, 20, 30] as const;

/**
 * ToDoの期限通知を「何日前」に出すかの選択肢（0=当日〜7=1週間前）。
 * 設定画面の既定値（profile.todoDueNotifyDays）にも、ToDo個別の上書き
 * （notifyDaysBefore）にも同じ選択肢を使う。
 */
export const TODO_NOTIFY_DAYS_OPTIONS = [0, 1, 2, 3, 4, 5, 6, 7] as const;

/**
 * ToDoの期限通知が「当日」（0日前）の場合に、何分前に出すかの選択肢。
 * 設定画面の既定値（profile.todoDueNotifyMinutesOnDay）にも、ToDo個別の
 * 上書き（notifyMinutesBefore）にも同じ選択肢を使う。
 */
export const TODO_NOTIFY_MINUTES_ON_DAY_OPTIONS = [5, 10, 15, 20, 25, 30] as const;

/** TODO_NOTIFY_DAYS_OPTIONSの値の表示用ラベル（0=当日、7=1週間前、それ以外はn日前）。 */
export function todoNotifyDaysLabel(days: number): string {
  if (days === 0) return "当日";
  if (days === 7) return "1週間前";
  return `${days}日前`;
}

/**
 * セッションが期限切れかどうか。
 *
 * 開始時刻が分からないものは切れている扱いにする。login() を通れば必ず入る値
 * なので、無い＝正規の手順で作られていないセッション。
 */
export function isSessionExpired(sessionStartedAt: string | null): boolean {
  if (!sessionStartedAt) return true;
  return Date.now() - new Date(sessionStartedAt).getTime() >= SESSION_MAX_MS;
}

/**
 * 招待コードを作る。
 *
 * 紙やLINEで口頭・手打ちされる可能性があるため、見間違えやすい文字
 * （0/O、1/I/L）を除いた英数字から選ぶ。本実装ではサーバー側で発行・検証する。
 */
function generateInviteCode(): string {
  const alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
  const bytes =
    typeof crypto !== "undefined" && crypto.getRandomValues
      ? crypto.getRandomValues(new Uint32Array(12))
      : Array.from({ length: 12 }, () => Math.floor(Math.random() * 0xffffffff));
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]);
  // 4文字ずつ区切って読み上げ・書き写しをしやすくする
  return `${chars.slice(0, 4).join("")}-${chars.slice(4, 8).join("")}-${chars.slice(8, 12).join("")}`;
}

/**
 * 行の所有者を表すユーザーIDを発行する。
 *
 * 認証がモックのうちは、この端末の中だけで意味を持つ識別子でよい。それでも
 * 形式は UUID にそろえてある。Supabase Auth へ移ると userId は auth.users.id
 * （UUID）になるため、形が違うと移行時に全行の値を作り替える羽目になる。
 *
 * **発行する場所はここ1か所だけ。** 呼び出し側は ensureUserId() を通す。
 * Supabase 導入時に差し替えるのはこの関数の中身だけで済む。
 */
function generateUserId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  // randomUUID が無い環境（古いSafari等）向け。形だけ合わせる
  const hex = (n: number) =>
    Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  return `${hex(8)}-${hex(4)}-4${hex(3)}-a${hex(3)}-${hex(12)}`;
}

/**
 * 保存データの中で「行の集まり」を持つキー。v1→v2 の userId 付与で使う。
 *
 * specialSchedules も含める。v0 由来の投票日・公示日がここに残っている端末が
 * あり、ensureSeedData() が schedules へ合流させるまで生き続けるため、
 * ここを飛ばすと userId の無い予定が後から本体へ混ざる。
 */
const USER_SCOPED_LIST_KEYS = [
  "persons",
  "records",
  "schedules",
  "todos",
  "memos",
  "expenses",
  "postDrafts",
  "benchmarkAccounts",
  "gikaiTemplates",
  "residents",
  "secretaryMessages",
  "specialSchedules",
] as const;

/**
 * 「今週のSNS発信」の集計対象となる週の開始日（月曜0時）をYYYY-MM-DDで返す。
 *
 * 発信回数は以前アプリを開くたびにseedDataで作り直されており、週をまたいで
 * 数え続ける心配が無かった。業務データを永続化するようになった今、これを
 * そのまま持ち越すと「今週の発信」が去年からの累計になってしまうため、
 * 週が変わったことを検出できるよう基準日を一緒に保存する。
 */
function currentWeekStart(now = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  // getDay()は日曜が0。月曜始まりにそろえる
  const daysSinceMonday = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - daysSinceMonday);
  return toYmd(d);
}

export type PlanTier = "free" | "light" | "standard" | "premium" | "voice";
export const planTierLabels: Record<PlanTier, string> = {
  free: "フリー",
  light: "ライト",
  standard: "スタンダード",
  premium: "プレミアム",
  voice: "ボイス",
};
/**
 * recordsは月間の記録（メモ）上限。本来の料金設計における「AIクレジット」相当を
 * このプロトタイプの既存の記録数上限で代用している（真の従量クレジット制は
 * 実装していない）。personsはInfinityで「無制限」を表す（PlanUsageBar参照）。
 */
export const planLimits: Record<PlanTier, { records: number; persons: number }> = {
  free: { records: 30, persons: 20 },
  light: { records: 300, persons: 200 },
  standard: { records: 3000, persons: Infinity },
  premium: { records: 8000, persons: Infinity },
  voice: { records: 15000, persons: Infinity },
};

interface AppState {
  persons: PersonModel[];
  /** 「つながり」タブのうち、メールアドレスで名刺交換したアプリ利用者側（personsとは別）。 */
  connections: ConnectionModel[];
  schedules: ScheduleModel[];
  /** カレンダーのプリセット（よく使う予定のテンプレート）。 */
  schedulePresets: SchedulePresetModel[];
  todos: TodoModel[];
  /**
   * メモ。日付に紐付く覚え書きで、/memo の一覧とカレンダーの両方から
   * 同じものを読み書きする。音声・写真から作ったメモ（AIのカテゴリ分類・
   * 住民相談としての対応状況を持つ）も同じ配列に入る（MemoModel の注記参照）。
   */
  memos: MemoModel[];
  expenses: ExpenseModel[];
  postDrafts: PostDraftModel[];
  /** コミュニティの「会」。ねっこの会もこの中の1件として扱う（seedDataで投入）。 */
  communityGroups: CommunityGroupModel[];
  /** コミュニティのグループチャット。会ごとに groupId で絞り込む。 */
  communityChatMessages: CommunityChatMessageModel[];
  weeklyFacebookCount: number;
  weeklyLineCount: number;
  profile: UserProfileModel;
  gikaiTemplates: GikaiTemplateModel[];
  /** 議会準備の各ウィザードで完成させた文書（成果物管理）。 */
  deliverables: DeliverableModel[];
  /**
   * 町民（戸別訪問の対象）。名刺管理の persons とは別に持つ。
   * あちらは交換した名刺、こちらは地域を回るための訪問先。
   */
  residents: ResidentModel[];
  addResident: (params: {
    name: string;
    nameKana?: string;
    address?: string;
    latitude?: number;
    longitude?: number;
    phone?: string;
    memo?: string;
    supportLevel?: ResidentSupportLevel;
  }) => ResidentModel;
  updateResident: (
    id: string,
    params: {
      name?: string;
      nameKana?: string;
      address?: string;
      latitude?: number | null;
      longitude?: number | null;
      phone?: string;
      memo?: string;
      supportLevel?: ResidentSupportLevel;
    }
  ) => void;
  removeResident: (id: string) => void;
  /** 戸別訪問の記録を1件追加する。 */
  addResidentVisit: (residentId: string, params: { met: boolean; note?: string }) => void;
  removeResidentVisit: (residentId: string, visitId: string) => void;
  /**
   * 【v0からの移行専用】投票日・公示日としてカレンダー登録された予定の退避先。
   *
   * かつては schedules がアプリ再読み込みのたびにリセットされる仕様だったため、
   * SNS投稿ブロックという実運用上の意味を持つ投票日・公示日だけを、ここに
   * 別途コピーして永続化していた。現在は schedules 自体が永続化されるので
   * この二重管理は不要になり、新規の書き込みは行わない。
   *
   * v0の保存データを持つ既存ユーザーからこの一覧を引き継ぐためだけに残して
   * あり、ensureSeedData() が schedules へ合流させた時点で空になる。
   */
  specialSchedules: ScheduleModel[];
  /**
   * 業務データを一度でも投入したか。永続化される。
   *
   * このフラグが false のときだけ、ハイドレーション後に seedData() で
   * サンプルデータを投入する（＝初回起動時のみ）。以前は起動のたびに
   * seedData() を流し込んでいたため、議員が消したサンプルが何度でも復活し、
   * 逆に議員が入力したデータは毎回消えていた。
   */
  dataSeeded: boolean;
  /**
   * ねっこの会は全ユーザーがデフォルトで参加している想定のコミュニティ。
   * dataSeeded は初回起動時にしか走らないため、この機能が追加される前に
   * 作られたアカウントには入っていない。ハイドレーションのたびに呼び、
   * 無ければ追加する（既に居れば何もしない）。
   */
  ensureNekkoCommunityMembership: () => void;
  /** 初回起動時のみサンプルデータを投入する。useStoreHydrated から一度だけ呼ばれる。 */
  ensureSeedData: () => void;
  /**
   * weeklyFacebookCount / weeklyLineCount が対象としている週の開始日（月曜、YYYY-MM-DD）。
   * 起動時にこれが今週と違えばカウントを0に戻す。
   */
  weeklyCountsWeekStart: string;
  /** 週が変わっていれば「今週のSNS発信」のカウントを0に戻す。 */
  rollWeeklyCounts: () => void;
  /**
   * AI秘書チャットの会話履歴。以前はページのローカルstateだったため、タブを
   * 切り替えて秘書画面に戻るたびに会話が消え、挨拶と期限切れToDoの確認が
   * 毎回最初からやり直しになっていた。他の画面同様ストアに置くことで会話が
   * 保持されるようにする。
   */
  secretaryMessages: SecretaryMessageModel[];
  /**
   * 会話を差し替える。userId は受け取った時点でストアが押すので、
   * 呼び出し側は省略してよい（SecretaryMessageDraft のコメント参照）。
   */
  setSecretaryMessages: (
    update: SecretaryMessageDraft[] | ((prev: SecretaryMessageModel[]) => SecretaryMessageDraft[])
  ) => void;
  /** 起動時に会話履歴を直近ぶんへ切り詰める（永続化された履歴の際限ない肥大化を防ぐ）。 */
  trimSecretaryHistory: () => void;

  /** 名刺管理のタグ候補。設定画面（/settings/tags）から追加・削除できる。 */
  presetPersonTags: string[];
  addPresetPersonTag: (tag: string) => void;
  removePresetPersonTag: (tag: string) => void;

  planTier: PlanTier;
  setPlanTier: (tier: PlanTier) => void;

  /**
   * 会議URLの発行（カレンダーの予定追加・編集から使う）。
   * オンライン会議専用画面は廃止し、通常の予定に統合した
   * （実体は常にScheduleModelで、専用の一覧・作成画面は予定の絞り込み表示に過ぎなかった）。
   * 会議ツールはGoogle Meetのみ対応する（他ツールを使う場合はURL欄への貼り付けで対応し、
   * meetingProvider列は付けない）。
   */
  generateMeetingUrl: () => string;

  /** 設定画面「アカウント削除」用。保存されている全データを消し、オンボーディングからやり直させる。 */
  resetAllData: () => void;

  /** ねっこの会の次回開催（ISO日時）への参加登録。日時ごとに管理するので、開催が終われば自然に未登録へ戻る。 */
  nekkoRsvpFor: string | null;
  setNekkoRsvp: (dateIso: string | null) => void;
  /**
   * 参加登録に伴ってカレンダーへ入れた予定のID。
   * 予定を編集できるようになったため、タイトルと開始時刻で引き当てる方式では
   * 一度でも直された時点で見失い、取り消しても予定だけ残ってしまう。
   */
  nekkoScheduleId: string | null;
  setNekkoScheduleId: (id: string | null) => void;

  /**
   * ログイン済みかどうか。
   *
   * 認証はまだ本物ではなく、入力内容の検証もサーバーとの通信も行わない
   * 「見た目のモック」（Supabase Auth へ差し替えるまでの仮置き）。それでも
   * 状態としては持つ必要がある。ログアウト・自動ログアウト・アカウント削除が
   * 「ログイン画面に戻る」という形で成立しないと、画面だけ作っても動作を
   * 確かめられないため。
   */
  isAuthenticated: boolean;
  /** ログインの完了。メールアドレスは表示用に控えるだけで検証はしない。 */
  login: (params: { email: string }) => void;
  logout: () => void;
  /**
   * 新規アカウントの作成。
   *
   * ログアウトしてもこの端末のデータは残す仕様なので、別の議員が同じ端末で
   * 登録したときに前の議員の名刺・相談記録・経費をそのまま引き継いでしまう。
   * 新規作成は必ず空から始める。
   */
  startNewAccount: (params: { email: string; displayName: string }) => void;
  /** ログイン中のメールアドレス（表示用）。 */
  authEmail: string | null;

  /**
   * 町民管理（/residents）だけにかける4桁PIN。氏名・住所・支持見込みという
   * 特に機微な個人情報を扱う画面のため、ログイン後さらにもう一段の確認を挟む。
   * null は「まだPINを設定していない」状態（このときは入力ではなく設定を求める）。
   */
  residentsPin: string | null;
  /**
   * このログインセッション中に一度PINを通過したか。ログアウトでfalseへ戻す
   * （「ログインセッション中は最初の1回だけ」でよいという方針のため、
   * 画面を開き直すたびには聞かない）。
   */
  residentsUnlocked: boolean;
  setResidentsPin: (pin: string) => void;
  unlockResidents: (pin: string) => boolean;
  /** 「PINを忘れた場合」の再設定。モックのためメール送信・確認コードは実際には行わない。 */
  resetResidentsPin: (newPin: string) => void;
  /** 離席自動ロック（ResidentsAutoLock）から呼ぶ。次にPINを入力するまで再度隠す。 */
  lockResidents: () => void;

  /**
   * 業務データの行に付ける所有者ID。
   *
   * Supabase の RLS が「行の user_id とログイン中のユーザーが一致するか」で
   * 判定するため、テーブルを作る前にデータモデル側へ入れておく必要がある
   * （doc/review-2026-08-06.md のレビュー 2-4）。今はモックの端末内識別子で、
   * Supabase Auth 導入時に auth.users.id をそのまま入れる形に置き換わる。
   *
   * ログアウトでは消さない（authEmail と同じ扱い。同じ議員が入り直したときに
   * 既存データの userId と食い違うと、移行後の突き合わせができなくなる）。
   * アカウント削除と新規アカウント作成では、前の議員のIDを引き継がない。
   */
  currentUserId: string | null;
  /**
   * これから作る行に付ける userId を返す。未発行なら発行する。
   *
   * ログイン前でも seedData でサンプルが入るため、「必ず値がある」ことを
   * ここで保証する。null チェックを各 add* に散らすより、入口を1つにする方が
   * 「userId の無い行が生まれない」ことを読んで確かめやすい。
   */
  ensureUserId: () => string;

  /**
   * ログインした時刻（ISO 8601）。未ログインなら null。
   *
   * ここから SESSION_MAX_HOURS が過ぎたら自動ログアウトする。アプリを閉じて
   * いる間の経過も見るため、メモリ上のタイマーではなく永続化した時刻で判定する。
   */
  sessionStartedAt: string | null;

  /**
   * 発行済みの招待コード。他の議員に配るためのもの。
   *
   * 認証がモックのうちはコードの検証まではしない（登録画面に受け取った
   * コードを表示するところまで）。本実装では発行・検証ともサーバー側へ移す。
   */
  activeInviteCode: string | null;
  issueInviteCode: () => string;

  /**
   * 「この画面には住民の個人情報が含まれます」の注意を一度でも見せたか。
   * 毎回出すと読まれなくなるため、初回だけ表示する。
   */
  privacyNoticeAcknowledged: boolean;
  acknowledgePrivacyNotice: () => void;

  /**
   * Flutter版 main.dart が SharedPreferences から同期読みしていた2つのフラグ。
   * output:'export' はミドルウェア/サーバー側リダイレクトが使えないため、
   * クライアント側でこのpersist済みlocalStorage値を見て初回起動判定する。
   */
  onboardingComplete: boolean;
  hasOpenedHome: boolean;
  completeOnboarding: () => void;
  markHomeOpened: () => void;

  updateProfile: (update: (current: UserProfileModel) => UserProfileModel) => void;
  addSchedule: (params: {
    title: string;
    content?: string;
    location?: string;
    startAt: string;
    endAt?: string;
    scheduleType?: ScheduleSpecialType;
    meetingProvider?: "google_meet";
    meetingUrl?: string;
  }) => ScheduleModel;
  updateSchedule: (
    id: string,
    params: {
      title?: string;
      content?: string;
      location?: string;
      startAt?: string;
      endAt?: string | null;
      scheduleType?: ScheduleSpecialType | null;
      meetingProvider?: "google_meet" | null;
      meetingUrl?: string | null;
    }
  ) => void;
  removeSchedule: (id: string) => void;
  addSchedulePreset: (params: {
    title: string;
    location?: string;
    durationMinutes: number;
    scheduleType?: ScheduleSpecialType;
  }) => void;
  removeSchedulePreset: (id: string) => void;
  addTodo: (params: {
    title: string;
    description?: string;
    dueDate?: string;
    priority?: TodoPriority;
    /** このToDoだけの通知タイミング上書き（何日前）。省略時は設定画面の既定値に従う。 */
    notifyDaysBefore?: number;
    /** notifyDaysBeforeが0（当日）のときの「何分前」の上書き。省略時は設定画面の既定値に従う。 */
    notifyMinutesBefore?: number;
  }) => void;
  toggleTodo: (id: string) => void;
  /**
   * ToDoを完了にする（すでに完了なら何もしない）。
   *
   * 秘書チャットの確認チップ用。toggleTodo だと、別の画面で先に完了にした
   * ToDoのチップを押したときに未完了へ戻してしまう（会話履歴が永続化された
   * ことで、古いチップが残り続けるようになったため現実に起こる）。
   */
  completeTodo: (id: string) => void;
  updateTodo: (
    id: string,
    params: {
      title?: string;
      description?: string | null;
      dueDate?: string | null;
      priority?: TodoPriority;
      /** nullで「既定値に従う」へ戻す。 */
      notifyDaysBefore?: number | null;
      /** nullで「既定値に従う」へ戻す。 */
      notifyMinutesBefore?: number | null;
    }
  ) => void;
  removeTodo: (id: string) => void;
  /** メモを1件追加する（日付は YYYY-MM-DD。省略時は今日）。 */
  addMemo: (params: {
    content: string;
    date?: string;
    /** どこに紐づけるか（複数可）。省略は「メモ」のみ。 */
    linkTargets?: MemoLinkTarget[];
    aiConfidence?: number;
    photoUrl?: string;
    /** 住民相談の相手。人物詳細の「関連する相談」に出る。 */
    relatedPersonId?: string;
  }) => MemoModel;
  updateMemo: (
    id: string,
    params: {
      content?: string;
      date?: string;
      /** null で「メモ」のみに戻す。 */
      linkTargets?: MemoLinkTarget[] | null;
      relatedPersonId?: string | null;
    }
  ) => void;
  removeMemo: (id: string) => void;
  /**
   * メモを人物に紐付ける／外す（null で解除）。
   *
   * これまで relatedPersonId を後から設定する手段が無く、人物詳細の
   * 「関連する相談」はサンプルの1件を除いて永久に空だった。
   */
  setMemoRelatedPerson: (memoId: string, personId: string | null) => void;
  addGikaiTemplate: (params: {
    templateType: string;
    templateName: string;
    councilName?: string;
    body: string;
  }) => void;
  updateGikaiTemplate: (
    id: string,
    params: { templateType?: string; templateName?: string; councilName?: string | null; body?: string }
  ) => void;
  removeGikaiTemplate: (id: string) => void;
  addDeliverable: (params: {
    type: GikaiTemplateType;
    title: string;
    body: string;
    attachments?: DeliverableAttachment[];
  }) => DeliverableModel;
  removeDeliverable: (id: string) => void;
  updateConsultationStatus: (memoId: string, status: NonNullable<MemoModel["consultationStatus"]>) => void;
  updatePersonTags: (personId: string, tags: string[]) => void;
  addPerson: (params: {
    name: string;
    organization?: string;
    title?: string;
    phone?: string;
    email?: string;
    memo?: string;
    cardPhotoUrl?: string;
  }) => PersonModel;
  updatePerson: (
    id: string,
    params: { name?: string; organization?: string; title?: string; phone?: string; email?: string; memo?: string }
  ) => void;
  removePerson: (id: string) => void;
  /** メールアドレスから決定的にダミープロフィールを生成し、「保留中」の交換リクエストを作る。 */
  addConnection: (email: string) => ConnectionModel;
  /** QRコードを読み取ってのつながり交換。読み取った本人のプロフィールをそのまま使う。 */
  addConnectionFromScan: (params: { name: string; councilName?: string; email: string }) => ConnectionModel;
  removeConnection: (id: string) => void;
  /** 交換リクエストへの承諾・辞退。 */
  respondToConnection: (id: string, accept: boolean) => void;
  /** 「そろそろ連絡」リマインドの唯一の解消手段。これがないと一度しきい値を
   * 超えた人物が永久にリマインドされ続けてしまう。 */
  logContact: (id: string) => void;
  addExpense: (params: {
    category: string;
    amount: number;
    store?: string;
    note?: string;
    date?: string;
    photoUrl?: string;
  }) => void;
  updateExpense: (
    id: string,
    params: { category?: string; amount?: number; store?: string; note?: string; date?: string; photoUrl?: string }
  ) => void;
  removeExpense: (id: string) => void;
  publishPost: (params: { toFacebook: boolean; toLine: boolean; draftId?: string }) => void;
  addPostDraft: (params: { content: string; lineContent?: string; sourceSummary?: string }) => PostDraftModel;
  removePostDraft: (id: string) => void;

  /**
   * コミュニティの「会」を作成する。作成者は必ず主催者になる
   * （複数ユーザーを扱わないモックのため、会ごとの自分の役職を直接持たせる）。
   */
  addCommunityGroup: (params: { name: string; description?: string; meetingUrl?: string }) => CommunityGroupModel;
  updateCommunityGroup: (
    id: string,
    params: { name?: string; description?: string; meetingUrl?: string | null }
  ) => void;
  removeCommunityGroup: (id: string) => void;
  addCommunityMember: (groupId: string, name: string, role: CommunityRole) => void;
  removeCommunityMember: (groupId: string, memberId: string) => void;
  /** 他メンバーの役職変更。呼び出し側（UI）で主催者のみに限定する。 */
  updateCommunityMemberRole: (groupId: string, memberId: string, role: CommunityRole) => void;
  addCommunityChatMessage: (params: {
    groupId: string;
    content: string;
    isStamp?: boolean;
    photoUrl?: string;
    attachmentName?: string;
    attachmentKind?: ChatAttachmentKind;
  }) => void;
  /** scopeにnullを渡すとピン留めを解除する。"me"／"everyone"はSupabase移行設計の注記どおり参加者なら誰でも選べる。 */
  setCommunityChatMessagePinScope: (id: string, scope: "me" | "everyone" | null) => void;

  // 派生ゲッター（Dartのgetterと同じくFlutter版は毎回計算、メモ化はしない）
  todaySchedules: () => ScheduleModel[];
  pendingTodos: () => TodoModel[];
  overdueTodos: () => TodoModel[];
  /** 期限が迫っているToDo（notifyTodoDue・todoDueNotifyDays、ToDo個別のnotifyDaysBeforeの設定に従う）。 */
  dueSoonTodos: () => TodoModel[];
  /** まもなく開始する予定（notifySchedule・scheduleNotifyMinutesの設定に従う）。 */
  upcomingSchedules: () => ScheduleModel[];
  reminderPersons: () => PersonModel[];
  thisMonthExpenses: () => ExpenseModel[];
  thisMonthExpensesByCategory: () => Record<string, number>;
  thisMonthExpenseTotal: () => number;
  /**
   * メールアドレスが一致する「承諾済み」のつながりを1件返す（無ければundefined）。
   * 承諾待ちは相手が本当に同一人物か確定していないため対象にしない。
   */
  matchedConnectionForPerson: (personId: string) => ConnectionModel | undefined;
  /** メールアドレスが一致する名刺を1件返す（無ければundefined）。同じ考え方の逆引き。 */
  matchedPersonForConnection: (connectionId: string) => PersonModel | undefined;
}

/** メールアドレスの表記ゆれ（大文字/小文字・前後の空白）を吸収してから比較する。 */
function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function daysSinceLastContact(person: PersonModel): number | undefined {
  if (!person.lastContactAt) return undefined;
  const diffMs = Date.now() - new Date(person.lastContactAt).getTime();
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}

/** メールアドレスでの名刺交換（つながり追加）で使うダミー相手プロフィール。 */
const MOCK_CONNECTION_PROFILES = [
  { name: "佐々木 涼子", councilName: "久留米市議会" },
  { name: "松本 大輔", councilName: "柳川市議会" },
  { name: "井上 陽菜", councilName: "八女市議会" },
  { name: "中島 亮太", councilName: "筑後市議会" },
  { name: "岡田 真由", councilName: "みやま市議会" },
] as const;

function mockMeetUrl(): string {
  const seg = (n: number) =>
    Array.from({ length: n }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join("");
  return `https://meet.google.com/${seg(3)}-${seg(4)}-${seg(3)}`;
}

/**
 * 業務データのフィールドをすべて空にした初期値。
 *
 * ストアの初期値はこちらを使い、サンプルデータ（seedData）は
 * ハイドレーション後に「初回起動のときだけ」投入する（ensureSeedData）。
 * 初期値の側に seedData を置いてしまうと、保存済みの空配列が浅いマージで
 * 上書きされず、議員が消したサンプルが復活してしまう。
 */
function emptyData() {
  return {
    persons: [] as PersonModel[],
    connections: [] as ConnectionModel[],
    schedules: [] as ScheduleModel[],
    schedulePresets: [] as SchedulePresetModel[],
    todos: [] as TodoModel[],
    memos: [] as MemoModel[],
    expenses: [] as ExpenseModel[],
    postDrafts: [] as PostDraftModel[],
    communityGroups: [] as CommunityGroupModel[],
    communityChatMessages: [] as CommunityChatMessageModel[],
    gikaiTemplates: [] as GikaiTemplateModel[],
    deliverables: [] as DeliverableModel[],
    residents: [] as ResidentModel[],
    secretaryMessages: [] as SecretaryMessageModel[],
    weeklyFacebookCount: 0,
    weeklyLineCount: 0,
    profile: defaultProfile,
  };
}

/**
 * 業務データも設定も持たない、まっさらなアカウントの状態。
 *
 * アカウント削除と新規アカウント作成の両方で使う。どちらも「この端末に残って
 * いる前のアカウントの内容を一切引き継がない」ことが要点で、片方だけ消し漏れる
 * と別の議員の名刺や相談記録がそのまま見えてしまう。
 */
function emptyAccountState() {
  return {
    ...emptyData(),
    presetPersonTags: [...DEFAULT_PRESET_PERSON_TAGS],
    planTier: "free" as PlanTier,
    onboardingComplete: false,
    hasOpenedHome: false,
    nekkoRsvpFor: null,
    nekkoScheduleId: null,
    specialSchedules: [] as ScheduleModel[],
    weeklyCountsWeekStart: currentWeekStart(),
    activeInviteCode: null,
    privacyNoticeAcknowledged: false,
    // 町民管理のPINも前のアカウントから引き継がない（別人の議員がそのまま通過できてしまう）。
    residentsPin: null as string | null,
    residentsUnlocked: false,
    /*
     * 所有者IDも引き継がない。アカウント削除ならもう持ち主が居ないし、
     * 新規作成なら別人なので、前の議員のIDを使い回すと Supabase へ移した
     * ときに他人の行として並ぶ。新規作成側で改めて発行する。
     */
    currentUserId: null as string | null,
  };
}

/**
 * サンプルデータの下書き用の型。userId はここでは書かず、最後にまとめて押す。
 * 25件ぶんの literal すべてに同じ値を書き写すのは読みづらく、書き漏らしにも気づけない。
 */
type Seed<T> = Omit<T, "userId">;
type SeedResident = Omit<ResidentModel, "userId" | "visits"> & { visits: Seed<ResidentVisitModel>[] };

/**
 * ねっこの会（全ユーザーがデフォルトで参加しているコミュニティ）のシード。
 * 初回起動時の seedData() と、既存アカウントに欠けていた場合の
 * ensureNekkoCommunityMembership() の両方から使う（重複定義を避けるため切り出し）。
 *
 * 自分が作った会ではないので myRole は一般参加者。役職の異なるダミー参加者を
 * 数名混ぜて、参加者一覧・役職バッジの見た目を最初から確認できるようにする。
 */
function nekkoCommunitySeed(): { group: Seed<CommunityGroupModel>; messages: CommunityChatMessageModel[] } {
  const now = new Date();
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86400000).toISOString();
  return {
    group: {
      id: "cg_nekko",
      name: "ねっこの会 〜議員の和〜",
      description: "近隣自治体の若手議員同士の、気軽なオンライン座談会",
      meetingUrl: "https://zoom.us/j/1234567890",
      myRole: "member",
      members: [
        { id: "cgm1", name: "佐藤 一郎", role: "organizer" },
        { id: "cgm2", name: "鈴木 花子", role: "manager" },
        { id: "cgm3", name: "高橋 健", role: "member" },
        { id: "cgm4", name: "田中 美咲", role: "member" },
      ],
      createdAt: daysAgo(200),
    },
    messages: [
      {
        id: "ccm1",
        groupId: "cg_nekko",
        authorName: "佐藤 一郎",
        isMe: false,
        content: "次回のねっこの会、テーマは「視察報告書のまとめ方」でいきましょう！",
        createdAt: daysAgo(3),
      },
      {
        id: "ccm2",
        groupId: "cg_nekko",
        authorName: "鈴木 花子",
        isMe: false,
        content: "了解です。うちの会派で作ったフォーマットも共有しますね。",
        createdAt: daysAgo(2),
      },
    ],
  };
}

/** Flutter版 _seedData の1:1移植。初回起動時に一度だけ投入するサンプルデータ。 */
function seedData(profile: UserProfileModel, userId: string) {
  const now = new Date();
  const daysAgo = (d: number) => new Date(now.getTime() - d * 86400000).toISOString();
  const daysFromNow = (d: number, h = 0) =>
    new Date(now.getTime() + d * 86400000 + h * 3600000).toISOString();
  const atTime = (h: number, m: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m).toISOString();
  // 「d日後/前の、決まった時刻」を返す。かつてのatTimeOffset(d,h)は「今の時刻+h時間」を
  // 計算していたため、アプリを開く時刻によって深夜の予定が生成される不具合があった
  // （例: 23時台に開くと「+2時間」で翌々日の1時台になる）。時刻を固定するatTimeと
  // 同じ考え方でd日先/前にずらす。
  const atDayOffsetTime = (d: number, h: number, m: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, h, m).toISOString();
  const clampDay = (offset: number) =>
    new Date(now.getFullYear(), now.getMonth(), Math.min(Math.max(now.getDate() - offset, 1), now.getDate())).toISOString();

  const persons: Seed<PersonModel>[] = [
    {
      id: "p1",
      name: "田中太郎",
      organization: "本町一丁目町内会",
      title: "会長",
      phone: "090-1234-5678",
      tags: ["町内会", "支援者"],
      lastContactAt: daysAgo(45),
      createdAt: daysAgo(200),
    },
    {
      id: "p2",
      name: "佐藤花子",
      organization: "大牟田商工会議所",
      title: "青年部部長",
      phone: "0944-12-3456",
      tags: ["商工会"],
      lastContactAt: daysAgo(5),
      createdAt: daysAgo(90),
    },
    {
      id: "p3",
      name: "鈴木一郎",
      organization: "第三小学校PTA",
      title: "副会長",
      tags: ["PTA"],
      lastContactAt: daysAgo(33),
      createdAt: daysAgo(60),
    },
  ];

  const schedules: Seed<ScheduleModel>[] = [
    { id: "s1", title: "本会議", location: "議会棟 本会議場", startAt: atTime(10, 0) },
    { id: "s2", title: "商工会議所 懇談会", location: "大牟田商工会議所", startAt: atTime(15, 0) },
    {
      id: "s3",
      title: "会派定例ミーティング",
      startAt: atTime(19, 0),
      endAt: atTime(20, 0),
      meetingProvider: "google_meet",
      meetingUrl: "https://meet.google.com/abc-defg-hij",
    },
    {
      id: "s4",
      title: "住民相談（鈴木様）",
      startAt: atDayOffsetTime(3, 14, 0),
      endAt: atDayOffsetTime(3, 15, 0),
      meetingProvider: "google_meet",
      meetingUrl: "https://meet.google.com/kbn-suzk-owl",
    },
    {
      id: "s5",
      title: "ねっこの会 前回定例",
      startAt: atDayOffsetTime(-25, 19, 30),
      endAt: atDayOffsetTime(-25, 20, 30),
      meetingProvider: "google_meet",
      meetingUrl: "https://meet.google.com/xyz-uvwx-rst",
    },
  ];

  const todos: Seed<TodoModel>[] = [
    {
      id: "t1",
      title: "街灯修繕を道路課に連絡",
      description:
        "有明町2丁目の交差点。夜間に子どもの通学路が暗いと相談あり。\n担当は道路課の佐藤さん（内線241）。前回は現地確認まで2週間かかった。",
      dueDate: atTime(0, 0),
      isCompleted: false,
      priority: "high",
    },
    { id: "t2", title: "一般質問の原稿作成", dueDate: daysFromNow(5), isCompleted: false, priority: "medium" },
    { id: "t3", title: "住民相談の対応記録をまとめる", dueDate: daysAgo(2), isCompleted: false, priority: "high" },
    { id: "t4", title: "議会だより原稿の確認", isCompleted: false, priority: "low" },
    {
      id: "t5",
      title: "商工会議所への挨拶回り",
      dueDate: daysAgo(3),
      isCompleted: true,
      completedAt: daysAgo(3),
      priority: "medium",
    },
    {
      id: "t6",
      title: "視察報告書の提出",
      dueDate: daysAgo(20),
      isCompleted: true,
      completedAt: daysAgo(18),
      priority: "high",
    },
    {
      id: "t7",
      title: "町内会の役員会に出席",
      dueDate: daysAgo(45),
      isCompleted: true,
      completedAt: daysAgo(45),
      priority: "low",
    },
  ];

  /** メモの日付（YYYY-MM-DD）。d日前を返す。 */
  const ymdAgo = (d: number) => toYmd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - d));

  const memos: Seed<MemoModel>[] = [
    {
      id: "r1",
      content: "本町一丁目の道路の街灯が切れているとの相談。田中さんから連絡。",
      linkTargets: ["consultation"],
      aiConfidence: 0.9,
      consultationStatus: "none",
      relatedPersonId: "p1",
      date: ymdAgo(2),
      createdAt: daysAgo(2),
    },
    {
      id: "r2",
      content: "子育て支援の拡充について、次回の一般質問で取り上げたい。",
      linkTargets: ["gikai_question"],
      aiConfidence: 0.85,
      date: ymdAgo(1),
      createdAt: daysAgo(1),
    },
    {
      id: "m1",
      content:
        "駅前の駐輪場の件\n朝の通勤時間帯にあふれている。商店街の方からも「歩道が通れない」と何度か言われた。\n次の委員会で状況だけでも共有する。",
      date: ymdAgo(0),
      createdAt: daysAgo(0),
    },
    {
      id: "m2",
      content: "小学校の運動会は10月の第2土曜。来賓案内が届いたら日程を押さえる。",
      date: ymdAgo(3),
      createdAt: daysAgo(3),
    },
  ];

  const expenses: Seed<ExpenseModel>[] = [
    {
      id: "e1",
      category: "広報費",
      amount: 8000,
      store: "まちだ印刷",
      note: "議会だより印刷代",
      date: clampDay(1),
    },
    { id: "e2", category: "交通費", amount: 1200, store: "JR九州", date: clampDay(2) },
    {
      id: "e3",
      category: "調査研究費",
      amount: 15000,
      store: "福岡県立図書館",
      note: "政策資料の複写代",
      date: new Date(now.getFullYear(), now.getMonth(), 1).toISOString(),
    },
  ];

  const postDrafts: Seed<PostDraftModel>[] = [
    {
      id: "d1",
      content:
        "本日、本町一丁目で街灯修繕についてご相談をいただきました。市の道路課と連携し、早期の対応を進めてまいります。",
      sourceSummary: "本町一丁目の道路の街灯が切れているとの相談",
      createdAt: new Date(now.getTime() - 5 * 3600000).toISOString(),
    },
    {
      id: "d2",
      content: "大牟田商工会議所の懇談会に参加しました。青年部の皆さまと地域経済の活性化について意見交換を行いました。",
      sourceSummary: "商工会議所 懇談会",
      createdAt: new Date(now.getTime() - 2 * 3600000).toISOString(),
    },
  ];

  /*
   * 戸別訪問のサンプル。大牟田市役所の周辺に散らして、地図を開いたときに
   * 支持見込みの色分けが一目で分かる状態にしておく。
   */
  const residents: SeedResident[] = [
    {
      id: "res1",
      name: "山本 三郎",
      nameKana: "やまもと さぶろう",
      address: "大牟田市本町1-2-3",
      latitude: 33.0303,
      longitude: 130.4457,
      phone: "0944-11-1111",
      supportLevel: "certain",
      memo: "町内会でいつも声をかけてくださる。奥様も協力的。",
      visits: [{ id: "v1", visitedAt: daysAgo(12), met: true, note: "街灯の件でお礼を言われた" }],
      createdAt: daysAgo(80),
    },
    {
      id: "res2",
      name: "中村 美和",
      nameKana: "なかむら みわ",
      address: "大牟田市有明町2-5",
      latitude: 33.0281,
      longitude: 130.4489,
      supportLevel: "likely",
      memo: "子育て支援に関心あり。保育園の待機の件を気にしている。",
      visits: [{ id: "v2", visitedAt: daysAgo(20), met: true }],
      createdAt: daysAgo(60),
    },
    {
      id: "res3",
      name: "小林 健一",
      nameKana: "こばやし けんいち",
      address: "大牟田市新町4-1",
      latitude: 33.0332,
      longitude: 130.4421,
      supportLevel: "neutral",
      visits: [{ id: "v3", visitedAt: daysAgo(5), met: false, note: "不在。夕方に再訪したい" }],
      createdAt: daysAgo(30),
    },
    {
      id: "res4",
      name: "渡辺 久子",
      nameKana: "わたなべ ひさこ",
      address: "大牟田市栄町3-8",
      latitude: 33.0268,
      longitude: 130.4432,
      supportLevel: "unlikely",
      memo: "現職への評価が厳しい。まずは話を聞くところから。",
      visits: [],
      createdAt: daysAgo(15),
    },
    {
      id: "res5",
      name: "青木 陽子",
      nameKana: "あおき ようこ",
      address: "大牟田市明治町1-4",
      latitude: 33.0316,
      longitude: 130.4475,
      phone: "0944-11-2222",
      supportLevel: "certain",
      memo: "PTA会長。学童保育の増設を熱心に訴えている。",
      visits: [
        { id: "v4", visitedAt: daysAgo(25), met: true, note: "学童保育の件で意見交換" },
        { id: "v5", visitedAt: daysAgo(3), met: true },
      ],
      createdAt: daysAgo(90),
    },
    {
      id: "res6",
      name: "佐々木 誠",
      nameKana: "ささき まこと",
      address: "大牟田市橋口町2-1",
      latitude: 33.0255,
      longitude: 130.4408,
      phone: "0944-11-3333",
      supportLevel: "likely",
      visits: [{ id: "v6", visitedAt: daysAgo(40), met: false, note: "不在。ポストに名刺を投函" }],
      createdAt: daysAgo(70),
    },
    {
      id: "res7",
      name: "田中 律子",
      nameKana: "たなか りつこ",
      address: "大牟田市白金町5-2",
      latitude: 33.029,
      longitude: 130.4501,
      supportLevel: "neutral",
      memo: "介護中のご家族がいる。福祉サービスの相談を受けた。",
      visits: [{ id: "v7", visitedAt: daysAgo(8), met: true, note: "介護保険の相談" }],
      createdAt: daysAgo(45),
    },
    {
      id: "res8",
      name: "藤田 修",
      nameKana: "ふじた おさむ",
      address: "大牟田市田隈2-3",
      // 住所が番地まで特定できなかった想定。未配置一覧・「地図に置く」導線の確認用。
      supportLevel: "neutral",
      visits: [],
      createdAt: daysAgo(6),
    },
    {
      id: "res9",
      name: "松本 加奈",
      nameKana: "まつもと かな",
      address: "大牟田市小浜町1-9",
      latitude: 33.0344,
      longitude: 130.4467,
      phone: "0944-11-4444",
      supportLevel: "likely",
      memo: "商店街の若手経営者。空き店舗対策に関心。",
      visits: [{ id: "v8", visitedAt: daysAgo(18), met: true }],
      createdAt: daysAgo(50),
    },
    {
      id: "res10",
      name: "六角 一美",
      nameKana: "ろっかく かずみ",
      address: "大牟田市草木3-6",
      latitude: 33.0221,
      longitude: 130.4389,
      supportLevel: "unlikely",
      memo: "以前の道路工事の件で行政に不信感がある。丁寧な説明が必要。",
      visits: [{ id: "v9", visitedAt: daysAgo(33), met: true, note: "道路工事の経緯を説明した" }],
      createdAt: daysAgo(55),
    },
    {
      id: "res11",
      name: "岡田 隆",
      nameKana: "おかだ たかし",
      address: "大牟田市手鎌4-7",
      // こちらも住所のみで座標は未設定（複数人が未配置のケースを確認できるように）。
      phone: "0944-11-5555",
      supportLevel: "certain",
      visits: [],
      createdAt: daysAgo(2),
    },
    {
      id: "res12",
      name: "高橋 由美",
      nameKana: "たかはし ゆみ",
      address: "大牟田市松原町2-11",
      latitude: 33.0359,
      longitude: 130.4443,
      supportLevel: "neutral",
      memo: "町内の防災訓練の世話役。避難所の運営に詳しい。",
      visits: [{ id: "v10", visitedAt: daysAgo(60), met: true, note: "防災訓練の反省点を聞いた" }],
      createdAt: daysAgo(100),
    },
  ];

  const nekkoSeed = nekkoCommunitySeed();
  const communityGroups: Seed<CommunityGroupModel>[] = [nekkoSeed.group];
  const communityChatMessages: CommunityChatMessageModel[] = nekkoSeed.messages;

  const gikaiTemplates: Seed<GikaiTemplateModel>[] = [
    {
      id: "tmpl1",
      templateType: "tsukoku_sho",
      templateName: "標準通告書フォーマット",
      councilName: "大牟田市議会",
      body: "件名・質問要旨・質問項目の3段構成。提出は開会日の3日前まで。",
      createdAt: daysAgo(120),
    },
    {
      id: "tmpl2",
      templateType: "shisatsu_hokoku",
      templateName: "視察報告書フォーマット",
      councilName: "大牟田市議会",
      body: "視察先・目的・概要・所感・今後の提言の5段構成。写真は3枚まで添付可。",
      createdAt: daysAgo(95),
    },
    {
      id: "tmpl3",
      templateType: "seimu_katsudo",
      templateName: "政務活動費収支報告書フォーマット",
      councilName: "大牟田市議会",
      body: "費目別内訳・支出件数・領収書との突合欄の3段構成。四半期ごとに提出。",
      createdAt: daysAgo(60),
    },
    {
      id: "tmpl4",
      templateType: "gikaidayori",
      templateName: "議会だより原稿フォーマット",
      councilName: "大牟田市議会",
      body: "見出し・本文200字以内・顔写真1枚の構成。次号の締切は毎月20日。",
      createdAt: daysAgo(30),
    },
  ];

  const deliverables: Seed<DeliverableModel>[] = [
    {
      id: "dlv1",
      type: "tsukoku_sho",
      title: "子育て支援の拡充",
      body:
        "子育て支援の拡充について\n\n「子育て支援の拡充」について、一般質問を行います。\n\n" +
        "本市においても「子育て支援の拡充」は住民の関心が高いテーマであり、他自治体の先進事例や本市の現状を踏まえ、以下の点について市の見解を伺います。\n\n" +
        "第一に、現状の取り組みと課題認識について。\n第二に、今後の具体的な施策の方向性について。\n第三に、実施にあたってのスケジュールと予算措置について。\n\n" +
        "待機児童の解消に向けた具体策の提示に向け、前向きなご答弁をお願いいたします。",
      createdAt: daysAgo(18),
    },
    {
      id: "dlv2",
      type: "shisatsu_hokoku",
      title: "〇〇市 子育て支援センター",
      body:
        "【視察報告書】\n視察先：〇〇市 子育て支援センター\n目的：子育て支援施策の先進事例調査\n\n" +
        "■概要\n〇〇市では子育て支援センターを中心に、地域全体で子育て家庭を支える体制を構築している。\n\n" +
        "■所感\n本市でも同様の拠点整備を検討する価値がある。特に相談窓口の一本化は参考になる。\n\n" +
        "■今後の提言\n次期計画に拠点整備の検討を盛り込むことを提案する。",
      createdAt: daysAgo(24),
    },
    {
      id: "dlv3",
      type: "seimu_katsudo",
      title: "今年度分",
      body:
        "【政務活動費収支報告書】 対象期間：今年度 支出件数：8件 支出合計：¥184,600\n■費目別内訳\n・広報費：¥62,000\n・交通費：¥38,400\n・調査研究費：¥84,200\n\n■備考\n上記は記録された領収書データに基づく自動集計です。提出前に証憑（領収書原本）との突合をお願いします。",
      createdAt: daysAgo(10),
    },
  ];

  // 所有者はここで一度に押す。サンプルも議員が作った行と同じ扱いにしておかないと、
  // Supabase へ移したときにサンプルだけが RLS で見えなくなる。
  const own = <T,>(rows: T[]) => rows.map((row) => ({ ...row, userId }));

  return {
    persons: own(persons),
    schedules: own(schedules),
    todos: own(todos),
    memos: own(memos),
    expenses: own(expenses),
    postDrafts: own(postDrafts),
    communityGroups: own(communityGroups),
    communityChatMessages,
    weeklyFacebookCount: 1,
    weeklyLineCount: 0,
    profile,
    gikaiTemplates: own(gikaiTemplates),
    deliverables: own(deliverables),
    // 訪問履歴も行なので、入れ子の中まで押す
    residents: own(residents).map((r) => ({ ...r, visits: own(r.visits) })),
    secretaryMessages: [] as SecretaryMessageModel[],
  };
}

/**
 * 保存データの全行に userId を押す（すでに持っている行はそのまま）。
 *
 * v1→v2 の移行で使う。ここで取りこぼすと、userId の無い行が localStorage に
 * 残ったまま Supabase へ移り、RLS の下で「保存はしたのに読めない」行になる。
 * 移行は一度しか走らないので、後から気づいても直せない。
 */
function stampUserIdOnPersisted(persisted: Record<string, unknown>, userId: string) {
  const own = (row: unknown) => {
    if (!row || typeof row !== "object") return row;
    const r = row as Record<string, unknown>;
    const stamped = r.userId ? r : { ...r, userId };
    // 町民の訪問履歴だけは入れ子になっている
    const visits = (stamped as Record<string, unknown>).visits;
    if (Array.isArray(visits)) {
      return {
        ...stamped,
        visits: visits.map((v) =>
          v && typeof v === "object" && !(v as Record<string, unknown>).userId ? { ...v, userId } : v
        ),
      };
    }
    return stamped;
  };

  const next: Record<string, unknown> = { ...persisted, currentUserId: userId };
  for (const key of USER_SCOPED_LIST_KEYS) {
    const list = next[key];
    if (Array.isArray(list)) next[key] = list.map(own);
  }
  return next;
}

/**
 * localStorage の保存容量オーバーで落ちないようにしたストレージ。
 *
 * 業務データを全部保存するようになったため、写真つきの記録・経費が増えると
 * 上限（ブラウザ実装で概ね5MB）に届き得る。setItem が投げる例外をそのままに
 * すると、保存を引き起こした操作ごと画面が落ちる。かといって黙って握りつぶすと
 * 「入力したのに次に開いたら無い」という一番たちの悪い壊れ方になるので、
 * 必ずユーザーに伝える。
 *
 * 直前まで保存できていた内容は localStorage 側にそのまま残るため、
 * 既存データが壊れることはない（今回の変更ぶんが保存されないだけ）。
 */
/*
 * 容量超過の通知を出した時刻。
 *
 * 保存は操作のたびに走るため、一度あふれた状態では以後ほぼ全ての操作で失敗する。
 * そのつどトーストを出すと画面が警告で埋まって何もできなくなるので、間隔を空ける。
 */
let lastQuotaNoticeAt = 0;
const QUOTA_NOTICE_INTERVAL_MS = 60_000;

const quotaSafeStorage = createJSONStorage(() => ({
  getItem: (name: string) => (typeof window === "undefined" ? null : window.localStorage.getItem(name)),
  setItem: (name: string, value: string) => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(name, value);
    } catch (e) {
      console.error("保存容量の上限に達したため、変更を保存できませんでした", e);
      const now = Date.now();
      if (now - lastQuotaNoticeAt >= QUOTA_NOTICE_INTERVAL_MS) {
        lastQuotaNoticeAt = now;
        showToast(
          "端末の保存容量が上限に達したため、変更を保存できませんでした。写真つきの記録や経費を減らしてください"
        );
      }
    }
  },
  removeItem: (name: string) => {
    if (typeof window === "undefined") return;
    window.localStorage.removeItem(name);
  },
}));

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      ...emptyData(),
      // 永続化された値でハイドレーション後に上書きされる前提の初期値（nekkoRsvpFor等と同じ扱い）。
      specialSchedules: [],
      dataSeeded: false,
      ensureSeedData: () => {
        // 投入しないときはIDを発行しない（起動のたびに set が走るのを避ける）
        if (get().dataSeeded) return;
        const userId = get().ensureUserId();
        set((state) => {
          const seeded = seedData(state.profile, userId);
          /*
           * v0（業務データを永続化していなかった頃）の保存データから移行してきた
           * 場合、議員が実際に登録した投票日・公示日は specialSchedules にだけ
           * 残っている。サンプル予定と合流させて引き継ぎ、退避先は空にする。
           * v1以降の起動ではこの一覧は常に空なので、ここは何もしない。
           */
          const carriedOver = state.specialSchedules.filter(
            (s) => !seeded.schedules.some((x) => x.id === s.id)
          );
          return {
            ...seeded,
            schedules: [...seeded.schedules, ...carriedOver],
            specialSchedules: [],
            dataSeeded: true,
          };
        });
      },

      ensureNekkoCommunityMembership: () => {
        if (get().communityGroups.some((g) => g.id === "cg_nekko")) return;
        const userId = get().ensureUserId();
        const { group, messages } = nekkoCommunitySeed();
        set((state) => ({
          communityGroups: [...state.communityGroups, { ...group, userId }],
          communityChatMessages: [...state.communityChatMessages, ...messages],
        }));
      },

      weeklyCountsWeekStart: currentWeekStart(),
      rollWeeklyCounts: () =>
        set((state) => {
          const thisWeek = currentWeekStart();
          if (state.weeklyCountsWeekStart === thisWeek) return {};
          return { weeklyFacebookCount: 0, weeklyLineCount: 0, weeklyCountsWeekStart: thisWeek };
        }),
      /*
       * 認証はモックだが、状態は本物として持つ。入力内容の検証をしないだけで、
       * 「ログインしていない間はアプリに入れない」「ログアウトすると戻される」は
       * 実際に成立させる（Supabase Auth へ差し替えるとき、置き換わるのは
       * login() の中身と検証の有無だけで済む）。
       */
      isAuthenticated: false,
      authEmail: null,
      residentsPin: null,
      residentsUnlocked: false,
      setResidentsPin: (pin) => set({ residentsPin: pin, residentsUnlocked: true }),
      unlockResidents: (pin) => {
        if (pin !== get().residentsPin) return false;
        set({ residentsUnlocked: true });
        return true;
      },
      resetResidentsPin: (newPin) => set({ residentsPin: newPin, residentsUnlocked: true }),
      lockResidents: () => set({ residentsUnlocked: false }),
      currentUserId: null,
      ensureUserId: () => {
        const existing = get().currentUserId;
        if (existing) return existing;
        const issued = generateUserId();
        set({ currentUserId: issued });
        return issued;
      },
      login: ({ email }) => {
        /*
         * すでにIDがあれば作り直さない。同じ議員が入り直しただけのときに
         * 新しいIDを振ると、この端末に残っている行の userId と食い違い、
         * Supabase へ移した瞬間に自分のデータが他人の行として扱われる。
         */
        get().ensureUserId();
        set({ isAuthenticated: true, authEmail: email || null, sessionStartedAt: new Date().toISOString() });
      },
      logout: () => {
        // Googleカレンダーの認可はメモリ上に持っている。切らずにログアウトすると、
        // 次にこの端末を使う議員の予定が前の議員のカレンダーへ書き込まれる。
        googleCalendarService.disconnect();
        // 町民管理のPIN通過も、ログインセッションが終わったらリセットする。
        set({ isAuthenticated: false, sessionStartedAt: null, residentsUnlocked: false });
      },

      startNewAccount: ({ email, displayName }) => {
        // 前のアカウントのGoogleカレンダー連携を引き継がない
        googleCalendarService.disconnect();
        set(() => ({
          ...emptyAccountState(),
          profile: { ...defaultProfile, displayName },
          isAuthenticated: true,
          authEmail: email || null,
          // 別人のアカウントなので、所有者IDもここで新しく発行する
          currentUserId: generateUserId(),
          sessionStartedAt: new Date().toISOString(),
          /*
           * 新しいアカウントなので、サンプルデータは入れずに空から始める
           * （前の議員のデータを引き継がないことが先。デモ用のサンプルが
           * 欲しい場合はログイン側から入る）。
           */
          dataSeeded: true,
        }));
        // ねっこの会だけは、空から始まる新アカウントでも例外的に最初から参加済みにする
        // （全ユーザーがデフォルトで参加している想定のコミュニティのため）。
        get().ensureNekkoCommunityMembership();
      },

      sessionStartedAt: null,

      activeInviteCode: null,
      issueInviteCode: () => {
        const code = generateInviteCode();
        set({ activeInviteCode: code });
        return code;
      },

      privacyNoticeAcknowledged: false,
      acknowledgePrivacyNotice: () => set({ privacyNoticeAcknowledged: true }),

      onboardingComplete: false,
      hasOpenedHome: false,
      completeOnboarding: () => set({ onboardingComplete: true }),
      markHomeOpened: () => set({ hasOpenedHome: true }),

      presetPersonTags: [...DEFAULT_PRESET_PERSON_TAGS],
      addPresetPersonTag: (tag) =>
        set((state) =>
          state.presetPersonTags.includes(tag)
            ? state
            : { presetPersonTags: [...state.presetPersonTags, tag] }
        ),
      removePresetPersonTag: (tag) =>
        set((state) => ({ presetPersonTags: state.presetPersonTags.filter((t) => t !== tag) })),

      planTier: "free",
      setPlanTier: (tier) => set({ planTier: tier }),

      generateMeetingUrl: () => mockMeetUrl(),

      // setはshallowマージなので、ここで返さないミューテーター/派生ゲッター関数群は
      // そのまま維持される（emptyData()はデータフィールドのみを返す設計）。
      resetAllData: () => {
        // アカウントごと消すので、Googleカレンダーの認可も切る
        googleCalendarService.disconnect();
        set(() => ({
          ...emptyAccountState(),
          // アカウントごと消すので、ログイン状態も当然そろって消える
          isAuthenticated: false,
          authEmail: null,
          sessionStartedAt: null,
          /*
           * 「サンプル投入済み」の印だけは残す。ここを false に戻したり、
           * localStorage のキーごと消したりすると、次回起動が初回と判定されて
           * 消したはずの田中太郎さんが復活する（このバグの再発そのもの）。
           *
           * localStorage を明示的にクリアしていないのは、この set が persist
           * 経由で「空の状態」を同じキーへ上書き保存するため。同一オリジンの
           * 無関係なキーを巻き添えにしないという意味でもこちらが安全。
           */
          dataSeeded: true,
        }));
      },

      nekkoRsvpFor: null,
      setNekkoRsvp: (dateIso) => set({ nekkoRsvpFor: dateIso }),
      nekkoScheduleId: null,
      setNekkoScheduleId: (id) => set({ nekkoScheduleId: id }),

      updateProfile: (update) =>
        set((state) => ({ profile: update(state.profile) })),

      /*
       * 所有者IDは受け取った時点でここで押す。会話は秘書画面の8か所で
       * 作られるため、画面側に書かせると1か所書き漏らしただけで userId の
       * 無い行が混ざり、しかも型では気づけない（差分が会話1件ぶんなので
       * レビューでも見落ちる）。押す場所を1つにしておく。
       */
      setSecretaryMessages: (update) => {
        const userId = get().ensureUserId();
        set((state) => {
          const next = typeof update === "function" ? update(state.secretaryMessages) : update;
          return {
            secretaryMessages: next.map((m) => (m.userId ? (m as SecretaryMessageModel) : { ...m, userId })),
          };
        });
      },

      /*
       * 会話履歴は永続化されるようになったため、放っておくと使うほど
       * localStorage を食い潰し、写真つきの記録・経費の保存を先に押し出す。
       * 起動時にだけ直近ぶんへ切り詰める。
       *
       * 追加のたびに切り詰めないのは、秘書画面の確認チップ（期限切れToDo・
       * そろそろ連絡）が「何番目のメッセージか」でメッセージを特定している
       * ため。会話中に配列の先頭が落ちると番号がずれ、チップを押したときに
       * 別のメッセージを書き換えてしまう。
       */
      trimSecretaryHistory: () =>
        set((state) =>
          state.secretaryMessages.length > MAX_SECRETARY_MESSAGES
            ? { secretaryMessages: state.secretaryMessages.slice(-MAX_SECRETARY_MESSAGES) }
            : {}
        ),

      // 投票日・公示日をspecialSchedulesへ二重に書く処理は撤去した。
      // schedules自体が永続化されるようになり、退避先を持つ意味が無くなったため
      // （specialSchedulesはv0データの引き継ぎ専用フィールドとして残っている）。
      addSchedule: ({ title, content, location, startAt, endAt, scheduleType, meetingProvider, meetingUrl }) => {
        const schedule: ScheduleModel = {
          id: `manual_s_${Date.now()}`,
          userId: get().ensureUserId(),
          title,
          content,
          location,
          startAt,
          endAt,
          scheduleType,
          meetingProvider,
          meetingUrl,
        };
        set((state) => ({ schedules: [...state.schedules, schedule] }));
        // 呼び出し側が後からこの予定を追える（IDで）ようにして返す。
        // ねっこの会のように「登録した予定を後で取り消す」用途があり、
        // タイトルと開始時刻で引き当てる方式だと編集された途端に見失う。
        return schedule;
      },

      updateSchedule: (id, params) =>
        set((state) => ({
          schedules: state.schedules.map((s) =>
            s.id === id
              ? {
                  ...s,
                  ...(params.title !== undefined && { title: params.title }),
                  ...(params.content !== undefined && { content: params.content || undefined }),
                  // 空文字は「消す」の意味。未指定（undefined）と区別する
                  ...(params.location !== undefined && { location: params.location || undefined }),
                  ...(params.startAt !== undefined && { startAt: params.startAt }),
                  ...(params.endAt !== undefined && { endAt: params.endAt ?? undefined }),
                  // 投票日・公示日から通常の予定へ戻せるよう、null を受け付ける
                  ...(params.scheduleType !== undefined && { scheduleType: params.scheduleType ?? undefined }),
                  ...(params.meetingProvider !== undefined && {
                    meetingProvider: params.meetingProvider ?? undefined,
                  }),
                  ...(params.meetingUrl !== undefined && { meetingUrl: params.meetingUrl ?? undefined }),
                }
              : s
          ),
        })),

      removeSchedule: (id) =>
        set((state) => ({ schedules: state.schedules.filter((s) => s.id !== id) })),

      addSchedulePreset: ({ title, location, durationMinutes, scheduleType }) => {
        const preset: SchedulePresetModel = {
          id: `sp_${Date.now()}`,
          userId: get().ensureUserId(),
          title,
          location,
          durationMinutes,
          scheduleType,
        };
        set((state) => ({ schedulePresets: [...state.schedulePresets, preset] }));
      },

      removeSchedulePreset: (id) =>
        set((state) => ({ schedulePresets: state.schedulePresets.filter((p) => p.id !== id) })),

      addTodo: ({ title, description, dueDate, priority, notifyDaysBefore, notifyMinutesBefore }) => {
        const userId = get().ensureUserId();
        set((state) => ({
          todos: [
            ...state.todos,
            {
              id: `manual_t_${Date.now()}`,
              userId,
              title,
              description,
              dueDate,
              isCompleted: false,
              priority: priority ?? "medium",
              notifyDaysBefore,
              notifyMinutesBefore,
            },
          ],
        }));
      },

      completeTodo: (id) =>
        set((state) => ({
          todos: state.todos.map((t) =>
            t.id === id && !t.isCompleted
              ? { ...t, isCompleted: true, completedAt: new Date().toISOString() }
              : t
          ),
        })),

      toggleTodo: (id) =>
        set((state) => ({
          todos: state.todos.map((t) =>
            t.id === id
              ? { ...t, isCompleted: !t.isCompleted, completedAt: !t.isCompleted ? new Date().toISOString() : undefined }
              : t
          ),
        })),

      updateTodo: (id, params) =>
        set((state) => ({
          todos: state.todos.map((t) =>
            t.id === id
              ? {
                  ...t,
                  ...(params.title !== undefined && { title: params.title }),
                  ...(params.description !== undefined && { description: params.description ?? undefined }),
                  ...(params.dueDate !== undefined && { dueDate: params.dueDate ?? undefined }),
                  ...(params.priority !== undefined && { priority: params.priority }),
                  ...(params.notifyDaysBefore !== undefined && {
                    notifyDaysBefore: params.notifyDaysBefore ?? undefined,
                  }),
                  ...(params.notifyMinutesBefore !== undefined && {
                    notifyMinutesBefore: params.notifyMinutesBefore ?? undefined,
                  }),
                }
              : t
          ),
        })),

      removeTodo: (id) => set((state) => ({ todos: state.todos.filter((t) => t.id !== id) })),

      addMemo: ({ content, date, linkTargets, aiConfidence, photoUrl, relatedPersonId }) => {
        const now = new Date();
        const userId = get().ensureUserId();
        const memo: MemoModel = {
          id: `m_${now.getTime()}`,
          userId,
          content,
          date: date ?? toYmd(now),
          createdAt: now.toISOString(),
          linkTargets: normalizeMemoLinkTargets(linkTargets),
          aiConfidence,
          photoUrl,
          relatedPersonId,
          consultationStatus: linkTargets?.includes("consultation") ? "none" : undefined,
        };
        /*
         * 「カレンダー」「Todo」を含めて紐づけた場合は、その場で対応するカレンダー
         * 予定・ToDoも自動生成する（記録をメモへ統合する前から引き継いでいる
         * 自動化）。議会準備の3種類・住民相談・ただのメモは、そのウィザードの
         * 「メモから選ぶ」ステップ等で拾える材料として保存するだけで、
         * 自動でカレンダー予定・ToDo・文書を作ることはしない。
         */
        const shortTitle = content.length > 20 ? `${content.slice(0, 20)}…` : content;
        set((state) => {
          let schedules = state.schedules;
          let todos = state.todos;
          if (linkTargets?.includes("calendar")) {
            schedules = [
              ...schedules,
              {
                id: `auto_s_${now.getTime()}`,
                userId,
                title: shortTitle,
                startAt: new Date(now.getTime() + 86400000).toISOString(),
              },
            ];
          }
          if (linkTargets?.includes("todo")) {
            todos = [
              ...todos,
              {
                id: `auto_t_${now.getTime()}`,
                userId,
                title: shortTitle,
                dueDate: new Date(now.getTime() + 3 * 86400000).toISOString(),
                isCompleted: false,
                priority: "medium",
              },
            ];
          }
          return { memos: [...state.memos, memo], schedules, todos };
        });
        // 予定と同じく、書いた直後のメモを呼び出し側が追えるように実体を返す。
        return memo;
      },

      updateMemo: (id, params) =>
        set((state) => ({
          memos: state.memos.map((m) =>
            m.id === id
              ? {
                  ...m,
                  ...(params.content !== undefined && { content: params.content }),
                  ...(params.date !== undefined && { date: params.date }),
                  ...(params.linkTargets !== undefined && {
                    linkTargets: normalizeMemoLinkTargets(params.linkTargets),
                    consultationStatus:
                      params.linkTargets?.includes("consultation") ? (m.consultationStatus ?? "none") : undefined,
                  }),
                  ...(params.relatedPersonId !== undefined && {
                    relatedPersonId: params.relatedPersonId ?? undefined,
                  }),
                  updatedAt: new Date().toISOString(),
                }
              : m
          ),
        })),

      removeMemo: (id) => set((state) => ({ memos: state.memos.filter((m) => m.id !== id) })),

      /*
       * これまで relatedPersonId を後から設定する手段が無く、人物詳細の
       * 「関連する相談」はサンプルの1件を除いて永久に空だった。
       */
      setMemoRelatedPerson: (memoId, personId) =>
        set((state) => ({
          memos: state.memos.map((m) => (m.id === memoId ? { ...m, relatedPersonId: personId ?? undefined } : m)),
        })),

      addCommunityGroup: ({ name, description, meetingUrl }) => {
        const group: CommunityGroupModel = {
          id: `cg_${Date.now()}`,
          userId: get().ensureUserId(),
          name,
          description,
          meetingUrl,
          // 複数ユーザーを扱わないモックのため、作成者は必ず主催者になる
          myRole: "organizer",
          members: [],
          createdAt: new Date().toISOString(),
        };
        set((state) => ({ communityGroups: [...state.communityGroups, group] }));
        return group;
      },

      updateCommunityGroup: (id, params) =>
        set((state) => ({
          communityGroups: state.communityGroups.map((g) =>
            g.id === id
              ? {
                  ...g,
                  ...(params.name !== undefined && { name: params.name }),
                  ...(params.description !== undefined && { description: params.description || undefined }),
                  ...(params.meetingUrl !== undefined && { meetingUrl: params.meetingUrl ?? undefined }),
                }
              : g
          ),
        })),

      removeCommunityGroup: (id) =>
        set((state) => ({
          communityGroups: state.communityGroups.filter((g) => g.id !== id),
          communityChatMessages: state.communityChatMessages.filter((m) => m.groupId !== id),
        })),

      addCommunityMember: (groupId, name, role) =>
        set((state) => ({
          communityGroups: state.communityGroups.map((g) =>
            g.id === groupId
              ? { ...g, members: [...g.members, { id: `cgm_${Date.now()}`, name, role }] }
              : g
          ),
        })),

      removeCommunityMember: (groupId, memberId) =>
        set((state) => ({
          communityGroups: state.communityGroups.map((g) =>
            g.id === groupId ? { ...g, members: g.members.filter((m) => m.id !== memberId) } : g
          ),
        })),

      updateCommunityMemberRole: (groupId, memberId, role) =>
        set((state) => ({
          communityGroups: state.communityGroups.map((g) =>
            g.id === groupId
              ? { ...g, members: g.members.map((m) => (m.id === memberId ? { ...m, role } : m)) }
              : g
          ),
        })),

      addCommunityChatMessage: ({ groupId, content, isStamp, photoUrl, attachmentName, attachmentKind }) => {
        const message: CommunityChatMessageModel = {
          id: `ccm_${Date.now()}`,
          groupId,
          authorName: get().profile.displayName,
          isMe: true,
          content,
          createdAt: new Date().toISOString(),
          ...(isStamp ? { isStamp: true } : {}),
          ...(photoUrl ? { photoUrl } : {}),
          ...(attachmentName ? { attachmentName, attachmentKind } : {}),
        };
        set((state) => ({ communityChatMessages: [...state.communityChatMessages, message] }));
      },

      setCommunityChatMessagePinScope: (id, scope) =>
        set((state) => ({
          communityChatMessages: state.communityChatMessages.map((m) =>
            m.id === id ? { ...m, pinScope: scope ?? undefined } : m
          ),
        })),

      addGikaiTemplate: ({ templateType, templateName, councilName, body }) => {
        const userId = get().ensureUserId();
        set((state) => ({
          gikaiTemplates: [
            ...state.gikaiTemplates,
            {
              id: `gt_${Date.now()}`,
              userId,
              templateType,
              templateName,
              councilName,
              body,
              createdAt: new Date().toISOString(),
            },
          ],
        }));
      },

      updateGikaiTemplate: (id, params) =>
        set((state) => ({
          gikaiTemplates: state.gikaiTemplates.map((t) =>
            t.id === id
              ? {
                  ...t,
                  ...(params.templateType !== undefined && { templateType: params.templateType }),
                  ...(params.templateName !== undefined && { templateName: params.templateName }),
                  ...(params.councilName !== undefined && { councilName: params.councilName || undefined }),
                  ...(params.body !== undefined && { body: params.body }),
                }
              : t
          ),
        })),

      removeGikaiTemplate: (id) =>
        set((state) => ({
          gikaiTemplates: state.gikaiTemplates.filter((t) => t.id !== id),
        })),

      addDeliverable: ({ type, title, body, attachments }) => {
        const deliverable: DeliverableModel = {
          id: `dlv_${Date.now()}`,
          userId: get().ensureUserId(),
          type,
          title,
          body,
          attachments,
          createdAt: new Date().toISOString(),
        };
        set((state) => ({ deliverables: [deliverable, ...state.deliverables] }));
        return deliverable;
      },

      removeDeliverable: (id) =>
        set((state) => ({ deliverables: state.deliverables.filter((d) => d.id !== id) })),

      updateConsultationStatus: (memoId, status) =>
        set((state) => ({
          memos: state.memos.map((m) => (m.id === memoId ? { ...m, consultationStatus: status } : m)),
        })),

      updatePersonTags: (personId, tags) =>
        set((state) => ({
          persons: state.persons.map((p) => (p.id === personId ? { ...p, tags } : p)),
        })),

      updatePerson: (id, params) =>
        set((state) => ({
          persons: state.persons.map((p) =>
            p.id === id
              ? {
                  ...p,
                  ...(params.name !== undefined && { name: params.name }),
                  ...(params.organization !== undefined && { organization: params.organization }),
                  ...(params.title !== undefined && { title: params.title }),
                  ...(params.phone !== undefined && { phone: params.phone }),
                  ...(params.email !== undefined && { email: params.email }),
                  ...(params.memo !== undefined && { memo: params.memo }),
                }
              : p
          ),
        })),

      removePerson: (id) => set((state) => ({ persons: state.persons.filter((p) => p.id !== id) })),

      addConnection: (email) => {
        // 実際の相手アプリとは通信しないモック。同じメールアドレスなら毎回同じ
        // ダミープロフィールになるよう、文字列ハッシュで固定サンプルから選ぶ
        // （lib/nekkoUtils.ts の nekkoMemberNumber と同じ手法）。
        let hash = 0;
        for (let i = 0; i < email.length; i++) hash = (hash * 31 + email.charCodeAt(i)) >>> 0;
        const sample = MOCK_CONNECTION_PROFILES[hash % MOCK_CONNECTION_PROFILES.length];
        const connection: ConnectionModel = {
          id: `conn_${Date.now()}`,
          userId: get().ensureUserId(),
          name: sample.name,
          councilName: sample.councilName,
          email,
          status: "pending",
          requestedAt: new Date().toISOString(),
        };
        set((state) => ({ connections: [connection, ...state.connections] }));
        return connection;
      },

      removeConnection: (id) =>
        set((state) => ({ connections: state.connections.filter((c) => c.id !== id) })),

      /**
       * QRコードを読み取ってのつながり交換。相手のQRコードには相手自身の
       * 本物のプロフィール（名前・議会名・メールアドレス）が入っているため、
       * addConnection（メールアドレスだけからハッシュでダミー人物を選ぶ）とは違い、
       * 読み取った内容をそのまま使う。承諾フローはメールと同じ「保留中」から始める。
       */
      addConnectionFromScan: ({ name, councilName, email }) => {
        const connection: ConnectionModel = {
          id: `conn_${Date.now()}`,
          userId: get().ensureUserId(),
          name,
          councilName,
          email,
          status: "pending",
          requestedAt: new Date().toISOString(),
        };
        set((state) => ({ connections: [connection, ...state.connections] }));
        return connection;
      },

      /**
       * 交換リクエストへの承諾・辞退。実際の相手アプリとは通信しないモックのため、
       * 本来は相手側が押す操作をこの端末上で自分が代わりに行う想定（UI側で明示）。
       * 辞退は「交換不成立」として、そのままリクエストごと消す。
       */
      respondToConnection: (id, accept) => {
        if (!accept) {
          set((state) => ({ connections: state.connections.filter((c) => c.id !== id) }));
          return;
        }
        set((state) => ({
          connections: state.connections.map((c) =>
            c.id === id ? { ...c, status: "accepted", connectedAt: new Date().toISOString() } : c
          ),
        }));
      },

      addResident: ({ name, nameKana, address, latitude, longitude, phone, memo, supportLevel }) => {
        const resident: ResidentModel = {
          id: `res_${Date.now()}`,
          userId: get().ensureUserId(),
          name,
          nameKana,
          address,
          latitude,
          longitude,
          phone,
          memo,
          supportLevel: supportLevel ?? "neutral",
          visits: [],
          createdAt: new Date().toISOString(),
        };
        set((state) => ({ residents: [resident, ...state.residents] }));
        return resident;
      },

      updateResident: (id, params) =>
        set((state) => ({
          residents: state.residents.map((r) =>
            r.id === id
              ? {
                  ...r,
                  ...(params.name !== undefined && { name: params.name }),
                  ...(params.nameKana !== undefined && { nameKana: params.nameKana || undefined }),
                  /*
                   * 空文字は「消す」の意味なので undefined に落とす。そのまま
                   * 空文字を入れると、住所を消したのに一覧へ空行が出たり、
                   * 「住所あり」として扱われたりする。
                   */
                  ...(params.address !== undefined && { address: params.address || undefined }),
                  // null は「座標を消す」の意味。undefined（未指定）と区別する
                  ...(params.latitude !== undefined && { latitude: params.latitude ?? undefined }),
                  ...(params.longitude !== undefined && { longitude: params.longitude ?? undefined }),
                  ...(params.phone !== undefined && { phone: params.phone || undefined }),
                  ...(params.memo !== undefined && { memo: params.memo || undefined }),
                  ...(params.supportLevel !== undefined && { supportLevel: params.supportLevel }),
                }
              : r
          ),
        })),

      removeResident: (id) => set((state) => ({ residents: state.residents.filter((r) => r.id !== id) })),

      addResidentVisit: (residentId, { met, note }) => {
        const userId = get().ensureUserId();
        set((state) => ({
          residents: state.residents.map((r) =>
            r.id === residentId
              ? {
                  ...r,
                  // 新しい訪問を先頭に積む（一覧は新しい順に読みたい）
                  visits: [
                    { id: `visit_${Date.now()}`, userId, visitedAt: new Date().toISOString(), met, note },
                    ...r.visits,
                  ],
                }
              : r
          ),
        }));
      },

      removeResidentVisit: (residentId, visitId) =>
        set((state) => ({
          residents: state.residents.map((r) =>
            r.id === residentId ? { ...r, visits: r.visits.filter((v) => v.id !== visitId) } : r
          ),
        })),

      logContact: (id) =>
        set((state) => ({
          persons: state.persons.map((p) => (p.id === id ? { ...p, lastContactAt: new Date().toISOString() } : p)),
        })),

      addPerson: ({ name, organization, title, phone, email, memo, cardPhotoUrl }) => {
        const person: PersonModel = {
          id: `p_${Date.now()}`,
          userId: get().ensureUserId(),
          name,
          organization,
          title,
          phone,
          email,
          memo,
          cardPhotoUrl,
          tags: [],
          createdAt: new Date().toISOString(),
        };
        set((state) => ({ persons: [person, ...state.persons] }));
        return person;
      },

      addExpense: ({ category, amount, store, note, date, photoUrl }) => {
        const userId = get().ensureUserId();
        set((state) => ({
          expenses: [
            {
              id: `e_${Date.now()}`,
              userId,
              category,
              amount,
              store,
              note,
              date: date ?? new Date().toISOString(),
              photoUrl,
            },
            ...state.expenses,
          ],
        }));
      },

      updateExpense: (id, params) =>
        set((state) => ({
          expenses: state.expenses.map((e) =>
            e.id === id
              ? {
                  ...e,
                  ...(params.category !== undefined && { category: params.category }),
                  ...(params.amount !== undefined && { amount: params.amount }),
                  ...(params.store !== undefined && { store: params.store }),
                  ...(params.note !== undefined && { note: params.note }),
                  ...(params.date !== undefined && { date: params.date }),
                  ...(params.photoUrl !== undefined && { photoUrl: params.photoUrl }),
                }
              : e
          ),
        })),

      removeExpense: (id) => set((state) => ({ expenses: state.expenses.filter((e) => e.id !== id) })),

      addPostDraft: ({ content, lineContent, sourceSummary }) => {
        const draft: PostDraftModel = {
          id: `pd_${Date.now()}`,
          userId: get().ensureUserId(),
          content,
          lineContent,
          sourceSummary,
          createdAt: new Date().toISOString(),
        };
        set((state) => ({ postDrafts: [draft, ...state.postDrafts] }));
        return draft;
      },

      removePostDraft: (id) => set((state) => ({ postDrafts: state.postDrafts.filter((d) => d.id !== id) })),

      publishPost: ({ toFacebook, toLine, draftId }) =>
        set((state) => {
          /*
           * 数える前に週をまたいでいないか見る。起動時（onFinishHydration）にも
           * 同じ判定をしているが、PWAとしてホーム画面から開きっぱなしのまま
           * 週が変わる使い方だと起動が挟まらず、先週ぶんに足し続けてしまう。
           */
          const thisWeek = currentWeekStart();
          const rolled = state.weeklyCountsWeekStart !== thisWeek;
          const facebookBase = rolled ? 0 : state.weeklyFacebookCount;
          const lineBase = rolled ? 0 : state.weeklyLineCount;
          return {
            postDrafts: draftId ? state.postDrafts.filter((d) => d.id !== draftId) : state.postDrafts,
            weeklyFacebookCount: facebookBase + (toFacebook ? 1 : 0),
            weeklyLineCount: lineBase + (toLine ? 1 : 0),
            weeklyCountsWeekStart: thisWeek,
          };
        }),

      todaySchedules: () => {
        const state = get();
        const now = new Date();
        return state.schedules
          .filter((s) => {
            const d = new Date(s.startAt);
            return (
              d.getFullYear() === now.getFullYear() &&
              d.getMonth() === now.getMonth() &&
              d.getDate() === now.getDate()
            );
          })
          .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
      },

      pendingTodos: () => {
        const state = get();
        return [...state.todos]
          .filter((t) => !t.isCompleted)
          .sort((a, b) => {
            if (!a.dueDate) return 1;
            if (!b.dueDate) return -1;
            return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
          });
      },

      overdueTodos: () => {
        const state = get();
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        return [...state.todos]
          .filter((t) => !t.isCompleted && !!t.dueDate && new Date(t.dueDate) < todayStart)
          .sort((a, b) => new Date(a.dueDate!).getTime() - new Date(b.dueDate!).getTime());
      },

      dueSoonTodos: () => {
        const state = get();
        if (!state.profile.notifyTodoDue) return [];
        const now = new Date();
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        return [...state.todos]
          .filter((t) => {
            if (t.isCompleted || !t.dueDate) return false;
            const due = new Date(t.dueDate);
            // 期限切れ（overdueTodos側）はここでは扱わない
            if (due < todayStart) return false;
            /*
             * dueDateは日付のみ（時刻を持たない）ため、締切の実時刻を
             * 期限日の終わり（23:59:59）とみなす。「何日前から知らせるか」は
             * ToDoごとに上書きでき（notifyDaysBefore）、個別設定が無ければ
             * 設定画面の既定値（todoDueNotifyDays）を使う。
             *
             * 当日（0日前）の場合だけ日単位では粗すぎるため、分単位
             * （notifyMinutesBefore／todoDueNotifyMinutesOnDay）で締切からの
             * 残り時間を見る。それ以外（N日前、N≧1）は「期限のN日前の0時」を
             * 通知開始の起点にする（カレンダー感覚と合わせるため。以前は
             * 「締切の終わり - N*24時間」で計算しており、例えば期限の前日
             * 23:59:59になるまで「1日前」の表示が出ない、という体感とズレた
             * 動きになっていた）。
             */
            const endOfDueDay = new Date(due.getFullYear(), due.getMonth(), due.getDate(), 23, 59, 59, 999);
            const remaining = endOfDueDay.getTime() - now.getTime();
            if (remaining <= 0) return false;
            const notifyDaysBefore = t.notifyDaysBefore ?? state.profile.todoDueNotifyDays;
            if (notifyDaysBefore === 0) {
              const thresholdMs = (t.notifyMinutesBefore ?? state.profile.todoDueNotifyMinutesOnDay) * 60_000;
              return remaining <= thresholdMs;
            }
            const notifyStart = new Date(
              due.getFullYear(),
              due.getMonth(),
              due.getDate() - notifyDaysBefore,
              0,
              0,
              0,
              0
            );
            return now.getTime() >= notifyStart.getTime();
          })
          .sort((a, b) => new Date(a.dueDate!).getTime() - new Date(b.dueDate!).getTime());
      },

      upcomingSchedules: () => {
        const state = get();
        if (!state.profile.notifySchedule) return [];
        const now = new Date();
        const thresholdMs = state.profile.scheduleNotifyMinutes * 60_000;
        return [...state.schedules]
          .filter((s) => {
            const remaining = new Date(s.startAt).getTime() - now.getTime();
            return remaining > 0 && remaining <= thresholdMs;
          })
          .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
      },

      reminderPersons: () => {
        const state = get();
        const threshold = state.profile.reminderDays;
        return state.persons
          .filter((p) => (daysSinceLastContact(p) ?? 999) >= threshold)
          .sort((a, b) => (daysSinceLastContact(b) ?? 0) - (daysSinceLastContact(a) ?? 0));
      },

      matchedConnectionForPerson: (personId) => {
        const state = get();
        const person = state.persons.find((p) => p.id === personId);
        if (!person?.email) return undefined;
        const normalized = normalizeEmail(person.email);
        if (!normalized) return undefined;
        return state.connections.find(
          (c) => c.status === "accepted" && normalizeEmail(c.email) === normalized
        );
      },

      matchedPersonForConnection: (connectionId) => {
        const state = get();
        const connection = state.connections.find((c) => c.id === connectionId);
        if (!connection || connection.status !== "accepted") return undefined;
        const normalized = normalizeEmail(connection.email);
        return state.persons.find((p) => p.email && normalizeEmail(p.email) === normalized);
      },

      thisMonthExpenses: () => {
        const state = get();
        const now = new Date();
        return [...state.expenses]
          .filter((e) => {
            const d = new Date(e.date);
            return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
          })
          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      },

      thisMonthExpensesByCategory: () => {
        const list = get().thisMonthExpenses();
        const map: Record<string, number> = {};
        for (const e of list) {
          map[e.category] = (map[e.category] ?? 0) + e.amount;
        }
        return map;
      },

      thisMonthExpenseTotal: () =>
        get()
          .thisMonthExpenses()
          .reduce((sum, e) => sum + e.amount, 0),
    }),
    {
      name: "enroot-app-storage",
      storage: quotaSafeStorage,
      /*
       * 業務データを含めてすべて永続化する。
       *
       * 以前は profile 等の設定類しか保存せず、名刺・相談メモ・経費・ToDo・
       * 投稿下書きは起動のたびに seedData で作り直していた（Flutter版が
       * SharedPreferences に profile しか置いていなかった名残）。議員が入力した
       * ものがリロードで丸ごと消えるため、実データを持つフィールドをすべて
       * 対象に加えている。
       */
      partialize: (state) => ({
        profile: state.profile,
        onboardingComplete: state.onboardingComplete,
        hasOpenedHome: state.hasOpenedHome,
        presetPersonTags: state.presetPersonTags,
        planTier: state.planTier,
        nekkoRsvpFor: state.nekkoRsvpFor,
        nekkoScheduleId: state.nekkoScheduleId,
        specialSchedules: state.specialSchedules,
        dataSeeded: state.dataSeeded,
        isAuthenticated: state.isAuthenticated,
        authEmail: state.authEmail,
        currentUserId: state.currentUserId,
        sessionStartedAt: state.sessionStartedAt,
        activeInviteCode: state.activeInviteCode,
        privacyNoticeAcknowledged: state.privacyNoticeAcknowledged,
        residentsPin: state.residentsPin,
        residentsUnlocked: state.residentsUnlocked,
        // ここから下が今回追加した業務データ本体
        persons: state.persons,
        connections: state.connections,
        schedules: state.schedules,
        schedulePresets: state.schedulePresets,
        todos: state.todos,
        memos: state.memos,
        expenses: state.expenses,
        postDrafts: state.postDrafts,
        communityGroups: state.communityGroups,
        communityChatMessages: state.communityChatMessages,
        gikaiTemplates: state.gikaiTemplates,
        deliverables: state.deliverables,
        residents: state.residents,
        secretaryMessages: state.secretaryMessages,
        weeklyFacebookCount: state.weeklyFacebookCount,
        weeklyLineCount: state.weeklyLineCount,
        weeklyCountsWeekStart: state.weeklyCountsWeekStart,
      }),
      /*
       * デフォルトのmergeは各トップレベルキーを丸ごと上書きする浅いマージ。
       * profileは1つの大きなオブジェクトなので、あとからUserProfileModelに
       * フィールドを追加しても、それ以前に保存された古いprofileにはそのまま
       * 存在せずundefinedになる（例: residentsLockMinutesを追加した後も、
       * それ以前からのプロフィールでは値が無く、undefined * 60000 = NaN と
       * なって離席自動ロックのタイマーが実質0msで発火し、町民管理のPINを
       * 解除した直後に即座に再ロックされて入れなくなっていた）。
       * profileだけはdefaultProfileを土台に浅くマージし、保存済みに無い
       * フィールドは常に既定値で埋まるようにする。
       */
      merge: (persistedState, currentState) => {
        const persisted = (persistedState ?? {}) as Partial<AppState>;
        return {
          ...currentState,
          ...persisted,
          profile: { ...currentState.profile, ...(persisted.profile ?? {}) },
        };
      },
      version: 3,
      migrate: (persisted, version) => {
        let state = (persisted ?? {}) as Record<string, unknown>;
        if (version < 1) {
          /*
           * v0は業務データを永続化しておらず、起動のたびにサンプルが再生成
           * されていた。移行直後も見え方が変わらないよう「初回」として扱い、
           * ハイドレーション後に ensureSeedData() でサンプルを投入させる。
           * 議員が登録した投票日・公示日は specialSchedules に残っているので、
           * ensureSeedData() 側で schedules へ合流させて引き継ぐ。
           */
          state = { ...state, dataSeeded: false };
        }
        if (version < 2) {
          /*
           * v1までは行に所有者（userId）が無かった。Supabase の RLS が
           * user_id で判定するため、保存済みの全行にここで付ける。
           *
           * 既存のIDがあればそれを使い、無ければ発行する。ログイン前でも
           * 移行は走る（ハイドレーションの一部なので）ため、ここで値を
           * 決めきってしまう必要がある。
           */
          const existing = state.currentUserId;
          const userId = typeof existing === "string" && existing.length > 0 ? existing : generateUserId();
          state = stampUserIdOnPersisted(state, userId);
        }
        if (version < 3) {
          /*
           * v2までは「無操作○分でログアウト」だった。ログイン時刻起点の固定
           * 8時間へ変えたので、設定値と最終操作時刻は不要になる。
           *
           * sessionStartedAt は補わない。いつログインしたか分からないセッション
           * なので、切れている扱いにして一度だけ入り直してもらう（ここで今の
           * 時刻を入れると、何日も放置された画面にさらに8時間与えてしまう）。
           */
          const { autoLogoutMinutes: _minutes, lastActiveAt: _activeAt, ...rest } = state;
          state = rest;
        }
        return state;
      },
      // output:'export'でもnext buildはクライアントコンポーネントを一度サーバー側で
      // プリレンダーする。その際windowもlocalStorageも存在しないため、自動リハイドレーションを
      // 無効化し、useStoreHydrated()内でマウント後にのみ明示的にrehydrate()する。
      skipHydration: true,
    }
  )
);

export { daysSinceLastContact };

/**
 * 派生ゲッター（配列・オブジェクトを返す）をReactコンポーネントから読むための
 * 専用フック群。
 *
 * 注意: `useAppStore(s => s.pendingTodos())` のように直接呼び出すと、呼ぶたびに
 * 新しい配列インスタンスが返るため、Zustandの useSyncExternalStore がスナップショットを
 * 「毎回変化した」と判定し続けて無限リレンダー（React error #185）になる。
 * useShallow で浅い等価比較に切り替えることで、中身が同じなら再レンダーしないように
 * ここで一括対処する（呼び出し側は普通のフックとして使うだけでよい）。
 */
export const useTodaySchedules = () => useAppStore(useShallow((s) => s.todaySchedules()));
export const usePendingTodos = () => useAppStore(useShallow((s) => s.pendingTodos()));
export const useOverdueTodos = () => useAppStore(useShallow((s) => s.overdueTodos()));
export const useDueSoonTodos = () => useAppStore(useShallow((s) => s.dueSoonTodos()));
export const useUpcomingSchedules = () => useAppStore(useShallow((s) => s.upcomingSchedules()));
export const useReminderPersons = () => useAppStore(useShallow((s) => s.reminderPersons()));
export const useThisMonthExpenses = () => useAppStore(useShallow((s) => s.thisMonthExpenses()));
export const useThisMonthExpensesByCategory = () =>
  useAppStore(useShallow((s) => s.thisMonthExpensesByCategory()));
export const useThisMonthExpenseTotal = () => useAppStore((s) => s.thisMonthExpenseTotal());
/*
 * find()で配列中の既存の要素をそのまま返すだけなので、配列自体が変わらない限り
 * 参照が安定する（上のuseShallowが必要な派生ゲッターとは違い、毎回新しい配列/
 * オブジェクトを作らない）。そのため素の選択関数のままでよい。
 */
export const useMatchedConnectionForPerson = (personId: string) =>
  useAppStore((s) => s.matchedConnectionForPerson(personId));
export const useMatchedPersonForConnection = (connectionId: string) =>
  useAppStore((s) => s.matchedPersonForConnection(connectionId));

/**
 * skipHydration:true にしているため、明示的に rehydrate() を呼ぶまで
 * localStorageの内容はstateに反映されない（サーバープリレンダー時に
 * window/localStorageが存在せず落ちるのを防ぐため）。このフックがマウント後に
 * 一度だけrehydrate()を呼び、完了するまでfalseを返す。
 */
export function useStoreHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    const unsub = useAppStore.persist.onFinishHydration(() => {
      /*
       * ログインから8時間を過ぎていたら、画面を描く前にログアウトさせる。
       * SessionExpiry（コンポーネント）の判定はマウント後のeffectで走るため、
       * それを待つと相談記録や名刺が1フレーム見えてしまう。
       */
      const { sessionStartedAt, isAuthenticated } = useAppStore.getState();
      if (isAuthenticated && isSessionExpired(sessionStartedAt)) {
        useAppStore.getState().logout();
      }

      // 初回起動（＝保存データが無い、またはv0からの移行）のときだけ
      // サンプルデータを投入する。2回目以降は保存された内容がそのまま残る。
      useAppStore.getState().ensureSeedData();
      // ねっこの会は全ユーザーがデフォルトで参加している想定のため、
      // この機能追加より前からのアカウントにも毎回チェックして補う。
      useAppStore.getState().ensureNekkoCommunityMembership();
      // 週をまたいでいれば「今週のSNS発信」を0に戻す。
      useAppStore.getState().rollWeeklyCounts();
      // 永続化された会話履歴を直近ぶんへ切り詰める。
      useAppStore.getState().trimSecretaryHistory();
      setHydrated(true);
    });
    useAppStore.persist.rehydrate();
    return unsub;
  }, []);
  return hydrated;
}
