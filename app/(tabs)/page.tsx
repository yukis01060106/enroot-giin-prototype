"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Search,
  Bell,
  Calendar,
  SquarePen,
  IdCard,
  MapPinned,
  Megaphone,
  Receipt,
  Video,
  Circle,
  Clock,
  FileText,
  ListTodo,
  ClipboardList,
  ChevronRight,
} from "lucide-react";
import { formatHM, formatMDWeekday } from "@/lib/formatDate";
import {
  useAppStore,
  usePendingTodos,
  useReminderPersons,
  useOverdueTodos,
  useDueSoonTodos,
  useTodaySchedules,
  useUpcomingSchedules,
  daysSinceLastContact,
} from "@/store/appStore";
import { memoLinkTargetShortLabels } from "@/types/models";

/*
 * ホームの「できること」。アイコン＋短いラベルのタイルではなく、1行1機能の
 * リストにして説明文を添える（案A）。議員本人が初めて開いたときに、アイコンの
 * 見た目から機能を推測させず、何ができるかを言葉で読ませるため。
 */
const featureRows = [
  { icon: Calendar, label: "カレンダー", desc: "予定の登録と当日の確認", color: "text-accent-crimson", bg: "bg-accent-crimson/12", href: "/calendar" },
  { icon: ListTodo, label: "ToDo", desc: "やることと期限の管理", color: "text-accent-cyan", bg: "bg-accent-cyan/12", href: "/todo" },
  // 「記録」画面は廃止し、音声・写真での記録もメモに統合した。メニューの入口はメモ1本。
  { icon: SquarePen, label: "メモ", desc: "聞いた話・音声・写真をその場で残す", color: "text-primary-blue", bg: "bg-blue-weak", href: "/memo" },
  { icon: IdCard, label: "つながり", desc: "他の議員や交換した名刺の管理", color: "text-brand-green", bg: "bg-brand-green/12", href: "/contacts" },
  { icon: MapPinned, label: "町民管理", desc: "戸別訪問の記録と地図", color: "text-accent-teal", bg: "bg-accent-teal/12", href: "/residents" },
  { icon: Megaphone, label: "SNS発信", desc: "投稿の下書きと発信の記録", color: "text-accent-rose", bg: "bg-accent-rose/12", href: "/posting" },
  { icon: Receipt, label: "経費", desc: "政務活動費の集計と報告書", color: "text-accent-amber", bg: "bg-accent-amber/12", href: "/expense" },
  // コミュニティは下部ナビ（BottomNav/SideNav）に既にあるため、メニュー一覧では重複させない。
  // オンライン会議専用画面は廃止し、会議URLの発行はカレンダーの予定追加に統合した。
  // ナビゲーションバーが5項目までのため議会準備はここでのみ開く（ナビからは外した）。
  { icon: ClipboardList, label: "議会準備", desc: "本会議・委員会に向けた準備", color: "text-primary-blue", bg: "bg-blue-weak", href: "/council-prep" },
  // 設定画面の「マイデータ」セクションを廃止し、こちらへ移設した。
  { icon: FileText, label: "活用レポート", desc: "メモ・つながり・投稿・経費の月次サマリー", color: "text-accent-amber", bg: "bg-accent-amber/12", href: "/settings/report" },
] as const;

