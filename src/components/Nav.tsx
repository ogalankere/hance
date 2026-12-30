'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function Nav({ items }: { items: { href: string; label: string; badge?: number }[] }) {
  const path = usePathname();
  return (
    <nav style={{ display: 'grid', gap: 2, marginTop: 22 }}>
      {items.map((i) => {
        const on = path.startsWith(i.href);
        return (
          <Link key={i.href} href={i.href} className={`nav${on ? ' on' : ''}`}>
            <span>{i.label}</span>
            {i.badge ? <span className="ub">{i.badge}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
