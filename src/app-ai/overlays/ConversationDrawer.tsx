import React, { useEffect, useMemo, useState } from 'react';
import { Check, MessageSquare, MoreHorizontal, Pencil, Pin, PinOff, Plus, Search, Trash2, Wallet, X } from 'lucide-react';
import type { Conversation } from '../../types';
import { formatUsdCents } from '../../utils/billingPricing';
import { soundFx } from '../../utils/audioEffects';
import { useMobileApp } from '../MobileAppContext';

type GroupId = 'pinned' | 'today' | 'yesterday' | 'week' | 'month' | 'older';

const GROUP_LABEL: Record<GroupId, [string, string]> = {
  pinned: ['المثبتة', 'Pinned'],
  today: ['اليوم', 'Today'],
  yesterday: ['أمس', 'Yesterday'],
  week: ['آخر 7 أيام', 'Previous 7 days'],
  month: ['آخر 30 يوماً', 'Previous 30 days'],
  older: ['أقدم', 'Older'],
};

function groupOf(conv: Conversation, now: Date): GroupId {
  if (conv.is_pinned) return 'pinned';
  const t = new Date(conv.updated_at || conv.created_at);
  if (Number.isNaN(t.getTime())) return 'older';
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const day = 86400000;
  if (t.getTime() >= startOfToday) return 'today';
  if (t.getTime() >= startOfToday - day) return 'yesterday';
  if (t.getTime() >= startOfToday - 7 * day) return 'week';
  if (t.getTime() >= startOfToday - 30 * day) return 'month';
  return 'older';
}

function shortTime(iso: string, isRtl: boolean, now: Date): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const sameDay = d.toDateString() === now.toDateString();
  const locale = isRtl ? 'ar' : 'en';
  if (sameDay) return d.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
  const sameYear = d.getFullYear() === now.getFullYear();
  return d.toLocaleDateString(locale, sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
}

