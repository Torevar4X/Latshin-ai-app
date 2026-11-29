// Pop-up for "important" notifications (e.g. a new app update). Shown once; required updates every launch.
import React from 'react';
import { Download, X } from 'lucide-react';
import { NOTIFICATION_KIND, pickLang } from '../components/NotificationCard';
import { useMobileApp } from '../MobileAppContext';

export function NotificationPopup() {
  const {
    dismissedPopupIds,
    handleNotificationAction,
    isRtl,
    isDrawerOpen,
    isSettingsOpen,
    markNotificationsRead,
    notifications,
    setDismissedPopupIds,
    showSubscriptionModal,
  } = useMobileApp();

  if (isDrawerOpen || isSettingsOpen || showSubscriptionModal) return null;
  const n = notifications.find(
    (x) => x.priority === 'important' && (!x.is_read || x.meta?.mandatory) && !dismissedPopupIds.includes(x.id)
  );
  if (!n) return null;

  const k = NOTIFICATION_KIND[n.kind] || NOTIFICATION_KIND.general;
  const Icon = k.icon;
  const { title, body, cta } = pickLang(n, isRtl);
  const t = (ar: string, en: string) => (isRtl ? ar : en);
  const close = () => {
    setDismissedPopupIds((prev) => [...prev, n.id]);
    void markNotificationsRead([n.id]);
  };

  return (
    <div className="absolute inset-0 z-[60] flex items-end sm:items-center justify-center p-4 bg-black/60 lt-fade-in" role="dialog" aria-modal="true" aria-labelledby="lt-notice-title">
      <div className={`lt-sheet-up relative w-full max-w-[360px] rounded-3xl bg-[var(--lt-surface)] border border-[var(--lt-border-strong)] overflow-hidden ${isRtl ? 'font-arabic' : ''}`}>
        <button
          type="button"
          onClick={close}
          className="absolute top-3 end-3 z-10 w-8 h-8 rounded-full bg-black/40 text-slate-300 hover:text-white flex items-center justify-center"
          aria-label={t('إغلاق', 'Close')}
        >
          <X className="w-4 h-4" />
        </button>
        {n.image_url && <img src={n.image_url} alt="" className="w-full h-40 object-cover" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} />}
        <div className="p-5 space-y-3">
          <span className={`w-12 h-12 rounded-2xl flex items-center justify-center ${k.tint}`}>
            <Icon className="w-6 h-6" />
          </span>
          <div>
            <div className="text-xs text-slate-500">{isRtl ? k.ar : k.en}</div>
            <h2 id="lt-notice-title" dir="auto" className="text-[18px] font-semibold text-white leading-snug mt-0.5">
              {title}
            </h2>
          </div>
          {body && (
            <p dir="auto" className="text-[14px] text-slate-300 leading-relaxed whitespace-pre-line max-h-56 overflow-y-auto">
              {body}
            </p>
          )}
          <div className="pt-1 space-y-2">
            {cta && (
              <button
                type="button"
                onClick={() => {
                  handleNotificationAction(n.cta_url);
                  close();
                }}
                className="w-full h-12 rounded-2xl bg-[var(--lt-accent-600)] hover:bg-[var(--lt-accent-500)] text-white text-[15px] font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                {n.kind === 'update' && <Download className="w-4 h-4" />}
                {cta}
              </button>
            )}
            <button type="button" onClick={close} className="w-full h-10 rounded-xl text-[14px] text-slate-400 hover:text-slate-200">
              {cta ? t('لاحقاً', 'Later') : t('حسناً', 'OK')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
