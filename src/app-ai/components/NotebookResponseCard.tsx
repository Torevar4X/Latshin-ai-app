import React, { useMemo, useState } from 'react';
import {
  ListChecks,
  Bookmark,
  BookmarkCheck,
  ArrowUpRight,
  Check,
  Copy,
  ExternalLink,
  Play,
  Globe,
  GraduationCap,
  ShieldCheck,
  Youtube,
  BookOpen,
} from 'lucide-react';
import { ResearchSource, ResearchVideo } from '../../types';
import { MarkdownMessage, parseMarkdownBlocks } from '../../components/common/MarkdownMessage';

export interface SavedNotebookNote {
  id: string;
  title: string;
  summary: string;
  keyPoints: string[];
  createdAt: string;
  conversationId: string;
}

interface NotebookResponseCardProps {
  messageId: string;
  content: string;
  userPrompt?: string;
  isRtl: boolean;
  isLatest: boolean;
  isSaved: boolean;
  highlightQuery?: string;
  sources?: ResearchSource[];
  researchVideos?: ResearchVideo[];
  onToggleSaveNote: (note: { title: string; summary: string; keyPoints: string[] }) => void;
  onAskFollowUp: (question: string) => void;
  onImageClick?: (src: string, alt?: string) => void;
  onWatchVideo?: (video: ResearchVideo) => void;
}

