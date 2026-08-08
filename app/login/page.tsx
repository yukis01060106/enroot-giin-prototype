"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, FlaskConical } from "lucide-react";
import { useAppStore } from "@/store/appStore";
import { showNotReady } from "@/lib/notReady";

/**
 * ログイン画面。
 *
 * 認証はまだ本物ではない。入力されたメールアドレス・パスワードの検証も、
 * サーバーとの通信も行わず、必須項目が埋まっていれば通す「見た目のモック」。
 * データベース（Supabase）を入れる段階で、この画面の submit の中身だけを
 * supabase.auth.signInWithPassword() に差し替える想定で作っている。
 *
 * 検証しないことは画面上に明記する。書いたパスワードが実際に確かめられて
 * いると誤解されたまま配ると、弱いパスワードのまま本番に移る危険がある。
 */
export default function LoginPage() {
  const router = useRouter();
  const login = useAppStore((s) => s.login);
  const logout = useAppStore((s) => s.logout);
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const authEmail = useAppStore((s) => s.authEmail);
  const onboardingComplete = useAppStore((s) => s.onboardingComplete);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const canSubmit = email.trim() !== "" && password !== "";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    login({ email: email.trim() });
    // 初回はオンボーディング（美咲のチャット）から、2回目以降はホームへ
    router.replace(onboardingComplete ? "/" : "/onboarding");
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-scaffold-bg">
      <div className="bg-gradient-primary px-6 pb-10 pt-14 text-white">
        <h1 className="text-2xl font-bold">En Root</h1>
        <p className="mt-1 text-sm text-white/90">議員エディション</p>
      </div>

      <form onSubmit={submit} className="content-form -mt-6 flex flex-col gap-4 rounded-card bg-white p-5 shadow-card">
        <h2 className="text-lg font-bold">ログイン</h2>

        {/*
          端末を貸したり引き継いだりすると前の議員のセッションが残っている。
          そのままアプリへ送り返すと次の議員が前の議員のアカウント（住民の相談
          内容つき）に入ってしまうため、ここで選ばせる。
        */}
        {isAuthenticated && (
          <div className="flex flex-col gap-2 rounded-input bg-primary-blue/10 p-3 text-sm">
            <p className="leading-relaxed text-primary-blue">
              現在 {authEmail ?? "別のアカウント"} でログイン中です。
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => router.replace(onboardingComplete ? "/" : "/onboarding")}
                className="h-tap-target flex-1 rounded-input border border-primary-blue font-semibold text-primary-blue"
              >
                このまま続ける
              </button>
              <button
                type="button"
                onClick={() => logout()}
                className="h-tap-target flex-1 rounded-input bg-primary-blue font-semibold text-white"
              >
                別のアカウントでログイン
              </button>
            </div>
          </div>
        )}

        <div className="flex items-start gap-2 rounded-input bg-warning/10 p-3 text-sm text-warning">
          <FlaskConical size={16} className="mt-0.5 shrink-0" />
          <span>
            認証機能は未接続です。入力内容は確認されず、どのメールアドレス・パスワードでもログインできます。
          </span>
        </div>

        <div>
          <label htmlFor="login-email" className="mb-1 block font-semibold">
            メールアドレス
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="例）giin@example.jp"
            className="h-tap-target w-full rounded-input border border-neutral-gray bg-white px-3 outline-none focus:ring-2 focus:ring-brand-green"
          />
        </div>

        <div>
          <label htmlFor="login-password" className="mb-1 block font-semibold">
            パスワード
          </label>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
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

        <button
          type="submit"
          disabled={!canSubmit}
          className="h-tap-target rounded-input bg-brand-green font-bold text-white disabled:opacity-40"
        >
          ログイン
        </button>

        <button
          type="button"
          onClick={() => showNotReady("パスワードの再設定")}
          className="text-sm text-text-secondary underline decoration-dotted underline-offset-4"
        >
          パスワードをお忘れですか？
        </button>
      </form>

      <div className="content-form mt-4 pb-8 text-center text-sm">
        <p className="text-text-secondary">はじめてご利用の方は、招待を受けた議員のみご登録いただけます。</p>
        <Link href="/signup" className="mt-1 inline-block font-semibold text-primary-blue underline underline-offset-4">
          招待コードをお持ちの方はこちら
        </Link>
      </div>
    </div>
  );
}
