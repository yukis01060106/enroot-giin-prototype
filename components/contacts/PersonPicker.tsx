"use client";

import { useMemo, useState } from "react";
import { Search, UserRound, X } from "lucide-react";
import { useAppStore } from "@/store/appStore";

/**
 * 記録を「誰の相談か」に紐付けるための人物選択。
 *
 * 相談メモは後から人物詳細の「関連する相談」で読み返すためのものだが、
 * 紐付ける手段がこれまで無く、その欄は恒久的に空だった。記録を残すその場で
 * 選べるのが一番自然なので、分類確認の画面に置く。
 *
 * 名刺が増えると一覧から探すのが辛くなるため、検索を付けて件数を絞る。
 */
export function PersonPicker({
  selectedId,
  onSelect,
}: {
  selectedId: string | null;
  onSelect: (personId: string | null) => void;
}) {
  const persons = useAppStore((s) => s.persons);
  const [keyword, setKeyword] = useState("");

  const selected = persons.find((p) => p.id === selectedId);

  const candidates = useMemo(() => {
    const kw = keyword.trim();
    const list = kw
      ? persons.filter((p) => [p.name, p.organization, p.title].some((v) => v?.includes(kw)))
      : persons;
    // 検索していないときは全部出すと縦に長くなるので、最近登録した順に少しだけ
    return kw ? list.slice(0, 20) : list.slice(0, 6);
  }, [persons, keyword]);

  if (persons.length === 0) return null;

  return (
    <div>
      <p className="mb-1.5 font-bold">関連する人物（任意）</p>

      {selected ? (
        <div className="flex items-center gap-2 rounded-input bg-blue-weak px-3 py-2">
          <UserRound size={16} className="shrink-0 text-primary-blue" />
          <span className="min-w-0 flex-1 truncate font-semibold text-primary-blue">{selected.name}</span>
          <button
            onClick={() => onSelect(null)}
            aria-label="関連する人物の選択を解除"
            className="shrink-0 rounded-full p-1 text-primary-blue"
          >
            <X size={16} />
          </button>
        </div>
      ) : (
        <>
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="名刺から探す"
              aria-label="関連する人物を検索"
              className="h-tap-target w-full rounded-input border border-line-strong bg-white pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-primary-blue"
            />
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {candidates.map((p) => (
              <button
                key={p.id}
                onClick={() => onSelect(p.id)}
                className="rounded-chip border border-line-strong px-3 py-1.5 text-sm font-semibold text-text-secondary"
              >
                {p.name}
              </button>
            ))}
            {candidates.length === 0 && <p className="text-sm text-text-secondary">見つかりませんでした</p>}
          </div>
        </>
      )}
    </div>
  );
}
