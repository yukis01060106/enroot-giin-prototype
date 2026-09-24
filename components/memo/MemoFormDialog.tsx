"use client";

import { useState } from "react";
import Link from "next/link";
import { Dialog } from "@/components/ui/Dialog";
import { useAppStore } from "@/store/appStore";
import { toYmd } from "@/lib/formatDate";
import { useMemoLinkTargetsToggle } from "@/lib/useMemoLinkTargetsToggle";
import { PersonPicker } from "@/components/contacts/PersonPicker";
import {
  consultationStatusLabels,
  memoLinkTopLevelGroups,
  gikaiMemoLinkTargets,
  memoLinkTargetLabels,
  type MemoModel,
} from "@/types/models";

/**
 * メモの追加・編集ダイアログ。メモ一覧（/memo、既存メモをタップした場合）と
 * カレンダー（選んだ日の「メモを書く」から新規作成する場合）の両方が使う。
 *
 * /memoの「メモを残す」から新規に作る場合は、文字で書く・音声・写真いずれも
 * /memo/capture の分類確認ウィザードを通るため、ここは新規作成の入口にならない。
 * このダイアログはカレンダーからのクイック作成と、既存メモの編集（紐づけ先の
 * 変更も含む）のためのもの。紐づけ先は複数選択できる。
 *
 * 入力欄はToDoの「内容」と同じ6.5行にしてある。どちらも「その場で書き留めて
 * あとから読み返す文章」で、片方だけ狭いと同じ長さのメモが画面によって
 * 収まったり収まらなかったりする。
 */
export function MemoFormDialog({
  open,
  onOpenChange,
  editingMemo,
  defaultDate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingMemo?: MemoModel | null;
  /** 新規作成時の日付（YYYY-MM-DD）。省略すると今日。 */
  defaultDate?: string;
}) {
  const addMemo = useAppStore((s) => s.addMemo);
  const updateMemo = useAppStore((s) => s.updateMemo);
  const removeMemo = useAppStore((s) => s.removeMemo);
  const [content, setContent] = useState("");
  const [date, setDate] = useState(() => defaultDate ?? toYmd(new Date()));
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const { linkTargets, setLinkTargets, gikaiActive, toggleTopLevel, toggleGikaiSub } = useMemoLinkTargetsToggle();
  const [consultPersonId, setConsultPersonId] = useState<string | null>(null);

  const isEditing = !!editingMemo;

  /*
   * 開くたびに、追加なら空・編集なら現在値でフォームを初期化する
   * （このリポジトリで一貫して使っている「前回値との比較」パターン）。
   */
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setContent(editingMemo?.content ?? "");
      setDate(editingMemo?.date ?? defaultDate ?? toYmd(new Date()));
      setConfirmingDelete(false);
      setLinkTargets(
        editingMemo?.linkTargets && editingMemo.linkTargets.length > 0
          ? new Set(editingMemo.linkTargets)
          : new Set(["memo"])
      );
      setConsultPersonId(editingMemo?.relatedPersonId ?? null);
    }
  }

  function save() {
    const body = content.trim();
    if (!body) return;
    // 「メモ」だけ、または空の場合の正規化はstore側（normalizeMemoLinkTargets）に任せる。
    const targets = [...linkTargets];
    if (editingMemo) {
      updateMemo(editingMemo.id, {
        content: body,
        date,
        linkTargets: targets,
        relatedPersonId: linkTargets.has("consultation") ? consultPersonId : null,
      });
    } else {
      addMemo({
        content: body,
        date,
        linkTargets: targets,
        relatedPersonId: linkTargets.has("consultation") && consultPersonId ? consultPersonId : undefined,
      });
    }
    onOpenChange(false);
  }

  function handleDelete() {
    if (editingMemo) removeMemo(editingMemo.id);
    onOpenChange(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={isEditing ? "メモを編集" : "メモを書く"}
      footer={
        <>
          {isEditing &&
            /* 書いた文章は消すと戻せないので、その場で2段階に分ける（予定の削除と同じ扱い）。 */
            (confirmingDelete ? (
              <button onClick={handleDelete} className="mr-auto px-3 py-2 font-bold text-error">
                本当に削除する
              </button>
            ) : (
              <button
                onClick={() => setConfirmingDelete(true)}
                className="mr-auto px-3 py-2 font-semibold text-error"
              >
                削除
              </button>
            ))}
          <button
            onClick={() => onOpenChange(false)}
            className="rounded-input border border-line-strong bg-white px-4 py-2 font-bold text-text-secondary"
          >
            キャンセル
          </button>
          <button
            onClick={save}
            disabled={!content.trim()}
            className="rounded-input border border-blue-dark bg-primary-blue px-4 py-2 font-bold text-white disabled:opacity-40"
          >
            保存
          </button>
        </>
      }
    >
      {/* 高さは6.5行ぶん（行の高さ1.5rem × 6.5 ＋ 上下padding ＋ 枠線）。 */}
      <textarea
        autoFocus
        value={content}
        onChange={(e) => setContent(e.target.value)}
        placeholder="聞いた話、気づいたこと"
        className="h-[calc(6.5*1.5rem+1rem+2px)] resize-none rounded-input border border-line-strong bg-white px-3 py-2 leading-6 outline-none focus:ring-2 focus:ring-primary-blue"
      />
      <label>
        <span className="mb-1 block text-xs text-text-secondary">日付</span>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="h-tap-target w-full rounded-input border border-line-strong bg-white px-3"
        />
      </label>
      <p className="text-xs text-text-secondary">この日付のカレンダーにも表示されます</p>

      {editingMemo?.photoUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={editingMemo.photoUrl} alt="" className="h-32 w-full rounded-input object-cover" />
      )}

      <div>
        <p className="mb-1.5 text-sm font-semibold text-text-secondary">どこに紐づけますか？（複数選択できます）</p>
        <div className="grid grid-cols-3 gap-2">
          {memoLinkTopLevelGroups.map((t) => {
            const isSelected = t.key === "gikai" ? gikaiActive : linkTargets.has(t.key);
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => toggleTopLevel(t.key)}
                className={`rounded-input border-2 px-2 py-2.5 text-center text-xs font-bold ${
                  isSelected
                    ? "border-primary-blue bg-primary-blue text-white"
                    : "border-line-strong bg-white text-text-primary"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {gikaiActive && (
        <div className="flex flex-wrap gap-2">
          {gikaiMemoLinkTargets.map((t) => {
            const isSelected = linkTargets.has(t);
            return (
              <button
                key={t}
                type="button"
                onClick={() => toggleGikaiSub(t)}
                className={`rounded-chip border px-2.5 py-1.5 text-xs font-semibold ${
                  isSelected ? "border-primary-blue bg-blue-weak text-primary-blue" : "border-line-strong text-text-secondary"
                }`}
              >
                {memoLinkTargetLabels[t].replace("議会準備・", "")}
              </button>
            );
          })}
        </div>
      )}

      {linkTargets.has("consultation") && (
        <>
          <PersonPicker selectedId={consultPersonId} onSelect={setConsultPersonId} />
          {isEditing && (
            <Link href="/council-prep/consultations" className="text-sm font-semibold text-primary-blue">
              対応状況：{consultationStatusLabels[editingMemo?.consultationStatus ?? "none"]}（住民相談を管理で変更）
            </Link>
          )}
        </>
      )}
    </Dialog>
  );
}