export default function HomePage() {
  const allPendingTodos = usePendingTodos();
  const allReminderPersons = useReminderPersons();
  const overdueTodos = useOverdueTodos();
  const dueSoonTodos = useDueSoonTodos();
  const todaySchedules = useTodaySchedules();
  const upcomingSchedules = useUpcomingSchedules();
  const allMemos = useAppStore((s) => s.memos);
  const recentMemos = useMemo(
    () => [...allMemos].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 3),
    [allMemos]
  );
  const hasNotifications =
    overdueTodos.length > 0 ||
    dueSoonTodos.length > 0 ||
    allReminderPersons.length > 0 ||
    todaySchedules.length > 0 ||
    upcomingSchedules.length > 0;

  const [showAllInProgress, setShowAllInProgress] = useState(false);
  /*
   * ToDoと連絡リマインドを合わせて1本のリストとして数える。以前は
   * ToDo最大3件・リマインド最大2件と決め打ちで、片方が0件でももう片方は
   * 増えず、6件目以降が「もっと見る」も無いまま静かに消えていた。
   */
  const inProgressItems = [
    ...allPendingTodos.map((t) => ({ kind: "todo" as const, todo: t })),
    ...allReminderPersons.map((p) => ({ kind: "person" as const, person: p })),
  ];
  const IN_PROGRESS_LIMIT = 5;
  const visibleInProgress = showAllInProgress ? inProgressItems : inProgressItems.slice(0, IN_PROGRESS_LIMIT);

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center justify-between app-header px-4 text-white">
        <h1 className="text-lg font-bold">ホーム</h1>
        <div className="flex items-center gap-1">
          <Link href="/search" aria-label="横断検索" className="rounded-full p-2">
            <Search size={20} />
          </Link>
          <Link href="/notifications" aria-label="通知" className="relative rounded-full p-2">
            <Bell size={20} />
            {hasNotifications && (
              <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-error ring-2 ring-white" />
            )}
          </Link>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-4">
        <p className="mb-2 text-sm font-semibold text-text-secondary">{formatMDWeekday(new Date())}</p>

        {todaySchedules.length > 0 && (
          <>
            <div className="mb-2 mt-5 flex items-center justify-between">
              <h2 className="sec-title">今日の予定</h2>
              <Link href="/calendar" className="text-sm text-primary-blue">
                すべて見る
              </Link>
            </div>
            <div className="divide-y divide-line rounded-card bg-white shadow-card">
              {todaySchedules.slice(0, 3).map((s) => (
                <Link key={s.id} href="/calendar" className="flex items-center gap-3 px-4 py-3">
                  <span className="w-11 shrink-0 text-sm font-bold text-primary-blue">
                    {formatHM(new Date(s.startAt))}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{s.title}</p>
                    {s.location && <p className="truncate text-xs text-text-secondary">{s.location}</p>}
                  </div>
                  {s.meetingUrl && <Video size={16} className="shrink-0 text-accent-indigo" />}
                </Link>
              ))}
            </div>
          </>
        )}

        <h2 className="mb-2 mt-5 sec-title">メニュー</h2>
        <div className="divide-y divide-line overflow-hidden rounded-card bg-white shadow-card">
          {featureRows.map(({ icon: Icon, label, desc, color, bg, href }) => {
            const inner = (
              <>
                <span className={`flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-chip ${bg}`}>
                  <Icon size={21} className={color} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold text-text-primary">{label}</span>
                  <span className="mt-0.5 block text-[13px] text-text-secondary">{desc}</span>
                </span>
                <ChevronRight size={20} className="shrink-0 text-text-secondary" />
              </>
            );
            const rowClass = "flex min-h-tap-target w-full items-center gap-3 px-4 py-3.5 text-left";
            return (
              <Link key={label} href={href} className={rowClass}>
                {inner}
              </Link>
            );
          })}
        </div>

        {inProgressItems.length > 0 && (
          <>
            <div className="mb-2 mt-6 flex items-center justify-between">
              <h2 className="sec-title">進行中</h2>
              <Link href="/todo" className="text-sm text-primary-blue">
                すべて見る
              </Link>
            </div>
            <div className="divide-y divide-line rounded-card bg-white shadow-card">
              {visibleInProgress.map((item) =>
                item.kind === "todo" ? (
                  <Link key={`todo-${item.todo.id}`} href="/todo" className="flex items-center gap-3 px-4 py-3">
                    <Circle size={20} className="shrink-0 text-text-secondary" />
                    <div className="min-w-0">
                      <p className="truncate">{item.todo.title}</p>
                      {item.todo.dueDate && (
                        <p className="text-xs text-text-secondary">
                          期限 {new Date(item.todo.dueDate).getMonth() + 1}/{new Date(item.todo.dueDate).getDate()}
                        </p>
                      )}
                    </div>
                  </Link>
                ) : (
                  <Link
                    key={`person-${item.person.id}`}
                    href={`/contacts?id=${item.person.id}`}
                    className="flex items-center gap-3 px-4 py-3"
                  >
                    <Clock size={20} className="shrink-0 text-warning" />
                    <div className="min-w-0">
                      <p className="truncate">{item.person.name}さんに連絡</p>
                      <p className="text-xs text-text-secondary">
                        最終接触から{daysSinceLastContact(item.person)}日
                      </p>
                    </div>
                  </Link>
                )
              )}
            </div>
            {inProgressItems.length > IN_PROGRESS_LIMIT && (
              <button
                onClick={() => setShowAllInProgress((v) => !v)}
                className="mt-2 flex h-tap-target w-full items-center justify-center rounded-input border border-line-strong bg-white text-sm font-bold text-primary-blue"
              >
                {showAllInProgress ? "閉じる" : `もっと見る（他${inProgressItems.length - IN_PROGRESS_LIMIT}件）`}
              </button>
            )}
          </>
        )}

        {recentMemos.length > 0 && (
          <>
            <h2 className="mb-2 mt-6 sec-title">最近のメモ</h2>
            <div className="divide-y divide-line rounded-card bg-white shadow-card">
              {recentMemos.map((m) => (
                <Link
                  key={m.id}
                  href={`/memo?id=${m.id}`}
                  className="flex items-start gap-3 px-4 py-3"
                >
                  <FileText size={20} className="mt-0.5 shrink-0 text-primary-blue" />
                  <div className="min-w-0">
                    <p className="line-clamp-2">{m.content}</p>
                    {m.linkTargets && m.linkTargets.some((t) => t !== "memo") && (
                      <p className="text-xs text-text-secondary">
                        {m.linkTargets
                          .filter((t) => t !== "memo")
                          .map((t) => memoLinkTargetShortLabels[t])
                          .join(" / ")}
                      </p>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          </>
        )}
        <div className="h-4" />
      </div>
    </div>
  );
}
