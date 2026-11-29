import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  Coins,
  Copy,
  CreditCard,
  Image as ImageIcon,
  Landmark,
  MessageSquare,
  QrCode,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Smartphone,
  Ticket,
  Video,
  Wallet,
  X,
} from 'lucide-react';
import type { PaymentMethod } from '../../types';
import {
  DEFAULT_PROMO_BONUS_CENTS,
  FREE_TIER_MESSAGE_LIMIT,
  IMAGE_COST_CENTS,
  VIDEO_COST_PER_SECOND_CENTS,
  formatUsdCents,
} from '../../utils/billingPricing';
import { BarcodeScanner } from '../components/BarcodeScanner';
import { FreeTierMeter } from '../components/FreeTierMeter';
import { GiftCardRedeem } from '../components/GiftCardRedeem';
import { useMobileApp } from '../MobileAppContext';
import { formatModelPrice } from '../../services/modelCatalog';

const PRESETS = ['5', '10', '25', '50'];

const inputCls =
  'w-full h-11 rounded-xl bg-[var(--lt-bg)] border border-[var(--lt-border)] px-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[var(--lt-accent-500)]';

function methodIcon(m: PaymentMethod, isQr: boolean): React.ElementType {
  if (isQr) return m.category === 'card' ? QrCode : ScanLine;
  switch (m.category) {
    case 'card':
      return CreditCard;
    case 'local_wallet':
      return Smartphone;
    case 'digital_wallet':
      return Wallet;
    case 'bank_transfer':
      return Landmark;
    case 'crypto':
      return Coins;
    default:
      return Ticket;
  }
}

const Steps: React.FC<{ isRtl: boolean; step: 1 | 2 }> = ({ isRtl, step }) => {
  const labels = isRtl ? ['المبلغ', 'طريقة الدفع', 'المراجعة'] : ['Amount', 'Payment', 'Review'];
  return (
    <ol className="flex items-center gap-2" aria-label={isRtl ? 'خطوات الدفع' : 'Checkout steps'}>
      {labels.map((label, i) => {
        const n = i + 1;
        const done = n < step;
        const current = n === step;
        return (
          <li key={label} className="flex-1 flex items-center gap-2 min-w-0">
            <span
              className={`w-6 h-6 rounded-full text-[11px] font-semibold flex items-center justify-center shrink-0 ${
                done ? 'bg-[var(--lt-accent-600)] text-white' : current ? 'bg-white text-slate-900' : 'bg-white/[0.07] text-slate-500'
              }`}
              aria-current={current ? 'step' : undefined}
            >
              {done ? <Check className="w-3.5 h-3.5" /> : n}
            </span>
            <span className={`text-xs truncate ${current ? 'text-slate-100 font-medium' : 'text-slate-500'}`}>{label}</span>
            {n < labels.length && <span className="flex-1 h-px bg-white/[0.08]" />}
          </li>
        );
      })}
    </ol>
  );
};

