// App user accounts (Supabase Auth) + server wallet.
// The anon key is public by design; Row Level Security keeps each user to their own rows,
// and every balance change goes through the Vercel API with the service role.
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { backendUrl } from './higgsfieldApiService';
import { isNativeAndroidRuntime } from '../utils/nativeAndroid';

/**
 * Public "email confirmed" page on the separate public site (public-site/, its own Vercel project —
 * never the Web Admin address). Set VITE_AUTH_SITE_URL; when it's missing Supabase falls back to
 * its own Site URL setting.
 */
export function emailConfirmRedirectUrl(): string | undefined {
  const site = (import.meta.env.VITE_AUTH_SITE_URL || '').trim().replace(/\/+$/, '');
  return site ? `${site}/auth/confirmed` : undefined;
}

/** Sends the sign-up confirmation email again. */
export async function resendConfirmationEmail(email: string): Promise<{ error?: string }> {
  if (!supabase) return { error: 'Sign-in is not configured.' };
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email: email.trim(),
    options: { emailRedirectTo: emailConfirmRedirectUrl() },
  });
  return { error: error?.message };
}

/** Deep link the Android app receives after Google sign-in (registered in AndroidManifest.xml). */
export const NATIVE_AUTH_REDIRECT = 'com.latshin.ai://auth-callback';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const supabase: SupabaseClient | null =
  SUPABASE_URL && SUPABASE_ANON_KEY
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          storageKey: 'latshin-auth',
          flowType: 'pkce',
          // Web: Google sends the browser back with ?code=… and supabase-js finishes sign-in itself.
          // Android: the code arrives through the deep link instead (see installNativeAuthListener).
          detectSessionInUrl: typeof window !== 'undefined' && !isNativeAndroidRuntime(),
        },
      })
    : null;

export interface AccountProfile {
  id: string;
  email: string | null;
  display_name: string | null;
  avatar_id: string | null;
  balance_cents: number;
  free_messages_remaining: number;
  free_images_remaining: number;
  is_banned: boolean;
  ban_reason: string | null;
  must_change_password: boolean;
  free_reset_at?: string | null;
}

export async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token || null;
}

/**
 * Adds "Authorization: Bearer <user token>" to every backend /api call (except admin routes,
 * which carry their own admin token). Install AFTER the native URL bridge.
 */
let authFetchInstalled = false;
export function installAuthFetch(): void {
  if (authFetchInstalled || typeof window === 'undefined' || !supabase) return;
  authFetchInstalled = true;
  const base = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  const inner = window.fetch.bind(window);
  const isBackend = (url: string) =>
    (url.startsWith('/api/') || (base && url.startsWith(`${base}/api/`))) && !url.includes('/api/admin');

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (!isBackend(url)) return inner(input, init);
    const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
    if (!headers.has('Authorization')) {
      const token = await getAccessToken();
      if (token) headers.set('Authorization', `Bearer ${token}`);
    }
    if (input instanceof Request) return inner(new Request(input, { ...init, headers }));
    return inner(input, { ...init, headers });
  };
}

/**
 * Google sign-in / sign-up via Supabase's own OAuth (same button: Supabase creates the account on
 * first use). Superseded by `signInWithGoogleClerk` below (Clerk now brokers Google sign-in) — kept
 * here, unused by the UI, as a known-working fallback if the Clerk bridge is ever disabled.
 * Android opens the system browser because Google blocks sign-in inside app WebViews.
 */
export async function signInWithGoogle(): Promise<{ error?: string }> {
  if (!supabase) return { error: 'Sign-in is not configured.' };
  const native = isNativeAndroidRuntime();
  const redirectTo = native ? NATIVE_AUTH_REDIRECT : `${window.location.origin}${window.location.pathname}`;
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: native, queryParams: { prompt: 'select_account' } },
  });
  if (error) return { error: error.message };
  if (native && data?.url) {
    try {
      await Browser.open({ url: data.url, presentationStyle: 'popover' });
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Could not open the browser.' };
    }
  }
  return {};
}

