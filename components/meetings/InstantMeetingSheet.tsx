"use client";

import { useState } from "react";
import { Link2, CheckCircle2, Copy } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { useAppStore } from "@/store/appStore";
import type { ScheduleModel } from "@/types/models";
import { showToast } from "@/lib/notReady";

export function InstantMeetingSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const addMeeting = useAppStore((s) => s.addMeeting);
  const [title, setTitle] = useState("");
  const [provider, setProvider] = useState<"google_meet" | "zoom">("google_meet");
  const [created, setCreated] = useState<ScheduleModel | null>(null);

  function reset() {
    setTitle("");
    setProvider("google_meet");
    setCreated(null);
  }

  function issue() {
    const meeting = addMeeting({
      title: title.trim() || "クイック会議",
      provider,
      startAt: new Date().toISOString(),
      endAt: new Date(Date.now() + 3600000).toISOString(),
    });
    setCreated(meeting);
  }

  return (
    <BottomSheet
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
    >
      <div className="flex flex-col gap-4 pb-2">
        <div className="flex items-center gap-2">
          <Link2 size={20} className="text-primary-blue" />
          <h2 className="sec-title">会議リンクを発行</h2>
        </div>

        {!created ? (
          <>
            <div className="flex gap-2">
              <button
                onClick={() => setProvider("google_meet")}
                className={`rounded-chip px-3 py-1.5 text-sm font-semibold ${
                  provider === "google_meet" ? "bg-primary-blue text-white" : "bg-neutral-gray text-text-secondary"
                }`}
              >
                Google Meet（推奨）
              </button>
              <button
                onClick={() => setProvider("zoom")}
                className={`rounded-chip px-3 py-1.5 text-sm font-semibold ${
                  provider === "zoom" ? "bg-primary-blue text-white" : "bg-neutral-gray text-text-secondary"
                }`}
              >
                Zoom
              </button>
            </div>
            <div>
              <p className="mb-2 font-semibold">会議名（任意）</p>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="例：クイック会議"
                className="h-tap-target w-full rounded-input border border-line-strong bg-white px-3 outline-none focus:ring-2 focus:ring-primary-blue"
              />
            </div>
            <button onClick={issue} className="h-tap-target rounded-input bg-primary-blue font-bold text-white">
              リンクを発行
            </button>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2 text-primary-blue">
              <CheckCircle2 size={20} />
              リンクが発行されました
            </div>
            <div className="rounded-input border border-line-strong bg-white p-3 text-primary-blue">{created.meetingUrl}</div>
            <div className="flex gap-2">
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(created.meetingUrl ?? "");
                  showToast("リンクをコピーしました");
                }}
                className="flex h-tap-target flex-1 items-center justify-center gap-2 rounded-input border border-line-strong font-semibold"
              >
                <Copy size={16} />
                コピー
              </button>
              <button
                onClick={() => onOpenChange(false)}
                className="h-tap-target flex-1 rounded-input bg-primary-blue font-bold text-white"
              >
                閉じる
              </button>
            </div>
          </>
        )}
      </div>
    </BottomSheet>
  );
}
