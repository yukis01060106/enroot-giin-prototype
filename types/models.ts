/**
 * Flutter版 lib/models/*.dart からの1:1移植。
 * フィールド名はDart版のcamelCaseをそのまま踏襲する（Supabase等のDB接続時に
 * snake_case⇄camelCaseの変換層を別途設けるまでは、UIコードは常にこの形を見る）。
 */

/**
 * 行の所有者（userId）について。
 *
 * 業務データのモデルはすべて `userId` を必須で持つ。Supabase の RLS は
 * 「行の user_id とログイン中のユーザーが一致するか」で読み書きを判定するため、
 * テーブルを作る前にデータモデル側がこの列を持っていないと、あとから全行を
 * 埋め直す作業が必要になる（doc/review-2026-08-06.md のレビュー 2-4）。
 *
 * 値は store/appStore.ts の currentUserId から付与する。今はモックの端末内
 * 識別子だが、形（UUID）はそろえてあるので Supabase 移行時に置き換わるのは
 * 発行元だけで済む。
 *
 * **読み取り側では userId で絞り込まない。** 1端末1ユーザーが前提で、
 * 絞り込みは本番の RLS がサーバー側で行う仕事。ここで自前のフィルタを重ねると
 * 同じ判定をクライアントとサーバーの2か所で管理することになり、食い違ったときに
 * 「データはあるのに見えない」という追いにくい壊れ方をする。
 */

export interface PersonModel {
  id: string;
  userId: string;
  name: string;
  organization?: string;
  title?: string;
  phone?: string;
  email?: string;
  memo?: string;
  tags: string[];
  lastContactAt?: string; // ISO 8601
  createdAt: string;
  /** 名刺撮影フローで撮った実際の名刺画像（data URL）。手入力・声で追加した人物には無い。 */
  cardPhotoUrl?: string;
}

/**
 * 「つながり」タブのうち、メールアドレスで名刺交換したアプリ利用者側。
 * 手入力・撮影・声で追加する PersonModel（その他の名刺タブ）とは別に持つ
 * （相手も本アプリのプロフィールを持つ前提のため、フィールドの形が違う）。
 */
export interface ConnectionModel {
  id: string;
  userId: string;
  name: string;
  councilName?: string;
  email: string;
  avatarPhotoUrl?: string;
  connectedAt: string;
}

/** 投票日・公示日としてカレンダーに登録された予定は、公職選挙法対応のため
 * SNS投稿ブロックの判定にも使う（posting/edit/page.tsx参照）。 */
export type ScheduleSpecialType = "election_day" | "public_notice_day";

export interface ScheduleModel {
  id: string;
  userId: string;
  title: string;
  location?: string;
  startAt: string;
  endAt?: string;
  meetingProvider?: "google_meet" | "zoom";
  meetingUrl?: string;
  scheduleType?: ScheduleSpecialType;
}

export type TodoPriority = "high" | "medium" | "low";

export interface TodoModel {
  id: string;
  userId: string;
  title: string;
  /**
   * 内容（任意）。一覧はタイトルだけを出し、こちらは編集画面で読む。
   * 「誰に何を確認するか」「前回どこまで話したか」といった、一覧に並べると
   * 邪魔だが、着手するときには手元にほしい類のメモが入る。
   */
  description?: string;
  dueDate?: string;
  isCompleted: boolean;
  /** 完了にした日時（完了済み一覧の月別グルーピングに使う）。未完了はundefined。 */
  completedAt?: string;
  priority: TodoPriority;
}

/**
 * メモ。日付に紐付く短い覚え書き。
 *
 * 「記録」（RecordModel）とは分ける。あちらは音声・写真から起こしてAIが
 * 相談／質問ネタ等へ分類する入口で、こちらは議員が自分の言葉で書いて
 * あとから読み返すだけのもの。混ぜると、ただ書き留めたい一行が
 * カテゴリ選択と対応状況を持つ相談記録として一覧に並んでしまう。
 *
 * date は「その日のこと」を表す日付（YYYY-MM-DD）。時刻を持たないので
 * カレンダーのタイムスケジュールには載せず、日付ごとの帯に出す。
 */
export interface MemoModel {
  id: string;
  userId: string;
  /** 本文。1行目を一覧の見出しとして扱うため、タイトルは別に持たない。 */
  content: string;
  /** 紐付く日付（YYYY-MM-DD）。 */
  date: string;
  createdAt: string;
  updatedAt?: string;
}

