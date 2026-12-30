import InviteForm from '@/components/InviteForm';
import Chip from '@/components/Chip';
import { requireRole } from '@/lib/session';
import { lookups } from '@/lib/data';
import { assignRequest, revokeAccess } from '@/app/actions';

export default async function Team({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string }> }) {
  const v = await requireRole('admin');
  const { error, notice } = await searchParams;
  const [{ data: staff }, { data: reqs }, { clientName }] = await Promise.all([
    v.sb.from('profiles').select('id,full_name,email,role,available').in('role', ['admin', 'freelancer']).order('created_at'),
    v.sb.from('requests').select('id,title,status,client_id,assignee_id').neq('status', 'done').limit(1000),
    lookups(v.sb),
  ]);
  const load = (id: string) => (reqs ?? []).filter((r: any) => r.assignee_id === id).length;
  const unassigned = (reqs ?? []).filter((r: any) => !r.assignee_id);
  const assignable = (staff ?? []).filter((s: any) => s.role === 'freelancer' || s.role === 'admin');
  return (
    <>
      <h1>Team</h1><div className="mut" style={{ marginBottom: 18 }}>Freelancers only ever see the requests you assign to them.</div>
      {error && <p className="err">{error}</p>}{notice && <p className="ok">{notice}</p>}
      <table className="tbl">
        <thead><tr><th>Name</th><th>Role</th><th>Availability</th><th>Open work</th><th></th></tr></thead>
        <tbody>
          {(staff ?? []).map((s: any) => (
            <tr key={s.id}>
              <td><b>{s.full_name || s.email}</b><div className="mut">{s.email}</div></td>
              <td style={{ textTransform: 'capitalize' }}>{s.role}</td>
              <td><Chip k={s.available ? 'active' : 'paused'}>{s.available ? 'Available' : 'Unavailable'}</Chip></td>
              <td>{load(s.id)}</td>
              <td>{s.id !== v.user.id && s.role === 'freelancer' && (
                <form action={revokeAccess}><input type="hidden" name="user_id" value={s.id} /><button className="btn">Remove access</button></form>)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>Unassigned work · {unassigned.length}</h2>
      <div className="list">
        {unassigned.length === 0 && <div className="empty">Everything has an owner.</div>}
        {unassigned.map((r: any) => (
          <form key={r.id} action={assignRequest} className="row" style={{ cursor: 'default' }}>
            <input type="hidden" name="id" value={r.id} /><input type="hidden" name="next" value="/team" />
            <span><b>{r.title}</b><span className="mut"> · {clientName.get(r.client_id)}</span></span>
            <span className="spread" style={{ gap: 8 }}>
              <select name="assignee" required defaultValue="" style={{ width: 200 }}>
                <option value="" disabled>Assign to…</option>
                {assignable.map((s: any) => <option key={s.id} value={s.id}>{s.full_name || s.email}</option>)}
              </select>
              <button className="btn p">Assign</button>
            </span>
          </form>
        ))}
      </div>
      <h2>Invite a freelancer</h2>
      <div className="card2 pad" style={{ maxWidth: 560, cursor: 'default' }}><InviteForm mode="freelancer" clients={[]} /></div>
    </>
  );
}
