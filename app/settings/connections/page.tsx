"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronRight } from "lucide-react";
import { useAppStore } from "@/store/appStore";
import { SettingsSection, SettingsRow } from "@/components/settings/SettingsSection";

const reminderDayOptions = [14, 30, 60];

export default function ConnectionsSettingsPage() {
  const router = useRouter();
  const profile = useAppStore((s) => s.profile);
  const updateProfile = useAppStore((s) => s.updateProfile);

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 app-header px-2 text-white">
        <button onClick={() => router.push("/settings")} aria-label="戻る" className="rounded-full p-2">
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-lg font-bold">つながり設定</h1>
      </header>

      <div className="flex-1 overflow-y-auto px-4 pb-6">
        <SettingsSection title="つながり設定">
          <SettingsRow
            title="リマインド日数"
            trailing={
              <select
                value={profile.reminderDays}
                onChange={(e) => updateProfile((p) => ({ ...p, reminderDays: Number(e.target.value) }))}
                className="bg-transparent text-right"
              >
                {reminderDayOptions.map((d) => (
                  <option key={d} value={d}>
                    {d}日
                  </option>
                ))}
              </select>
            }
          />
          <SettingsRow
            title="タグ候補の管理"
            subtitle="タグ編集時の候補一覧を追加・削除できます"
            trailing={<ChevronRight size={20} className="text-text-secondary" />}
            onClick={() => router.push("/settings/tags")}
          />
        </SettingsSection>
      </div>
    </div>
  );
}
