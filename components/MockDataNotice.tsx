import { FlaskConical } from "lucide-react";

/**
 * 「この結果はデモ用のサンプルで、実際に読み取った内容ではありません」を伝える注記。
 *
 * 音声入力・音声メモ・声で名刺追加・写真メモは、録音UI（波紋アニメーション・
 * 変換中スピナー）まで作り込まれている一方で、返ってくる内容は固定文からの
 * 乱択で、話した内容とは無関係。注記が無いと「認識された」ように見えてしまい、
 * 実機デモでそのまま信用されてしまう。
 *
 * 名刺スキャン（app/contacts/scan/page.tsx）だけが以前からこの注記を出していた
 * ので、同じ見た目・同じ言い回しに揃えるためここへ切り出した。
 */
export function MockDataNotice({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-input bg-warning/10 p-3 text-sm text-warning">
      <FlaskConical size={16} className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </div>
  );
}
