"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Lock, ShieldCheck } from "lucide-react";
import { useAppStore } from "@/store/appStore";
import { showToast } from "@/lib/notReady";
import { MockDataNotice } from "@/components/MockDataNotice";

function isFourDigits(value: string): boolean {
  return /^\d{4}$/.test(value);
}

function PinInput({
  value,
  onChange,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  autoFocus?: boolean;
}) {
  return (
    <input
      autoFocus={autoFocus}
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 4))}
      inputMode="numeric"
      maxLength={4}
      placeholder="0000"
      className="h-16 w-full rounded-input border border-line-strong bg-white text-center text-3xl font-bold tracking-[0.5em] outline-none focus:ring-2 focus:ring-primary-blue"
    />
  );
}

type Mode = "verify" | "setup" | "forgotConfirm" | "forgotReset";

/**
 * 町民管理（/residents）の手前に置く4桁PINの関門。
 *
 * 氏名・住所・支持見込みという特に機微な個人情報を扱う画面のため、
 * アプリ本体へのログインとは別にもう一段の確認を挟む。「ログインセッション中は
 * 最初の1回だけ」でよい方針なので、通過状態（residentsUnlocked）はログアウトまで覚えておく。
 */
export function ResidentsPinGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const residentsPin = useAppStore((s) => s.residentsPin);
  const residentsUnlocked = useAppStore((s) => s.residentsUnlocked);
  const setResidentsPin = useAppStore((s) => s.setResidentsPin);
  const unlockResidents = useAppStore((s) => s.unlockResidents);
  const resetResidentsPin = useAppStore((s) => s.resetResidentsPin);
  const authEmail = useAppStore((s) => s.authEmail);
  // 保存済みprofileにこの項目が無い場合（フィールド追加前からのデータ）でもundefinedにならないよう既定値を敷く
  const residentsLockMinutes = useAppStore((s) => s.profile.residentsLockMinutes) ?? 2;

  const [mode, setMode] = useState<Mode>(residentsPin ? "verify" : "setup");
  const [pin, setPin] = useState("");
  const [pinConfirm, setPinConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);

  /*
   * このコンポーネントはresidentsUnlocked中もアンマウントされず、childrenを
   * 返すだけになる（PIN画面のUI状態を保ったまま裏で待機する形）。そのため
   * modeをマウント時の初期値のまま放置すると、離席自動ロックで再びロックが
   * 掛かったときに「設定してください」画面（初回のmode）が再び出てしまう。
   * ロックが掛かった瞬間に、そのときのPIN有無からmodeを作り直す。
   */
  const [wasUnlocked, setWasUnlocked] = useState(residentsUnlocked);
  if (residentsUnlocked !== wasUnlocked) {
    setWasUnlocked(residentsUnlocked);
    if (!residentsUnlocked) {
      setMode(residentsPin ? "verify" : "setup");
      setPin("");
      setPinConfirm("");
      setError(null);
    }
  }

  if (residentsUnlocked) return <>{children}</>;

  function submitSetup() {
    if (!isFourDigits(pin)) {
      setError("4桁の数字を入力してください");
      return;
    }
    if (pin !== pinConfirm) {
      setError("確認用のPINが一致しません");
      return;
    }
    setResidentsPin(pin);
  }

  function submitVerify() {
    if (!isFourDigits(pin)) {
      setError("4桁の数字を入力してください");
      return;
    }
    if (!unlockResidents(pin)) {
      setError("PINが違います");
      setPin("");
      return;
    }
  }

  function submitForgotReset() {
    if (!isFourDigits(pin)) {
      setError("4桁の数字を入力してください");
      return;
    }
    if (pin !== pinConfirm) {
      setError("確認用のPINが一致しません");
      return;
    }
    resetResidentsPin(pin);
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 app-header px-2 text-white">
        <button onClick={() => router.push("/")} aria-label="戻る" className="rounded-full p-2">
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-lg font-bold">町民管理</h1>
      </header>

      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-accent-teal/12 text-accent-teal">
          {mode === "setup" || mode === "forgotReset" ? <ShieldCheck size={28} /> : <Lock size={28} />}
        </span>

        {mode === "verify" && (
          <div className="flex w-full max-w-xs flex-col items-center gap-3 text-center">
            <p className="font-bold">4桁のPINを入力してください</p>
            <p className="text-sm text-text-secondary">
              住民の氏名・住所を扱う画面のため、もう一段確認しています。{residentsLockMinutes}
              分操作が無い、または他の画面・アプリに切り替えると自動的にロックされます。
            </p>
            <PinInput
              value={pin}
              autoFocus
              onChange={(v) => {
                setPin(v);
                setError(null);
              }}
            />
            {error && <p className="text-sm font-bold text-error">{error}</p>}
            <button
              onClick={submitVerify}
              disabled={!isFourDigits(pin)}
              className="h-tap-target w-full rounded-input border border-blue-dark bg-primary-blue font-bold text-white disabled:border-line-strong disabled:bg-line-strong"
            >
              確認する
            </button>
            <button
              onClick={() => {
                setMode("forgotConfirm");
                setPin("");
                setError(null);
              }}
              className="text-sm font-semibold text-primary-blue"
            >
              PINを忘れた場合
            </button>
          </div>
        )}

        {mode === "setup" && (
          <div className="flex w-full max-w-xs flex-col items-center gap-3 text-center">
            <p className="font-bold">町民管理用の4桁PINを設定してください</p>
            <p className="text-sm text-text-secondary">
              次回以降、このログイン中は入力不要になります。ログアウトすると次回また確認します。
              また、{residentsLockMinutes}分操作が無い、または他の画面・アプリに切り替えると自動的にロックされます。
            </p>
            <PinInput
              value={pin}
              autoFocus
              onChange={(v) => {
                setPin(v);
                setError(null);
              }}
            />
            <PinInput
              value={pinConfirm}
              onChange={(v) => {
                setPinConfirm(v);
                setError(null);
              }}
            />
            {error && <p className="text-sm font-bold text-error">{error}</p>}
            <button
              onClick={submitSetup}
              disabled={!isFourDigits(pin) || !isFourDigits(pinConfirm)}
              className="h-tap-target w-full rounded-input border border-blue-dark bg-primary-blue font-bold text-white disabled:border-line-strong disabled:bg-line-strong"
            >
              設定する
            </button>
          </div>
        )}

        {mode === "forgotConfirm" && (
          <div className="flex w-full max-w-xs flex-col items-center gap-3 text-center">
            <p className="font-bold">PINの再設定</p>
            <p className="text-sm leading-relaxed text-text-secondary">
              登録済みのメールアドレス宛に確認コードを送信します。
            </p>
            <p className="w-full rounded-input border border-line-strong bg-white px-3 py-2.5 font-semibold">
              {authEmail ?? "登録済みのメールアドレス"}
            </p>
            <button
              onClick={() => {
                showToast(`${authEmail ?? "登録済みのメールアドレス"}へ確認コードを送信しました`);
                setMode("forgotReset");
                setError(null);
              }}
              className="h-tap-target w-full rounded-input border border-blue-dark bg-primary-blue font-bold text-white"
            >
              確認コードを送信する
            </button>
            <button onClick={() => setMode("verify")} className="text-sm font-semibold text-text-secondary">
              戻る
            </button>
          </div>
        )}

        {mode === "forgotReset" && (
          <div className="flex w-full max-w-xs flex-col items-center gap-3 text-center">
            <p className="font-bold">新しいPINを設定してください</p>
            <MockDataNotice>
              モックのため実際のメール送信・確認コードの入力は行いません。このまま新しいPINを設定できます。
            </MockDataNotice>
            <PinInput
              value={pin}
              autoFocus
              onChange={(v) => {
                setPin(v);
                setError(null);
              }}
            />
            <PinInput
              value={pinConfirm}
              onChange={(v) => {
                setPinConfirm(v);
                setError(null);
              }}
            />
            {error && <p className="text-sm font-bold text-error">{error}</p>}
            <button
              onClick={submitForgotReset}
              disabled={!isFourDigits(pin) || !isFourDigits(pinConfirm)}
              className="h-tap-target w-full rounded-input border border-blue-dark bg-primary-blue font-bold text-white disabled:border-line-strong disabled:bg-line-strong"
            >
              設定する
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
