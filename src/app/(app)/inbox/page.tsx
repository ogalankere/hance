import Link from 'next/link';
import MarkRead from '@/components/MarkRead';
import { requireViewer } from '@/lib/session';
import { lookups, who } from '@/lib/data';
import { postMessage } from '@/app/actions';

export default async function Inbox({ searchParams }: { searchParams: Promise<{ t?: string; error?: string }> }) {
  const v = await requireViewer();
  const { t, error } = await searchParams;
  const [{ data: msgs }, { data: reads }, { data: reqs }, { person, clientName }] = await Promise.all([
    v.sb.from('messages').select('id,client_id,request_id,author_id,body,internal,created_at').order('created_at', { ascending: false }).limit(400),
    v.sb.from('message_reads').select('message_id').eq('user_id', v.user.id).limit(1000),
    v.sb.from('requests').select('id,title').limit(500),
    lookups(v.sb),
  ]);
  const seen = new Set((reads ?? []).map((r: any) => r.message_id));
  const title = new Map((reqs ?? []).map((r: any) => [r.id, r.title]));

  type T = { key: string; client_id: string; request_id: string | null; msgs: any[] };
  const threads = new Map<string, T>();
  for (const m of msgs ?? []) {
    const key = `${m.client_id}:${m.request_id ?? 'general'}`;
    if (!threads.has(key)) threads.set(key, { key, client_id: m.client_id, request_id: m.request_id, msgs: [] });
    threads.get(key)!.msgs.push(m);
  }
  // clients can always start a general conversation, even before anyone has written
  if (v.role === 'client' && v.profile.client_id) {
    const key = `${v.profile.client_id}:general`;
    if (!threads.has(key)) threads.set(key, { key, client_id: v.profile.client_id, request_id: null, msgs: [] });
  }
  const list = [...threads.values()];
  const cur = list.find((x) => x.key === t) ?? list[0];
  const label = (x: T) => (x.request_id ? title.get(x.request_id) ?? 'Request' : 'General') + (v.role !== 'client' ? ` · ${clientName.get(x.client_id) ?? ''}` : '');
  const unreadOf = (x: T) => x.msgs.filter((m) => m.author_id !== v.user.id && !seen.has(m.id));
  const ordered = cur ? [...cur.msgs].reverse() : [];

  return (
    <>
      <h1>Inbox</h1><div className="mut" style={{ marginBottom: 18 }}>Conversations about your requests</div>
      {error && <p className="err">{error}</p>}
      <div className="inbox">
        <div className="tl">
          {list.length === 0 && <div className="empty">No conversations yet.</div>}
          {list.map((x) => (
            <Link key={x.key} href={`/inbox?t=${encodeURIComponent(x.key)}`} className="row" style={cur?.key === x.key ? { background: 'rgba(127,127,127,.1)' } : undefined}>
              <span style={{ minWidth: 0 }}><b>{label(x)}</b><div className="mut" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 230 }}>{x.msgs[0]?.body ?? 'Start the conversation'}</div></span>
              {unreadOf(x).length > 0 && <span className="ub">{unreadOf(x).length}</span>}
            </Link>
          ))}
        </div>
        <div className="tp">
          {!cur ? <div className="empty">Select a conversation.</div> : (
            <>
              <div className="spread"><h2 style={{ margin: 0 }}>{label(cur)}</h2>{cur.request_id && <Link className="mut" href={`/requests/${cur.request_id}`}>Open request →</Link>}</div>
              <div className="msgs" style={{ marginTop: 12 }}>
                {ordered.length === 0 && <div className="mut">No messages yet.</div>}
                {ordered.map((m) => (
                  <div key={m.id} className={`msg${m.author_id === v.user.id ? ' me' : ''}${m.internal ? ' int' : ''}`}>
                    <b>{who(person, m.author_id)}{m.internal ? ' · internal note' : ''} · {new Date(m.created_at).toLocaleString()}</b>
                    <span style={{ whiteSpace: 'pre-wrap' }}>{m.body}</span>
                  </div>
                ))}
              </div>
              {(v.role !== 'freelancer' || cur.request_id) && (
                <form action={postMessage} className="send">
                  <input type="hidden" name="client_id" value={cur.client_id} />
                  {cur.request_id && <input type="hidden" name="request_id" value={cur.request_id} />}
                  <input type="hidden" name="next" value={`/inbox?t=${encodeURIComponent(cur.key)}`} />
                  <input name="body" required maxLength={4000} placeholder="Write a message…" className="grow" />
                  {v.role === 'admin' && <label className="mut" style={{ whiteSpace: 'nowrap' }}><input type="checkbox" name="internal" style={{ width: 'auto' }} /> internal</label>}
                  <button className="btn p">Send</button>
                </form>
              )}
              <MarkRead ids={unreadOf(cur).map((m) => m.id)} />
            </>
          )}
        </div>
      </div>
    </>
  );
}
