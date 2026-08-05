import { Headset, Home, ClipboardList, Settings } from "lucide-react";

/**
 * グローバルナビの4項目。スマホ幅の下部タブ（BottomNav）とPC幅の
 * サイドバー（SideNav）が同じ配列を参照する。
 *
 * 2箇所に項目を書くと「下部タブには議会準備があるのにサイドバーには無い」
 * といった食い違いが起きるため、順序も含めてここを唯一の定義とする。
 * 項目を増やす場合は両方のUIで収まるかを確認すること（下部タブは
 * 4つで横幅いっぱいなので、5つ目からはラベルが窮屈になる）。
 */
export const navItems = [
  { href: "/secretary", icon: Headset, label: "秘書" },
  { href: "/", icon: Home, label: "ホーム" },
  { href: "/council-prep", icon: ClipboardList, label: "議会準備" },
  { href: "/settings", icon: Settings, label: "設定" },
] as const;

/**
 * ナビ項目が現在地かどうか。
 *
 * next.config.ts が trailingSlash:true なので usePathname() は "/settings/" の
 * ように末尾スラッシュ付きで返る。href 側は "/settings" なので、素の === で
 * 比べるとホーム("/")以外は永久に一致しない。両方から末尾スラッシュを落として比べる。
 *
 * BottomNav は意図的にこれを使わず、素の === のままにしてある。下部タブは
 * スマホ幅での見た目を1pxも変えない制約下にあり（verify:narrow が画素比較で
 * 担保している）、ハイライトを直すと画素が変わってしまうため。
 * 下部タブ側の同じ不具合は別課題として backlog.md に起票済み。
 */
export function isCurrentPath(pathname: string, href: string): boolean {
  const strip = (p: string) => p.replace(/\/+$/, "") || "/";
  return strip(pathname) === strip(href);
}
