"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Dialog } from "@/components/ui/Dialog";
import { useAppStore } from "@/store/appStore";
import { encodeConnectionQr } from "@/lib/connectionQr";
import { fullNameWithHonorific } from "@/types/models";

/**
 * 自分の名刺情報を埋め込んだQRコードを表示する。相手がこれを「QRコードを読み取る」で
 * スキャンすると、メールアドレス交換と同じ「保留中」のつながりリクエストが作られる。
 */
export function MyQrCodeDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const profile = useAppStore((s) => s.profile);
  const authEmail = useAppStore((s) => s.authEmail);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !authEmail) return;
    const payload = encodeConnectionQr({
      name: fullNameWithHonorific(profile),
      councilName: profile.councilName,
      email: authEmail,
    });
    let cancelled = false;
    void QRCode.toDataURL(payload, { width: 260, margin: 1 }).then((url) => {
      if (!cancelled) setQrDataUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [open, profile, authEmail]);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="自分のQRコード"
      footer={
        <button
          onClick={() => onOpenChange(false)}
          className="rounded-input border border-blue-dark bg-primary-blue px-4 py-2 font-bold text-white"
        >
          閉じる
        </button>
      }
    >
      {!authEmail ? (
        <p className="text-text-secondary">メールアドレスが未設定のため、QRコードを作れません。</p>
      ) : (
        <>
          <p className="text-sm text-text-secondary">
            相手にこのQRコードを見せて「QRコードを読み取る」でスキャンしてもらうと、名刺交換ができます。
          </p>
          <div className="flex justify-center">
            {qrDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qrDataUrl} alt="自分のつながりQRコード" className="h-[260px] w-[260px]" />
            ) : (
              <div className="flex h-[260px] w-[260px] items-center justify-center text-text-secondary">
                生成中…
              </div>
            )}
          </div>
          <p className="text-center font-bold">{fullNameWithHonorific(profile)}</p>
          {profile.councilName && <p className="text-center text-sm text-text-secondary">{profile.councilName}</p>}
        </>
      )}
    </Dialog>
  );
}