/** メモの1行目。一覧の見出しに使う（空行は飛ばす）。 */
export function memoHeadline(memo: MemoModel): string {
  return memo.content.split("\n").find((line) => line.trim().length > 0)?.trim() ?? "";
}

/** メモの2行目以降。一覧で見出しの下に添える。 */
export function memoBody(memo: MemoModel): string {
  const lines = memo.content.split("\n");
  const headIndex = lines.findIndex((line) => line.trim().length > 0);
  return lines.slice(headIndex + 1).join("\n").trim();
}

/**
 * 政務活動費の費目区分は自治体条例ごとに異なり、正確な区分数は一つに決められない
 * （簡略化した6費目ではなく、人件費・研修費・要請陳情活動費等を分ける自治体もある）。
 * そのためアプリ内に決め打ちの1セットを持たせず、プリセットから選ぶかカスタム入力
 * できるようにする。「standard8」はよく見られる政務活動費条例の分類例であり、
 * 特定の自治体の正式な区分を表すものではない（あくまで「例」として提示する）。
 */
export const expenseCategoryPresets = {
  generic: {
    label: "シンプル（6費目）",
    categories: ["事務費", "広報費", "調査研究費", "交通費", "会議費", "その他"],
  },
  standard8: {
    label: "詳細（8費目の例）",
    categories: [
      "人件費",
      "事務所費",
      "資料作成費",
      "広聴広報費",
      "調査研究費",
      "研修費",
      "要請陳情活動費",
      "その他",
    ],
  },
} as const;
export type ExpenseCategoryPresetKey = keyof typeof expenseCategoryPresets | "custom";
export const defaultExpenseCategoryPreset: ExpenseCategoryPresetKey = "generic";

/** 現在有効な費目一覧を返す。customはprofile.customExpenseCategoriesを使う（空ならgenericにフォールバック）。 */
export function activeExpenseCategories(profile: {
  expenseCategoryPreset?: ExpenseCategoryPresetKey;
  customExpenseCategories?: string[];
}): string[] {
  const preset = profile.expenseCategoryPreset ?? defaultExpenseCategoryPreset;
  if (preset === "custom") {
    return profile.customExpenseCategories && profile.customExpenseCategories.length > 0
      ? profile.customExpenseCategories
      : expenseCategoryPresets.generic.categories.slice();
  }
  return expenseCategoryPresets[preset].categories.slice();
}

// 後方互換用のデフォルト費目一覧（プリセット未対応の呼び出し元向け）
export const expenseCategories = expenseCategoryPresets.generic.categories;
export type ExpenseCategory = string;

export interface ExpenseModel {
  id: string;
  userId: string;
  category: string;
  amount: number;
  store?: string;
  note?: string;
  date: string;
  /** 領収書の写真（data URL）。カメラ/ファイル選択で実際に撮った画像を保持する。 */
  photoUrl?: string;
}

export type ConsultationStatus = "none" | "in_progress" | "waiting" | "done";
export type RecordCategory =
  | "consultation"
  | "person"
  | "question"
  | "expense"
  | "todo"
  | "schedule";

export const recordCategoryLabels: Record<RecordCategory, string> = {
  consultation: "相談メモ",
  person: "人の記録",
  question: "質問ネタ",
  expense: "経費",
  todo: "やること",
  schedule: "予定",
};

export interface RecordModel {
  id: string;
  userId: string;
  content: string;
  categories: RecordCategory[];
  aiConfidence?: number;
  tags: string[];
  consultationStatus: ConsultationStatus;
  relatedPersonId?: string;
  createdAt: string;
  /** 「写真を撮る」記録フローで撮影した画像（data URL）。 */
  photoUrl?: string;
}

/**
 * 町民（戸別訪問の対象）。
 *
 * 名刺管理の PersonModel とは分ける。あちらは交換した名刺の管理で、
 * こちらは「地域を回って票を固める」ための訪問先の管理。同じ「人」でも
 * 持つ情報も使う場面も違い、混ぜると名刺一覧が訪問先で埋まってしまう。
 */
export const residentSupportLevels = ["certain", "likely", "neutral", "unlikely"] as const;
export type ResidentSupportLevel = (typeof residentSupportLevels)[number];

