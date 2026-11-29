import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, KeyRound, Loader2, Lock, LogOut, Mail, ShieldAlert, Sparkles, User as UserIcon } from 'lucide-react';
import { changeMyPassword, friendlyAuthError, resendConfirmationEmail, type AccountState } from '../services/account';
import {
  clerkSignupAvailable,
  clerkSignupErrorText,
  finishEmailSignup,
  resendSignupCode,
  startEmailSignup,
} from '../services/clerkEmailSignup';

function isArabicPreferred(): boolean {
  try {
    return localStorage.getItem('latshin_app_language') !== 'en';
  } catch {
    return true;
  }
}

const Field: React.FC<{
  icon: React.ElementType;
  type: string;
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  autoComplete?: string;
  trailing?: React.ReactNode;
}> = ({ icon: Icon, type, value, onChange, placeholder, autoComplete, trailing }) => (
  <label className="flex items-center gap-2.5 h-[52px] px-4 rounded-2xl bg-[var(--lt-surface)] border border-white/[0.07] focus-within:border-white/20 transition-colors">
    <Icon className="w-[18px] h-[18px] text-slate-500 shrink-0" />
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      autoComplete={autoComplete}
      dir="auto"
      className="flex-1 min-w-0 bg-transparent text-[15px] text-slate-100 placeholder-slate-500 focus:outline-none"
    />
    {trailing}
  </label>
);

const Shell: React.FC<{ isRtl: boolean; children: React.ReactNode }> = ({ isRtl, children }) => (
  <div
    dir={isRtl ? 'rtl' : 'ltr'}
    className="lt-app w-full min-h-[100dvh] flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
  >
    <div className="flex-1 flex flex-col justify-center w-full max-w-[400px] mx-auto px-6 py-10">{children}</div>
  </div>
);

const BrandMark: React.FC = () => {
  const [failed, setFailed] = useState(false);
  return failed ? (
    <span className="w-14 h-14 rounded-2xl bg-[var(--lt-accent-600)]/20 text-[var(--lt-accent-300)] flex items-center justify-center mb-5">
      <Sparkles className="w-6 h-6" />
    </span>
  ) : (
    <img src="/icon.png" alt="" width={56} height={56} onError={() => setFailed(true)} className="w-14 h-14 rounded-2xl mb-5" />
  );
};

/** Official multi-colour Google "G" (required on Google sign-in buttons). */
const GoogleG: React.FC = () => (
  <svg viewBox="0 0 48 48" className="w-5 h-5 shrink-0" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
);

const Brand: React.FC<{ isRtl: boolean; subtitle: string }> = ({ isRtl, subtitle }) => (
  <div className="mb-8">
    <BrandMark />
    <h1 className="text-[28px] leading-tight font-semibold text-slate-50">
      {isRtl ? 'لاتشين' : 'Latshin'} <span className="text-slate-500 font-normal">AI</span>
    </h1>
    <p className="text-[15px] text-slate-400 mt-1.5">{subtitle}</p>
  </div>
);

const ErrorText: React.FC<{ text: string | null }> = ({ text }) =>
  text ? <p className="text-[13px] text-rose-300 leading-relaxed">{text}</p> : null;

const PrimaryButton: React.FC<{ busy: boolean; children: React.ReactNode; onClick?: () => void; type?: 'submit' | 'button' }> = ({
  busy,
  children,
  onClick,
  type = 'submit',
}) => (
  <button
    type={type}
    onClick={onClick}
    disabled={busy}
    className="w-full h-[52px] rounded-2xl bg-[var(--lt-accent-600)] hover:bg-[var(--lt-accent-500)] disabled:opacity-60 text-white text-[15px] font-medium flex items-center justify-center gap-2 transition-colors"
  >
    {busy && <Loader2 className="w-4 h-4 animate-spin" />}
    {children}
  </button>
);

