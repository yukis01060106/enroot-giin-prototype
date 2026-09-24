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
 *
 * ルートレイアウトに置き、認証後の全画面で常時表示する（以前は(tabs)配下の
 * 5画面だけだった）。ログイン・アカウント作成・オンボーディングでは、SideNavと
 * 同じ理由で出さない（各機能への導線が見えると初期設定を飛ばして迷子になるため）。
 */
export function BottomNav() {
  const pathname = usePathname();

  const hiddenOn = ["/onboarding", "/login", "/signup"];
  if (hiddenOn.some((path) => isCurrentPath(pathname, path))) return null;

  return (
    <nav
      data-testid="bottom-nav"
      className="sticky bottom-0 z-30 flex h-[68px] shrink-0 items-stretch justify-around border-t border-line-strong bg-white lg:hidden"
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
            /*
             * 選択中は面を塗らず、上辺の3px線と文字色だけで示す（案A）。
             * -mt-px はナビ上端の1px罫線に3pxの線を重ねるため。付けないと
             * 選択タブだけ1px下にずれて、線が二重に見える。
             */
            className={`-mt-px flex flex-1 flex-col items-center justify-center gap-0.5 border-t-[3px] ${
              selected ? "border-primary-blue" : "border-transparent"
            }`}
          >
            <Icon
              size={22}
              className={selected ? "text-primary-blue" : "text-text-secondary"}
            />
            <span
              className={`text-xs font-bold ${
                selected ? "text-primary-blue" : "text-text-secondary"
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
