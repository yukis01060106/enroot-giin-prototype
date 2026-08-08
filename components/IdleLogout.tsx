"use client";

import { useEffect } from "react";
import { useAppStore } from "@/store/appStore";
import { showToast } from "@/lib/notReady";

/**
 * 無操作が続いたら自動でログアウトする。
 *
 * 議員は市役所・会議場・訪問先で端末を置いたまま離れることがあり、開いたままの
 * 画面には住民の相談内容や連絡先が出ている。画面ロックまでは今回の範囲外
 * （Supabase 連携時に本格対応）なので、まずは時間で閉じる。
 *
 * アプリを閉じている間の経過も見る必要があるため、最後の操作時刻は
 * localStorage に持つ（タブを閉じて30分後に開き直したらログアウト済み、が
 * 期待動作。メモリ上のタイマーだけではこれを満たせない）。
 */

/** 経過を確かめる間隔。分単位の設定に対して十分細かく、かつ負荷にならない程度。 */
const CHECK_INTERVAL_MS = 30_000;

/** 操作とみなすイベント。スクロールだけの流し読みも操作に含める。 */
const activityEvents = ["pointerdown", "keydown", "wheel", "touchstart"] as const;

export function IdleLogout() {
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const autoLogoutMinutes = useAppStore((s) => s.autoLogoutMinutes);

  useEffect(() => {
    if (!isAuthenticated || autoLogoutMinutes === null) return;

    const limitMs = autoLogoutMinutes * 60_000;

    /*
     * 操作のたびにストアへ書くと、そのつど localStorage へ全量が書き出される。
     * 業務データを永続化するようになってからは無視できない量になるので、
     * 記録する頻度を落とす（1分に1回まで）。判定はこの粒度で十分。
     */
    let lastWriteAt = 0;
    const touch = () => {
      const now = Date.now();
      if (now - lastWriteAt < 60_000) return;
      lastWriteAt = now;
      useAppStore.getState().markActive();
    };

    const expireIfIdle = () => {
      const { lastActiveAt, isAuthenticated: stillIn } = useAppStore.getState();
      if (!stillIn) return;
      if (!lastActiveAt) return;
      if (Date.now() - new Date(lastActiveAt).getTime() < limitMs) return;
      useAppStore.getState().logout();
      showToast(`${autoLogoutMinutes}分間操作がなかったため、自動でログアウトしました`);
    };

    /*
     * まず「アプリを閉じている間に時間切れになっていないか」を見る。
     * 先に touch() してしまうと、開き直すたびに最終操作時刻が今に更新されて
     * しまい、30分放置して開き直してもログインしたままになる。
     */
    expireIfIdle();
    if (useAppStore.getState().isAuthenticated) touch();

    for (const type of activityEvents) {
      window.addEventListener(type, touch, { passive: true });
    }
    // タブに戻ってきた瞬間は、待たずにその場で判定する
    const onVisible = () => {
      if (document.visibilityState === "visible") expireIfIdle();
    };
    document.addEventListener("visibilitychange", onVisible);

    const timer = window.setInterval(expireIfIdle, CHECK_INTERVAL_MS);

    return () => {
      for (const type of activityEvents) window.removeEventListener(type, touch);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(timer);
    };
  }, [isAuthenticated, autoLogoutMinutes]);

  return null;
}