/** Sign in / create account. */
export const SignInScreen: React.FC<{ account: AccountState }> = ({ account }) => {
  const [isRtl, setIsRtl] = useState(isArabicPreferred());
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [googleBusy, setGoogleBusy] = useState(false);
  // Email waiting for confirmation → offer "Resend confirmation email"
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent'>('idle');
  // Clerk email-code sign-up: after "Create account" we wait for the 6-digit code.
  const [codeStep, setCodeStep] = useState(false);
  const [code, setCode] = useState('');
  const [resendIn, setResendIn] = useState(0);

  const t = (ar: string, en: string) => (isRtl ? ar : en);

  useEffect(() => {
    if (resendIn <= 0) return;
    const id = window.setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => window.clearTimeout(id);
  }, [resendIn]);

  const verifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!/^\d{6}$/.test(code.trim())) return setError(t('أدخل الرمز المكوّن من 6 أرقام.', 'Enter the 6-digit code.'));
    setBusy(true);
    const r = await finishEmailSignup(code, password, name.trim(), isRtl ? 'ar' : 'en');
    if (r.error) {
      setBusy(false);
      if (r.error === 'exists' || r.error === 'form_identifier_exists') {
        setCodeStep(false);
        setMode('signin');
      }
      return setError(clerkSignupErrorText(r.error, isRtl));
    }
    const s = await account.signIn(r.email || email, password);
    setBusy(false);
    if (s.error) {
      // Account exists now — just let them sign in by hand.
      setCodeStep(false);
      setMode('signin');
      setNotice(t('تم إنشاء حسابك. سجّل الدخول الآن.', 'Your account is ready. Sign in now.'));
    }
  };

  const resendCode = async () => {
    setError(null);
    setResendIn(30);
    const r = await resendSignupCode();
    if (r.error) setError(clerkSignupErrorText(r.error, isRtl));
    else setNotice(t(`أرسلنا رمزاً جديداً إلى ${email.trim()}.`, `We sent a new code to ${email.trim()}.`));
  };

  // Errors coming back from the Google deep link (Android)
  useEffect(() => {
    const onAuthError = (e: Event) => {
      setGoogleBusy(false);
      setError(friendlyAuthError(String((e as CustomEvent).detail || ''), isRtl));
    };
    // Back from the "email confirmed" page when sign-in couldn't finish automatically
    const onAuthNotice = (e: Event) => {
      if ((e as CustomEvent).detail !== 'email_confirmed') return;
      setError(null);
      setUnconfirmedEmail(null);
      setMode('signin');
      setNotice(t('تم تأكيد بريدك الإلكتروني. سجّل الدخول الآن.', 'Your email is confirmed. Sign in now.'));
    };
    window.addEventListener('latshin:auth-error', onAuthError);
    window.addEventListener('latshin:auth-notice', onAuthNotice);
    return () => {
      window.removeEventListener('latshin:auth-error', onAuthError);
      window.removeEventListener('latshin:auth-notice', onAuthNotice);
    };
  }, [isRtl]);

  const resend = async () => {
    if (!unconfirmedEmail) return;
    setResendState('sending');
    const r = await resendConfirmationEmail(unconfirmedEmail);
    if (r.error) {
      setResendState('idle');
      setError(friendlyAuthError(r.error, isRtl));
    } else {
      setResendState('sent');
      setError(null);
      setNotice(t(`أرسلنا رابط تأكيد جديداً إلى ${unconfirmedEmail}.`, `We sent a new confirmation link to ${unconfirmedEmail}.`));
    }
  };

  const continueWithGoogle = async () => {
    setError(null);
    setNotice(null);
    setGoogleBusy(true);
    const r = await account.signInWithGoogleClerk();
    if (r.error) setError(friendlyAuthError(r.error, isRtl));
    // Android: the system browser is open now; web: the page is navigating to Google.
    window.setTimeout(() => setGoogleBusy(false), 4000);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setError(t('أدخل بريداً إلكترونياً صحيحاً.', 'Enter a valid email.'));
    if (password.length < 8) return setError(t('كلمة المرور يجب أن تكون 8 أحرف على الأقل.', 'Password must be at least 8 characters.'));
    if (mode === 'signup' && !name.trim()) return setError(t('اكتب اسمك.', 'Enter your name.'));
    setBusy(true);
    setUnconfirmedEmail(null);
    setResendState('idle');
    if (mode === 'signin') {
      const r = await account.signIn(email, password);
      if (r.error) {
        setError(friendlyAuthError(r.error, isRtl));
        if (/not confirmed/i.test(r.error)) setUnconfirmedEmail(email.trim());
      }
    } else if (clerkSignupAvailable()) {
      const r = await startEmailSignup(email, name);
      if (r.error) setError(clerkSignupErrorText(r.error, isRtl));
      else {
        setCode('');
        setCodeStep(true);
        setResendIn(30);
      }
    } else {
      const r = await account.signUp(email, password, name, isRtl ? 'ar' : 'en');
      if (r.error) setError(friendlyAuthError(r.error, isRtl));
      else if (r.needsConfirmation) {
        setNotice(
          t(
            `أرسلنا رابط تأكيد إلى ${email.trim()}. افتحه على هاتفك ثم سجّل الدخول. تحقق من مجلد الرسائل غير المرغوب فيها إن لم تجده.`,
            `We sent a confirmation link to ${email.trim()}. Open it on your phone, then sign in. Check your spam folder if you can't find it.`
          )
        );
        setUnconfirmedEmail(email.trim());
        setMode('signin');
      }
    }
    setBusy(false);
  };

  if (!account.configured) {
    return (
      <Shell isRtl={isRtl}>
        <Brand isRtl={isRtl} subtitle={t('تسجيل الدخول غير مهيأ في هذا الإصدار.', 'Sign-in is not configured in this build.')} />
      </Shell>
    );
  }

  if (codeStep) {
    const Back = isRtl ? ArrowRight : ArrowLeft;
    return (
      <Shell isRtl={isRtl}>
        <Brand isRtl={isRtl} subtitle={t('تأكيد البريد الإلكتروني', 'Confirm your email')} />
        <p className="text-[14px] text-slate-400 leading-relaxed mb-5">
          {t('أرسلنا رمزاً من 6 أرقام إلى', 'We sent a 6-digit code to')}{' '}
          <span dir="ltr" className="text-slate-200 font-medium">{email.trim()}</span>
          {t('. تحقق من مجلد الرسائل غير المرغوب فيها إن لم تجده.', ". Check your spam folder if you can't find it.")}
        </p>
        <form onSubmit={verifyCode} className="space-y-3">
          <label className="flex items-center gap-2.5 h-[56px] px-4 rounded-2xl bg-[var(--lt-surface)] border border-white/[0.07] focus-within:border-white/20 transition-colors">
            <KeyRound className="w-[18px] h-[18px] text-slate-500 shrink-0" />
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              dir="ltr"
              placeholder="••••••"
              className="flex-1 min-w-0 bg-transparent text-[22px] tracking-[0.5em] text-center text-slate-100 placeholder-slate-600 focus:outline-none"
            />
          </label>
          <ErrorText text={error} />
          {notice && <p className="text-[13px] text-emerald-300 leading-relaxed">{notice}</p>}
          <div className="pt-2">
            <PrimaryButton busy={busy}>{t('تأكيد وإنشاء الحساب', 'Verify & create account')}</PrimaryButton>
          </div>
        </form>
        <div className="mt-5 flex items-center justify-between text-[13px]">
          <button
            type="button"
            onClick={() => {
              setCodeStep(false);
              setError(null);
              setNotice(null);
            }}
            className="inline-flex items-center gap-1.5 text-slate-400 hover:text-slate-200"
          >
            <Back className="w-4 h-4" />
            {t('تغيير البريد', 'Change email')}
          </button>
          <button
            type="button"
            onClick={resendCode}
            disabled={resendIn > 0}
            className="font-medium text-[var(--lt-accent-300)] hover:text-white disabled:text-slate-500"
          >
            {resendIn > 0 ? t(`إعادة الإرسال بعد ${resendIn}ث`, `Resend in ${resendIn}s`) : t('إعادة إرسال الرمز', 'Resend code')}
          </button>
        </div>
      </Shell>
    );
  }

  return (
    <Shell isRtl={isRtl}>
      <Brand
        isRtl={isRtl}
        subtitle={mode === 'signin' ? t('سجّل الدخول للمتابعة', 'Sign in to continue') : t('أنشئ حسابك المجاني', 'Create your free account')}
      />

      <button
        type="button"
        onClick={continueWithGoogle}
        disabled={googleBusy}
        className="w-full h-[52px] rounded-2xl bg-white hover:bg-slate-100 disabled:opacity-70 text-[#1f1f1f] text-[15px] font-medium flex items-center justify-center gap-3 transition-colors"
      >
        {googleBusy ? <Loader2 className="w-5 h-5 animate-spin text-slate-500" /> : <GoogleG />}
        {mode === 'signin' ? t('المتابعة باستخدام Google', 'Continue with Google') : t('إنشاء حساب باستخدام Google', 'Sign up with Google')}
      </button>

      <div className="my-5 flex items-center gap-3 text-[12px] text-slate-500" aria-hidden="true">
        <span className="flex-1 h-px bg-white/[0.08]" />
        {t('أو بالبريد الإلكتروني', 'or with email')}
        <span className="flex-1 h-px bg-white/[0.08]" />
      </div>

      <form onSubmit={submit} className="space-y-3">
        {mode === 'signup' && (
          <Field icon={UserIcon} type="text" value={name} onChange={setName} placeholder={t('الاسم', 'Name')} autoComplete="name" />
        )}
        <Field icon={Mail} type="email" value={email} onChange={setEmail} placeholder={t('البريد الإلكتروني', 'Email')} autoComplete="email" />
        <Field
          icon={Lock}
          type={showPassword ? 'text' : 'password'}
          value={password}
          onChange={setPassword}
          placeholder={t('كلمة المرور', 'Password')}
          autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
          trailing={
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="text-slate-500 hover:text-slate-300"
              aria-label={showPassword ? t('إخفاء كلمة المرور', 'Hide password') : t('إظهار كلمة المرور', 'Show password')}
            >
              {showPassword ? <EyeOff className="w-[18px] h-[18px]" /> : <Eye className="w-[18px] h-[18px]" />}
            </button>
          }
        />

        <ErrorText text={error} />
        {notice && <p className="text-[13px] text-emerald-300 leading-relaxed">{notice}</p>}
        {unconfirmedEmail && mode === 'signin' && (
          <button
            type="button"
            onClick={resend}
            disabled={resendState !== 'idle'}
            className="text-[13px] font-medium text-[var(--lt-accent-300)] hover:text-white disabled:opacity-60 inline-flex items-center gap-1.5"
          >
            {resendState === 'sending' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {resendState === 'sent' ? t('تم الإرسال ✓', 'Sent ✓') : t('إعادة إرسال رابط التأكيد', 'Resend confirmation email')}
          </button>
        )}

        <div className="pt-2">
          <PrimaryButton busy={busy}>{mode === 'signin' ? t('تسجيل الدخول', 'Sign in') : t('إنشاء حساب', 'Create account')}</PrimaryButton>
        </div>
        {/* Clerk's bot-protection check attaches here during sign-up (invisible unless needed). */}
        {mode === 'signup' && <div id="clerk-captcha" />}
      </form>

      <div className="mt-6 text-center text-[14px] text-slate-400">
        {mode === 'signin' ? t('ليس لديك حساب؟', "Don't have an account?") : t('لديك حساب؟', 'Already have an account?')}{' '}
        <button
          type="button"
          onClick={() => {
            setMode(mode === 'signin' ? 'signup' : 'signin');
            setError(null);
          }}
          className="text-[var(--lt-accent-300)] font-medium"
        >
          {mode === 'signin' ? t('أنشئ حساباً', 'Create one') : t('سجّل الدخول', 'Sign in')}
        </button>
      </div>

      {mode === 'signin' && (
        <p className="mt-3 text-center text-[13px] text-slate-500">
          {t('نسيت كلمة المرور؟ تواصل مع الدعم لإعادة تعيينها.', 'Forgot your password? Contact support to reset it.')}
        </p>
      )}

      <button
        type="button"
        onClick={() => {
          const next = !isRtl;
          setIsRtl(next);
          try {
            localStorage.setItem('latshin_app_language', next ? 'ar' : 'en');
          } catch {}
        }}
        className="mt-10 mx-auto text-[13px] text-slate-500 hover:text-slate-300"
      >
        {isRtl ? 'English' : 'العربية'}
      </button>
    </Shell>
  );
};

