"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { navItems, isCurrentPath } from "@/components/navItems";

/**
 * Flutter版 lib/shared/widgets/main_shell.dart の移植。
 * Flutter版はIndexedStackによるローカルstateタブ切替でURLを持たなかったが、
 * output:'export'では複数の静的ルートを持たせるコストがほぼゼロなので、
 * 4タブそれぞれに実URLを与える（意図的な改善、移行計画で明示済み）。
 *
 * 1024px以上ではSideNav（PC幅の左サイドバー）が同じ4項目を担うため、
 * 二重にナビが出ないようこちらを隠す。
 */
export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      data-testid="bottom-nav"
      className="sticky bottom-0 z-30 flex h-[68px] shrink-0 items-stretch justify-around bg-white shadow-[0_-3px_16px_rgba(21,101,192,0.12)] lg:hidden"
    >
      {navItems.map(({ href, icon: Icon, label }) => {
        /*
         * SideNav と同じ判定を使う。素の === だと trailingSlash:true が付ける
         * 末尾スラッシュのせいでホーム以外が永久に一致せず、選択中のタブが光らない。
         *
         * 出る場所は (tabs) レイアウト配下の4画面と、404画面（app/not-found.tsx が
         * (tabs)の外にあるため自前で置いている）。よって "/settings/存在しないページ/"
         * のようなパスでも描画され、そこでは前方一致が効いて設定タブが光る。
         */
        const selected = isCurrentPath(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={selected ? "page" : undefined}
            className="flex flex-1 flex-col items-center justify-center gap-0.5"
          >
            <div
              className={`flex h-9 w-14 items-center justify-center rounded-chip transition-colors ${
                selected ? "bg-brand-green/12" : ""
              }`}
            >
              <Icon
                size={22}
                className={selected ? "text-brand-green" : "text-text-secondary"}
              />
            </div>
            <span
              className={`text-xs ${
                selected ? "font-bold text-brand-green" : "text-text-secondary"
              }`}
            >
              {label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
