"use client";

import { useEffect } from "react";

/**
 * この画面では印刷を許可する、という目印。
 *
 * 画面の持ち出し経路をふさぐため、既定では印刷すると本文が出ない
 * （globals.css の @media print を参照）。ただし報告書・請求書は印刷そのものが
 * 機能なので、それらの画面だけこの部品を置いて解除する。
 *
 * 解除の目印を html 要素に付けているのは、@media print の指定が本文全体（.app-frame）
 * にかかっており、その祖先で判定する必要があるため。
 */
export function PrintAllowed() {
  useEffect(() => {
    document.documentElement.classList.add("print-allowed");
    return () => document.documentElement.classList.remove("print-allowed");
  }, []);

  return null;
}
