import { Headset, Home, Trees, MessageSquare, Settings } from "lucide-react";

/**
 * グローバルナビの5項目。スマホ幅の下部タブ（BottomNav）とPC幅の
 * サイドバー（SideNav）が同じ配列を参照する。
 *
 * 2箇所に項目を書くと「下部タブにはコミュニティがあるのにサイドバーには無い」
 * といった食い違いが起きるため、順序も含めてここを唯一の定義とする。
 * 議会準備はここから外れたが、ホーム画面の「できること」一覧からは
 * 引き続き開ける（app/(tabs)/page.tsx の featureRows）。
 */
export const navItems = [
  { href: "/", icon: Home, label: "ホーム" },
  { href: "/community", icon: Trees, label: "コミュニティ" },
  { href: "/chat", icon: MessageSquare, label: "チャット" },
  { href: "/secretary", icon: Headset, label: "秘書" },
  { href: "/settings", icon: Settings, label: "設定" },
] as const;

/**
 * ナビ項目が現在地かどうか。BottomNav と SideNav が共有する。
 *
 * next.config.ts が trailingSlash:true なので usePathname() は "/settings/" の
 * ように末尾スラッシュ付きで返る。href 側は "/settings" なので、素の === で
 * 比べるとホーム("/")以外は永久に一致しない。両方から末尾スラッシュを落として比べる。
 *
 * 一致は完全一致ではなく前方一致にしている。SideNav はルートレイアウトにあり
 * 全画面に出るため、完全一致だと /settings/profile/ のような子ページで
 * どの項目も光らず、「今どこに居るのか」がナビから読めなくなるため。
 *
 * 前方一致は必ずスラッシュ区切りで判定する。素の startsWith だと href "/settings" が
 * "/settings-foo" にも一致してしまう。
 *
 * ホーム("/")だけは完全一致に限る。"/" は全パスの接頭辞なので、前方一致にすると
 * どの画面でもホームが光ってしまう。
 *
 * strip() が落とすのは末尾の連続スラッシュ全部で、"/settings//" のような
 * 壊れた表記も "/settings" と同じ扱いになる。そういうパスは静的書き出しに
 * 存在しないので404画面になるが、そこで設定タブが光るのは前方一致の考え方
 * （設定の配下に居る）と矛盾しないため、あえて厳密化していない。
 */
export function isCurrentPath(pathname: string, href: string): boolean {
  const strip = (p: string) => p.replace(/\/+$/, "") || "/";
  const current = strip(pathname);
  const target = strip(href);

  if (target === "/") return current === "/";
  return current === target || current.startsWith(`${target}/`);
}
