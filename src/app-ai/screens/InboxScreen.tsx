import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Bell, MessageCircle, RefreshCw } from 'lucide-react';
import type { AppNotificationKind } from '../../services/notifications';
import { NotificationCard } from '../components/NotificationCard';
import { useMobileApp } from '../MobileAppContext';

type Filter = 'all' | 'update' | 'offer' | 'news';
const FILTERS: Array<{ id: Filter; ar: string; en: string; kinds?: AppNotificationKind[] }> = [
  { id: 'all', ar: 'الكل', en: 'All' },
  { id: 'update', ar: 'التحديثات', en: 'Updates', kinds: ['update', 'maintenance'] },
  { id: 'offer', ar: 'العروض', en: 'Offers', kinds: ['offer'] },
  { id: 'news', ar: 'الأخبار', en: 'News', kinds: ['announcement', 'feature', 'general'] },
];

export function InboxScreen() {
  const {
    currentTab,
    handleNotificationAction,
    handleOpenLiveSupport,
    isRtl,
    markNotificationsRead,
    notifications,
    notificationsLoaded,
    refreshNotifications,
    unreadCount,
  } = useMobileApp();
  const [filter, setFilter] = useState<Filter>('all');
  const [refreshing, setRefreshing] = useState(false);
  // Items that were unread when the inbox opened keep their "new" dot for this visit.
  const [freshIds, setFreshIds] = useState<Set<string>>(new Set());
  const markedRef = useRef(false);
  const t = (ar: string, en: string) => (isRtl ? ar : en);

  const isOpen = currentTab === 'inbox';
  useEffect(() => {
    if (!isOpen) {
      markedRef.current = false;
      setFreshIds(new Set());
      return;
    }
    void refreshNotifications();
  }, [isOpen, refreshNotifications]);

  useEffect(() => {
    if (!isOpen || markedRef.current) return;
    const unread = notifications.filter((n) => !n.is_read).map((n) => n.id);
    if (!unread.length) return;
    markedRef.current = true;
    setFreshIds(new Set(unread));
    const id = window.setTimeout(() => void markNotificationsRead(unread), 1500);
    return () => window.clearTimeout(id);
  }, [isOpen, notifications, markNotificationsRead]);

  const list = useMemo(() => {
    const f = FILTERS.find((x) => x.id === filter)!;
    return f.kinds ? notifications.filter((n) => f.kinds!.includes(n.kind)) : notifications;
  }, [notifications, filter]);

  if (!isOpen) return null;

  return (
    <div key="tab-inbox" className="flex-1 overflow-y-auto animate-tab-switch">
      <div className="px-4 pt-3 pb-2 flex items-end justify-between gap-2">
        <div>
          <h2 className="text-[20px] font-semibold text-white">{t('الإشعارات', 'Notifications')}</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {unreadCount > 0
              ? t(`${unreadCount} جديد`, `${unreadCount} new`)
              : t('التحديثات والعروض والإعلانات من فريق لاتشين', 'Updates, offers and news from the Latshin team')}
          </p>
        </div>
        <button
          type="button"
          onClick={async () => {
            setRefreshing(true);
            await refreshNotifications();
            setRefreshing(false);
          }}
          className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.06]"
          aria-label={t('تحديث', 'Refresh')}
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="px-4 pb-3 flex gap-1.5 overflow-x-auto" role="tablist">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            role="tab"
            aria-selected={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={`h-8 px-3.5 rounded-full text-[13px] whitespace-nowrap transition-colors ${
              filter === f.id ? 'bg-white text-slate-900 font-medium' : 'bg-white/[0.06] text-slate-300 hover:bg-white/10'
            }`}
          >
            {isRtl ? f.ar : f.en}
          </button>
        ))}
      </div>

      <div className="px-4 pb-4 space-y-3">
        {!notificationsLoaded ? (
          <div className="py-16 flex justify-center text-slate-500">
            <RefreshCw className="w-5 h-5 animate-spin" />
          </div>
        ) : list.length === 0 ? (
          <div className="py-14 flex flex-col items-center text-center px-6">
            <span className="w-12 h-12 rounded-2xl bg-white/[0.05] text-slate-500 flex items-center justify-center mb-3">
              <Bell className="w-6 h-6" />
            </span>
            <div className="text-sm font-medium text-slate-200">{t('لا توجد إشعارات هنا بعد', 'No notifications here yet')}</div>
            <div className="text-xs text-slate-500 mt-1">{t('ستظهر هنا التحديثات والعروض والإعلانات.', 'Updates, offers and news will show up here.')}</div>
          </div>
        ) : (
          <>
            {list.map((n) => (
              <NotificationCard key={n.id} n={n} isRtl={isRtl} showUnread={freshIds.has(n.id) || !n.is_read} onAction={handleNotificationAction} />
            ))}
          </>
        )}

        {/* Support */}
        <button
          type="button"
          onClick={handleOpenLiveSupport}
          className="w-full mt-2 rounded-2xl bg-[var(--lt-surface)] border border-[var(--lt-border)] hover:bg-[var(--lt-surface-2)] px-3.5 py-3 flex items-center gap-3 text-start transition-colors"
        >
          <span className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-300 flex items-center justify-center shrink-0">
            <MessageCircle className="w-[18px] h-[18px]" />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-[13px] font-semibold text-white">{t('تحتاج مساعدة؟', 'Need help?')}</span>
            <span className="block text-xs text-slate-500">{t('تحدث مع فريق الدعم مباشرة', 'Chat with our support team')}</span>
          </span>
          <ArrowRight className={`w-4 h-4 text-slate-500 shrink-0 ${isRtl ? 'rotate-180' : ''}`} />
        </button>
      </div>
    </div>
  );
}
