import { createMiddleware } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';
import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from './config';
import { supabase as browserSupabase } from './client';

function createSupabaseFetch(supabaseKey: string): typeof fetch {
  return (input, init) => {
    const headers = new Headers(typeof Request !== 'undefined' && input instanceof Request ? input.headers : undefined);
    if (init?.headers) new Headers(init.headers).forEach((value, key) => headers.set(key, value));
    if ((supabaseKey.startsWith('sb_publishable_') || supabaseKey.startsWith('sb_secret_')) && headers.get('Authorization') === `Bearer ${supabaseKey}`) headers.delete('Authorization');
    headers.set('apikey', supabaseKey);
    return fetch(input, { ...init, headers });
  };
}

export const requireSupabaseAuth = createMiddleware({ type: 'function' })
  .client(async ({ next }) => {
    // TanStack server-function RPCs do not automatically forward the Supabase
    // browser session. Attach the current access token to every protected call.
    const { data, error } = await browserSupabase.auth.getSession();
    if (error) throw new Error('Sesi login tidak dapat dibaca. Silakan masuk kembali.');
    let session = data.session;
    if (!session) throw new Error('Sesi login tidak ditemukan. Silakan masuk kembali.');
    // Refresh proactively when the access token is expired or about to expire.
    if (session.expires_at && session.expires_at <= Math.floor(Date.now() / 1000) + 30) {
      const refreshed = await browserSupabase.auth.refreshSession();
      if (refreshed.error || !refreshed.data.session) {
        throw new Error('Sesi login kedaluwarsa dan tidak dapat diperbarui. Silakan masuk kembali.');
      }
      session = refreshed.data.session;
    }
    return next({ headers: { Authorization: `Bearer ${session.access_token}` } });
  })
  .server(async ({ next }) => {
  const request = getRequest();
  if (!request?.headers) throw new Error('Unauthorized: No request headers available');
  const authHeader = request.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) throw new Error('Unauthorized: No authorization header provided');
  const token = authHeader.slice('Bearer '.length);
  if (!token || token.split('.').length !== 3) throw new Error('Unauthorized: Invalid token');
  const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    global: { fetch: createSupabaseFetch(SUPABASE_PUBLISHABLE_KEY), headers: { Authorization: `Bearer ${token}` } },
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.auth.getClaims(token);
  if (error || !data?.claims) {
    // Do not leak the token or raw JWT to the client. The configured project is
    // deliberately shared with the browser client to prevent cross-project JWT validation.
    console.warn('Supabase server-function JWT validation failed:', error?.message ?? 'No claims returned');
    throw new Error('Sesi login tidak valid atau sudah kedaluwarsa. Silakan masuk kembali.');
  }
  if (!data.claims.sub) throw new Error('Unauthorized: No user ID found in token');
  return next({ context: { supabase, userId: data.claims.sub, claims: data.claims } });
});
