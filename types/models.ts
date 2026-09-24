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
/**
 * "pending"は交換リクエスト送信直後の状態。実際の相手はモックには存在しないため、
 * 相手が承諾・辞退する操作を、この端末上で自分が代わりに行う形にしている
 * （ConnectionDetail参照）。承諾すると"accepted"になりつながり一覧に並ぶ。
 */
export type ConnectionStatus = "pending" | "accepted";

export interface ConnectionModel {
  id: string;
  userId: string;
  name: string;
  councilName?: string;
  email: string;
  avatarPhotoUrl?: string;
  status: ConnectionStatus;
  /** リクエストを送った日時。 */
  requestedAt: string;
  /** 承諾された日時。pending中はundefined。 */
  connectedAt?: string;
}

/** 投票日・公示日としてカレンダーに登録された予定は、公職選挙法対応のため
 * SNS投稿ブロックの判定にも使う（posting/edit/page.tsx参照）。 */
export type ScheduleSpecialType = "election_day" | "public_notice_day";

export interface ScheduleModel {
  id: string;
  userId: string;
  title: string;
  content?: string;
  location?: string;
  startAt: string;
  endAt?: string;
  meetingProvider?: "google_meet";
  meetingUrl?: string;
  scheduleType?: ScheduleSpecialType;
}

/**
 * カレンダーの予定プリセット。定例会・委員会のように毎回似た内容で予定を
 * 入れる場合に、タイトル・場所・所要時間・予定の種類をまとめて呼び出せる。
 */
export interface SchedulePresetModel {
  id: string;
  userId: string;
  title: string;
  location?: string;
  durationMinutes: number;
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
  /**
   * このToDoだけの「何日前に通知するか」の上書き。未設定なら
   * profile.todoDueNotifyDays（設定画面の既定値）に従う。
   */
  notifyDaysBefore?: number;
  /**
   * notifyDaysBeforeが0（当日）の場合の「何分前に通知するか」の上書き。
   * 未設定ならprofile.todoDueNotifyMinutesOnDay（設定画面の既定値）に従う。
   * notifyDaysBeforeが0以外（または未設定で既定値が0以外）のときは使わない。
   */
  notifyMinutesBefore?: number;
}

export type ConsultationStatus = "none" | "in_progress" | "waiting" | "done";
export const consultationStatusLabels: Record<ConsultationStatus, string> = {
  none: "未対応",
  in_progress: "対応中",
  waiting: "保留",
  done: "完了",
};
/**
 * メモをどこに紐づけるか。文字で書く・音声で記録・写真で記録、
 * どの入力方法で作っても同じ選択肢から選ぶ（複数選択可）。
 *
 * 議会準備（gikai_question/gikai_inspection/gikai_expense）を選んでも、
 * その場でウィザードは起動しない。各ウィザードの「メモから選ぶ」ステップで
 * 拾える「材料」として保存されるだけ（実際に文書を作るかは議員が別途判断する）。
 */
export type MemoLinkTarget =
  | "memo"
  | "calendar"
  | "todo"
  | "gikai_question"
  | "gikai_inspection"
  | "gikai_expense"
  | "consultation";

export const memoLinkTargetLabels: Record<MemoLinkTarget, string> = {
  memo: "メモ",
  calendar: "カレンダー",
  todo: "Todo",
  gikai_question: "議会準備・一般質問",
  gikai_inspection: "議会準備・視察報告書",
  gikai_expense: "議会準備・政務活動費用収支報告書",
  consultation: "住民相談",
};

/** メモ一覧・検索結果等、狭いスペースに出す短いラベル。 */
export const memoLinkTargetShortLabels: Record<MemoLinkTarget, string> = {
  memo: "メモ",
  calendar: "予定",
  todo: "やること",
  gikai_question: "質問ネタ",
  gikai_inspection: "視察メモ",
  gikai_expense: "経費",
  consultation: "住民の記録",
};

