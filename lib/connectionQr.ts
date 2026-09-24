/**
 * QRコードでのつながり交換に使う、埋め込み内容のエンコード・デコード。
 *
 * メールアドレスだけのモック交換（addConnection）と違い、QRコードには
 * 相手本人の実際のプロフィール（名前・議会名・メールアドレス）を載せられるため、
 * 読み取り側はハッシュでダミー人物を選ばず、そのまま使う。
 */
export interface ConnectionQrPayload {
  name: string;
  councilName?: string;
  email: string;
}

const QR_PREFIX = "enroot-connect:";

export function encodeConnectionQr(payload: ConnectionQrPayload): string {
  return QR_PREFIX + JSON.stringify(payload);
}

/** 読み取った文字列がこのアプリの名刺QRでなければ null を返す（他アプリのQRを誤って読んでも壊れない）。 */
export function decodeConnectionQr(raw: string): ConnectionQrPayload | null {
  if (!raw.startsWith(QR_PREFIX)) return null;
  try {
    const json: unknown = JSON.parse(raw.slice(QR_PREFIX.length));
    if (
      json &&
      typeof json === "object" &&
      "name" in json &&
      "email" in json &&
      typeof (json as { name: unknown }).name === "string" &&
      typeof (json as { email: unknown }).email === "string"
    ) {
      const { name, email } = json as { name: string; email: string };
      const councilName = "councilName" in json && typeof (json as { councilName: unknown }).councilName === "string"
        ? (json as { councilName: string }).councilName
        : undefined;
      if (!name.trim() || !email.trim()) return null;
      return { name, councilName, email };
    }
    return null;
  } catch {
    return null;
  }
}
