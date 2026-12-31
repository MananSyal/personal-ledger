export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden>
      <rect width="32" height="32" rx="8" fill="var(--primary)" />
      <path d="M10 9.5h7.2a4.3 4.3 0 0 1 0 8.6H10V9.5Z" stroke="var(--primary-ink)" strokeWidth="2" strokeLinejoin="round" />
      <path d="M10 22.5h12" stroke="var(--accent)" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M10 9.5v13" stroke="var(--primary-ink)" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
export function Wordmark() {
  return (
    <span className="flex items-center gap-2.5">
      <Logo />
      <span className="font-display text-[22px] leading-none tracking-tight text-ink">Personal Ledger</span>
    </span>
  );
}
