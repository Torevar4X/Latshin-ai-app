import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Share2,
  Copy,
  Check,
  Download,
  FileText,
  FileCode2,
  FileType,
  Braces,
  Sparkles,
  CheckSquare,
  Square,
  MessageSquare,
  RefreshCw,
  LayoutTemplate,
} from 'lucide-react';
import { Conversation, Message } from '../../types';
import {
  ConversationExportBundle,
  ExportFormat,
  ExportTemplate,
  exportConversations,
  generateConversationMarkdown,
} from '../../utils/chatExport';

interface ShareChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  conversations: Conversation[];
  activeConvId: string;
  getMessagesForConv: (convId: string) => Message[];
  isRtl?: boolean;
  onNotify?: (msg: string) => void;
}

const TEMPLATE_OPTIONS: Array<{
  id: ExportTemplate;
  nameEn: string;
  nameAr: string;
  shortEn: string;
  shortAr: string;
  swatch: string;
}> = [
  {
    id: 'executive',
    nameEn: 'Executive',
    nameAr: 'احترافي',
    shortEn: 'Navy banner & shaded cards',
    shortAr: 'ترويسة داكنة وبطاقات',
    swatch: 'from-slate-900 via-blue-600 to-emerald-500',
  },
  {
    id: 'academic',
    nameEn: 'Academic',
    nameAr: 'أكاديمي',
    shortEn: 'Warm paper study brief',
    shortAr: 'ملخص دراسة منظم',
    swatch: 'from-slate-800 via-teal-600 to-amber-500',
  },
  {
    id: 'minimal',
    nameEn: 'Minimal',
    nameAr: 'مبسط',
    shortEn: 'Clean monochrome log',
    shortAr: 'سجل أحادي اللون',
    swatch: 'from-zinc-800 via-zinc-500 to-zinc-300',
  },
];

const FORMAT_OPTIONS: Array<{
  id: ExportFormat;
  ext: string;
  labelEn: string;
  labelAr: string;
  templated?: boolean;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'pdf', ext: '.pdf', labelEn: 'PDF File', labelAr: 'ملف PDF', templated: true, icon: FileText },
  { id: 'docx', ext: '.docx', labelEn: 'Word (.docx)', labelAr: 'وورد (.docx)', templated: true, icon: FileType },
  { id: 'md', ext: '.md', labelEn: 'Markdown', labelAr: 'ماركداون', icon: FileCode2 },
  { id: 'html', ext: '.html', labelEn: 'HTML Page', labelAr: 'صفحة ويب', templated: true, icon: LayoutTemplate },
  { id: 'txt', ext: '.txt', labelEn: 'Plain Text', labelAr: 'نص عادي', icon: FileText },
  { id: 'rtf', ext: '.rtf', labelEn: 'Rich Text', labelAr: 'منسق RTF', icon: FileText },
  { id: 'json', ext: '.json', labelEn: 'JSON Data', labelAr: 'بيانات JSON', icon: Braces },
  { id: 'custom', ext: '.*', labelEn: 'Custom Type', labelAr: 'صيغة مخصصة', icon: Sparkles },
];

