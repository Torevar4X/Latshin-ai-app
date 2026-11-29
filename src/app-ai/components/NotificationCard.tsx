import React, { useState } from 'react';
import { Bell, Download, Gift, Megaphone, Pin, Sparkles, Wrench } from 'lucide-react';
import type { AppNotification, AppNotificationKind } from '../../services/notifications';

export const NOTIFICATION_KIND: Record<AppNotificationKind, { icon: React.ElementType; ar: string; en: string; tint: string }> = {
  update: { icon: Download, ar: 'تحديث', en: 'Update', tint: 'bg-[var(--lt-accent-600)]/20 text-[var(--lt-accent-200)]' },
  announcement: { icon: Megaphone, ar: 'إعلان', en: 'Announcement', tint: 'bg-white/[0.06] text-slate-200' },
  offer: { icon: Gift, ar: 'عرض', en: 'Offer', tint: 'bg-emerald-500/15 text-emerald-300' },
  maintenance: { icon: Wrench, ar: 'صيانة', en: 'Maintenance', tint: 'bg-amber-500/15 text-amber-300' },
  feature: { icon: Sparkles, ar: 'ميزة جديدة', en: 'New feature', tint: 'bg-[var(--lt-accent-600)]/20 text-[var(--lt-accent-200)]' },
  general: { icon: Bell, ar: 'إشعار', en: 'Notice', tint: 'bg-white/[0.06] text-slate-200' },
};

export const pickLang = (n: AppNotification, isRtl: boolean) => ({
  title: (isRtl ? n.title_ar : n.title_en) || n.title_en || n.title_ar,
  body: (isRtl ? n.body_ar : n.body_en) || n.body_en || n.body_ar,
  cta: n.cta_url ? (isRtl ? n.cta_label_ar : n.cta_label_en) || n.cta_label_en || n.cta_label_ar : null,
});

export function relativeTime(iso: string | null, isRtl: boolean): string {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const rtf = new Intl.RelativeTimeFormat(isRtl ? 'ar' : 'en', { numeric: 'auto' });
  const m = Math.round(diff / 60000);
  if (m < 60) return rtf.format(-Math.max(1, m), 'minute');
  const h = Math.round(m / 60);
  if (h < 24) return rtf.format(-h, 'hour');
  const d = Math.round(h / 24);
  if (d < 30) return rtf.format(-d, 'day');
  return new Date(iso).toLocaleDateString(isRtl ? 'ar' : 'en', { day: 'numeric', month: 'short' });
}

export const NotificationCard: React.FC<{
  n: AppNotification;
  isRtl: boolean;
  showUnread: boolean;
  onAction: (url: string | null) => void;
}> = ({ n, isRtl, showUnread, onAction }) => {
  const [expanded, setExpanded] = useState(false);
  const k = NOTIFICATION_KIND[n.kind] || NOTIFICATION_KIND.general;
  const Icon = k.icon;
  const { title, body, cta } = pickLang(n, isRtl);
  const long = body.length > 160 || body.split('\n').length > 3;

  return (
    <article className={`rounded-2xl bg-[var(--lt-surface)] border overflow-hidden ${showUnread ? 'border-[var(--lt-accent-500)]/35' : 'border-[var(--lt-border)]'}`}>
      {n.image_url && <img src={n.image_url} alt="" loading="lazy" className="w-full h-36 object-cover" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} />}
      <div className="p-4 space-y-2.5">
        <header className="flex items-start gap-3">
          <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${k.tint}`}>
            <Icon className="w-[18px] h-[18px]" />
          </span>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <span>{isRtl ? k.ar : k.en}</span>
              <span>·</span>
              <span>{relativeTime(n.publish_at, isRtl)}</span>
              {n.is_pinned && <Pin className="w-3 h-3" aria-label={isRtl ? 'مثبّت' : 'Pinned'} />}
            </div>
            <h3 dir="auto" className="text-[15px] font-semibold text-white leading-snug mt-0.5">{title}</h3>
          </div>
          {showUnread && <span className="w-2.5 h-2.5 rounded-full bg-[var(--lt-accent-500)] mt-1.5 shrink-0" aria-label={isRtl ? 'جديد' : 'New'} />}
        </header>

        {body && (
          <div>
            <p dir="auto" className={`text-[13px] text-slate-300 leading-relaxed whitespace-pre-line ${!expanded && long ? 'line-clamp-3' : ''}`}>{body}</p>
            {long && (
              <button type="button" onClick={() => setExpanded((v) => !v)} className="mt-1 text-xs font-medium text-[var(--lt-accent-300)]">
                {expanded ? (isRtl ? 'عرض أقل' : 'Show less') : isRtl ? 'عرض المزيد' : 'Read more'}
              </button>
            )}
          </div>
        )}

        {cta && (
          <button
            type="button"
            onClick={() => onAction(n.cta_url)}
            className="w-full h-10 rounded-xl bg-[var(--lt-accent-600)] hover:bg-[var(--lt-accent-500)] text-white text-[13px] font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            {n.kind === 'update' && <Download className="w-4 h-4" />}
            {cta}
          </button>
        )}
      </div>
    </article>
  );
};