export const residentSupportLabels: Record<ResidentSupportLevel, string> = {
  certain: "確実",
  likely: "有望",
  neutral: "中立",
  unlikely: "見込み薄",
};

/**
 * 地図のピンとリストの色。支持見込みの段階が一目で分かるようにする。
 * 緑（確実）→ 青（有望）→ 灰（中立）→ 赤（見込み薄）。
 */
export const residentSupportColors: Record<ResidentSupportLevel, string> = {
  certain: "#2e7d32",
  likely: "#1565c0",
  neutral: "#757575",
  unlikely: "#c62828",
};

/** 訪問の結果。1回の戸別訪問につき1件記録する。 */
export interface ResidentVisitModel {
  id: string;
  userId: string;
  /** 訪問日（ISO 8601）。 */
  visitedAt: string;
  /** 会えたかどうか。不在なら再訪の判断材料になる。 */
  met: boolean;
  note?: string;
}

export interface ResidentModel {
  id: string;
  userId: string;
  name: string;
  address?: string;
  /** 住所から求めた緯度経度。取得できなかった場合は地図に出さない。 */
  latitude?: number;
  longitude?: number;
  phone?: string;
  memo?: string;
  supportLevel: ResidentSupportLevel;
  visits: ResidentVisitModel[];
  createdAt: string;
}

export interface UserProfileModel {
  displayName: string;
  honorific: string;
  councilName: string;
  /** 議員歴（年目）。任意項目で、未入力なら undefined。 */
  termYears?: number;
  briefingTime: string;
  briefingEnabled: boolean;
  notifyReminder: boolean;
  notifyTodoDue: boolean;
  notifyNekko: boolean;
  reminderDays: number;
  /** パスワード変更画面の「最終更新」表示用。実際の認証機能は持たないプロトタイプのための表示専用フィールド。 */
  passwordChangedAt?: string;
  /** ねっこの会デジタル会員証のサムネイル写真（data URL）。 */
  avatarPhotoUrl?: string;
  /**
   * ねっこの会に入会した日時（ISO 8601）。未設定＝未入会。
   * 未入会の間は会員証の位置に入会案内カードを表示し、入会すると
   * 会員番号が発行されたデジタル会員証に切り替わる。
   */
  nekkoMemberSince?: string;
  /** 経費の費目プリセット。未設定はgeneric扱い。 */
  expenseCategoryPreset?: ExpenseCategoryPresetKey;
  /** expenseCategoryPreset==="custom"の場合の費目一覧。 */
  customExpenseCategories?: string[];
  /**
   * 投票日（YYYY-MM-DD）。設定すると当日はSNS投稿をブロックする
   * （公職選挙法は投票日当日の選挙運動を禁止しており、通常の活動報告の
   * つもりの投稿が選挙運動と見なされるリスクを避けるための機能）。
   */
  electionDay?: string;
  /**
   * 公示日・告示日（YYYY-MM-DD）。投票日とセットで「選挙運動期間」を決める。
   *
   * 公示日から投票日前日までは候補者本人のSNS発信が公職選挙法上認められて
   * いるため投稿はブロックしないが、通常の活動報告と選挙運動の線引きが
   * 難しくなる時期なので、期間中は投稿画面に注意を表示する。
   */
  publicNoticeDay?: string;
  /**
   * 自治体名（例「大牟田市」）。SNS投稿のハッシュタグ提案に使う。
   * 未設定なら councilName（例「大牟田市議会」）から推定する。
   */
  municipality?: string;
  /** 誕生日（YYYY-MM-DD）。任意項目。 */
  birthday?: string;
  /** 性別。任意項目で、未設定と「無回答」は区別する（聞かれていない／答えないの違い）。 */
  gender?: Gender;
}

export const genders = ["male", "female", "other", "undisclosed"] as const;
export type Gender = (typeof genders)[number];

export const genderLabels: Record<Gender, string> = {
  male: "男性",
  female: "女性",
  other: "その他",
  undisclosed: "無回答",
};

export const defaultProfile: UserProfileModel = {
  displayName: "山田太郎",
  honorific: "先生",
  councilName: "大牟田市議会",
  termYears: 3,
  briefingTime: "07:30",
  briefingEnabled: true,
  notifyReminder: true,
  notifyTodoDue: true,
  notifyNekko: true,
  reminderDays: 30,
};

