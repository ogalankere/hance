'use server';
// All mutations. Every one runs as the logged-in user (RLS + database guards decide), validates its input with zod,
// and returns a generic message on failure. Next.js server actions also verify the request Origin (CSRF).
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireViewer, getViewer, isPaid } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { supabaseServer } from '@/lib/supabase/server';
import { siteUrl } from '@/lib/env';
import { safeNext } from '@/lib/status';

const NO = 'You don’t have permission to do that.';
const optUuid = z.string().uuid().optional().or(z.literal(''));

function explain(e: any) {
  console.error('[action]', e?.code, e?.message);
  if (e?.code === '42501') return NO;
  if (e?.code === '23514' || e?.code === '23505' || e?.code === '23503') return 'That change isn’t allowed.';
  return 'Something went wrong. Please try again.';
}
function back(path: string, kind: 'error' | 'notice', msg: string): never {
  const u = new URL(path, 'http://x');
  u.searchParams.set(kind, msg);
  redirect(u.pathname + u.search);
}

// ───────────── sign in (public) ─────────────
export async function sendLoginLink(_prev: any, fd: FormData) {
  const p = z.object({ email: z.string().trim().toLowerCase().email().max(254), next: z.string().optional() }).safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: 'Enter a valid email address.' };
  const sb = await supabaseServer();
  // shouldCreateUser:false => this can never be used to create accounts; invites are the only way in.
  const { error } = await sb.auth.signInWithOtp({
    email: p.data.email,
    options: { shouldCreateUser: false, emailRedirectTo: `${siteUrl()}/auth/confirm?next=${encodeURIComponent(safeNext(p.data.next))}` },
  });
  if (error) console.error('[login link]', error.message);
  // Same answer whether or not the address has an account, so the form can't be used to discover who is a client.
  return { sent: true, email: p.data.email };
}

// ───────────── requests ─────────────
const KINDS = ['static_ad', 'video_ad', 'landing_page', 'email', 'brand', 'other'] as const;

export async function createRequest(fd: FormData) {
  const v = await requireViewer();
  const p = z.object({
    title: z.string().trim().min(1).max(200), kind: z.enum(KINDS),
    description: z.string().max(5000).default(''), priority: z.enum(['low', 'normal', 'high']).default('normal'),
    due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')), client_id: optUuid,
  }).safeParse(Object.fromEntries(fd));
  if (!p.success) back('/requests/new', 'error', 'Please check the form.');
  const d = p.data!;
  const client_id = v.role === 'client' ? v.profile.client_id : d.client_id;
  if (!client_id) back('/requests/new', 'error', 'Choose a client.');
  if (v.role === 'client' && !isPaid(v.client)) back('/requests/new', 'error', 'Your subscription isn’t active. Update billing to send new requests.');
  const { data, error } = await v.sb.from('requests')
    .insert({ client_id, title: d.title, kind: d.kind, description: d.description, priority: d.priority, due_date: d.due_date || null })
    .select('id').single();
  if (error) back('/requests/new', 'error', explain(error));
  revalidatePath('/requests');
  redirect(`/requests/${data!.id}`);
}

export async function setStatus(fd: FormData) {
  const v = await requireViewer();
  const p = z.object({ id: z.string().uuid(), status: z.enum(['new', 'in_progress', 'qa', 'review', 'done']) }).safeParse(Object.fromEntries(fd));
  if (!p.success) back('/requests', 'error', 'Invalid request.');
  const { data, error } = await v.sb.from('requests').update({ status: p.data!.status }).eq('id', p.data!.id).select('id');
  const path = `/requests/${p.data!.id}`;
  if (error || !data?.length) back(path, 'error', error ? explain(error) : NO);
  revalidatePath('/requests'); revalidatePath('/calendar'); revalidatePath('/dashboard');
  back(path, 'notice', 'Status updated.');
}

export async function assignRequest(fd: FormData) {
  const v = await requireViewer();
  const p = z.object({ id: z.string().uuid(), assignee: optUuid, next: z.string().optional() }).safeParse(Object.fromEntries(fd));
  if (!p.success) back('/requests', 'error', 'Invalid request.');
  const next = safeNext(p.data!.next, `/requests/${p.data!.id}`);
  const { data, error } = await v.sb.from('requests')
    .update({ assignee_id: p.data!.assignee || null }).eq('id', p.data!.id).select('id');
  if (error || !data?.length) back(next, 'error', error ? explain(error) : NO);
  revalidatePath('/requests'); revalidatePath('/team');
  back(next, 'notice', 'Assignment saved.');
}

