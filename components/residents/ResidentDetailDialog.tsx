"use client";

import { useState } from "react";
import { MapPin, Phone, Pencil, UserCheck, UserX } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { useAppStore } from "@/store/appStore";
import { formatHM, formatMD } from "@/lib/formatDate";
import {
  residentSupportColors,
  residentSupportLabels,
  type ResidentModel,
} from "@/types/models";

/**
 * 町民の詳細と、戸別訪問の記録。
 *
 * 戸別訪問はその場（玄関先）で数タップだけ入れて次へ進むものなので、
 * 「会えた／不在」を選んで登録するだけで済むようにし、メモは任意にしている。
 */
export function ResidentDetailDialog({
  resident,
  onOpenChange,
  onEdit,
  onShowOnMap,
}: {
  resident: ResidentModel | null;
  onOpenChange: (open: boolean) => void;
  onEdit: (resident: ResidentModel) => void;
  /** 住所をタップしたとき。地図表示へ切り替えてその場所へ寄せる（座標が無ければ位置指定モードに入る）。 */
  onShowOnMap: (resident: ResidentModel) => void;
}) {
  const addResidentVisit = useAppStore((s) => s.addResidentVisit);
  const [note, setNote] = useState("");
  /** 会えた／不在の選択。未選択のうちは登録させない。 */
  const [met, setMet] = useState<boolean | null>(null);

  /*
   * 対象が変わったら選択とメモを空に戻す。書きかけのまま閉じて次の家を開くと、
   * 前の人に向けて書いたメモが別の町民の訪問記録として残ってしまう。
   * （このリポジトリで一貫して使っている「前回値との比較」パターン）
   */
  const [lastResidentId, setLastResidentId] = useState(resident?.id ?? null);
  if ((resident?.id ?? null) !== lastResidentId) {
    setLastResidentId(resident?.id ?? null);
    setNote("");
    setMet(null);
  }

  function record() {
    if (!resident || met === null) return;
    addResidentVisit(resident.id, { met, note: note.trim() || undefined });
    setNote("");
    setMet(null);
  }

  return (
    <Dialog
      open={!!resident}
      onOpenChange={onOpenChange}
      title={resident?.name ?? ""}
      footer={
        <button onClick={() => onOpenChange(false)} className="rounded-input border border-line-strong bg-white px-4 py-2 font-bold text-text-secondary">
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
            <button
              onClick={() => onShowOnMap(resident)}
              className="flex items-start gap-1.5 text-left text-sm text-primary-blue"
            >
              <MapPin size={14} className="mt-0.5 shrink-0" />
              <span className="underline-offset-2 hover:underline">{resident.address}</span>
            </button>
          )}
          {resident.phone && (
            <p className="flex items-center gap-1.5 text-sm text-text-secondary">
              <Phone size={14} className="shrink-0" />
              {resident.phone}
            </p>
          )}
          {resident.memo && <p className="rounded-input border border-line-strong bg-white p-3 text-sm leading-relaxed">{resident.memo}</p>}

          <div>
            <p className="mb-1.5 font-bold">訪問を記録する</p>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="ひとことメモ（任意）"
              aria-label="訪問のメモ"
              className="mb-2 h-tap-target w-full rounded-input border border-line-strong bg-white px-3 outline-none focus:ring-2 focus:ring-primary-blue"
            />
            <div className="mb-2 flex gap-2">
              <button
                onClick={() => setMet(true)}
                aria-pressed={met === true}
                className={`flex h-tap-target flex-1 items-center justify-center gap-1.5 rounded-input font-semibold ${
                  met === true
                    ? "bg-primary-blue text-white"
                    : "border border-line-strong bg-white text-text-secondary"
                }`}
              >
                <UserCheck size={18} />
                会えた
              </button>
              <button
                onClick={() => setMet(false)}
                aria-pressed={met === false}
                className={`flex h-tap-target flex-1 items-center justify-center gap-1.5 rounded-input font-semibold ${
                  met === false
                    ? "bg-primary-blue text-white"
                    : "border border-line-strong bg-white text-text-secondary"
                }`}
              >
                <UserX size={18} />
                不在
              </button>
            </div>
            {/* 選ばないと何を登録するのか決まらないので、未選択のうちは押せなくしている */}
            <button
              onClick={record}
              disabled={met === null}
              className="h-tap-target w-full rounded-input bg-primary-blue font-bold text-white disabled:bg-line-strong disabled:text-text-secondary"
            >
              登録
            </button>
          </div>

          <div>
            <p className="mb-1.5 font-bold">訪問履歴（{resident.visits.length}件）</p>
            {resident.visits.length === 0 ? (
              <p className="text-sm text-text-secondary">まだ訪問の記録はありません</p>
            ) : (
              <ul className="flex max-h-40 flex-col gap-1.5 overflow-y-auto">
                {resident.visits.map((v) => (
                  <li key={v.id} className="rounded-input border border-line-strong bg-white px-3 py-2 text-sm">
                    {/* 同じ家を1日に何度も回るので、日付だけだと同着の記録を見分けられない */}
                    <span className="font-semibold">
                      {formatMD(new Date(v.visitedAt))} {formatHM(new Date(v.visitedAt))}
                    </span>
                    {/* 会えた/不在は操作ではなく結果の良し悪しなので、UIクロームの青ではなく緑で示す */}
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
