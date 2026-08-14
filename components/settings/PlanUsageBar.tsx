export function PlanUsageBar({ label, used, limit }: { label: string; used: number; limit: number }) {
  if (!Number.isFinite(limit)) {
    return (
      <div className="px-4 py-2">
        <p>
          {label} {used}件（無制限）
        </p>
      </div>
    );
  }
  const ratio = limit === 0 ? 0 : Math.min(Math.max(used / limit, 0), 1);
  return (
    <div className="px-4 py-3">
      <div className="mb-1.5 flex items-center justify-between text-sm">
        <span>{label}</span>
        <span className="text-text-secondary">
          {used} / {limit}
        </span>
      </div>
      {/* 案Aは丸ゲージを使わない。太さ8pxの直線的な帯で、埋まり具合だけを見せる */}
      <div className="h-2 overflow-hidden rounded-[2px] bg-[#e3e8ee]">
        <div
          className={`h-full ${ratio >= 1 ? "bg-error" : "bg-primary-blue"}`}
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
    </div>
  );
}
