import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Globe,
  ImagePlus,
  KeyRound,
  LogOut,
  MessageCircle,
  Pencil,
  ShieldCheck,
  Volume2,
  Wallet,
  X,
} from 'lucide-react';
import { formatUsdCents } from '../../utils/billingPricing';
import { soundFx } from '../../utils/audioEffects';
import { changeMyPassword, updateMyProfile } from '../../services/account';
import { FreeTierMeter } from '../components/FreeTierMeter';
import { useMobileApp } from '../MobileAppContext';

/* ---------- small building blocks ---------- */
const Section: React.FC<{ title?: string; children: React.ReactNode; footer?: React.ReactNode }> = ({ title, children, footer }) => (
  <section className="space-y-1.5">
    {title && <h3 className="px-4 text-[12px] font-medium text-slate-500">{title}</h3>}
    <div className="rounded-2xl bg-[var(--lt-surface)] border border-[var(--lt-border)] overflow-hidden divide-y divide-[var(--lt-border)]">{children}</div>
    {footer && <p className="px-4 text-[11px] text-slate-500 leading-relaxed">{footer}</p>}
  </section>
);

const RowIcon: React.FC<{ icon: React.ElementType; tone?: 'default' | 'danger' }> = ({ icon: Icon, tone = 'default' }) => (
  <span
    className={`w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0 ${
      tone === 'danger' ? 'bg-rose-500/12 text-rose-300' : 'bg-white/[0.05] text-slate-300'
    }`}
  >
    <Icon className="w-[17px] h-[17px]" />
  </span>
);

const Row: React.FC<{
  icon: React.ElementType;
  label: string;
  hint?: React.ReactNode;
  value?: React.ReactNode;
  onClick?: () => void;
  trailing?: React.ReactNode;
  tone?: 'default' | 'danger';
  isRtl: boolean;
  chevron?: boolean;
}> = ({ icon, label, hint, value, onClick, trailing, tone = 'default', isRtl, chevron = true }) => {
  const Chevron = isRtl ? ChevronLeft : ChevronRight;
  const content = (
    <>
      <RowIcon icon={icon} tone={tone} />
      <span className="flex-1 min-w-0 text-start">
        <span className={`block text-[14px] ${tone === 'danger' ? 'text-rose-300' : 'text-slate-100'}`}>{label}</span>
        {hint && <span className="block text-xs text-slate-500 mt-0.5 truncate">{hint}</span>}
      </span>
      {value && <span className="text-[13px] text-slate-400 shrink-0">{value}</span>}
      {trailing}
      {onClick && chevron && !trailing && <Chevron className="w-4 h-4 text-slate-600 shrink-0" />}
    </>
  );
  return onClick ? (
    <button type="button" onClick={onClick} className="w-full min-h-[56px] px-3.5 py-2.5 flex items-center gap-3 hover:bg-white/[0.03] active:bg-white/[0.05] transition-colors cursor-pointer">
      {content}
    </button>
  ) : (
    <div className="w-full min-h-[56px] px-3.5 py-2.5 flex items-center gap-3">{content}</div>
  );
};