/** 議会準備に紐づく3種類（一般質問・視察報告書・政務活動費用収支報告書）だけを並べた配列。 */
export const gikaiMemoLinkTargets: MemoLinkTarget[] = ["gikai_question", "gikai_inspection", "gikai_expense"];

export type MemoLinkTopLevelKey = "memo" | "calendar" | "todo" | "gikai" | "consultation";

/**
 * 紐づけ先を選ぶUIの上位グループ。議会準備の3種類だけ「議会準備」1つに
 * まとめ、選んだ場合はさらにどれか（複数可）を選ぶ2段階にする（選択肢が
 * 7つ横に並ぶと一覧性が悪いため）。メモ作成の分類確認画面・メモ編集
 * ダイアログの両方で使う。
 */
export const memoLinkTopLevelGroups: { key: MemoLinkTopLevelKey; label: string }[] = [
  { key: "memo", label: "メモ" },
  { key: "calendar", label: "カレンダー" },
  { key: "todo", label: "Todo" },
  { key: "gikai", label: "議会準備" },
  { key: "consultation", label: "住民相談" },
];

export function isGikaiMemoLinkTarget(target: MemoLinkTarget): boolean {
  return gikaiMemoLinkTargets.includes(target);
}

/** targetsの中に議会準備の3種類のどれかが含まれるか。 */
export function hasGikaiMemoLinkTarget(targets: MemoLinkTarget[] | undefined): boolean {
  return !!targets?.some((t) => isGikaiMemoLinkTarget(t));
}

/**
 * 「メモ」だけが選ばれている状態（＝紐づけ先なしと同じ意味）を、常に
 * undefinedへ揃える。以前はこの正規化が呼び出し元ごとにバラバラで
 * （音声・写真の分類確認画面は`["memo"]`のまま保存、編集ダイアログは
 * `undefined`に変換してから保存）、同じ「ただのメモ」が2通りの形で
 * 保存されていた。store側の保存経路（addMemo/updateMemo）でこれを通し、
 * 呼び出し元は正規化を意識しなくてよいようにする。
 */
export function normalizeMemoLinkTargets(
  targets: MemoLinkTarget[] | null | undefined
): MemoLinkTarget[] | undefined {
  if (!targets || targets.length === 0) return undefined;
  if (targets.length === 1 && targets[0] === "memo") return undefined;
  return targets;
}

/**
 * メモ。日付に紐付く短い覚え書き。
 *
 * 「文字で書く」「音声で記録」「写真で記録」のどれで作っても、最後に
 * 同じ分類確認画面で「どこに紐づけるか」（linkTargets）を選ぶ（複数選択可。
 * 以前は「記録」という別モデルだったが、「記録」画面を廃止しメモへ統合した）。
 *
 * 住民相談は「linkTargetsに"consultation"を含むメモ」として扱う。relatedPersonIdで
 * 相手の人物にも紐付けられ、consultationStatusで対応状況を持つ
 * （/council-prep/consultations「住民相談を管理」で追う）。
 * linkTargetsに"calendar"／"todo"を含むメモは、保存と同時に対応するカレンダー予定・
 * ToDoも自動で作る。議会準備の3種類は、各ウィザードの「メモから選ぶ」
 * ステップで拾える材料として保存されるだけで、自動で文書化はしない。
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
  /** どこに紐づけるか（複数可）。未設定（省略）・空配列は「メモ」のみと同じ扱い。 */
  linkTargets?: MemoLinkTarget[];
  /** AIが提案したlinkTargetsの確信度（0〜1）。分類確認画面を経由したメモだけが持つ。 */
  aiConfidence?: number;
  /** 「写真で記録」で撮影した画像（data URL）。 */
  photoUrl?: string;
  /** 住民相談の相手。人物詳細の「関連する相談」に出る。 */
  relatedPersonId?: string;
  /** linkTargetsに"consultation"を含む場合の対応状況。 */
  consultationStatus?: ConsultationStatus;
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
  /** ふりがな（任意）。あいうえお順（五十音順）での並べ替えに使う。 */
  nameKana?: string;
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
  /**
   * 何日前から「迫っている」として扱うかの既定値（ToDo個別にnotifyDaysBeforeを
   * 設定していない場合に使う）。ToDoは日付のみで時刻を持たない（期限日の終わり
   * 23:59:59を締切時刻とみなす）ため、分単位ではなく日単位で持つ。
   */
  todoDueNotifyDays: number;
  /**
   * todoDueNotifyDaysが0（当日）の場合の「何分前」の既定値。当日は日単位では
   * 粒度が粗すぎるため、この場合だけ分単位で選べるようにする
   * （ToDo個別にnotifyMinutesBeforeを設定していない場合に使う）。
   */
  todoDueNotifyMinutesOnDay: number;
  /** 予定（カレンダー）の開始が近づいたら知らせるか。 */
  notifySchedule: boolean;
  /** 何分前から「まもなく開始」として扱うか。 */
  scheduleNotifyMinutes: number;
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
  /** 町民管理（/residents）で何分操作が無いとPINロックし直すか。 */
  residentsLockMinutes: number;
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
  todoDueNotifyDays: 1,
  todoDueNotifyMinutesOnDay: 10,
  notifySchedule: true,
  scheduleNotifyMinutes: 10,
  notifyNekko: true,
  reminderDays: 30,
  residentsLockMinutes: 2,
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

