"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Mic, Camera, Loader2 } from "lucide-react";
import { SuspenseBoundary } from "@/components/SuspenseBoundary";
import { AiDisclosureBanner } from "@/components/AiDisclosureBanner";
import { MockDataNotice } from "@/components/MockDataNotice";
import { useAppStore } from "@/store/appStore";
import { classify } from "@/lib/aiClassificationService";
import {
  memoLinkTargetLabels,
  gikaiMemoLinkTargets,
  memoLinkTopLevelGroups,
  type MemoLinkTarget,
  type MemoLinkTopLevelKey,
} from "@/types/models";
import { useMemoLinkTargetsToggle } from "@/lib/useMemoLinkTargetsToggle";
import { showToast } from "@/lib/notReady";
import { fileToDownscaledDataUrl, DOCUMENT_PHOTO_OPTIONS } from "@/lib/imageDataUrl";
import { PersonPicker } from "@/components/contacts/PersonPicker";

const mockTranscripts = [
  "本町一丁目の道路に陥没があるとの相談を受けた。道路課に連絡が必要。",
  "来週の一般質問で、子育て支援の拡充について取り上げたい。",
  "商工会議所の懇談会で、青年部の佐藤さんと名刺交換した。",
];

const mockPhotoCaptions = [
  "町内会の掲示板。イベント告知のポスターが破損していた。",
  "陥没している歩道の様子。応急処置が必要そう。",
  "懇談会の会場の様子。",
];

type Step = "voice" | "text" | "photo" | "classification";

/**
 * 文字で書く・音声で記録・写真で記録、どの入口から来ても同じ流れで
 * メモを作る（旧/recordを統合）。最後に必ず分類確認画面で「どこに紐づけるか」
 * （メモ／カレンダー／Todo／議会準備の3種類／住民相談）を選ぶ（複数選択可）。
 */
function CaptureFlowInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const addMemo = useAppStore((s) => s.addMemo);

  const initialMode = searchParams.get("mode");
  /** /council-prep/consultations の「相談を追加」等、あらかじめ紐づけ先が決まっている場合。 */
  const presetTarget = searchParams.get("preset") === "consultation" ? "consultation" : null;
  const [step, setStep] = useState<Step>(
    initialMode === "voice" ? "voice" : initialMode === "photo" ? "photo" : "text"
  );
  const [content, setContent] = useState("");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const { linkTargets, setLinkTargets, gikaiActive, toggleTopLevel, toggleGikaiSub } = useMemoLinkTargetsToggle();
  const [confidence, setConfidence] = useState<number | undefined>(undefined);
  // 「住民相談の相手」。人物詳細の「関連する相談」に出るようにするため、記録するその場で選ぶ
  const [relatedPersonId, setRelatedPersonId] = useState<string | null>(null);

  function proceedToClassification(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    setContent(trimmed);
    if (presetTarget) {
      setLinkTargets(new Set([presetTarget]));
      setConfidence(undefined);
    } else {
      const result = classify(trimmed);
      setLinkTargets(new Set(result.linkTargets));
      setConfidence(result.confidence);
    }
    setStep("classification");
  }

  function save() {
    const targets = [...linkTargets];
    addMemo({
      content,
      linkTargets: targets,
      aiConfidence: confidence,
      photoUrl: photoUrl ?? undefined,
      relatedPersonId: linkTargets.has("consultation") ? relatedPersonId ?? undefined : undefined,
    });
    router.push("/memo");
    showToast("できました！メモを保存しました。");
  }

  const title =
    step === "voice" ? "音声メモ" : step === "text" ? "文字で入力" : step === "photo" ? "写真を撮る" : "分類を確認";

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 app-header px-2 text-white">
        <button onClick={() => router.push("/memo")} aria-label="戻る" className="rounded-full p-2">
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-lg font-bold">{title}</h1>
      </header>

      {step === "voice" && <VoiceStep onTranscribed={(text) => { setStep("text"); setContent(text); }} />}
      {step === "photo" && (
        <PhotoStep
          onCaptured={(url, caption) => {
            setPhotoUrl(url);
            setStep("text");
            setContent(caption);
          }}
        />
      )}
      {step === "text" && <TextStep initial={content} onNext={proceedToClassification} />}
      {step === "classification" && (
        <ClassificationStep
          content={content}
          photoUrl={photoUrl}
          linkTargets={linkTargets}
          gikaiActive={gikaiActive}
          onToggleTopLevel={toggleTopLevel}
          onToggleGikaiSub={toggleGikaiSub}
          onSave={save}
          relatedPersonId={relatedPersonId}
          onSelectPerson={setRelatedPersonId}
        />
      )}
    </div>
  );
}

