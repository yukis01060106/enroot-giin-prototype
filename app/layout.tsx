import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { ToastHost } from "@/components/ToastHost";
import { HydrationGate } from "@/components/HydrationGate";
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
 * 画面幅が480pxを超える場合（タブレット横向き・デスクトップブラウザ等）は
 * コンテンツを中央揃え・幅制限してレターボックス表示する。スマートフォン実機では
 * 閾値を下回るため素通しで表示される。Flutter版のResponsiveFrameと同じ挙動を
 * MediaQuery相当のJSを使わず純粋なCSSで実現する。
 */
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ja" className={notoSansJP.variable}>
      <body className="font-sans antialiased bg-primary-blue">
        <div className="app-frame app-shell-width mx-auto h-dvh w-full overflow-hidden bg-scaffold-bg text-text-primary">
          <HydrationGate>{children}</HydrationGate>
        </div>
        <ToastHost />
      </body>
    </html>
  );
}
