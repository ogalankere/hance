import Chip from '@/components/Chip';
import InviteForm from '@/components/InviteForm';
import { requireRole } from '@/lib/session';
import { fmtDate } from '@/lib/status';

export default async function Clients() {
  const v = await requireRole('admin');
  const [{ data: clients }, { data: reqs }] = await Promise.all([
    v.sb.from('clients').select('id,name,plan,status,subscription_status,onboarding_done,current_period_end,created_at').order('created_at', { ascending: false }),
    v.sb.from('requests').select('client_id,status').limit(2000),
  ]);
  const open = (id: string) => (reqs ?? []).filter((r: any) => r.client_id === id && r.status !== 'done').length;
  return (
    <>
      <h1>Clients</h1><div className="mut" style={{ marginBottom: 18 }}>{clients?.length ?? 0} companies</div>
      <table className="tbl">
        <thead><tr><th>Company</th><th>Plan</th><th>Subscription</th><th>Onboarding</th><th>Open requests</th><th>Renews</th></tr></thead>
        <tbody>
          {(clients ?? []).map((c: any) => (
            <tr key={c.id}>
              <td><b>{c.name}</b></td><td style={{ textTransform: 'capitalize' }}>{c.plan}</td>
              <td><Chip k={c.subscription_status ?? 'none'}>{c.subscription_status ?? 'Not started'}</Chip></td>
              <td>{c.onboarding_done ? 'Done' : c.status === 'invited' ? 'Invited' : 'In progress'}</td>
              <td>{open(c.id)}</td><td>{fmtDate(c.current_period_end)}</td>
            </tr>
          ))}
          {!clients?.length && <tr><td colSpan={6} className="empty">No clients yet. Invite your first below.</td></tr>}
        </tbody>
      </table>
      <h2>Invite a client</h2>
      <div className="card2 pad" style={{ maxWidth: 560, cursor: 'default' }}>
        <InviteForm mode="client" clients={(clients ?? []).map((c: any) => ({ id: c.id, name: c.name }))} />
      </div>
    </>
  );
}
