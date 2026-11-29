// "Latshin is preparing an answer" — spinning orb, rotating status line and sweeping skeleton lines.
import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';

const STEPS = {
  chat: {
    ar: ['يقرأ سؤالك', 'يفكّر', 'يرتّب الأفكار', 'يكتب الإجابة'],
    en: ['Reading your message', 'Thinking', 'Organizing ideas', 'Writing the answer'],
  },
  research: {
    ar: ['يبحث في المصادر', 'يقرأ النتائج', 'يتحقق من المعلومات', 'يكتب الإجابة'],
    en: ['Searching sources', 'Reading results', 'Checking the facts', 'Writing the answer'],
  },
  image: {
    ar: ['ينظر إلى الصورة', 'يحلّل التفاصيل', 'يكتب الإجابة'],
    en: ['Looking at the image', 'Analyzing details', 'Writing the answer'],
  },
};

/** Assistant mark: spinning ring while working, calm when idle. */
export const AiOrb: React.FC<{ active?: boolean }> = ({ active = true }) => (
  <span className={`lt-orb shrink-0 ${active ? '' : 'is-idle'}`} aria-hidden="true">
    <span>
      <Sparkles className="w-3.5 h-3.5" />
    </span>
  </span>
);

export const AiThinkingIndicator: React.FC<{ isRtl: boolean; mode?: keyof typeof STEPS }> = ({ isRtl, mode = 'chat' }) => {
  const steps = STEPS[mode][isRtl ? 'ar' : 'en'];
  const [i, setI] = useState(0);

  useEffect(() => {
    setI(0);
    // advance quickly at first, then settle on the last step
    const id = window.setInterval(() => setI((n) => Math.min(n + 1, steps.length - 1)), 2200);
    return () => window.clearInterval(id);
  }, [mode, isRtl, steps.length]);

  return (
    <div className="w-full px-1 pt-1 pb-2 space-y-3" role="status" aria-live="polite">
      <div key={`${mode}-${i}`} className="lt-status-in text-[13px] font-medium">
        <span className="lt-shimmer-text">{steps[i]}…</span>
      </div>
      <div className="space-y-2.5" aria-hidden="true">
        <div className="lt-skeleton-line" style={{ width: '92%', animationDelay: '0ms, 0ms' }} />
        <div className="lt-skeleton-line" style={{ width: '78%', animationDelay: '90ms, 150ms' }} />
        <div className="lt-skeleton-line" style={{ width: '56%', animationDelay: '180ms, 300ms' }} />
      </div>
    </div>
  );
};
