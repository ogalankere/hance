import Logo from '@/components/Logo';
import LoginForm from '@/components/LoginForm';

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <div className="auth">
      <div className="box">
        <Logo size={34} />
        <h1 style={{ fontSize: 26, margin: '22px 0 4px' }}>Sign in</h1>
        <p className="mut" style={{ marginBottom: 18 }}>We’ll email you a one-time link. No passwords to remember or leak.</p>
        {error && <p className="err">That link has expired or was already used. Request a new one.</p>}
        <LoginForm />
        <p className="mut" style={{ marginTop: 18 }}>Access is by invitation only.</p>
      </div>
    </div>
  );
}
