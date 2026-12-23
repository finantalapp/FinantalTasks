/** An F whose bars are task progress, read against today's amber mark. */
export const Logo = () => (
  <span dir="ltr" className="flex items-center gap-2.5 font-display text-lg font-semibold">
    <svg viewBox="0 0 32 32" className="size-8" aria-hidden>
      <rect width="32" height="32" rx="8" fill="#0e5a5a" stroke="#fff" strokeOpacity=".18" />
      <path d="M9 9.500h14M9 16h9M9 22.500h5" stroke="#fff" strokeWidth="3.600" strokeLinecap="round" />
      <path d="M22 14v11" stroke="#f0b63e" strokeWidth="3" strokeLinecap="round" />
    </svg>
    Finantal Tasks
  </span>
);
