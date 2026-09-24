"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Plus, Trash2, FolderArchive, FileEdit } from "lucide-react";
import { useAppStore } from "@/store/appStore";
import { EmptyState } from "@/components/ui/EmptyState";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Dialog } from "@/components/ui/Dialog";
import { formatYMD } from "@/lib/formatDate";
import { gikaiTemplateTypes, type GikaiTemplateModel, type GikaiTemplateType } from "@/types/models";

/**
 * テンプレート種別ごとの作成ウィザードの行き先。議会だより原稿（gikaidayori）は
 * 対応する作成機能がまだ無いため、ここに含めない
 * （持たない種別は一覧で「資料を作る」ボタン自体を出さない）。
 */
const wizardRouteByType: Partial<Record<GikaiTemplateType, string>> = {
  tsukoku_sho: "/council-prep/general-question",
  shisatsu_hokoku: "/council-prep/inspection-report",
  seimu_katsudo: "/council-prep/expense-report",
};

export default function TemplatesPage() {
  const router = useRouter();
  const templates = useAppStore((s) => s.gikaiTemplates);
  const removeGikaiTemplate = useAppStore((s) => s.removeGikaiTemplate);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<GikaiTemplateModel | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);

  function openAdd() {
    setEditingTemplate(null);
    setSheetOpen(true);
  }
  function openEdit(t: GikaiTemplateModel) {
    setEditingTemplate(t);
    setSheetOpen(true);
  }

  return (
    <div className="relative flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 app-header px-2 text-white">
        <button onClick={() => router.push("/council-prep")} aria-label="戻る" className="rounded-full p-2">
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-lg font-bold">テンプレート管理</h1>
      </header>

      <div className="flex-1 overflow-y-auto p-4 pb-24">
        {templates.length === 0 ? (
          <EmptyState
            icon={FolderArchive}
            message="まだテンプレートがありません"
            actionHint="右下の「新規テンプレート」から作成できます"
          />
        ) : (
          <div className="flex flex-col gap-3">
            {templates.map((t) => {
              const wizardRoute = wizardRouteByType[t.templateType as GikaiTemplateType];
              return (
                // HTMLではbuttonの中にbuttonを入れられない（削除ボタンを内包できない）ため、
                // 外側はdivにし、編集を開くタップ領域・削除ボタン・資料作成ボタンを兄弟要素にする。
                <div key={t.id} className="relative rounded-card bg-white shadow-card">
                  <button onClick={() => openEdit(t)} className="w-full p-4 pr-12 text-left">
                    <span className="rounded-chip bg-neutral-gray px-2 py-0.5 text-xs">
                      {gikaiTemplateTypes[t.templateType as GikaiTemplateType] ?? t.templateType}
                    </span>
                    <p className="mt-1 font-bold">{t.templateName}</p>
                    {t.councilName && <p className="text-sm text-text-secondary">{t.councilName}</p>}
                    <p className="mt-2">{t.body}</p>
                    <p className="mt-2 text-xs text-text-secondary">
                      作成日：{formatYMD(new Date(t.createdAt))}
                    </p>
                  </button>
                  <button
                    aria-label="削除"
                    onClick={() => setDeleteTarget({ id: t.id, name: t.templateName })}
                    className="absolute right-3 top-3 text-text-secondary"
                  >
                    <Trash2 size={18} />
                  </button>
                  {wizardRoute && (
                    <button
                      onClick={() => router.push(`${wizardRoute}?templateId=${t.id}`)}
                      className="flex h-tap-target w-full items-center justify-center gap-1.5 border-t border-line-strong text-sm font-bold text-primary-blue"
                    >
                      <FileEdit size={16} />
                      このテンプレートで資料を作る
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <button
        onClick={openAdd}
        className="absolute bottom-5 right-5 flex h-tap-target items-center gap-2 rounded-input border border-blue-dark bg-primary-blue px-5 text-[17px] font-bold text-white"
      >
        <Plus size={20} />
        新規テンプレート
      </button>

      <TemplateFormSheet
        open={sheetOpen}
        onOpenChange={(o) => {
          setSheetOpen(o);
          if (!o) setEditingTemplate(null);
        }}
        editingTemplate={editingTemplate}
      />

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="テンプレートを削除"
        footer={
          <>
            <button onClick={() => setDeleteTarget(null)} className="rounded-input border border-line-strong bg-white px-4 py-2 font-bold text-text-secondary">
              キャンセル
            </button>
            <button
              onClick={() => {
                if (deleteTarget) removeGikaiTemplate(deleteTarget.id);
                setDeleteTarget(null);
              }}
              className="rounded-input bg-error px-4 py-2 font-semibold text-white"
            >
              削除する
            </button>
          </>
        }
      >
        <p className="leading-relaxed">
          「{deleteTarget?.name}」を削除しますか？この操作は取り消せません。
        </p>
      </Dialog>
    </div>
  );
}

/** 新規作成・編集を1つのフォームで使い回す（このリポジトリで一貫して使っているパターン）。 */
function TemplateFormSheet({
  open,
  onOpenChange,
  editingTemplate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingTemplate: GikaiTemplateModel | null;
}) {
  const addGikaiTemplate = useAppStore((s) => s.addGikaiTemplate);
  const updateGikaiTemplate = useAppStore((s) => s.updateGikaiTemplate);
  const [type, setType] = useState<GikaiTemplateType>("tsukoku_sho");
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const isEditing = !!editingTemplate;

  function reset() {
    setType("tsukoku_sho");
    setName("");
    setBody("");
  }

  // 開くたびに、追加なら空・編集なら現在値でフォームを初期化する
  // （このリポジトリで一貫して使っている「前回値との比較」パターン）。
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      if (editingTemplate) {
        setType((editingTemplate.templateType as GikaiTemplateType) ?? "tsukoku_sho");
        setName(editingTemplate.templateName);
        setBody(editingTemplate.body);
      } else {
        reset();
      }
    }
  }

  function save() {
    if (!name.trim()) return;
    if (editingTemplate) {
      updateGikaiTemplate(editingTemplate.id, {
        templateType: type,
        templateName: name.trim(),
        body: body.trim() || "（メモなし）",
      });
    } else {
      addGikaiTemplate({
        templateType: type,
        templateName: name.trim(),
        body: body.trim() || "（メモなし）",
      });
    }
    reset();
    onOpenChange(false);
  }

  return (
    <BottomSheet
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
    >
      <div className="flex flex-col gap-4 pb-2">
        <h2 className="sec-title">{isEditing ? "テンプレートを編集" : "新規テンプレート"}</h2>
        <div>
          <p className="mb-2 font-semibold">種別</p>
          <div className="flex flex-wrap gap-2">
            {(Object.entries(gikaiTemplateTypes) as [GikaiTemplateType, string][]).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setType(key)}
                className={`rounded-chip px-3 py-1.5 text-sm font-semibold ${
                  type === key ? "bg-primary-blue text-white" : "bg-neutral-gray text-text-secondary"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-2 font-semibold">テンプレート名 *</p>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="例：大牟田市議会 標準フォーマット"
            className="h-tap-target w-full rounded-input border border-line-strong bg-white px-3 outline-none focus:ring-2 focus:ring-primary-blue"
          />
        </div>
        <div>
          <p className="mb-2 font-semibold">メモ・書式の要点</p>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="例：件名・要旨・項目の3段構成、提出は開会3日前まで"
            rows={3}
            className="w-full rounded-input border border-line-strong bg-white p-3 outline-none focus:ring-2 focus:ring-primary-blue"
          />
        </div>
        <button
          onClick={save}
          disabled={!name.trim()}
          className="h-tap-target rounded-input bg-primary-blue font-bold text-white disabled:opacity-40"
        >
          保存する
        </button>
      </div>
    </BottomSheet>
  );
}
