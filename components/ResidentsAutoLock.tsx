"use client";

import { useEffect } from "react";
import { useAppStore } from "@/store/appStore";
import { showToast } from "@/lib/notReady";

/**
 * 町民管理（/residents）の離席自動ロック。
 *
 * ResidentsPinGateのPIN通過は「ログインセッション中は1回だけ」でよい方針にしたが、
 * それだけだと「端末を置いたまま離席する」「少しの間、人に貸す」場面で
 * 住民の氏名・住所がロックされずに開いたままになってしまう。そこで、
 *   - 操作（タップ・キー入力・スクロール）が profile.residentsLockMinutes 分続けて無い
 *   - アプリ・タブがバックグラウンドに回った（画面ロック・他アプリへの切替）
 * のどちらかが起きたら、その場でresidentsUnlockedをfalseへ戻す。次に
 * 町民管理を開くときはPINの再入力を求める（ResidentsPinGate側の分岐）。
 * 無操作の時間そのものは設定画面で自分で選べる（既定2分、最大30分）。
 *
 * ページ単体ではなくルートレイアウトに常駐させる。町民管理を開いたまま
 * 他の画面へ移動して放置された場合も、離れている間にロックし直したいため。
 */
export function ResidentsAutoLock() {
  const residentsUnlocked = useAppStore((s) => s.residentsUnlocked);
  // 保存済みprofileにこの項目が無い場合（フィールド追加前からのデータ）でもNaNにならないよう既定値を敷く
  const residentsLockMinutes = useAppStore((s) => s.profile.residentsLockMinutes) ?? 2;

  useEffect(() => {
    if (!residentsUnlocked) return;

    let idleTimer: number | null = null;
    const idleLockMs = residentsLockMinutes * 60_000;

    const lock = (reason: "idle" | "background") => {
      if (!useAppStore.getState().residentsUnlocked) return;
      useAppStore.getState().lockResidents();
      if (reason === "idle") {
        showToast(`操作が無いため、町民管理のロックを解除し直してください（${residentsLockMinutes}分操作なしで自動ロック）`);
      }
    };

    const resetIdleTimer = () => {
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => lock("idle"), idleLockMs);
    };

    // タップ・キー入力・スクロールのどれかがあれば「操作あり」とみなす
    const activityEvents = ["pointerdown", "keydown", "touchstart", "scroll"] as const;
    for (const evt of activityEvents) {
      document.addEventListener(evt, resetIdleTimer, { passive: true });
    }

    /*
     * バックグラウンドに回った時点で即ロックする。操作の有無を待たない。
     * 画面ロック・アプリ切替はvisibilitychangeで拾えるが、Windowの
     * フォーカス喪失（別ウィンドウへの切替）はblurでしか拾えない端末があるため両方見る。
     */
    const onHide = () => lock("background");
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") onHide();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("blur", onHide);

    resetIdleTimer();

    return () => {
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      for (const evt of activityEvents) {
        document.removeEventListener(evt, resetIdleTimer);
      }
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("blur", onHide);
    };
  }, [residentsUnlocked, residentsLockMinutes]);

  return null;
}
