"use client";

import { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { useAppStore } from "@/store/appStore";
import { toYmd } from "@/lib/formatDate";
import type { MemoModel } from "@/types/models";

/**
 * メモの追加・編集ダイアログ。メモ一覧（/memo）とカレンダーの両方が同じものを使う。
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
    }
  }

  function save() {
    const body = content.trim();
    if (!body) return;
    if (editingMemo) updateMemo(editingMemo.id, { content: body, date });
    else addMemo({ content: body, date });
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
    </Dialog>
  );
}
