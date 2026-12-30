import Link from 'next/link';
import Chip from '@/components/Chip';
import { requireViewer } from '@/lib/session';
import { lookups, who } from '@/lib/data';
import { STATUSES, STATUS_LABEL, labelFor, fmtDate, KINDS } from '@/lib/status';

export default async function Requests() {
  const v = await requireViewer();
  const { data } = await v.sb.from('requests').select('id,title,kind,status,priority,due_date,client_id,assignee_id').order('created_at', { ascending: false }).limit(500);
  const rs = data ?? [];
  const { person, clientName } = await lookups(v.sb);

  return (
    <>
      <div className="bar"><div><h1>Requests</h1><div className="mut">{rs.length} total</div></div>
        {v.role !== 'freelancer' && <Link href="/requests/new" className="btn p">New request</Link>}
      </div>
      {rs.length === 0 && <div className="list"><div className="empty">No requests yet.</div></div>}
      {rs.length > 0 && v.role === 'client' && (
        <div className="list">
          {rs.map((r) => (
            <Link key={r.id} href={`/requests/${r.id}`} className="row">
              <span><b>{r.title}</b><span className="mut"> · {KINDS[r.kind]}</span></span>
              <span className="mut">{r.due_date ? `Due ${fmtDate(r.due_date)} ` : ''}<Chip k={r.status === 'qa' ? 'in_progress' : r.status}>{labelFor('client', r.status)}</Chip></span>
            </Link>
          ))}
        </div>
      )}
      {rs.length > 0 && v.role !== 'client' && (
        <div className="board">
          {STATUSES.map((s) => (
            <div key={s} className="col">
              <h3>{STATUS_LABEL[s]} · {rs.filter((r) => r.status === s).length}</h3>
              {rs.filter((r) => r.status === s).map((r) => (
                <Link key={r.id} href={`/requests/${r.id}`} className="card2">
                  <b>{r.title}</b>
                  <div className="mut">{clientName.get(r.client_id)}</div>
                  <div className="mut" style={{ marginTop: 6 }}>{who(person, r.assignee_id)}{r.due_date ? ` · ${fmtDate(r.due_date)}` : ''}</div>
                </Link>
              ))}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
