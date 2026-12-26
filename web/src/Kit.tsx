/** Kit, the Paperkite helper: a small paper kite with a face. */
export function Kit({ size = 56 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" className="kit">
    <path d="M50 6 84 40 50 82 16 40Z" fill="#ff6b4a" />
    <path d="M50 6V82M16 40H84" stroke="#fbf8f2" strokeWidth="2" />
    <circle cx="40" cy="34" r="4.5" fill="#1c1b3a" /><circle cx="60" cy="34" r="4.5" fill="#1c1b3a" />
    <path d="M41 48q9 8 18 0" fill="none" stroke="#1c1b3a" strokeWidth="3.5" strokeLinecap="round" />
    <path d="M50 82q-12 6 0 10t-6 6" fill="none" stroke="#3730a3" strokeWidth="3" strokeLinecap="round" />
  </svg>
}
