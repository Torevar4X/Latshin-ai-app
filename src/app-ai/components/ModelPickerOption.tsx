// One row in the Images / Video model pickers: name, description, price and any offer.
import React from 'react';
import { Check, Tag } from 'lucide-react';
import { formatModelPrice, type AppModel } from '../../services/modelCatalog';

export const OfferBadge: React.FC<{ model: AppModel; isRtl: boolean; compact?: boolean }> = ({ model, isRtl, compact }) => {
  if (!model.offer) return null;
  const label = (isRtl ? model.offer.label_ar : model.offer.label_en) || (isRtl ? 'عرض' : 'Offer');
  return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[11px] font-semibold whitespace-nowrap">
      <Tag className="w-3 h-3" />
      <span dir="ltr">−{model.offer.percent}%</span>
      {!compact && <span>{label}</span>}
    </span>
  );
};

export const ModelPrice: React.FC<{ model: AppModel; isRtl: boolean }> = ({ model, isRtl }) => {
  const unit = model.unit === 'image' ? (isRtl ? 'للصورة' : '/ image') : isRtl ? 'للثانية' : '/ sec';
  return (
    <span className="inline-flex items-baseline gap-1.5 text-[11px] tabular-nums whitespace-nowrap">
      {model.offer && (
        <span className="line-through text-[#80868b]" dir="ltr">
          {formatModelPrice(model.price_cents)}
        </span>
      )}
      <span className={model.offer ? 'text-emerald-300 font-semibold' : 'text-[#c4c7c5]'} dir="ltr">
        {formatModelPrice(model.effective_cents)}
      </span>
      <span className="text-[#9aa0a6]">{unit}</span>
    </span>
  );
};

/** Days/hours left on an offer, or null. */
function endsIn(iso: string | null, isRtl: boolean): string | null {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return null;
  const h = Math.ceil(ms / 3600000);
  if (h < 48) return isRtl ? `ينتهي خلال ${h} ساعة` : `ends in ${h}h`;
  const d = Math.ceil(h / 24);
  return isRtl ? `ينتهي خلال ${d} أيام` : `ends in ${d} days`;
}

export const ModelPickerOption: React.FC<{ model: AppModel; selected: boolean; isRtl: boolean; onSelect: () => void }> = ({ model, selected, isRtl, onSelect }) => {
  const name = (isRtl ? model.name_ar : model.name) || model.name;
  const desc = isRtl ? model.description_ar || model.description_en : model.description_en || model.description_ar;
  const ends = model.offer ? endsIn(model.offer.ends_at, isRtl) : null;
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`w-full text-start px-3 py-2 rounded-xl transition-colors flex items-start justify-between gap-3 cursor-pointer ${
        selected ? 'bg-[#2c2e33] text-white' : 'text-[#c4c7c5] hover:bg-white/[0.05]'
      } ${model.offer ? 'ring-1 ring-emerald-400/25' : ''}`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[13px] font-semibold">{name}</span>
          <OfferBadge model={model} isRtl={isRtl} />
        </div>
        {desc && <div className="text-[11px] text-[#9aa0a6] mt-0.5">{desc}</div>}
        <div className="mt-1 flex flex-wrap items-center gap-x-2">
          <ModelPrice model={model} isRtl={isRtl} />
          {ends && <span className="text-[11px] text-emerald-300/80">{ends}</span>}
        </div>
      </div>
      {selected && <Check className="w-3.5 h-3.5 text-[var(--lt-accent-300)] mt-1 shrink-0" />}
    </button>
  );
};