// ───────────── messages ─────────────
export async function postMessage(fd: FormData) {
  const v = await requireViewer();
  const p = z.object({
    body: z.string().trim().min(1).max(4000), request_id: optUuid, client_id: optUuid,
    internal: z.string().optional(), next: z.string().optional(),
  }).safeParse(Object.fromEntries(fd));
  const next = safeNext((p.data as any)?.next ?? String(fd.get('next') ?? ''), '/inbox');
  if (!p.success) back(next, 'error', 'Write a message first.');
  const d = p.data!;
  let client_id: string | null = v.role === 'client' ? v.profile.client_id : d.client_id || null;
  const request_id = d.request_id || null;
  if (!client_id && request_id) {
    const { data: r } = await v.sb.from('requests').select('client_id').eq('id', request_id).single();
    client_id = r?.client_id ?? null;
  }
  if (!client_id) back(next, 'error', NO);
  // Freelancers can only write internal notes; clients can never write internal ones. The database enforces this too.
  const internal = v.role === 'freelancer' ? true : v.role === 'admin' ? d.internal === 'on' : false;
  const { error } = await v.sb.from('messages').insert({ client_id, request_id, author_id: v.user.id, body: d.body, internal });
  if (error) back(next, 'error', explain(error));
  revalidatePath('/inbox'); revalidatePath(`/requests/${request_id}`); revalidatePath('/', 'layout');
  redirect(next);
}

export async function markRead(ids: string[]) {
  const v = await getViewer();
  if (!v) return;
  const list = z.array(z.string().uuid()).max(200).safeParse(ids);
  if (!list.success || !list.data.length) return;
  await v.sb.from('message_reads')
    .upsert(list.data.map((message_id) => ({ message_id, user_id: v.user.id })), { onConflict: 'message_id,user_id', ignoreDuplicates: true });
  revalidatePath('/', 'layout');
}

export async function submitFeedback(fd: FormData) {
  const v = await requireViewer();
  const p = z.object({ request_id: z.string().uuid(), rating: z.coerce.number().int().min(1).max(5), body: z.string().max(2000).default('') })
    .safeParse(Object.fromEntries(fd));
  if (!p.success) back('/requests', 'error', 'Pick a rating.');
  const path = `/requests/${p.data!.request_id}`;
  if (!v.profile.client_id) back(path, 'error', NO);
  const { error } = await v.sb.from('feedback').insert({
    request_id: p.data!.request_id, client_id: v.profile.client_id, author_id: v.user.id, rating: p.data!.rating, body: p.data!.body,
  });
  if (error) back(path, 'error', error.code === '23505' ? 'You already left feedback on this one.' : explain(error));
  revalidatePath(path);
  back(path, 'notice', 'Thanks for the feedback!');
}

// ───────────── files ─────────────
export async function registerAsset(input: { clientId: string; requestId?: string; path: string; name: string; mime: string; size: number; kind: string }) {
  const v = await getViewer();
  if (!v) return { ok: false as const, error: 'Please sign in again.' };
  const p = z.object({
    clientId: z.string().uuid(), requestId: z.string().uuid().optional(), path: z.string().min(3).max(400),
    name: z.string().min(1).max(255), mime: z.string().max(100), size: z.number().int().min(0).max(52428800),
    kind: z.enum(['brand', 'upload', 'deliverable']),
  }).safeParse(input);
  if (!p.success || !p.data.path.startsWith(p.data.clientId + '/') || p.data.path.includes('..'))
    return { ok: false as const, error: 'Invalid file.' };
  const { error } = await v.sb.from('assets').insert({
    client_id: p.data.clientId, request_id: p.data.requestId ?? null, name: p.data.name, path: p.data.path,
    mime: p.data.mime, size_bytes: p.data.size, kind: p.data.kind, uploaded_by: v.user.id,
  });
  if (error) return { ok: false as const, error: explain(error) };
  revalidatePath('/files');
  if (p.data.requestId) revalidatePath(`/requests/${p.data.requestId}`);
  return { ok: true as const };
}

// ───────────── settings / profile ─────────────
export async function saveProfile(fd: FormData) {
  const v = await requireViewer();
  const p = z.object({ full_name: z.string().trim().max(120) }).safeParse(Object.fromEntries(fd));
  if (!p.success) back('/settings', 'error', 'Name is too long.');
  const settings = { ...(v.profile.settings ?? {}), notify_messages: fd.get('notify_messages') === 'on', notify_status: fd.get('notify_status') === 'on' };
  const { error } = await v.sb.from('profiles').update({ full_name: p.data!.full_name, settings }).eq('id', v.user.id);
  if (error) back('/settings', 'error', explain(error));
  revalidatePath('/', 'layout');
  back('/settings', 'notice', 'Saved.');
}

