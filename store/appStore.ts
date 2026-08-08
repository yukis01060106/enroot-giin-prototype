import { useEffect, useState } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { useShallow } from "zustand/react/shallow";
import { showToast } from "@/lib/notReady";
import type {
  BenchmarkAccountModel,
  ExpenseModel,
  GikaiTemplateModel,
  PersonModel,
  PostDraftModel,
  RecordModel,
  RecordCategory,
  ScheduleModel,
  ScheduleSpecialType,
  SecretaryMessageModel,
  TodoModel,
  TodoPriority,
  UserProfileModel,
} from "@/types/models";
import { defaultProfile } from "@/types/models";

/** 経費画面の月次予算（政務活動費のモック上限）。 */
export const monthlyExpenseBudget = 100000;
/** 発信の週次目標回数。 */
export const weeklyPostingTarget = 2;

const DEFAULT_PRESET_PERSON_TAGS = ["町内会", "PTA", "商工会", "後援会", "支援者", "議員", "行政"];

/** AI秘書チャットで保持する会話の上限件数（超えた分は古い方から捨てる）。 */
const MAX_SECRETARY_MESSAGES = 200;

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
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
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
  records: RecordModel[];
  persons: PersonModel[];
  schedules: ScheduleModel[];
  todos: TodoModel[];
  expenses: ExpenseModel[];
  postDrafts: PostDraftModel[];
  benchmarkAccounts: BenchmarkAccountModel[];
  weeklyFacebookCount: number;
  weeklyLineCount: number;
  profile: UserProfileModel;
  gikaiTemplates: GikaiTemplateModel[];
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
  setSecretaryMessages: (
    update: SecretaryMessageModel[] | ((prev: SecretaryMessageModel[]) => SecretaryMessageModel[])
  ) => void;
  /** 起動時に会話履歴を直近ぶんへ切り詰める（永続化された履歴の際限ない肥大化を防ぐ）。 */
  trimSecretaryHistory: () => void;

  /** 名刺管理のタグ候補。設定画面（/settings/tags）から追加・削除できる。 */
  presetPersonTags: string[];
  addPresetPersonTag: (tag: string) => void;
  removePresetPersonTag: (tag: string) => void;

  planTier: PlanTier;
  setPlanTier: (tier: PlanTier) => void;

  /** オンライン会議のデフォルト設定（/meetings の「会議設定」から変更）。 */
  defaultMeetingProvider: "google_meet" | "zoom";
  defaultMeetingDurationMin: number;
  updateMeetingDefaults: (params: { provider?: "google_meet" | "zoom"; durationMin?: number }) => void;

  /** 設定画面「アカウント削除」用。保存されている全データを消し、オンボーディングからやり直させる。 */
  resetAllData: () => void;

  /** ねっこの会の次回開催（ISO日時）への参加登録。日時ごとに管理するので、開催が終われば自然に未登録へ戻る。 */
  nekkoRsvpFor: string | null;
  setNekkoRsvp: (dateIso: string | null) => void;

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
  addRecord: (params: {
    content: string;
    categories: RecordCategory[];
    aiConfidence?: number;
    photoUrl?: string;
  }) => void;
  addSchedule: (params: {
    title: string;
    location?: string;
    startAt: string;
    endAt?: string;
    scheduleType?: ScheduleSpecialType;
  }) => void;
  removeSchedule: (id: string) => void;
  addMeeting: (params: {
    title: string;
    provider: "google_meet" | "zoom";
    startAt: string;
    endAt?: string;
  }) => ScheduleModel;
  addTodo: (params: { title: string; dueDate?: string; priority?: TodoPriority }) => void;
  toggleTodo: (id: string) => void;
  updateTodo: (id: string, params: { title?: string; dueDate?: string | null; priority?: TodoPriority }) => void;
  removeTodo: (id: string) => void;
  addBenchmarkAccount: (params: {
    name: string;
    platform: string;
    handle?: string;
    note?: string;
  }) => void;
  removeBenchmarkAccount: (id: string) => void;
  addGikaiTemplate: (params: {
    templateType: string;
    templateName: string;
    councilName?: string;
    body: string;
  }) => void;
  removeGikaiTemplate: (id: string) => void;
  updateConsultationStatus: (recordId: string, status: RecordModel["consultationStatus"]) => void;
  updatePersonTags: (personId: string, tags: string[]) => void;
  addPerson: (params: {
    name: string;
    organization?: string;
    title?: string;
    phone?: string;
    email?: string;
    memo?: string;
  }) => PersonModel;
  updatePerson: (
    id: string,
    params: { name?: string; organization?: string; title?: string; phone?: string; email?: string; memo?: string }
  ) => void;
  removePerson: (id: string) => void;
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

  // 派生ゲッター（Dartのgetterと同じくFlutter版は毎回計算、メモ化はしない）
  meetings: () => ScheduleModel[];
  todaySchedules: () => ScheduleModel[];
  pendingTodos: () => TodoModel[];
  overdueTodos: () => TodoModel[];
  reminderPersons: () => PersonModel[];
  thisMonthExpenses: () => ExpenseModel[];
  thisMonthExpensesByCategory: () => Record<string, number>;
  thisMonthExpenseTotal: () => number;
}

