import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { ToastHost } from "@/components/ToastHost";
import { HydrationGate } from "@/components/HydrationGate";
import { AuthGate } from "@/components/AuthGate";
import { SessionExpiry } from "@/components/SessionExpiry";
import { ResidentsAutoLock } from "@/components/ResidentsAutoLock";
import { PrivacyNoticeDialog } from "@/components/PrivacyNoticeDialog";
import { ScreenshotDeterrence } from "@/components/ScreenshotDeterrence";
import { SideNav } from "@/components/SideNav";
import { BottomNav } from "@/components/BottomNav";
import { basePath, withBasePath } from "@/lib/basePath";
import "./globals.css";

/*
 * Flutter版で一度FOUT（読み込み中に文字化けが一瞬見える）バグを踏んで修正した
 * 経緯があるため、確実にセルフホストされるnext/font/localを最初から採用する。
 * サブセット済み（日本語実用範囲＋ラテン文字。CJK統合漢字を含めても元の5.7MBから
 * 4.5MBまで削減済み）のファイルをそのまま流用し、再サブセット化はしない。
 */
const notoSansJP = localFont({
  src: [
    { path: "./fonts/NotoSansJP-Regular.ttf", weight: "400", style: "normal" },
    { path: "./fonts/NotoSansJP-Bold.ttf", weight: "700", style: "normal" },
  ],
  variable: "--font-noto-sans-jp",
  display: "swap",
});

export const metadata: Metadata = {
  title: "En Root ─ 議員エディション",
  description: "地方議員のための活動管理・AI秘書アプリ",
  applicationName: "En Root",
  /*
   * PWAマニフェストへの参照。app/manifest.ts がビルド時に
   * /manifest.webmanifest として出力される。ここもmanifestの中身と同様、
   * basePathは自動付与されないためwithBasePath()を通す。
   */
  manifest: withBasePath("/manifest.webmanifest"),
  /*
   * iOS Safariはマニフェストのicons/nameをホーム画面追加時に参照しないため、
   * apple-touch-icon と apple-mobile-web-app-* を別途出す必要がある
   * （Androidはマニフェストだけで足りる）。
   */
  appleWebApp: {
    capable: true,
    title: "En Root",
    /*
     * black-translucentにするとコンテンツがステータスバーの下まで回り込む。
     * このアプリはh-dvh固定シェル＋内側スクロール構成でsafe-areaを考慮していないため、
     * ヘッダーがステータスバーに隠れる。既存レイアウトを壊さないdefaultにする。
     */
    statusBarStyle: "default",
  },
  other: {
    /*
     * appleWebApp.capable:true から Next.js 16 が出すのは新名称の
     * <meta name="mobile-web-app-capable"> だけで、旧名称は出力されない
     * （実ビルドのheadで確認済み）。iOS Safariがマニフェストのdisplay:standaloneを
     * 見るようになったのは16.4以降で、それ以前はこの旧metaがスタンドアロン起動の
     * 条件だった。旧端末を使う議員が「ホーム画面から開いたのにSafariのタブで開く」
     * 状態になるのを避けるため、旧名称も明示的に出す。
     */
    "apple-mobile-web-app-capable": "yes",
  },
  /*
   * basePathが有効なとき（gh-pagesビルド）だけfaviconを明示宣言する。
   *
   * Next.jsのresolve-metadata.js内 isFavicon() が
   *   icon.url === '/favicon.ico' || icon.url.startsWith('/favicon.ico?')
   * というリテラル一致で判定しているため、basePathが付くと app/favicon.ico の
   * ファイル規約がfaviconとして認識されず、<link rel="icon"> が1本も出なくなる。
   * 一方 basePathなしの通常ビルドでは規約側のlink（ハッシュ付き）が正しく出るので、
   * ここで足すと同じファイルへのlinkが二重に並んでしまう。
   * よって「壊れている側だけ補う」条件付き宣言にしている。
   */
  icons: {
    icon: [
      ...(basePath ? [{ url: withBasePath("/favicon.ico"), sizes: "any", type: "image/x-icon" }] : []),
      { url: withBasePath("/icons/icon-192.png"), sizes: "192x192", type: "image/png" },
      { url: withBasePath("/icons/icon-512.png"), sizes: "512x512", type: "image/png" },
      { url: withBasePath("/icons/icon.svg"), type: "image/svg+xml" },
    ],
    apple: [{ url: withBasePath("/icons/apple-touch-icon.png"), sizes: "180x180" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#1565c0",
  width: "device-width",
  initialScale: 1,
};

/**
 * アプリシェル。本文はどの画面幅でもブラウザ幅いっぱいに広がる。
 * 変わるのはナビの位置だけ。
 *
 * 1023px以下: ナビは本文下部の下部タブ（BottomNav）。
 * 1024px以上: 左に固定サイドバー（SideNav）が出て、下部タブは重複するため隠れる。
 *
 * 以前は1023px以下を480→640→768pxで中央寄せするレターボックス表示にしていたが、
 * タブレット幅で左右に何もない帯が残るだけなので撤去した（globals.css の
 * app-shell-width ごと削除済み）。中身の読みやすさの上限は content-prose /
 * content-form / content-action が個別に持っており、そちらは残している。
 *
 * 背景は全幅で scaffold-bg。以前は body を primary-blue で塗り、幅制限の外側を
 * 青い帯として見せていたが、本文が全幅に広がると帯が出る余地がない。
 */
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ja" className={notoSansJP.variable}>
      <body className="font-sans antialiased bg-scaffold-bg">
        <div className="app-frame flex h-dvh w-full overflow-hidden bg-scaffold-bg text-text-primary">
          <SideNav />
          {/*
            min-w-0 が無いとflexアイテムの既定 min-width:auto により、中身の
            長いテキストや横スクロール領域に押されて本文が画面外へはみ出す。
          */}
          <div
            data-testid="app-shell-content"
            className="app-shell-content flex min-w-0 flex-1 flex-col overflow-hidden"
          >
            {/*
              ナビは画面ごとの認証状態を待たずに出す（SideNavと同じ考え方。
              BottomNavもストアを読まずpathnameだけで判定するため、
              HydrationGateの外に置いてもハイドレーション不一致を起こさない）。
              以前は(tabs)レイアウト配下の5画面だけに出していたが、カレンダーや
              つながりの詳細など他の画面からもワンタップで別機能へ移れるように、
              認証後の全画面で常時表示する形に変えた。
            */}
            <div className="min-h-0 flex-1 overflow-hidden">
              <HydrationGate>
                {/*
                  ログインしていない間はアプリ本体に入れない。静的サイトなので
                  middlewareが使えず、オンボーディング判定と同じくクライアント側で
                  振り分ける（AuthGate内のコメント参照）。
                */}
                <AuthGate>
                  <SessionExpiry />
                  <ResidentsAutoLock />
                  <PrivacyNoticeDialog />
                  {children}
                </AuthGate>
              </HydrationGate>
            </div>
            <BottomNav />
          </div>
        </div>
        <ToastHost />
        {/*
          スクショ・写り込みの抑止。ログイン画面も含めて常に効かせたいので
          HydrationGate の外側に置く（ストアを読まないのでハイドレーションには影響しない）。
        */}
        <ScreenshotDeterrence />
      </body>
    </html>
  );
}
