import type { MetadataRoute } from "next";
import { withBasePath } from "@/lib/basePath";

/**
 * Webアプリマニフェスト。Next.jsのファイル規約により、ビルド時に
 * /manifest.webmanifest として静的出力される（output:'export'でも
 * Request非依存のRoute Handlerは静的生成されるため成立する）。
 *
 * ここで返すオブジェクトの中身の文字列（start_url/scope/id/icons[].src）は
 * Next.jsのbasePath自動付与の対象外＝素通しで出力される。GitHub Pages配信時は
 * /enroot-giin-prototype/ 配下になるため、next/imageと同じ理屈でwithBasePath()を
 * 手で通す必要がある（lib/basePath.ts のコメント参照）。ここを素の"/"のままにすると
 * gh-pages上でstart_urlがドメイン直下を指し、インストール後の起動で404になる。
 */
/*
 * output:'export' では、この宣言が無いとビルドが
 * 「export const dynamic = "force-static" not configured on route
 *  "/manifest.webmanifest"」で落ちる。
 * manifestのドキュメントには「Request-time APIを使わなければ既定でキャッシュされる」と
 * あるが、静的エクスポート時はRoute Handlerの静的化を明示しないと通らない（Next.js 16.2）。
 * この関数は外部入力を一切見ないため force-static で問題ない。
 */
export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    // idを明示しておくと、将来start_urlを変更してもOSから見たアプリの同一性が
    // 保たれる（省略するとstart_urlがidとして扱われ、変更時に別アプリ扱いになる）。
    id: withBasePath("/"),
    name: "En Root ─ 議員エディション",
    // ホーム画面のアイコン下に出る名前。日本語は1文字が広く、12文字を超えると
    // 端末側で省略されるため短く保つ。
    short_name: "En Root",
    description: "地方議員のための活動管理・AI秘書アプリ",
    lang: "ja",
    dir: "ltr",
    start_url: withBasePath("/"),
    scope: withBasePath("/"),
    display: "standalone",
    /*
     * portrait固定にはしない。アプリシェルは元々スマホ前提だが、タブレット・PC幅への
     * レスポンシブ対応を別途進めており、横向きを塞ぐとその成果が使えなくなるため。
     */
    orientation: "any",
    // ルートレイアウトのviewport.themeColorと同値（--raw-primary-blue）。
    // 片方だけ変えると起動時のスプラッシュとステータスバーで色がずれる。
    theme_color: "#1565c0",
    // 起動スプラッシュの地色。アプリの背景色（--raw-scaffold-bg）に合わせて、
    // スプラッシュから初回描画への切り替わりで色が飛ばないようにする。
    background_color: "#f4f6f9",
    icons: [
      {
        src: withBasePath("/icons/icon-192.png"),
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: withBasePath("/icons/icon-512.png"),
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      /*
       * maskableはOS側が円やスクイークルに切り抜く前提のアイコン。'any'と兼用させず
       * 別エントリにしているのは、兼用（purpose:"any maskable"）にすると通常表示時にも
       * セーフゾーン用の余白が入って図柄が小さく見えるため。
       */
      {
        src: withBasePath("/icons/icon-maskable-512.png"),
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: withBasePath("/icons/icon.svg"),
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