/**
 * Google sign-in brokered by Clerk (see public-site/auth/clerk-start.html + clerk-callback.html
 * and web-admin/api/clerk-exchange.ts). Google refuses to complete sign-in inside the app's own
 * WebView, so this opens Clerk's hosted Google flow in the system browser — same reason
 * `signInWithGoogle` above does. Once Clerk confirms the Google identity, the exchange endpoint
 * hands back a one-time Supabase sign-in token; `completeClerkSignIn` below finishes it into a
 * completely normal Supabase session — same wallet/profile/admin-temp-password path as any
 * other account.
 */
function clerkBridgeUrl(platform: 'android' | 'web', returnTo?: string): string | undefined {
  const site = (import.meta.env.VITE_AUTH_SITE_URL || '').trim().replace(/\/+$/, '');
  if (!site) return undefined;
  const params = new URLSearchParams({ platform });
  if (returnTo) params.set('return', returnTo);
  return `${site}/auth/clerk-start.html?${params.toString()}`;
}

export async function signInWithGoogleClerk(): Promise<{ error?: string }> {
  const native = isNativeAndroidRuntime();
  const url = clerkBridgeUrl(native ? 'android' : 'web', native ? undefined : `${window.location.origin}${window.location.pathname}`);
  if (!url) return { error: 'Google sign-in is not configured (VITE_AUTH_SITE_URL is missing).' };
  if (!native) {
    window.location.href = url;
    return {};
  }
  try {
    await Browser.open({ url, presentationStyle: 'popover' });
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Could not open the browser.' };
  }
  return {};
}

/** Exchanges the one-time token the Clerk bridge handed back for a real Supabase session. */
async function completeClerkSignIn(email: string, token: string): Promise<{ error?: string }> {
  if (!supabase) return { error: 'Sign-in is not configured.' };
  const { error } = await supabase.auth.verifyOtp({ email, token, type: 'magiclink' });
  return { error: error?.message };
}

/**
 * Finishes the Clerk Google bridge on the WEB (non-native) build, after the browser redirects
 * back to this same page with `?clerk=1&email=&token=`. Call once at startup, before the app
 * reads the URL for anything else. The native equivalent lives in installNativeAuthListener below.
 */
export function installWebClerkAuthListener(onError?: (message: string) => void): void {
  if (typeof window === 'undefined' || !supabase || isNativeAndroidRuntime()) return;
  const params = new URLSearchParams(window.location.search);
  if (params.get('clerk') !== '1') return;
  const email = params.get('email');
  const token = params.get('token');
  // Strip the one-time token from the visible URL / browser history either way.
  const clean = new URL(window.location.href);
  clean.search = '';
  window.history.replaceState(null, '', clean.toString());
  if (!email || !token) {
    onError?.('Google sign-in did not return a valid token.');
    return;
  }
  void completeClerkSignIn(email, token).then(({ error }) => {
    if (error) onError?.(error);
  });
}

