import Link from 'next/link';
import Chip from '@/components/Chip';
import { requireViewer } from '@/lib/session';
import { lookups } from '@/lib/data';
import { labelFor, fmtDate } from '@/lib/status';

export default async function Home() {
  const v = await requireViewer();
  const { data } = await v.sb.from('requests').select('id,title,status,due_date,client_id,assignee_id').order('due_date', { ascending: true, nullsFirst: false }).limit(500);
  const rs = data ?? [];
  const { clientName } = await lookups(v.sb);
  const n = (f: (r: any) => boolean) => rs.filter(f).length;
  const attention =
    v.role === 'client' ? rs.filter((r) => r.status === 'review')
    : v.role === 'admin' ? rs.filter((r) => !r.assignee_id && r.status !== 'done')
    : rs.filter((r) => ['in_progress', 'qa'].includes(r.status));
  const heading = v.role === 'client' ? 'Ready for your review' : v.role === 'admin' ? 'Needs an owner' : 'On your plate';
  const first = (v.profile.full_name || '').split(' ')[0];

  return (
    <>
      <div className="bar"><div>
        <h1>{first ? `Hi, ${first}` : v.role === 'client' ? v.client?.name : 'Overview'}</h1>
        <div className="mut">{v.role === 'client' ? 'Everything we’re working on for you.' : 'Where things stand today.'}</div>
      </div>
        {v.role !== 'freelancer' && <Link href="/requests/new" className="btn p">New request</Link>}
      </div>
      <div className="tiles">
        <div className="tile"><div className="mut">New</div><div className="num">{n((r) => r.status === 'new')}</div></div>
        <div className="tile"><div className="mut">In progress</div><div className="num">{n((r) => ['in_progress', 'qa'].includes(r.status))}</div></div>
        <div className="tile"><div className="mut">Ready for review</div><div className="num">{n((r) => r.status === 'review')}</div></div>
        <div className="tile"><div className="mut">Done</div><div className="num">{n((r) => r.status === 'done')}</div></div>
      </div>
      <h2>{heading}</h2>
      <div className="list">
        {attention.length === 0 && <div className="empty">Nothing waiting. Nice.</div>}
        {attention.slice(0, 8).map((r) => (
          <Link key={r.id} href={`/requests/${r.id}`} className="row">
            <span><b>{r.title}</b>{v.role !== 'client' && <span className="mut"> · {clientName.get(r.client_id) ?? ''}</span>}</span>
            <span className="mut">{fmtDate(r.due_date)} <Chip k={r.status}>{labelFor(v.role, r.status)}</Chip></span>
          </Link>
        ))}
      </div>
    </>
  );
}
