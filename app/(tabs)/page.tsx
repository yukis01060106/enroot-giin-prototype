"use client";

import Link from "next/link";
import { useState } from "react";
import { RecordBottomSheet } from "@/components/RecordBottomSheet";
import {
  Search,
  Bell,
  Calendar,
  SquarePen,
  Mic,
  IdCard,
  MapPinned,
  Megaphone,
  Receipt,
  Trees,
  Video,
  Circle,
  Clock,
  FileText,
  ListTodo,
  ClipboardList,
  ChevronRight,
} from "lucide-react";
import { SecretaryAvatar } from "@/components/SecretaryAvatar";
import { greeting as buildGreeting } from "@/lib/secretaryService";
import { formatHM, formatMDWeekday } from "@/lib/formatDate";
import {
  useAppStore,
  usePendingTodos,
  useReminderPersons,
  useOverdueTodos,
  useTodaySchedules,
  daysSinceLastContact,
} from "@/store/appStore";
import { recordCategoryLabels } from "@/types/models";

/*
 * ホームの「できること」。アイコン＋短いラベルのタイルではなく、1行1機能の
 * リストにして説明文を添える（案A）。議員本人が初めて開いたときに、アイコンの
 * 見た目から機能を推測させず、何ができるかを言葉で読ませるため。
 */
const featureRows = [
  { icon: Calendar, label: "カレンダー", desc: "予定の登録と当日の確認", color: "text-accent-crimson", bg: "bg-accent-crimson/12", href: "/calendar" },
  { icon: ListTodo, label: "ToDo", desc: "やることと期限の管理", color: "text-accent-cyan", bg: "bg-accent-cyan/12", href: "/todo" },
  { icon: SquarePen, label: "メモ", desc: "聞いた話をその場で残す", color: "text-primary-blue", bg: "bg-blue-weak", href: "/memo" },
  // href が null の行だけが記録シート（音声・文字・写真）を開く。/record への
  // 入口はここ1つなので、メモを独立した画面に出したあともこの行は残す。
  { icon: Mic, label: "音声・写真で記録", desc: "話した内容をAIが仕分ける", color: "text-accent-indigo", bg: "bg-accent-indigo/12", href: null },
  { icon: IdCard, label: "つながり", desc: "他の議員や交換した名刺の管理", color: "text-brand-green", bg: "bg-brand-green/12", href: "/contacts" },
  { icon: MapPinned, label: "町民管理", desc: "戸別訪問の記録と地図", color: "text-accent-teal", bg: "bg-accent-teal/12", href: "/residents" },
  { icon: Megaphone, label: "SNS発信", desc: "投稿の下書きと発信の記録", color: "text-accent-rose", bg: "bg-accent-rose/12", href: "/posting" },
  { icon: Receipt, label: "経費", desc: "政務活動費の集計と報告書", color: "text-accent-amber", bg: "bg-accent-amber/12", href: "/expense" },
  { icon: Trees, label: "コミュニティ", desc: "他の議員との情報交換", color: "text-accent-teal", bg: "bg-accent-teal/12", href: "/community" },
  { icon: Video, label: "オンライン会議", desc: "URLの発行と議事録の作成", color: "text-accent-indigo", bg: "bg-accent-indigo/12", href: "/meetings" },
  // ナビゲーションバーが5項目までのため議会準備はここでのみ開く（ナビからは外した）。
  { icon: ClipboardList, label: "議会準備", desc: "本会議・委員会に向けた準備", color: "text-primary-blue", bg: "bg-blue-weak", href: "/council-prep" },
  // 設定画面の「マイデータ」セクションを廃止し、こちらへ移設した。
  { icon: FileText, label: "活用レポート", desc: "メモ・つながり・投稿・経費の月次サマリー", color: "text-accent-amber", bg: "bg-accent-amber/12", href: "/settings/report" },
] as const;

export default function HomePage() {
  const allPendingTodos = usePendingTodos();
  const allReminderPersons = useReminderPersons();
  const overdueTodos = useOverdueTodos();
  const todaySchedules = useTodaySchedules();
  const pendingTodos = allPendingTodos.slice(0, 3);
  const reminderPersons = allReminderPersons.slice(0, 2);
  const records = useAppStore((s) => s.records).slice(0, 3);
  const greetingText = buildGreeting();
  const [recordSheetOpen, setRecordSheetOpen] = useState(false);
  const hasNotifications = overdueTodos.length > 0 || allReminderPersons.length > 0 || todaySchedules.length > 0;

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
        <Link
          href="/secretary"
          className="flex gap-3 rounded-card bg-white p-4 shadow-card"
        >
          <SecretaryAvatar size={56} />
          <div className="min-w-0 flex-1">
            <p className="line-clamp-3 text-base text-text-primary">{greetingText}</p>
            {/* 秘書への導線だけは緑を残す。青一色の画面で「ここは人に話しかける場所」
                だと分かる目印になり、機能の一覧とは別のものだと読めるため。 */}
            <p className="mt-1.5 font-bold text-brand-green underline underline-offset-4">美咲に相談する →</p>
          </div>
        </Link>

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
            return href ? (
              <Link key={label} href={href} className={rowClass}>
                {inner}
              </Link>
            ) : (
              <button key={label} onClick={() => setRecordSheetOpen(true)} className={rowClass}>
                {inner}
              </button>
            );
          })}
        </div>

        {(pendingTodos.length > 0 || reminderPersons.length > 0) && (
          <>
            <div className="mb-2 mt-6 flex items-center justify-between">
              <h2 className="sec-title">進行中</h2>
              <Link href="/todo" className="text-sm text-primary-blue">
                すべて見る
              </Link>
            </div>
            <div className="divide-y divide-line rounded-card bg-white shadow-card">
              {pendingTodos.map((t) => (
                <Link key={t.id} href="/todo" className="flex items-center gap-3 px-4 py-3">
                  <Circle size={20} className="shrink-0 text-text-secondary" />
                  <div className="min-w-0">
                    <p className="truncate">{t.title}</p>
                    {t.dueDate && (
                      <p className="text-xs text-text-secondary">
                        期限 {new Date(t.dueDate).getMonth() + 1}/{new Date(t.dueDate).getDate()}
                      </p>
                    )}
                  </div>
                </Link>
              ))}
              {reminderPersons.map((p) => (
                <Link key={p.id} href={`/contacts?id=${p.id}`} className="flex items-center gap-3 px-4 py-3">
                  <Clock size={20} className="shrink-0 text-warning" />
                  <div className="min-w-0">
                    <p className="truncate">{p.name}さんに連絡</p>
                    <p className="text-xs text-text-secondary">
                      最終接触から{daysSinceLastContact(p)}日
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </>
        )}

        {records.length > 0 && (
          <>
            <h2 className="mb-2 mt-6 sec-title">最近の記録</h2>
            <div className="divide-y divide-line rounded-card bg-white shadow-card">
              {records.map((r) => (
                <div key={r.id} className="flex items-start gap-3 px-4 py-3">
                  <FileText size={20} className="mt-0.5 shrink-0 text-primary-blue" />
                  <div className="min-w-0">
                    <p className="line-clamp-2">{r.content}</p>
                    {r.categories[0] && (
                      <p className="text-xs text-text-secondary">
                        {recordCategoryLabels[r.categories[0]]}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
        <div className="h-4" />
      </div>
      <RecordBottomSheet open={recordSheetOpen} onOpenChange={setRecordSheetOpen} />
    </div>
  );
}