function VoiceStep({ onTranscribed }: { onTranscribed: (text: string) => void }) {
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, []);

  function start() {
    setRecording(true);
    setElapsed(0);
    timerRef.current = window.setInterval(() => setElapsed((e) => e + 1), 1000);
  }

  async function stop() {
    if (!recording) return;
    setRecording(false);
    if (timerRef.current) window.clearInterval(timerRef.current);
    setTranscribing(true);
    await new Promise((r) => setTimeout(r, 1200));
    const transcript = mockTranscripts[Math.floor(Math.random() * mockTranscripts.length)];
    onTranscribed(transcript);
  }

  function toggle() {
    if (recording) stop();
    else start();
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 p-6">
      {/*
        録音UIは作り込まれている一方、文字起こしは固定文からの乱択で、話した
        内容とは無関係。注記が無いと本当に認識されたように見えるため、
        名刺スキャンと同じ形式で先に断っておく。
      */}
      <MockDataNotice>
        音声認識は未接続です。録音を終えると、話した内容とは関係のないサンプルの文章が入ります。
      </MockDataNotice>
      {transcribing ? (
        <>
          <Loader2 size={32} className="animate-spin text-primary-blue" />
          <p className="text-lg font-bold">文字に変換しています…</p>
        </>
      ) : (
        <>
          <p className="text-lg text-text-secondary">
            {recording ? "録音中です。もう一度タップすると終了します" : "ボタンをタップして録音を開始してください"}
          </p>
          <button
            onClick={toggle}
            className={`flex h-32 w-32 items-center justify-center rounded-full transition-transform ${
              recording ? "scale-110 bg-error" : "bg-primary-blue"
            }`}
          >
            <Mic size={56} className="text-white" />
          </button>
          <p className="text-text-secondary">{recording ? `録音中… ${elapsed}秒` : "タップで録音開始"}</p>
        </>
      )}
    </div>
  );
}

function PhotoStep({ onCaptured }: { onCaptured: (photoUrl: string, caption: string) => void }) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [processing, setProcessing] = useState(false);

  async function onFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    /*
     * メモは localStorage に永続化されるため、撮った写真をそのまま
     * data URL 化すると1〜2枚で容量上限に達し、保存が丸ごと失敗する。
     * 後から金額や状況を目視で読み返せる程度（長辺1024px）まで縮めて持つ。
     */
    let dataUrl: string;
    try {
      dataUrl = await fileToDownscaledDataUrl(file, DOCUMENT_PHOTO_OPTIONS);
    } catch {
      showToast("この画像は読み込めませんでした。別の写真をお試しください");
      return;
    } finally {
      // 同じファイルをもう一度選んでもchangeが発火するようにクリアする
      // （失敗した写真を撮り直さずに選び直したい場面で効く）。
      e.target.value = "";
    }
    setProcessing(true);
    // 写真そのものは実際に撮影/選択したものを使う。内容の説明文（キャプション）だけモック。
    await new Promise((r) => setTimeout(r, 1200));
    const caption = mockPhotoCaptions[Math.floor(Math.random() * mockPhotoCaptions.length)];
    setProcessing(false);
    onCaptured(dataUrl, caption);
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 p-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={onFileSelected}
        className="hidden"
      />
      {processing ? (
        <>
          <Loader2 size={32} className="animate-spin text-primary-blue" />
          <p className="text-lg font-bold">内容を読み取っています…</p>
        </>
      ) : (
        <>
          <div className="flex h-40 w-40 items-center justify-center rounded-card border border-text-secondary bg-neutral-gray">
            <Camera size={56} className="text-text-secondary" />
          </div>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex h-tap-target w-60 items-center justify-center gap-2 rounded-input bg-primary-blue font-bold text-white"
          >
            <Camera size={20} />
            撮影する
          </button>
        </>
      )}
    </div>
  );
}

