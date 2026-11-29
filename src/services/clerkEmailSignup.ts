// Email sign-up where Clerk sends + checks the 6-digit confirmation code (instead of Supabase's
// confirmation link). Clerk only proves the person owns the email; the real account is then created
// in Supabase by web-admin/api/clerk-signup.ts with the person's own password, so sign-in, wallet and
// the admin "Set temp password" are unchanged. Clerk is loaded by <ClerkProvider> in src/main.tsx.
import { backendUrl } from './higgsfieldApiService';

/* eslint-disable @typescript-eslint/no-explicit-any */
type ClerkGlobal = any;

async function getClerk(): Promise<ClerkGlobal> {
  for (let i = 0; i < 100; i++) {
    const C = (window as any).Clerk;
    if (C?.loaded && C.client) return C;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('clerk_unavailable');
}

export function clerkSignupAvailable(): boolean {
  return Boolean(import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);
}

/** Clerk-side password only — never used to sign in. The person's real password goes to Supabase. */
function throwawayPassword(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('') + 'Aa1!';
}

/** Clerk error → short code we can translate (see clerkSignupErrorText). */
function codeOf(err: unknown): string {
  const e = err as { errors?: { code?: string }[]; message?: string };
  return e?.errors?.[0]?.code || e?.message || 'unknown';
}

/**
 * Clerk's sign-up waits silently while its bot check (Cloudflare Turnstile) is unresolved — which can
 * be forever inside an app WebView. Give up after a while with a clear error instead of a spinner.
 */
function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error('captcha_timeout')), ms))]);
}

/** Step 1: start the sign-up and have Clerk email a 6-digit code. */
export async function startEmailSignup(email: string, name: string): Promise<{ error?: string }> {
  return withTimeout(startEmailSignupInner(email, name), 45_000).catch((err) => ({ error: codeOf(err) }));
}

async function startEmailSignupInner(email: string, name: string): Promise<{ error?: string }> {
  try {
    const C = await getClerk();
    // A leftover Clerk session (e.g. from Google sign-in) would block a new sign-up.
    if (C.session) await C.session.remove().catch(() => null);
    const parts = name.trim().split(/\s+/);
    const firstName = parts[0] || email.split('@')[0];
    const lastName = parts.slice(1).join(' ') || firstName;
    const signUp = await C.client.signUp.create({
      emailAddress: email.trim(),
      password: throwawayPassword(),
      firstName,
      lastName,
    });
    await signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
    return {};
  } catch (err) {
    return { error: codeOf(err) };
  }
}

/** Sends the code again for the sign-up started above. */
export async function resendSignupCode(): Promise<{ error?: string }> {
  try {
    const C = await getClerk();
    await C.client.signUp.prepareEmailAddressVerification({ strategy: 'email_code' });
    return {};
  } catch (err) {
    return { error: codeOf(err) };
  }
}

/**
 * Step 2: check the code, then create the real Supabase account with `password`.
 * On success the caller signs in with email + password as usual.
 */
export async function finishEmailSignup(code: string, password: string, name: string, lang: 'ar' | 'en'): Promise<{ email?: string; error?: string }> {
  let C: ClerkGlobal;
  try {
    C = await getClerk();
    let signUp = await C.client.signUp.attemptEmailAddressVerification({ code: code.trim() });
    if (signUp.status === 'missing_requirements') {
      // Defensive: fill anything else the Clerk instance insists on with harmless values.
      const missing: string[] = signUp.missingFields || [];
      const patch: Record<string, string> = {};
      if (missing.includes('first_name')) patch.firstName = name.trim() || 'Latshin';
      if (missing.includes('last_name')) patch.lastName = name.trim() || 'User';
      if (missing.includes('password')) patch.password = throwawayPassword();
      if (Object.keys(patch).length) signUp = await signUp.update(patch);
    }
    if (signUp.status !== 'complete' || !signUp.createdSessionId) return { error: `signup_${signUp.status}` };
    await C.setActive({ session: signUp.createdSessionId });
  } catch (err) {
    return { error: codeOf(err) };
  }

  try {
    const token = await C.session?.getToken();
    if (!token) return { error: 'no_token' };
    const res = await fetch(backendUrl('/api/clerk-signup'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, password, name, lang }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) return { error: data?.reason || data?.message || `http_${res.status}` };
    return { email: data.email as string };
  } catch (err) {
    return { error: codeOf(err) };
  } finally {
    // Clerk's part is done (the server also deletes the Clerk user) — don't leave a session behind.
    C?.session?.remove?.().catch(() => null);
  }
}

/** Human text for the codes returned above. */
export function clerkSignupErrorText(code: string | undefined, isRtl: boolean): string {
  const t = (ar: string, en: string) => (isRtl ? ar : en);
  switch (code) {
    case 'form_identifier_exists':
    case 'exists':
      return t('يوجد حساب بهذا البريد بالفعل. سجّل الدخول بدلاً من ذلك.', 'An account with this email already exists. Sign in instead.');
    case 'form_param_format_invalid':
    case 'form_email_address_blocked':
      return t('هذا البريد الإلكتروني غير صالح.', 'This email address is not valid.');
    case 'form_code_incorrect':
      return t('الرمز غير صحيح. تحقق منه وحاول مرة أخرى.', 'That code is incorrect. Check it and try again.');
    case 'verification_expired':
    case 'verification_failed':
      return t('انتهت صلاحية الرمز. اطلب رمزاً جديداً.', 'The code has expired. Request a new one.');
    case 'too_many_requests':
    case 'verification_too_many_attempts':
      return t('محاولات كثيرة. انتظر قليلاً ثم حاول مرة أخرى.', 'Too many attempts. Wait a moment and try again.');
    case 'weak_password':
      return t('كلمة المرور ضعيفة. اختر كلمة مرور أقوى (8 أحرف على الأقل).', 'Password is too weak. Choose a stronger one (8+ characters).');
    case 'captcha_invalid':
    case 'captcha_missing_token':
    case 'captcha_timeout':
      return t('تعذّر التحقق من أنك لست روبوتاً. حاول مرة أخرى.', "We couldn't verify you're not a robot. Please try again.");
    case 'clerk_unavailable':
      return t('تعذّر الاتصال بخدمة التسجيل. تحقق من الإنترنت.', "Couldn't reach the sign-up service. Check your connection.");
    default:
      return t(`تعذّر إنشاء الحساب (${code || 'خطأ'}).`, `Could not create the account (${code || 'error'}).`);
  }
}
