"use client";

import { useRef } from "react";
import { Image as ImageIcon, Video, File as FileIcon } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { fileToDownscaledDataUrl, DOCUMENT_PHOTO_OPTIONS } from "@/lib/imageDataUrl";
import { showToast } from "@/lib/notReady";
import { MockDataNotice } from "@/components/MockDataNotice";
import type { ChatAttachmentKind } from "@/types/models";

/**
 * チャットの添付選択。写真は実際に縮小保存して送れるが、動画・ファイルは
 * localStorage容量の制約から実データを保存できないため、ファイル名だけの
 * カードとして送るモックにしている（AttachmentPicker.md的な注記は無いので
 * ここに書く）。
 */
export function AttachmentPicker({
  open,
  onOpenChange,
  onSendPhoto,
  onSendFile,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSendPhoto: (photoUrl: string) => void;
  onSendFile: (name: string, kind: ChatAttachmentKind) => void;
}) {
  const photoInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function onPhotoSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    onOpenChange(false);
    try {
      const dataUrl = await fileToDownscaledDataUrl(file, DOCUMENT_PHOTO_OPTIONS);
      onSendPhoto(dataUrl);
    } catch {
      showToast("この画像は読み込めませんでした。別の写真をお試しください");
    }
  }

  function onFileSelected(kind: ChatAttachmentKind) {
    return (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;
      onOpenChange(false);
      onSendFile(file.name, kind);
    };
  }

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange}>
      <h2 className="mb-3 text-center font-bold">添付して送る</h2>
      <div className="flex flex-col gap-1">
        <button
          onClick={() => photoInputRef.current?.click()}
          className="flex h-tap-target items-center gap-3 rounded-input px-3 text-left active:bg-blue-weak"
        >
          <ImageIcon size={20} className="text-primary-blue" />
          写真を送る
        </button>
        <button
          onClick={() => videoInputRef.current?.click()}
          className="flex h-tap-target items-center gap-3 rounded-input px-3 text-left active:bg-blue-weak"
        >
          <Video size={20} className="text-primary-blue" />
          動画を送る
        </button>
        <button
          onClick={() => fileInputRef.current?.click()}
          className="flex h-tap-target items-center gap-3 rounded-input px-3 text-left active:bg-blue-weak"
        >
          <FileIcon size={20} className="text-primary-blue" />
          ファイルを送る
        </button>
      </div>

      <div className="mt-2">
        <MockDataNotice>動画・ファイルは容量の都合上、ファイル名のカードのみ送信されます（中身は保存されません）</MockDataNotice>
      </div>

      <input ref={photoInputRef} type="file" accept="image/*" className="hidden" onChange={onPhotoSelected} />
      <input ref={videoInputRef} type="file" accept="video/*" className="hidden" onChange={onFileSelected("video")} />
      <input ref={fileInputRef} type="file" className="hidden" onChange={onFileSelected("file")} />
    </BottomSheet>
  );
}
