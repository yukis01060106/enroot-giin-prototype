"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ArrowLeft, Camera, MinusCircle, PlusCircle, Trash2 } from "lucide-react";
import { useAppStore } from "@/store/appStore";
import { showToast } from "@/lib/notReady";
import { fileToProfilePhotoDataUrl } from "@/lib/profilePhoto";
import { resolveMunicipality } from "@/lib/postingAiService";
import { genders, genderLabels, type Gender } from "@/types/models";

export default function ProfileEditPage() {
  const router = useRouter();
  const profile = useAppStore((s) => s.profile);
  const updateProfile = useAppStore((s) => s.updateProfile);

  const [name, setName] = useState(profile.displayName);
  const [council, setCouncil] = useState(profile.councilName);
  const [termYears, setTermYears] = useState(profile.termYears);
  const [municipality, setMunicipality] = useState(profile.municipality ?? "");
  const [publicNoticeDay, setPublicNoticeDay] = useState(profile.publicNoticeDay ?? "");
  const [electionDay, setElectionDay] = useState(profile.electionDay ?? "");
  const [birthday, setBirthday] = useState(profile.birthday ?? "");
  const [gender, setGender] = useState<Gender | "">(profile.gender ?? "");
  const [photo, setPhoto] = useState(profile.avatarPhotoUrl);

  const photoInputRef = useRef<HTMLInputElement>(null);

  const canSave = name.trim() !== "" && council.trim() !== "";

  /*
   * 写真は選んだ時点ではまだstateに置くだけで、保存するのは下の「保存する」を
   * 押したとき。他の項目と保存タイミングが違うと「写真だけ勝手に確定した」ように
   * 見えるため揃える（会員証側のサムネイルはタップ即保存のままでよい。あちらは
   * 保存ボタンを持たない画面なので、そこで揃える相手がいない）。
   */
  async function onPhotoSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setPhoto(await fileToProfilePhotoDataUrl(file));
    } catch {
      showToast("この画像は読み込めませんでした");
    } finally {
      // 同じファイルを選び直したときにもchangeが発火するようにクリアする
      e.target.value = "";
    }
  }

  function save() {
    updateProfile((p) => ({
      ...p,
      displayName: name.trim(),
      councilName: council.trim(),
      termYears,
      municipality: municipality.trim() || undefined,
      publicNoticeDay: publicNoticeDay || undefined,
      electionDay: electionDay || undefined,
      birthday: birthday || undefined,
      gender: gender || undefined,
      avatarPhotoUrl: photo,
    }));
    router.push("/settings");
    showToast("プロフィールを更新しました");
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 bg-gradient-primary px-2 text-white">
        <button onClick={() => router.push("/settings")} aria-label="戻る" className="rounded-full p-2">
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-lg font-bold">プロフィール編集</h1>
      </header>

      <div className="content-form flex-1 overflow-y-auto p-4">
        <p className="mb-2 font-bold">顔写真</p>
        <p className="mb-2 text-sm text-text-secondary">
          ねっこの会のデジタル会員証にも同じ写真が表示されます
        </p>
        <div className="flex items-center gap-4">
          <button
            onClick={() => photoInputRef.current?.click()}
            aria-label={photo ? "顔写真を変更" : "顔写真を追加"}
            className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl border border-neutral-gray bg-white shadow-card"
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
            <span className="absolute bottom-1 right-1 flex h-6 w-6 items-center justify-center rounded-full bg-white text-brand-green shadow-card">
              <Camera size={13} />
            </span>
          </button>

          {photo && (
            <button
              onClick={() => setPhoto(undefined)}
              className="flex h-tap-target items-center gap-1.5 rounded-input border border-neutral-gray px-3 text-sm text-text-secondary"
            >
              <Trash2 size={16} />
              削除する
            </button>
          )}
        </div>

        <p className="mb-2 mt-6 font-bold">名前</p>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="h-tap-target w-full rounded-input border border-neutral-gray bg-white px-3 outline-none focus:ring-2 focus:ring-brand-green"
        />

        <p className="mb-2 mt-4 font-bold">議会名</p>
        <input
          value={council}
          onChange={(e) => setCouncil(e.target.value)}
          className="h-tap-target w-full rounded-input border border-neutral-gray bg-white px-3 outline-none focus:ring-2 focus:ring-brand-green"
        />

        <p className="mb-2 mt-4 font-bold">議員歴</p>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setTermYears((y) => Math.max(0, y - 1))}
            disabled={termYears <= 0}
            aria-label="減らす"
            className="text-primary-blue disabled:opacity-30"
          >
            <MinusCircle size={28} />
          </button>
          <span>{termYears}年目</span>
          <button onClick={() => setTermYears((y) => y + 1)} aria-label="増やす" className="text-primary-blue">
            <PlusCircle size={28} />
          </button>
        </div>

        <p className="mb-1 mt-4 font-bold">誕生日（任意）</p>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={birthday}
            onChange={(e) => setBirthday(e.target.value)}
            className="h-tap-target flex-1 rounded-input border border-neutral-gray bg-white px-3 outline-none focus:ring-2 focus:ring-brand-green"
          />
          {birthday && (
            <button
              onClick={() => setBirthday("")}
              className="h-tap-target shrink-0 rounded-input border border-neutral-gray px-3 text-sm text-text-secondary"
            >
              クリア
            </button>
          )}
        </div>

        <p className="mb-2 mt-4 font-bold">性別（任意）</p>
        {/* 選択肢が4つあり、シニア配慮のタップターゲット(60px)を確保すると
            縦1列では画面を占有しすぎるため2列に並べる。 */}
        <div className="grid grid-cols-2 gap-2">
          {genders.map((g) => {
            const selected = gender === g;
            return (
              <button
                key={g}
                onClick={() => setGender(selected ? "" : g)}
                aria-pressed={selected}
                className={`h-tap-target rounded-input border text-base transition-colors ${
                  selected
                    ? "border-brand-green bg-brand-green/12 font-bold text-brand-green"
                    : "border-neutral-gray bg-white text-text-primary"
                }`}
              >
                {genderLabels[g]}
              </button>
            );
          })}
        </div>

        <p className="mb-1 mt-4 font-bold">自治体名（任意）</p>
        <p className="mb-2 text-sm text-text-secondary">
          SNS投稿のハッシュタグ提案に使います。未入力の場合は議会名から推定します（例「大牟田市議会」→「大牟田市」）
        </p>
        <input
          value={municipality}
          onChange={(e) => setMunicipality(e.target.value)}
          placeholder={resolveMunicipality({ councilName: council }) ?? "例）大牟田市"}
          className="h-tap-target w-full rounded-input border border-neutral-gray bg-white px-3 outline-none focus:ring-2 focus:ring-brand-green"
        />

        <p className="mb-1 mt-4 font-bold">公示日・告示日（任意）</p>
        <p className="mb-2 text-sm text-text-secondary">
          公示日から投票日前日までは、投稿画面に選挙運動期間中である旨の注意を表示します（この期間の投稿自体は制限しません）
        </p>
        <div className="flex items-center gap-2">
          <input
            type="date"
            aria-label="公示日・告示日"
            value={publicNoticeDay}
            onChange={(e) => setPublicNoticeDay(e.target.value)}
            className="h-tap-target flex-1 rounded-input border border-neutral-gray bg-white px-3 outline-none focus:ring-2 focus:ring-brand-green"
          />
          {publicNoticeDay && (
            <button
              onClick={() => setPublicNoticeDay("")}
              className="h-tap-target shrink-0 rounded-input border border-neutral-gray px-3 text-sm text-text-secondary"
            >
              クリア
            </button>
          )}
        </div>

        <p className="mb-1 mt-4 font-bold">投票日（任意）</p>
        <p className="mb-2 text-sm text-text-secondary">
          設定すると、当日はSNS投稿をブロックします（公職選挙法は投票日当日の選挙運動を禁止しています）
        </p>
        <div className="flex items-center gap-2">
          <input
            type="date"
            aria-label="投票日"
            value={electionDay}
            onChange={(e) => setElectionDay(e.target.value)}
            className="h-tap-target flex-1 rounded-input border border-neutral-gray bg-white px-3 outline-none focus:ring-2 focus:ring-brand-green"
          />
          {electionDay && (
            <button
              onClick={() => setElectionDay("")}
              className="h-tap-target shrink-0 rounded-input border border-neutral-gray px-3 text-sm text-text-secondary"
            >
              クリア
            </button>
          )}
        </div>

        <button
          onClick={save}
          disabled={!canSave}
          className="mt-6 h-tap-target w-full rounded-input bg-brand-green font-bold text-white disabled:opacity-40"
        >
          保存する
        </button>
      </div>
    </div>
  );
}
