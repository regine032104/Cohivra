import type { SupabaseClient, User } from '@supabase/supabase-js';

export const mobileCallback = 'cohivra://auth/callback';
export const isLoginLink = (url: string) => url.split(/[?#]/, 1)[0] === mobileCallback;

export function verifiedGmail(user: User) {
  return /^[^@\s]+@gmail\.com$/i.test(user.email ?? '') &&
    (!!user.email_confirmed_at || user.user_metadata?.email_verified === true);
}

type Auth = Pick<SupabaseClient['auth'], 'signInWithOAuth' | 'exchangeCodeForSession'>;
type Browser = (url: string, redirectUrl: string) => Promise<{ type: string; url?: string }>;

export async function finishGoogleLogin(auth: Auth, url: string) {
  if (!isLoginLink(url)) throw new Error('Unexpected sign-in address. Please try again.');
  const { searchParams, hash } = new URL(url);
  const code = searchParams.get('code');
  if (!code || searchParams.has('error') || hash.includes('error=')) {
    throw new Error('Google sign-in was not completed. Use the same verified Gmail account as on the website.');
  }
  const flowId = searchParams.get('sb_flow_id');
  const { error, data } = await auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
  if (error || !data.session) throw new Error('The sign-in link could not be verified. Please sign in again.');
}

export async function googleLogin(auth: Auth, open: Browser) {
  const { data, error } = await auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: mobileCallback, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
  });
  if (error || !data.url) throw new Error('Could not start Google sign-in. Check your connection and try again.');
  const result = await open(data.url, mobileCallback);
  if (result.type === 'cancel' || result.type === 'dismiss') return;
  if (result.type !== 'success' || !result.url) throw new Error('Google sign-in did not return to Cohivra. Please try again.');
  await finishGoogleLogin(auth, result.url);
}