const Switch: React.FC<{ checked: boolean; onChange: () => void; label: string }> = ({ checked, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={onChange}
    className={`relative w-[46px] h-[28px] rounded-full transition-colors shrink-0 ${checked ? 'bg-[var(--lt-accent-600)]' : 'bg-white/[0.12]'}`}
  >
    <span className={`absolute top-[3px] w-[22px] h-[22px] rounded-full bg-white transition-all ${checked ? 'start-[21px]' : 'start-[3px]'}`} />
  </button>
);

/* ---------- sheet ---------- */
export function SettingsSheet() {
  const {
    PROFILE_AVATARS,
    creditBalanceCents,
    freeImagesRemaining,
    freeMessagesRemaining,
    freeTierResetsAt,
    handleOpenLiveSupport,
    isEditingProfileName,
    isRtl,
    isSettingsOpen,
    isSoundOn,
    language,
    onSignOut,
    profileFileInputRef,
    profileNameDraft,
    selectedAvatarPreset,
    setIsAuthModalOpen,
    setIsDrawerOpen,
    setIsEditingProfileName,
    setIsSettingsOpen,
    setIsSoundOn,
    setLanguage,
    setProfileNameDraft,
    setShowAiDisclosure,
    setShowSubscriptionModal,
    showToast,
    updateUserProfile,
    userProfile,
  } = useMobileApp();

  const [showAvatars, setShowAvatars] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [confirmSignOut, setConfirmSignOut] = useState(false);

  useEffect(() => {
    if (isSettingsOpen) return;
    setShowAvatars(false);
    setShowPassword(false);
    setPw('');
    setPw2('');
    setPwError(null);
    setConfirmSignOut(false);
  }, [isSettingsOpen]);

  if (!isSettingsOpen) return null;
  const t = (ar: string, en: string) => (isRtl ? ar : en);
  const close = () => setIsSettingsOpen(false);

  const saveName = () => {
    const name = profileNameDraft.trim();
    if (name) {
      updateUserProfile({ name });
      void updateMyProfile({ display_name: name });
      showToast(t('تم تحديث الاسم', 'Name updated'));
    }
    setIsEditingProfileName(false);
  };

  const savePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    if (pw.length < 8) return setPwError(t('كلمة المرور يجب أن تكون 8 أحرف على الأقل.', 'Password must be at least 8 characters.'));
    if (pw !== pw2) return setPwError(t('كلمتا المرور غير متطابقتين.', "Passwords don't match."));
    setPwBusy(true);
    const r = await changeMyPassword(pw);
    setPwBusy(false);
    if (!r.success) return setPwError(r.message || t('تعذّر تغيير كلمة المرور.', 'Could not change the password.'));
    setPw('');
    setPw2('');
    setShowPassword(false);
    showToast(t('تم تغيير كلمة المرور', 'Password changed'));
  };

  const signOut = async () => {
    try {
      await (window as any).Clerk?.signOut?.();
    } catch {
      // optional provider
    }
    updateUserProfile({ isSignedIn: false });
    setIsSettingsOpen(false);
    setIsDrawerOpen(false);
    setIsAuthModalOpen(true);
    soundFx.playTabSwitch();
    showToast(t('تم تسجيل الخروج', 'Signed out'));
    onSignOut?.();
  };

  const ActiveIcon = selectedAvatarPreset.icon;
  const avatar = userProfile.customAvatarUrl ? (
    <img src={userProfile.customAvatarUrl} alt="" className="w-16 h-16 rounded-full object-cover" />
  ) : (
    <div className={`w-16 h-16 rounded-full bg-gradient-to-br ${selectedAvatarPreset.gradient} flex items-center justify-center text-white`}>
      <ActiveIcon className="w-7 h-7" />
    </div>
  );

  return (
    <div className={`absolute inset-0 z-40 flex flex-col bg-[var(--lt-bg)] lt-sheet-up ${isRtl ? 'font-arabic' : ''}`} role="dialog" aria-modal="true" aria-label={t('الإعدادات', 'Settings')}>
      {/* Top bar */}
      <header className="h-14 shrink-0 px-2 flex items-center justify-between border-b border-[var(--lt-border)]">
        <span className="w-10" />
        <h2 className="text-[16px] font-semibold text-slate-50">{t('الإعدادات', 'Settings')}</h2>
        <button onClick={close} className="w-10 h-10 rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.06]" aria-label={t('إغلاق', 'Close')}>
          <X className="w-5 h-5" />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-5 space-y-6">
        {/* Profile */}
        <div className="flex flex-col items-center text-center">
          <button
            type="button"
            onClick={() => setShowAvatars((v) => !v)}
            className="relative rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lt-accent-400)]"
            aria-label={t('تغيير الصورة', 'Change photo')}
            aria-expanded={showAvatars}
          >
            {avatar}
            <span className="absolute -bottom-0.5 -end-0.5 w-6 h-6 rounded-full bg-[var(--lt-surface-2)] border-2 border-[var(--lt-bg)] text-slate-200 flex items-center justify-center">
              <Pencil className="w-3 h-3" />
            </span>
          </button>

          {isEditingProfileName ? (
            <div className="mt-3 w-full max-w-[280px] flex items-center gap-1.5">
              <input
                type="text"
                dir="auto"
                value={profileNameDraft}
                onChange={(e) => setProfileNameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') saveName();
                  else if (e.key === 'Escape') {
                    setProfileNameDraft(userProfile.name);
                    setIsEditingProfileName(false);
                  }
                }}
                autoFocus
                maxLength={60}
                placeholder={t('اسمك', 'Your name')}
                className="flex-1 min-w-0 h-10 rounded-xl bg-[var(--lt-surface)] border border-[var(--lt-accent-500)] px-3 text-sm text-white text-center focus:outline-none"
              />
              <button type="button" onClick={saveName} className="w-10 h-10 rounded-xl bg-[var(--lt-accent-600)] text-white flex items-center justify-center shrink-0" aria-label={t('حفظ', 'Save')}>
                <Check className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setProfileNameDraft(userProfile.name);
                setIsEditingProfileName(true);
              }}
              className="mt-3 inline-flex items-center gap-1.5 text-[17px] font-semibold text-slate-50 hover:text-white"
            >
              <span dir="auto" className="truncate max-w-[240px]">{userProfile.name || t('بدون اسم', 'No name')}</span>
              <Pencil className="w-3.5 h-3.5 text-slate-500" />
            </button>
          )}
          {userProfile.email && <div className="text-[13px] text-slate-500 mt-0.5" dir="ltr">{userProfile.email}</div>}

          {showAvatars && (
            <div className="lt-pop-in mt-4 w-full rounded-2xl bg-[var(--lt-surface)] border border-[var(--lt-border)] p-3 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">{t('اختر صورة الملف الشخصي', 'Choose a profile picture')}</span>
                {userProfile.customAvatarUrl && (
                  <button
                    type="button"
                    onClick={() => updateUserProfile({ customAvatarUrl: undefined })}
                    className="text-[var(--lt-accent-300)] hover:text-white"
                  >
                    {t('إزالة الصورة', 'Remove photo')}
                  </button>
                )}
              </div>
              <div className="grid grid-cols-7 gap-2">
                {PROFILE_AVATARS.map((preset) => {
                  const PresetIcon = preset.icon;
                  const isSelected = !userProfile.customAvatarUrl && userProfile.avatarId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        updateUserProfile({ avatarId: preset.id, customAvatarUrl: undefined });
                        void updateMyProfile({ avatar_id: preset.id });
                        soundFx.playTabSwitch();
                      }}
                      title={isRtl ? preset.labelAr : preset.labelEn}
                      aria-label={isRtl ? preset.labelAr : preset.labelEn}
                      aria-pressed={isSelected}
                      className={`aspect-square rounded-full bg-gradient-to-br ${preset.gradient} flex items-center justify-center text-white transition-transform ${
                        isSelected ? 'ring-2 ring-offset-2 ring-offset-[var(--lt-surface)] ring-[var(--lt-accent-400)]' : 'opacity-75 hover:opacity-100'
                      }`}
                    >
                      <PresetIcon className="w-4 h-4" />
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => profileFileInputRef.current?.click()}
                  title={t('رفع صورة', 'Upload photo')}
                  aria-label={t('رفع صورة', 'Upload photo')}
                  className={`aspect-square rounded-full border border-dashed border-white/25 bg-white/[0.03] flex items-center justify-center text-slate-300 hover:text-white ${
                    userProfile.customAvatarUrl ? 'ring-2 ring-offset-2 ring-offset-[var(--lt-surface)] ring-[var(--lt-accent-400)] border-solid' : ''
                  }`}
                >
                  <ImagePlus className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
          <input
            ref={profileFileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = () => {
                if (typeof reader.result === 'string') {
                  updateUserProfile({ customAvatarUrl: reader.result });
                  soundFx.playTabSwitch();
                  showToast(t('تم تحديث الصورة', 'Photo updated'));
                }
              };
              reader.readAsDataURL(file);
              e.target.value = '';
            }}
          />
        </div>

        {/* Wallet */}
        <Section title={t('المحفظة', 'Wallet')}>
          <Row
            isRtl={isRtl}
            icon={Wallet}
            label={t('الرصيد', 'Balance')}
            hint={t('الصورة ⁦$0.05⁩ · الفيديو ⁦$0.07⁩ للثانية', '$0.05 per image · $0.07 per video second')}
            value={<span className="text-slate-100 font-semibold tabular-nums" dir="ltr">{formatUsdCents(creditBalanceCents)}</span>}
            onClick={() => {
              close();
              setShowSubscriptionModal(true);
            }}
          />
          <div className="px-3.5 py-3.5">
            <FreeTierMeter isRtl={isRtl} messagesLeft={freeMessagesRemaining} imagesLeft={freeImagesRemaining} resetsAt={freeTierResetsAt} compact />
          </div>
        </Section>

        {/* Preferences */}
        <Section title={t('التفضيلات', 'Preferences')}>
          <div className="px-3.5 py-3 flex items-center gap-3">
            <RowIcon icon={Globe} />
            <span className="flex-1 text-[14px] text-slate-100">{t('اللغة', 'Language')}</span>
            <div className="flex p-0.5 rounded-[10px] bg-white/[0.06]" role="radiogroup" aria-label={t('اللغة', 'Language')}>
              {(
                [
                  ['ar', 'العربية'],
                  ['en', 'English'],
                ] as const
              ).map(([code, label]) => (
                <button
                  key={code}
                  type="button"
                  role="radio"
                  aria-checked={language === code}
                  onClick={() => {
                    if (language === code) return;
                    setLanguage(code);
                    soundFx.playTabSwitch();
                  }}
                  className={`h-8 px-3 rounded-lg text-[13px] transition-colors ${code === 'ar' ? 'font-arabic' : ''} ${
                    language === code ? 'bg-[var(--lt-surface-2)] text-white font-semibold' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <Row
            isRtl={isRtl}
            icon={Volume2}
            label={t('المؤثرات الصوتية', 'Sound effects')}
            hint={t('نغمات خفيفة عند الإرسال والاستلام', 'Soft chimes when sending and receiving')}
            trailing={
              <Switch
                checked={isSoundOn}
                label={t('المؤثرات الصوتية', 'Sound effects')}
                onChange={() => {
                  const next = soundFx.toggleSound();
                  setIsSoundOn(next);
                }}
              />
            }
          />
        </Section>

        {/* Security */}
        <Section title={t('الحساب والأمان', 'Account & security')}>
          <Row
            isRtl={isRtl}
            icon={KeyRound}
            label={t('تغيير كلمة المرور', 'Change password')}
            onClick={() => {
              setShowPassword((v) => !v);
              setPwError(null);
            }}
          />
          {showPassword && (
            <form onSubmit={savePassword} className="lt-pop-in px-3.5 py-3.5 space-y-2.5">
              <input
                type="password"
                autoComplete="new-password"
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                placeholder={t('كلمة المرور الجديدة', 'New password')}
                className="w-full h-11 rounded-xl bg-[var(--lt-bg)] border border-[var(--lt-border)] px-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[var(--lt-accent-500)]"
              />
              <input
                type="password"
                autoComplete="new-password"
                value={pw2}
                onChange={(e) => setPw2(e.target.value)}
                placeholder={t('تأكيد كلمة المرور', 'Confirm password')}
                className="w-full h-11 rounded-xl bg-[var(--lt-bg)] border border-[var(--lt-border)] px-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[var(--lt-accent-500)]"
              />
              {pwError && <div role="alert" className="text-xs text-rose-300">{pwError}</div>}
              <button
                type="submit"
                disabled={pwBusy || !pw || !pw2}
                className="w-full h-11 rounded-xl bg-[var(--lt-accent-600)] hover:bg-[var(--lt-accent-500)] disabled:opacity-50 text-white text-sm font-semibold"
              >
                {pwBusy ? t('جارٍ الحفظ…', 'Saving…') : t('حفظ كلمة المرور', 'Save password')}
              </button>
            </form>
          )}
        </Section>

        {/* Help */}
        <Section title={t('المساعدة', 'Help')}>
          <Row
            isRtl={isRtl}
            icon={MessageCircle}
            label={t('الدعم المباشر', 'Live support')}
            hint={t('تحدث مع فريق لاتشين', 'Chat with the Latshin team')}
            onClick={() => {
              close();
              handleOpenLiveSupport();
            }}
          />
          <Row isRtl={isRtl} icon={ShieldCheck} label={t('إفصاح محتوى الذكاء الاصطناعي', 'AI content disclosure')} onClick={() => setShowAiDisclosure(true)} />
        </Section>

        {/* Sign out */}
        <Section>
          {confirmSignOut ? (
            <div className="lt-pop-in px-3.5 py-3.5 space-y-3">
              <div className="text-[14px] text-slate-100">{t('هل تريد تسجيل الخروج؟', 'Sign out of Latshin AI?')}</div>
              <div className="flex gap-2">
                <button type="button" onClick={signOut} className="flex-1 h-10 rounded-xl bg-rose-500/80 hover:bg-rose-500 text-white text-sm font-semibold">
                  {t('تسجيل الخروج', 'Sign out')}
                </button>
                <button type="button" onClick={() => setConfirmSignOut(false)} className="flex-1 h-10 rounded-xl bg-white/[0.07] hover:bg-white/10 text-slate-200 text-sm">
                  {t('إلغاء', 'Cancel')}
                </button>
              </div>
            </div>
          ) : (
            <Row isRtl={isRtl} icon={LogOut} tone="danger" label={t('تسجيل الخروج', 'Sign out')} chevron={false} onClick={() => setConfirmSignOut(true)} />
          )}
        </Section>

        <p className="text-center text-[11px] text-slate-600 pb-2">
          {t('لاتشين AI · أكاديمية لاتشين للتكنولوجيا', 'Latshin AI · Latshin Academy of Technology')}
        </p>
      </div>
    </div>
  );
}
