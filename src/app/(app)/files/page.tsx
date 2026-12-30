import Uploader from '@/components/Uploader';
import { requireViewer } from '@/lib/session';
import { lookups } from '@/lib/data';
import { fmtDate } from '@/lib/status';

export default async function Files() {
  const v = await requireViewer();
  const { data } = await v.sb.from('assets').select('id,name,path,mime,kind,client_id,created_at,size_bytes').order('created_at', { ascending: false }).limit(300);
  const assets = data ?? [];
  const { clientName } = await lookups(v.sb);
  // Short-lived signed links: files are in a private bucket and a link stops working after 5 minutes.
  const signed = assets.length ? (await v.sb.storage.from('assets').createSignedUrls(assets.map((a: any) => a.path), 300)).data ?? [] : [];
  const url = new Map(signed.map((s: any) => [s.path, s.signedUrl]));
  return (
    <>
      <div className="bar"><div><h1>Files</h1><div className="mut">Brand assets, uploads and finished work</div></div>
        {v.role === 'client' && v.profile.client_id && <Uploader clientId={v.profile.client_id} kind="brand" label="Upload brand assets" />}
      </div>
      {assets.length === 0 && <div className="list"><div className="empty">No files yet.</div></div>}
      <div className="files">
        {assets.map((a: any) => (
          <a key={a.id} className="file" href={String(url.get(a.path) ?? '#')} target="_blank" rel="noopener noreferrer">
            <div className="thumb">{a.mime?.startsWith('image/') && url.get(a.path) ? <img src={String(url.get(a.path))} alt="" /> : a.name.split('.').pop()?.toUpperCase()}</div>
            <div><b style={{ wordBreak: 'break-word' }}>{a.name}</b>
              <div className="mut">{a.kind} · {fmtDate(a.created_at)}{v.role !== 'client' ? ` · ${clientName.get(a.client_id) ?? ''}` : ''}</div></div>
          </a>
        ))}
      </div>
    </>
  );
}
