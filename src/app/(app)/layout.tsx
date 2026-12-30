import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import Link from 'next/link';
import Logo from '@/components/Logo';
import Nav from '@/components/Nav';
import ThemeToggle from '@/components/ThemeToggle';
import { requireViewer, isPaid } from '@/lib/session';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const v = await requireViewer();
  if (v.role === 'client') {
    if (!v.client) redirect('/no-access');
    if (!v.client.onboarding_done) redirect('/onboarding');
  }

  // unread = messages from other people that this user hasn't opened yet (RLS limits this to what they may see)
  const [{ data: msgs }, { data: reads }] = await Promise.all([
    v.sb.from('messages').select('id,author_id').order('created_at', { ascending: false }).limit(200),
    v.sb.from('message_reads').select('message_id').eq('user_id', v.user.id).limit(500),
  ]);
  const seen = new Set((reads ?? []).map((r: any) => r.message_id));
  const unread = (msgs ?? []).filter((m: any) => m.author_id !== v.user.id && !seen.has(m.id)).length;

  const nav =
    v.role === 'admin' ? [
      { href: '/dashboard', label: 'Overview' }, { href: '/requests', label: 'Requests' }, { href: '/calendar', label: 'Calendar' },
      { href: '/inbox', label: 'Inbox', badge: unread }, { href: '/files', label: 'Files' },
      { href: '/clients', label: 'Clients' }, { href: '/team', label: 'Team' }, { href: '/settings', label: 'Settings' },
    ] : v.role === 'freelancer' ? [
      { href: '/dashboard', label: 'My work' }, { href: '/requests', label: 'Requests' }, { href: '/calendar', label: 'Calendar' },
      { href: '/inbox', label: 'Inbox', badge: unread }, { href: '/files', label: 'Files' }, { href: '/settings', label: 'Settings' },
    ] : [
      { href: '/dashboard', label: 'Home' }, { href: '/requests', label: 'Requests' }, { href: '/calendar', label: 'Calendar' },
      { href: '/inbox', label: 'Inbox', badge: unread }, { href: '/files', label: 'Files' },
      { href: '/billing', label: 'Billing' }, { href: '/settings', label: 'Settings' },
    ];
  const theme = (await cookies()).get('theme')?.value ?? 'auto';
  const lapsed = v.role === 'client' && !isPaid(v.client);

  return (
    <div className="app">
      <aside className="side">
        <Link href="/dashboard"><Logo /></Link>
        <Nav items={nav} />
        <div className="sidefoot">
          <ThemeToggle initial={theme} />
          <div className="mut">
            <b style={{ color: 'var(--ink)' }}>{v.profile.full_name || v.profile.email}</b><br />
            {v.role === 'client' ? v.client?.name : v.role === 'admin' ? 'Admin' : 'Freelancer'}
          </div>
          <form action="/auth/signout" method="post"><button className="btn" style={{ width: '100%' }}>Sign out</button></form>
        </div>
      </aside>
      <main>
        {lapsed && (
          <div className="banner">
            <span>Your subscription isn’t active, so new requests are paused.</span>
            <Link href="/billing" className="btn p">Fix billing</Link>
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
