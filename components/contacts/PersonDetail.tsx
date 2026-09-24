"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowLeft, ChevronRight, Phone, Mail, Pencil, PhoneCall, Plus, Unlink, UserCheck } from "lucide-react";
import Link from "next/link";
import { useAppStore, useMatchedConnectionForPerson } from "@/store/appStore";
import { Dialog } from "@/components/ui/Dialog";
import { PersonFormDialog } from "@/components/contacts/PersonFormDialog";
import { showToast } from "@/lib/notReady";
import { formatYMD } from "@/lib/formatDate";

export function PersonDetail({ personId }: { personId: string }) {
  const router = useRouter();
  const person = useAppStore((s) => s.persons.find((p) => p.id === personId));
  const matchedConnection = useMatchedConnectionForPerson(personId);
  const presetTags = useAppStore((s) => s.presetPersonTags);
  // .filter()を直接セレクタで呼ぶと毎回新しい配列参照が返り無限レンダーになる
  // （Phase 0で踏んだのと同じ罠）ため、生の配列を選んでuseMemoでフィルタする。
  const allMemos = useAppStore((s) => s.memos);
  const records = useMemo(
    () => allMemos.filter((m) => m.relatedPersonId === personId),
    [allMemos, personId]
  );
  const updatePersonTags = useAppStore((s) => s.updatePersonTags);
  const addMemo = useAppStore((s) => s.addMemo);
  const setMemoRelatedPerson = useAppStore((s) => s.setMemoRelatedPerson);
  const logContact = useAppStore((s) => s.logContact);
  const [tagDialogOpen, setTagDialogOpen] = useState(false);
  const [draftTags, setDraftTags] = useState<string[]>([]);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [consultDialogOpen, setConsultDialogOpen] = useState(false);
  const [consultText, setConsultText] = useState("");
  /*
   * 紐付けを外す操作は、押してすぐ効くと小さなアイコンの誤タップで消えてしまう。
   * 今のところ既存の記録を後から付け直す手段が無いので、1段はさむ。
   */
  const [unlinkingId, setUnlinkingId] = useState<string | null>(null);

  if (!person) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-text-secondary">この人物は見つかりませんでした。</p>
        <button onClick={() => router.push("/contacts")} className="font-semibold text-primary-blue">
          一覧へ戻る
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 app-header px-2 text-white">
        <button onClick={() => router.push("/contacts")} aria-label="戻る" className="rounded-full p-2">
          <ArrowLeft size={20} />
        </button>
        <h1 className="flex-1 truncate text-lg font-bold">{person.name}</h1>
        <button onClick={() => setEditDialogOpen(true)} aria-label="編集" className="rounded-full p-2">
          <Pencil size={18} />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto p-4">
        <div className="rounded-card bg-white p-4 shadow-card">
          <div className="flex items-center gap-4">
            {person.cardPhotoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={person.cardPhotoUrl} alt="" className="h-14 w-14 shrink-0 rounded-input object-cover" />
            ) : (
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary-blue/12 text-xl font-bold text-primary-blue">
                {person.name.slice(0, 1) || "?"}
              </span>
            )}
            <div className="min-w-0">
              <p className="text-lg font-bold">{person.name}</p>
              {(person.organization || person.title) && (
                <p className="truncate text-text-secondary">
                  {[person.organization, person.title].filter(Boolean).join(" / ")}
                </p>
              )}
            </div>
          </div>
          {(person.phone || person.email) && (
            <div className="mt-5 flex gap-2.5">
              {person.phone && (
                <a
                  href={`tel:${person.phone}`}
                  className="flex flex-1 items-center justify-center gap-2 rounded-input bg-blue-weak py-3 font-semibold text-primary-blue"
                >
                  <Phone size={20} />
                  電話
                </a>
              )}
              {person.email && (
                <a
                  href={`mailto:${person.email}`}
                  className="flex flex-1 items-center justify-center gap-2 rounded-input bg-primary-blue/10 py-3 font-semibold text-primary-blue"
                >
                  <Mail size={20} />
                  メール
                </a>
              )}
            </div>
          )}
        </div>

        {matchedConnection && (
          <Link
            href={`/contacts?connectionId=${matchedConnection.id}`}
            className="mt-3 flex items-center gap-2 rounded-card bg-blue-weak p-3 text-primary-blue shadow-card"
          >
            <UserCheck size={18} className="shrink-0" />
            <span className="min-w-0 flex-1 text-sm font-semibold">
              「つながり」にアプリ利用者として登録されています
            </span>
            <ChevronRight size={18} className="shrink-0" />
          </Link>
        )}

        <div className="mb-2 mt-5 flex items-center justify-between">
          <h2 className="sec-title">タグ</h2>
          <button
            className="flex items-center gap-1 text-sm font-semibold text-primary-blue"
            onClick={() => {
              setDraftTags(person.tags);
              setTagDialogOpen(true);
            }}
          >
            <Pencil size={16} />
            編集
          </button>
        </div>
        {person.tags.length === 0 ? (
          <p className="text-text-secondary">タグはまだありません</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {person.tags.map((t) => (
              <span
                key={t}
                className="rounded-chip bg-blue-weak px-3 py-1.5 text-sm font-semibold text-primary-blue"
              >
                {t}
              </span>
            ))}
          </div>
        )}

        <h2 className="mb-2 mt-5 sec-title">接触履歴</h2>
        <div className="flex items-center justify-between gap-2 rounded-card bg-white p-3 shadow-card">
          <span>
            {person.lastContactAt
              ? `最終接触: ${formatYMD(new Date(person.lastContactAt))}`
              : "接触履歴はまだありません"}
          </span>
          <button
            onClick={() => {
              logContact(person.id);
              showToast("連絡日を今日に更新しました");
            }}
            className="flex shrink-0 items-center gap-1 rounded-chip bg-blue-weak px-3 py-1.5 text-sm font-semibold text-primary-blue"
          >
            <PhoneCall size={14} />
            連絡しました
          </button>
        </div>

        <div className="mb-2 mt-5 flex items-center gap-2">
          <h2 className="flex-1 text-lg font-bold">関連する相談（{records.length}件）</h2>
          {/*
            記録側から人物を選ぶ入口（記録フローの「関連する人物」）に加えて、
            人物を見ながら相談を足せる入口も置く。「この人から聞いた話」を
            後から思い出して書くことが多いため。
          */}
          <button
            onClick={() => {
              setConsultText("");
              setConsultDialogOpen(true);
            }}
            className="flex shrink-0 items-center gap-1 rounded-chip bg-blue-weak px-3 py-1.5 text-sm font-semibold text-primary-blue"
          >
            <Plus size={14} />
            相談を追加
          </button>
        </div>
        {records.length === 0 ? (
          <p className="text-text-secondary">この人物に関連する記録はまだありません</p>
        ) : (
          <div className="flex flex-col gap-2">
            {records.map((r) => (
              <div key={r.id} className="rounded-card bg-white p-3 shadow-card">
                <div className="flex items-start gap-2">
                  <p className="min-w-0 flex-1 whitespace-pre-wrap">{r.content}</p>
                  <button
                    onClick={() => setUnlinkingId(unlinkingId === r.id ? null : r.id)}
                    aria-label="この人物との紐付けを外す"
                    title="紐付けを外す"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-text-secondary"
                  >
                    <Unlink size={16} />
                  </button>
                </div>
                {unlinkingId === r.id && (
                  <div className="mt-2 flex items-center gap-2 rounded-input border border-line-strong bg-white px-3 py-2">
                    <p className="flex-1 text-sm text-text-secondary">
                      この相談を{person.name}さんから外しますか？（記録自体は残ります）
                    </p>
                    <button onClick={() => setUnlinkingId(null)} className="shrink-0 px-2 py-1 text-sm text-text-secondary">
                      やめる
                    </button>
                    <button
                      onClick={() => {
                        setMemoRelatedPerson(r.id, null);
                        setUnlinkingId(null);
                        showToast("紐付けを外しました");
                      }}
                      className="shrink-0 px-2 py-1 text-sm font-bold text-error"
                    >
                      外す
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        <div className="h-4" />
      </div>

      <Dialog
        open={tagDialogOpen}
        onOpenChange={setTagDialogOpen}
        title="タグを編集"
        footer={
          <>
            <button onClick={() => setTagDialogOpen(false)} className="rounded-input border border-line-strong bg-white px-4 py-2 font-bold text-text-secondary">
              キャンセル
            </button>
            <button
              onClick={() => {
                updatePersonTags(person.id, draftTags);
                setTagDialogOpen(false);
              }}
              className="rounded-input border border-blue-dark bg-primary-blue px-4 py-2 font-bold text-white"
            >
              保存
            </button>
          </>
        }
      >
        <div className="flex flex-wrap gap-2">
          {presetTags.map((tag) => {
            const selected = draftTags.includes(tag);
            return (
              <button
                key={tag}
                onClick={() =>
                  setDraftTags((prev) =>
                    selected ? prev.filter((t) => t !== tag) : [...prev, tag]
                  )
                }
                className={`rounded-chip px-3 py-1.5 text-sm font-semibold ${
                  selected ? "bg-primary-blue text-white" : "bg-neutral-gray text-text-secondary"
                }`}
              >
                {tag}
              </button>
            );
          })}
        </div>
      </Dialog>

      <Dialog
        open={consultDialogOpen}
        onOpenChange={setConsultDialogOpen}
        title={`${person.name}さんからの相談`}
        footer={
          <>
            <button onClick={() => setConsultDialogOpen(false)} className="rounded-input border border-line-strong bg-white px-4 py-2 font-bold text-text-secondary">
              キャンセル
            </button>
            <button
              onClick={() => {
                const content = consultText.trim();
                if (!content) return;
                addMemo({ content, linkTargets: ["consultation"], relatedPersonId: person.id });
                setConsultDialogOpen(false);
                setConsultText("");
                showToast("相談を記録しました");
              }}
              disabled={!consultText.trim()}
              className="rounded-input border border-blue-dark bg-primary-blue px-4 py-2 font-bold text-white disabled:opacity-40"
            >
              保存
            </button>
          </>
        }
      >
        <textarea
          autoFocus
          value={consultText}
          onChange={(e) => setConsultText(e.target.value)}
          rows={5}
          placeholder="どんなご相談でしたか？"
          aria-label="相談の内容"
          className="rounded-input border border-line-strong bg-white p-3 outline-none focus:ring-2 focus:ring-primary-blue"
        />
        <p className="text-xs leading-relaxed text-text-secondary">
          住民の方の健康状態・病歴など、特に配慮が必要な情報は書かないようご注意ください。
        </p>
      </Dialog>

      <PersonFormDialog open={editDialogOpen} onOpenChange={setEditDialogOpen} editingPerson={person} />
    </div>
  );
}
