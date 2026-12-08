import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from '../supabase';

// supabase-js hides the real edge-function error behind a hardcoded
// "Edge Function returned a non-2xx status code" message — the actual JSON
// body (what our functions put in `{ error }`) is only reachable via
// FunctionsHttpError.context, an unread Response. This reads it properly.
export async function invokeFunction<T = any>(
  name: string,
  body: Record<string, unknown>,
): Promise<{ data: T | null; error: string | null }> {
  const first = await invokeOnce<T>(name, body);
  if (first.status !== 401) return first.result;
  // The token was refused: the session it belongs to was closed (signed out
  // elsewhere, account switched in another tab) even though the database
  // still accepts it, as it only checks the signature. Renew the session
  // and try once more; if it cannot be renewed, sign out locally so the
  // app goes back to the login screen instead of half working.
  const { data: refreshed, error: refreshError } = await supabase.auth.refreshSession();
  if (refreshError || !refreshed.session) {
    await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
    return { data: null, error: 'Votre session a expiré. Reconnectez-vous.' };
  }
  return (await invokeOnce<T>(name, body)).result;
}

async function invokeOnce<T>(name: string, body: Record<string, unknown>): Promise<{ status: number | null; result: { data: T | null; error: string | null } }> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    const status = error instanceof FunctionsHttpError ? (error.context as Response).status : null;
    return { status, result: await readError<T>(error) };
  }
  if ((data as any)?.error) return { status: 200, result: { data: null, error: String((data as any).error) } };
  return { status: 200, result: { data: (data as T) ?? null, error: null } };
}

async function readError<T>(error: unknown): Promise<{ data: T | null; error: string | null }> {
  if (error instanceof FunctionsHttpError) {
    try {
      const payload = await error.context.json();
      if (payload?.error) return { data: null, error: String(payload.error) };
    } catch {
      // response wasn't JSON — fall through to the generic message
    }
  }
  return { data: null, error: error instanceof Error ? error.message : String(error) };
}
