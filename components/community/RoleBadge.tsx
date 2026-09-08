import { Crown, Shield } from "lucide-react";
import { communityRoleLabels, type CommunityRole } from "@/types/models";

/** コミュニティの役職バッジ。会一覧・会の詳細・参加者一覧で共通の見た目を使う。 */
export function RoleBadge({ role }: { role: CommunityRole }) {
  if (role === "organizer") {
    return (
      <span className="flex shrink-0 items-center gap-1 rounded-full bg-accent-amber/15 px-2 py-0.5 text-[10px] font-bold text-accent-amber">
        <Crown size={10} />
        {communityRoleLabels.organizer}
      </span>
    );
  }
  if (role === "manager") {
    return (
      <span className="flex shrink-0 items-center gap-1 rounded-full bg-primary-blue/12 px-2 py-0.5 text-[10px] font-bold text-primary-blue">
        <Shield size={10} />
        {communityRoleLabels.manager}
      </span>
    );
  }
  return (
    <span className="shrink-0 rounded-full bg-neutral-gray px-2 py-0.5 text-[10px] font-bold text-text-secondary">
      {communityRoleLabels.member}
    </span>
  );
}
