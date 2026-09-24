"use client";

import { User, Users, X } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";

/**
 * チャットのピン留め範囲を選ぶシート。ピンアイコンを押すたびに毎回開き、
 * 今の状態に応じて選べる選択肢を出し分ける（両方選べている状態＝未ピン留め、
 * 片方だけ選べる状態＝もう片方の範囲に切り替え、を解除ボタンとあわせて出す）。
 */
export function PinScopeSheet({
  open,
  onOpenChange,
  currentScope,
  onSelect,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentScope?: "me" | "everyone";
  onSelect: (scope: "me" | "everyone" | null) => void;
}) {
  function choose(scope: "me" | "everyone" | null) {
    onSelect(scope);
    onOpenChange(false);
  }

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange}>
      <h2 className="mb-3 text-center font-bold">ピン留め</h2>
      <div className="flex flex-col gap-1">
        {currentScope !== "me" && (
          <button
            onClick={() => choose("me")}
            className="flex h-tap-target items-center gap-3 rounded-input px-3 text-left active:bg-blue-weak"
          >
            <User size={20} className="shrink-0 text-primary-blue" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">自分だけにピン留め</span>
              <span className="block text-xs text-text-secondary">自分の画面にだけ表示されます</span>
            </span>
          </button>
        )}
        {currentScope !== "everyone" && (
          <button
            onClick={() => choose("everyone")}
            className="flex h-tap-target items-center gap-3 rounded-input px-3 text-left active:bg-blue-weak"
          >
            <Users size={20} className="shrink-0 text-primary-blue" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">グループ全員にピン留め</span>
              <span className="block text-xs text-text-secondary">この会のメンバー全員の画面に表示されます</span>
            </span>
          </button>
        )}
        {currentScope && (
          <button
            onClick={() => choose(null)}
            className="flex h-tap-target items-center gap-3 rounded-input px-3 text-left text-error active:bg-error/10"
          >
            <X size={20} className="shrink-0" />
            <span className="font-semibold">ピン留めを解除</span>
          </button>
        )}
      </div>
    </BottomSheet>
  );
}
