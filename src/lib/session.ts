import { cache } from 'react';
import { redirect } from 'next/navigation';
import { supabaseServer } from '@/lib/supabase/server';

export type Role = 'admin' | 'freelancer' | 'client';

/** Who is logged in, resolved once per request. role/client_id come from the profiles table, never from the token. */
export const getViewer = cache(async () => {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser(); // verifies the token with Supabase (not just decoding it)
  if (!user) return null;
  const { data: profile } = await sb.from('profiles')
    .select('id,email,full_name,role,client_id,available,settings').eq('id', user.id).single();
  if (!profile) return null;
  let client: any = null;
  if (profile.client_id) {
    const { data } = await sb.from('clients').select('*').eq('id', profile.client_id).single();
    client = data;
  }
  return { sb, user, profile: profile as any, client, role: profile.role as Role };
});

export async function requireViewer() {
  const v = await getViewer();
  if (!v) redirect('/login');
  return v;
}

export async function requireRole(...roles: Role[]) {
  const v = await requireViewer();
  if (!roles.includes(v.role)) redirect('/dashboard');
  return v;
}

export const isPaid = (client: any) => ['active', 'trialing'].includes(client?.subscription_status);
