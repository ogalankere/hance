import Logo from '@/components/Logo';

export default async function NoAccess({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const { reason } = await searchParams;
  return (
    <div className="auth">
      <div className="box">
        <Logo size={34} />
        <h1 style={{ fontSize: 26, margin: '22px 0 4px' }}>No workspace yet</h1>
        <p className="mut" style={{ marginBottom: 18 }}>
          {reason === 'invite'
            ? 'That invite isn’t valid for this account. It may have expired, been used already, or been sent to a different email address. Ask hance for a fresh one.'
            : 'This account isn’t linked to a workspace. Open the invitation email from hance, or ask us to send a new one.'}
        </p>
        <form action="/auth/signout" method="post"><button className="btn">Sign out</button></form>
      </div>
    </div>
  );
}
