import React, { useState } from 'react';
import {
  CreditCard, Wallet, Landmark, Coins, Ticket, Smartphone,
  Plus, Check, X, Pencil, Trash2, ArrowUp, ArrowDown, Star,
  ShieldCheck, Receipt, Clock, DollarSign, Upload, Image as ImageIcon, QrCode
} from 'lucide-react';
import { PaymentMethod, PaymentMethodCategory, PaymentTransaction } from '../../types';
import {
  PAYMENT_LOGO_PRESETS,
  resizePaymentLogoFile,
  resizePaymentQrCodeFile,
} from '../../utils/paymentLogoHelper';

interface PaymentMethodsManagerProps {
  paymentMethods: PaymentMethod[];
  setPaymentMethods: React.Dispatch<React.SetStateAction<PaymentMethod[]>>;
  paymentTransactions: PaymentTransaction[];
  onAddAudit: (
    action: string,
    entityTable: string,
    entityId?: string,
    beforeState?: any,
    afterState?: any
  ) => void;
  onShowToast: (msg: string) => void;
}

const CATEGORY_OPTIONS: { value: PaymentMethodCategory; label: string }[] = [
  { value: 'card', label: 'Credit / Debit Card' },
  { value: 'local_wallet', label: 'Mobile Wallet (ZainCash / QiCard / FastPay / Scan Barcode)' },
  { value: 'digital_wallet', label: 'Express Digital Wallet (Apple Pay / PayPal)' },
  { value: 'bank_transfer', label: 'Bank Wire / IBAN Transfer' },
  { value: 'crypto', label: 'Cryptocurrency (USDT / USDC)' },
  { value: 'voucher', label: 'Promo / Gift Voucher' },
];

const getCategoryIcon = (category: PaymentMethodCategory) => {
  switch (category) {
    case 'card':
      return CreditCard;
    case 'local_wallet':
      return Smartphone;
    case 'digital_wallet':
      return Wallet;
    case 'bank_transfer':
      return Landmark;
    case 'crypto':
      return Coins;
    case 'voucher':
      return Ticket;
    default:
      return CreditCard;
  }
};

const getCategoryBadgeStyle = (category: PaymentMethodCategory) => {
  switch (category) {
    case 'card':
      return 'bg-blue-500/15 text-blue-300 border-blue-400/30';
    case 'local_wallet':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30';
    case 'digital_wallet':
      return 'bg-indigo-500/15 text-indigo-300 border-indigo-400/30';
    case 'bank_transfer':
      return 'bg-amber-500/15 text-amber-300 border-amber-400/30';
    case 'crypto':
      return 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30';
    case 'voucher':
      return 'bg-purple-500/15 text-purple-300 border-purple-400/30';
    default:
      return 'bg-slate-500/15 text-slate-300 border-slate-400/30';
  }
};

