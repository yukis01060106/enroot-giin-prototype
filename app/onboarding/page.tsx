"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Camera, Trash2 } from "lucide-react";
import { useAppStore } from "@/store/appStore";
import { showToast } from "@/lib/notReady";
import { fileToProfilePhotoDataUrl } from "@/lib/profilePhoto";
import { defaultProfile, parseTermYears } from "@/types/models";

/**
 * 初回ログイン後に最初に出る初期設定画面。
 *
 * 以前はAI秘書「藤堂美咲」がチャット形式で名前・敬称を聞き、記録のお試しまで
 * 案内していたが、初回に必要なのは登録であって会話ではないため1画面のフォームに
 * 置き換えた。ここで入れる内容は後から「設定 > プロフィール編集」で変更できる。
 */

const honorifics = ["先生", "さん"] as const;

/**
 * 保存済みのプロフィールから初期値を作る。
 *
 * defaultProfile はデモ用に「山田太郎」「大牟田市議会」「3年目」というサンプルを
 * 持っている。/login から入った初回ユーザーは startNewAccount() を通らないため
 * プロフィールがこのサンプルのままで、素直に初期値にすると他人の名前が入った
 * 初期設定画面になる。そのまま保存されると以後ずっと「山田太郎先生」と呼ばれる
 * ので、サンプルと同じ値なら「未入力」として扱う。
 *
 * アカウント作成から来た場合は startNewAccount() が displayName に実際の姓名を
 * 入れているため、この判定を素通りして初期値として出る。
 *
 * firstTime のときだけ効かせるのは、設定を終えた人がこのURLを直接開いたときに
 * 本物の値を消さないため。たまたまサンプルと同じ議会に居る議員の議会名を
 * 空にして見せ、そのまま保存させてしまう。
 */
function initialValue(current: string, sample: string, firstTime: boolean): string {
  return firstTime && current === sample ? "" : current;
}

