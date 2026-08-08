"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Mic, Camera, Loader2 } from "lucide-react";
import { SuspenseBoundary } from "@/components/SuspenseBoundary";
import { AiDisclosureBanner } from "@/components/AiDisclosureBanner";
import { MockDataNotice } from "@/components/MockDataNotice";
import { useAppStore } from "@/store/appStore";
import { classify } from "@/lib/aiClassificationService";
import { recordCategoryLabels, type RecordCategory } from "@/types/models";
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

const allCategories: RecordCategory[] = ["consultation", "person", "question", "expense", "todo", "schedule"];

type Step = "voice" | "text" | "photo" | "classification";

function RecordFlowInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const addRecord = useAppStore((s) => s.addRecord);

  const initialMode = searchParams.get("mode");
  const [step, setStep] = useState<Step>(
    initialMode === "voice" ? "voice" : initialMode === "photo" ? "photo" : "text"
  );
  const [content, setContent] = useState("");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<RecordCategory>>(new Set());
  const [confidence, setConfidence] = useState<number | undefined>(undefined);
  // 「誰の相談か」。人物詳細の「関連する相談」に出るようにするため、記録するその場で選ぶ
  const [relatedPersonId, setRelatedPersonId] = useState<string | null>(null);

  function proceedToClassification(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    const result = classify(trimmed);
    setContent(trimmed);
    setSelected(new Set(result.categories));
    setConfidence(result.confidence);
    setStep("classification");
  }

  function save() {
    if (selected.size === 0) return;
    addRecord({
      content,
      categories: [...selected],
      aiConfidence: confidence,
      photoUrl: photoUrl ?? undefined,
      relatedPersonId: relatedPersonId ?? undefined,
    });
    router.push("/");
    showToast("できました！記録を保存しました。");
  }

  const title =
    step === "voice" ? "音声メモ" : step === "text" ? "文字で入力" : step === "photo" ? "写真を撮る" : "分類を確認";

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 bg-gradient-primary px-2 text-white">
        <button onClick={() => router.push("/")} aria-label="戻る" className="rounded-full p-2">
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
          selected={selected}
          onToggle={(cat) =>
            setSelected((prev) => {
              const next = new Set(prev);
              if (next.has(cat)) next.delete(cat);
              else next.add(cat);
              return next;
            })
          }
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
          <Loader2 size={32} className="animate-spin text-brand-green" />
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
              recording ? "scale-110 bg-error" : "bg-brand-green"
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
     * 記録は localStorage に永続化されるようになったため、撮った写真をそのまま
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
          <Loader2 size={32} className="animate-spin text-brand-green" />
          <p className="text-lg font-bold">内容を読み取っています…</p>
        </>
      ) : (
        <>
          <div className="flex h-40 w-40 items-center justify-center rounded-card border border-text-secondary bg-neutral-gray">
            <Camera size={56} className="text-text-secondary" />
          </div>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex h-tap-target w-60 items-center justify-center gap-2 rounded-input bg-brand-green font-bold text-white"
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
        className="w-full flex-1 rounded-input border border-neutral-gray bg-white p-3 text-base outline-none focus:ring-2 focus:ring-brand-green"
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
        className="mt-3 h-tap-target rounded-input bg-brand-green font-bold text-white disabled:opacity-40"
      >
        次へ
      </button>
    </div>
  );
}

function ClassificationStep({
  content,
  photoUrl,
  selected,
  onToggle,
  onSave,
  relatedPersonId,
  onSelectPerson,
}: {
  content: string;
  photoUrl: string | null;
  selected: Set<RecordCategory>;
  onToggle: (cat: RecordCategory) => void;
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
      <p className="mb-3 mt-4 font-bold">AIが提案するカテゴリ（タップで変更できます）</p>
      {/* カテゴリは6種。広い画面では3列にして、1ボタンが間延びしないようにする */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {allCategories.map((cat) => {
          const isSelected = selected.has(cat);
          return (
            <button
              key={cat}
              onClick={() => onToggle(cat)}
              className={`rounded-input border-2 py-4 text-center font-bold ${
                isSelected ? "border-brand-green bg-brand-green text-white" : "border-text-secondary bg-white text-text-primary"
              }`}
            >
              {recordCategoryLabels[cat]}
            </button>
          );
        })}
      </div>

      <div className="mt-4">
        <PersonPicker selectedId={relatedPersonId} onSelect={onSelectPerson} />
      </div>

      <div className="flex-1" />
      <button
        onClick={onSave}
        disabled={selected.size === 0}
        className="mt-4 h-tap-target rounded-input bg-brand-green font-bold text-white disabled:opacity-40"
      >
        この内容で保存する
      </button>
    </div>
  );
}

export default function RecordPage() {
  return (
    <SuspenseBoundary>
      <RecordFlowInner />
    </SuspenseBoundary>
  );
}
