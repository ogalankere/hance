import { cookies } from 'next/headers';
import ThemeToggle from '@/components/ThemeToggle';
import { requireViewer } from '@/lib/session';
import { saveProfile, setAvailability } from '@/app/actions';

export default async function Settings({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string }> }) {
  const v = await requireViewer();
  const { error, notice } = await searchParams;
  const theme = (await cookies()).get('theme')?.value ?? 'auto';
  const s = v.profile.settings ?? {};
  return (
    <>
      <h1>Settings</h1><div className="mut" style={{ marginBottom: 18 }}>{v.profile.email}</div>
      {error && <p className="err">{error}</p>}{notice && <p className="ok">{notice}</p>}
      <form action={saveProfile} className="set">
        <h3>Profile</h3>
        <div className="sr"><span>Name</span><input name="full_name" defaultValue={v.profile.full_name} maxLength={120} /></div>
        <div className="sr"><span>Email me about new messages</span><input type="checkbox" name="notify_messages" defaultChecked={s.notify_messages !== false} style={{ width: 'auto' }} /></div>
        <div className="sr"><span>Email me when a request changes status</span><input type="checkbox" name="notify_status" defaultChecked={s.notify_status !== false} style={{ width: 'auto' }} /></div>
        <div className="sr"><span /><button className="btn p">Save</button></div>
      </form>
      <div className="set"><h3>Appearance</h3><div className="sr"><span>Theme</span><ThemeToggle initial={theme} /></div></div>
      {v.role === 'freelancer' && (
        <form action={setAvailability} className="set"><h3>Availability</h3>
          <div className="sr"><span>Available for new work</span><input type="checkbox" name="available" defaultChecked={v.profile.available} style={{ width: 'auto' }} /></div>
          <div className="sr"><span /><button className="btn">Update</button></div></form>
      )}
      <div className="set"><h3>Account</h3>
        <div className="sr"><span>Signed in with a one-time email link. There is no password to steal.</span>
          <form action="/auth/signout" method="post"><button className="btn">Sign out</button></form></div></div>
    </>
  );
}
