"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { ArrowLeft, List, Loader2, Map as MapIcon, MapPin, MapPinOff, Plus, Search, Users, X } from "lucide-react";
import { ResidentMap } from "@/components/residents/ResidentMap";
import { ResidentFormDialog } from "@/components/residents/ResidentFormDialog";
import { ResidentDetailDialog } from "@/components/residents/ResidentDetailDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAppStore } from "@/store/appStore";
import { reverseGeocode } from "@/lib/geocodeService";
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
  /** 地図タップで座標を置き直す対象。ここに入っている間はタップが置き直しになる。 */
  const [relocatingId, setRelocatingId] = useState<string | null>(null);
  /**
   * 地図をタップして「ここで追加する」と決めかけている場所。
   *
   * タップですぐ追加フォームを開くと、地図を動かすつもりの誤タップでも開いてしまう。
   * いったん仮ピンと住所を出し、確認のボタンを押して初めてフォームへ進む。
   */
  const [draft, setDraft] = useState<{
    latitude: number;
    longitude: number;
    /** 逆引きした住所。調べ中と、引けなかった場合は null。 */
    address: string | null;
    resolving: boolean;
  } | null>(null);
  /*
   * 住所の逆引きは1〜3秒かかる。その間に別の場所を押されたり、やめられたりしても
   * await の続きは走るため、印を持たせて古い応答の書き込みを捨てる。
   */
  const draftGenerationRef = useRef(0);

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

  /** 地図をタップされた場所を仮ピンにし、住所を逆引きする。 */
  function pickDraft(latitude: number, longitude: number) {
    const generation = ++draftGenerationRef.current;
    setDraft({ latitude, longitude, address: null, resolving: true });
    void reverseGeocode(latitude, longitude).then((result) => {
      if (generation !== draftGenerationRef.current) return;
      setDraft((prev) => (prev ? { ...prev, address: result?.address ?? null, resolving: false } : prev));
    });
  }

  function clearDraft() {
    // 問い合わせ中の逆引きがあれば無効にする
    draftGenerationRef.current += 1;
    setDraft(null);
  }

  return (
    <div className="relative flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 app-header px-2 text-white">
        <button onClick={() => router.push("/")} aria-label="戻る" className="rounded-full p-2">
          <ArrowLeft size={20} />
        </button>
        <h1 className="flex-1 text-lg font-bold">町民管理</h1>
        <button
          onClick={() => {
            /*
             * 一覧へ戻ったら仮ピンは捨てる。残したままだと、一覧の「町民を追加」で
             * 開いたフォームに、見えていない地図上の場所の住所と座標が入ってしまう。
             */
            clearDraft();
            setView(view === "list" ? "map" : "list");
          }}
          aria-label={view === "list" ? "地図で見る" : "一覧で見る"}
          className="flex h-9 items-center gap-1.5 rounded-input border border-white/50 bg-white/15 px-3 text-sm font-bold"
        >
          {view === "list" ? <MapIcon size={16} /> : <List size={16} />}
          {view === "list" ? "地図" : "一覧"}
        </button>
      </header>

      <div className="shrink-0 border-b border-line-strong bg-white px-4 py-3">
        <div className="relative">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
          <input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="名前・住所・メモで検索"
            aria-label="町民を検索"
            className="h-tap-target w-full rounded-input border border-line-strong bg-white pl-10 pr-10 outline-none focus:ring-2 focus:ring-primary-blue"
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
                className={`flex h-10 items-center gap-1.5 rounded-chip border bg-white px-3 text-sm font-bold ${
                  selected ? "border-primary-blue bg-blue-weak text-primary-blue" : "border-line-strong text-text-secondary"
                }`}
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: residentSupportColors[level] }}
                />
                {residentSupportLabels[level]}
                <span className="text-xs font-normal">{counts[level]}</span>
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
            draftLocation={draft}
            onPickLocation={({ latitude, longitude }) => {
              // 置き直しの最中は、そちらを優先する（追加の仮ピンは出さない）
              if (relocatingId) {
                updateResident(relocatingId, { latitude, longitude });
                showToast(`${relocating?.name ?? "町民"}さんの位置を設定しました`);
                setRelocatingId(null);
                return;
              }
              pickDraft(latitude, longitude);
            }}
          />

          {draft && !relocating && (
            <div className="absolute inset-x-3 top-3 z-10 rounded-card bg-white p-3 shadow-raised">
              <div className="flex items-start gap-2">
                <MapPin size={18} className="mt-0.5 shrink-0 text-primary-blue" />
                <p className="flex-1 text-sm leading-relaxed">
                  {draft.resolving ? (
                    <span className="flex items-center gap-1.5 text-text-secondary">
                      <Loader2 size={14} className="animate-spin" />
                      この場所の住所を調べています
                    </span>
                  ) : (
                    draft.address ?? "この場所の住所は分かりませんでした。お名前だけでも登録できます。"
                  )}
                </p>
                <button
                  onClick={clearDraft}
                  aria-label="この場所での追加をやめる"
                  className="shrink-0 rounded-full p-1 text-text-secondary"
                >
                  <X size={18} />
                </button>
              </div>
              <button
                onClick={() => {
                  setEditing(null);
                  setFormOpen(true);
                }}
                disabled={draft.resolving}
                className="mt-2 flex h-tap-target w-full items-center justify-center gap-1.5 rounded-input border border-blue-dark bg-primary-blue text-[17px] font-bold text-white disabled:border-line-strong disabled:bg-line-strong"
              >
                <Plus size={20} />
                この場所で町民を追加
              </button>
            </div>
          )}

          {relocating && (
            <div className="absolute inset-x-3 top-3 z-10 flex items-center gap-2 rounded-card bg-white p-3 shadow-raised">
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

          {unlocatedCount > 0 && !relocating && !draft && (
            /* 「町民を追加」ボタン（高さ60px＋下16px）の上に逃がす。
               bottom-3 のままだとボタンが文の右側に重なって読めない。 */
            <p className="absolute inset-x-3 bottom-[84px] z-10 rounded-card bg-white/95 p-3 text-sm leading-relaxed shadow-card">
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
                  <div key={r.id} className="rounded-card bg-white px-4 py-3.5 shadow-card">
                    <button onClick={() => setDetailId(r.id)} className="flex w-full items-stretch gap-3 text-left">
                      {/* 支持見込みは点ではなく行の左端を貫く帯で示す。一覧を上から
                          流し読みしたときに、色の並びだけで濃淡が掴めるようにする。 */}
                      <span
                        className="w-[5px] shrink-0 rounded-[2px]"
                        style={{ backgroundColor: residentSupportColors[r.supportLevel] }}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[17px] font-bold">{r.name}</p>
                        {r.address && <p className="truncate text-sm text-text-secondary">{r.address}</p>}
                        <p className="mt-1.5 text-[13px] text-text-secondary">
                          {lastVisit
                            ? `最終訪問 ${formatMD(new Date(lastVisit.visitedAt))}・${lastVisit.met ? "会えた" : "不在"}`
                            : "未訪問"}
                        </p>
                      </div>
                      <span
                        className="h-fit shrink-0 rounded-chip border px-2 py-0.5 text-xs font-bold"
                        style={{
                          color: residentSupportColors[r.supportLevel],
                          borderColor: residentSupportColors[r.supportLevel],
                        }}
                      >
                        {residentSupportLabels[r.supportLevel]}
                      </span>
                    </button>
                    {typeof r.latitude !== "number" && (
                      <button
                        onClick={() => {
                          // 追加しかけの仮ピンが残っていると、案内が2つ重なって出る
                          clearDraft();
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

      {/* 仮ピンの案内に「この場所で町民を追加」が出ている間は、こちらは畳む。
          追加の入口が2つ並ぶと、どちらがどう違うのかを考えさせてしまう。 */}
      {!(view === "map" && draft) && (
      <button
        onClick={() => {
          setEditing(null);
          setFormOpen(true);
        }}
        /*
         * 一覧では画面幅いっぱいの帯（案A）。丸いFABより押す面が広く、
         * 何のボタンかを言葉で読ませられる。
         * 地図では帯にすると下端の地図が隠れるので、右下に寄せた小さい形に戻す。
         *
         * z-10 で足りるのは、地図が isolate で独立した重なり順に閉じているため
         * （ResidentMap のコメント参照）。ここを大きい値にすると、今度はこのボタンが
         * ダイアログの覆い（z-40）より前に出てしまう。
         */
        className={`absolute bottom-4 z-10 flex h-tap-target items-center justify-center gap-2 rounded-input border border-blue-dark bg-primary-blue px-5 text-[17px] font-bold text-white ${
          view === "map" ? "right-4" : "inset-x-4"
        }`}
      >
        <Plus size={20} />
        町民を追加
      </button>
      )}

      <ResidentFormDialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
          // 保存でも取り消しでも、閉じた時点で仮ピンの役目は終わり
          if (!open) clearDraft();
        }}
        editingResident={editing}
        initialAddress={editing ? undefined : (draft?.address ?? undefined)}
        initialLocation={
          editing || !draft ? undefined : { latitude: draft.latitude, longitude: draft.longitude }
        }
      />
      <ResidentDetailDialog
        resident={detailResident}
        onOpenChange={(open) => !open && setDetailId(null)}
        onEdit={openEdit}
      />
    </div>
  );
}