/** First line of the last message, stripped of markdown noise. */
function previewOf(text: string | undefined): string {
  if (!text) return '';
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[#*_>`~\[\]()!|-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90);
}

export function ConversationDrawer() {
  const {
    activeConvId,
    conversations,
    creditBalanceCents,
    deletingConvId,
    editingConvId,
    editingTitleText,
    freeImagesRemaining,
    freeMessagesRemaining,
    getMessagesForConv,
    isDrawerOpen,
    isRtl,
    onCreateConversation,
    onDeleteConversation,
    onTogglePinConversation,
    onUpdateConversationTitle,
    setActiveConvId,
    setDeletingConvId,
    setEditingConvId,
    setEditingTitleText,
    setInputMessage,
    setIsDrawerOpen,
    setLocalVideoMessages,
    setShowSubscriptionModal,
    showToast,
  } = useMobileApp();

  const [query, setQuery] = useState('');
  const [menuFor, setMenuFor] = useState<string | null>(null);

  useEffect(() => {
    if (!isDrawerOpen) {
      setQuery('');
      setMenuFor(null);
    }
  }, [isDrawerOpen]);

  const t = (ar: string, en: string) => (isRtl ? ar : en);

  const rows = useMemo(() => {
    if (!isDrawerOpen) return [];
    const now = new Date();
    const q = query.trim().toLowerCase();
    return conversations
      .map((conv) => {
        const msgs = getMessagesForConv(conv.id);
        const last = [...msgs].reverse().find((m) => m.role !== 'system');
        const lastText =
          last?.media_type === 'image'
            ? t('🖼 صورة', '🖼 Image')
            : last?.media_type === 'video'
              ? t('🎬 فيديو', '🎬 Video')
              : previewOf(last?.content);
        return {
          conv,
          group: groupOf(conv, now),
          preview: lastText,
          when: shortTime(conv.updated_at || conv.created_at, isRtl, now),
          count: msgs.length,
          haystack: `${conv.title} ${msgs.map((m) => m.content).join(' ')}`.toLowerCase(),
        };
      })
      .filter((r) => !q || r.haystack.includes(q))
      .sort((a, b) => {
        if (Boolean(a.conv.is_pinned) !== Boolean(b.conv.is_pinned)) return a.conv.is_pinned ? -1 : 1;
        return new Date(b.conv.updated_at || b.conv.created_at).getTime() - new Date(a.conv.updated_at || a.conv.created_at).getTime();
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDrawerOpen, conversations, query, isRtl, getMessagesForConv]);

  if (!isDrawerOpen) return null;

  const close = () => setIsDrawerOpen(false);

  const createChat = () => {
    const defaultTitle = t('محادثة جديدة', 'New chat');
    let newId = `conv-${Date.now()}`;
    if (onCreateConversation) newId = onCreateConversation(defaultTitle);
    setActiveConvId(newId);
    setInputMessage('');
    close();
    soundFx.playReceive();
  };

  const saveTitle = (convId: string) => {
    if (editingTitleText.trim() && onUpdateConversationTitle) {
      onUpdateConversationTitle(convId, editingTitleText.trim());
      showToast(t('تم تحديث عنوان المحادثة', 'Chat renamed'));
    }
    setEditingConvId(null);
  };

  const deleteChat = (convId: string) => {
    if (onDeleteConversation) {
      const nextActiveId = onDeleteConversation(convId);
      if (convId === activeConvId) setActiveConvId(nextActiveId);
    }
    setLocalVideoMessages((prev) => {
      const next = { ...prev };
      delete next[convId];
      return next;
    });
    setDeletingConvId(null);
    soundFx.playTabSwitch();
    showToast(t('تم حذف المحادثة', 'Chat deleted'));
  };

  const groups = (Object.keys(GROUP_LABEL) as GroupId[])
    .map((g) => ({ id: g, items: rows.filter((r) => r.group === g) }))
    .filter((g) => g.items.length > 0);

  return (
    <div className="absolute inset-0 z-40 flex" role="dialog" aria-modal="true" aria-label={t('سجل المحادثات', 'Chat history')}>
      <aside
        className={`lt-drawer-in relative w-[86%] max-w-[330px] h-full flex flex-col bg-[var(--lt-bg)] border-e border-[var(--lt-border)] ${isRtl ? 'font-arabic' : ''}`}
      >
        {/* Header */}
        <div className="px-4 pt-4 pb-3 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-[17px] font-semibold text-slate-50">{t('المحادثات', 'Chats')}</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {conversations.length} {t('محادثة', conversations.length === 1 ? 'conversation' : 'conversations')}
              </p>
            </div>
            <button onClick={close} className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.06]" aria-label={t('إغلاق', 'Close')}>
              <X className="w-5 h-5" />
            </button>
          </div>

          <button
            onClick={createChat}
            className="w-full h-11 rounded-2xl bg-[var(--lt-accent-600)] hover:bg-[var(--lt-accent-500)] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {t('محادثة جديدة', 'New chat')}
          </button>

          <label className="relative block">
            <Search className="w-4 h-4 text-slate-500 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('ابحث في المحادثات…', 'Search chats…')}
              dir="auto"
              className="w-full h-10 rounded-xl bg-[var(--lt-surface)] border border-[var(--lt-border)] ps-9 pe-3 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-[var(--lt-accent-500)]"
            />
          </label>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto px-2 pb-3" onClick={() => setMenuFor(null)}>
          {groups.length === 0 ? (
            <div className="flex flex-col items-center text-center px-6 py-14">
              <MessageSquare className="w-7 h-7 text-slate-600 mb-3" />
              <div className="text-sm font-medium text-slate-300">{query ? t('لا توجد نتائج', 'No matching chats') : t('لا توجد محادثات بعد', 'No chats yet')}</div>
              <div className="text-xs text-slate-500 mt-1">{query ? t('جرّب كلمة أخرى.', 'Try a different word.') : t('ابدأ محادثة جديدة للبدء.', 'Start a new chat to begin.')}</div>
            </div>
          ) : (
            groups.map((g) => (
              <section key={g.id} className="mb-2">
                <h3 className="px-3 pt-3 pb-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  {g.id === 'pinned' && <Pin className="w-3 h-3" />}
                  {GROUP_LABEL[g.id][isRtl ? 0 : 1]}
                </h3>
                <ul className="space-y-0.5">
                  {g.items.map(({ conv, preview, when, count }) => {
                    const isActive = conv.id === activeConvId;
                    const isEditing = editingConvId === conv.id;
                    const isConfirmingDelete = deletingConvId === conv.id;
                    const isMenuOpen = menuFor === conv.id;
                    const isPinned = Boolean(conv.is_pinned);

                    if (isEditing) {
                      return (
                        <li key={conv.id} className="rounded-xl bg-[var(--lt-surface-2)] p-2 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="text"
                            dir="auto"
                            value={editingTitleText}
                            onChange={(e) => setEditingTitleText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') saveTitle(conv.id);
                              else if (e.key === 'Escape') setEditingConvId(null);
                            }}
                            autoFocus
                            maxLength={80}
                            className="flex-1 min-w-0 h-9 rounded-lg bg-[var(--lt-bg)] border border-[var(--lt-accent-500)] px-2.5 text-sm text-white focus:outline-none"
                            placeholder={t('عنوان المحادثة', 'Chat title')}
                          />
                          <button type="button" onClick={() => saveTitle(conv.id)} className="w-9 h-9 rounded-lg bg-[var(--lt-accent-600)] text-white flex items-center justify-center shrink-0" aria-label={t('حفظ', 'Save')}>
                            <Check className="w-4 h-4" />
                          </button>
                          <button type="button" onClick={() => setEditingConvId(null)} className="w-9 h-9 rounded-lg bg-white/[0.06] text-slate-300 flex items-center justify-center shrink-0" aria-label={t('إلغاء', 'Cancel')}>
                            <X className="w-4 h-4" />
                          </button>
                        </li>
                      );
                    }

                    if (isConfirmingDelete) {
                      return (
                        <li key={conv.id} className="rounded-xl bg-rose-500/[0.08] border border-rose-400/20 p-3 space-y-2.5" onClick={(e) => e.stopPropagation()}>
                          <div className="text-sm text-slate-100 truncate" dir="auto">{conv.title}</div>
                          <div className="text-xs text-rose-200/80">{t('سيتم حذف هذه المحادثة نهائياً.', 'This chat will be deleted permanently.')}</div>
                          <div className="flex gap-2">
                            <button type="button" onClick={() => deleteChat(conv.id)} className="flex-1 h-9 rounded-lg bg-rose-500/80 hover:bg-rose-500 text-white text-[13px] font-semibold">
                              {t('حذف', 'Delete')}
                            </button>
                            <button type="button" onClick={() => setDeletingConvId(null)} className="flex-1 h-9 rounded-lg bg-white/[0.07] hover:bg-white/10 text-slate-200 text-[13px]">
                              {t('إلغاء', 'Cancel')}
                            </button>
                          </div>
                        </li>
                      );
                    }

                    return (
                      <li key={conv.id} className="relative">
                        <div
                          className={`group relative flex items-stretch rounded-xl transition-colors ${
                            isActive ? 'bg-[var(--lt-surface-2)]' : 'hover:bg-white/[0.03]'
                          }`}
                        >
                          {isActive && <span className="absolute start-0 top-2.5 bottom-2.5 w-[3px] rounded-full bg-[var(--lt-accent-500)]" />}
                          <button
                            type="button"
                            onClick={() => {
                              setActiveConvId(conv.id);
                              setDeletingConvId(null);
                              close();
                            }}
                            className="flex-1 min-w-0 text-start ps-3.5 pe-1 py-2.5 cursor-pointer"
                            aria-current={isActive ? 'true' : undefined}
                          >
                            <div className="flex items-center gap-2">
                              <span dir="auto" className={`flex-1 truncate text-[14px] ${isActive ? 'text-white font-semibold' : 'text-slate-200 font-medium'}`}>
                                {conv.title}
                              </span>
                              <span className="text-[11px] text-slate-500 shrink-0 tabular-nums">{when}</span>
                            </div>
                            <div dir="auto" className="mt-0.5 text-xs text-slate-500 truncate">
                              {preview || (count === 0 ? t('لا توجد رسائل بعد', 'No messages yet') : '…')}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setMenuFor(isMenuOpen ? null : conv.id);
                            }}
                            className={`w-9 shrink-0 flex items-center justify-center rounded-e-xl text-slate-500 hover:text-slate-200 ${isMenuOpen ? 'text-slate-100' : ''}`}
                            aria-label={t('خيارات المحادثة', 'Chat options')}
                            aria-expanded={isMenuOpen}
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>
                        </div>

                        {isMenuOpen && (
                          <div
                            className="lt-pop-in mx-2 mt-1 mb-1.5 grid grid-cols-3 gap-1 rounded-xl bg-[var(--lt-surface)] border border-[var(--lt-border)] p-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                onTogglePinConversation?.(conv.id);
                                setMenuFor(null);
                                soundFx.playTabSwitch();
                                showToast(isPinned ? t('تم إلغاء التثبيت', 'Unpinned') : t('تم التثبيت في الأعلى', 'Pinned to top'));
                              }}
                              className="h-12 rounded-lg hover:bg-white/[0.06] text-slate-200 flex flex-col items-center justify-center gap-1 text-[11px]"
                            >
                              {isPinned ? <PinOff className="w-4 h-4" /> : <Pin className="w-4 h-4" />}
                              {isPinned ? t('إلغاء التثبيت', 'Unpin') : t('تثبيت', 'Pin')}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMenuFor(null);
                                setDeletingConvId(null);
                                setEditingConvId(conv.id);
                                setEditingTitleText(conv.title);
                              }}
                              className="h-12 rounded-lg hover:bg-white/[0.06] text-slate-200 flex flex-col items-center justify-center gap-1 text-[11px]"
                            >
                              <Pencil className="w-4 h-4" />
                              {t('إعادة تسمية', 'Rename')}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMenuFor(null);
                                setEditingConvId(null);
                                setDeletingConvId(conv.id);
                              }}
                              className="h-12 rounded-lg hover:bg-rose-500/10 text-rose-300 flex flex-col items-center justify-center gap-1 text-[11px]"
                            >
                              <Trash2 className="w-4 h-4" />
                              {t('حذف', 'Delete')}
                            </button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}
        </div>

        {/* Footer: wallet */}
        <button
          type="button"
          onClick={() => {
            close();
            setShowSubscriptionModal(true);
          }}
          className="m-3 mt-0 rounded-2xl bg-[var(--lt-surface)] border border-[var(--lt-border)] hover:bg-[var(--lt-surface-2)] px-3.5 py-3 flex items-center gap-3 text-start transition-colors"
        >
          <span className="w-9 h-9 rounded-xl bg-white/[0.05] text-slate-300 flex items-center justify-center shrink-0">
            <Wallet className="w-[18px] h-[18px]" />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-semibold text-white tabular-nums" dir="ltr" style={{ textAlign: isRtl ? 'right' : 'left' }}>
              {formatUsdCents(creditBalanceCents)}
            </span>
            <span className="block text-[11px] text-slate-500 truncate">
              {t(`مجاناً اليوم: ${freeMessagesRemaining} رسالة · ${freeImagesRemaining} صور`, `Free today: ${freeMessagesRemaining} messages · ${freeImagesRemaining} images`)}
            </span>
          </span>
          <span className="text-xs font-semibold text-[var(--lt-accent-300)] shrink-0">{t('شحن', 'Top up')}</span>
        </button>
      </aside>
      <div className="flex-1 bg-black/55 lt-fade-in" onClick={close} />
    </div>
  );
}
