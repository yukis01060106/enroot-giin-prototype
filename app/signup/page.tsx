"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Eye, EyeOff, FlaskConical, TicketCheck } from "lucide-react";
import { SuspenseBoundary } from "@/components/SuspenseBoundary";
import { useAppStore } from "@/store/appStore";

/**
 * 新規アカウント作成。
 *
 * ログイン画面と同じく、認証はまだ本物ではない（入力内容の検証も、サーバーとの
 * 通信も行わない見た目のモック）。Supabase を入れる段階で submit の中身を
 * supabase.auth.signUp() に差し替える。
 *
 * 招待コードは URL の ?invite= から受け取って表示する。他の議員へは
 * 「設定＞招待」で発行したリンクを配る運用。コードが正しいかどうかの検証は
 * サーバーが要るため、この段階では行わない（発行と受け渡しの導線までを作る）。
 */
function SignupInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const startNewAccount = useAppStore((s) => s.startNewAccount);

  const inviteFromUrl = searchParams.get("invite") ?? "";

  const [lastName, setLastName] = useState("");
  const [firstName, setFirstName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [inviteCode, setInviteCode] = useState(inviteFromUrl);
  const [showPassword, setShowPassword] = useState(false);

  const canSubmit =
    lastName.trim() !== "" && firstName.trim() !== "" && email.trim() !== "" && password !== "";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    /*
     * 新規作成なので、この端末に残っている前のアカウントの内容は引き継がない。
     * ログアウトしてもデータを残す仕様のため、同じ端末で別の議員が登録すると
     * 前の議員の名刺・相談記録・経費がそのまま見えてしまう。
     *
     * 姓名は表示名としてプロフィールに入れておく（オンボーディングで確認・修正できる）。
     */
    startNewAccount({
      email: email.trim(),
      displayName: `${lastName.trim()}${firstName.trim()}`,
    });
    router.replace("/onboarding");
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-scaffold-bg">
      <header className="flex h-14 shrink-0 items-center gap-2 bg-gradient-primary px-2 text-white">
        <button onClick={() => router.push("/login")} aria-label="戻る" className="rounded-full p-2">
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-lg font-bold">アカウント作成</h1>
      </header>

      <form onSubmit={submit} className="content-form flex flex-col gap-4 p-5">
        <div className="flex items-start gap-2 rounded-input bg-warning/10 p-3 text-sm text-warning">
          <FlaskConical size={16} className="mt-0.5 shrink-0" />
          <span>
            認証機能は未接続です。入力内容は確認されず、招待コードの照合も行いません。
          </span>
        </div>

        {inviteFromUrl && (
          <div className="flex items-start gap-2 rounded-input bg-brand-green/10 p-3 text-sm text-brand-green">
            <TicketCheck size={16} className="mt-0.5 shrink-0" />
            <span>招待リンクから開かれました。招待コードを入力済みにしています。</span>
          </div>
        )}

        <div className="flex gap-3">
          <div className="flex-1">
            <label htmlFor="signup-last-name" className="mb-1 block font-semibold">
              姓
            </label>
            <input
              id="signup-last-name"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="山田"
              className="h-tap-target w-full rounded-input border border-neutral-gray bg-white px-3 outline-none focus:ring-2 focus:ring-brand-green"
            />
          </div>
          <div className="flex-1">
            <label htmlFor="signup-first-name" className="mb-1 block font-semibold">
              名
            </label>
            <input
              id="signup-first-name"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="太郎"
              className="h-tap-target w-full rounded-input border border-neutral-gray bg-white px-3 outline-none focus:ring-2 focus:ring-brand-green"
            />
          </div>
        </div>

        <div>
          <label htmlFor="signup-email" className="mb-1 block font-semibold">
            メールアドレス
          </label>
          <input
            id="signup-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="例）giin@example.jp"
            className="h-tap-target w-full rounded-input border border-neutral-gray bg-white px-3 outline-none focus:ring-2 focus:ring-brand-green"
          />
        </div>

        <div>
          <label htmlFor="signup-password" className="mb-1 block font-semibold">
            パスワード
          </label>
          <div className="relative">
            <input
              id="signup-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-tap-target w-full rounded-input border border-neutral-gray bg-white px-3 pr-12 outline-none focus:ring-2 focus:ring-brand-green"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "パスワードを隠す" : "パスワードを表示"}
              className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center text-text-secondary"
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="signup-invite" className="mb-1 block font-semibold">
            招待コード（任意）
          </label>
          <input
            id="signup-invite"
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value)}
            placeholder="例）ABCD-EFGH-JKMN"
            className="h-tap-target w-full rounded-input border border-neutral-gray bg-white px-3 font-mono outline-none focus:ring-2 focus:ring-brand-green"
          />
        </div>

        <button
          type="submit"
          disabled={!canSubmit}
          className="mt-2 h-tap-target rounded-input bg-brand-green font-bold text-white disabled:opacity-40"
        >
          アカウントを作成する
        </button>

        <p className="text-center text-sm text-text-secondary">
          すでにアカウントをお持ちの方は{" "}
          <Link href="/login" className="font-semibold text-primary-blue underline underline-offset-4">
            ログイン
          </Link>
        </p>
      </form>
    </div>
  );
}

export default function SignupPage() {
  return (
    <SuspenseBoundary>
      <SignupInner />
    </SuspenseBoundary>
  );
}
