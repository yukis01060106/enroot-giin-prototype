"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import {
  useAppStore,
  TODO_NOTIFY_DAYS_OPTIONS,
  TODO_NOTIFY_MINUTES_ON_DAY_OPTIONS,
  todoNotifyDaysLabel,
} from "@/store/appStore";
import { SettingsSection, SettingsRow } from "@/components/settings/SettingsSection";

const notifyMinutesOptions = [5, 10, 15, 30, 60];

export default function NotificationSettingsPage() {
  const router = useRouter();
  const profile = useAppStore((s) => s.profile);
  const updateProfile = useAppStore((s) => s.updateProfile);

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 app-header px-2 text-white">
        <button onClick={() => router.push("/settings")} aria-label="戻る" className="rounded-full p-2">
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-lg font-bold">通知設定</h1>
      </header>

      <div className="flex-1 overflow-y-auto px-4 pb-6">
        <SettingsSection title="通知設定">
          <SettingsRow
            title="朝のブリーフィング"
            trailing={
              <input
                type="checkbox"
                checked={profile.briefingEnabled}
                onChange={(e) => updateProfile((p) => ({ ...p, briefingEnabled: e.target.checked }))}
              />
            }
          />
          <SettingsRow
            title="連絡リマインド"
            trailing={
              <input
                type="checkbox"
                checked={profile.notifyReminder}
                onChange={(e) => updateProfile((p) => ({ ...p, notifyReminder: e.target.checked }))}
              />
            }
          />
          <SettingsRow
            title="ToDo期限通知"
            subtitle="期限が迫っているToDoを「お知らせ」に表示します"
            trailing={
              <input
                type="checkbox"
                checked={profile.notifyTodoDue}
                onChange={(e) => updateProfile((p) => ({ ...p, notifyTodoDue: e.target.checked }))}
              />
            }
          />
          {profile.notifyTodoDue && (
            <SettingsRow
              title="通知するタイミング（既定）"
              subtitle="ToDoごとに個別の通知タイミングを設定していない場合、この設定が使われます"
              trailing={
                <select
                  value={profile.todoDueNotifyDays}
                  onChange={(e) => updateProfile((p) => ({ ...p, todoDueNotifyDays: Number(e.target.value) }))}
                  className="bg-transparent text-right"
                >
                  {TODO_NOTIFY_DAYS_OPTIONS.map((d) => (
                    <option key={d} value={d}>
                      {todoNotifyDaysLabel(d)}
                    </option>
                  ))}
                </select>
              }
            />
          )}
          {profile.notifyTodoDue && profile.todoDueNotifyDays === 0 && (
            <SettingsRow
              title="当日の場合、何分前に通知するか（既定）"
              subtitle="ToDoごとに個別の通知タイミングを設定していない場合、この設定が使われます"
              trailing={
                <select
                  value={profile.todoDueNotifyMinutesOnDay}
                  onChange={(e) =>
                    updateProfile((p) => ({ ...p, todoDueNotifyMinutesOnDay: Number(e.target.value) }))
                  }
                  className="bg-transparent text-right"
                >
                  {TODO_NOTIFY_MINUTES_ON_DAY_OPTIONS.map((m) => (
                    <option key={m} value={m}>
                      {m}分前
                    </option>
                  ))}
                </select>
              }
            />
          )}
          <SettingsRow
            title="予定の通知"
            subtitle="開始が近づいている予定を「お知らせ」に表示します"
            trailing={
              <input
                type="checkbox"
                checked={profile.notifySchedule}
                onChange={(e) => updateProfile((p) => ({ ...p, notifySchedule: e.target.checked }))}
              />
            }
          />
          {profile.notifySchedule && (
            <SettingsRow
              title="通知するタイミング"
              trailing={
                <select
                  value={profile.scheduleNotifyMinutes}
                  onChange={(e) => updateProfile((p) => ({ ...p, scheduleNotifyMinutes: Number(e.target.value) }))}
                  className="bg-transparent text-right"
                >
                  {notifyMinutesOptions.map((m) => (
                    <option key={m} value={m}>
                      {m}分前
                    </option>
                  ))}
                </select>
              }
            />
          )}
          <SettingsRow
            title="ねっこの会案内"
            trailing={
              <input
                type="checkbox"
                checked={profile.notifyNekko}
                onChange={(e) => updateProfile((p) => ({ ...p, notifyNekko: e.target.checked }))}
              />
            }
          />
        </SettingsSection>
      </div>
    </div>
  );
}
