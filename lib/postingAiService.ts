/**
 * 発信タブ用のAI機能（ハッシュタグ提案）。posting_ai_service.dart の移植。
 * キーワードベースのモック。本番ではClaude API経由の生成に置き換える。
 *
 * 旧「炎上リスクチェック」（キーワード一致でAIが安全/注意を自動判定する機能）は
 * 撤去した。AIが「問題なし」と判定した投稿が実際に炎上した場合の説明責任が
 * 生じ得ることに加え、簡易なキーワード一致では実際のリスクを見抜けないため
 * 誤った安心感を与えかねない。人間が確認する「投稿前チェックリスト」
 * （app/posting/edit/page.tsx）に置き換えている。
 */
const hashtagRules: Record<string, string[]> = {
  相談: ["#住民相談", "#地域の声"],
  道路: ["#道路整備", "#暮らしの安全"],
  子育て: ["#子育て支援", "#教育"],
  一般質問: ["#市議会", "#一般質問"],
  商工: ["#地域経済", "#商工会"],
  懇談: ["#地域交流"],
};

/**
 * プロフィールから自治体名を決める。
 *
 * 以前は提案タグの先頭が「#大牟田市」で決め打ちだったため、他の自治体の議員が
 * 使うと誤った地名のタグが常に出ていた。明示設定（municipality）があればそれを、
 * 無ければ議会名から推定する（「大牟田市議会」→「大牟田市」、「〇〇町議会」→
 * 「〇〇町」、「福岡県議会」→「福岡県」）。どちらからも決められなければ
 * undefined を返し、自治体のタグ自体を出さない（誤った地名を出すよりよい）。
 */
export function resolveMunicipality(profile: {
  municipality?: string;
  councilName?: string;
}): string | undefined {
  const explicit = profile.municipality?.trim();
  if (explicit) return explicit;

  const council = profile.councilName?.trim();
  if (!council) return undefined;

  // 「〇〇市議会」「〇〇町議会」「〇〇県議会」等の接尾辞を落とす
  const withoutSuffix = council.match(/^(.+?[都道府県市区町村])議会$/);
  if (withoutSuffix) return withoutSuffix[1];

  // 議会名ではなく自治体名そのものが入っている場合はそのまま使う
  if (/[都道府県市区町村]$/.test(council)) return council;

  return undefined;
}

/**
 * 「#市政」に相当する汎用タグを自治体の種別から決める。
 *
 * 自治体名を設定可能にしたのに汎用タグだけ「#市政」で固定のままだと、
 * 県議会・町議会の議員に「#福岡県 #市政」のような噛み合わないタグが出る
 * （直そうとしたのと同じ種類の誤りが半分残る）。種別が判別できなければ
 * 何も足さない。
 */
function civicTagFor(municipality: string | undefined): string | undefined {
  if (!municipality) return undefined;
  const bySuffix: Record<string, string> = {
    都: "#都政",
    道: "#道政",
    府: "#府政",
    県: "#県政",
    市: "#市政",
    区: "#区政",
    町: "#町政",
    村: "#村政",
  };
  return bySuffix[municipality.slice(-1)];
}

export function suggestHashtags(content: string, municipality?: string): string[] {
  const tags = new Set<string>();
  if (municipality) tags.add(`#${municipality}`);
  const civicTag = civicTagFor(municipality);
  if (civicTag) tags.add(civicTag);
  for (const [keyword, values] of Object.entries(hashtagRules)) {
    if (content.includes(keyword)) for (const v of values) tags.add(v);
  }
  return [...tags];
}

/**
 * 「美咲と一緒に作る」フロー用の下書き生成モック。
 * 本番ではClaude APIに元テキスト（メモ本文 or 対話内容）を渡して生成する想定だが、
 * 現段階ではテンプレートに当てはめるだけのモック。
 *
 * Facebook（フォーマルな活動報告）とLINE公式（登録者への親しみやすい一言）は
 * 読み手も使われ方も違うため、同じ文面を使い回すのではなく、同じ元ネタから
 * トーンの異なる2種類を生成する。
 */
export interface PlatformDrafts {
  facebook: string;
  line: string;
}

export function generateDraftFromMemo(memoContent: string): PlatformDrafts {
  const trimmed = memoContent.trim();
  return {
    facebook:
      `【活動報告】\n${trimmed}\n\n` +
      "今後も現場の声を大切に、市政に取り組んでまいります。引き続きよろしくお願いいたします。",
    line: `みなさん、こんにちは😊\n\n${trimmed}\n\n` + "これからもみなさんの声を聞きながら頑張ります！",
  };
}

export function generateDraftFromDialogue(topic: string, detail: string): PlatformDrafts {
  const trimmed = topic.trim();
  const detailPart = detail.trim();
  return {
    facebook:
      `【活動報告】\n本日は${trimmed}について活動してまいりました。\n` +
      (detailPart ? `${detailPart}\n\n` : "\n") +
      "皆さまからのお声を今後の活動にしっかり活かしてまいります。引き続きよろしくお願いいたします。",
    line:
      `こんにちは😊\n\n今日は${trimmed}に行ってきました！\n` +
      (detailPart ? `${detailPart}\n\n` : "\n") +
      "またご報告しますね！",
  };
}
