"use client";

import { useState } from "react";
import { Mail, QrCode, ScanLine } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { AddConnectionDialog } from "@/components/contacts/AddConnectionDialog";
import { MyQrCodeDialog } from "@/components/contacts/MyQrCodeDialog";
import { ScanQrDialog } from "@/components/contacts/ScanQrDialog";

/**
 * 名刺交換の方法を選ぶ入口。「つながり」画面・プロフィール画面の両方から使う
 * （以前はメールアドレス入力ダイアログを直接開いていたが、QRコード交換を
 * 追加したため、まず方法を選ばせる形にした）。
 */
export function ConnectionExchangeSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [emailOpen, setEmailOpen] = useState(false);
  const [myQrOpen, setMyQrOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);

  return (
    <>
      <BottomSheet open={open} onOpenChange={onOpenChange}>
        <div className="flex flex-col gap-4 pb-2">
          <h2 className="sec-title">名刺交換の方法を選ぶ</h2>
          <button
            onClick={() => {
              onOpenChange(false);
              setEmailOpen(true);
            }}
            className="flex h-tap-target items-center justify-center gap-3 rounded-input bg-primary-blue text-lg font-bold text-white"
          >
            <Mail size={24} />
            メールアドレスで交換
          </button>
          <button
            onClick={() => {
              onOpenChange(false);
              setMyQrOpen(true);
            }}
            className="flex h-tap-target items-center justify-center gap-3 rounded-input bg-primary-blue text-lg font-bold text-white"
          >
            <QrCode size={24} />
            自分のQRコードを見せる
          </button>
          <button
            onClick={() => {
              onOpenChange(false);
              setScanOpen(true);
            }}
            className="flex h-tap-target items-center justify-center gap-3 rounded-input bg-primary-blue text-lg font-bold text-white"
          >
            <ScanLine size={24} />
            QRコードを読み取る
          </button>
        </div>
      </BottomSheet>

      <AddConnectionDialog open={emailOpen} onOpenChange={setEmailOpen} />
      <MyQrCodeDialog open={myQrOpen} onOpenChange={setMyQrOpen} />
      <ScanQrDialog open={scanOpen} onOpenChange={setScanOpen} />
    </>
  );
}
