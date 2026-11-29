// Image / video / avatar models the admin enabled in Web Admin → Model pricing (served by /api/me/models).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { backendUrl } from './higgsfieldApiService';
import { IMAGE_COST_CENTS, VIDEO_COST_PER_SECOND_CENTS } from '../utils/billingPricing';

export type AppModelKind = 'image' | 'video' | 'avatar';

export interface AppModel {
  model_id: string;
  kind: AppModelKind;
  name: string;
  name_ar: string | null;
  description_en: string | null;
  description_ar: string | null;
  unit: 'image' | 'second';
  /** Regular price per unit, fractional US cents */
  price_cents: number;
  /** Price after any active offer */
  effective_cents: number;
  is_default: boolean;
  offer: { percent: number; label_en: string | null; label_ar: string | null; ends_at: string | null } | null;
}

/** Built-in list used until the server list arrives (matches the seeded rows). */
const FALLBACK: Record<AppModelKind, AppModel[]> = {
  image: [
    {
      model_id: 'x-ai/grok-imagine-image-2.0', kind: 'image', name: 'Grok Imagine 2.0', name_ar: 'Grok Imagine 2.0',
      description_en: 'High-quality images and edits from a reference photo', description_ar: 'صور عالية الجودة وتعديل صورة مرجعية',
      unit: 'image', price_cents: IMAGE_COST_CENTS, effective_cents: IMAGE_COST_CENTS, is_default: true, offer: null,
    },
  ],
  video: [
    {
      model_id: 'alibaba/wan-3.0', kind: 'video', name: 'Wan 3.0', name_ar: 'Wan 3.0',
      description_en: 'Text-to-video & image-to-video with audio', description_ar: 'فيديو من النص أو الصورة مع صوت مدمج',
      unit: 'second', price_cents: VIDEO_COST_PER_SECOND_CENTS, effective_cents: VIDEO_COST_PER_SECOND_CENTS, is_default: true, offer: null,
    },
  ],
  avatar: [
    {
      model_id: 'heygen/heygen-avatar-6', kind: 'avatar', name: 'Avatar', name_ar: 'أفاتار',
      description_en: 'Photo + audio lip-sync animation', description_ar: 'مزامنة الشفاه للشخصية (صورة + ملف صوتي)',
      unit: 'second', price_cents: VIDEO_COST_PER_SECOND_CENTS, effective_cents: VIDEO_COST_PER_SECOND_CENTS, is_default: true, offer: null,
    },
  ],
};

/** Whole cents charged for `units` of a model (the server rounds up the same way). */
export const chargeCents = (unitCents: number, units = 1) => Math.max(0, Math.ceil(unitCents * units - 1e-9));

/** "$0.05" / "$0.035" from fractional cents. */
export function formatModelPrice(cents: number): string {
  const d = cents / 100;
  return `$${d.toFixed(d < 0.1 && Math.round(cents * 10) % 10 !== 0 ? 3 : 2)}`;
}

export function useModelCatalog(enabled: boolean) {
  const [models, setModels] = useState<Record<AppModelKind, AppModel[]>>(FALLBACK);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      const res = await fetch(backendUrl('/api/me/models'));
      if (!res.ok) return;
      const data = await res.json();
      const m = data?.models;
      if (m && (m.image?.length || m.video?.length || m.avatar?.length)) {
        setModels({
          image: m.image?.length ? m.image : FALLBACK.image,
          video: m.video?.length ? m.video : FALLBACK.video,
          avatar: m.avatar?.length ? m.avatar : FALLBACK.avatar,
        });
      }
    } catch {
      // keep the last list
    } finally {
      setLoaded(true);
    }
  }, [enabled]);

  useEffect(() => {
    void refresh();
    if (!enabled) return;
    const id = window.setInterval(() => void refresh(), 10 * 60_000);
    const onVisible = () => document.visibilityState === 'visible' && void refresh();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled, refresh]);

  return useMemo(() => {
    const all = [...models.image, ...models.video, ...models.avatar];
    const find = (id: string) => all.find((m) => m.model_id === id);
    const defaultOf = (kind: AppModelKind) => models[kind].find((m) => m.is_default) || models[kind][0];
    return {
      models,
      loaded,
      refresh,
      find,
      defaultOf,
      isAvatarModel: (id: string) => models.avatar.some((m) => m.model_id === id) || /avatar/i.test(id),
      /** Effective price per unit for a model id, falling back to the kind's default. */
      unitCents: (id: string, kind: AppModelKind) => (find(id) || defaultOf(kind))?.effective_cents ?? (kind === 'image' ? IMAGE_COST_CENTS : VIDEO_COST_PER_SECOND_CENTS),
      hasOffers: all.some((m) => m.offer),
    };
  }, [models, loaded, refresh]);
}

export type ModelCatalog = ReturnType<typeof useModelCatalog>;
