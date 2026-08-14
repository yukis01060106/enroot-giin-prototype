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

/** Nominatim が返す住所の内訳。日本で入ってくることのあるキーだけ拾う。 */
interface NominatimAddress {
  province?: string;
  state?: string;
  city?: string;
  town?: string;
  village?: string;
  county?: string;
  city_district?: string;
  suburb?: string;
  quarter?: string;
  neighbourhood?: string;
  hamlet?: string;
  house_number?: string;
}

export interface ReverseGeocodeResult {
  /** 県→市→町→番地の順に組み直した住所。 */
  address: string;
}

/**
 * 座標から住所を求める（逆ジオコーディング）。地図をタップした場所で
 * 町民を追加するときに使う。
 *
 * 住所が組み立てられなければ null を返す（例外は投げない）。名前さえあれば
 * 登録は成立するので、住所が取れなくても呼び出し側は止めない。
 */
export async function reverseGeocode(
  latitude: number,
  longitude: number
): Promise<ReverseGeocodeResult | null> {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;

  const url = new URL("https://nominatim.openstreetmap.org/reverse");
  url.searchParams.set("lat", String(latitude));
  url.searchParams.set("lon", String(longitude));
  url.searchParams.set("format", "jsonv2");
  // 18 は建物のレベル。これより粗いと番地が落ちて町名までしか返らない
  url.searchParams.set("zoom", "18");
  url.searchParams.set("accept-language", "ja");

  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json", "X-Requested-With": USER_AGENT_NOTE },
    });
    if (!res.ok) return null;
    const json: unknown = await res.json();
    const address = formatJapaneseAddress((json as { address?: NominatimAddress } | null)?.address);
    return address ? { address } : null;
  } catch {
    return null;
  }
}

/**
 * 住所の内訳を日本の住所の並びに組み直す。
 *
 * display_name をそのまま使わないのは、「1, 本町, 大牟田市, 福岡県, 836-0843, 日本」の
 * ように小さい単位から並び、国名や郵便番号まで入ってくるため。議員がそのまま
 * 台帳に使える形（福岡県大牟田市本町1）にする。
 */
function formatJapaneseAddress(address: NominatimAddress | undefined): string | null {
  if (!address) return null;

  const parts = [
    address.province ?? address.state,
    address.city ?? address.town ?? address.village ?? address.county,
    address.city_district,
    address.suburb,
    address.quarter,
    address.neighbourhood ?? address.hamlet,
    address.house_number,
  ];

  // 同じ語が2つの階層に入ることがある（suburb と quarter が両方「本町」など）
  const seen = new Set<string>();
  const kept = parts.filter((part): part is string => {
    if (!part || seen.has(part)) return false;
    seen.add(part);
    return true;
  });

  return kept.length > 0 ? kept.join("") : null;
}
