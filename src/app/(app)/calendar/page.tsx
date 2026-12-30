import Link from 'next/link';
import { requireViewer } from '@/lib/session';
import { lookups } from '@/lib/data';

const pad = (n: number) => String(n).padStart(2, '0');

export default async function Calendar({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const v = await requireViewer();
  const { m } = await searchParams;
  const now = new Date();
  const ok = m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
  const year = ok ? +m!.slice(0, 4) : now.getFullYear();
  const month = ok ? +m!.slice(5) - 1 : now.getMonth();
  const first = new Date(year, month, 1);
  const days = new Date(year, month + 1, 0).getDate();
  const start = `${year}-${pad(month + 1)}-01`, end = `${year}-${pad(month + 1)}-${pad(days)}`;
  const { data } = await v.sb.from('requests').select('id,title,status,due_date,client_id').gte('due_date', start).lte('due_date', end).limit(500);
  const { clientName } = await lookups(v.sb);
  const by = new Map<string, any[]>();
  (data ?? []).forEach((r: any) => by.set(r.due_date, [...(by.get(r.due_date) ?? []), r]));
  const cells: (number | null)[] = [...Array(first.getDay()).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const prev = new Date(year, month - 1, 1), next = new Date(year, month + 1, 1);
  const ym = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  const todayKey = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

  return (
    <>
      <div className="bar"><div><h1>{first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h1><div className="mut">Due dates for your requests</div></div>
        <div className="acts"><Link className="btn" href={`/calendar?m=${ym(prev)}`}>←</Link><Link className="btn" href="/calendar">Today</Link><Link className="btn" href={`/calendar?m=${ym(next)}`}>→</Link></div>
      </div>
      <div className="cal"><div className="cg">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d} className="wd">{d}</div>)}
        {cells.map((d, i) => {
          const key = d ? `${year}-${pad(month + 1)}-${pad(d)}` : '';
          return (
            <div key={i} className={d ? '' : 'off'}>
              {d && <span className={`dn${key === todayKey ? ' today' : ''}`}>{d}</span>}
              {(by.get(key) ?? []).map((r) => (
                <Link key={r.id} href={`/requests/${r.id}`} className="ev" style={{ background: r.status === 'done' ? 'rgba(52,199,89,.16)' : 'color-mix(in srgb,var(--acc) 16%,transparent)' }}
                  title={`${r.title}${v.role !== 'client' ? ' · ' + (clientName.get(r.client_id) ?? '') : ''}`}>{r.title}</Link>
              ))}
            </div>
          );
        })}
      </div></div>
    </>
  );
}