/** Shown when an admin set a temporary password. */
export const ChangePasswordScreen: React.FC<{ account: AccountState }> = ({ account }) => {
  const isRtl = isArabicPreferred();
  const t = (ar: string, en: string) => (isRtl ? ar : en);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError(t('كلمة المرور يجب أن تكون 8 أحرف على الأقل.', 'Password must be at least 8 characters.'));
    if (password !== confirm) return setError(t('كلمتا المرور غير متطابقتين.', 'Passwords do not match.'));
    setBusy(true);
    const email = account.session?.user.email || account.profile?.email || '';
    const r = await changeMyPassword(password);
    if (!r.success) {
      setBusy(false);
      return setError(r.message || t('تعذّر تغيير كلمة المرور.', 'Could not change the password.'));
    }
    // Supabase ends existing sessions when the password changes → sign straight back in.
    const again = await account.signIn(email, password);
    setBusy(false);
    if (again.error) return setError(friendlyAuthError(again.error, isRtl));
    await account.refresh();
  };

  return (
    <Shell isRtl={isRtl}>
      <Brand isRtl={isRtl} subtitle={t('اختر كلمة مرور جديدة لحسابك.', 'Choose a new password for your account.')} />
      <form onSubmit={submit} className="space-y-3">
        <Field icon={Lock} type="password" value={password} onChange={setPassword} placeholder={t('كلمة المرور الجديدة', 'New password')} autoComplete="new-password" />
        <Field icon={Lock} type="password" value={confirm} onChange={setConfirm} placeholder={t('تأكيد كلمة المرور', 'Confirm password')} autoComplete="new-password" />
        <ErrorText text={error} />
        <div className="pt-2">
          <PrimaryButton busy={busy}>{t('حفظ كلمة المرور', 'Save password')}</PrimaryButton>
        </div>
      </form>
      <button type="button" onClick={() => void account.signOut()} className="mt-8 mx-auto flex items-center gap-1.5 text-[13px] text-slate-500 hover:text-slate-300">
        <LogOut className="w-4 h-4" />
        {t('تسجيل الخروج', 'Sign out')}
      </button>
    </Shell>
  );
};

