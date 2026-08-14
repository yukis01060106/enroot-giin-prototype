"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, FlaskConical, Lock } from "lucide-react";
import { useAppStore, SESSION_MAX_HOURS } from "@/store/appStore";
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
      {/* ブランド帯。案Aは影も浮きもなく、帯の下端を濃い線で締めるだけにする */}
      <div className="app-header px-6 pb-7 pt-10 text-white">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-[4px] border-2 border-white text-xl font-bold">
            E
          </span>
          <h1 className="text-2xl font-bold tracking-wide">En Root</h1>
        </div>
        <p className="mt-2 text-sm tracking-widest text-white/85">議員エディション</p>
      </div>

      {/* 案Aのログインはフォームをカードで囲わない。入力欄そのものが罫線を持つので、
          外側にもう一段の枠を足すと線が二重になって「書類の枠」に見えてしまう。 */}
      <form onSubmit={submit} className="content-form mt-5 flex flex-col gap-4 px-4">
        <h2 className="sec-title">ログイン</h2>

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

        <div className="note-block rounded-[2px]">
          <FlaskConical size={16} className="mt-0.5 shrink-0" />
          <span>
            認証機能は未接続です。入力内容は確認されず、どのメールアドレス・パスワードでもログインできます。
          </span>
        </div>

        <div>
          <label htmlFor="login-email" className="mb-1.5 block text-sm font-bold">
            メールアドレス
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="例）giin@example.jp"
            className="h-tap-target w-full rounded-input border border-line-strong bg-white px-3 outline-none focus:ring-2 focus:ring-primary-blue"
          />
        </div>

        <div>
          <label htmlFor="login-password" className="mb-1.5 block text-sm font-bold">
            パスワード
          </label>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-tap-target w-full rounded-input border border-line-strong bg-white px-3 pr-12 outline-none focus:ring-2 focus:ring-primary-blue"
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

        {/* 案Aのボタンは押せる面を画面幅いっぱいに取る。無効時は薄くするのではなく
            灰色に塗る（半透明だと「押せるのに反応しない」ように見えるため） */}
        <button
          type="submit"
          disabled={!canSubmit}
          className="h-tap-target rounded-input border border-blue-dark bg-primary-blue text-[17px] font-bold text-white disabled:border-line-strong disabled:bg-line-strong"
        >
          ログイン
        </button>

        <Link
          href="/signup"
          className="flex h-tap-target items-center justify-center rounded-input border border-primary-blue bg-white text-[17px] font-bold text-primary-blue"
        >
          招待コードでアカウントを作成
        </Link>

        <button
          type="button"
          onClick={() => showNotReady("パスワードの再設定")}
          className="text-[15px] text-primary-blue underline underline-offset-4"
        >
          パスワードをお忘れの方
        </button>
      </form>

      <div className="content-form mt-4 px-4 text-center text-sm">
        <p className="text-text-secondary">はじめてご利用の方は、招待を受けた議員のみご登録いただけます。</p>
      </div>

      {/* 自動ログアウトは黙って発動すると「勝手に落ちた」としか見えない。
          いつ・なぜ切れるのかをログインの時点で見せておく。 */}
      <div className="content-form mx-4 mb-8 mt-4 flex items-start gap-3 rounded-card bg-white p-4 shadow-card">
        <Lock size={20} className="mt-0.5 shrink-0 text-text-secondary" />
        <div>
          <p className="text-[15px] font-bold">ログインから{SESSION_MAX_HOURS}時間で自動的にログアウトします</p>
          <p className="mt-0.5 text-[13px] leading-relaxed text-text-secondary">
            住民の相談内容を扱うため、端末を離れたときの覗き見を防ぎます。操作していても延長されません。
          </p>
        </div>
      </div>
    </div>
  );
}
