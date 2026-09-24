"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ChevronRight,
  IdCard,
  UserCog,
  CreditCard,
  Bot,
  Bell,
  Lock,
  Users,
  Receipt,
  LogOut,
} from "lucide-react";
import { useAppStore } from "@/store/appStore";
import { Dialog } from "@/components/ui/Dialog";

/**
 * 設定のメニュー。ホームの「メニュー」（featureRows）と同じ、アイコン＋項目名＋
 * 説明文のカードを縦に並べる形にする。以前はタブ切替で1ページ内に全項目を
 * 出していたが、ホームと見た目・操作感をそろえるため、各カテゴリは専用の
 * ページに分けた（プロフィールも/settings/profileへ飛ぶ1項目として扱う）。
 */
const settingsRows = [
  { icon: IdCard, label: "プロフィール", desc: "名前・議会名・写真等", color: "text-primary-blue", bg: "bg-blue-weak", href: "/settings/profile" },
  { icon: UserCog, label: "アカウント", desc: "メール・パスワード・カレンダー連携等", color: "text-accent-crimson", bg: "bg-accent-crimson/12", href: "/settings/account" },
  { icon: CreditCard, label: "プラン", desc: "現在のプランと利用状況", color: "text-accent-amber", bg: "bg-accent-amber/12", href: "/settings/plan" },
  { icon: Bot, label: "AI秘書の設定", desc: "呼びかけ方・朝のお知らせ", color: "text-accent-indigo", bg: "bg-accent-indigo/12", href: "/settings/secretary" },
  { icon: Bell, label: "通知設定", desc: "ToDo・予定等の通知タイミング", color: "text-accent-rose", bg: "bg-accent-rose/12", href: "/settings/notifications" },
  { icon: Lock, label: "町民管理のロック設定", desc: "PINロックまでの時間", color: "text-accent-teal", bg: "bg-accent-teal/12", href: "/settings/residents-lock" },
  { icon: Users, label: "つながり設定", desc: "リマインド日数・タグ候補の管理", color: "text-brand-green", bg: "bg-brand-green/12", href: "/settings/connections" },
  { icon: Receipt, label: "経費の設定", desc: "費目プリセットの設定", color: "text-accent-cyan", bg: "bg-accent-cyan/12", href: "/settings/expense" },
] as const;

