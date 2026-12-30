'use client';
import { useActionState } from 'react';
import { inviteAction } from '@/app/actions';

export default function InviteForm({ clients, mode }: { clients: { id: string; name: string }[]; mode: 'client' | 'freelancer' }) {
  const [state, action, pending] = useActionState(inviteAction, null as any);
  return (
    <form action={action} className="stack">
      <input type="hidden" name="role" value={mode} />
      <div className="two">
        <input name="email" type="email" required placeholder="Email address" autoComplete="off" />
        {mode === 'client' && <input name="client_name" placeholder="New company name (or pick below)" maxLength={120} />}
      </div>
      {mode === 'client' && (
        <select name="client_id" defaultValue="">
          <option value="">New company…</option>
          {clients.map((c) => <option key={c.id} value={c.id}>Add a teammate to {c.name}</option>)}
        </select>
      )}
      <button className="btn p" disabled={pending}>{pending ? 'Sending…' : 'Send invite'}</button>
      {state?.error && <p className="err">{state.error}</p>}
      {state?.link && (
        <div className="ok">
          {state.emailed
            ? <>Invite emailed to {state.email}. If it doesn't arrive, send them this one-time link (valid 7 days):</>
            : <>We couldn't email {state.email} (they may already have an account). Send them this one-time link (valid 7 days):</>}
          <div className="linkbox">{state.link}</div>
        </div>
      )}
    </form>
  );
}
