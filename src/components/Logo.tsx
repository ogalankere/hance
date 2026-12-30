export default function Logo({ size = 28 }: { size?: number }) {
  return (
    <span className="logo">
      <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
        <rect width="40" height="40" rx="11" fill="#ff5a00" />
        <path d="M13 9v22M13 21.5c0-7.5 14-7.5 14 0V31" fill="none" stroke="#fff" strokeWidth="4.6" strokeLinecap="round" strokeLinejoin="round" />
        <polygon points="30.5,3 32,7.5 36.5,9 32,10.5 30.5,15 29,10.5 24.5,9 29,7.5" fill="#fff" />
      </svg>
      hance
    </span>
  );
}