export const ShareChatModal: React.FC<ShareChatModalProps> = ({
  isOpen,
  onClose,
  conversations,
  activeConvId,
  getMessagesForConv,
  isRtl = false,
  onNotify,
}) => {
  const [selectedConvIds, setSelectedConvIds] = useState<string[]>([activeConvId]);
  const [selectedFormat, setSelectedFormat] = useState<ExportFormat>('pdf');
  const [selectedTemplate, setSelectedTemplate] = useState<ExportTemplate>('executive');
  const [customExtension, setCustomExtension] = useState<string>('md');
  const [includeTimestamps, setIncludeTimestamps] = useState<boolean>(true);
  const [copiedMarkdown, setCopiedMarkdown] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setSelectedConvIds(activeConvId ? [activeConvId] : conversations[0]?.id ? [conversations[0].id] : []);
      setCopiedMarkdown(false);
    }
  }, [isOpen, activeConvId, conversations]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const selectedBundles = useMemo<ConversationExportBundle[]>(() => {
    return conversations
      .filter((c) => selectedConvIds.includes(c.id))
      .map((conversation) => ({
        conversation,
        messages: getMessagesForConv(conversation.id),
      }));
  }, [conversations, selectedConvIds, getMessagesForConv]);

  const generatedMarkdown = useMemo(() => {
    return generateConversationMarkdown(selectedBundles, {
      includeTimestamps,
      includeMetadataHeader: true,
      isRtl,
    });
  }, [selectedBundles, includeTimestamps, isRtl]);

  if (!isOpen) return null;

  const toggleConv = (convId: string) => {
    setSelectedConvIds((prev) => {
      if (prev.includes(convId)) {
        if (prev.length === 1) return prev;
        return prev.filter((id) => id !== convId);
      }
      return [...prev, convId];
    });
  };

  const selectOnlyCurrent = () => {
    if (activeConvId) setSelectedConvIds([activeConvId]);
  };

  const selectAllChats = () => {
    setSelectedConvIds(conversations.map((c) => c.id));
  };

  const handleCopyMarkdown = async () => {
    if (!generatedMarkdown) return;
    try {
      await navigator.clipboard.writeText(generatedMarkdown);
      setCopiedMarkdown(true);
      onNotify?.(isRtl ? 'تم نسخ نص الماركداون بنجاح' : 'Markdown copied to clipboard');
      setTimeout(() => setCopiedMarkdown(false), 2000);
    } catch {}
  };

  const handleExportDownload = async () => {
    if (selectedBundles.length === 0 || isExporting) return;
    setIsExporting(true);
    try {
      const res = await exportConversations({
        bundles: selectedBundles,
        format: selectedFormat,
        template: selectedTemplate,
        customExtension,
        isRtl,
      });
      if (res.success) {
        onNotify?.(
          isRtl ? `تم تصدير الملف: ${res.filename}` : `Exported: ${res.filename}`
        );
      } else {
        onNotify?.(res.error || (isRtl ? 'تعذر تصدير المحادثة' : 'Export failed'));
      }
    } finally {
      setIsExporting(false);
    }
  };

  const handleNativeShare = async () => {
    if (!generatedMarkdown) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: selectedBundles[0]?.conversation.title || 'Latshin AI Conversation',
          text: generatedMarkdown,
        });
        return;
      } catch {}
    }
    await handleCopyMarkdown();
  };

  const totalSelectedMessages = selectedBundles.reduce((acc, b) => acc + b.messages.length, 0);

  return (
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      role="dialog"
      aria-modal="true"
      aria-label={isRtl ? 'مشاركة وتصدير المحادثة' : 'Share & Export Chat'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={`absolute inset-0 bg-black/85 backdrop-blur-xl z-50 flex items-center justify-center p-2.5 animate-fade-in ${
        isRtl ? 'font-arabic' : 'font-sans'
      }`}
    >
      <div className="w-full max-h-[95%] glass-panel border border-white/20 rounded-3xl flex flex-col overflow-hidden shadow-2xl text-slate-100">
        {/* In-App Modal Header */}
        <div className="px-3.5 py-2.5 border-b border-white/10 bg-slate-950/60 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-blue-600/85 to-cyan-500/85 border border-cyan-300/35 flex items-center justify-center text-white shadow-[0_0_12px_rgba(37,99,235,0.4)] shrink-0">
              <Share2 className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">
                {isRtl ? 'مشاركة وتصدير المحادثة' : 'Share & Export Chat'}
              </div>
              <div className="text-[9.5px] text-slate-400 truncate font-mono">
                {isRtl
                  ? `${selectedBundles.length} محادثة · ${totalSelectedMessages} رسالة`
                  : `${selectedBundles.length} ${
                      selectedBundles.length === 1 ? 'chat' : 'chats'
                    } · ${totalSelectedMessages} msgs`}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 hover:bg-white/10 rounded-xl text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
            title={isRtl ? 'إغلاق' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable In-App Body */}
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {/* 1. Select Chat(s) */}
          <section className="space-y-1.5">
            <div className="flex items-center justify-between gap-1.5">
              <label className="text-[11px] font-semibold text-white flex items-center gap-1">
                <MessageSquare className="w-3 h-3 text-cyan-400 shrink-0" />
                <span>{isRtl ? 'اختر المحادثة' : 'Select Chat(s)'}</span>
              </label>

              <div className="flex items-center gap-1 text-[9.5px]">
                <button
                  type="button"
                  onClick={selectOnlyCurrent}
                  className={`px-2 py-0.5 rounded-lg border transition-colors cursor-pointer ${
                    selectedConvIds.length === 1 && selectedConvIds[0] === activeConvId
                      ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-200 font-semibold'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
                  }`}
                >
                  {isRtl ? 'الحالية' : 'Current'}
                </button>
                <button
                  type="button"
                  onClick={selectAllChats}
                  className={`px-2 py-0.5 rounded-lg border transition-colors cursor-pointer ${
                    selectedConvIds.length === conversations.length && conversations.length > 1
                      ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-200 font-semibold'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
                  }`}
                >
                  {isRtl ? `الكل (${conversations.length})` : `All (${conversations.length})`}
                </button>
              </div>
            </div>

            <div className="max-h-28 overflow-y-auto rounded-2xl border border-white/10 bg-slate-950/55 divide-y divide-white/[0.06]">
              {conversations.map((conv) => {
                const checked = selectedConvIds.includes(conv.id);
                const isCurrent = conv.id === activeConvId;
                const count = getMessagesForConv(conv.id).length;

                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => toggleConv(conv.id)}
                    className={`w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-start transition-colors cursor-pointer ${
                      checked ? 'bg-blue-500/15' : 'hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {checked ? (
                        <CheckSquare className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      ) : (
                        <Square className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      )}
                      <span className="text-[11px] font-medium text-white truncate">
                        {conv.title || 'Untitled Chat'}
                      </span>
                      {isCurrent && (
                        <span className="px-1 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/35 text-[8.5px] font-mono text-emerald-300 shrink-0">
                          {isRtl ? 'الحالية' : 'Now'}
                        </span>
                      )}
                    </div>
                    <span className="text-[9.5px] font-mono text-slate-400 tabular-nums shrink-0">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Conversation Template (PDF / Word / HTML) */}
          <section className="space-y-1.5">
            <label className="text-[11px] font-semibold text-white flex items-center gap-1">
              <LayoutTemplate className="w-3 h-3 text-emerald-400 shrink-0" />
              <span>{isRtl ? 'قالب التصميم (PDF / Word)' : 'Template (PDF / Word)'}</span>
            </label>

            <div className="grid grid-cols-3 gap-1.5">
              {TEMPLATE_OPTIONS.map((tpl) => {
                const active = selectedTemplate === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setSelectedTemplate(tpl.id)}
                    className={`p-2 rounded-xl border text-start transition-all cursor-pointer space-y-1 ${
                      active
                        ? 'bg-emerald-500/15 border-emerald-400/50 shadow-[0_0_12px_rgba(16,185,129,0.2)]'
                        : 'bg-white/[0.04] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className={`h-1.5 w-full rounded-full bg-gradient-to-r ${tpl.swatch}`} />
                    <div className="text-[10.5px] font-bold text-white truncate">
                      {isRtl ? tpl.nameAr : tpl.nameEn}
                    </div>
                    <div className="text-[9px] text-slate-400 leading-tight line-clamp-2">
                      {isRtl ? tpl.shortAr : tpl.shortEn}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. File Type */}
          <section className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] font-semibold text-white flex items-center gap-1">
                <FileText className="w-3 h-3 text-blue-400 shrink-0" />
                <span>{isRtl ? 'نوع الملف' : 'Export File Type'}</span>
              </label>
              <label className="flex items-center gap-1 text-[9.5px] text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeTimestamps}
                  onChange={(e) => setIncludeTimestamps(e.target.checked)}
                  className="rounded accent-cyan-400"
                />
                <span>{isRtl ? 'التوقيت' : 'Timestamps'}</span>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {FORMAT_OPTIONS.map((fmt) => {
                const Icon = fmt.icon;
                const active = selectedFormat === fmt.id;
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setSelectedFormat(fmt.id)}
                    className={`px-2.5 py-1.5 rounded-xl border text-start transition-all cursor-pointer flex items-center gap-2 ${
                      active
                        ? 'bg-blue-500/20 border-blue-400/55 text-white shadow-[0_0_12px_rgba(59,130,246,0.22)]'
                        : 'bg-white/[0.04] border-white/10 text-slate-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-cyan-300' : 'text-slate-400'}`} />
                    <div className="min-w-0 flex-1">
                      <div className="text-[10.5px] font-semibold truncate">
                        {isRtl ? fmt.labelAr : fmt.labelEn}
                      </div>
                      <div className="text-[9px] font-mono text-slate-400">
                        {fmt.ext}
                        {fmt.templated ? (isRtl ? ' · بقالب' : ' · Template') : ''}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedFormat === 'custom' && (
              <div className="flex items-center gap-2 pt-0.5">
                <span className="text-[10px] text-slate-300 shrink-0">
                  {isRtl ? 'الامتداد:' : 'Extension:'}
                </span>
                <input
                  type="text"
                  value={customExtension}
                  onChange={(e) => setCustomExtension(e.target.value)}
                  placeholder="md, csv, yaml, tex..."
                  className="flex-1 glass-input rounded-xl px-2.5 py-1 text-[11px] font-mono text-white focus:outline-none"
                />
              </div>
            )}
          </section>

          {/* 4. Generated Markdown Preview */}
          <section className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] font-semibold text-white flex items-center gap-1">
                <FileCode2 className="w-3 h-3 text-cyan-400 shrink-0" />
                <span>{isRtl ? 'نص Markdown المُنشأ' : 'Markdown Preview'}</span>
              </label>
              <button
                type="button"
                onClick={handleCopyMarkdown}
                className="px-2 py-0.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.15] border border-white/15 text-[10px] font-medium text-cyan-200 flex items-center gap-1 transition-colors cursor-pointer"
              >
                {copiedMarkdown ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-400" />
                    <span className="text-emerald-300">{isRtl ? 'تم النسخ' : 'Copied'}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>{isRtl ? 'نسخ' : 'Copy MD'}</span>
                  </>
                )}
              </button>
            </div>

            <pre
              dir="auto"
              className="w-full max-h-28 overflow-auto rounded-xl border border-white/15 bg-black/55 p-2.5 text-[10px] font-mono text-slate-200 leading-relaxed whitespace-pre-wrap"
            >
              {generatedMarkdown || (isRtl ? 'اختر محادثة...' : 'Select a chat to preview Markdown...')}
            </pre>
          </section>
        </div>

        {/* Sticky In-App Footer */}
        <div className="px-3 py-2.5 border-t border-white/10 bg-slate-950/75 flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleNativeShare}
            className="px-3 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.15] border border-white/15 text-[11px] font-semibold text-slate-100 flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
          >
            <Share2 className="w-3.5 h-3.5 text-cyan-300" />
            <span>{isRtl ? 'مشاركة' : 'Share'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportDownload}
            disabled={selectedBundles.length === 0 || isExporting}
            className="flex-1 py-2 px-3 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 disabled:opacity-50 text-white text-[11.5px] font-bold flex items-center justify-center gap-1.5 shadow-[0_0_16px_rgba(37,99,235,0.4)] transition-all cursor-pointer"
          >
            {isExporting ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>
              {isExporting
                ? isRtl
                  ? 'جاري التجهيز...'
                  : 'Exporting...'
                : isRtl
                ? `تصدير ${selectedFormat === 'custom' ? `.${customExtension || 'txt'}` : `.${selectedFormat}`}`
                : `Export ${selectedFormat === 'custom' ? `.${customExtension || 'txt'}` : selectedFormat.toUpperCase()}`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
