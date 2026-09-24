"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useAppStore, RESIDENTS_LOCK_MINUTES_OPTIONS } from "@/store/appStore";
import { SettingsSection, SettingsRow } from "@/components/settings/SettingsSection";

export default function ResidentsLockSettingsPage() {
  const router = useRouter();
  const profile = useAppStore((s) => s.profile);
  const updateProfile = useAppStore((s) => s.updateProfile);

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 app-header px-2 text-white">
        <button onClick={() => router.push("/settings")} aria-label="戻る" className="rounded-full p-2">
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-lg font-bold">町民管理のロック設定</h1>
      </header>

      <div className="flex-1 overflow-y-auto px-4 pb-6">
        <SettingsSection title="町民管理のロック設定">
          <SettingsRow
            title="無操作でロックするまでの時間"
            subtitle="住民の氏名・住所を扱う画面のため、この時間を過ぎるか他の画面・アプリに切り替えると自動的にロックされます"
            trailing={
              <select
                value={profile.residentsLockMinutes}
                onChange={(e) => updateProfile((p) => ({ ...p, residentsLockMinutes: Number(e.target.value) }))}
                className="bg-transparent text-right"
              >
                {RESIDENTS_LOCK_MINUTES_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {m}分
                  </option>
                ))}
              </select>
            }
          />
        </SettingsSection>
      </div>
    </div>
  );
}