function daysSinceLastContact(person: PersonModel): number | undefined {
  if (!person.lastContactAt) return undefined;
  const diffMs = Date.now() - new Date(person.lastContactAt).getTime();
  return Math.floor(diffMs / (1000 * 60 * 60 * 24));
}

function mockMeetUrl(): string {
  const seg = (n: number) =>
    Array.from({ length: n }, () => String.fromCharCode(97 + Math.floor(Math.random() * 26))).join("");
  return `https://meet.google.com/${seg(3)}-${seg(4)}-${seg(3)}`;
}

function mockZoomUrl(): string {
  const id = Array.from({ length: 10 }, () => Math.floor(Math.random() * 10)).join("");
  return `https://zoom.us/j/${id}`;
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
    records: [] as RecordModel[],
    schedules: [] as ScheduleModel[],
    todos: [] as TodoModel[],
    expenses: [] as ExpenseModel[],
    postDrafts: [] as PostDraftModel[],
    benchmarkAccounts: [] as BenchmarkAccountModel[],
    gikaiTemplates: [] as GikaiTemplateModel[],
    secretaryMessages: [] as SecretaryMessageModel[],
    weeklyFacebookCount: 0,
    weeklyLineCount: 0,
    profile: defaultProfile,
  };
}

/** Flutter版 _seedData の1:1移植。初回起動時に一度だけ投入するサンプルデータ。 */
function seedData(profile: UserProfileModel) {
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

  const persons: PersonModel[] = [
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

  const records: RecordModel[] = [
    {
      id: "r1",
      content: "本町一丁目の道路の街灯が切れているとの相談。田中さんから連絡。",
      categories: ["consultation", "person"],
      aiConfidence: 0.9,
      tags: [],
      consultationStatus: "none",
      relatedPersonId: "p1",
      createdAt: daysAgo(2),
    },
    {
      id: "r2",
      content: "子育て支援の拡充について、次回の一般質問で取り上げたい。",
      categories: ["question"],
      aiConfidence: 0.85,
      tags: [],
      consultationStatus: "none",
      createdAt: daysAgo(1),
    },
  ];

  const schedules: ScheduleModel[] = [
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
      meetingProvider: "zoom",
      meetingUrl: "https://zoom.us/j/8213456789",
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

  const todos: TodoModel[] = [
    { id: "t1", title: "街灯修繕を道路課に連絡", dueDate: atTime(0, 0), isCompleted: false, priority: "high" },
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

  const expenses: ExpenseModel[] = [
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

  const postDrafts: PostDraftModel[] = [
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

  const benchmarkAccounts: BenchmarkAccountModel[] = [
    {
      id: "b1",
      name: "〇〇市議会議員 山田はなこ",
      platform: "Instagram",
      handle: "@yamada_giin",
      note: "写真中心で親しみやすい発信スタイルが参考になる",
    },
  ];

  const gikaiTemplates: GikaiTemplateModel[] = [
    {
      id: "tmpl1",
      templateType: "tsukoku_sho",
      templateName: "標準通告書フォーマット",
      councilName: "大牟田市議会",
      body: "件名・質問要旨・質問項目の3段構成。提出は開会日の3日前まで。",
      createdAt: daysAgo(120),
    },
  ];

  return {
    persons,
    records,
    schedules,
    todos,
    expenses,
    postDrafts,
    benchmarkAccounts,
    weeklyFacebookCount: 1,
    weeklyLineCount: 0,
    profile,
    gikaiTemplates,
    secretaryMessages: [],
  };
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
const quotaSafeStorage = createJSONStorage(() => ({
  getItem: (name: string) => (typeof window === "undefined" ? null : window.localStorage.getItem(name)),
  setItem: (name: string, value: string) => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(name, value);
    } catch (e) {
      console.error("保存容量の上限に達したため、変更を保存できませんでした", e);
      showToast(
        "端末の保存容量が上限に達したため、変更を保存できませんでした。写真つきの記録や経費を減らしてください"
      );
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
      ensureSeedData: () =>
        set((state) => {
          if (state.dataSeeded) return {};
          const seeded = seedData(state.profile);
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
        }),

      weeklyCountsWeekStart: currentWeekStart(),
      rollWeeklyCounts: () =>
        set((state) => {
          const thisWeek = currentWeekStart();
          if (state.weeklyCountsWeekStart === thisWeek) return {};
          return { weeklyFacebookCount: 0, weeklyLineCount: 0, weeklyCountsWeekStart: thisWeek };
        }),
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

      defaultMeetingProvider: "google_meet",
      defaultMeetingDurationMin: 30,
      updateMeetingDefaults: ({ provider, durationMin }) =>
        set((state) => ({
          defaultMeetingProvider: provider ?? state.defaultMeetingProvider,
          defaultMeetingDurationMin: durationMin ?? state.defaultMeetingDurationMin,
        })),

      // setはshallowマージなので、ここで返さないミューテーター/派生ゲッター関数群は
      // そのまま維持される（emptyData()はデータフィールドのみを返す設計）。
      resetAllData: () =>
        set(() => ({
          ...emptyData(),
          presetPersonTags: [...DEFAULT_PRESET_PERSON_TAGS],
          planTier: "free",
          defaultMeetingProvider: "google_meet",
          defaultMeetingDurationMin: 30,
          onboardingComplete: false,
          hasOpenedHome: false,
          nekkoRsvpFor: null,
          specialSchedules: [],
          weeklyCountsWeekStart: currentWeekStart(),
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
        })),

      nekkoRsvpFor: null,
      setNekkoRsvp: (dateIso) => set({ nekkoRsvpFor: dateIso }),

      updateProfile: (update) =>
        set((state) => ({ profile: update(state.profile) })),

      setSecretaryMessages: (update) =>
        set((state) => ({
          secretaryMessages: typeof update === "function" ? update(state.secretaryMessages) : update,
        })),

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

      addRecord: ({ content, categories, aiConfidence, photoUrl }) => {
        const now = new Date();
        const id = `r_${now.getTime()}`;
        const record: RecordModel = {
          id,
          content,
          categories,
          aiConfidence,
          photoUrl,
          tags: [],
          consultationStatus: "none",
          createdAt: now.toISOString(),
        };
        set((state) => {
          let schedules = state.schedules;
          let todos = state.todos;
          const shortTitle = content.length > 20 ? `${content.slice(0, 20)}…` : content;
          if (categories.includes("schedule")) {
            schedules = [
              ...schedules,
              {
                id: `auto_s_${now.getTime()}`,
                title: shortTitle,
                startAt: new Date(now.getTime() + 86400000).toISOString(),
              },
            ];
          }
          if (categories.includes("todo")) {
            todos = [
              ...todos,
              {
                id: `auto_t_${now.getTime()}`,
                title: shortTitle,
                dueDate: new Date(now.getTime() + 3 * 86400000).toISOString(),
                isCompleted: false,
                priority: "medium",
              },
            ];
          }
          return { records: [record, ...state.records], schedules, todos };
        });
      },

      // 投票日・公示日をspecialSchedulesへ二重に書く処理は撤去した。
      // schedules自体が永続化されるようになり、退避先を持つ意味が無くなったため
      // （specialSchedulesはv0データの引き継ぎ専用フィールドとして残っている）。
      addSchedule: ({ title, location, startAt, endAt, scheduleType }) =>
        set((state) => ({
          schedules: [
            ...state.schedules,
            { id: `manual_s_${Date.now()}`, title, location, startAt, endAt, scheduleType },
          ],
        })),

      removeSchedule: (id) =>
        set((state) => ({ schedules: state.schedules.filter((s) => s.id !== id) })),

      addMeeting: ({ title, provider, startAt, endAt }) => {
        const meeting: ScheduleModel = {
          id: `meeting_${Date.now()}`,
          title,
          startAt,
          endAt,
          meetingProvider: provider,
          meetingUrl: provider === "zoom" ? mockZoomUrl() : mockMeetUrl(),
        };
        set((state) => ({ schedules: [...state.schedules, meeting] }));
        return meeting;
      },

      addTodo: ({ title, dueDate, priority }) =>
        set((state) => ({
          todos: [
            ...state.todos,
            { id: `manual_t_${Date.now()}`, title, dueDate, isCompleted: false, priority: priority ?? "medium" },
          ],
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
                  ...(params.dueDate !== undefined && { dueDate: params.dueDate ?? undefined }),
                  ...(params.priority !== undefined && { priority: params.priority }),
                }
              : t
          ),
        })),

      removeTodo: (id) => set((state) => ({ todos: state.todos.filter((t) => t.id !== id) })),

      addBenchmarkAccount: ({ name, platform, handle, note }) =>
        set((state) => ({
          benchmarkAccounts: [
            ...state.benchmarkAccounts,
            { id: `bm_${Date.now()}`, name, platform, handle, note },
          ],
        })),

      removeBenchmarkAccount: (id) =>
        set((state) => ({
          benchmarkAccounts: state.benchmarkAccounts.filter((b) => b.id !== id),
        })),

      addGikaiTemplate: ({ templateType, templateName, councilName, body }) =>
        set((state) => ({
          gikaiTemplates: [
            ...state.gikaiTemplates,
            {
              id: `gt_${Date.now()}`,
              templateType,
              templateName,
              councilName,
              body,
              createdAt: new Date().toISOString(),
            },
          ],
        })),

      removeGikaiTemplate: (id) =>
        set((state) => ({
          gikaiTemplates: state.gikaiTemplates.filter((t) => t.id !== id),
        })),

      updateConsultationStatus: (recordId, status) =>
        set((state) => ({
          records: state.records.map((r) =>
            r.id === recordId ? { ...r, consultationStatus: status } : r
          ),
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

      logContact: (id) =>
        set((state) => ({
          persons: state.persons.map((p) => (p.id === id ? { ...p, lastContactAt: new Date().toISOString() } : p)),
        })),

      addPerson: ({ name, organization, title, phone, email, memo }) => {
        const person: PersonModel = {
          id: `p_${Date.now()}`,
          name,
          organization,
          title,
          phone,
          email,
          memo,
          tags: [],
          createdAt: new Date().toISOString(),
        };
        set((state) => ({ persons: [person, ...state.persons] }));
        return person;
      },

      addExpense: ({ category, amount, store, note, date, photoUrl }) =>
        set((state) => ({
          expenses: [
            {
              id: `e_${Date.now()}`,
              category,
              amount,
              store,
              note,
              date: date ?? new Date().toISOString(),
              photoUrl,
            },
            ...state.expenses,
          ],
        })),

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

      meetings: () => {
        const state = get();
        return [...state.schedules]
          .filter((s) => !!s.meetingUrl)
          .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
      },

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

      reminderPersons: () => {
        const state = get();
        const threshold = state.profile.reminderDays;
        return state.persons
          .filter((p) => (daysSinceLastContact(p) ?? 999) >= threshold)
          .sort((a, b) => (daysSinceLastContact(b) ?? 0) - (daysSinceLastContact(a) ?? 0));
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
        defaultMeetingProvider: state.defaultMeetingProvider,
        defaultMeetingDurationMin: state.defaultMeetingDurationMin,
        nekkoRsvpFor: state.nekkoRsvpFor,
        specialSchedules: state.specialSchedules,
        dataSeeded: state.dataSeeded,
        // ここから下が今回追加した業務データ本体
        persons: state.persons,
        records: state.records,
        schedules: state.schedules,
        todos: state.todos,
        expenses: state.expenses,
        postDrafts: state.postDrafts,
        benchmarkAccounts: state.benchmarkAccounts,
        gikaiTemplates: state.gikaiTemplates,
        secretaryMessages: state.secretaryMessages,
        weeklyFacebookCount: state.weeklyFacebookCount,
        weeklyLineCount: state.weeklyLineCount,
        weeklyCountsWeekStart: state.weeklyCountsWeekStart,
      }),
      version: 1,
      migrate: (persisted, version) => {
        if (version < 1) {
          /*
           * v0は業務データを永続化しておらず、起動のたびにサンプルが再生成
           * されていた。移行直後も見え方が変わらないよう「初回」として扱い、
           * ハイドレーション後に ensureSeedData() でサンプルを投入させる。
           * 議員が登録した投票日・公示日は specialSchedules に残っているので、
           * ensureSeedData() 側で schedules へ合流させて引き継ぐ。
           */
          return { ...(persisted as object), dataSeeded: false };
        }
        return persisted;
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
export const useMeetings = () => useAppStore(useShallow((s) => s.meetings()));
export const useTodaySchedules = () => useAppStore(useShallow((s) => s.todaySchedules()));
export const usePendingTodos = () => useAppStore(useShallow((s) => s.pendingTodos()));
export const useOverdueTodos = () => useAppStore(useShallow((s) => s.overdueTodos()));
export const useReminderPersons = () => useAppStore(useShallow((s) => s.reminderPersons()));
export const useThisMonthExpenses = () => useAppStore(useShallow((s) => s.thisMonthExpenses()));
export const useThisMonthExpensesByCategory = () =>
  useAppStore(useShallow((s) => s.thisMonthExpensesByCategory()));
export const useThisMonthExpenseTotal = () => useAppStore((s) => s.thisMonthExpenseTotal());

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
      // 初回起動（＝保存データが無い、またはv0からの移行）のときだけ
      // サンプルデータを投入する。2回目以降は保存された内容がそのまま残る。
      useAppStore.getState().ensureSeedData();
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
