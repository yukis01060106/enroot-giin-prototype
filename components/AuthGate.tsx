"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAppStore } from "@/store/appStore";

/**
 * ログインしていない間はアプリ本体に入れないようにする関門。
 *
 * output:'export'（完全な静的サイト）なので middleware もサーバー側リダイレクトも
 * 使えない。オンボーディング判定と同じく、ハイドレーション済みのストアを見て
 * クライアント側で振り分ける（判定を迂回できる点は本実装でサーバー側の
 * セッション検証に置き換わるまでの前提）。
 *
 * ルートレイアウトの HydrationGate の内側に置くので、ここに来た時点で
 * localStorage の読み込みは終わっている。
 */

/** ログインしていなくても開ける画面。 */
const publicPaths = ["/login", "/signup"];

function isPublicPath(pathname: string): boolean {
  // trailingSlash:true のため "/login/" の形で来る
  const normalized = pathname.replace(/\/+$/, "") || "/";
  return publicPaths.includes(normalized);
}

export function AuthGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const onboardingComplete = useAppStore((s) => s.onboardingComplete);

  const onPublicPath = isPublicPath(pathname);
  const normalizedPath = pathname.replace(/\/+$/, "") || "/";
  /*
   * ログイン画面は、すでにログイン済みでも追い返さない。
   *
   * 端末を貸したり引き継いだりすると、前の議員のセッションが残っている。
   * そこから機械的にアプリへ送り返すと、次の議員はログイン画面に辿り着けず、
   * 前の議員のアカウント（住民の相談内容・連絡先つき）にそのまま入ってしまう。
   * ログイン画面側で「別のアカウントでログインする」を出して選ばせる。
   *
   * 招待リンク（/signup/?invite=…）も同じ理由で追い返さない。
   *
   * useSearchParams() を使わないのは、静的エクスポートだと Suspense 境界が
   * 必須になり、ルートレイアウトの構造を変えることになるため。この部品は
   * HydrationGate の内側でしか描画されないので window を直接見てよい。
   */
  const isInviteLink =
    onPublicPath && typeof window !== "undefined" && new URLSearchParams(window.location.search).has("invite");
  const staysOnPublicPath = normalizedPath === "/login" || isInviteLink;
  const blocked = !isAuthenticated && !onPublicPath;

  useEffect(() => {
    if (blocked) {
      router.replace("/login");
      return;
    }
    /*
     * ログイン済みの人がログイン画面・登録画面に居たらアプリへ戻す。
     *
     * 行き先をログイン画面側と同じ式で出しているのは、ログインした直後に
     * こちらの判定も走るため。片方が "/" 固定だと、ログイン画面が指定した
     * /onboarding を上書きして初期設定を飛ばしてしまう。
     */
    if (isAuthenticated && onPublicPath && !staysOnPublicPath) {
      router.replace(onboardingComplete ? "/" : "/onboarding");
    }
  }, [blocked, isAuthenticated, onPublicPath, staysOnPublicPath, onboardingComplete, router]);

  /*
   * リダイレクトが実際に走るまでの1フレームで中身を描いてしまうと、
   * 未ログインの状態で記録や名刺が一瞬見えてしまう。差し替わるまで何も出さない。
   */
  if (blocked) return null;
  return <>{children}</>;
}
