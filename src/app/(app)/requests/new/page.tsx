import { requireRole, isPaid } from '@/lib/session';
import { lookups } from '@/lib/data';
import { createRequest } from '@/app/actions';
import { KINDS } from '@/lib/status';

export default async function NewRequest({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const v = await requireRole('client', 'admin');
  const { error } = await searchParams;
  const { clientName } = await lookups(v.sb);
  const blocked = v.role === 'client' && !isPaid(v.client);
  return (
    <>
      <h1>New request</h1>
      <p className="mut" style={{ marginBottom: 18 }}>Tell us what you need. The more detail, the fewer rounds of changes.</p>
      {error && <p className="err">{error}</p>}
      {blocked && <p className="err">Your subscription isn’t active, so new requests are paused until billing is sorted.</p>}
      <form action={createRequest} className="stack card2 pad" style={{ maxWidth: 640, cursor: 'default' }}>
        {v.role === 'admin' && (
          <select name="client_id" required defaultValue="">
            <option value="" disabled>Choose a client…</option>
            {[...clientName].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        )}
        <input name="title" required maxLength={200} placeholder="e.g. 6 static ads for the spring sale" />
        <div className="two">
          <select name="kind" defaultValue="static_ad">{Object.entries(KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <select name="priority" defaultValue="normal"><option value="low">Low priority</option><option value="normal">Normal priority</option><option value="high">High priority</option></select>
        </div>
        <label className="mut">Due date (optional)<input name="due_date" type="date" /></label>
        <textarea name="description" maxLength={5000} placeholder="Offer, audience, formats, links, anything we should know…" />
        <button className="btn p" disabled={blocked}>Send request</button>
      </form>
    </>
  );
}
