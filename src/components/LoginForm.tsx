'use client';
import { useActionState } from 'react';
import { sendLoginLink } from '@/app/actions';

export default function LoginForm({ next = '/dashboard' }: { next?: string }) {
  const [state, action, pending] = useActionState(sendLoginLink, null as any);
  if (state?.sent)
    return <p className="ok">If <b>{state.email}</b> has a hance account, a sign-in link is on its way. It works once and expires soon.</p>;
  return (
    <form action={action} className="stack">
      <input type="hidden" name="next" value={next} />
      <input name="email" type="email" required autoComplete="email" placeholder="you@company.com" aria-label="Email" />
      <button className="btn p" disabled={pending}>{pending ? 'Sending…' : 'Email me a sign-in link'}</button>
      {state?.error && <p className="err">{state.error}</p>}
    </form>
  );
}
