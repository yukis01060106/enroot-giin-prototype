import Link from "next/link";
import { Home, SearchX } from "lucide-react";
import { BottomNav } from "@/components/BottomNav";

/**
 * 404画面。これが無いとNext.js組み込みのフォールバック（英語・白背景・ナビ無し）が
 * そのまま出てしまい、アドレスを打ち間違えた議員が「アプリが壊れた」と感じる状態だった。
 *
 * ルートレイアウト配下でレンダリングされるため、PC幅の左サイドバーは自動で付く。
 * 下部タブは(tabs)グループのレイアウトが持っていてここには届かないので、自前で置く。
 * どのタブにも一致しないパスなので、選択中の項目は光らない（それが正しい状態）。
 */
export default function NotFound() {
  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center bg-gradient-primary px-4 text-white">
        <h1 className="text-lg font-bold">ページが見つかりません</h1>
      </header>

      <div className="flex-1 overflow-y-auto p-4">
        <div className="content-prose">
          <div className="rounded-card bg-white p-6 text-center shadow-card">
            <SearchX size={44} className="mx-auto text-text-secondary" />
            <p className="mt-4 text-lg font-bold">お探しのページは見つかりませんでした</p>
            <p className="mt-2 text-sm leading-relaxed text-text-secondary">
              アドレスが変わったか、削除された可能性があります。
              <br />
              下のボタンからホームに戻れます。
            </p>
          </div>

          <Link
            href="/"
            className="content-action mt-6 flex h-tap-target items-center justify-center gap-2 rounded-input bg-brand-green font-bold text-white"
          >
            <Home size={20} />
            ホームに戻る
          </Link>
        </div>
      </div>

      <BottomNav />
    </div>
  );
}
