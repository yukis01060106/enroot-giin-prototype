/**
 * 設定画面の「区切り」。
 *
 * 見出しに青いバー（sec-title）を立てないのは意図的。設定は上から下まで
 * 区切りの連続で、全部にバーが並ぶと本文よりバーの方が目立ってしまう。
 * ここは「この下の箱に何が入っているか」を示すだけの小さなラベルに留める。
 */
export function SettingsSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-1">
      <h2 className="px-1 pb-1.5 pt-5 text-[13px] font-bold text-text-secondary">{title}</h2>
      <div className="divide-y divide-line rounded-card bg-white shadow-card">{children}</div>
    </div>
  );
}

export function SettingsRow({
  title,
  subtitle,
  trailing,
  onClick,
  danger = false,
}: {
  title: string;
  subtitle?: string;
  trailing?: React.ReactNode;
  onClick?: () => void;
  danger?: boolean;
}) {
  const Comp = onClick ? "button" : "div";
  return (
    <Comp
      onClick={onClick}
      /* 右側の値は本文より一段落とす（項目名と値が同じ強さだと、どちらを読めばいいか迷う） */
      className="flex min-h-tap-target w-full items-center justify-between gap-3 px-4 py-3.5 text-left text-[15px] text-text-secondary"
    >
      <span className="min-w-0">
        <p className={`font-bold ${danger ? "text-error" : "text-text-primary"}`}>{title}</p>
        {subtitle && <p className="mt-0.5 text-[13px] leading-relaxed text-text-secondary">{subtitle}</p>}
      </span>
      {trailing}
    </Comp>
  );
}
