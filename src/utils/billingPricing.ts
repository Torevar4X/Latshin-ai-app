import { CreditPack } from '../types';

export const FREE_TIER_MESSAGE_LIMIT = 30;
export const FREE_TIER_IMAGE_LIMIT = 3;
export const FREE_TIER_VIDEO_LIMIT = 0;
/** The free allowance refills on a rolling 24-hour window (server: refresh_free_allowance). */
export const FREE_TIER_RESET_HOURS = 24;

/** "5h 12m" / "5 س 12 د" until `iso`; null when unknown or already due. */
export function formatResetCountdown(iso: string | null | undefined, isRtl: boolean, now = Date.now()): string | null {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - now;
  if (!Number.isFinite(ms)) return null;
  if (ms <= 0) return isRtl ? 'قريباً' : 'any moment';
  const totalMin = Math.ceil(ms / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (isRtl) return h > 0 ? `${h} س ${m} د` : `${m} د`;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/** Usage-based rates in USD cents */
export const IMAGE_COST_CENTS = 5; // $0.05 per image
export const VIDEO_COST_PER_SECOND_CENTS = 7; // $0.07 per second of video

export const DEFAULT_PROMO_BONUS_CENTS = 500; // $5.00 bonus credits

export const CREDIT_TOPUP_PACKS: CreditPack[] = [
  {
    id: 'pack-5',
    name: 'Starter Credits',
    name_ar: 'رصيد البداية',
    amount_cents: 500,
    credits_cents: 500,
    description: '~100 images or ~71s of video',
    description_ar: 'حوالي 100 صورة أو 71 ثانية فيديو',
  },
  {
    id: 'pack-10',
    name: 'Creator Credits',
    name_ar: 'رصيد المبدعين',
    amount_cents: 1000,
    credits_cents: 1000,
    badge: 'MOST POPULAR',
    badge_ar: 'الأكثر طلباً',
    description: '~200 images or ~142s of video',
    description_ar: 'حوالي 200 صورة أو 142 ثانية فيديو',
  },
  {
    id: 'pack-25',
    name: 'Studio Credits',
    name_ar: 'رصيد الاستوديو',
    amount_cents: 2500,
    credits_cents: 2500,
    badge: 'BEST FOR VIDEO',
    badge_ar: 'الأفضل للفيديو',
    description: '~500 images or ~357s of video',
    description_ar: 'حوالي 500 صورة أو 357 ثانية فيديو',
  },
];

export function formatUsdCents(cents: number): string {
  const safeCents = Math.max(0, Math.round(cents));
  return `$${(safeCents / 100).toFixed(2)}`;
}

export function calculateVideoCostCents(durationSec: number): number {
  const safeSec = Math.max(1, Math.round(durationSec));
  return safeSec * VIDEO_COST_PER_SECOND_CENTS;
}