export const SuspendedScreen: React.FC<{ account: AccountState }> = ({ account }) => {
  const isRtl = isArabicPreferred();
  const t = (ar: string, en: string) => (isRtl ? ar : en);
  return (
    <Shell isRtl={isRtl}>
      <span className="w-12 h-12 rounded-2xl bg-rose-500/15 text-rose-300 flex items-center justify-center mb-5">
        <ShieldAlert className="w-6 h-6" />
      </span>
      <h1 className="text-[22px] font-semibold text-slate-50">{t('تم إيقاف الحساب', 'Account suspended')}</h1>
      <p className="text-[15px] text-slate-400 mt-2 leading-relaxed">
        {account.profile?.ban_reason || t('تواصل مع الدعم لمعرفة التفاصيل.', 'Please contact support for details.')}
      </p>
      <button type="button" onClick={() => void account.signOut()} className="mt-8 flex items-center gap-1.5 text-[14px] text-slate-400 hover:text-slate-200">
        <LogOut className="w-4 h-4" />
        {t('تسجيل الخروج', 'Sign out')}
      </button>
    </Shell>
  );
};

/** Decides what the mobile app shows based on the account state. */
export const AccountGate: React.FC<{ account: AccountState; children: React.ReactNode }> = ({ account, children }) => {
  if (account.loading) {
    return (
      <div className="lt-app w-full min-h-[100dvh] flex items-center justify-center">
        <Loader2 className="w-6 h-6 text-slate-500 animate-spin" />
      </div>
    );
  }
  if (!account.session) return <SignInScreen account={account} />;
  if (account.profile?.is_banned) return <SuspendedScreen account={account} />;
  if (account.profile?.must_change_password) return <ChangePasswordScreen account={account} />;
  return <>{children}</>;
};