export async function setAvailability(fd: FormData) {
  const v = await requireViewer();
  await v.sb.from('profiles').update({ available: fd.get('available') === 'on' }).eq('id', v.user.id);
  revalidatePath('/settings'); revalidatePath('/team');
  redirect('/settings');
}

// ───────────── onboarding ─────────────
export async function saveOnboarding(step: number, brand: Record<string, any>, goals: Record<string, any>) {
  const v = await getViewer();
  if (!v || v.role !== 'client' || !v.profile.client_id) return { ok: false as const };
  const p = z.object({
    step: z.number().int().min(0).max(10),
    brand: z.object({ company: z.string().max(120).optional(), website: z.string().max(300).optional(), voice: z.string().max(500).optional(), colors: z.string().max(200).optional() }),
    goals: z.object({ picks: z.array(z.string().max(60)).max(12).optional(), notes: z.string().max(1000).optional() }),
  }).safeParse({ step, brand, goals });
  if (!p.success) return { ok: false as const };
  const { error } = await v.sb.from('clients')
    .update({ onboarding_step: p.data.step, brand: p.data.brand, goals: p.data.goals }).eq('id', v.profile.client_id);
  if (error) { console.error('[onboarding]', error.message); return { ok: false as const }; }
  return { ok: true as const };
}

export async function finishOnboarding() {
  const v = await requireViewer();
  if (v.role !== 'client' || !v.profile.client_id) redirect('/dashboard');
  if (!isPaid(v.client)) back('/onboarding', 'error', 'We haven’t received your payment yet. If you just paid, give it a few seconds and refresh.');
  await v.sb.from('clients').update({ onboarding_done: true, onboarding_step: 6 }).eq('id', v.profile.client_id);
  revalidatePath('/', 'layout');
  redirect('/dashboard');
}

// ───────────── admin: invites & team ─────────────
export async function inviteAction(_prev: any, fd: FormData) {
  const v = await requireViewer();
  if (v.role !== 'admin') return { error: NO };
  const p = z.object({
    email: z.string().trim().toLowerCase().email().max(254), role: z.enum(['client', 'freelancer']),
    client_name: z.string().trim().max(120).optional(), client_id: optUuid,
  }).safeParse(Object.fromEntries(fd));
  if (!p.success) return { error: 'Check the email address.' };
  let clientId: string | null = null;
  if (p.data.role === 'client') {
    if (p.data.client_id) clientId = p.data.client_id;
    else {
      if (!p.data.client_name) return { error: 'Enter a company name, or pick an existing company.' };
      const { data, error } = await v.sb.from('clients').insert({ name: p.data.client_name, contact_email: p.data.email }).select('id').single();
      if (error) return { error: explain(error) };
      clientId = data!.id;
    }
  }
  const { data: token, error } = await v.sb.rpc('create_invite', { p_email: p.data.email, p_role: p.data.role, p_client_id: clientId });
  if (error) return { error: explain(error) };
  const link = `${siteUrl()}/invite/${token}`;
  const { error: mailErr } = await supabaseAdmin().auth.admin.inviteUserByEmail(p.data.email, { redirectTo: `${siteUrl()}/auth/confirm?next=${encodeURIComponent('/invite/' + token)}` });
  if (mailErr) console.error('[invite email]', mailErr.message); // usually "already registered": the link below still works
  revalidatePath('/clients'); revalidatePath('/team');
  return { link, email: p.data.email, emailed: !mailErr };
}

export async function revokeAccess(fd: FormData) {
  const v = await requireViewer();
  const p = z.object({ user_id: z.string().uuid() }).safeParse(Object.fromEntries(fd));
  if (v.role !== 'admin' || !p.success) back('/team', 'error', NO);
  const { error } = await v.sb.rpc('admin_set_role', { p_user: p.data!.user_id, p_role: 'client', p_client_id: null });
  if (error) back('/team', 'error', explain(error));
  revalidatePath('/team');
  back('/team', 'notice', 'Access removed.');
}

export async function acceptInvite(fd: FormData) {
  const v = await requireViewer();
  const token = String(fd.get('token') ?? '');
  const { error } = await v.sb.rpc('accept_invite', { p_token: token });
  if (error) redirect('/no-access?reason=invite');
  revalidatePath('/', 'layout');
  redirect('/dashboard');
}
