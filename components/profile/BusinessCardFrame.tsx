/**
 * 名刺・会員証の共通の見た目の枠。
 *
 * 元はねっこの会デジタル会員証（components/contacts/NekkoSection.tsx）専用の
 * MembershipCardFrameだったが、「自分の名刺」（プロフィール画面）や
 * 「つながり」の相手の名刺表示でも同じ見た目を使うため切り出した。
 */
export function BusinessCardFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative overflow-hidden rounded-card border-b-[3px] border-blue-dark bg-primary-blue p-5 text-white">
      {children}
    </div>
  );
}
