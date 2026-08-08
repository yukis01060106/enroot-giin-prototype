/**
 * 住所から緯度経度を求める（ジオコーディング）。
 *
 * OpenStreetMap の Nominatim を使う。地図表示に Leaflet + OpenStreetMap を選んだので、
 * 座標もそれに合わせる（APIキー不要・無料）。Google Maps を使う場合と違って
 * 課金もキー管理も無い代わりに、次の制約がある。
 *
 *   - 利用規約で秒1回までに制限されている。まとめて変換する用途には使えない
 *   - 日本の住所は番地まで当たらないことがある。町丁目までの精度で返ることも多い
 *
 * このため「登録のたびに1件だけ引く」使い方に留め、外れたときは地図をタップして
 * 手で置き直せるようにしてある（app/residents 側）。
 */

/** Nominatim の利用規約上、呼び出し元を名乗る必要がある。 */
const USER_AGENT_NOTE = "EnRoot-Giin/1.0";

export interface GeocodeResult {
  latitude: number;
  longitude: number;
  /** Nominatim が解釈した住所表記。入力と大きく違えば、議員が気づけるように見せる。 */
  displayName: string;
}

/**
 * 住所を1件だけ変換する。見つからなければ null を返す（例外は投げない）。
 *
 * 通信できない・応答が想定と違う場合も null を返す。地図に置けなくても
 * 町民の登録自体は成立させたい（あとから手で置ける）ため、ここで失敗しても
 * 呼び出し側の処理は止めない。
 */
export async function geocodeAddress(address: string): Promise<GeocodeResult | null> {
  const query = address.trim();
  if (!query) return null;

  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", query);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");
  // 日本国内に絞る。同名の地名が海外で当たるのを避ける
  url.searchParams.set("countrycodes", "jp");
  url.searchParams.set("accept-language", "ja");

  try {
    const res = await fetch(url, { headers: { Accept: "application/json", "X-Requested-With": USER_AGENT_NOTE } });
    if (!res.ok) return null;
    const json: unknown = await res.json();
    if (!Array.isArray(json) || json.length === 0) return null;

    const first = json[0] as { lat?: string; lon?: string; display_name?: string };
    const latitude = Number(first.lat);
    const longitude = Number(first.lon);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;

    return { latitude, longitude, displayName: first.display_name ?? query };
  } catch {
    // 通信断・CORS・JSONの形違い。地図に置けないだけで登録は続けられる
    return null;
  }
}