export default function SettingsPage() {
  const router = useRouter();
  const resetAllData = useAppStore((s) => s.resetAllData);
  const logout = useAppStore((s) => s.logout);
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  /*
   * アカウント削除は取り消せないうえ、押し間違いで議員の活動記録が丸ごと消える。
   * 説明を読ませる1段目と、確認テキストを打たせる2段目に分けて、勢いで最後まで
   * 押し切れないようにする。0=閉、1=説明、2=最終確認。
   */
  const [deleteStep, setDeleteStep] = useState<0 | 1 | 2>(0);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const DELETE_CONFIRM_WORD = "削除";

  function closeDeleteDialogs() {
    setDeleteStep(0);
    setDeleteConfirmText("");
  }

  function confirmLogout() {
    setLogoutDialogOpen(false);
    logout();
    router.replace("/login");
  }

  function confirmDeleteAccount() {
    closeDeleteDialogs();
    // resetAllData がログイン状態も落とすので、行き先はログイン画面になる
    resetAllData();
    router.replace("/login");
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center app-header px-4 text-white">
        <h1 className="text-lg font-bold">設定</h1>
      </header>

      <div className="flex-1 overflow-y-auto px-4 pb-6">
        <div className="mt-4 divide-y divide-line overflow-hidden rounded-card bg-white shadow-card">
          {settingsRows.map(({ icon: Icon, label, desc, color, bg, href }) => (
            <Link
              key={label}
              href={href}
              className="flex min-h-tap-target w-full items-center gap-3 px-4 py-3.5 text-left"
            >
              <span className={`flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-chip ${bg}`}>
                <Icon size={21} className={color} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold text-text-primary">{label}</span>
                <span className="mt-0.5 block text-[13px] text-text-secondary">{desc}</span>
              </span>
              <ChevronRight size={20} className="shrink-0 text-text-secondary" />
            </Link>
          ))}
        </div>

        {/*
         * ログアウトとアカウント削除は設定の項目行に混ぜず、末尾の独立したボタンにする。
         * どちらも「今の状態を終わらせる」操作で、上の設定変更とは性質が違う。
         * 行に並べていると、隣の項目を押すつもりで当たってしまう。
         */}
        <div className="content-action mt-5 flex flex-col gap-3">
          <button
            onClick={() => setLogoutDialogOpen(true)}
            className="flex h-tap-target items-center justify-center gap-2 rounded-input border border-primary-blue bg-white text-[17px] font-bold text-primary-blue"
          >
            <LogOut size={20} />
            ログアウト
          </button>
          <button
            onClick={() => setDeleteStep(1)}
            className="h-tap-target rounded-input border border-error bg-white text-[17px] font-bold text-error"
          >
            アカウントを削除する
          </button>
        </div>
      </div>

      <Dialog
        open={logoutDialogOpen}
        onOpenChange={setLogoutDialogOpen}
        title="ログアウト"
        footer={
          <>
            <button onClick={() => setLogoutDialogOpen(false)} className="rounded-input border border-line-strong bg-white px-4 py-2 font-bold text-text-secondary">
              キャンセル
            </button>
            <button
              onClick={confirmLogout}
              className="rounded-input border border-blue-dark bg-primary-blue px-4 py-2 font-bold text-white"
            >
              ログアウトする
            </button>
          </>
        }
      >
        <p className="leading-relaxed">
          ログアウトしてもこの端末に保存された記録・名刺・経費は消えません。次回ログインすればそのまま続きから使えます。
        </p>
      </Dialog>

      {/* 1段目：何が消えるのかを読ませる */}
      <Dialog
        open={deleteStep === 1}
        onOpenChange={(open) => !open && closeDeleteDialogs()}
        title="アカウント削除"
        footer={
          <>
            <button onClick={closeDeleteDialogs} className="rounded-input border border-line-strong bg-white px-4 py-2 font-bold text-text-secondary">
              キャンセル
            </button>
            <button onClick={() => setDeleteStep(2)} className="rounded-input bg-error px-4 py-2 font-semibold text-white">
              削除に進む
            </button>
          </>
        }
      >
        <p className="leading-relaxed">
          記録・つながり・経費・ToDo等、このアプリに保存されているすべてのデータが削除され、最初の設定からやり直しになります。この操作は取り消せません。
        </p>
        <p className="leading-relaxed text-sm text-text-secondary">
          必要なデータは、先に「アカウント」タブの「データエクスポート」で保存しておいてください。
        </p>
      </Dialog>

      {/* 2段目：確認テキストを打たせて、勢いで押し切れないようにする */}
      <Dialog
        open={deleteStep === 2}
        onOpenChange={(open) => !open && closeDeleteDialogs()}
        title="本当に削除しますか？"
        footer={
          <>
            <button onClick={closeDeleteDialogs} className="rounded-input border border-line-strong bg-white px-4 py-2 font-bold text-text-secondary">
              キャンセル
            </button>
            <button
              onClick={confirmDeleteAccount}
              disabled={deleteConfirmText.trim() !== DELETE_CONFIRM_WORD}
              className="rounded-input bg-error px-4 py-2 font-semibold text-white disabled:opacity-40"
            >
              完全に削除する
            </button>
          </>
        }
      >
        <p className="leading-relaxed">
          確認のため、下の欄に「{DELETE_CONFIRM_WORD}」と入力してください。
        </p>
        <input
          value={deleteConfirmText}
          onChange={(e) => setDeleteConfirmText(e.target.value)}
          placeholder={DELETE_CONFIRM_WORD}
          aria-label={`確認のため「${DELETE_CONFIRM_WORD}」と入力`}
          className="h-tap-target rounded-input border border-line-strong bg-white px-3 outline-none focus:ring-2 focus:ring-error"
        />
      </Dialog>
    </div>
  );
}