/**
 * 成果物（一般質問・視察報告書・政務活動費収支報告書の完成版）。
 *
 * GikaiTemplateModel（テンプレート）とは別物。テンプレートは使い回す「書式」で
 * 空の状態のまま保存されるのに対し、こちらは各ウィザードで実際に作り上げた
 * 「その時の完成文書」そのもの。以前はウィザードを終えるとコピー・印刷した
 * 分しか手元に残らず、あとから見返す手段が無かったため新設した。
 */
/**
 * 成果物に添付するファイル。
 *
 * 写真はチャット・記録・経費と同じく縮小したdata URLで実際に保存するが、
 * PDFはファイルサイズが大きく圧縮もできないため、localStorage（5MB上限）を
 * すぐに圧迫してしまう。そのためPDFはファイル名だけのカードとして持ち、
 * 中身は保存しない（components/chat/AttachmentPickerの動画・ファイルと同じ判断）。
 */
export interface DeliverableAttachment {
  id: string;
  kind: "photo" | "pdf";
  name: string;
  /** 写真のみ。縮小済みのdata URL。 */
  dataUrl?: string;
}

export interface DeliverableModel {
  id: string;
  userId: string;
  type: GikaiTemplateType;
  title: string;
  body: string;
  attachments?: DeliverableAttachment[];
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

export type ChatAttachmentKind = "video" | "file";

export interface CommunityChatMessageModel {
  id: string;
  groupId: string;
  authorName: string;
  isMe: boolean;
  content: string;
  createdAt: string;
  /** スタンプ送信で作られたメッセージかどうか。trueの場合contentは絵文字1文字で、吹き出し無しで大きく表示する。 */
  isStamp?: boolean;
  /** 写真添付（data URL）。実際に選んだ画像を縮小して保存する。 */
  photoUrl?: string;
  /**
   * 動画・ファイルの添付。localStorageの容量制約から実データは保存せず、
   * ファイル名だけを持つカードとして表示する（モック）。
   */
  attachmentName?: string;
  attachmentKind?: ChatAttachmentKind;
  /**
   * ピン留めの範囲。未設定はピン留めなし。
   * "me"：自分の画面にだけ表示するピン留め。"everyone"：会のメンバー全員の画面に表示するピン留め。
   * 参加者なら誰でもどちらの範囲でもピン留めできる（役職による制限は無い）。
   *
   * 実際のSupabase移行後は、このメッセージ自体の行に持たせると他メンバーからも
   * 見えてしまうため、"me"側は本来ユーザーごとの別テーブルに分けるべきだが、
   * モックは1端末1ユーザー前提のため、ここでは簡略化して同じ行に持たせている。
   */
  pinScope?: "me" | "everyone";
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
