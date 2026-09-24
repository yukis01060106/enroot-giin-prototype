"use client";

import { BottomSheet } from "@/components/ui/BottomSheet";

/** チャットで送れるスタンプ一覧。絵文字をそのまま大きく表示するだけの簡易スタンプ。 */
export const CHAT_STAMPS = [
  { emoji: "😊", label: "笑顔" },
  { emoji: "😆", label: "大笑い" },
  { emoji: "😢", label: "泣き" },
  { emoji: "😮", label: "驚き" },
  { emoji: "👍", label: "いいね" },
  { emoji: "👏", label: "拍手" },
  { emoji: "🙏", label: "お願い・感謝" },
  { emoji: "💪", label: "ガッツ" },
  { emoji: "❤️", label: "ハート" },
  { emoji: "🎉", label: "お祝い" },
  { emoji: "😅", label: "汗" },
  { emoji: "🙇", label: "お辞儀" },
] as const;

export function StampPicker({
  open,
  onOpenChange,
  onSelect,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (emoji: string) => void;
}) {
  return (
    <BottomSheet open={open} onOpenChange={onOpenChange}>
      <h2 className="mb-3 text-center font-bold">スタンプを送る</h2>
      <div className="grid grid-cols-4 gap-2 pb-2">
        {CHAT_STAMPS.map((stamp) => (
          <button
            key={stamp.emoji}
            onClick={() => {
              onSelect(stamp.emoji);
              onOpenChange(false);
            }}
            aria-label={stamp.label}
            className="flex flex-col items-center gap-1 rounded-card p-2 active:bg-blue-weak"
          >
            <span className="text-4xl leading-none">{stamp.emoji}</span>
            <span className="text-[10px] text-text-secondary">{stamp.label}</span>
          </button>
        ))}
      </div>
    </BottomSheet>
  );
}
