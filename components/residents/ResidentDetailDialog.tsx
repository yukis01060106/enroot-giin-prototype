"use client";

import { useState } from "react";
import { MapPin, Phone, Pencil, UserCheck, UserX } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { useAppStore } from "@/store/appStore";
import { formatMD } from "@/lib/formatDate";
import {
  residentSupportColors,
  residentSupportLabels,
  type ResidentModel,
} from "@/types/models";

/**
 * 町民の詳細と、戸別訪問の記録。
 *
 * 戸別訪問はその場（玄関先）で数タップだけ入れて次へ進むものなので、
 * 「会えた／不在」を1タップで残せることを優先し、メモは任意にしている。
 */
export function ResidentDetailDialog({
  resident,
  onOpenChange,
  onEdit,
}: {
  resident: ResidentModel | null;
  onOpenChange: (open: boolean) => void;
  onEdit: (resident: ResidentModel) => void;
}) {
  const addResidentVisit = useAppStore((s) => s.addResidentVisit);
  const [note, setNote] = useState("");

  /*
   * 対象が変わったらメモを空に戻す。書きかけのまま閉じて次の家を開くと、
   * 前の人に向けて書いたメモが別の町民の訪問記録として残ってしまう。
   * （このリポジトリで一貫して使っている「前回値との比較」パターン）
   */
  const [lastResidentId, setLastResidentId] = useState(resident?.id ?? null);
  if ((resident?.id ?? null) !== lastResidentId) {
    setLastResidentId(resident?.id ?? null);
    setNote("");
  }

  function record(met: boolean) {
    if (!resident) return;
    addResidentVisit(resident.id, { met, note: note.trim() || undefined });
    setNote("");
  }

  return (
    <Dialog
      open={!!resident}
      onOpenChange={onOpenChange}
      title={resident?.name ?? ""}
      footer={
        <button onClick={() => onOpenChange(false)} className="px-3 py-2 text-text-secondary">
          閉じる
        </button>
      }
    >
      {resident && (
        <>
          <div className="flex items-center gap-2">
            <span
              className="rounded-chip px-3 py-1 text-sm font-bold text-white"
              style={{ backgroundColor: residentSupportColors[resident.supportLevel] }}
            >
              {residentSupportLabels[resident.supportLevel]}
            </span>
            <button
              onClick={() => onEdit(resident)}
              className="ml-auto flex items-center gap-1.5 rounded-input border border-primary-blue px-3 py-1.5 text-sm font-semibold text-primary-blue"
            >
              <Pencil size={14} />
              編集
            </button>
          </div>

          {resident.address && (
            <p className="flex items-start gap-1.5 text-sm text-text-secondary">
              <MapPin size={14} className="mt-0.5 shrink-0" />
              {resident.address}
            </p>
          )}
          {resident.phone && (
            <p className="flex items-center gap-1.5 text-sm text-text-secondary">
              <Phone size={14} className="shrink-0" />
              {resident.phone}
            </p>
          )}
          {resident.memo && <p className="rounded-input bg-neutral-gray p-3 text-sm leading-relaxed">{resident.memo}</p>}

          <div>
            <p className="mb-1.5 font-bold">訪問を記録する</p>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="ひとことメモ（任意）"
              aria-label="訪問のメモ"
              className="mb-2 h-tap-target w-full rounded-input bg-neutral-gray px-3 outline-none focus:ring-2 focus:ring-brand-green"
            />
            <div className="flex gap-2">
              <button
                onClick={() => record(true)}
                className="flex h-tap-target flex-1 items-center justify-center gap-1.5 rounded-input bg-brand-green font-semibold text-white"
              >
                <UserCheck size={18} />
                会えた
              </button>
              <button
                onClick={() => record(false)}
                className="flex h-tap-target flex-1 items-center justify-center gap-1.5 rounded-input border border-neutral-gray font-semibold text-text-secondary"
              >
                <UserX size={18} />
                不在
              </button>
            </div>
          </div>

          <div>
            <p className="mb-1.5 font-bold">訪問履歴（{resident.visits.length}件）</p>
            {resident.visits.length === 0 ? (
              <p className="text-sm text-text-secondary">まだ訪問の記録はありません</p>
            ) : (
              <ul className="flex max-h-40 flex-col gap-1.5 overflow-y-auto">
                {resident.visits.map((v) => (
                  <li key={v.id} className="rounded-input bg-neutral-gray px-3 py-2 text-sm">
                    <span className="font-semibold">{formatMD(new Date(v.visitedAt))}</span>
                    <span className={v.met ? "ml-2 text-brand-green" : "ml-2 text-text-secondary"}>
                      {v.met ? "会えた" : "不在"}
                    </span>
                    {v.note && <p className="mt-0.5 text-text-secondary">{v.note}</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </Dialog>
  );
}
