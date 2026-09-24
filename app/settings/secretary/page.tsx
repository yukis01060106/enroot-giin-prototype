"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useAppStore } from "@/store/appStore";
import { SettingsSection, SettingsRow } from "@/components/settings/SettingsSection";

const honorifics = ["先生", "さん"];
const briefingTimes = ["06:30", "07:00", "07:30", "08:00", "08:30"];

export default function SecretarySettingsPage() {
  const router = useRouter();
  const profile = useAppStore((s) => s.profile);
  const updateProfile = useAppStore((s) => s.updateProfile);

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 app-header px-2 text-white">
        <button onClick={() => router.push("/settings")} aria-label="戻る" className="rounded-full p-2">
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-lg font-bold">AI秘書の設定</h1>
      </header>

      <div className="flex-1 overflow-y-auto px-4 pb-6">
        <SettingsSection title="AI秘書の設定">
          <SettingsRow
            title="呼びかけ方"
            trailing={
              <select
                value={profile.honorific}
                onChange={(e) => updateProfile((p) => ({ ...p, honorific: e.target.value }))}
                className="bg-transparent text-right"
              >
                {honorifics.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            }
          />
          <SettingsRow
            title="朝のお知らせ時刻"
            trailing={
              <select
                value={profile.briefingTime}
                onChange={(e) => updateProfile((p) => ({ ...p, briefingTime: e.target.value }))}
                className="bg-transparent text-right"
              >
                {briefingTimes.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            }
          />
          <SettingsRow
            title="朝のお知らせ"
            trailing={
              <input
                type="checkbox"
                checked={profile.briefingEnabled}
                onChange={(e) => updateProfile((p) => ({ ...p, briefingEnabled: e.target.checked }))}
                className="h-5 w-9"
              />
            }
          />
        </SettingsSection>
      </div>
    </div>
  );
}
