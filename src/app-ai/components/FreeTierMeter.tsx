// Daily free allowance: two progress meters + "refills in 5h 12m".
import React, { useEffect, useState } from 'react';
import { Clock3, Image as ImageIcon, MessageSquare } from 'lucide-react';
import { FREE_TIER_IMAGE_LIMIT, FREE_TIER_MESSAGE_LIMIT, formatResetCountdown } from '../../utils/billingPricing';

/** Re-renders every `ms` so countdowns stay current. */
export function useTicker(ms = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return now;
}

const Meter: React.FC<{ icon: React.ElementType; label: string; left: number; total: number }> = ({ icon: Icon, label, left, total }) => {
  const pct = Math.max(0, Math.min(100, (left / Math.max(1, total)) * 100));
  return (
    <div className="flex-1 min-w-0">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="flex items-center gap-1.5 text-slate-400 min-w-0">
          <Icon className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{label}</span>
        </span>
        <span className="text-slate-100 font-medium tabular-nums shrink-0" dir="ltr">
          {left}/{total}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 rounded-full bg-white/[0.07] overflow-hidden">
        <div
          className={`h-full rounded-full transition-[width] duration-500 ${left === 0 ? 'bg-slate-600' : 'bg-[var(--lt-accent-500)]'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
};

export const FreeTierMeter: React.FC<{
  isRtl: boolean;
  messagesLeft: number;
  imagesLeft: number;
  resetsAt: string | null | undefined;
  compact?: boolean;
}> = ({ isRtl, messagesLeft, imagesLeft, resetsAt, compact }) => {
  const now = useTicker();
  const countdown = formatResetCountdown(resetsAt, isRtl, now);
  return (
    <div className={compact ? 'space-y-2.5' : 'space-y-3'}>
      <div className="flex gap-4">
        <Meter icon={MessageSquare} label={isRtl ? 'رسائل مجانية' : 'Free messages'} left={messagesLeft} total={FREE_TIER_MESSAGE_LIMIT} />
        <Meter icon={ImageIcon} label={isRtl ? 'صور مجانية' : 'Free images'} left={imagesLeft} total={FREE_TIER_IMAGE_LIMIT} />
      </div>
      <div className="flex items-center gap-1.5 text-xs text-slate-400">
        <Clock3 className="w-3.5 h-3.5 shrink-0" />
        <span>
          {countdown
            ? isRtl
              ? `تتجدد الحصة المجانية خلال ${countdown}`
              : `Free allowance refills in ${countdown}`
            : isRtl
              ? 'تتجدد الحصة المجانية كل 24 ساعة'
              : 'Free allowance refills every 24 hours'}
        </span>
      </div>
    </div>
  );
};
