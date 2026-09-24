"use client";

import { useState } from "react";
import {
  gikaiMemoLinkTargets,
  hasGikaiMemoLinkTarget,
  type MemoLinkTarget,
  type MemoLinkTopLevelKey,
} from "@/types/models";

/**
 * メモの「紐づけ先」複数選択チップの開閉・トグルロジック。
 *
 * 音声・写真の分類確認画面（app/memo/capture/page.tsx）とメモ編集ダイアログ
 * （components/memo/MemoFormDialog.tsx）が、それぞれ独立に同じトグル処理
 * （上位グループのon/off、議会準備を選んだ時の内訳の扱い）を実装していた
 * ため、ここに1本化する。
 */
export function useMemoLinkTargetsToggle(initial: MemoLinkTarget[] = ["memo"]) {
  const [linkTargets, setLinkTargets] = useState<Set<MemoLinkTarget>>(new Set(initial));

  const gikaiActive = hasGikaiMemoLinkTarget([...linkTargets]);

  function toggleTopLevel(key: MemoLinkTopLevelKey) {
    setLinkTargets((prev) => {
      const next = new Set(prev);
      if (key === "gikai") {
        // 既に議会準備のどれかを選んでいるなら全部外す、無ければ一般質問を既定で入れる
        if (hasGikaiMemoLinkTarget([...next])) {
          for (const t of gikaiMemoLinkTargets) next.delete(t);
        } else {
          next.add("gikai_question");
        }
      } else if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  function toggleGikaiSub(target: MemoLinkTarget) {
    setLinkTargets((prev) => {
      const next = new Set(prev);
      if (next.has(target)) next.delete(target);
      else next.add(target);
      return next;
    });
  }

  return { linkTargets, setLinkTargets, gikaiActive, toggleTopLevel, toggleGikaiSub };
}
