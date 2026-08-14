"use client";

import { useEffect } from "react";
import { useAppStore, SESSION_MAX_HOURS, SESSION_MAX_MS, isSessionExpired } from "@/store/appStore";
import { showToast } from "@/lib/notReady";

/**
 * ログインから一定時間が過ぎたら自動でログアウトする。
 *
 * 議員は市役所・会議場・訪問先で端末を置いたまま離れることがあり、開いたままの
 * 画面には住民の相談内容や連絡先が出ている。画面ロックまでは今回の範囲外
 * （Supabase 連携時に本格対応）なので、まずは時間で閉じる。
 *
 * 起点はログイン時刻で、操作しても延びない。アプリを閉じている間の経過も含めて
 * 判定するため、開始時刻は localStorage に持つ（ストア側 sessionStartedAt）。
 */
export function SessionExpiry() {
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const sessionStartedAt = useAppStore((s) => s.sessionStartedAt);

  useEffect(() => {
    if (!isAuthenticated) return;

    const expireIfOver = () => {
      const { isAuthenticated: stillIn, sessionStartedAt: startedAt } = useAppStore.getState();
      if (!stillIn) return;
      if (!isSessionExpired(startedAt)) return;
      useAppStore.getState().logout();
      showToast(`ログインから${SESSION_MAX_HOURS}時間が過ぎたため、自動でログアウトしました`);
    };

    expireIfOver();
    if (!useAppStore.getState().isAuthenticated) return;

    /*
     * 期限までの残り時間ちょうどで起こす。定期的に見に行く必要はない
     * （操作で延長されないので、切れる時刻は最初から決まっている）。
     */
    const remaining = sessionStartedAt
      ? new Date(sessionStartedAt).getTime() + SESSION_MAX_MS - Date.now()
      : 0;
    const timer = window.setTimeout(expireIfOver, Math.max(0, remaining));

    /*
     * 端末がスリープしている間はタイマーが止まることがある。戻ってきた瞬間に
     * その場で判定して、切れていれば待たずにログアウトさせる。
     */
    const onVisible = () => {
      if (document.visibilityState === "visible") expireIfOver();
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [isAuthenticated, sessionStartedAt]);

  return null;
}
