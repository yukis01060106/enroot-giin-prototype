"use client";

import Link from "next/link";
import { Phone, Mail, UserCheck } from "lucide-react";
import { useMatchedConnectionForPerson } from "@/store/appStore";
import type { PersonModel } from "@/types/models";

export function PersonTile({
  person,
  subtitle,
  accentColor = "text-primary-blue",
  accentBg = "bg-primary-blue/15",
}: {
  person: PersonModel;
  subtitle?: string;
  accentColor?: string;
  accentBg?: string;
}) {
  // メールアドレスが「つながり」の相手と一致するか（=アプリ利用者かどうか）。
  const matchedConnection = useMatchedConnectionForPerson(person.id);

  return (
    <div className="mb-2 flex items-center gap-3 rounded-card bg-white p-3 shadow-card">
      <Link href={`/contacts?id=${person.id}`} className="flex min-w-0 flex-1 items-center gap-3">
        {person.cardPhotoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={person.cardPhotoUrl} alt="" className="h-10 w-10 shrink-0 rounded-input object-cover" />
        ) : (
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-semibold ${accentBg} ${accentColor}`}
          >
            {person.name.slice(0, 1) || "?"}
          </span>
        )}
        <span className="min-w-0">
          <p className="truncate">{person.name}</p>
          <p className="truncate text-sm text-text-secondary">
            {subtitle ?? person.organization ?? ""}
          </p>
        </span>
      </Link>
      {matchedConnection && (
        <span
          title="つながり（アプリ利用者）としても登録されています"
          className="flex shrink-0 items-center gap-1 rounded-chip bg-blue-weak px-2 py-1 text-xs font-bold text-primary-blue"
        >
          <UserCheck size={12} />
          アプリ利用者
        </span>
      )}
      {person.phone && (
        <a
          href={`tel:${person.phone}`}
          aria-label="電話"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-weak text-primary-blue"
        >
          <Phone size={18} />
        </a>
      )}
      {person.email && (
        <a
          href={`mailto:${person.email}`}
          aria-label="メール"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-blue/10 text-primary-blue"
        >
          <Mail size={18} />
        </a>
      )}
    </div>
  );
}
