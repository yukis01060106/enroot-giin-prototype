"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, List, Loader2, Map as MapIcon, MapPin, MapPinOff, Plus, Search, Users, X } from "lucide-react";
import { ResidentMap } from "@/components/residents/ResidentMap";
import { ResidentFormDialog } from "@/components/residents/ResidentFormDialog";
import { ResidentDetailDialog } from "@/components/residents/ResidentDetailDialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { useAppStore } from "@/store/appStore";
import { reverseGeocode } from "@/lib/geocodeService";
import { showToast } from "@/lib/notReady";
import { formatMD } from "@/lib/formatDate";
import { gojuonRows, kanaRowOf, otherRow } from "@/lib/kanaIndex";
import { ResidentsPinGate } from "@/components/residents/ResidentsPinGate";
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
 *
 * 氏名・住所・支持見込みという特に機微な個人情報を扱うため、本体の前に
 * ResidentsPinGate（4桁PIN）を挟む。
 */
export default function ResidentsPage() {
  return (
    <ResidentsPinGate>
      <ResidentsPageInner />
    </ResidentsPinGate>
  );
}

function ResidentsPageInner() {
  const router = useRouter();
  const residents = useAppStore((s) => s.residents);
  const updateResident = useAppStore((s) => s.updateResident);

  /*
   * 支持見込みを地図で俯瞰できることがこの機能の一番の価値なので、開いた
   * ときにまず地図を見せる。一覧は右上のボタンでいつでも切り替えられる。
   */
  const [view, setView] = useState<"list" | "map">("map");
  const [keyword, setKeyword] = useState("");
  const [levelFilter, setLevelFilter] = useState<ResidentSupportLevel | null>(null);
  const [sortByName, setSortByName] = useState(false);
  const pendingScrollRowRef = useRef<string | null>(null);
  const listContainerRef = useRef<HTMLDivElement>(null);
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
  /** 検索結果・町民詳細の住所タップから「その場所へ寄せる」要求。ResidentMapへ渡す。 */
  const [focusRequest, setFocusRequest] = useState<{
    latitude: number;
    longitude: number;
    nonce: number;
  } | null>(null);

  const filtered = useMemo(() => {
    const kw = keyword.trim();
    const list = residents.filter((r) => {
      if (levelFilter && r.supportLevel !== levelFilter) return false;
      if (!kw) return true;
      return [r.name, r.address, r.memo, r.phone].some((v) => v?.includes(kw));
    });
    if (sortByName) {
      return [...list].sort((a, b) => (a.nameKana || a.name).localeCompare(b.nameKana || b.name, "ja"));
    }
    return list;
  }, [residents, keyword, levelFilter, sortByName]);

  /*
   * 索引バーをタップした行が一覧の中にあるとは限らない（該当者が0人の行も
   * ある）ので見つからなければ何もしない。並び替えの反映（あいうえお順への
   * 切り替え）は次の再描画で起きるため、DOM側の並びが確定してから探す必要が
   * あり、useEffect で filtered の更新を待つ。
   */
  function scrollToRow(row: string) {
    const el = listContainerRef.current?.querySelector(`[data-kana-row="${row}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  useEffect(() => {
    const row = pendingScrollRowRef.current;
    if (!row) return;
    scrollToRow(row);
    pendingScrollRowRef.current = null;
  }, [filtered]);

  function jumpToRow(row: string) {
    // 既にあいうえお順ならDOMはもう並び替え済みなので、再描画を待たずその場でスクロールする。
    // まだ登録順のときは、並び替え後の再描画を待ってから effect 側でスクロールする。
    if (sortByName) {
      scrollToRow(row);
    } else {
      pendingScrollRowRef.current = row;
      setSortByName(true);
    }
  }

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

  /**
   * 座標が分かっていればそこへ地図を寄せ、分かっていなければ「地図に置く」と同じ
   * 位置指定モードに入る（検索結果の選択・町民詳細の住所タップの両方から使う）。
   */
  function jumpToResidentOnMap(resident: ResidentModel) {
    setKeyword("");
    if (typeof resident.latitude === "number" && typeof resident.longitude === "number") {
      setFocusRequest({ latitude: resident.latitude, longitude: resident.longitude, nonce: Date.now() });
    } else {
      clearDraft();
      setRelocatingId(resident.id);
    }
  }

  /** 町民詳細ダイアログの住所タップ用。ダイアログを閉じて地図表示に切り替える。 */
  function showResidentOnMap(resident: ResidentModel) {
    setDetailId(null);
    setView("map");
    jumpToResidentOnMap(resident);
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

        {/*
          地図表示中だけ出す。一覧表示では検索文字がそのまま下の一覧を絞り込むので、
          ここに同じ候補を重ねて出すと二度手間になる。
        */}
        {view === "map" && keyword.trim() && (
          <div className="mt-2 max-h-52 overflow-y-auto rounded-input border border-line-strong bg-white shadow-card">
            {filtered.length === 0 ? (
              <p className="p-3 text-sm text-text-secondary">該当する町民がいません</p>
            ) : (
              filtered.slice(0, 8).map((r) => (
                <button
                  key={r.id}
                  onClick={() => jumpToResidentOnMap(r)}
                  className="flex w-full flex-col items-start gap-0.5 border-b border-line px-3 py-2 text-left last:border-b-0"
                >
                  <span className="font-semibold">{r.name}</span>
                  {typeof r.latitude === "number" ? (
                    r.address && <span className="text-xs text-text-secondary">{r.address}</span>
                  ) : (
                    <span className="text-xs text-warning">
                      {r.address ? "地図の位置が未指定（タップして指定）" : "住所未登録（タップして地図に置く）"}
                    </span>
                  )}
                </button>
              ))
            )}
          </div>
        )}

        <div className="mt-2 flex flex-wrap gap-2">
          <button
            onClick={() => setLevelFilter(null)}
            aria-pressed={levelFilter === null}
            className={`flex h-10 items-center gap-1.5 rounded-chip border bg-white px-3 text-sm font-bold ${
              levelFilter === null ? "border-primary-blue bg-blue-weak text-primary-blue" : "border-line-strong text-text-secondary"
            }`}
          >
            全員
            <span className="text-xs font-normal">{residents.length}</span>
          </button>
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
            focusRequest={focusRequest}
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
                      この場所の住所を調べています（座標をOpenStreetMapへ送信します）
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
        <div className="relative min-h-0 flex-1">
        <div ref={listContainerRef} className="h-full overflow-y-auto p-4 pr-11">
          {filtered.length > 0 && (
            <div className="mb-3 flex items-center justify-end gap-1.5 text-sm">
              <span className="text-text-secondary">並び替え：</span>
              <button
                onClick={() => setSortByName(false)}
                className={`rounded-chip border px-2.5 py-1 font-semibold ${
                  !sortByName ? "border-primary-blue bg-blue-weak text-primary-blue" : "border-line-strong text-text-secondary"
                }`}
              >
                登録順
              </button>
              <button
                onClick={() => setSortByName(true)}
                className={`rounded-chip border px-2.5 py-1 font-semibold ${
                  sortByName ? "border-primary-blue bg-blue-weak text-primary-blue" : "border-line-strong text-text-secondary"
                }`}
              >
                あいうえお順
              </button>
            </div>
          )}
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
                  <div
                    key={r.id}
                    data-kana-row={kanaRowOf(r.nameKana)}
                    className="rounded-card bg-white px-4 py-3.5 shadow-card"
                  >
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

        {residents.length > 0 && (
          <div className="absolute inset-y-0 right-0 flex w-9 flex-col items-center justify-center gap-1 py-4">
            {[...gojuonRows, otherRow].map((row) => (
              <button
                key={row}
                onClick={() => jumpToRow(row)}
                aria-label={`${row}行へ移動`}
                className="flex h-7 w-9 items-center justify-center text-sm font-bold text-primary-blue"
              >
                {row}
              </button>
            ))}
          </div>
        )}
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
        onShowOnMap={showResidentOnMap}
      />
    </div>
  );
}
