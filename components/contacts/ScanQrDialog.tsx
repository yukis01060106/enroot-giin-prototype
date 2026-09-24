"use client";

import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { CheckCircle2, CameraOff } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { useAppStore } from "@/store/appStore";
import { decodeConnectionQr } from "@/lib/connectionQr";
import { showToast } from "@/lib/notReady";

type ScanState = "requesting" | "scanning" | "denied" | "success";

/**
 * カメラで相手のQRコード（自分のQRコードを表示した画面）を読み取り、
 * つながりの交換リクエストを作る。メールアドレス交換と同じく「保留中」から始まる。
 */
export function ScanQrDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const addConnectionFromScan = useAppStore((s) => s.addConnectionFromScan);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const [state, setState] = useState<ScanState>("requesting");
  const [scannedName, setScannedName] = useState("");

  function stopCamera() {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }

  /*
   * 開くたびに状態を作り直す（このリポジトリで一貫して使っている
   * 「前回値との比較」パターン。useEffect内で同期的にsetStateすると
   * カスケードレンダーの警告が出るため、レンダー本体側で行う）。
   */
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setState("requesting");
      setScannedName("");
    }
  }

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }

    let cancelled = false;

    async function start() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setState("scanning");
        tick();
      } catch {
        if (!cancelled) setState("denied");
      }
    }

    function tick() {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState !== video.HAVE_ENOUGH_DATA) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imageData.data, imageData.width, imageData.height);
      if (code) {
        const payload = decodeConnectionQr(code.data);
        if (payload) {
          addConnectionFromScan(payload);
          setScannedName(payload.name);
          setState("success");
          stopCamera();
          return;
        }
        // このアプリの名刺QRではない。読み取りは続ける（他のQRを誤って向けただけの可能性）
        showToast("つながり交換用のQRコードではありません");
      }
      rafRef.current = requestAnimationFrame(tick);
    }

    void start();
    return () => {
      cancelled = true;
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="QRコードを読み取る"
      footer={
        <button
          onClick={() => onOpenChange(false)}
          className="rounded-input border border-line-strong bg-white px-4 py-2 font-bold text-text-secondary"
        >
          閉じる
        </button>
      }
    >
      {state === "success" ? (
        <div className="flex flex-col items-center gap-2 py-6 text-center">
          <CheckCircle2 size={40} className="text-primary-blue" />
          <p className="font-bold">読み取りました</p>
          <p className="text-text-secondary">{scannedName}さんへ交換リクエストを送信しました（承諾待ち）</p>
        </div>
      ) : state === "denied" ? (
        <div className="flex flex-col items-center gap-2 py-6 text-center text-text-secondary">
          <CameraOff size={32} />
          <p>カメラを使用できませんでした。ブラウザのカメラ権限をご確認ください。</p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-text-secondary">相手が表示している「自分のQRコード」をカメラで映してください。</p>
          <div className="relative overflow-hidden rounded-card bg-black">
            <video ref={videoRef} playsInline muted className="aspect-square w-full object-cover" />
            {state === "requesting" && (
              <p className="absolute inset-0 flex items-center justify-center text-sm text-white">
                カメラを起動しています…
              </p>
            )}
          </div>
        </div>
      )}
      <canvas ref={canvasRef} className="hidden" />
    </Dialog>
  );
}
