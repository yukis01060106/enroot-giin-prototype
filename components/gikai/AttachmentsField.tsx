"use client";

import { useRef } from "react";
import { Camera, FileText, X } from "lucide-react";
import { fileToDownscaledDataUrl, DOCUMENT_PHOTO_OPTIONS } from "@/lib/imageDataUrl";
import { showToast } from "@/lib/notReady";
import type { DeliverableAttachment } from "@/types/models";

/**
 * 議会準備の成果物（一般質問・視察報告書・政務活動費収支報告書）に付ける
 * 写真・PDFの添付欄。3つのウィザードの最終ステップで共通して使う。
 *
 * 写真は縮小して実際に保存するが、PDFはファイルサイズが大きく圧縮もできないため、
 * localStorage（5MB上限）をすぐに圧迫する。ファイル名だけのカードとして持ち、
 * 中身は保存しない（components/chat/AttachmentPickerの動画・ファイルと同じ判断）。
 */
export function AttachmentsField({
  attachments,
  onChange,
}: {
  attachments: DeliverableAttachment[];
  onChange: (next: DeliverableAttachment[]) => void;
}) {
  const photoInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  async function onPhotoSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await fileToDownscaledDataUrl(file, DOCUMENT_PHOTO_OPTIONS);
      onChange([...attachments, { id: `att_${Date.now()}`, kind: "photo", name: file.name, dataUrl }]);
    } catch {
      showToast("この画像は読み込めませんでした。別の写真をお試しください");
    }
  }

  function onPdfSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    onChange([...attachments, { id: `att_${Date.now()}`, kind: "pdf", name: file.name }]);
  }

  function remove(id: string) {
    onChange(attachments.filter((a) => a.id !== id));
  }

  return (
    <div className="no-print">
      <p className="mb-2 font-bold">写真・PDFを添付</p>
      {attachments.length > 0 && (
        <div className="mb-2 flex flex-col gap-2">
          {attachments.map((a) => (
            <div
              key={a.id}
              className="flex items-center gap-2 rounded-input border border-line-strong bg-white px-3 py-2"
            >
              {a.kind === "photo" && a.dataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={a.dataUrl} alt="" className="h-10 w-10 shrink-0 rounded-input object-cover" />
              ) : (
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-input bg-primary-blue/12 text-primary-blue">
                  <FileText size={18} />
                </span>
              )}
              <span className="min-w-0 flex-1 truncate text-sm">{a.name}</span>
              <button onClick={() => remove(a.id)} aria-label={`${a.name}を削除`} className="shrink-0 text-text-secondary">
                <X size={16} />
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => photoInputRef.current?.click()}
          className="flex h-tap-target flex-1 items-center justify-center gap-1.5 rounded-input border border-line-strong text-sm font-semibold"
        >
          <Camera size={16} />
          写真を追加
        </button>
        <button
          type="button"
          onClick={() => pdfInputRef.current?.click()}
          className="flex h-tap-target flex-1 items-center justify-center gap-1.5 rounded-input border border-line-strong text-sm font-semibold"
        >
          <FileText size={16} />
          PDFを添付
        </button>
      </div>
      <p className="mt-1.5 text-xs text-text-secondary">
        PDFはファイル容量の都合上、ファイル名のみ保存され中身は保存されません。
      </p>
      <input ref={photoInputRef} type="file" accept="image/*" className="hidden" onChange={onPhotoSelected} />
      <input ref={pdfInputRef} type="file" accept="application/pdf" className="hidden" onChange={onPdfSelected} />
    </div>
  );
}
