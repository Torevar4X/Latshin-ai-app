// Wallet → "Redeem gift card". Codes are generated in Web Admin → Gift cards and credited server-side.
import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Gift, RefreshCw } from 'lucide-react';
import { redeemGiftCard } from '../../services/account';
import { formatUsdCents } from '../../utils/billingPricing';
import { soundFx } from '../../utils/audioEffects';

const ERRORS: Record<string, [string, string]> = {
  NOT_FOUND: ['رمز البطاقة غير صحيح. تأكد من كتابته كما هو.', 'This gift card code is not valid. Check it and try again.'],
  ALREADY_REDEEMED: ['تم استخدام هذه البطاقة مسبقاً.', 'This gift card has already been used.'],
  DISABLED: ['هذه البطاقة غير مفعّلة.', 'This gift card is not active.'],
  EXPIRED: ['انتهت صلاحية هذه البطاقة.', 'This gift card has expired.'],
  TOO_MANY_ATTEMPTS: ['محاولات خاطئة كثيرة. حاول مرة أخرى بعد ساعة.', 'Too many wrong codes. Please try again in an hour.'],
  BANNED: ['تم إيقاف هذا الحساب. تواصل مع الدعم.', 'This account is suspended. Please contact support.'],
  UNAUTHORIZED: ['يرجى تسجيل الدخول أولاً.', 'Please sign in first.'],
  NETWORK: ['تعذّر الاتصال بالخادم. تحقق من الإنترنت.', 'Could not reach the server. Check your connection.'],
};

/** Formats typing into LTS-XXXX-XXXX-XXXX while keeping anything pasted intact. */
function formatCode(input: string): string {
  let raw = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (raw.startsWith('LTS')) raw = raw.slice(3);
  raw = raw.slice(0, 12);
  const groups = raw.match(/.{1,4}/g) || [];
  return groups.length ? `LTS-${groups.join('-')}` : '';
}

export const GiftCardRedeem: React.FC<{ isRtl: boolean }> = ({ isRtl }) => {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ amount: number; balance: number } | null>(null);

  const complete = code.replace(/[^A-Z0-9]/g, '').length === 15;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complete || busy) return;
    setBusy(true);
    setError(null);
    setSuccess(null);
    const r = await redeemGiftCard(code);
    setBusy(false);
    if (r.success) {
      setSuccess({ amount: r.amount_cents, balance: r.balance_cents });
      setCode('');
      soundFx.playUpgradeSuccess();
      return;
    }
    const known = ERRORS[r.reason];
    setError(known ? known[isRtl ? 0 : 1] : r.message || (isRtl ? 'تعذّر استخدام البطاقة.' : 'Could not redeem this gift card.'));
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full rounded-2xl px-3.5 py-3 border border-[var(--lt-border)] bg-[var(--lt-surface)] hover:bg-[var(--lt-surface-2)] flex items-center gap-3 text-start transition-colors cursor-pointer"
      >
        <span className="w-9 h-9 rounded-xl bg-[var(--lt-accent-500)]/15 text-[var(--lt-accent-300)] flex items-center justify-center shrink-0">
          <Gift className="w-[18px] h-[18px]" />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-[13px] font-semibold text-white">{isRtl ? 'لديك بطاقة هدية؟' : 'Have a gift card?'}</span>
          <span className="block text-xs text-slate-400">{isRtl ? 'أدخل الرمز ليُضاف الرصيد فوراً' : 'Enter the code to add its balance instantly'}</span>
        </span>
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="lt-pop-in rounded-2xl p-3.5 border border-[var(--lt-border)] bg-[var(--lt-surface)] space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-white">
          <Gift className="w-4 h-4 text-[var(--lt-accent-300)]" />
          <span>{isRtl ? 'استخدام بطاقة هدية' : 'Redeem a gift card'}</span>
        </div>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            setError(null);
            setSuccess(null);
          }}
          className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
        >
          {isRtl ? 'إغلاق' : 'Close'}
        </button>
      </div>

      <input
        type="text"
        dir="ltr"
        inputMode="text"
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        value={code}
        onChange={(e) => {
          setCode(formatCode(e.target.value));
          if (error) setError(null);
        }}
        placeholder="LTS-XXXX-XXXX-XXXX"
        aria-label={isRtl ? 'رمز بطاقة الهدية' : 'Gift card code'}
        className="w-full h-12 rounded-xl bg-[var(--lt-bg)] border border-[var(--lt-border)] px-3 text-[15px] font-mono tracking-wider text-white text-center placeholder-slate-600 focus:outline-none focus:border-[var(--lt-accent-500)]"
      />

      {error && (
        <div role="alert" className="p-2 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div role="status" className="p-2.5 rounded-xl bg-emerald-950/50 border border-emerald-500/35 text-emerald-200 text-xs flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <span>
            {isRtl
              ? `تمت إضافة ⁦${formatUsdCents(success.amount)}⁩ إلى رصيدك. رصيدك الآن ⁦${formatUsdCents(success.balance)}⁩.`
              : `${formatUsdCents(success.amount)} added to your balance. New balance: ${formatUsdCents(success.balance)}.`}
          </span>
        </div>
      )}

      <button
        type="submit"
        disabled={!complete || busy}
        className="w-full h-11 px-3 rounded-xl bg-[var(--lt-accent-600)] hover:bg-[var(--lt-accent-500)] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
      >
        {busy ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Gift className="w-3.5 h-3.5" />}
        <span>{busy ? (isRtl ? 'جاري التحقق...' : 'Checking...') : isRtl ? 'استخدام البطاقة' : 'Redeem card'}</span>
      </button>
    </form>
  );
};