export default function OnboardingPage() {
  const router = useRouter();
  const profile = useAppStore((s) => s.profile);
  const updateProfile = useAppStore((s) => s.updateProfile);
  const completeOnboarding = useAppStore((s) => s.completeOnboarding);
  const onboardingComplete = useAppStore((s) => s.onboardingComplete);

  // 初回かどうかは初期値の決め方にしか使わない。マウント後に完了させても
  // 入力中のフォームが作り直されないよう、最初の値で固定する。
  const [firstTime] = useState(() => !onboardingComplete);

  const [name, setName] = useState(() => initialValue(profile.displayName, defaultProfile.displayName, firstTime));
  const [honorific, setHonorific] = useState<string>(profile.honorific || defaultProfile.honorific);
  const [council, setCouncil] = useState(() =>
    initialValue(profile.councilName, defaultProfile.councilName, firstTime)
  );
  // 任意項目なので空欄を保てるよう、数値ではなく入力欄の文字列そのままで持つ
  const [termYears, setTermYears] = useState(() =>
    firstTime && profile.termYears === defaultProfile.termYears ? "" : String(profile.termYears ?? "")
  );
  const [photo, setPhoto] = useState(profile.avatarPhotoUrl);

  const photoInputRef = useRef<HTMLInputElement>(null);

  const canStart = name.trim() !== "" && honorific !== "" && council.trim() !== "";

  async function onPhotoSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      // 生の data URL を入れるとスマホの写真1枚で localStorage の上限に届く。
      // プロフィール編集と同じ縮小処理を通す。
      setPhoto(await fileToProfilePhotoDataUrl(file));
    } catch {
      showToast("この画像は読み込めませんでした");
    } finally {
      // 同じファイルを選び直したときにもchangeが発火するようにクリアする
      e.target.value = "";
    }
  }

  function start() {
    if (!canStart) return;
    updateProfile((p) => ({
      ...p,
      displayName: name.trim(),
      honorific,
      councilName: council.trim(),
      termYears: parseTermYears(termYears),
      avatarPhotoUrl: photo,
    }));
    completeOnboarding();
    /*
     * 行き先は "/"。初回は (tabs) レイアウトが hasOpenedHome を見て
     * /secretary へ振り替えるので、実際には秘書タブに着地する。
     */
    router.replace("/");
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center app-header px-4 text-white">
        <h1 className="text-lg font-bold">初期設定</h1>
      </header>

      <div className="content-form flex-1 overflow-y-auto p-4">
        <p className="text-sm leading-relaxed text-text-secondary">
          はじめに、あなたの情報を登録してください。あとから「設定 &gt; プロフィール編集」で変更できます。
        </p>

        <p className="mb-2 mt-6 font-bold">顔写真（任意）</p>
        <p className="mb-2 text-sm text-text-secondary">
          ねっこの会のデジタル会員証にも同じ写真が表示されます
        </p>
        <div className="flex items-center gap-4">
          <button
            onClick={() => photoInputRef.current?.click()}
            aria-label={photo ? "顔写真を変更" : "顔写真を追加"}
            className="relative h-24 w-24 shrink-0 overflow-hidden rounded-card border border-line-strong bg-white shadow-card"
          >
            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              onChange={onPhotoSelected}
              className="hidden"
            />
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt="" className="h-full w-full object-cover" />
            ) : (
              <span className="flex h-full w-full flex-col items-center justify-center gap-1 text-text-secondary">
                <Camera size={26} />
                <span className="text-[10px] font-semibold">写真を追加</span>
              </span>
            )}
            <span className="absolute bottom-1 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-white text-primary-blue shadow-card">
              <Camera size={13} />
            </span>
          </button>

          {photo && (
            <button
              onClick={() => setPhoto(undefined)}
              className="flex h-tap-target items-center gap-1.5 rounded-input border border-line-strong px-3 text-sm text-text-secondary"
            >
              <Trash2 size={16} />
              削除する
            </button>
          )}
        </div>

        <label htmlFor="onboarding-name" className="mb-2 mt-6 block font-bold">
          名前
        </label>
        <input
          id="onboarding-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="例）山田太郎"
          className="h-tap-target w-full rounded-input border border-line-strong bg-white px-3 outline-none focus:ring-2 focus:ring-primary-blue"
        />

        <p className="mb-2 mt-4 font-bold">お呼びする際の敬称</p>
        <div className="flex gap-3">
          {honorifics.map((h) => {
            const selected = honorific === h;
            return (
              <button
                key={h}
                onClick={() => setHonorific(h)}
                aria-pressed={selected}
                className={`h-tap-target flex-1 rounded-input border text-base transition-colors ${
                  selected
                    ? "border-primary-blue bg-blue-weak font-bold text-primary-blue"
                    : "border-line-strong bg-white text-text-primary"
                }`}
              >
                {h}
              </button>
            );
          })}
        </div>

        <label htmlFor="onboarding-council" className="mb-2 mt-4 block font-bold">
          議会名
        </label>
        <input
          id="onboarding-council"
          value={council}
          onChange={(e) => setCouncil(e.target.value)}
          placeholder="例）大牟田市議会"
          className="h-tap-target w-full rounded-input border border-line-strong bg-white px-3 outline-none focus:ring-2 focus:ring-primary-blue"
        />

        <label htmlFor="onboarding-term-years" className="mb-2 mt-4 block font-bold">
          議員歴（任意）
        </label>
        <div className="flex items-center gap-2">
          <input
            id="onboarding-term-years"
            type="number"
            inputMode="numeric"
            min={0}
            value={termYears}
            onChange={(e) => setTermYears(e.target.value)}
            placeholder="例）3"
            className="h-tap-target w-24 rounded-input border border-line-strong bg-white px-3 outline-none focus:ring-2 focus:ring-primary-blue"
          />
          <span>年目</span>
          {termYears !== "" && (
            <button
              onClick={() => setTermYears("")}
              className="h-tap-target shrink-0 rounded-input border border-line-strong px-3 text-sm text-text-secondary"
            >
              クリア
            </button>
          )}
        </div>

        <button
          onClick={start}
          disabled={!canStart}
          className="mt-6 h-tap-target w-full rounded-input bg-primary-blue font-bold text-white disabled:opacity-40"
        >
          はじめる
        </button>
      </div>
    </div>
  );
}
