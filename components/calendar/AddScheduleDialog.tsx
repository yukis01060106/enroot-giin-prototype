"use client";

import { useState } from "react";
import { Clock, Link2 } from "lucide-react";
import { Dialog } from "@/components/ui/Dialog";
import { useAppStore } from "@/store/appStore";
import { googleCalendarService } from "@/lib/googleCalendarService";
import type { ScheduleModel, ScheduleSpecialType } from "@/types/models";

const durationPresets = [
  { label: "30分", minutes: 30 },
  { label: "1時間", minutes: 60 },
  { label: "2時間", minutes: 120 },
] as const;

const scheduleTypeOptions: { value: ScheduleSpecialType | null; label: string }[] = [
  { value: null, label: "通常の予定" },
  { value: "election_day", label: "投票日" },
  { value: "public_notice_day", label: "公示日" },
];

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function fromMinutes(total: number): string {
  const h = Math.floor(((total % 1440) + 1440) % 1440 / 60);
  const m = ((total % 60) + 60) % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function roundedNow(): string {
  const now = new Date();
  const minute = now.getMinutes() < 30 ? 30 : 0;
  const hour = now.getMinutes() < 30 ? now.getHours() : (now.getHours() + 1) % 24;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/** Date から time input 用の HH:MM を作る。 */
function toTimeValue(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/**
 * カレンダーの予定を追加・編集するダイアログ。
 *
 * 追加専用だったものを、ToDo・名刺と同じ「1つのフォームを add/edit で使い回す」
 * 形にそろえた。以前は一度登録した予定を直す手段がなく、時間を間違えたら
 * 消してから入れ直すしかなかった（しかも削除の導線もカレンダー画面に無かった）。
 */
export function AddScheduleDialog({
  open,
  onOpenChange,
  selectedDay,
  editingSchedule,
  initialStartTime,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedDay: Date;
  editingSchedule?: ScheduleModel | null;
  /**
   * 新規追加時の開始時刻（"09:00"）。タイムスケジュールの空いている枠を
   * 押して追加するとき、押した時刻から始まっていてほしいため。
   */
  initialStartTime?: string;
}) {
  const addSchedule = useAppStore((s) => s.addSchedule);
  const updateSchedule = useAppStore((s) => s.updateSchedule);
  const removeSchedule = useAppStore((s) => s.removeSchedule);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [location, setLocation] = useState("");
  const [meetingUrl, setMeetingUrl] = useState("");
  const [startTime, setStartTime] = useState(roundedNow);
  const [endTime, setEndTime] = useState(() => fromMinutes(toMinutes(roundedNow()) + 60));
  const [scheduleType, setScheduleType] = useState<ScheduleSpecialType | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  /*
   * 終了が開始以前なら「翌日まで」と解釈する。23:30開始・01:00終了の会議は
   * 実際にあり得るし、会議作成からはそういう予定が入る。同じ日のHH:MMとして
   * 大小を比べていたため、その予定を開くと保存が押せず、タイトルの打ち直しすら
   * できなかった（無理に終了を23:59にすると90分の会議が29分に縮んだ）。
   */
  const crossesMidnight = toMinutes(endTime) <= toMinutes(startTime);
  const isEditing = !!editingSchedule;

  function reset() {
    setTitle("");
    setLocation("");
    setMeetingUrl("");
    const s = initialStartTime ?? roundedNow();
    setStartTime(s);
    setEndTime(fromMinutes(toMinutes(s) + 60));
    setScheduleType(null);
    setConfirmingDelete(false);
  }

  /*
   * 開くたびに、追加なら空・編集なら現在値でフォームを初期化する
   * （このリポジトリで一貫して使っている「前回値との比較」パターン）。
   */
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setConfirmingDelete(false);
      if (editingSchedule) {
        setTitle(editingSchedule.title);
        setLocation(editingSchedule.location ?? "");
        setMeetingUrl(editingSchedule.meetingUrl ?? "");
        setStartTime(toTimeValue(editingSchedule.startAt));
        setEndTime(
          editingSchedule.endAt
            ? toTimeValue(editingSchedule.endAt)
            : fromMinutes(toMinutes(toTimeValue(editingSchedule.startAt)) + 60)
        );
        setScheduleType(editingSchedule.scheduleType ?? null);
      } else {
        reset();
      }
    }
  }

  function buildDateTime(hhmm: string): string {
    const [h, m] = hhmm.split(":").map(Number);
    /*
     * 編集時は元の予定の日付を保つ。選択中の日付を使うと、別の日を開いたまま
     * 予定を直したときに日付ごと動いてしまう。
     */
    const base = editingSchedule ? new Date(editingSchedule.startAt) : selectedDay;
    return new Date(base.getFullYear(), base.getMonth(), base.getDate(), h, m).toISOString();
  }

  /** 終了時刻。開始以前なら翌日として組み立てる。 */
  function buildEndDateTime(): string {
    const [h, m] = endTime.split(":").map(Number);
    const base = editingSchedule ? new Date(editingSchedule.startAt) : selectedDay;
    return new Date(
      base.getFullYear(),
      base.getMonth(),
      base.getDate() + (crossesMidnight ? 1 : 0),
      h,
      m
    ).toISOString();
  }

  function handleDelete() {
    if (!editingSchedule) return;
    removeSchedule(editingSchedule.id);
    reset();
    onOpenChange(false);
  }

  function handleSave() {
    if (!title.trim()) return;
    const startAt = buildDateTime(startTime);
    const endAt = buildEndDateTime();

    if (editingSchedule) {
      updateSchedule(editingSchedule.id, {
        title: title.trim(),
        location: location.trim(),
        startAt,
        endAt,
        scheduleType,
        meetingUrl: meetingUrl.trim() || null,
      });
      reset();
      onOpenChange(false);
      return;
    }

    // 作られた予定をそのままGoogleへ渡す。以前は同じ内容の入れ物を id:"pending" で
    // 組み直していたが、addSchedule が実体を返すので二重に作る必要がない。
    const created = addSchedule({
      title: title.trim(),
      location: location.trim() || undefined,
      startAt,
      endAt,
      scheduleType: scheduleType ?? undefined,
      meetingUrl: meetingUrl.trim() || undefined,
    });
    if (googleCalendarService.isConnected()) {
      void googleCalendarService.pushEvent(created);
    }
    reset();
    onOpenChange(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset();
        onOpenChange(o);
      }}
      title={isEditing ? "予定を編集" : "予定を追加する"}
      footer={
        <>
          {isEditing &&
            /*
             * 予定の削除は取り消せない。一覧から一発で消せると、押し間違いで
             * 会議や視察の予定が黙って消えるので、その場で2段階に分ける。
             */
            (confirmingDelete ? (
              <button onClick={handleDelete} className="mr-auto px-3 py-2 font-bold text-error">
                本当に削除する
              </button>
            ) : (
              <button
                onClick={() => setConfirmingDelete(true)}
                className="mr-auto px-3 py-2 font-semibold text-error"
              >
                削除
              </button>
            ))}
          <button onClick={() => onOpenChange(false)} className="rounded-input border border-line-strong bg-white px-4 py-2 font-bold text-text-secondary">
            キャンセル
          </button>
          <button
            onClick={handleSave}
            disabled={!title.trim()}
            className="rounded-input border border-blue-dark bg-primary-blue px-4 py-2 font-bold text-white disabled:opacity-40"
          >
            保存
          </button>
        </>
      }
    >
      <input
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="予定名"
        className="h-tap-target rounded-input border border-line-strong bg-white px-3 outline-none focus:ring-2 focus:ring-primary-blue"
      />

      <div>
        <span className="mb-1.5 block text-xs text-text-secondary">予定の種類</span>
        <div className="flex gap-2">
          {scheduleTypeOptions.map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => {
                setScheduleType(opt.value);
                /*
                 * タイトル未入力、または他の特別種別のラベルのままなら、種別名で埋める
                 * （投票日・公示日はタイトルを打たずに素早く登録できるようにするため）。
                 *
                 * 編集中はやらない。既に付いているタイトルを勝手に消したり
                 * 書き換えたりしてしまうため（「投票日」の予定を通常の予定へ
                 * 戻すと、タイトルが空になって保存もできなくなっていた）。
                 */
                if (isEditing) return;
                const prevLabels = scheduleTypeOptions.map((o) => o.label);
                if (!title.trim() || prevLabels.includes(title.trim())) {
                  setTitle(opt.value ? opt.label : "");
                }
              }}
              className={`flex-1 rounded-chip border px-2 py-1.5 text-sm font-semibold ${
                scheduleType === opt.value
                  ? "border-primary-blue bg-blue-weak text-primary-blue"
                  : "border-line-strong text-text-secondary"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        {scheduleType && (
          <p className="mt-1.5 text-xs text-text-secondary">
            この日はSNS投稿が自動的にブロックされます（公職選挙法対応）
          </p>
        )}
      </div>

      <textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        rows={3}
        placeholder="内容（任意）"
        className="h-tap-target rounded-input border border-line-strong bg-white px-3 outline-none focus:ring-2 focus:ring-primary-blue"
      />

      <input
        value={location}
        onChange={(e) => setLocation(e.target.value)}
        placeholder="場所（任意）"
        className="h-tap-target rounded-input border border-line-strong bg-white px-3 outline-none focus:ring-2 focus:ring-primary-blue"
      />

      <div className="flex h-tap-target items-center gap-1.5 rounded-input border border-line-strong bg-white px-2.5">
        <Link2 size={16} className="shrink-0 text-primary-blue" />
        <input
          type="url"
          value={meetingUrl}
          onChange={(e) => setMeetingUrl(e.target.value)}
          placeholder="会議URL（任意）"
          className="w-full bg-transparent text-sm outline-none"
        />
      </div>

      <div className="flex items-end gap-2">
        <label className="flex-1">
          <span className="mb-1 block text-xs text-text-secondary">開始</span>
          <div className="flex h-11 items-center gap-1.5 rounded-input border border-line-strong bg-white px-2.5">
            <Clock size={16} className="text-primary-blue" />
            <input
              type="time"
              value={startTime}
              onChange={(e) => {
                const v = e.target.value;
                setStartTime(v);
                if (toMinutes(endTime) <= toMinutes(v)) {
                  setEndTime(fromMinutes(toMinutes(v) + 60));
                }
              }}
              className="w-full bg-transparent text-sm font-semibold outline-none"
            />
          </div>
        </label>
        <span className="pb-3 text-text-secondary">→</span>
        <label className="flex-1">
          <span className="mb-1 block text-xs text-text-secondary">終了</span>
          <div className="flex h-11 items-center gap-1.5 rounded-input border border-line-strong bg-white px-2.5">
            <Clock size={16} className="text-primary-blue" />
            <input
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="w-full bg-transparent text-sm font-semibold outline-none"
            />
          </div>
        </label>
      </div>
      {crossesMidnight && <p className="text-xs text-text-secondary">終了は翌日として扱います</p>}

      <div className="flex gap-2">
        {durationPresets.map((preset) => {
          const active = toMinutes(endTime) - toMinutes(startTime) === preset.minutes;
          return (
            <button
              key={preset.label}
              onClick={() => setEndTime(fromMinutes(toMinutes(startTime) + preset.minutes))}
              className={`rounded-chip border px-3 py-1 text-sm font-semibold ${
                active ? "border-primary-blue bg-blue-weak text-primary-blue" : "border-line-strong text-text-secondary"
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>
    </Dialog>
  );
}
