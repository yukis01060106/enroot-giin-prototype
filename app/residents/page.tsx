"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowLeft, List, Map as MapIcon, MapPinOff, Plus, Search, Users, X } from "lucide-react";
import { ResidentMap } from "@/components/residents/ResidentMap";
import { ResidentFormDialog } from "@/components/residents/ResidentFormDialog";
import { ResidentDetailDialog } from "@/components/residents/ResidentDetailDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAppStore } from "@/store/appStore";
import { showToast } from "@/lib/notReady";
import { formatMD } from "@/lib/formatDate";
import {
  residentSupportColors,
  residentSupportLabels,
  residentSupportLevels,
  type ResidentModel,
  type ResidentSupportLevel,
} from "@/types/models";

/**
 * 町民管理（戸別訪問）。
 *
 * 一覧と地図を切り替えて使う。地図は支持見込みで色分けしたピンを出し、
 * 押すと詳細と訪問記録に入る。名刺管理（/contacts）とは目的が違うので
 * 画面もデータも分けている（あちらは交換した名刺、こちらは回る先）。
 */
export default function ResidentsPage() {
  const router = useRouter();
  const residents = useAppStore((s) => s.residents);
  const updateResident = useAppStore((s) => s.updateResident);

  const [view, setView] = useState<"list" | "map">("list");
  const [keyword, setKeyword] = useState("");
  const [levelFilter, setLevelFilter] = useState<ResidentSupportLevel | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ResidentModel | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  /** 地図タップで座標を置き直す対象。ここに入っている間だけ地図のタップが効く。 */
  const [relocatingId, setRelocatingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const kw = keyword.trim();
    return residents.filter((r) => {
      if (levelFilter && r.supportLevel !== levelFilter) return false;
      if (!kw) return true;
      return [r.name, r.address, r.memo, r.phone].some((v) => v?.includes(kw));
    });
  }, [residents, keyword, levelFilter]);

  const counts = useMemo(() => {
    const map = Object.fromEntries(residentSupportLevels.map((l) => [l, 0])) as Record<
      ResidentSupportLevel,
      number
    >;
    for (const r of residents) map[r.supportLevel] += 1;
    return map;
  }, [residents]);

  const unlocatedCount = filtered.filter((r) => typeof r.latitude !== "number").length;
  // 詳細は都度ストアから引く。訪問を記録した直後に履歴へ反映させるため
  const detailResident = detailId ? (residents.find((r) => r.id === detailId) ?? null) : null;
  const relocating = relocatingId ? residents.find((r) => r.id === relocatingId) : undefined;

  function openEdit(resident: ResidentModel) {
    setDetailId(null);
    setEditing(resident);
    setFormOpen(true);
  }

  return (
    <div className="relative flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 bg-gradient-primary px-2 text-white">
        <button onClick={() => router.push("/")} aria-label="戻る" className="rounded-full p-2">
          <ArrowLeft size={20} />
        </button>
        <h1 className="flex-1 text-lg font-bold">町民管理</h1>
        <button
          onClick={() => setView(view === "list" ? "map" : "list")}
          aria-label={view === "list" ? "地図で見る" : "一覧で見る"}
          className="flex items-center gap-1.5 rounded-chip bg-white/20 px-3 py-1.5 text-sm font-semibold"
        >
          {view === "list" ? <MapIcon size={16} /> : <List size={16} />}
          {view === "list" ? "地図" : "一覧"}
        </button>
      </header>

      <div className="shrink-0 border-b border-neutral-gray bg-white px-4 py-3">
        <div className="relative">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
          <input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="名前・住所・メモで検索"
            aria-label="町民を検索"
            className="h-tap-target w-full rounded-input bg-neutral-gray pl-10 pr-10 outline-none focus:ring-2 focus:ring-brand-green"
          />
          {keyword && (
            <button
              onClick={() => setKeyword("")}
              aria-label="検索をクリア"
              className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center text-text-secondary"
            >
              <X size={16} />
            </button>
          )}
        </div>

        <div className="mt-2 flex flex-wrap gap-2">
          {residentSupportLevels.map((level) => {
            const selected = levelFilter === level;
            return (
              <button
                key={level}
                onClick={() => setLevelFilter(selected ? null : level)}
                aria-pressed={selected}
                className={`flex items-center gap-1.5 rounded-chip border px-3 py-1.5 text-sm font-semibold ${
                  selected ? "border-brand-green bg-brand-green/10 text-brand-green" : "border-neutral-gray text-text-secondary"
                }`}
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: residentSupportColors[level] }}
                />
                {residentSupportLabels[level]}
                <span className="text-xs">{counts[level]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {view === "map" ? (
        <div className="relative min-h-0 flex-1">
          <ResidentMap
            residents={filtered}
            className="h-full w-full"
            onSelect={(r) => setDetailId(r.id)}
            onPickLocation={
              relocatingId
                ? ({ latitude, longitude }) => {
                    updateResident(relocatingId, { latitude, longitude });
                    showToast(`${relocating?.name ?? "町民"}さんの位置を設定しました`);
                    setRelocatingId(null);
                  }
                : undefined
            }
          />

          {relocating && (
            <div className="absolute inset-x-3 top-3 z-[500] flex items-center gap-2 rounded-card bg-white p-3 shadow-raised">
              <MapPinOff size={18} className="shrink-0 text-primary-blue" />
              <p className="flex-1 text-sm leading-relaxed">
                <span className="font-bold">{relocating.name}</span> さんのお宅を地図上でタップしてください
              </p>
              <button
                onClick={() => setRelocatingId(null)}
                aria-label="位置の指定をやめる"
                className="shrink-0 rounded-full p-1 text-text-secondary"
              >
                <X size={18} />
              </button>
            </div>
          )}

          {unlocatedCount > 0 && !relocating && (
            <p className="absolute inset-x-3 bottom-3 z-[500] rounded-card bg-white/95 p-3 text-sm leading-relaxed shadow-card">
              住所から場所を特定できていない方が {unlocatedCount} 名います。一覧の「地図に置く」から指定できます。
            </p>
          )}
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {filtered.length === 0 ? (
            <EmptyState
              icon={Users}
              message={residents.length === 0 ? "まだ町民が登録されていません" : "条件に合う方がいません"}
              actionHint={residents.length === 0 ? "右下のボタンから追加できます" : undefined}
            />
          ) : (
            <div className="flex flex-col gap-2">
              {filtered.map((r) => {
                const lastVisit = r.visits[0];
                return (
                  <div key={r.id} className="rounded-card bg-white p-3 shadow-card">
                    <button onClick={() => setDetailId(r.id)} className="flex w-full items-start gap-3 text-left">
                      <span
                        className="mt-1.5 h-3 w-3 shrink-0 rounded-full"
                        style={{ backgroundColor: residentSupportColors[r.supportLevel] }}
                        aria-label={residentSupportLabels[r.supportLevel]}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-bold">{r.name}</p>
                        {r.address && <p className="truncate text-sm text-text-secondary">{r.address}</p>}
                        <p className="mt-0.5 text-xs text-text-secondary">
                          {lastVisit
                            ? `最終訪問 ${formatMD(new Date(lastVisit.visitedAt))}・${lastVisit.met ? "会えた" : "不在"}`
                            : "未訪問"}
                        </p>
                      </div>
                    </button>
                    {typeof r.latitude !== "number" && (
                      <button
                        onClick={() => {
                          setRelocatingId(r.id);
                          setView("map");
                        }}
                        className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-primary-blue"
                      >
                        <MapPinOff size={14} />
                        地図に置く
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          <div className="h-20" />
        </div>
      )}

      <button
        onClick={() => {
          setEditing(null);
          setFormOpen(true);
        }}
        className="absolute bottom-5 right-5 z-[600] flex h-14 items-center gap-2 rounded-full bg-brand-green px-5 font-bold text-white shadow-raised"
      >
        <Plus size={20} />
        町民を追加
      </button>

      <ResidentFormDialog open={formOpen} onOpenChange={setFormOpen} editingResident={editing} />
      <ResidentDetailDialog
        resident={detailResident}
        onOpenChange={(open) => !open && setDetailId(null)}
        onEdit={openEdit}
      />
    </div>
  );
}
