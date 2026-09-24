import type { MemoLinkTarget } from "@/types/models";

/**
 * AI自動分類サービス（プロトタイプ用モック）。ai_classification_service.dart の移植。
 * キーワードベースのヒューリスティックで、紐づけ先（MemoLinkTarget）を複数提案できる
 * （分類確認画面で複数選択できるようにしたため、一致したものは全部候補として返す）。
 * 本番ではClaude API経由に置き換える。
 *
 * 何にも一致しなければ「メモ」だけを返す（未分類＝ただのメモという扱い）。
 */
const keywordPriority: { target: MemoLinkTarget; keywords: string[] }[] = [
  { target: "gikai_question", keywords: ["一般質問", "質問で取り上げ", "政策", "議会で質問"] },
  { target: "gikai_inspection", keywords: ["視察", "研修", "視察先", "視察報告"] },
  { target: "gikai_expense", keywords: ["領収書", "経費", "支出", "購入した", "政務活動費"] },
  { target: "todo", keywords: ["連絡する", "確認する", "提出する", "作成する", "しなければ", "やらないと"] },
  { target: "calendar", keywords: ["明日", "来週", "今度の", "時に", "会議", "懇談会", "本会議"] },
  { target: "consultation", keywords: ["相談", "要望", "陳情", "困って", "直して", "直して欲しい"] },
];

export function classify(content: string): { linkTargets: MemoLinkTarget[]; confidence: number } {
  const matched = keywordPriority
    .filter(({ keywords }) => keywords.some((kw) => content.includes(kw)))
    .map(({ target }) => target);
  if (matched.length === 0) return { linkTargets: ["memo"], confidence: 0.4 };
  return { linkTargets: matched, confidence: 0.75 };
}
