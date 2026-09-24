"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, ChevronRight, Info, Loader2 } from "lucide-react";
import { useAppStore } from "@/store/appStore";
import { googleCalendarService, useGoogleCalendarConnection } from "@/lib/googleCalendarService";
import { showNotReady, showToast } from "@/lib/notReady";
import { SettingsSection, SettingsRow } from "@/components/settings/SettingsSection";

export default function AccountSettingsPage() {
  const router = useRouter();
  const authEmail = useAppStore((s) => s.authEmail);
  const [googleBusy, setGoogleBusy] = useState(false);
  // Google Identity Servicesはトークンクライアント方式のためセッション自動復元はない。
  // 「連携する」ボタンが押されたときに初めて認可フローが走る。
  const google = useGoogleCalendarConnection();

  async function connectGoogle() {
    setGoogleBusy(true);
    try {
      await googleCalendarService.connect();
    } catch {
      showNotReady("Googleカレンダー連携");
    } finally {
      setGoogleBusy(false);
    }
  }

  function disconnectGoogle() {
    googleCalendarService.disconnect();
  }

  function exportData() {
    const state = useAppStore.getState();
    const data = {
      exportedAt: new Date().toISOString(),
      profile: state.profile,
      memos: state.memos,
      persons: state.persons,
      schedules: state.schedules,
      todos: state.todos,
      expenses: state.expenses,
      postDrafts: state.postDrafts,
      gikaiTemplates: state.gikaiTemplates,
      /*
       * アカウント削除の案内で「必要なデータは先にエクスポートを」と伝えている
       * 以上、削除で消えるものはすべて含める必要がある。町民（戸別訪問の履歴を
       * 含む）が漏れていると、案内どおりに保存した議員のデータが取り戻せない。
       */
      residents: state.residents,
      secretaryMessages: state.secretaryMessages,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `enroot-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("データをエクスポートしました");
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 app-header px-2 text-white">
        <button onClick={() => router.push("/settings")} aria-label="戻る" className="rounded-full p-2">
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-lg font-bold">アカウント</h1>
      </header>

      <div className="flex-1 overflow-y-auto px-4 pb-6">
        <SettingsSection title="アカウント">
          {authEmail && <SettingsRow title="メールアドレス" trailing={<span>{authEmail}</span>} />}
          <SettingsRow title="パスワード変更" onClick={() => router.push("/settings/password")} />
          <SettingsRow title="データエクスポート" subtitle="記録・名刺・経費等をJSONで保存" onClick={exportData} />
        </SettingsSection>

        <SettingsSection title="カレンダー連携">
          {!googleCalendarService.isConfigured() ? (
            <SettingsRow
              title="Googleカレンダー"
              subtitle="未設定（管理者側でのAPI連携設定が必要です）"
              trailing={<Info size={18} className="text-text-secondary" />}
            />
          ) : googleBusy ? (
            <SettingsRow title="Googleカレンダー" trailing={<Loader2 size={18} className="animate-spin" />} />
          ) : google.accessToken ? (
            <SettingsRow
              title="Googleカレンダー"
              subtitle="連携中"
              trailing={
                <button onClick={disconnectGoogle} className="font-semibold text-primary-blue">
                  連携を解除
                </button>
              }
            />
          ) : (
            <SettingsRow
              title="Googleカレンダー"
              subtitle="連携すると、追加した予定が自動でGoogleカレンダーにも登録されます"
              trailing={
                <button onClick={connectGoogle} className="shrink-0 font-semibold text-primary-blue">
                  連携する
                </button>
              }
            />
          )}
        </SettingsSection>

        <SettingsSection title="セキュリティ">
          <SettingsRow
            title="議員を招待する"
            subtitle="招待リンクを発行して他の議員に配る"
            trailing={<ChevronRight size={20} className="text-text-secondary" />}
            onClick={() => router.push("/settings/invite")}
          />
        </SettingsSection>

        <SettingsSection title="アプリ情報">
          <SettingsRow title="バージョン" trailing={<span>1.0.0</span>} />
          <SettingsRow title="利用規約 / プライバシーポリシー" onClick={() => router.push("/settings/legal")} />
          <SettingsRow title="お問い合わせ" onClick={() => router.push("/settings/contact")} />
        </SettingsSection>
      </div>
    </div>
  );
}
