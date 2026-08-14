"use client";

import * as RadixDialog from "@radix-ui/react-dialog";

/**
 * Flutter版の showDialog(AlertDialog) 相当。タグ編集・予定追加・ToDo追加・
 * ベンチマークアカウント追加の4箇所がこれを使う共通部品。
 */
export function Dialog({
  open,
  onOpenChange,
  title,
  children,
  footer,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        {/*
         * 中身が縦に伸びる（町民の追加フォーム等）と、画面中央寄せのままでは
         * 上下がビューポートの外へ出て、保存ボタンに手が届かなくなる。
         * 高さに上限を置き、あふれた分は本文だけをスクロールさせる
         * （タイトルとボタンは常に見えている必要がある）。
         */}
        <RadixDialog.Content className="fixed left-1/2 top-1/2 z-50 flex max-h-[88dvh] w-[calc(100%-32px)] max-w-sm -translate-x-1/2 -translate-y-1/2 flex-col rounded-card bg-white p-5 shadow-raised outline-none">
          <RadixDialog.Title className="mb-4 shrink-0 text-lg font-bold text-text-primary">
            {title}
          </RadixDialog.Title>
          <div className="-mx-1 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-1">{children}</div>
          {footer && <div className="mt-5 flex shrink-0 flex-wrap justify-end gap-2">{footer}</div>}
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
