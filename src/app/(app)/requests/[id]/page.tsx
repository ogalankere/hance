import Link from 'next/link';
import { notFound } from 'next/navigation';
import Chip from '@/components/Chip';
import Uploader from '@/components/Uploader';
import { requireViewer } from '@/lib/session';
import { lookups, who } from '@/lib/data';
import { STATUS_LABEL, labelFor, fmtDate, KINDS } from '@/lib/status';
import { setStatus, assignRequest, postMessage, submitFeedback } from '@/app/actions';

export default async function RequestPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; notice?: string }> }) {
  const { id } = await params;
  const { error, notice } = await searchParams;
  const v = await requireViewer();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data: r } = await v.sb.from('requests').select('*').eq('id', id).maybeSingle(); // RLS: someone else's request is simply "not found"
  if (!r) notFound();
  const [{ person, people, clientName }, { data: msgs }, { data: assets }, { data: fb }] = await Promise.all([
    lookups(v.sb),
    v.sb.from('messages').select('id,author_id,body,internal,created_at').eq('request_id', id).order('created_at'),
    v.sb.from('assets').select('id,name,path,kind,mime').eq('request_id', id).order('created_at'),
    v.sb.from('feedback').select('rating,body').eq('request_id', id).limit(1),
  ]);
  const signed = assets?.length ? (await v.sb.storage.from('assets').createSignedUrls(assets.map((a: any) => a.path), 300)).data ?? [] : [];
  const url = new Map(signed.map((s: any) => [s.path, s.signedUrl]));
  const here = `/requests/${id}`;

  // Which status buttons make sense for this person right now (the database enforces the same rules).
  const moves: [string, string][] =
    v.role === 'admin' ? ['new', 'in_progress', 'qa', 'review', 'done'].filter((s) => s !== r.status).map((s) => [s, `Move to ${STATUS_LABEL[s]}`])
    : v.role === 'freelancer' ? ([['in_progress', 'Start work'], ['qa', 'Send to QA'], ['review', 'Ready for client']] as [string, string][]).filter(([s]) => s !== r.status && r.status !== 'done')
    : r.status === 'review' ? [['done', 'Approve'], ['in_progress', 'Request changes']] : [];
  const staff = people.filter((p: any) => p.role !== 'client');

  return (
    <>
      <Link href="/requests" className="mut">← Requests</Link>
      <div className="bar" style={{ marginTop: 10 }}>
        <div><h1>{r.title}</h1>
          <div className="mut">{KINDS[r.kind]} · {v.role !== 'client' && <>{clientName.get(r.client_id)} · </>}Due {fmtDate(r.due_date)}</div></div>
        <Chip k={r.status === 'qa' && v.role === 'client' ? 'in_progress' : r.status}>{labelFor(v.role, r.status)}</Chip>
      </div>
      {error && <p className="err">{error}</p>}{notice && <p className="ok">{notice}</p>}
      {r.description && <div className="card2 pad" style={{ cursor: 'default', whiteSpace: 'pre-wrap' }}>{r.description}</div>}

      {moves.length > 0 && (
        <div className="acts" style={{ marginTop: 16 }}>
          {moves.map(([s, label]) => (
            <form key={s} action={setStatus}><input type="hidden" name="id" value={id} /><input type="hidden" name="status" value={s} />
              <button className={`btn${s === 'done' || s === 'review' ? ' p' : ''}`}>{label}</button></form>
          ))}
        </div>
      )}

      {v.role === 'admin' && (
        <form action={assignRequest} className="spread" style={{ maxWidth: 420, marginTop: 12 }}>
          <input type="hidden" name="id" value={id} />
          <select name="assignee" defaultValue={r.assignee_id ?? ''}>
            <option value="">Unassigned</option>
            {staff.map((p: any) => <option key={p.id} value={p.id}>{p.full_name || 'Unnamed'} ({p.role})</option>)}
          </select>
          <button className="btn">Assign</button>
        </form>
      )}
      {v.role !== 'admin' && <p className="mut" style={{ marginTop: 12 }}>Owner: {who(person, r.assignee_id)}</p>}

      <h2>Files</h2>
      <div className="files">
        {(assets ?? []).map((a: any) => (
          <a key={a.id} className="file" href={String(url.get(a.path) ?? '#')} target="_blank" rel="noopener noreferrer">
            <div className="thumb">{a.mime?.startsWith('image/') && url.get(a.path) ? <img src={String(url.get(a.path))} alt="" /> : a.name.split('.').pop()?.toUpperCase()}</div>
            <div><b>{a.name}</b><div className="mut">{a.kind}</div></div>
          </a>
        ))}
        {(assets ?? []).length === 0 && <div className="mut">Nothing attached yet.</div>}
      </div>
      {v.role !== 'freelancer' || r.assignee_id === v.user.id ? (
        <div style={{ marginTop: 12 }}>
          <Uploader clientId={r.client_id} requestId={id} kind={v.role === 'client' ? 'upload' : 'deliverable'} label={v.role === 'client' ? 'Attach files' : 'Upload deliverable'} />
        </div>
      ) : null}

      <h2>Conversation</h2>
      <div className="card2 pad msgs" style={{ cursor: 'default' }}>
        {(msgs ?? []).length === 0 && <div className="mut">No messages yet.</div>}
        {(msgs ?? []).map((m: any) => (
          <div key={m.id} className={`msg${m.author_id === v.user.id ? ' me' : ''}${m.internal ? ' int' : ''}`}>
            <b>{who(person, m.author_id)}{m.internal ? ' · internal note' : ''} · {new Date(m.created_at).toLocaleString()}</b>
            <span style={{ whiteSpace: 'pre-wrap' }}>{m.body}</span>
          </div>
        ))}
      </div>
      <form action={postMessage} className="send">
        <input type="hidden" name="request_id" value={id} /><input type="hidden" name="next" value={here} />
        <input type="hidden" name="client_id" value={r.client_id} />
        <input name="body" required maxLength={4000} placeholder={v.role === 'freelancer' ? 'Internal note for the team…' : 'Write a message…'} className="grow" />
        {v.role === 'admin' && <label className="mut" style={{ whiteSpace: 'nowrap' }}><input type="checkbox" name="internal" style={{ width: 'auto' }} /> internal</label>}
        <button className="btn p">Send</button>
      </form>

      {v.role === 'client' && r.status === 'done' && (fb?.length ?? 0) === 0 && (
        <>
          <h2>How did we do?</h2>
          <form action={submitFeedback} className="stack card2 pad" style={{ maxWidth: 480, cursor: 'default' }}>
            <input type="hidden" name="request_id" value={id} />
            <select name="rating" defaultValue="5">{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{'★'.repeat(n)}</option>)}</select>
            <textarea name="body" maxLength={2000} placeholder="Anything we should do differently? (optional)" />
            <button className="btn">Send feedback</button>
          </form>
        </>
      )}
    </>
  );
}
