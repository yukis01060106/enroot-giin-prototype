"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowLeft, Plus, X } from "lucide-react";
import { useAppStore } from "@/store/appStore";
import { SettingsSection } from "@/components/settings/SettingsSection";
import { expenseCategoryPresets, activeExpenseCategories, type ExpenseCategoryPresetKey } from "@/types/models";

export default function ExpenseSettingsPage() {
  const router = useRouter();
  const profile = useAppStore((s) => s.profile);
  const updateProfile = useAppStore((s) => s.updateProfile);

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 app-header px-2 text-white">
        <button onClick={() => router.push("/settings")} aria-label="戻る" className="rounded-full p-2">
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-lg font-bold">経費の設定</h1>
      </header>

      <div className="flex-1 overflow-y-auto px-4 pb-6">
        <SettingsSection title="経費の設定">
          <ExpenseCategorySettings profile={profile} updateProfile={updateProfile} />
        </SettingsSection>
      </div>
    </div>
  );
}

/**
 * 政務活動費の費目区分は自治体条例ごとに異なる（六費目の簡易セットで足りる議会も
 * あれば、人件費・要請陳情活動費等を分ける議会もある）ため、プリセット切り替え＋
 * カスタム入力に対応する。経費画面（一覧・登録ダイアログ・OCR分類）は
 * activeExpenseCategories(profile)を通じてここでの設定を参照する。
 */
function ExpenseCategorySettings({
  profile,
  updateProfile,
}: {
  profile: ReturnType<typeof useAppStore.getState>["profile"];
  updateProfile: ReturnType<typeof useAppStore.getState>["updateProfile"];
}) {
  const preset = profile.expenseCategoryPreset ?? "generic";
  const [newCategory, setNewCategory] = useState("");
  const customCategories = useMemo(
    () => activeExpenseCategories({ ...profile, expenseCategoryPreset: "custom" }),
    [profile]
  );

  function selectPreset(key: ExpenseCategoryPresetKey) {
    updateProfile((p) => ({
      ...p,
      expenseCategoryPreset: key,
      // customへ初めて切り替えるときは、直前のプリセットの費目を初期値として引き継ぐ
      customExpenseCategories:
        key === "custom" && (!p.customExpenseCategories || p.customExpenseCategories.length === 0)
          ? activeExpenseCategories(p)
          : p.customExpenseCategories,
    }));
  }

  function addCategory() {
    const trimmed = newCategory.trim();
    if (!trimmed || customCategories.includes(trimmed)) return;
    updateProfile((p) => ({ ...p, customExpenseCategories: [...customCategories, trimmed] }));
    setNewCategory("");
  }

  function removeCategory(c: string) {
    updateProfile((p) => ({ ...p, customExpenseCategories: customCategories.filter((x) => x !== c) }));
  }

  return (
    <div className="px-4 py-3.5">
      <p className="mb-2 font-semibold">費目プリセット</p>
      <div className="flex flex-col gap-2">
        {(Object.keys(expenseCategoryPresets) as (keyof typeof expenseCategoryPresets)[]).map((key) => (
          <button
            key={key}
            onClick={() => selectPreset(key)}
            className={`rounded-input border px-3 py-2.5 text-left text-sm ${
              preset === key ? "border-primary-blue bg-blue-weak" : "border-line-strong"
            }`}
          >
            <span className="font-semibold">{expenseCategoryPresets[key].label}</span>
            <span className="mt-0.5 block text-xs text-text-secondary">
              {expenseCategoryPresets[key].categories.join(" / ")}
            </span>
          </button>
        ))}
        <button
          onClick={() => selectPreset("custom")}
          className={`rounded-input border px-3 py-2.5 text-left text-sm ${
            preset === "custom" ? "border-primary-blue bg-blue-weak" : "border-line-strong"
          }`}
        >
          <span className="font-semibold">カスタム</span>
          <span className="mt-0.5 block text-xs text-text-secondary">実際の議会の条例区分に合わせて自分で設定する</span>
        </button>
      </div>

      {preset === "custom" && (
        <div className="mt-3 rounded-input border border-line-strong bg-white p-3">
          <div className="flex flex-wrap gap-2">
            {customCategories.map((c) => (
              <span
                key={c}
                className="flex items-center gap-1 rounded-chip bg-white px-2.5 py-1 text-sm shadow-card"
              >
                {c}
                <button onClick={() => removeCategory(c)} aria-label={`${c}を削除`} className="text-text-secondary">
                  <X size={13} />
                </button>
              </span>
            ))}
          </div>
          <div className="mt-2 flex gap-2">
            <input
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addCategory()}
              placeholder="費目名を入力"
              className="h-9 flex-1 rounded-input border border-line-strong bg-white px-3 text-sm outline-none focus:ring-2 focus:ring-primary-blue"
            />
            <button
              onClick={addCategory}
              aria-label="費目を追加"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-input bg-primary-blue text-white"
            >
              <Plus size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
