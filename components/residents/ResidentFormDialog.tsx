"use client";

import { useRef, useState } from "react";
import { Loader2, MapPin } from "lucide-react";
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
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingResident: ResidentModel | null;
}) {
  const addResident = useAppStore((s) => s.addResident);
  const updateResident = useAppStore((s) => s.updateResident);
  const removeResident = useAppStore((s) => s.removeResident);

  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [memo, setMemo] = useState("");
  const [supportLevel, setSupportLevel] = useState<ResidentSupportLevel>("neutral");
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
      setAddress(editingResident?.address ?? "");
      setPhone(editingResident?.phone ?? "");
      setMemo(editingResident?.memo ?? "");
      setSupportLevel(editingResident?.supportLevel ?? "neutral");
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
    let located: { latitude: number | null; longitude: number | null } | null = null;
    if (addressChanged) {
      if (!trimmedAddress) {
        // 住所を消したなら地図からも下ろす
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
            className="px-3 py-2 text-text-secondary"
          >
            キャンセル
          </button>
          <button
            onClick={save}
            disabled={!name.trim() || locating}
            className="flex items-center gap-1.5 rounded-input bg-brand-green px-4 py-2 font-semibold text-white disabled:opacity-40"
          >
            {locating && <Loader2 size={16} className="animate-spin" />}
            {locating ? "場所を調べています" : "保存"}
          </button>
        </>
      }
    >
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="お名前 *"
        aria-label="お名前"
        className="h-tap-target rounded-input bg-neutral-gray px-3 outline-none focus:ring-2 focus:ring-brand-green"
      />
      <input
        value={address}
        onChange={(e) => setAddress(e.target.value)}
        placeholder="住所（任意）"
        aria-label="住所"
        className="h-tap-target rounded-input bg-neutral-gray px-3 outline-none focus:ring-2 focus:ring-brand-green"
      />
      <p className="flex items-start gap-1.5 text-xs leading-relaxed text-text-secondary">
        <MapPin size={13} className="mt-0.5 shrink-0" />
        住所を入れると地図に表示します。番地まで特定できないこともあるので、そのときは地図をタップして位置を直してください。
      </p>
      <input
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        placeholder="電話番号（任意）"
        aria-label="電話番号"
        className="h-tap-target rounded-input bg-neutral-gray px-3 outline-none focus:ring-2 focus:ring-brand-green"
      />

      <div>
        <p className="mb-1.5 text-sm font-semibold text-text-secondary">支持の見込み</p>
        <div className="flex flex-wrap gap-2">
          {residentSupportLevels.map((level) => (
            <button
              key={level}
              type="button"
              onClick={() => setSupportLevel(level)}
              className={`flex items-center gap-1.5 rounded-chip border px-3 py-1.5 text-sm font-semibold ${
                supportLevel === level
                  ? "border-brand-green bg-brand-green/10 text-brand-green"
                  : "border-neutral-gray text-text-secondary"
              }`}
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: residentSupportColors[level] }}
              />
              {residentSupportLabels[level]}
            </button>
          ))}
        </div>
      </div>

      <textarea
        value={memo}
        onChange={(e) => setMemo(e.target.value)}
        rows={3}
        placeholder="メモ（任意）"
        aria-label="メモ"
        className="rounded-input bg-neutral-gray p-3 outline-none focus:ring-2 focus:ring-brand-green"
      />
    </Dialog>
  );
}
