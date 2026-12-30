export default function Chip({ k, children }: { k: string; children: React.ReactNode }) {
  return <span className={`chip s-${String(k).replace(/_/g, '-')} s-${k}`}>{children}</span>;
}