/** Finishes Google sign-in when Android hands the deep link back to the app. */
let nativeAuthListenerInstalled = false;
export function installNativeAuthListener(onError?: (message: string) => void): void {
  if (nativeAuthListenerInstalled || !supabase || !isNativeAndroidRuntime()) return;
  nativeAuthListenerInstalled = true;
  void CapApp.addListener('appUrlOpen', async ({ url }) => {
    if (!url || !url.startsWith(NATIVE_AUTH_REDIRECT)) return;
    try {
      await Browser.close();
    } catch {
      // already closed
    }
    const parsed = new URL(url.replace(NATIVE_AUTH_REDIRECT, 'https://callback.local/'));
    const hash = new URLSearchParams(parsed.hash.replace(/^#/, ''));
    // Coming back from the Clerk Google bridge (com.latshin.ai://auth-callback?clerk=1&email=…&token=…)
    if (parsed.searchParams.get('clerk') === '1') {
      const email = parsed.searchParams.get('email');
      const token = parsed.searchParams.get('token');
      if (!email || !token) return onError?.('Google sign-in did not return a valid token.');
      const { error } = await completeClerkSignIn(email, token);
      if (error) onError?.(error);
      return;
    }
    // Coming back from the "email confirmed" web page (com.latshin.ai://auth-callback?confirmed=1[&code=…])
    const fromEmail = parsed.searchParams.get('confirmed') === '1';
    const errorText = parsed.searchParams.get('error_description') || hash.get('error_description');
    if (errorText) return onError?.(errorText);
    const code = parsed.searchParams.get('code');
    if (code) {
      const { error } = await supabase!.auth.exchangeCodeForSession(code);
      // Confirmed on another device / browser: the email is verified, the user just signs in.
      if (error) {
        if (fromEmail) window.dispatchEvent(new CustomEvent('latshin:auth-notice', { detail: 'email_confirmed' }));
        else onError?.(error.message);
      }
      return;
    }
    if (fromEmail) {
      window.dispatchEvent(new CustomEvent('latshin:auth-notice', { detail: 'email_confirmed' }));
      return;
    }
    // implicit-flow fallback
    const access_token = hash.get('access_token');
    const refresh_token = hash.get('refresh_token');
    if (access_token && refresh_token) {
      const { error } = await supabase!.auth.setSession({ access_token, refresh_token });
      if (error) onError?.(error.message);
    }
  });
}

async function api<T = any>(path: string, init?: RequestInit): Promise<{ ok: boolean; status: number; data: T }> {
  const res = await fetch(backendUrl(path), {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
  });
  const data = (await res.json().catch(() => ({}))) as T;
  return { ok: res.ok, status: res.status, data };
}

export async function fetchMe(): Promise<{
  profile: AccountProfile;
  pendingTopups: number;
  freeTier?: { messages: number; images: number; next_reset_at: string | null };
} | null> {
  const r = await api('/api/me');
  return r.ok ? (r.data as any) : null;
}

export async function requestTopup(payload: {
  amount_cents: number;
  payment_method_id: string;
  payment_method_name: string;
  reference_code: string;
  details?: Record<string, unknown>;
}): Promise<{ success: boolean; message?: string }> {
  const r = await api<any>('/api/me/topup', { method: 'POST', body: JSON.stringify(payload) });
  return r.ok ? { success: true } : { success: false, message: r.data?.message };
}

export type GiftCardRedeemResult =
  | { success: true; amount_cents: number; balance_cents: number }
  | { success: false; reason: string; message?: string };

/** Redeems a single-use gift card. On success the server wallet is already credited. */
export async function redeemGiftCard(code: string): Promise<GiftCardRedeemResult> {
  try {
    const r = await api<any>('/api/me/redeem', { method: 'POST', body: JSON.stringify({ code }) });
    if (r.ok && r.data?.success) {
      window.dispatchEvent(new CustomEvent('latshin:wallet-refresh'));
      return { success: true, amount_cents: Number(r.data.amount_cents) || 0, balance_cents: Number(r.data.balance_cents) || 0 };
    }
    const reason = String(r.data?.reason || (r.status === 401 ? 'UNAUTHORIZED' : 'FAILED'));
    return { success: false, reason, message: r.data?.message || r.data?.error };
  } catch {
    return { success: false, reason: 'NETWORK' };
  }
}

export async function changeMyPassword(password: string): Promise<{ success: boolean; message?: string }> {
  const r = await api<any>('/api/me/password', { method: 'POST', body: JSON.stringify({ password }) });
  return r.ok ? { success: true } : { success: false, message: r.data?.message };
}

export async function updateMyProfile(patch: { display_name?: string; avatar_id?: string }): Promise<boolean> {
  return (await api('/api/me/profile', { method: 'POST', body: JSON.stringify(patch) })).ok;
}

export function friendlyAuthError(message: string | undefined, isRtl: boolean): string {
  const m = (message || '').toLowerCase();
  if (m.includes('invalid login')) return isRtl ? 'البريد أو كلمة المرور غير صحيحة.' : 'Wrong email or password.';
  if (m.includes('email not confirmed')) return isRtl ? 'يرجى تأكيد بريدك الإلكتروني أولاً (راجع صندوق الوارد).' : 'Please confirm your email first (check your inbox).';
  if (m.includes('already registered') || m.includes('already been registered')) return isRtl ? 'هذا البريد مسجّل مسبقاً. سجّل الدخول بدلاً من ذلك.' : 'This email is already registered. Sign in instead.';
  if (m.includes('banned')) return isRtl ? 'تم إيقاف هذا الحساب. تواصل مع الدعم.' : 'This account is suspended. Contact support.';
  if (m.includes('rate limit') || m.includes('too many')) return isRtl ? 'محاولات كثيرة. حاول بعد قليل.' : 'Too many attempts. Try again shortly.';
  if (m.includes('password')) return isRtl ? 'كلمة المرور يجب أن تكون 8 أحرف على الأقل.' : 'Password must be at least 8 characters.';
  return message || (isRtl ? 'حدث خطأ. حاول مرة أخرى.' : 'Something went wrong. Please try again.');
}

/** Session + server profile, refreshed after usage and every 60 s. */
export function useAccount() {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [pendingTopups, setPendingTopups] = useState(0);
  const [freeResetAt, setFreeResetAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const refreshTimer = useRef<number | null>(null);

  const refresh = useCallback(async () => {
    const me = await fetchMe();
    if (me) {
      setProfile(me.profile);
      setPendingTopups(me.pendingTopups || 0);
      const next =
        me.freeTier?.next_reset_at ||
        (me.profile.free_reset_at ? new Date(new Date(me.profile.free_reset_at).getTime() + 86400000).toISOString() : null);
      setFreeResetAt(next);
    }
    return me;
  }, []);

  /** Debounced refresh (call after every chat / image / video). */
  const refreshSoon = useCallback(() => {
    if (refreshTimer.current) window.clearTimeout(refreshTimer.current);
    refreshTimer.current = window.setTimeout(() => void refresh(), 1200);
  }, [refresh]);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      if (!s) setProfile(null);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) return;
    void refresh();
    const id = window.setInterval(() => void refresh(), 60_000);
    const onWalletChange = () => void refresh();
    window.addEventListener('latshin:wallet-refresh', onWalletChange);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('latshin:wallet-refresh', onWalletChange);
    };
  }, [session, refresh]);

  const signIn = async (email: string, password: string) => {
    if (!supabase) return { error: 'Sign-in is not configured.' };
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    return { error: error?.message };
  };

  const signUp = async (email: string, password: string, displayName: string, lang: 'ar' | 'en' = 'ar') => {
    if (!supabase) return { error: 'Sign-up is not configured.', needsConfirmation: false };
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      // `lang` reaches the confirmation email template as {{ .Data.lang }} so it renders
      // in the language the user signed up in (see supabase/email-templates/).
      options: { data: { display_name: displayName.trim(), lang }, emailRedirectTo: emailConfirmRedirectUrl() },
    });
    return { error: error?.message, needsConfirmation: !error && !data.session };
  };

  const signOut = async () => {
    await supabase?.auth.signOut();
    setProfile(null);
  };

  return {
    configured: Boolean(supabase),
    session,
    profile,
    pendingTopups,
    freeResetAt,
    loading,
    refresh,
    refreshSoon,
    signIn,
    signUp,
    signInWithGoogle,
    signInWithGoogleClerk,
    signOut,
  };
}

export type AccountState = ReturnType<typeof useAccount>;