function stripMarkdownForText(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\|/g, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\\\[[\s\S]*?\\\]/g, ' ')
    .replace(/\\\([\s\S]*?\\\)/g, ' ')
    .replace(/\*\*([\s\S]*?)\*\*/g, '$1')
    .replace(/__([\s\S]*?)__/g, '$1')
    .replace(/\*([\s\S]*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[(.*?)\]\((.*?)\)/g, '$1')
    .replace(/\$\$?([^$]+)\$\$?/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

const CASUAL_PROMPT_REGEX =
  /^(hi+|hey+|hello+|yo+|sup|hola|good\s+(morning|afternoon|evening)|how\s+are\s+you\??|what'?s\s+up\??|thanks?(\s+you)?|thx|ok(ay)?|cool|nice|great|bye|goodbye|مرحبا+|أهلا+|اهلا+|السلام\s+عليكم|هلا+|كيف\s+حالك\??|شكرا+|شكراً+|تمام|مع\s+السلامة)[!.\s؟?]*$/i;

const GENERIC_CLOSING_BOILERPLATE_REGEX =
  /(what can i help you with|how can i help|anything else i can help|let me know if you need|do you have any other questions|كيف يمكنني مساعدتك|هل هناك أي شيء آخر|هل لديك أي استفسار آخر|هل تود مساعدة في شيء آخر|latshin\s*(pro|ultra)|اشتراك)/i;

function analyzeAdaptiveResponse(content: string, userPrompt = '') {
  const trimmed = content.trim();
  const isSystemNotice = trimmed.startsWith('⚠️') || trimmed.startsWith('ℹ️') || trimmed.startsWith('⏳');
  const trimmedPrompt = stripMarkdownForText(userPrompt);
  const isCasualGreeting =
    CASUAL_PROMPT_REGEX.test(trimmedPrompt) ||
    (trimmedPrompt.length > 0 &&
      trimmedPrompt.split(/\s+/).length <= 2 &&
      trimmed.length < 240 &&
      !trimmed.includes('###') &&
      !trimmed.includes('```'));

  const isArabicContent = /[\u0600-\u06FF]/.test(content);
  const blocks = parseMarkdownBlocks(content);
  const hasMathBlocks = blocks.some((b) => b.type === 'math');
  const hasCodeBlocks = blocks.some((b) => b.type === 'code');

  // Extract genuine markdown list items only (never slice random prose fragments)
  const bulletPoints: string[] = [];
  for (const b of blocks) {
    if (b.type === 'list') {
      for (const item of b.items) {
        const cleaned = stripMarkdownForText(item);
        if (cleaned.length >= 16 && cleaned.length <= 240 && !bulletPoints.includes(cleaned)) {
          bulletPoints.push(cleaned);
        }
      }
    }
  }

  // Only offer optional checklist view when response is an educational/resource guide with >= 3 real points
  const showKeyPointsOption =
    !isSystemNotice && !isCasualGreeting && !hasMathBlocks && bulletPoints.length >= 3;

  const canSaveAsNote =
    !isSystemNotice && !isCasualGreeting && trimmed.length >= 220;

  // Extract ONLY a genuine closing question written by the AI itself (zero synthetic templates!)
  let closingQuestion: string | null = null;
  if (!isSystemNotice && !isCasualGreeting && !hasCodeBlocks) {
    const lines = trimmed.split('\n').map((l) => l.trim()).filter(Boolean);
    const lastLine = lines.length > 0 ? stripMarkdownForText(lines[lines.length - 1]) : '';
    if (
      lastLine &&
      (lastLine.endsWith('?') || lastLine.endsWith('؟')) &&
      lastLine.length >= 14 &&
      lastLine.length <= 120 &&
      !GENERIC_CLOSING_BOILERPLATE_REGEX.test(lastLine)
    ) {
      closingQuestion = lastLine;
    }
  }

  // Best note title from first heading or user prompt
  const firstHeadingBlock = blocks.find((b) => b.type === 'heading');
  const noteTitle =
    (firstHeadingBlock && firstHeadingBlock.type === 'heading'
      ? stripMarkdownForText(firstHeadingBlock.content).slice(0, 64)
      : '') ||
    (trimmedPrompt ? trimmedPrompt.slice(0, 60) : '') ||
    (isArabicContent ? 'ملخص من لاتشين' : 'Latshin Note');

  const cleanSpeechText = stripMarkdownForText(content).slice(0, 1800);

  return {
    isArabicContent,
    bulletPoints: bulletPoints.slice(0, 6),
    showKeyPointsOption,
    canSaveAsNote,
    closingQuestion,
    noteTitle,
    cleanSpeechText,
  };
}

export const NotebookResponseCard: React.FC<NotebookResponseCardProps> = ({
  messageId,
  content,
  userPrompt = '',
  isRtl,
  isLatest,
  isSaved,
  highlightQuery = '',
  sources = [],
  researchVideos = [],
  onToggleSaveNote,
  onAskFollowUp,
  onImageClick,
  onWatchVideo,
}) => {
  const analysis = useMemo(() => analyzeAdaptiveResponse(content, userPrompt), [content, userPrompt]);

  const [showChecklist, setShowChecklist] = useState(false);
  const [checkedPoints, setCheckedPoints] = useState<Record<number, boolean>>({});
  const [copiedPointIdx, setCopiedPointIdx] = useState<number | null>(null);
  const [showAllSources, setShowAllSources] = useState(false);

  const visibleSources = showAllSources ? sources : sources.slice(0, 3);
  const rtlActive = analysis.isArabicContent || isRtl;

  const handleSave = () => {
    onToggleSaveNote({
      title: analysis.noteTitle,
      summary: analysis.cleanSpeechText.slice(0, 220),
      keyPoints: analysis.bulletPoints,
    });
  };

  return (
    <div dir={rtlActive ? 'rtl' : 'ltr'} className="space-y-2.5 w-full">
      {/* Adaptive Natural Content View OR Optional Key-Points Checklist */}
      {!showChecklist ? (
        <MarkdownMessage
          content={content}
          isUser={false}
          highlightQuery={highlightQuery}
          onImageClick={onImageClick}
        />
      ) : (
        <div className="space-y-2">
          <div className="text-[13px] text-slate-400">
            {rtlActive
              ? 'ملخص النقاط الرئيسية من الإجابة — اضغط للتحديد أو النسخ:'
              : 'Key points from this answer — check off or copy:'}
          </div>
          <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-black/25">
            {analysis.bulletPoints.map((point, idx) => {
              const isDone = Boolean(checkedPoints[idx]);
              return (
                <div key={idx} className="p-2.5 flex items-start gap-2.5">
                  <button
                    type="button"
                    onClick={() => setCheckedPoints((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                    className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      isDone
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-300'
                        : 'bg-white/5 border-white/20 text-transparent hover:border-cyan-400/60'
                    }`}
                    title={rtlActive ? 'تحديد كمقروء' : 'Mark reviewed'}
                  >
                    <Check className="w-3 h-3" />
                  </button>
                  <p
                    className={`flex-1 text-[12px] leading-relaxed ${
                      isDone ? 'text-slate-400 line-through' : 'text-slate-100'
                    }`}
                  >
                    {point}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(point);
                      setCopiedPointIdx(idx);
                      setTimeout(() => setCopiedPointIdx(null), 1500);
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                    title={rtlActive ? 'نسخ النقطة' : 'Copy point'}
                  >
                    {copiedPointIdx === idx ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Subtle Adaptive Utility Row (only when substantive notes/points exist) */}
      {(analysis.canSaveAsNote || analysis.showKeyPointsOption) && (
        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1.5">
            {analysis.showKeyPointsOption && (
              <button
                type="button"
                onClick={() => setShowChecklist((prev) => !prev)}
                className={`px-2 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-1 border ${
                  showChecklist
                    ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40'
                    : 'bg-white/[0.04] text-slate-300 hover:text-white border-white/10 hover:bg-white/10'
                }`}
              >
                <ListChecks className="w-3 h-3 shrink-0" />
                <span>
                  {showChecklist
                    ? rtlActive
                      ? 'عرض الإجابة الكاملة'
                      : 'Show full answer'
                    : rtlActive
                    ? `ملخص النقاط (${analysis.bulletPoints.length})`
                    : `Key points (${analysis.bulletPoints.length})`}
                </span>
              </button>
            )}
          </div>

          {analysis.canSaveAsNote && (
            <button
              type="button"
              onClick={handleSave}
              className={`px-2 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-1 ${
                isSaved
                  ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                  : 'text-slate-400 hover:text-white hover:bg-white/10'
              }`}
              title={rtlActive ? 'حفظ في المفكرة' : 'Save to Study Notes'}
            >
              {isSaved ? <BookmarkCheck className="w-3 h-3" /> : <Bookmark className="w-3 h-3" />}
              <span>{isSaved ? (rtlActive ? 'محفوظ' : 'Saved') : rtlActive ? 'حفظ' : 'Save'}</span>
            </button>
          )}
        </div>
      )}

      {/* Live Verified Sources & Explanatory Videos (when retrieved for substantive queries) */}
      {(sources.length > 0 || researchVideos.length > 0) && (
        <div className="mt-2 pt-3 border-t border-white/10 space-y-3">
          {sources.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[13px] font-semibold text-emerald-300">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {rtlActive
                      ? `المصادر الموثوقة (${sources.length})`
                      : `Verified Sources (${sources.length})`}
                  </span>
                </div>
                {sources.length > 3 && (
                  <button
                    type="button"
                    onClick={() => setShowAllSources((prev) => !prev)}
                    className="text-xs text-cyan-300 hover:text-cyan-200 cursor-pointer font-medium"
                  >
                    {showAllSources
                      ? rtlActive
                        ? 'عرض أقل'
                        : 'Show less'
                      : rtlActive
                      ? `عرض الكل (${sources.length})`
                      : `Show all (${sources.length})`}
                  </button>
                )}
              </div>

              <div className="space-y-1.5">
                {visibleSources.map((src) => (
                  <a
                    key={src.id}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block p-2.5 rounded-xl bg-black/30 hover:bg-emerald-500/10 border border-white/10 hover:border-emerald-400/40 transition-colors group"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        <span className="mt-0.5 px-1.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/30 text-[11px] font-mono text-emerald-300 shrink-0 tabular-nums">
                          [{src.index}]
                        </span>
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-[13px] font-semibold text-white group-hover:text-emerald-200 leading-snug line-clamp-2">
                            {src.title}
                          </div>
                          <div className="flex items-center flex-wrap gap-1.5 text-[11px] text-slate-400">
                            <span className="inline-flex items-center gap-1 text-cyan-300/90">
                              {src.source_type === 'academic' ? (
                                <GraduationCap className="w-3 h-3 shrink-0" />
                              ) : src.source_type === 'documentation' ? (
                                <BookOpen className="w-3 h-3 shrink-0" />
                              ) : (
                                <Globe className="w-3 h-3 shrink-0" />
                              )}
                              <span className="truncate max-w-[175px]">{src.provider}</span>
                            </span>
                            {src.year && <span>· {src.year}</span>}
                            {src.trust_badge && (
                              <span className="px-1.5 py-0.2 rounded bg-white/[0.06] border border-white/10 text-slate-300">
                                {src.trust_badge}
                              </span>
                            )}
                          </div>
                          {src.snippet && (
                            <p className="text-xs text-slate-300/80 leading-relaxed line-clamp-2 pt-0.5">
                              {src.snippet}
                            </p>
                          )}
                        </div>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-300 shrink-0 mt-0.5" />
                    </div>
                  </a>
                ))}
              </div>
            </div>
          )}

          {researchVideos.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[13px] font-semibold text-rose-300">
                <Youtube className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {rtlActive
                    ? `مقاطع فيديو شارحة (${researchVideos.length})`
                    : `Explanatory Videos (${researchVideos.length})`}
                </span>
              </div>

              <div className="space-y-2">
                {researchVideos.map((vid) => (
                  <div
                    key={vid.id}
                    className="flex items-stretch gap-2.5 p-2 rounded-xl bg-black/35 border border-white/10 hover:border-rose-400/40 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onWatchVideo?.(vid)}
                      className="relative w-24 h-16 rounded-lg overflow-hidden bg-slate-900 shrink-0 cursor-pointer group border border-white/10"
                      title={rtlActive ? 'تشغيل الفيديو داخل التطبيق' : 'Watch video'}
                    >
                      <img
                        src={vid.thumbnail}
                        alt={vid.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-black/35 group-hover:bg-black/20 flex items-center justify-center transition-colors">
                        <div className="w-7 h-7 rounded-full bg-rose-600/90 text-white flex items-center justify-center shadow-lg">
                          <Play className="w-3.5 h-3.5 fill-white ms-0.5" />
                        </div>
                      </div>
                      {vid.duration && (
                        <span className="absolute bottom-1 right-1 px-1 py-0.2 rounded bg-black/80 text-[11px] font-mono text-white tabular-nums">
                          {vid.duration}
                        </span>
                      )}
                    </button>

                    <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                      <div>
                        <button
                          type="button"
                          onClick={() => onWatchVideo?.(vid)}
                          className="text-start text-[13px] font-semibold text-white hover:text-rose-200 leading-snug line-clamp-2 cursor-pointer"
                        >
                          {vid.title}
                        </button>
                        <div className="text-xs text-slate-400 truncate mt-0.5">
                          {vid.channel}
                          {vid.views ? ` · ${vid.views}` : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => onWatchVideo?.(vid)}
                          className="px-2 py-0.5 rounded-md bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/35 text-xs font-medium text-rose-200 cursor-pointer inline-flex items-center gap-1"
                        >
                          <Play className="w-2.5 h-2.5 fill-current" />
                          <span>{rtlActive ? 'مشاهدة' : 'Watch'}</span>
                        </button>
                        <a
                          href={vid.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-slate-400 hover:text-white inline-flex items-center gap-1"
                        >
                          <span>YouTube</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Optional Single Contextual Quick-Reply ONLY if the AI itself ended with a real relevant question */}
      {isLatest && analysis.closingQuestion && (
        <div key={messageId} className="pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={() => onAskFollowUp(analysis.closingQuestion!)}
            className="w-full text-start px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-blue-500/15 border border-white/10 hover:border-blue-400/40 text-[13px] text-slate-200 hover:text-white transition-colors cursor-pointer flex items-center justify-between gap-2"
          >
            <span className="leading-snug">{analysis.closingQuestion}</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          </button>
        </div>
      )}
    </div>
  );
};