export const PaymentMethodsManager: React.FC<PaymentMethodsManagerProps> = ({
  paymentMethods,
  setPaymentMethods,
  paymentTransactions,
  onAddAudit,
  onShowToast,
}) => {
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Add Form State
  const [newName, setNewName] = useState('');
  const [newNameAr, setNewNameAr] = useState('');
  const [newCategory, setNewCategory] = useState<PaymentMethodCategory>('local_wallet');
  const [newProvider, setNewProvider] = useState('');
  const [newFee, setNewFee] = useState('0% fee');
  const [newProcessing, setNewProcessing] = useState('Instant');
  const [newHandle, setNewHandle] = useState('');
  const [newInstructions, setNewInstructions] = useState('');
  const [newInstructionsAr, setNewInstructionsAr] = useState('');
  const [newRequiresRef, setNewRequiresRef] = useState(true);
  const [newSupportsBarcode, setNewSupportsBarcode] = useState(false);
  const [newEnabled, setNewEnabled] = useState(true);
  const [newLogoUrl, setNewLogoUrl] = useState('');
  const [newQrCodeUrl, setNewQrCodeUrl] = useState('');

  // Edit Form State
  const [editDraft, setEditDraft] = useState<PaymentMethod | null>(null);
  const [failedLogoIds, setFailedLogoIds] = useState<Record<string, boolean>>({});

  const handleLogoFileUpload = async (
    file: File | undefined,
    onApply: (dataUrl: string) => void
  ) => {
    if (!file) return;
    try {
      const dataUrl = await resizePaymentLogoFile(file);
      onApply(dataUrl);
      onShowToast('Payment logo uploaded and resized');
    } catch {
      onShowToast('Could not load image file. Try PNG, JPG, SVG, or WebP.');
    }
  };

  const handleQrFileUpload = async (
    file: File | undefined,
    onApply: (dataUrl: string) => void
  ) => {
    if (!file) return;
    try {
      const dataUrl = await resizePaymentQrCodeFile(file);
      onApply(dataUrl);
      onShowToast('Payment QR code image uploaded');
    } catch {
      onShowToast('Could not load QR image. Try PNG, JPG, SVG, or WebP.');
    }
  };

  const sortedMethods = [...paymentMethods].sort((a, b) => a.sort_order - b.sort_order);
  const enabledCount = paymentMethods.filter((m) => m.is_enabled).length;
  const defaultMethod = paymentMethods.find((m) => m.is_default && m.is_enabled) || paymentMethods.find((m) => m.is_enabled);
  const totalProcessedCents = paymentTransactions.reduce((sum, t) => sum + (t.amount_cents || 0), 0);

  const handleToggleEnabled = (id: string) => {
    const target = paymentMethods.find((m) => m.id === id);
    if (!target) return;
    const nextEnabled = !target.is_enabled;

    setPaymentMethods((prev) => {
      const updated = prev.map((m) => {
        if (m.id === id) {
          return {
            ...m,
            is_enabled: nextEnabled,
            is_default: nextEnabled ? m.is_default : false,
          };
        }
        return m;
      });
      // Ensure an enabled method becomes default if the default was disabled
      if (!updated.some((m) => m.is_default && m.is_enabled)) {
        const firstEnabled = updated.find((m) => m.is_enabled);
        if (firstEnabled) {
          return updated.map((m) => (m.id === firstEnabled.id ? { ...m, is_default: true } : m));
        }
      }
      return updated;
    });

    onAddAudit(
      'PAYMENT_METHOD_TOGGLED',
      'payment_methods',
      id,
      { is_enabled: target.is_enabled },
      { name: target.name, is_enabled: nextEnabled }
    );
    onShowToast(`${target.name} ${nextEnabled ? 'enabled' : 'disabled'} in mobile checkout`);
  };

  const handleSetDefault = (id: string) => {
    const target = paymentMethods.find((m) => m.id === id);
    if (!target) return;

    setPaymentMethods((prev) =>
      prev.map((m) => ({
        ...m,
        is_default: m.id === id,
        is_enabled: m.id === id ? true : m.is_enabled,
      }))
    );

    onAddAudit('PAYMENT_METHOD_SET_DEFAULT', 'payment_methods', id, null, { name: target.name });
    onShowToast(`${target.name} set as default payment method`);
  };

  const handleMoveOrder = (id: string, direction: 'up' | 'down') => {
    const idx = sortedMethods.findIndex((m) => m.id === id);
    if (idx === -1) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= sortedMethods.length) return;

    const current = sortedMethods[idx];
    const neighbor = sortedMethods[swapIdx];

    setPaymentMethods((prev) =>
      prev.map((m) => {
        if (m.id === current.id) return { ...m, sort_order: neighbor.sort_order };
        if (m.id === neighbor.id) return { ...m, sort_order: current.sort_order };
        return m;
      })
    );
    onAddAudit('PAYMENT_METHOD_REORDERED', 'payment_methods', id, null, {
      name: current.name,
      direction,
    });
  };

  const handleDeleteMethod = (id: string) => {
    const target = paymentMethods.find((m) => m.id === id);
    if (!target) return;

    setPaymentMethods((prev) => {
      const remaining = prev.filter((m) => m.id !== id);
      if (target.is_default && remaining.length > 0) {
        const nextDefault = remaining.find((m) => m.is_enabled) || remaining[0];
        return remaining.map((m) =>
          m.id === nextDefault.id ? { ...m, is_default: true } : m
        );
      }
      return remaining;
    });

    if (editingId === id) {
      setEditingId(null);
      setEditDraft(null);
    }

    onAddAudit('PAYMENT_METHOD_DELETED', 'payment_methods', id, { name: target.name }, null);
    onShowToast(`Removed payment method: ${target.name}`);
  };

  const handleCreateMethod = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    const maxOrder = paymentMethods.reduce((max, m) => Math.max(max, m.sort_order), 0);
    const created: PaymentMethod = {
      id: `pm-custom-${Date.now()}`,
      name: newName.trim(),
      name_ar: newNameAr.trim() || newName.trim(),
      category: newCategory,
      provider_label: newProvider.trim() || 'Custom Gateway',
      logo_url: newLogoUrl.trim() || undefined,
      qr_code_url: newQrCodeUrl.trim() || undefined,
      is_enabled: newEnabled,
      is_default: paymentMethods.every((m) => !m.is_default) && newEnabled,
      fee_label: newFee.trim() || '0% fee',
      processing_time: newProcessing.trim() || 'Instant',
      account_handle: newHandle.trim() || undefined,
      instructions:
        newInstructions.trim() ||
        'Follow the payment details above and confirm to credit your wallet balance.',
      instructions_ar:
        newInstructionsAr.trim() ||
        newInstructions.trim() ||
        'اتبع تفاصيل الدفع أعلاه وأكد العملية لإضافة الرصيد إلى محفظتك فوراً.',
      requires_reference: newRequiresRef,
      supports_barcode:
        (newCategory === 'card' || newCategory === 'local_wallet' || newCategory === 'digital_wallet')
          ? newSupportsBarcode || Boolean(newQrCodeUrl.trim())
          : false,
      sort_order: maxOrder + 1,
    };

    setPaymentMethods((prev) => [...prev, created]);
    onAddAudit('PAYMENT_METHOD_CREATED', 'payment_methods', created.id, null, {
      name: created.name,
      category: created.category,
      is_enabled: created.is_enabled,
      has_logo: Boolean(created.logo_url),
      has_qr_code: Boolean(created.qr_code_url),
      supports_barcode: Boolean(created.supports_barcode),
    });
    onShowToast(`Added new payment method: ${created.name}`);

    setNewName('');
    setNewNameAr('');
    setNewProvider('');
    setNewFee('0% fee');
    setNewProcessing('Instant');
    setNewHandle('');
    setNewInstructions('');
    setNewInstructionsAr('');
    setNewLogoUrl('');
    setNewQrCodeUrl('');
    setNewRequiresRef(true);
    setNewSupportsBarcode(false);
    setNewEnabled(true);
    setShowAddForm(false);
  };

  const startEdit = (method: PaymentMethod) => {
    setEditingId(method.id);
    setEditDraft({ ...method });
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editDraft || !editDraft.name.trim()) return;

    const cleanedQrUrl = editDraft.qr_code_url?.trim() || '';
    const cleanedDraft: PaymentMethod = {
      ...editDraft,
      logo_url: editDraft.logo_url?.trim() || '',
      qr_code_url: cleanedQrUrl,
      supports_barcode: editDraft.supports_barcode || Boolean(cleanedQrUrl),
    };

    setPaymentMethods((prev) =>
      prev.map((m) => (m.id === cleanedDraft.id ? cleanedDraft : m))
    );
    setFailedLogoIds((prev) => {
      const next = { ...prev };
      delete next[cleanedDraft.id];
      return next;
    });
    onAddAudit('PAYMENT_METHOD_UPDATED', 'payment_methods', cleanedDraft.id, null, {
      name: cleanedDraft.name,
      account_handle: cleanedDraft.account_handle,
      category: cleanedDraft.category,
      has_logo: Boolean(cleanedDraft.logo_url),
      has_qr_code: Boolean(cleanedDraft.qr_code_url),
    });
    onShowToast(`Updated payment method: ${cleanedDraft.name}`);
    setEditingId(null);
    setEditDraft(null);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg font-bold text-white tracking-tight">
              Payment Methods &amp; Checkout Control
            </h2>
            <span className="text-[10px] font-mono bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 px-2 py-0.5 rounded-full flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              LIVE MOBILE SYNC
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Enable, disable, reorder, edit account handles, or add custom ways to pay shown in the mobile app checkout
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="px-3.5 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-semibold rounded-xl shadow-sm flex items-center gap-1.5 transition-all cursor-pointer shrink-0"
        >
          {showAddForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{showAddForm ? 'Close Form' : 'Add Payment Method'}</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card glass-card-hover rounded-2xl p-4.5 border border-white/10">
          <div className="text-slate-400 text-xs flex justify-between items-center">
            <span>Active Ways to Pay</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-white mt-2 tabular-nums">
            {enabledCount} / {paymentMethods.length}
          </div>
          <div className="text-[10px] text-slate-400 mt-1">Visible in mobile checkout</div>
        </div>

        <div className="glass-card glass-card-hover rounded-2xl p-4.5 border border-white/10">
          <div className="text-slate-400 text-xs flex justify-between items-center">
            <span>Default Method</span>
            <Star className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-sm font-bold text-white mt-2.5 truncate">
            {defaultMethod?.name || 'None Enabled'}
          </div>
          <div className="text-[10px] text-slate-400 mt-1 font-mono truncate">
            {defaultMethod?.provider_label || 'Enable a method below'}
          </div>
        </div>

        <div className="glass-card glass-card-hover rounded-2xl p-4.5 border border-white/10">
          <div className="text-slate-400 text-xs flex justify-between items-center">
            <span>Mobile Checkouts</span>
            <Receipt className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-white mt-2 tabular-nums">
            {paymentTransactions.length}
          </div>
          <div className="text-[10px] text-slate-400 mt-1">Completed credit top-ups</div>
        </div>

        <div className="glass-card glass-card-hover rounded-2xl p-4.5 border border-white/10">
          <div className="text-slate-400 text-xs flex justify-between items-center">
            <span>Checkout Volume</span>
            <DollarSign className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-emerald-400 mt-2 tabular-nums">
            ${(totalProcessedCents / 100).toFixed(2)}
          </div>
          <div className="text-[10px] text-slate-400 mt-1">Across enabled gateways</div>
        </div>
      </div>

      {/* Add New Payment Method Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateMethod}
          className="glass-card rounded-2xl border border-blue-500/30 bg-blue-950/10 p-5 space-y-4 animate-fade-in"
        >
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
            <span className="text-xs font-bold text-white">Create Custom Payment Method</span>
            <span className="text-[10px] font-mono text-blue-300">Immediately available on mobile</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="text-[11px] text-slate-300 block mb-1">Method Name (English) *</label>
              <input
                type="text"
                required
                placeholder="e.g. AsiaHawala / Al-Rafidain"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full glass-input rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>

            <div>
              <label className="text-[11px] text-slate-300 block mb-1">Method Name (Arabic)</label>
              <input
                type="text"
                dir="rtl"
                placeholder="مثال: آسيا حوالة / الرافدين"
                value={newNameAr}
                onChange={(e) => setNewNameAr(e.target.value)}
                className="w-full glass-input rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>

            <div>
              <label className="text-[11px] text-slate-300 block mb-1">Payment Category</label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as PaymentMethodCategory)}
                className="w-full glass-input rounded-xl px-3 py-2 text-xs text-slate-200"
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-slate-900 text-white">
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="text-[11px] text-slate-300 block mb-1">Provider Badge</label>
              <input
                type="text"
                placeholder="e.g. Verified Gateway"
                value={newProvider}
                onChange={(e) => setNewProvider(e.target.value)}
                className="w-full glass-input rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>

            <div>
              <label className="text-[11px] text-slate-300 block mb-1">Fee Label</label>
              <input
                type="text"
                placeholder="0% fee"
                value={newFee}
                onChange={(e) => setNewFee(e.target.value)}
                className="w-full glass-input rounded-xl px-3 py-2 text-xs text-white font-mono"
              />
            </div>

            <div>
              <label className="text-[11px] text-slate-300 block mb-1">Processing Time</label>
              <input
                type="text"
                placeholder="Instant / 1-5 mins"
                value={newProcessing}
                onChange={(e) => setNewProcessing(e.target.value)}
                className="w-full glass-input rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>

            <div>
              <label className="text-[11px] text-slate-300 block mb-1">Wallet / IBAN / Account Handle</label>
              <input
                type="text"
                placeholder="Number, IBAN, email, or address"
                value={newHandle}
                onChange={(e) => setNewHandle(e.target.value)}
                className="w-full glass-input rounded-xl px-3 py-2 text-xs text-white font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-slate-300 block mb-1">Checkout Instructions (English)</label>
              <input
                type="text"
                placeholder="Instructions shown to user during checkout..."
                value={newInstructions}
                onChange={(e) => setNewInstructions(e.target.value)}
                className="w-full glass-input rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>

            <div>
              <label className="text-[11px] text-slate-300 block mb-1">Checkout Instructions (Arabic)</label>
              <input
                type="text"
                dir="rtl"
                placeholder="تعليمات الدفع التي تظهر للمستخدم..."
                value={newInstructionsAr}
                onChange={(e) => setNewInstructionsAr(e.target.value)}
                className="w-full glass-input rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>
          </div>

          {/* Payment Logo Picker / Upload / URL */}
          <div className="rounded-xl bg-black/30 border border-white/10 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-cyan-400" />
                <span>Payment Method Logo (shown in Web Admin &amp; Mobile App)</span>
              </label>
              {newLogoUrl && (
                <button
                  type="button"
                  onClick={() => setNewLogoUrl('')}
                  className="text-[10px] text-rose-300 hover:text-rose-200 cursor-pointer"
                >
                  Clear Logo
                </button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="w-12 h-9 rounded-lg bg-slate-900 border border-white/15 flex items-center justify-center overflow-hidden shrink-0">
                {newLogoUrl ? (
                  <img src={newLogoUrl} alt="Logo preview" className="w-full h-full object-contain p-1" />
                ) : (
                  <ImageIcon className="w-4 h-4 text-slate-500" />
                )}
              </div>
              <input
                type="text"
                placeholder="Paste Logo Image URL (https://...) or upload an image file"
                value={newLogoUrl}
                onChange={(e) => setNewLogoUrl(e.target.value)}
                className="flex-1 glass-input rounded-xl px-3 py-2 text-xs text-white font-mono"
              />
              <label className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-medium text-white flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors">
                <Upload className="w-3.5 h-3.5 text-blue-400" />
                <span>Upload Logo</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    handleLogoFileUpload(file, (url) => setNewLogoUrl(url));
                    e.target.value = '';
                  }}
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[10px] text-slate-400 mr-1">Quick Presets:</span>
              {PAYMENT_LOGO_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setNewLogoUrl(preset.dataUrl)}
                  className={`flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[10px] transition-all cursor-pointer ${
                    newLogoUrl === preset.dataUrl
                      ? 'bg-blue-600/25 border-blue-400/60 text-white'
                      : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-300'
                  }`}
                >
                  <img src={preset.dataUrl} alt={preset.label} className="w-5 h-3.5 rounded-sm object-contain" />
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Payment QR Code Image (Mobile Card / Wallet QR) */}
          <div className="rounded-xl bg-black/30 border border-cyan-500/25 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-cyan-200 flex items-center gap-1.5">
                <QrCode className="w-3.5 h-3.5 text-cyan-400" />
                <span>Payment QR Code Image (for Mobile Card / Wallet QR Checkout)</span>
              </label>
              {newQrCodeUrl && (
                <button
                  type="button"
                  onClick={() => setNewQrCodeUrl('')}
                  className="text-[10px] text-rose-300 hover:text-rose-200 cursor-pointer"
                >
                  Clear QR Code
                </button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="w-14 h-14 rounded-xl bg-white border border-white/20 flex items-center justify-center overflow-hidden shrink-0 p-1">
                {newQrCodeUrl ? (
                  <img src={newQrCodeUrl} alt="QR Code preview" className="w-full h-full object-contain" />
                ) : (
                  <QrCode className="w-6 h-6 text-slate-400" />
                )}
              </div>
              <input
                type="text"
                placeholder="Paste QR Code Image URL (https://...) or upload your QR image"
                value={newQrCodeUrl}
                onChange={(e) => setNewQrCodeUrl(e.target.value)}
                className="flex-1 glass-input rounded-xl px-3 py-2 text-xs text-white font-mono"
              />
              <label className="px-3 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-xs font-medium text-cyan-100 flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors">
                <Upload className="w-3.5 h-3.5 text-cyan-300" />
                <span>Upload QR Code</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    handleQrFileUpload(file, (url) => {
                      setNewQrCodeUrl(url);
                      setNewSupportsBarcode(true);
                    });
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <div className="flex flex-wrap items-center gap-5">
              <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newRequiresRef}
                  onChange={(e) => setNewRequiresRef(e.target.checked)}
                  className="rounded border-white/20 bg-slate-900 text-blue-500"
                />
                <span>Require transfer reference / code from user</span>
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newEnabled}
                  onChange={(e) => setNewEnabled(e.target.checked)}
                  className="rounded border-white/20 bg-slate-900 text-emerald-500"
                />
                <span>Enable immediately</span>
              </label>

              {(newCategory === 'card' || newCategory === 'local_wallet' || newCategory === 'digital_wallet') && (
                <label className="flex items-center gap-2 text-xs text-cyan-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newSupportsBarcode}
                    onChange={(e) => setNewSupportsBarcode(e.target.checked)}
                    className="rounded border-white/20 bg-slate-900 text-cyan-500"
                  />
                  <span>Enable QR Code / Scan Barcode checkout</span>
                </label>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-slate-300 text-xs rounded-lg transition-all cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-semibold rounded-lg shadow-sm transition-all cursor-pointer"
              >
                Save Payment Method
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Payment Methods List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-white">Configured Ways to Pay (Checkout Order)</span>
          <span className="text-[11px] text-slate-400 font-mono">
            Mobile app displays enabled methods in this exact order
          </span>
        </div>

        {sortedMethods.length === 0 ? (
          <div className="glass-card rounded-2xl border border-white/10 p-8 text-center text-xs text-slate-400">
            No payment methods configured yet. Click &ldquo;Add Payment Method&rdquo; above to add one.
          </div>
        ) : (
          sortedMethods.map((method, idx) => {
            const Icon = getCategoryIcon(method.category);
            const isEditing = editingId === method.id && editDraft;

            return (
              <div
                key={method.id}
                className={`glass-card rounded-2xl border p-4 transition-all ${
                  method.is_enabled
                    ? method.is_default
                      ? 'border-blue-400/45 bg-blue-950/15'
                      : 'border-white/10'
                    : 'border-white/5 opacity-65 bg-black/30'
                }`}
              >
                {isEditing ? (
                  <form onSubmit={handleSaveEdit} className="space-y-3">
                    <div className="flex items-center justify-between border-b border-white/10 pb-2">
                      <span className="text-xs font-bold text-blue-300">Editing: {method.name}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setEditDraft(null);
                        }}
                        className="text-slate-400 hover:text-white"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-1">Name (EN)</label>
                        <input
                          type="text"
                          required
                          value={editDraft.name}
                          onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                          className="w-full glass-input rounded-xl px-3 py-1.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-1">Name (AR)</label>
                        <input
                          type="text"
                          dir="rtl"
                          value={editDraft.name_ar}
                          onChange={(e) => setEditDraft({ ...editDraft, name_ar: e.target.value })}
                          className="w-full glass-input rounded-xl px-3 py-1.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-1">Category</label>
                        <select
                          value={editDraft.category}
                          onChange={(e) =>
                            setEditDraft({
                              ...editDraft,
                              category: e.target.value as PaymentMethodCategory,
                            })
                          }
                          className="w-full glass-input rounded-xl px-3 py-1.5 text-xs text-slate-200"
                        >
                          {CATEGORY_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value} className="bg-slate-900 text-white">
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-1">Provider Label</label>
                        <input
                          type="text"
                          value={editDraft.provider_label}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, provider_label: e.target.value })
                          }
                          className="w-full glass-input rounded-xl px-3 py-1.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-1">Fee Label</label>
                        <input
                          type="text"
                          value={editDraft.fee_label || ''}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, fee_label: e.target.value })
                          }
                          className="w-full glass-input rounded-xl px-3 py-1.5 text-xs text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-1">Processing Time</label>
                        <input
                          type="text"
                          value={editDraft.processing_time}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, processing_time: e.target.value })
                          }
                          className="w-full glass-input rounded-xl px-3 py-1.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-1">Account / Wallet / IBAN</label>
                        <input
                          type="text"
                          value={editDraft.account_handle || ''}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, account_handle: e.target.value })
                          }
                          className="w-full glass-input rounded-xl px-3 py-1.5 text-xs text-white font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-1">Instructions (EN)</label>
                        <input
                          type="text"
                          value={editDraft.instructions}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, instructions: e.target.value })
                          }
                          className="w-full glass-input rounded-xl px-3 py-1.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-1">Instructions (AR)</label>
                        <input
                          type="text"
                          dir="rtl"
                          value={editDraft.instructions_ar}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, instructions_ar: e.target.value })
                          }
                          className="w-full glass-input rounded-xl px-3 py-1.5 text-xs text-white"
                        />
                      </div>
                    </div>

                    {/* Edit Logo Controls */}
                    <div className="rounded-xl bg-black/30 border border-white/10 p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-[10px] font-semibold text-slate-300 flex items-center gap-1.5">
                          <ImageIcon className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Payment Logo (URL, File Upload, or Preset)</span>
                        </label>
                        {editDraft.logo_url && (
                          <button
                            type="button"
                            onClick={() => setEditDraft({ ...editDraft, logo_url: '' })}
                            className="text-[10px] text-rose-300 hover:text-rose-200 cursor-pointer"
                          >
                            Remove Logo
                          </button>
                        )}
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <div className="w-11 h-8 rounded-lg bg-slate-900 border border-white/15 flex items-center justify-center overflow-hidden shrink-0">
                          {editDraft.logo_url ? (
                            <img
                              src={editDraft.logo_url}
                              alt="Logo preview"
                              className="w-full h-full object-contain p-0.5"
                            />
                          ) : (
                            <Icon className="w-4 h-4 text-slate-400" />
                          )}
                        </div>
                        <input
                          type="text"
                          placeholder="Paste Logo URL or upload file..."
                          value={editDraft.logo_url || ''}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, logo_url: e.target.value })
                          }
                          className="flex-1 glass-input rounded-xl px-3 py-1.5 text-xs text-white font-mono"
                        />
                        <label className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-medium text-white flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors">
                          <Upload className="w-3.5 h-3.5 text-blue-400" />
                          <span>Upload</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              handleLogoFileUpload(file, (url) =>
                                setEditDraft((prev) => (prev ? { ...prev, logo_url: url } : prev))
                              );
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {PAYMENT_LOGO_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() =>
                              setEditDraft({ ...editDraft, logo_url: preset.dataUrl })
                            }
                            className={`flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] transition-all cursor-pointer ${
                              editDraft.logo_url === preset.dataUrl
                                ? 'bg-blue-600/25 border-blue-400/60 text-white'
                                : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-300'
                            }`}
                          >
                            <img
                              src={preset.dataUrl}
                              alt={preset.label}
                              className="w-4 h-3 rounded-sm object-contain"
                            />
                            <span>{preset.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Edit Payment QR Code (Mobile Card / Wallet QR) */}
                    <div className="rounded-xl bg-black/30 border border-cyan-500/25 p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-[10px] font-semibold text-cyan-200 flex items-center gap-1.5">
                          <QrCode className="w-3.5 h-3.5 text-cyan-400" />
                          <span>Payment QR Code (shown at Mobile Card / Wallet checkout)</span>
                        </label>
                        {editDraft.qr_code_url && (
                          <button
                            type="button"
                            onClick={() => setEditDraft({ ...editDraft, qr_code_url: '' })}
                            className="text-[10px] text-rose-300 hover:text-rose-200 cursor-pointer"
                          >
                            Remove QR
                          </button>
                        )}
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                        <div className="w-14 h-14 rounded-xl bg-white border border-white/20 flex items-center justify-center overflow-hidden shrink-0 p-1">
                          {editDraft.qr_code_url ? (
                            <img
                              src={editDraft.qr_code_url}
                              alt="QR Code preview"
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <QrCode className="w-6 h-6 text-slate-400" />
                          )}
                        </div>
                        <input
                          type="text"
                          placeholder="Paste QR Code Image URL or click Upload QR..."
                          value={editDraft.qr_code_url || ''}
                          onChange={(e) =>
                            setEditDraft({ ...editDraft, qr_code_url: e.target.value })
                          }
                          className="flex-1 glass-input rounded-xl px-3 py-1.5 text-xs text-white font-mono"
                        />
                        <label className="px-3 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-xs font-medium text-cyan-100 flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition-colors">
                          <Upload className="w-3.5 h-3.5 text-cyan-300" />
                          <span>Upload QR</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              handleQrFileUpload(file, (url) =>
                                setEditDraft((prev) =>
                                  prev ? { ...prev, qr_code_url: url, supports_barcode: true } : prev
                                )
                              );
                              e.target.value = '';
                            }}
                          />
                        </label>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex flex-wrap items-center gap-4">
                        <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editDraft.requires_reference}
                            onChange={(e) =>
                              setEditDraft({ ...editDraft, requires_reference: e.target.checked })
                            }
                            className="rounded border-white/20 bg-slate-900 text-blue-500"
                          />
                          <span>Require transfer reference / voucher code</span>
                        </label>

                        {(editDraft.category === 'card' ||
                          editDraft.category === 'local_wallet' ||
                          editDraft.category === 'digital_wallet') && (
                          <label className="flex items-center gap-2 text-xs text-cyan-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(editDraft.supports_barcode)}
                              onChange={(e) =>
                                setEditDraft({ ...editDraft, supports_barcode: e.target.checked })
                              }
                              className="rounded border-white/20 bg-slate-900 text-cyan-500"
                            />
                            <span>Enable QR Code / Scan Barcode checkout</span>
                          </label>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setEditDraft(null);
                          }}
                          className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-slate-300 text-xs rounded-lg cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold rounded-lg flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Save Changes</span>
                        </button>
                      </div>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    {/* Method Details */}
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="w-12 h-10 rounded-xl bg-white/[0.06] border border-white/15 flex items-center justify-center shrink-0 text-blue-300 overflow-hidden">
                        {method.logo_url && !failedLogoIds[method.id] ? (
                          <img
                            src={method.logo_url}
                            alt={method.name}
                            onError={() =>
                              setFailedLogoIds((prev) => ({ ...prev, [method.id]: true }))
                            }
                            className="w-full h-full object-contain p-1"
                          />
                        ) : (
                          <Icon className="w-5 h-5" />
                        )}
                      </div>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-white">{method.name}</span>
                          <span className="text-xs text-slate-400">· {method.name_ar}</span>
                          {method.is_default && (
                            <span className="text-[10px] font-mono bg-amber-500/20 border border-amber-400/40 text-amber-300 px-2 py-0.5 rounded-full flex items-center gap-1">
                              <Star className="w-2.5 h-2.5 fill-amber-300" />
                              DEFAULT
                            </span>
                          )}
                          <span
                            className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${getCategoryBadgeStyle(
                              method.category
                            )}`}
                          >
                            {method.provider_label}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                          {method.account_handle && (
                            <span className="font-mono text-slate-200 bg-black/35 border border-white/10 px-2 py-0.5 rounded-md">
                              {method.account_handle}
                            </span>
                          )}
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3 text-cyan-400" />
                            {method.processing_time}
                          </span>
                          {method.fee_label && (
                            <span className="text-emerald-300 font-mono">{method.fee_label}</span>
                          )}
                          {method.requires_reference && (
                            <span className="text-amber-300/90 font-mono">Requires Ref/Code</span>
                          )}
                          {method.qr_code_url ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-mono bg-cyan-500/15 border border-cyan-400/35 text-cyan-200 px-2 py-0.5 rounded-md">
                              <QrCode className="w-3 h-3 text-cyan-300" />
                              QR Code Attached
                            </span>
                          ) : (method.supports_barcode || method.id === 'pm-mobile-card-qr') && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-mono bg-slate-800 border border-white/10 text-slate-300 px-2 py-0.5 rounded-md">
                              <QrCode className="w-3 h-3 text-slate-400" />
                              QR Ready (Upload via Edit)
                            </span>
                          )}
                        </div>

                        <p className="text-[11px] text-slate-400 leading-relaxed">
                          {method.instructions}
                        </p>
                      </div>
                      {method.qr_code_url && (
                        <div className="w-11 h-11 rounded-lg bg-white p-1 border border-cyan-400/40 shrink-0 hidden sm:flex items-center justify-center">
                          <img
                            src={method.qr_code_url}
                            alt={`${method.name} QR`}
                            className="w-full h-full object-contain"
                          />
                        </div>
                      )}
                    </div>

                    {/* Controls */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {/* Reorder */}
                      <div className="flex items-center bg-black/30 border border-white/10 rounded-lg overflow-hidden">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveOrder(method.id, 'up')}
                          className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                          title="Move Up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === sortedMethods.length - 1}
                          onClick={() => handleMoveOrder(method.id, 'down')}
                          className="p-1.5 text-slate-400 hover:text-white hover:bg-white/10 disabled:opacity-30 cursor-pointer border-l border-white/10"
                          title="Move Down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Set Default */}
                      <button
                        type="button"
                        onClick={() => handleSetDefault(method.id)}
                        disabled={method.is_default}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border flex items-center gap-1 transition-all cursor-pointer ${
                          method.is_default
                            ? 'bg-amber-500/15 border-amber-400/40 text-amber-300 cursor-default'
                            : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-300'
                        }`}
                        title="Set as Default Checkout Option"
                      >
                        <Star className={`w-3 h-3 ${method.is_default ? 'fill-amber-300' : ''}`} />
                        <span>{method.is_default ? 'Default' : 'Set Default'}</span>
                      </button>

                      {/* Edit */}
                      <button
                        type="button"
                        onClick={() => startEdit(method)}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
                        title="Edit Method Details"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      {/* Delete */}
                      <button
                        type="button"
                        onClick={() => handleDeleteMethod(method.id)}
                        className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 border border-rose-500/25 text-rose-300 transition-colors cursor-pointer"
                        title="Delete Payment Method"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>

                      {/* Enable / Disable Toggle */}
                      <button
                        type="button"
                        onClick={() => handleToggleEnabled(method.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold font-mono transition-all cursor-pointer ${
                          method.is_enabled
                            ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 shadow-[0_0_10px_rgba(16,185,129,0.25)]'
                            : 'bg-white/5 border border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        {method.is_enabled ? 'ENABLED' : 'DISABLED'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Recent Checkout Transactions */}
      <div className="glass-card rounded-2xl border border-white/10 overflow-hidden">
        <div className="p-4 border-b border-white/10 flex items-center justify-between bg-white/[0.02]">
          <div>
            <div className="text-xs font-bold text-white">Recent Mobile Credit Top-Up Checkouts</div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              Live log of wallet credit top-ups completed from the mobile app
            </div>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            {paymentTransactions.length} records
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-300">
            <thead className="bg-white/[0.04] text-slate-400 text-[11px] font-mono border-b border-white/10">
              <tr>
                <th className="py-2.5 px-4">User</th>
                <th className="py-2.5 px-4">Credit Pack</th>
                <th className="py-2.5 px-4">Way to Pay</th>
                <th className="py-2.5 px-4">Amount</th>
                <th className="py-2.5 px-4">Reference</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 font-mono text-[11px]">
              {paymentTransactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-500 font-sans">
                    No checkout transactions recorded yet.
                  </td>
                </tr>
              ) : (
                paymentTransactions.map((txn) => (
                  <tr key={txn.id} className="hover:bg-white/[0.04] transition-colors">
                    <td className="py-2.5 px-4 font-sans text-slate-200">{txn.user_email}</td>
                    <td className="py-2.5 px-4 text-white font-semibold">{txn.tier_name}</td>
                    <td className="py-2.5 px-4 font-sans text-blue-300">{txn.payment_method_name}</td>
                    <td className="py-2.5 px-4 text-emerald-300 font-bold">
                      ${(txn.amount_cents / 100).toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 text-slate-400">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span>{txn.reference_code}</span>
                        {txn.barcode_data?.format && (
                          <span className="px-1.5 py-0.2 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-400/30 text-[9px]">
                            {txn.barcode_data.format}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                        {txn.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right text-slate-400">
                      {new Date(txn.created_at).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