export function fullNameWithHonorific(profile: UserProfileModel): string {
  return `${profile.displayName}${profile.honorific}`;
}

/**
 * 入力欄の文字列を議員歴に変換する。任意項目なので、空欄や数字でない入力は
 * 「未入力」（undefined）として扱い、保存を止めない。
 */
export function parseTermYears(input: string): number | undefined {
  const years = Number(input.trim());
  if (input.trim() === "" || !Number.isFinite(years) || years < 0) return undefined;
  return Math.floor(years);
}

/** 議員歴の表示用ラベル。未入力なら「未設定」。 */
export function termYearsLabel(termYears: number | undefined): string {
  return termYears === undefined ? "未設定" : `${termYears}年目`;
}

export interface PostDraftModel {
  id: string;
  userId: string;
  /** Facebook向けの文面。 */
  content: string;
  /** LINE公式向けの文面（プラットフォームごとにトーンを変えて生成する）。未指定ならFacebook向けと同じ。 */
  lineContent?: string;
  sourceSummary?: string;
  createdAt: string;
}

export const benchmarkPlatforms = ["Facebook", "Instagram", "X", "LINE公式"] as const;
export type BenchmarkPlatform = (typeof benchmarkPlatforms)[number];

export interface BenchmarkAccountModel {
  id: string;
  userId: string;
  name: string;
  platform: string;
  handle?: string;
  note?: string;
}

export const gikaiTemplateTypes = {
  tsukoku_sho: "質問通告書",
  shisatsu_hokoku: "視察報告書",
  seimu_katsudo: "政務活動報告書",
  gikaidayori: "議会だより原稿",
} as const;
export type GikaiTemplateType = keyof typeof gikaiTemplateTypes;

export interface GikaiTemplateModel {
  id: string;
  userId: string;
  templateType: string;
  templateName: string;
  councilName?: string;
  body: string;
  createdAt: string;
}

export type CommunityRole = "organizer" | "manager" | "member";

export const communityRoleLabels: Record<CommunityRole, string> = {
  organizer: "主催者",
  manager: "運営メンバー",
  member: "一般参加者",
};

export interface CommunityMemberModel {
  id: string;
  name: string;
  role: CommunityRole;
}

/**
 * コミュニティの「会」。
 *
 * myRole は、この会における自分の役職を直接持つ。実在の複数ユーザーを
 * 扱わないモックのため、「自分が作った会では主催者、他人主催の会
 * （例：ねっこの会）では一般参加者」という単純なルールで決める。
 */
export interface CommunityGroupModel {
  id: string;
  userId: string;
  name: string;
  description?: string;
  meetingUrl?: string;
  myRole: CommunityRole;
  members: CommunityMemberModel[];
  createdAt: string;
}

export interface CommunityChatMessageModel {
  id: string;
  groupId: string;
  authorName: string;
  isMe: boolean;
  content: string;
  createdAt: string;
}

export type ChatRole = "user" | "assistant";

export interface ChatMessageModel {
  role: ChatRole;
  content: string;
  createdAt: string;
}

export interface SecretaryPendingCheckin {
  id: string;
  title: string;
}

export interface SecretaryPendingContactReminder {
  id: string;
  name: string;
}

/** AI秘書チャットのメッセージ。期限切れToDoやそろそろ連絡の確認チップを
 * メッセージに紐付けて保持するため、通常のChatMessageModelを拡張する。
 *
 * userId は ChatMessageModel 側には足していない。あちらはAIへ渡す会話履歴の
 * 形（role と content の並び）であり、行の所有者という概念を持たない。 */
export interface SecretaryMessageModel extends ChatMessageModel {
  userId: string;
  pendingCheckins?: SecretaryPendingCheckin[];
  pendingContactReminders?: SecretaryPendingContactReminder[];
}

/**
 * 秘書チャットの画面から渡すメッセージの形。userId だけ省略できる。
 *
 * 会話は秘書画面のあちこちで作られる（挨拶・確認・返信・クイックメニューで
 * 計8か所）。そのすべてに userId を書かせると、行の所有者を決める責任が
 * 画面側へ散る。ストアの setSecretaryMessages が受け取った時点で押すことにして、
 * 画面は content と role だけを書く。
 */
export type SecretaryMessageDraft = Omit<SecretaryMessageModel, "userId"> & { userId?: string };
