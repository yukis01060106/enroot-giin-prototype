"use client";

import { useState } from "react";
import { FileStack, ChevronRight } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import type { GikaiTemplateModel } from "@/types/models";

/**
 * テンプレート管理から「このテンプレートで資料を作る」で来たときに、
 * ウィザードの全ステップに常時表示する参照バー。テンプレートの本文
 * （書式の要点）を自動で流し込むのではなく、タップすればいつでも
 * 見返せる形にする（メモ程度の自由記述で、項目ごとに機械的に当てはめられる
 * 形をしていないため）。
 */
export function TemplateReferenceBanner({ template }: { template: GikaiTemplateModel | null }) {
  const [open, setOpen] = useState(false);
  if (!template) return null;

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="no-print flex w-full items-center gap-2 rounded-input border border-primary-blue bg-blue-weak px-3 py-2.5 text-left"
      >
        <FileStack size={16} className="shrink-0 text-primary-blue" />
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-primary-blue">
          テンプレート「{template.templateName}」を参照中
        </span>
        <ChevronRight size={16} className="shrink-0 text-primary-blue" />
      </button>

      <Dialog
        open={open}
        onOpenChange={setOpen}
        title={template.templateName}
        footer={
          <button
            onClick={() => setOpen(false)}
            className="rounded-input border border-blue-dark bg-primary-blue px-4 py-2 font-bold text-white"
          >
            閉じる
          </button>
        }
      >
        {template.councilName && <p className="text-sm text-text-secondary">{template.councilName}</p>}
        <p className="whitespace-pre-wrap leading-relaxed">{template.body}</p>
      </Dialog>
    </>
  );
}
