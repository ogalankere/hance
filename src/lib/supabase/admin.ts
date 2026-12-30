import 'server-only';
import { createClient } from '@supabase/supabase-js';

/**
 * SERVICE ROLE client: bypasses row-level security. Server-only (the import above makes the build fail if a
 * client component ever imports this). Use it ONLY for: Stripe webhook writes, sending invite emails.
 * Never use it to answer a user's own reads, those go through supabaseServer() so RLS applies.
 */
export function supabaseAdmin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
