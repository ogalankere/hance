'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/browser';
import { registerAsset } from '@/app/actions';

const MAX = 50 * 1024 * 1024;
const OK = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf', 'application/zip',
  'video/mp4', 'video/quicktime', 'text/plain', 'text/csv'];
const clean = (n: string) => n.replace(/[^\w.\- ]+/g, '_').slice(-120);

/** Uploads straight from the browser into the private bucket. The storage policy decides if the path is allowed. */
export default function Uploader({ clientId, requestId, kind = 'upload', label = 'Upload files' }:
  { clientId: string; requestId?: string; kind?: 'brand' | 'upload' | 'deliverable'; label?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const router = useRouter();

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    setBusy(true); setMsg(null);
    const sb = supabaseBrowser();
    let done = 0;
    for (const f of files) {
      if (f.size > MAX) { setMsg({ ok: false, text: `${f.name} is over 50 MB.` }); continue; }
      if (!OK.includes(f.type)) { setMsg({ ok: false, text: `${f.name}: this file type isn't supported.` }); continue; }
      const path = `${clientId}/${crypto.randomUUID()}-${clean(f.name)}`;
      const up = await sb.storage.from('assets').upload(path, f, { contentType: f.type, upsert: false });
      if (up.error) { setMsg({ ok: false, text: `Couldn't upload ${f.name}.` }); continue; }
      const r = await registerAsset({ clientId, requestId, path, name: f.name.slice(0, 255), mime: f.type, size: f.size, kind });
      if (!r.ok) { setMsg({ ok: false, text: r.error }); continue; }
      done++;
    }
    if (input.current) input.current.value = '';
    setBusy(false);
    if (done) { setMsg({ ok: true, text: `${done} file${done > 1 ? 's' : ''} uploaded.` }); router.refresh(); }
  }

  return (
    <div>
      <input ref={input} type="file" multiple hidden onChange={onPick} accept={OK.join(',')} />
      <button type="button" className="btn p" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? 'Uploading…' : label}
      </button>
      {msg && <p className={msg.ok ? 'ok' : 'err'} style={{ marginTop: 10 }}>{msg.text}</p>}
    </div>
  );
}
