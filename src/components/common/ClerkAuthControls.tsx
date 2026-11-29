import React, { useState, useEffect, useRef } from 'react';
import {
  SignedIn,
  SignedOut,
  UserButton,
  useUser,
  useSignIn,
  useClerk,
} from '@clerk/clerk-react';
import { Key, X, ShieldCheck, AlertCircle } from 'lucide-react';

const PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

export interface ClerkAuthControlsProps {
  compact?: boolean;
  layout?: 'inline' | 'stacked';
  isRtl?: boolean;
  onAuthenticated?: (user: { name: string; email: string }) => void;
}

export const GoogleLogoIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
    />
  </svg>
);

// Component rendered when ClerkProvider is active
const AuthenticatedClerkControls: React.FC<ClerkAuthControlsProps> = ({
  compact = false,
  layout = 'inline',
  isRtl = false,
  onAuthenticated,
}) => {
  const { user, isSignedIn } = useUser();
  const { isLoaded, signIn, setActive } = useSignIn();
  const clerk = useClerk();
  const isStacked = layout === 'stacked';
  const wasSignedInRef = useRef<boolean>(Boolean(isSignedIn));
  const authNotifiedRef = useRef<boolean>(false);
  const [isLoading, setIsLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const buildAuthUserPayload = () => {
    const email = user?.primaryEmailAddress?.emailAddress || '';
    const name =
      user?.fullName ||
      user?.firstName ||
      (email ? email.split('@')[0] : '') ||
      'Google User';
    return { name, email };
  };

  // Sync Clerk auth state globally so MobileAppSimulator stays in sync with top-bar or popup sign-ins
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isSignedIn && user) {
      const payload = buildAuthUserPayload();
      window.dispatchEvent(
        new CustomEvent('latshin:clerk-user-updated', {
          detail: { isSignedIn: true, ...payload, imageUrl: user.imageUrl },
        })
      );
    } else if (isSignedIn === false && wasSignedInRef.current) {
      window.dispatchEvent(
        new CustomEvent('latshin:clerk-user-updated', {
          detail: { isSignedIn: false },
        })
      );
    }
  }, [isSignedIn, user]);

  useEffect(() => {
    if (!wasSignedInRef.current && isSignedIn && user && onAuthenticated && !authNotifiedRef.current) {
      authNotifiedRef.current = true;
      onAuthenticated(buildAuthUserPayload());
    }
    wasSignedInRef.current = Boolean(isSignedIn);
  }, [isSignedIn, user, onAuthenticated]);

  // Listen for completion messages from the /sso-callback popup (prevents iframe X-Frame-Options issues)
  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      if (
        event.origin !== window.location.origin &&
        !event.origin.endsWith('.run.app') &&
        !event.origin.includes('localhost')
      ) {
        return;
      }

      if (event.data?.type === 'CLERK_OAUTH_SESSION') {
        try {
          if (event.data.sessionId && setActive) {
            await setActive({ session: event.data.sessionId });
          } else if (clerk?.client) {
            await clerk.client.reload();
          }
          if (event.data.user && onAuthenticated && !authNotifiedRef.current) {
            authNotifiedRef.current = true;
            onAuthenticated(event.data.user);
          }
          setIsLoading(false);
        } catch {
          setIsLoading(false);
        }
      } else if (event.data?.type === 'CLERK_OAUTH_CALLBACK') {
        try {
          if (clerk?.client) {
            await clerk.client.reload();
          }
        } catch {}
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [clerk, setActive, onAuthenticated]);

  const handleGoogleContinue = async () => {
    setAuthError(null);
    authNotifiedRef.current = false;

    // If Clerk already holds an active user session, continue immediately
    if (isSignedIn && user && onAuthenticated) {
      authNotifiedRef.current = true;
      onAuthenticated(buildAuthUserPayload());
      return;
    }

    if (!isLoaded || !signIn) {
      setAuthError(isRtl ? 'جاري تحميل خدمة المصادقة، حاول مرة أخرى.' : 'Authentication service is loading, please try again.');
      return;
    }

    // Open popup synchronously inside user click handler to avoid popup blockers
    // Clerk navigates this top-level popup directly to Google OAuth, avoiding iframe refusal on accounts.dev
    const popup = window.open(
      '',
      'clerk_google_oauth',
      'width=520,height=680,menubar=no,toolbar=no,status=no,resizable=yes,scrollbars=yes'
    );

    if (!popup) {
      setAuthError(
        isRtl
          ? 'يرجى السماح بالنوافذ المنبثقة (Popups) للمتابعة باستخدام Google.'
          : 'Please allow popups for this site to continue with Google.'
      );
      return;
    }

    setIsLoading(true);
    try {
      const callbackUrl = `${window.location.origin}/sso-callback`;
      await signIn.authenticateWithPopup({
        strategy: 'oauth_google',
        redirectUrl: callbackUrl,
        redirectUrlComplete: callbackUrl,
        popup,
      });

      if (clerk?.client) {
        await clerk.client.reload().catch(() => {});
      }

      const activeUser = clerk?.user;
      if (activeUser && onAuthenticated && !authNotifiedRef.current) {
        authNotifiedRef.current = true;
        const email = activeUser.primaryEmailAddress?.emailAddress || '';
        const name =
          activeUser.fullName ||
          activeUser.firstName ||
          (email ? email.split('@')[0] : '') ||
          'Google User';
        onAuthenticated({ name, email });
      }
    } catch (err: any) {
      try {
        if (!popup.closed) popup.close();
      } catch {}
      const msg =
        err?.errors?.[0]?.longMessage ||
        err?.errors?.[0]?.message ||
        err?.message ||
        (isRtl ? 'تعذر إتمام تسجيل الدخول عبر Google.' : 'Could not complete Google authentication.');
      setAuthError(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleContinueAsSignedInUser = () => {
    if (onAuthenticated) {
      authNotifiedRef.current = true;
      onAuthenticated(buildAuthUserPayload());
    }
  };

  const handleSwitchGoogleAccount = async () => {
    setAuthError(null);
    authNotifiedRef.current = false;
    setIsLoading(true);
    try {
      await clerk?.signOut?.();
    } catch {}
    setIsLoading(false);
  };

  const buttonLabel = isLoading
    ? isRtl
      ? 'جاري الفتح...'
      : 'Connecting Google...'
    : isRtl
    ? 'المتابعة باستخدام Google'
    : 'Continue with Google';

  const displayName =
    user?.fullName ||
    user?.firstName ||
    user?.primaryEmailAddress?.emailAddress?.split('@')[0] ||
    'Google User';

  return (
    <div className={isStacked ? 'w-full space-y-2.5' : 'flex items-center gap-1.5 flex-nowrap'}>
      <SignedOut>
        <button
          type="button"
          onClick={handleGoogleContinue}
          disabled={isLoading}
          className={`${
            isStacked
              ? 'w-full justify-center py-3 px-4 text-xs sm:text-sm'
              : 'px-3 py-1.5 text-xs whitespace-nowrap shrink-0'
          } rounded-xl font-semibold text-slate-900 bg-white hover:bg-slate-100 border border-white/80 shadow-[0_4px_18px_rgba(255,255,255,0.16)] transition-all cursor-pointer flex items-center gap-2.5 disabled:opacity-60`}
        >
          {isLoading ? (
            <div className="w-4 h-4 border-2 border-slate-300 border-t-blue-600 rounded-full animate-spin shrink-0" />
          ) : (
            <GoogleLogoIcon className="w-4 h-4 shrink-0" />
          )}
          <span>{buttonLabel}</span>
        </button>

        {authError && isStacked && (
          <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-[11px] flex items-start gap-2 leading-relaxed">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{authError}</span>
          </div>
        )}
      </SignedOut>

      <SignedIn>
        <div
          className={`flex items-center ${
            isStacked ? 'justify-between w-full px-3.5 py-2.5' : 'gap-2 px-2.5 py-1 shrink-0'
          } bg-black/40 border border-white/10 rounded-xl`}
        >
          {(!compact || isStacked) && user && (
            <div className={`flex flex-col ${isStacked ? 'text-left' : 'hidden sm:flex text-right'}`}>
              <span className="text-[11px] font-semibold text-white leading-tight truncate">
                {displayName}
              </span>
              <span className="text-[9px] font-mono text-emerald-400">
                {isRtl ? 'متصل عبر Google' : 'Signed in with Google'}
              </span>
            </div>
          )}
          <UserButton
            afterSignOutUrl="/"
            appearance={{
              elements: {
                avatarBox: 'w-7 h-7 ring-2 ring-blue-500/50',
              },
            }}
          />
        </div>

        {isStacked && (
          <div className="space-y-2 pt-1">
            {onAuthenticated && (
              <button
                type="button"
                onClick={handleContinueAsSignedInUser}
                className="w-full py-2.5 px-4 rounded-xl font-bold text-xs sm:text-sm text-white bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 shadow-[0_0_20px_rgba(59,130,246,0.4)] transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <span>
                  {isRtl
                    ? `المتابعة إلى التطبيق باسم ${displayName}`
                    : `Continue to App as ${displayName}`}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={handleSwitchGoogleAccount}
              disabled={isLoading}
              className="w-full py-2 px-3 rounded-xl text-[11px] font-medium text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 transition-colors cursor-pointer disabled:opacity-50"
            >
              {isRtl ? 'تسجيل الخروج واستخدام حساب Google آخر' : 'Sign out & use a different Google account'}
            </button>
          </div>
        )}
      </SignedIn>
    </div>
  );
};

// Component rendered when publishable key is pending configuration
const ClerkKeyPendingBanner: React.FC<ClerkAuthControlsProps> = ({
  compact = false,
  layout = 'inline',
  isRtl = false,
}) => {
  const [showModal, setShowModal] = useState(false);
  const isStacked = layout === 'stacked';
  const buttonLabel = compact
    ? 'Google'
    : isRtl
    ? 'المتابعة باستخدام Google'
    : 'Continue with Google';

  return (
    <>
      <div className={isStacked ? 'w-full' : 'flex items-center gap-1.5 shrink-0'}>
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className={`${
            isStacked
              ? 'w-full justify-center py-3 px-4 text-xs sm:text-sm'
              : 'px-3 py-1.5 text-xs whitespace-nowrap shrink-0'
          } rounded-xl font-semibold text-slate-900 bg-white hover:bg-slate-100 border border-white/80 shadow-[0_4px_18px_rgba(255,255,255,0.16)] transition-all cursor-pointer flex items-center gap-2.5`}
        >
          <GoogleLogoIcon className="w-4 h-4 shrink-0" />
          <span>{buttonLabel}</span>
        </button>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="max-w-md w-full glass-panel border border-white/20 rounded-3xl p-5 space-y-4 shadow-2xl animate-scaleUp">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-blue-500/20 border border-blue-400/40 flex items-center justify-center text-blue-300">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">Clerk Google Authentication Setup</h3>
                  <p className="text-[10px] text-slate-400 font-mono">App ID: app_3JuSGoMVRudT7bmSuPHCss17O1P</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 hover:bg-white/10 rounded-lg text-slate-400 hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-300 leading-relaxed">
              <p>
                Enable <strong>Google OAuth</strong> inside Clerk Dashboard for app{' '}
                <code className="text-blue-300 font-mono font-bold">app_3JuSGoMVRudT7bmSuPHCss17O1P</code> and connect your publishable key:
              </p>

              <div className="glass-card rounded-2xl p-3.5 space-y-2 border border-white/10">
                <div className="text-[11px] font-bold text-white flex items-center gap-1.5">
                  <Key className="w-3.5 h-3.5 text-amber-400" />
                  <span>Pull Clerk development keys into .env.local:</span>
                </div>
                <div className="bg-black/60 p-2.5 rounded-xl border border-white/10 font-mono text-[11px] text-emerald-300 select-all overflow-x-auto">
                  npx -y clerk@latest auth login && npx -y clerk@latest env pull
                </div>
              </div>

              <div className="text-[10px] text-slate-400">
                Or add your Clerk Publishable Key in <code className="text-slate-300">.env.local</code>:
                <div className="bg-black/40 p-2 rounded-lg font-mono text-[10px] text-slate-300 mt-1 select-all border border-white/5">
                  VITE_CLERK_PUBLISHABLE_KEY=pk_test_...
                </div>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const ClerkAuthControls: React.FC<ClerkAuthControlsProps> = ({
  compact = false,
  layout = 'inline',
  isRtl = false,
  onAuthenticated,
}) => {
  if (PUBLISHABLE_KEY) {
    return (
      <AuthenticatedClerkControls
        compact={compact}
        layout={layout}
        isRtl={isRtl}
        onAuthenticated={onAuthenticated}
      />
    );
  }
  return <ClerkKeyPendingBanner compact={compact} layout={layout} isRtl={isRtl} />;
};