/** Admin-uploaded QR, or a neutral placeholder until one is uploaded. */
const PaymentCode: React.FC<{ method: PaymentMethod; amountCents: number; isRtl: boolean; packId: string }> = ({ method, amountCents, isRtl, packId }) => {
  if (method.qr_code_url?.trim()) {
    return (
      <div className="bg-white rounded-2xl p-3 flex flex-col items-center gap-1.5">
        <img src={method.qr_code_url} alt={`${method.name} QR`} className="w-44 h-44 object-contain" />
        <div className="text-[11px] font-mono font-semibold text-slate-800 text-center">
          {method.account_handle || method.name} · {formatUsdCents(amountCents)}
        </div>
      </div>
    );
  }
  if (method.category === 'card' || /qr/i.test(`${method.id} ${method.name}`)) {
    const modules = [
      [44, 10], [52, 10], [64, 10], [72, 10], [44, 18], [58, 18], [68, 18], [44, 26], [52, 26], [72, 26],
      [10, 44], [22, 44], [32, 44], [46, 44], [58, 44], [70, 44], [84, 44], [98, 44], [106, 44],
      [14, 54], [28, 54], [40, 54], [54, 54], [64, 54], [76, 54], [90, 54], [104, 54],
      [10, 64], [20, 64], [34, 64], [48, 64], [60, 64], [72, 64], [86, 64], [96, 64],
      [16, 74], [30, 74], [44, 74], [56, 74], [68, 74], [82, 74], [94, 74], [106, 74],
      [44, 86], [56, 86], [70, 86], [84, 86], [98, 86], [44, 96], [62, 96], [74, 96], [90, 96], [104, 96],
      [48, 106], [60, 106], [76, 106], [88, 106], [100, 106],
    ];
    return (
      <div className="bg-white rounded-2xl p-3 flex flex-col items-center gap-1.5">
        <svg viewBox="0 0 120 120" className="w-32 h-32" aria-label="QR">
          <rect width="120" height="120" rx="8" fill="#fff" />
          {[[8, 8], [84, 8], [8, 84]].map(([x, y]) => (
            <g key={`${x}-${y}`}>
              <rect x={x} y={y} width="28" height="28" rx="3" fill="none" stroke="#111215" strokeWidth="4" />
              <rect x={x + 8} y={y + 8} width="12" height="12" rx="1.5" fill="#111215" />
            </g>
          ))}
          {modules.map(([x, y], i) => (
            <rect key={i} x={x} y={y} width="7" height="7" rx="1" fill="#111215" />
          ))}
        </svg>
        <div className="text-[11px] font-mono font-semibold text-slate-800">
          {method.account_handle || 'LATSHIN-CARD-QR'} · {formatUsdCents(amountCents)}
        </div>
        <div className="text-[11px] text-slate-500 text-center px-2">
          {isRtl ? 'سيظهر رمز QR الخاص بالدفع هنا بعد رفعه من الإدارة.' : 'The payment QR appears here once it is uploaded by the admin.'}
        </div>
      </div>
    );
  }
  return (
    <div className="bg-white rounded-2xl p-3 flex flex-col items-center gap-1">
      <svg viewBox="0 0 220 44" className="w-full max-w-[220px] h-11" aria-label="Barcode">
        {[4, 10, 14, 21, 25, 31, 35, 42, 48, 52, 59, 63, 70, 75, 81, 86, 93, 98, 104, 109, 116, 121, 127, 132, 139, 145, 149, 156, 160, 167, 173, 177, 184, 189, 195, 201, 208, 213].map((x, idx) => (
          <rect key={x} x={x} y={2} width={idx % 3 === 0 ? 3 : idx % 2 === 0 ? 2 : 1.4} height={38} fill="#111215" />
        ))}
      </svg>
      <div className="text-[11px] font-mono font-semibold text-slate-800 tracking-wider">
        {method.account_handle || 'LATSHIN-PAY'} · {packId.toUpperCase()}
      </div>
    </div>
  );
};

