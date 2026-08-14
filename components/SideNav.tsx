"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { navItems, isCurrentPath } from "@/components/navItems";

/**
 * PC幅（1024px以上）の左固定サイドバー。BottomNavと同じ4項目・同じ選択判定・
 * 同じ配色（選択中は primary-blue）で、幅によってどちらか一方だけが出る。
 *
 * 1024px未満では常に非表示。スマホ・タブレット縦では従来どおり下部タブが
 * ナビを担い、この幅での見た目は1pxも変えない（verify:narrowで担保）。
 *
 * ログイン・アカウント作成・オンボーディングの各画面では出さない。まだアプリを
 * 使い始めていない段階で各機能への導線が見えていると、初期設定を飛ばして迷子に
 * なるため（AuthGate・TabsLayoutが未完了時に送り返す設計と揃える）。
 *
 * 判定にストアを使わずパス名だけで見ているのは、この部品が HydrationGate の
 * 外側にあるため。localStorage の読み込み前後で結果が変わる値を参照すると
 * ハイドレーションの不一致を招く。
 *
 * no-print を付けているのは、経費報告書・インボイスの印刷がPC幅から実行され、
 * 付けないと紙の左端に240pxのナビ帯が載って本文がその分狭くなるため。
 * 画面上のヘッダーやボタンを印刷から外している既存の扱いに揃える。
 */
export function SideNav() {
  const pathname = usePathname();

  // trailingSlash:true のため pathname は "/onboarding/" で返る。素の === だと
  // 一致せず、初期設定中もサイドバーが出てしまう（isCurrentPathで吸収する）。
  const hiddenOn = ["/onboarding", "/login", "/signup"];
  if (hiddenOn.some((path) => isCurrentPath(pathname, path))) return null;

  return (
    <nav
      data-testid="side-nav"
      aria-label="メインメニュー"
      className="no-print hidden w-60 shrink-0 flex-col gap-1 border-r border-line-strong bg-white p-3 lg:flex"
    >
      <p className="mb-2 px-3 pt-3 text-lg font-bold text-primary-blue">En Root</p>

      {navItems.map(({ href, icon: Icon, label }) => {
        const selected = isCurrentPath(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={selected ? "page" : undefined}
            /* 下部タブと同じ考え方で、現在地は縁の線と文字色で示す（こちらは左辺） */
            className={`flex h-tap-target items-center gap-3 rounded-input border-l-[3px] px-3 transition-colors ${
              selected
                ? "border-primary-blue bg-blue-weak font-bold text-primary-blue"
                : "border-transparent text-text-secondary hover:bg-neutral-gray"
            }`}
          >
            <Icon size={22} className={selected ? "text-primary-blue" : "text-text-secondary"} />
            <span className="text-base">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
