"use client";

import Link from "next/link";
import { useState } from "react";
import { RecordBottomSheet } from "@/components/RecordBottomSheet";
import {
  Search,
  Bell,
  Calendar,
  SquarePen,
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

const featureCards = [
  { icon: Calendar, label: "カレンダー", color: "text-accent-crimson", bg: "bg-accent-crimson/12", href: "/calendar" },
  { icon: ListTodo, label: "ToDo", color: "text-accent-cyan", bg: "bg-accent-cyan/12", href: "/todo" },
  { icon: SquarePen, label: "メモ", color: "text-primary-blue", bg: "bg-primary-blue/12", href: null },
  { icon: IdCard, label: "名刺管理", color: "text-brand-green", bg: "bg-brand-green/12", href: "/contacts" },
  { icon: MapPinned, label: "町民管理", color: "text-accent-teal", bg: "bg-accent-teal/12", href: "/residents" },
  { icon: Megaphone, label: "SNS発信", color: "text-accent-rose", bg: "bg-accent-rose/12", href: "/posting" },
  { icon: Receipt, label: "経費", color: "text-accent-amber", bg: "bg-accent-amber/12", href: "/expense" },
  { icon: Trees, label: "コミュニティ", color: "text-accent-teal", bg: "bg-accent-teal/12", href: "/community" },
  { icon: Video, label: "オンライン会議", color: "text-accent-indigo", bg: "bg-accent-indigo/12", href: "/meetings" },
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
      <header className="flex h-14 shrink-0 items-center justify-between bg-gradient-primary px-4 text-white">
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
            <p className="mt-1.5 font-bold text-brand-green">美咲に相談する →</p>
          </div>
        </Link>

        {todaySchedules.length > 0 && (
          <>
            <div className="mb-2 mt-5 flex items-center justify-between">
              <h2 className="text-lg font-bold">今日の予定</h2>
              <Link href="/calendar" className="text-sm text-primary-blue">
                すべて見る
              </Link>
            </div>
            <div className="divide-y divide-neutral-gray rounded-card bg-white shadow-card">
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

        <h2 className="mb-2 mt-5 text-lg font-bold">できること</h2>
        {/* アイコン＋短いラベルのタイルなので、シェルが広がったら列を増やす。
            2列のままだと1タイルが400px超になり、ラベルの右に空白が延々と続く。 */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {featureCards.map(({ icon: Icon, label, color, bg, href }) =>
            href ? (
              <Link
                key={label}
                href={href}
                className="flex items-center gap-2.5 rounded-card bg-white px-3.5 py-3 shadow-card"
              >
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-input ${bg}`}>
                  <Icon size={22} className={color} />
                </span>
                <span className="truncate font-semibold text-text-primary">{label}</span>
              </Link>
            ) : (
              <button
                key={label}
                onClick={() => setRecordSheetOpen(true)}
                className="flex items-center gap-2.5 rounded-card bg-white px-3.5 py-3 text-left shadow-card"
              >
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-input ${bg}`}>
                  <Icon size={22} className={color} />
                </span>
                <span className="truncate font-semibold text-text-primary">{label}</span>
              </button>
            )
          )}
        </div>

        {(pendingTodos.length > 0 || reminderPersons.length > 0) && (
          <>
            <div className="mb-2 mt-6 flex items-center justify-between">
              <h2 className="text-lg font-bold">進行中</h2>
              <Link href="/todo" className="text-sm text-primary-blue">
                すべて見る
              </Link>
            </div>
            <div className="divide-y divide-neutral-gray rounded-card bg-white shadow-card">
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
            <h2 className="mb-2 mt-6 text-lg font-bold">最近の記録</h2>
            <div className="divide-y divide-neutral-gray rounded-card bg-white shadow-card">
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