export function WalletSheet() {
  const {
    cardCvc,
    cardExpiry,
    cardHolder,
    cardNumber,
    checkoutError,
    checkoutTargetPack,
    copiedHandle,
    creditBalanceCents,
    customAmountError,
    customTopUpAmount,
    enabledPaymentMethods,
    failedMobileLogoIds,
    freeImagesRemaining,
    freeMessagesRemaining,
    freeTierResetsAt,
    handleBarcodeScanSuccess,
    handleCompletePaymentCheckout,
    handleProceedWithCustomAmount,
    handleStartCreditTopUpCheckout,
    isManualCardMethod,
    isProcessingPayment,
    isQrOrBarcodeMethod,
    isRtl,
    modelCatalog,
    paymentRefInput,
    promoCodes,
    scannedBarcodeData,
    selectedPaymentMethodId,
    setCardCvc,
    setCardExpiry,
    setCardHolder,
    setCardNumber,
    setCheckoutError,
    setCheckoutTargetPack,
    setCopiedHandle,
    setCustomAmountError,
    setCustomTopUpAmount,
    setFailedMobileLogoIds,
    setPaymentRefInput,
    setScannedBarcodeData,
    setSelectedPaymentMethodId,
    setShowBarcodeScanner,
    setShowSubscriptionModal,
    setSubscriptionNotice,
    showBarcodeScanner,
    showSubscriptionModal,
    subscriptionNotice,
  } = useMobileApp();

  if (!showSubscriptionModal) return null;
  const t = (ar: string, en: string) => (isRtl ? ar : en);
  // Default models' prices (after offers) from Web Admin → Model pricing
  const imgCents = modelCatalog.defaultOf('image')?.effective_cents || IMAGE_COST_CENTS;
  const vidCents = modelCatalog.defaultOf('video')?.effective_cents || VIDEO_COST_PER_SECOND_CENTS;
  const fromImg = Math.min(...modelCatalog.models.image.map((m) => m.effective_cents), imgCents);
  const fromVid = Math.min(...modelCatalog.models.video.map((m) => m.effective_cents), vidCents);
  const multiImg = modelCatalog.models.image.length > 1;
  const multiVid = modelCatalog.models.video.length > 1;
  /** Money inside Arabic sentences: isolate it so "$" stays on the left of the number. */
  const usd = (cents: number) => `⁦${formatUsdCents(cents)}⁩`;
  const BackIcon = ChevronLeft;

  const close = () => {
    setShowBarcodeScanner(false);
    setShowSubscriptionModal(false);
    setSubscriptionNotice(null);
    setCheckoutTargetPack(null);
  };
  const backToWallet = () => {
    setShowBarcodeScanner(false);
    setCheckoutTargetPack(null);
    setCheckoutError(null);
  };

  const logo = (m: PaymentMethod, size: string, Fallback: React.ElementType) =>
    m.logo_url && !failedMobileLogoIds[m.id] ? (
      <img
        src={m.logo_url}
        alt=""
        onError={() => setFailedMobileLogoIds((prev) => ({ ...prev, [m.id]: true }))}
        className={`${size} object-contain`}
      />
    ) : (
      <Fallback className="w-[18px] h-[18px]" />
    );

  const amountValue = parseFloat(customTopUpAmount.replace(/[^0-9.]/g, ''));
  const amountCents = Number.isFinite(amountValue) ? Math.round(amountValue * 100) : 0;
  const activeMethod = enabledPaymentMethods.find((m) => m.id === selectedPaymentMethodId);
  const isVoucherCheckout = activeMethod?.category === 'voucher';

  return (
    <div className={`absolute inset-0 z-50 flex flex-col bg-[var(--lt-bg)] lt-sheet-up ${isRtl ? 'font-arabic' : ''}`} role="dialog" aria-modal="true" aria-label={t('المحفظة', 'Wallet')}>
      {/* Top bar */}
      <header className="h-14 shrink-0 px-2 flex items-center justify-between border-b border-[var(--lt-border)]">
        {checkoutTargetPack ? (
          <button onClick={backToWallet} className="w-10 h-10 rounded-full flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/[0.06]" aria-label={t('رجوع', 'Back')}>
            <BackIcon className={`w-5 h-5 ${isRtl ? 'rotate-180' : ''}`} />
          </button>
        ) : (
          <span className="w-10" />
        )}
        <h2 className="text-[16px] font-semibold text-slate-50">{checkoutTargetPack ? t('الدفع', 'Checkout') : t('المحفظة', 'Wallet')}</h2>
        <button onClick={close} className="w-10 h-10 rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.06]" aria-label={t('إغلاق', 'Close')}>
          <X className="w-5 h-5" />
        </button>
      </header>

      {checkoutTargetPack ? (
        /* ============================ CHECKOUT ============================ */
        <form onSubmit={handleCompletePaymentCheckout} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
            <Steps isRtl={isRtl} step={2} />

            {/* Amount summary */}
            <div className="rounded-2xl bg-[var(--lt-surface)] border border-[var(--lt-border)] px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs text-slate-500">{isVoucherCheckout ? t('قسيمة', 'Voucher') : t('مبلغ الشحن', 'Top-up amount')}</div>
                <div className="text-[22px] font-semibold text-white tabular-nums mt-0.5" dir="ltr" style={{ textAlign: isRtl ? 'right' : 'left' }}>
                  {formatUsdCents(isVoucherCheckout ? checkoutTargetPack.credits_cents : checkoutTargetPack.amount_cents)}
                </div>
              </div>
              <button type="button" onClick={backToWallet} className="text-[13px] font-medium text-[var(--lt-accent-300)] hover:text-white shrink-0">
                {t('تغيير', 'Change')}
              </button>
            </div>

            {/* Methods */}
            <section className="space-y-2">
              <h3 className="text-[13px] font-medium text-slate-300">{t('اختر طريقة الدفع', 'Choose how to pay')}</h3>
              {enabledPaymentMethods.length === 0 ? (
                <div className="rounded-2xl bg-rose-500/[0.07] border border-rose-400/20 p-4 text-center">
                  <AlertTriangle className="w-5 h-5 text-rose-300 mx-auto mb-1.5" />
                  <div className="text-sm text-rose-100">{t('لا توجد طرق دفع متاحة حالياً', 'No payment methods are available right now')}</div>
                  <div className="text-xs text-slate-500 mt-1">{t('يرجى المحاولة لاحقاً أو التواصل مع الدعم.', 'Please try again later or contact support.')}</div>
                </div>
              ) : (
                <div role="radiogroup" className="rounded-2xl bg-[var(--lt-surface)] border border-[var(--lt-border)] divide-y divide-[var(--lt-border)] overflow-hidden">
                  {enabledPaymentMethods.map((m) => {
                    const isSelected = m.id === selectedPaymentMethodId;
                    const Icon = methodIcon(m, isQrOrBarcodeMethod(m));
                    return (
                      <button
                        key={m.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => {
                          setSelectedPaymentMethodId(m.id);
                          setCheckoutError(null);
                          setPaymentRefInput('');
                          setScannedBarcodeData(null);
                          setShowBarcodeScanner(false);
                        }}
                        className={`w-full px-3.5 py-3 flex items-center gap-3 text-start transition-colors ${isSelected ? 'bg-white/[0.04]' : 'hover:bg-white/[0.02]'}`}
                      >
                        <span className="w-10 h-10 rounded-xl bg-white/[0.05] text-slate-300 flex items-center justify-center shrink-0 overflow-hidden">
                          {logo(m, 'w-8 h-8', Icon)}
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="flex items-center gap-1.5">
                            <span className="text-[14px] text-slate-100 font-medium truncate">{isRtl ? m.name_ar : m.name}</span>
                            {m.is_default && <span className="text-[10px] px-1.5 py-px rounded-full bg-white/[0.07] text-slate-400 shrink-0">{t('مقترح', 'Suggested')}</span>}
                          </span>
                          <span className="block text-xs text-slate-500 truncate">
                            {[m.provider_label, m.processing_time, m.fee_label].filter(Boolean).join(' · ')}
                          </span>
                        </span>
                        <span className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${isSelected ? 'border-[var(--lt-accent-500)]' : 'border-white/20'}`}>
                          {isSelected && <span className="w-2.5 h-2.5 rounded-full bg-[var(--lt-accent-500)]" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Selected method details */}
            {activeMethod && (
              <section key={activeMethod.id} className="lt-pop-in rounded-2xl bg-[var(--lt-surface)] border border-[var(--lt-border)] p-4 space-y-3.5">
                <div className="flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-[var(--lt-accent-600)]/20 text-[var(--lt-accent-300)] text-xs font-semibold flex items-center justify-center shrink-0">i</span>
                  <p className="text-[13px] text-slate-300 leading-relaxed">{isRtl ? activeMethod.instructions_ar : activeMethod.instructions}</p>
                </div>

                {activeMethod.account_handle && !isManualCardMethod(activeMethod) && activeMethod.category !== 'voucher' && (
                  <div className="rounded-xl bg-[var(--lt-bg)] border border-[var(--lt-border)] ps-3 pe-1.5 py-1.5 flex items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="text-[11px] text-slate-500">{t('أرسل الدفعة إلى', 'Send the payment to')}</div>
                      <div className="text-[14px] font-mono text-slate-100 truncate" dir="ltr">{activeMethod.account_handle}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(activeMethod.account_handle || '');
                        setCopiedHandle(true);
                        setTimeout(() => setCopiedHandle(false), 1800);
                      }}
                      className="h-9 px-3 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] text-xs text-slate-100 flex items-center gap-1.5 shrink-0"
                    >
                      {copiedHandle ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedHandle ? t('تم النسخ', 'Copied') : t('نسخ', 'Copy')}
                    </button>
                  </div>
                )}

                {isManualCardMethod(activeMethod) && (
                  <div className="space-y-2.5">
                    <input type="text" value={cardHolder} onChange={(e) => setCardHolder(e.target.value)} placeholder={t('اسم حامل البطاقة', 'Cardholder name')} autoComplete="cc-name" className={inputCls} />
                    <input type="text" inputMode="numeric" dir="ltr" value={cardNumber} onChange={(e) => setCardNumber(e.target.value)} placeholder="1234 5678 9012 3456" autoComplete="cc-number" className={`${inputCls} font-mono`} />
                    <div className="grid grid-cols-2 gap-2.5">
                      <input type="text" inputMode="numeric" dir="ltr" value={cardExpiry} onChange={(e) => setCardExpiry(e.target.value)} placeholder="MM/YY" autoComplete="cc-exp" className={`${inputCls} font-mono`} />
                      <input type="text" inputMode="numeric" dir="ltr" value={cardCvc} onChange={(e) => setCardCvc(e.target.value)} placeholder="CVC" autoComplete="cc-csc" className={`${inputCls} font-mono`} />
                    </div>
                  </div>
                )}

                {activeMethod.category === 'voucher' && (
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      dir="ltr"
                      value={paymentRefInput}
                      onChange={(e) => setPaymentRefInput(e.target.value.toUpperCase())}
                      placeholder={t('كود القسيمة', 'Voucher code')}
                      className={`${inputCls} font-mono uppercase tracking-wider`}
                    />
                    {promoCodes.some((p) => p.is_active) && (
                      <div className="text-[11px] text-slate-500">
                        {t('كود فعّال:', 'Active code:')} <span className="font-mono text-slate-300">{promoCodes.find((p) => p.is_active)?.code}</span>
                      </div>
                    )}
                  </div>
                )}

                {isQrOrBarcodeMethod(activeMethod) && (
                  <div className="space-y-2.5">
                    <PaymentCode method={activeMethod} amountCents={checkoutTargetPack.amount_cents} isRtl={isRtl} packId={checkoutTargetPack.id} />
                    <button
                      type="button"
                      onClick={() => setShowBarcodeScanner((prev) => !prev)}
                      className="w-full h-10 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-[13px] font-medium text-slate-100 flex items-center justify-center gap-2"
                    >
                      <ScanLine className="w-4 h-4" />
                      {showBarcodeScanner ? t('إغلاق الماسح', 'Close scanner') : t('مسح رمز QR / باركود', 'Scan a QR / barcode')}
                    </button>
                    {showBarcodeScanner && (
                      <BarcodeScanner
                        isRtl={isRtl}
                        merchantHandle={activeMethod.account_handle}
                        onScanSuccess={handleBarcodeScanSuccess}
                        onClose={() => setShowBarcodeScanner(false)}
                      />
                    )}
                    {scannedBarcodeData && (
                      <div className="rounded-xl bg-emerald-500/[0.08] border border-emerald-400/20 px-3 py-2 text-xs text-emerald-200 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span className="flex-1 min-w-0 truncate font-mono" dir="ltr">{scannedBarcodeData.raw_value}</span>
                        <span className="text-[10px] text-emerald-300/80 shrink-0">{scannedBarcodeData.format}</span>
                      </div>
                    )}
                  </div>
                )}

                {!isManualCardMethod(activeMethod) &&
                  activeMethod.category !== 'voucher' &&
                  (activeMethod.requires_reference || isQrOrBarcodeMethod(activeMethod)) && (
                    <label className="block space-y-1.5">
                      <span className="text-xs text-slate-400">
                        {activeMethod.requires_reference ? t('رقم العملية / الإيصال', 'Transaction / receipt number') : t('رقم المرجع (اختياري)', 'Reference (optional)')}
                      </span>
                      <input
                        type="text"
                        dir="ltr"
                        value={paymentRefInput}
                        onChange={(e) => setPaymentRefInput(e.target.value)}
                        placeholder={t('مثال: TX-123456', 'e.g. TX-123456')}
                        className={`${inputCls} font-mono`}
                      />
                    </label>
                  )}
              </section>
            )}

            {checkoutError && (
              <div role="alert" className="rounded-xl bg-rose-500/[0.08] border border-rose-400/25 px-3 py-2.5 text-[13px] text-rose-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0 mt-px" />
                <span>{checkoutError}</span>
              </div>
            )}
          </div>

          {/* Pinned pay bar */}
          <div className="shrink-0 border-t border-[var(--lt-border)] bg-[var(--lt-bg)] px-4 pt-3 pb-4 space-y-2">
            <button
              type="submit"
              disabled={enabledPaymentMethods.length === 0 || isProcessingPayment}
              className="w-full h-12 rounded-2xl bg-[var(--lt-accent-600)] hover:bg-[var(--lt-accent-500)] disabled:opacity-50 disabled:cursor-not-allowed text-white text-[15px] font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              {isProcessingPayment ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
              {isProcessingPayment
                ? t('جارٍ الإرسال…', 'Sending…')
                : isVoucherCheckout
                  ? t('تفعيل القسيمة', 'Redeem voucher')
                  : t(`تأكيد دفع ${usd(checkoutTargetPack.amount_cents)}`, `Confirm ${formatUsdCents(checkoutTargetPack.amount_cents)} payment`)}
            </button>
            {!isVoucherCheckout && (
              <p className="text-[11px] text-slate-500 text-center leading-relaxed">
                {t('يُضاف الرصيد إلى محفظتك بعد التحقق من الدفع.', 'Your balance is updated once the payment is verified.')}
              </p>
            )}
          </div>
        </form>
      ) : (
        /* ============================ WALLET HOME ============================ */
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
          {subscriptionNotice && (
            <div role="status" className="rounded-2xl bg-amber-500/[0.08] border border-amber-400/25 px-3.5 py-3 text-[13px] text-amber-100 flex items-start gap-2.5 leading-relaxed">
              <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <span>{subscriptionNotice}</span>
            </div>
          )}

          {/* Balance */}
          <section className="rounded-3xl bg-[var(--lt-surface)] border border-[var(--lt-border)] p-5 space-y-5">
            <div>
              <div className="text-[13px] text-slate-400">{t('الرصيد المتاح', 'Available balance')}</div>
              <div className="text-[34px] leading-tight font-semibold text-white tabular-nums mt-1" dir="ltr" style={{ textAlign: isRtl ? 'right' : 'left' }}>
                {formatUsdCents(creditBalanceCents)}
              </div>
              <div className="text-xs text-slate-500 mt-1">{t('ادفع فقط مقابل ما تستخدمه — بدون اشتراك شهري', 'Pay only for what you use — no monthly subscription')}</div>
            </div>
            <div className="pt-4 border-t border-[var(--lt-border)]">
              <FreeTierMeter isRtl={isRtl} messagesLeft={freeMessagesRemaining} imagesLeft={freeImagesRemaining} resetsAt={freeTierResetsAt} />
            </div>
          </section>

          {/* Add money */}
          <form onSubmit={handleProceedWithCustomAmount} className="space-y-3">
            <h3 className="text-[13px] font-medium text-slate-300">{t('إضافة رصيد', 'Add money')}</h3>
            <div className="grid grid-cols-4 gap-2">
              {PRESETS.map((p) => {
                const active = amountValue === parseFloat(p);
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      setCustomTopUpAmount(`${p}.00`);
                      setCustomAmountError(null);
                    }}
                    aria-pressed={active}
                    className={`h-14 rounded-2xl text-[16px] font-semibold tabular-nums border transition-colors ${
                      active
                        ? 'bg-[var(--lt-accent-600)]/15 border-[var(--lt-accent-500)] text-white'
                        : 'bg-[var(--lt-surface)] border-[var(--lt-border)] text-slate-200 hover:bg-[var(--lt-surface-2)]'
                    }`}
                  >
                    ${p}
                  </button>
                );
              })}
            </div>

            <label className="relative block" dir="ltr">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[16px] font-semibold text-slate-400 pointer-events-none">$</span>
              <input
                type="number"
                inputMode="decimal"
                step="0.5"
                min="1"
                max="1000"
                value={customTopUpAmount}
                onChange={(e) => {
                  setCustomTopUpAmount(e.target.value);
                  if (customAmountError) setCustomAmountError(null);
                }}
                placeholder={t('مبلغ آخر', 'Other amount')}
                aria-label={t('مبلغ مخصص بالدولار', 'Custom amount in USD')}
                className="w-full h-12 rounded-2xl bg-[var(--lt-surface)] border border-[var(--lt-border)] ps-8 pe-14 text-[16px] font-semibold text-white tabular-nums placeholder:font-normal placeholder-slate-500 focus:outline-none focus:border-[var(--lt-accent-500)]"
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-slate-500 pointer-events-none">USD</span>
            </label>

            <div className="text-xs text-slate-500 px-1 min-h-[16px]">
              {amountCents >= 100
                ? t(
                    `يكفي لحوالي ${Math.floor(amountCents / imgCents)} صورة أو ${Math.floor(amountCents / vidCents)} ثانية فيديو`,
                    `Enough for about ${Math.floor(amountCents / imgCents)} images or ${Math.floor(amountCents / vidCents)}s of video`
                  )
                : t('من $1 إلى $1,000', 'From $1 to $1,000')}
            </div>

            {customAmountError && (
              <div role="alert" className="rounded-xl bg-rose-500/[0.08] border border-rose-400/25 px-3 py-2 text-[13px] text-rose-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0" />
                <span>{customAmountError}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full h-12 rounded-2xl bg-[var(--lt-accent-600)] hover:bg-[var(--lt-accent-500)] text-white text-[15px] font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              {amountCents >= 100 ? t(`متابعة بـ ${usd(amountCents)}`, `Continue with ${formatUsdCents(amountCents)}`) : t('متابعة', 'Continue')}
              <ArrowRight className={`w-4 h-4 ${isRtl ? 'rotate-180' : ''}`} />
            </button>
          </form>

          {/* Gift card + voucher */}
          <div className="space-y-2">
            <GiftCardRedeem isRtl={isRtl} />
            {enabledPaymentMethods.some((m) => m.category === 'voucher') && (
              <button
                type="button"
                onClick={() =>
                  handleStartCreditTopUpCheckout(
                    {
                      id: 'pack-voucher',
                      name: 'Promo / Voucher Redemption',
                      name_ar: 'استبدال كود قسيمة',
                      amount_cents: 0,
                      credits_cents: DEFAULT_PROMO_BONUS_CENTS,
                      description: 'Redeem an active Admin bonus code',
                      description_ar: 'استخدم كود قسيمة فعال لإضافة الرصيد',
                    },
                    true
                  )
                }
                className="w-full h-10 text-[13px] text-slate-400 hover:text-slate-200 flex items-center justify-center gap-1.5"
              >
                <Ticket className="w-4 h-4" />
                {t('لديك كود ترويجي؟', 'Have a promo code?')}
              </button>
            )}
          </div>

          {/* Pricing */}
          <section className="space-y-2">
            <h3 className="text-[13px] font-medium text-slate-300">{t('الأسعار', 'Pricing')}</h3>
            <div className="grid grid-cols-3 gap-2">
              {[
                { icon: MessageSquare, label: t('المحادثة', 'Chat'), value: t(`${FREE_TIER_MESSAGE_LIMIT} مجاناً يومياً`, `${FREE_TIER_MESSAGE_LIMIT} free / day`) },
                { icon: ImageIcon, label: t('صورة', 'Image'), value: t(`${multiImg ? 'من ' : ''}⁦${formatModelPrice(fromImg)}⁩`, `${multiImg ? 'from ' : ''}${formatModelPrice(fromImg)}`) },
                { icon: Video, label: t('فيديو', 'Video'), value: t(`${multiVid ? 'من ' : ''}⁦${formatModelPrice(fromVid)}⁩/ث`, `${multiVid ? 'from ' : ''}${formatModelPrice(fromVid)}/sec`) },
              ].map(({ icon: Icon, label, value }) => (
                <div key={label} className="rounded-2xl bg-[var(--lt-surface)] border border-[var(--lt-border)] p-3">
                  <Icon className="w-4 h-4 text-slate-400" />
                  <div className="text-xs text-slate-500 mt-2">{label}</div>
                  <div className="text-[13px] font-semibold text-slate-100 mt-0.5 tabular-nums">{value}</div>
                </div>
              ))}
            </div>
          </section>

          {/* Accepted methods */}
          {enabledPaymentMethods.length > 0 && (
            <section className="space-y-2 pb-2">
              <h3 className="text-[13px] font-medium text-slate-300">{t('طرق الدفع المقبولة', 'We accept')}</h3>
              <div className="flex flex-wrap gap-1.5">
                {enabledPaymentMethods.map((m) => (
                  <span key={m.id} className="h-8 ps-1.5 pe-2.5 rounded-full bg-[var(--lt-surface)] border border-[var(--lt-border)] flex items-center gap-1.5 text-xs text-slate-300 max-w-full">
                    <span className="w-5 h-5 rounded-full bg-white/[0.06] flex items-center justify-center overflow-hidden shrink-0 text-slate-400">
                      {logo(m, 'w-4 h-4', methodIcon(m, isQrOrBarcodeMethod(m)))}
                    </span>
                    <span className="truncate">{isRtl ? m.name_ar : m.name}</span>
                  </span>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
