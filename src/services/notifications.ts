// In-app notifications published from Web Admin → Notifications (served by /api/me/notifications).
import { useCallback, useEffect, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { backendUrl } from './higgsfieldApiService';
import { isNativeAndroidRuntime } from '../utils/nativeAndroid';

export type AppNotificationKind = 'update' | 'announcement' | 'offer' | 'maintenance' | 'feature' | 'general';

export interface AppNotification {
  id: string;
  kind: AppNotificationKind;
  title_ar: string;
  title_en: string;
  body_ar: string;
  body_en: string;
  cta_label_ar: string | null;
  cta_label_en: string | null;
  cta_url: string | null;
  image_url: string | null;
  priority: 'normal' | 'important';
  platform: 'all' | 'android' | 'web';
  below_build: number | null;
  meta: Record<string, any>;
  publish_at: string | null;
  expires_at: string | null;
  is_pinned: boolean;
  is_read: boolean;
}

let cachedBuild: number | null | undefined;
/** Android versionCode of the installed app (null on web). */
async function appBuild(): Promise<number | null> {
  if (cachedBuild !== undefined) return cachedBuild;
  cachedBuild = null;
  if (isNativeAndroidRuntime()) {
    try {
      const info = await CapApp.getInfo();
      const n = Number(info.build);
      cachedBuild = Number.isFinite(n) && n > 0 ? n : null;
    } catch {
      cachedBuild = null;
    }
  }
  return cachedBuild;
}

async function clientParams() {
  return { platform: isNativeAndroidRuntime() ? 'android' : 'web', build: await appBuild() };
}

/** Opens an external link without window.open (not allowed in the WebView). */
export async function openExternalUrl(url: string): Promise<void> {
  if (isNativeAndroidRuntime()) {
    await Browser.open({ url });
    return;
  }
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function useAppNotifications(enabled: boolean) {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loaded, setLoaded] = useState(false);
  const inflight = useRef(false);

  const refresh = useCallback(async () => {
    if (!enabled || inflight.current) return;
    inflight.current = true;
    try {
      const { platform, build } = await clientParams();
      const qs = new URLSearchParams({ platform });
      if (build) qs.set('build', String(build));
      const res = await fetch(backendUrl(`/api/me/notifications?${qs}`));
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data?.notifications)) setItems(data.notifications);
      }
    } catch {
      // offline: keep what we have
    } finally {
      inflight.current = false;
      setLoaded(true);
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setItems([]);
      return;
    }
    void refresh();
    const id = window.setInterval(() => void refresh(), 3 * 60_000);
    const onVisible = () => document.visibilityState === 'visible' && void refresh();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled, refresh]);

  const markRead = useCallback(async (ids: string[]) => {
    const unread = ids.filter(Boolean);
    if (!unread.length) return;
    setItems((prev) => prev.map((n) => (unread.includes(n.id) ? { ...n, is_read: true } : n)));
    try {
      await fetch(backendUrl('/api/me/notifications-read'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: unread }),
      });
    } catch {
      // retried implicitly next time the user opens it
    }
  }, []);

  const markAllRead = useCallback(() => {
    void markRead(items.filter((n) => !n.is_read).map((n) => n.id));
  }, [items, markRead]);

  return {
    notifications: items,
    notificationsLoaded: loaded,
    unreadCount: items.filter((n) => !n.is_read).length,
    refreshNotifications: refresh,
    markNotificationsRead: markRead,
    markAllNotificationsRead: markAllRead,
  };
}