function TextStep({ initial, onNext }: { initial: string; onNext: (text: string) => void }) {
  const [text, setText] = useState(initial);
  // 住民相談メモには健康・生活状況等の要配慮個人情報が含まれ得る。AIによる
  // 分類（この先のclassify()呼び出し）にかける前に、本人から同意を得ている
  // ことを明示的に確認させることで、同意なく第三者情報がAI処理へ渡ることを防ぐ。
  const [consentGiven, setConsentGiven] = useState(false);
  return (
    <div className="flex flex-1 flex-col p-4">
      <textarea
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={6}
        placeholder="今日あったことを書いてください"
        className="w-full flex-1 rounded-input border border-line-strong bg-white p-3 text-base outline-none focus:ring-2 focus:ring-primary-blue"
      />
      <label className="mt-3 flex items-start gap-2 text-sm leading-relaxed">
        <input
          type="checkbox"
          checked={consentGiven}
          onChange={(e) => setConsentGiven(e.target.checked)}
          className="mt-0.5 shrink-0"
        />
        第三者・住民の方の情報を含む場合、ご本人の同意を取得済みです
      </label>
      <button
        onClick={() => onNext(text)}
        disabled={!text.trim() || !consentGiven}
        className="mt-3 h-tap-target rounded-input bg-primary-blue font-bold text-white disabled:opacity-40"
      >
        次へ
      </button>
    </div>
  );
}

function ClassificationStep({
  content,
  photoUrl,
  linkTargets,
  gikaiActive,
  onToggleTopLevel,
  onToggleGikaiSub,
  onSave,
  relatedPersonId,
  onSelectPerson,
}: {
  content: string;
  photoUrl: string | null;
  linkTargets: Set<MemoLinkTarget>;
  gikaiActive: boolean;
  onToggleTopLevel: (key: MemoLinkTopLevelKey) => void;
  onToggleGikaiSub: (target: MemoLinkTarget) => void;
  onSave: () => void;
  relatedPersonId: string | null;
  onSelectPerson: (personId: string | null) => void;
}) {
  return (
    <div className="flex flex-1 flex-col p-4">
      {photoUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photoUrl} alt="" className="mb-3 h-40 w-full rounded-card object-cover shadow-card" />
      )}
      <div className="rounded-card bg-white p-3 shadow-card">{content}</div>
      <div className="mt-3">
        <AiDisclosureBanner />
      </div>
      <p className="mb-3 mt-4 font-bold">どこに紐づけますか？（複数選択できます）</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {memoLinkTopLevelGroups.map((t) => {
          const isSelected = t.key === "gikai" ? gikaiActive : linkTargets.has(t.key);
          return (
            <button
              key={t.key}
              onClick={() => onToggleTopLevel(t.key)}
              className={`rounded-input border-2 py-4 text-center font-bold ${
                isSelected ? "border-primary-blue bg-primary-blue text-white" : "border-text-secondary bg-white text-text-primary"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {gikaiActive && (
        <div className="mt-3">
          <p className="mb-2 text-sm font-semibold text-text-secondary">議会準備のどれに使いますか？（複数選択できます）</p>
          <div className="flex flex-col gap-2">
            {gikaiMemoLinkTargets.map((t) => {
              const isSelected = linkTargets.has(t);
              return (
                <button
                  key={t}
                  onClick={() => onToggleGikaiSub(t)}
                  className={`rounded-input border-2 px-3 py-2.5 text-left text-sm font-semibold ${
                    isSelected ? "border-primary-blue bg-blue-weak text-primary-blue" : "border-line-strong bg-white text-text-primary"
                  }`}
                >
                  {memoLinkTargetLabels[t].replace("議会準備・", "")}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {linkTargets.has("consultation") && (
        <div className="mt-4">
          <PersonPicker selectedId={relatedPersonId} onSelect={onSelectPerson} />
        </div>
      )}

      <div className="flex-1" />
      <button
        onClick={onSave}
        disabled={linkTargets.size === 0}
        className="mt-4 h-tap-target rounded-input bg-primary-blue font-bold text-white disabled:opacity-40"
      >
        この内容で保存する
      </button>
    </div>
  );
}

export default function MemoCapturePage() {
  return (
    <SuspenseBoundary>
      <CaptureFlowInner />
    </SuspenseBoundary>
  );
}
