"use client";

import { useRef, useState } from "react";
import { Loader2, Lock, MapPin } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { useAppStore } from "@/store/appStore";
import { geocodeAddress } from "@/lib/geocodeService";
import { showToast } from "@/lib/notReady";
import {
  residentSupportLabels,
  residentSupportLevels,
  residentSupportColors,
  type ResidentModel,
  type ResidentSupportLevel,
} from "@/types/models";

/**
 * 町民の追加・編集ダイアログ。名刺の PersonFormDialog と同じ
 * 「1つのフォームを add/edit で使い回す」形にそろえている。
 *
 * 住所から座標を引く処理（ジオコーディング）はここで行う。日本の住所は
 * 番地まで当たらないことがあるので、失敗しても登録自体は通し、地図をタップして
 * 手で置き直せる旨を伝える。
 */
export function ResidentFormDialog({
  open,
  onOpenChange,
  editingResident,
  initialAddress,
  initialLocation,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingResident: ResidentModel | null;
  /** 追加のとき、あらかじめ入れておく住所（地図をタップして逆引きしたもの）。 */
  initialAddress?: string;
  /**
   * 追加のとき、地図で指した座標。これがあるときは住所から座標を引き直さない。
   * 議員が実際にその家を指した座標のほうが、住所の変換結果より確かなため。
   */
  initialLocation?: { latitude: number; longitude: number };
}) {
  const addResident = useAppStore((s) => s.addResident);
  const updateResident = useAppStore((s) => s.updateResident);
  const removeResident = useAppStore((s) => s.removeResident);

  const [name, setName] = useState("");
  const [nameKana, setNameKana] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [memo, setMemo] = useState("");
  const [supportLevel, setSupportLevel] = useState<ResidentSupportLevel>("neutral");
  /*
   * 住所からの自動位置検索（ジオコーディング）は、住所をOpenStreetMap（Nominatim）
   * という外部サービスへ送信して初めて成立する。「外部には送信されません」という
   * 下の注記と食い違わないよう、既定はオフにし、明示的にチェックしたときだけ送る。
   * 毎回チェックし直す形にしているのは、この画面を開くたびに前回の同意が
   * 引き継がれて「気づかず送信していた」ことにならないようにするため。
   */
  const [geocodeConsent, setGeocodeConsent] = useState(false);
  const [locating, setLocating] = useState(false);
  /*
   * 住所→座標の問い合わせは1〜3秒かかる。その間にキャンセルされても await から
   * 戻ってきた続きは走るため、印を持たせて書き込みを取りやめる。放置すると、
   * 取り消したはずの住所が保存されたり、直後に開いた追加フォームが勝手に
   * 閉じたりする。
   */
  const saveGenerationRef = useRef(0);

  // 開くたびに、追加なら空・編集なら現在値でフォームを初期化する
  // （このリポジトリで一貫して使っている「前回値との比較」パターン）。
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setName(editingResident?.name ?? "");
      setNameKana(editingResident?.nameKana ?? "");
      setAddress(editingResident?.address ?? initialAddress ?? "");
      setPhone(editingResident?.phone ?? "");
      setMemo(editingResident?.memo ?? "");
      setSupportLevel(editingResident?.supportLevel ?? "neutral");
      setGeocodeConsent(false);
    }
  }

  async function save() {
    if (!name.trim()) return;
    const generation = ++saveGenerationRef.current;
    const trimmedAddress = address.trim();

    /*
     * 住所が変わったときだけ座標を引き直す。変わっていないのに引くと、
     * 地図をタップして手で直した座標を、保存のたびに上書きしてしまう。
     */
    const addressChanged = trimmedAddress !== (editingResident?.address ?? "").trim();
    /*
     * 地図で場所を指してから開いたときは、その座標をそのまま使う。住所から
     * 引き直すと、議員が指した家とは別の場所（町丁目の代表点など）へピンが
     * 動いてしまう。編集では使わない（既存の座標を触る話ではないため）。
     */
    const pinned = editingResident ? null : (initialLocation ?? null);
    let located: { latitude: number | null; longitude: number | null } | null = null;
    if (pinned) {
      located = pinned;
    } else if (addressChanged) {
      if (!trimmedAddress) {
        // 住所を消したなら地図からも下ろす
        located = { latitude: null, longitude: null };
      } else if (!geocodeConsent) {
        /*
         * 同意が無いときは外部へ問い合わせず、座標には触らない。ただし住所を
         * 変えたのに前の住所の座標を残すと、引っ越し前の家にピンが立ったままに
         * なるので、そちらは落とす（「地図に置く」導線から手動で置き直せる）。
         */
        located = { latitude: null, longitude: null };
      } else {
        setLocating(true);
        const result = await geocodeAddress(trimmedAddress);
        // 待っている間にキャンセル・再操作されていたら、この保存は捨てる
        if (generation !== saveGenerationRef.current) return;
        setLocating(false);
        if (result) {
          located = { latitude: result.latitude, longitude: result.longitude };
        } else {
          /*
           * 住所を変えたのに特定できなかった場合、前の住所の座標を残すと
           * 引っ越し前の家にピンが立ったままになる。しかも座標があるせいで
           * 「地図に置く」の導線（座標が無い人にだけ出す）も現れず、直す手段が
           * 無くなる。座標を落として、手で置き直してもらう。
           */
          located = { latitude: null, longitude: null };
          showToast("住所から場所を特定できませんでした。地図をタップして位置を指定できます");
        }
      }
    }

    /*
     * 空文字は undefined ではなく null で渡す。undefined だと updateResident の
     * 「未指定なら触らない」判定に当たり、住所・電話・メモを消したつもりが
     * 前の値のまま残ってしまう。
     */
    const params = {
      name: name.trim(),
      nameKana: nameKana.trim(),
      address: trimmedAddress,
      phone: phone.trim(),
      memo: memo.trim(),
      supportLevel,
    };

    if (editingResident) {
      updateResident(editingResident.id, { ...params, ...(located ?? {}) });
    } else {
      addResident({
        ...params,
        nameKana: params.nameKana || undefined,
        address: params.address || undefined,
        phone: params.phone || undefined,
        memo: params.memo || undefined,
        ...(located?.latitude != null ? { latitude: located.latitude, longitude: located.longitude! } : {}),
      });
    }
    onOpenChange(false);
  }

  function handleDelete() {
    // 問い合わせ中の保存があれば無効にする
    saveGenerationRef.current += 1;
    setLocating(false);
    if (!editingResident) return;
    removeResident(editingResident.id);
    onOpenChange(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={editingResident ? "町民の情報を編集" : "町民を追加する"}
      footer={
        <>
          {editingResident && (
            <button onClick={handleDelete} className="mr-auto px-3 py-2 font-semibold text-error">
              削除
            </button>
          )}
          <button
            onClick={() => {
              // 問い合わせ中の保存を無効にしてから閉じる
              saveGenerationRef.current += 1;
              setLocating(false);
              onOpenChange(false);
            }}
            className="rounded-input border border-primary-blue bg-white px-4 py-2 font-bold text-primary-blue"
          >
            キャンセル
          </button>
          <button
            onClick={save}
            disabled={!name.trim() || locating}
            className="flex items-center gap-1.5 rounded-input border border-blue-dark bg-primary-blue px-4 py-2 font-bold text-white disabled:border-line-strong disabled:bg-line-strong"
          >
            {locating && <Loader2 size={16} className="animate-spin" />}
            {locating ? "場所を調べています" : "保存"}
          </button>
        </>
      }
    >
      <div>
        <label htmlFor="resident-name" className="mb-1.5 block text-sm font-bold">
          お名前<span className="ml-1.5 text-xs font-bold text-error">必須</span>
        </label>
        <input
          id="resident-name"
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="山本 三郎"
          className="h-tap-target w-full rounded-input border border-line-strong bg-white px-3 outline-none focus:ring-2 focus:ring-primary-blue"
        />
      </div>

      <div>
        <label htmlFor="resident-name-kana" className="mb-1.5 block text-sm font-bold">
          ふりがな
        </label>
        <input
          id="resident-name-kana"
          value={nameKana}
          onChange={(e) => setNameKana(e.target.value)}
          placeholder="やまもと さぶろう"
          className="h-tap-target w-full rounded-input border border-line-strong bg-white px-3 outline-none focus:ring-2 focus:ring-primary-blue"
        />
        <p className="mt-1.5 text-[13px] leading-relaxed text-text-secondary">
          一覧の「あいうえお順」並べ替えに使います。未入力の場合は正しい順番にならないことがあります。
        </p>
      </div>

      <div>
        <label htmlFor="resident-address" className="mb-1.5 block text-sm font-bold">
          ご住所
        </label>
        <input
          id="resident-address"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="大牟田市本町1-2-3"
          className="h-tap-target w-full rounded-input border border-line-strong bg-white px-3 outline-none focus:ring-2 focus:ring-primary-blue"
        />
        <p className="mt-1.5 flex items-start gap-1.5 text-[13px] leading-relaxed text-text-secondary">
          <MapPin size={13} className="mt-1 shrink-0" />
          {/* 地図で指してきたときは座標がもう決まっている。「住所を入れると地図に出る」
              という案内はその場合ずれるので、実際に起きることに言い換える。 */}
          {editingResident || !initialLocation
            ? "地図には自動では表示されません。下のチェックを入れると住所から自動で位置を調べます。チェックしない場合は、地図をタップして手動で位置を指定できます。"
            : "地図でタップした場所に登録します。住所は自動で入れたものなので、違っていれば直してください。"}
        </p>
        {(editingResident || !initialLocation) && (
          <label className="mt-2 flex items-start gap-2 text-[13px] leading-relaxed">
            <input
              type="checkbox"
              checked={geocodeConsent}
              onChange={(e) => setGeocodeConsent(e.target.checked)}
              className="mt-0.5 shrink-0"
            />
            住所から地図の位置を自動で調べる（住所が地図情報サービス「OpenStreetMap」へ送信されます）
          </label>
        )}
      </div>

      <div>
        <label htmlFor="resident-phone" className="mb-1.5 block text-sm font-bold">
          電話番号
        </label>
        <input
          id="resident-phone"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="0944-11-1111"
          className="h-tap-target w-full rounded-input border border-line-strong bg-white px-3 outline-none focus:ring-2 focus:ring-primary-blue"
        />
      </div>

      <div>
        <p className="mb-1.5 text-sm font-bold">支持の見込み</p>
        {/*
         * 4つで1組の択一なので、独立したチップを並べるのではなく1本のセグメントにする。
         * 「必ずどれか1つ」が形から分かり、押す面も画面幅を4等分した分だけ確保できる。
         */}
        <div className="grid grid-cols-4 overflow-hidden rounded-input border border-line-strong">
          {residentSupportLevels.map((level, i) => {
            const selected = supportLevel === level;
            return (
              <button
                key={level}
                type="button"
                onClick={() => setSupportLevel(level)}
                aria-pressed={selected}
                className={`flex h-14 flex-col items-center justify-center gap-1.5 text-sm font-bold ${
                  i > 0 ? "border-l border-line" : ""
                } ${
                  selected
                    ? "bg-blue-weak text-primary-blue shadow-[inset_0_-3px_0_var(--color-primary-blue)]"
                    : "bg-white text-text-secondary"
                }`}
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: residentSupportColors[level] }}
                />
                {residentSupportLabels[level]}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <label htmlFor="resident-memo" className="mb-1.5 block text-sm font-bold">
          メモ
        </label>
        <textarea
          id="resident-memo"
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
          rows={3}
          placeholder="関心のあること、ご家族のこと、次に伺うときの話題など"
          className="w-full rounded-input border border-line-strong bg-white p-3 leading-relaxed outline-none focus:ring-2 focus:ring-primary-blue"
        />
      </div>

      <p className="note-block rounded-[2px]">
        <Lock size={16} className="mt-0.5 shrink-0" />
        <span>
          名前・ふりがな・電話番号・支持の見込み・メモは端末の中だけに保存され、外部には送信されません。住所は、上のチェックを入れた場合のみ地図の位置検索のためにOpenStreetMapへ送信されます。
        </span>
      </p>
    </Dialog>
  );
}
