import Logo from '@/components/Logo';
import LoginForm from '@/components/LoginForm';
import { getViewer } from '@/lib/session';
import { acceptInvite } from '@/app/actions';

export default async function Invite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const v = await getViewer();
  return (
    <div className="auth">
      <div className="box">
        <Logo size={34} />
        <h1 style={{ fontSize: 26, margin: '22px 0 4px' }}>You’re invited</h1>
        {!v ? (
          <>
            <p className="mut" style={{ marginBottom: 18 }}>Sign in with the email address this invitation was sent to, then you’ll come right back here.</p>
            <LoginForm next={`/invite/${token}`} />
          </>
        ) : (
          <form action={acceptInvite} className="stack">
            <p className="mut">Signed in as <b>{v.profile.email}</b>. Joining only works if the invite was sent to this address.</p>
            <input type="hidden" name="token" value={token} />
            <button className="btn p">Join the workspace</button>
          </form>
        )}
      </div>
    </div>
  );
}
