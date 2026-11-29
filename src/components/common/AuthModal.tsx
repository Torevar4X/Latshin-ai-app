import React from 'react';
import { X, ShieldCheck } from 'lucide-react';
import { ClerkAuthControls } from './ClerkAuthControls';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  isRtl?: boolean;
  onSuccess?: (user: { name: string; email: string }) => void;
  defaultMode?: 'signin' | 'signup';
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  isRtl = false,
  onSuccess,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xl animate-fade-in">
      {/* Ambient lighting glow */}
      <div className="absolute w-96 h-96 rounded-full bg-blue-600/15 blur-3xl pointer-events-none" />
      <div className="absolute w-80 h-80 rounded-full bg-purple-600/15 blur-3xl pointer-events-none translate-x-32 translate-y-32" />

      {/* Main Glassmorphic Auth Modal Container */}
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        className="relative w-full max-w-md max-h-[92vh] overflow-y-auto overflow-x-hidden glass-panel border border-white/20 rounded-[32px] p-5 sm:p-6 shadow-[0_20px_60px_-15px_rgba(0,0,0,0.8),0_0_40px_rgba(59,130,246,0.18)] text-slate-100 z-10 animate-tab-switch"
      >
        {/* Top Specular Glass Highlight */}
        <div className="absolute top-0 inset-x-12 h-[1px] bg-gradient-to-r from-transparent via-white/40 to-transparent pointer-events-none" />

        {/* Header Bar */}
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-cyan-400 p-[1px] shadow-[0_0_20px_rgba(37,99,235,0.4)] flex items-center justify-center shrink-0">
              <div className="w-full h-full bg-slate-950/80 rounded-[15px] flex items-center justify-center font-bold text-white text-sm">
                L
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white tracking-tight flex items-center gap-1.5 flex-wrap">
                <span>{isRtl ? 'أكاديمية لاتشين' : 'Latshin AI'}</span>
                <span className="text-[10px] font-mono text-cyan-300 bg-cyan-500/15 px-2 py-0.5 rounded-full border border-cyan-500/30">
                  GOOGLE AUTH
                </span>
              </div>
              <div className="text-[10px] text-slate-400 font-medium truncate">
                {isRtl ? 'تسجيل الدخول وإنشاء الحساب عبر Google' : 'Sign In & Sign Up via Google'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white transition-colors cursor-pointer shrink-0"
            title={isRtl ? 'إغلاق' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Unified Continue with Google Section */}
        <div className="mt-5 space-y-4">
          <div className="text-center space-y-1.5 px-2">
            <div className="w-11 h-11 mx-auto rounded-2xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300 mb-2">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-white">
              {isRtl ? 'تسجيل الدخول أو إنشاء حساب' : 'Sign in or create account'}
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              {isRtl
                ? 'استخدم حساب Google الخاص بك لتسجيل الدخول أو إنشاء حساب جديد في خطوة واحدة.'
                : 'Use your Google account to sign in or create a new Latshin AI account in one step.'}
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10">
            <ClerkAuthControls
              layout="stacked"
              isRtl={isRtl}
              onAuthenticated={(u) => {
                if (onSuccess) onSuccess(u);
                onClose();
              }}
            />
          </div>
        </div>

        {/* Footer Guarantee */}
        <div className="mt-5 pt-3 border-t border-white/10 text-center">
          <p className="text-[9.5px] text-slate-400 leading-relaxed">
            {isRtl
              ? 'بالمتابعة باستخدام Google، فإنك توافق على شروط خدمة أكاديمية لاتشين وسياسة الخصوصية.'
              : 'By continuing with Google, you agree to Latshin Academy Terms of Service and Privacy Policy.'}
          </p>
        </div>
      </div>
    </div>
  );
};
