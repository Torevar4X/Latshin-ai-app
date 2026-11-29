import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Menu, Settings, Send, Copy, Check, Flag, Sparkles, Image, Video, 
  Bell, ChevronLeft, ChevronDown, ShieldAlert, AlertTriangle, RefreshCw, X, User as UserIcon,
  Globe, Moon, Sun, ArrowRight, Zap, ExternalLink, Play, Film, Sliders,
  Upload, Paperclip, FileImage, Palette, Eye, Download, Maximize2, Trash2,
  Megaphone, GraduationCap, PenTool, Camera, Clapperboard, Box, Layers, ImagePlus,
  Pause, Compass, Volume2, VolumeX, Crown, Lock, Star, CheckCircle2,
  Pencil, ArrowUp, Square, Wand2, Scissors, Music, Plus, LayoutGrid, LogOut, Search, Bookmark, BookOpen,
  Save, FolderOpen, HardDrive, Share2, CreditCard, Wallet, Landmark, Coins, Ticket, Smartphone, ShieldCheck, MessageCircle, Pin, ScanLine, QrCode
} from 'lucide-react';
import { Conversation, Message, SubscriptionTier, FeatureFlag, Announcement, PaymentMethod, PromoCode, ResearchVideo, BarcodeScanData, CreditPack } from '../../types';
import { INITIAL_PAYMENT_METHODS } from '../../data/mockData';
import {
  FREE_TIER_MESSAGE_LIMIT,
  FREE_TIER_IMAGE_LIMIT,
  IMAGE_COST_CENTS,
  VIDEO_COST_PER_SECOND_CENTS,
  DEFAULT_PROMO_BONUS_CENTS,
  formatUsdCents,
  calculateVideoCostCents,
} from '../../utils/billingPricing';
import { soundFx } from '../../utils/audioEffects';
import { MarkdownMessage, extractMarkdownImages } from '../../components/common/MarkdownMessage';
import { AiOrb, AiThinkingIndicator } from '../components/AiThinkingIndicator';
import { VideoHistoryCarousel } from '../components/VideoHistoryCarousel';
import { GeneratedVideoPlayer } from '../components/GeneratedVideoPlayer';
import { ChatVideoPlayer } from '../../components/common/ChatVideoPlayer';
import { MediaLightbox, MediaLightboxItem } from '../../components/common/MediaLightbox';
import { ShareChatModal } from '../../components/common/ShareChatModal';
import { NotebookResponseCard, SavedNotebookNote } from '../components/NotebookResponseCard';
import { BarcodeScanner } from '../components/BarcodeScanner';
import { AuthModal } from '../../components/common/AuthModal';
import { 
  requestHiggsfieldImage,
  requestHiggsfieldVideo, 
  getHiggsfieldStatus,
  hasLocalOpenRouterKeyConfigured,
  saveGeneratedMediaToPath,
  downloadMediaSafely,
  HIGGSFIELD_MODELS, 
  HiggsfieldImageModel,
  HiggsfieldVideoModel
} from '../../services/higgsfieldApiService';
import {
  cacheGeneratedImageUri,
  cacheGeneratedVideoUri,
  getCachedGeneratedImages,
  getCachedGeneratedVideos,
  markCachedMediaSaved,
  removeCachedMediaEntry,
} from '../../services/tempMediaCacheService';
import { inferVideoMimeType } from '../../utils/videoMime';

import { useMobileApp } from '../MobileAppContext';

export function ChatScreen() {
  const {
    chatMediaInputRef,
    chatSearchQuery,
    chatTextareaRef,
    chatVideoStage,
    copiedId,
    creditBalanceCents,
    currentFontPreset,
    currentTab,
    displayedMessages,
    freeImagesRemaining,
    freeMessagesRemaining,
    handleChatImageAttach,
    handleCopy,
    handleSend,
    inputMessage,
    isChatSearchOpen,
    isGeneratingChatVideo,
    isJustSent,
    isNotesDrawerOpen,
    isRtl,
    isStreaming,
    messagesContainerRef,
    messagesEndRef,
    openChatLightbox,
    pendingChatImage,
    researchModeEnabled,
    savedNotes,
    sendPhotoOnly,
    setActiveWatchVideo,
    setChatSearchQuery,
    setInputMessage,
    setIsChatSearchOpen,
    setIsNotesDrawerOpen,
    setIsShareModalOpen,
    setIsStreaming,
    setPendingChatImage,
    setReportingMessage,
    setResearchModeEnabled,
    setShowSubscriptionModal,
    setStreamingDelta,
    showToast,
    streamingDelta,
    submitChatPrompt,
    toggleSaveNotebookNote,
    userProfile,
} = useMobileApp();
  return (
    <>
          {/* TAB 1: INTERACTIVE NOTEBOOK CHAT */}
          {currentTab === 'chat' && (() => {
            const normalizedSearch = chatSearchQuery.trim().toLowerCase();
            const searchFilteredMessages =
              normalizedSearch.length >= 2
                ? displayedMessages.filter((m) => m.content.toLowerCase().includes(normalizedSearch))
                : displayedMessages;
            const lastAssistantIdx = [...searchFilteredMessages]
              .reverse()
              .findIndex((m) => m.role === 'assistant');
            const latestAssistantMsgId =
              lastAssistantIdx !== -1
                ? searchFilteredMessages[searchFilteredMessages.length - 1 - lastAssistantIdx]?.id
                : null;

            const notebookStarters = isRtl
              ? [
                  {
                    label: 'ملخص بحثي شامل',
                    prompt: 'اشرح لي الحوسبة الكمية بشكل منظم مع جدول مقارنة بين البت الكلاسيكي والكيوبت وأهم التطبيقات.',
                  },
                  {
                    label: 'مقارنة تقنية منظمة',
                    prompt: 'قارن بين REST API و GraphQL في جدول منظم مع أهم المزايا والعيوب وحالات الاستخدام.',
                  },
                  {
                    label: 'دليل دراسي خطوة بخطوة',
                    prompt: 'قدّم دليلاً منظماً لفهم بنية Transformer في الذكاء الاصطناعي مع النقاط الأساسية.',
                  },
                ]
              : [
                  {
                    label: 'Structured Research Briefing',
                    prompt: 'Give me a structured research briefing comparing classical bits vs qubits with a table and real-world applications.',
                  },
                  {
                    label: 'Compare & Contrast Table',
                    prompt: 'Compare REST API vs GraphQL in a structured table with pros, cons, and when to choose each.',
                  },
                  {
                    label: 'Step-by-Step Study Guide',
                    prompt: 'Break down how Transformer attention works in AI into clear sections and key takeaways.',
                  },
                ];

            return (
            <div key="tab-chat" className="flex-1 flex flex-col h-full overflow-hidden animate-tab-switch relative">
              {/* Compact Notebook Toolbar (Search Findings + Study Notes) */}
              {searchFilteredMessages.length > 0 || isChatSearchOpen ? (
                <div className="px-3 pb-1 flex items-center justify-end gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setIsChatSearchOpen((prev) => !prev);
                      if (isChatSearchOpen) setChatSearchQuery('');
                    }}
                    className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${
                      isChatSearchOpen ? 'bg-white/10 text-slate-100' : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                    }`}
                    title={isRtl ? 'بحث في المحادثة' : 'Search this chat'}
                    aria-label={isRtl ? 'بحث في المحادثة' : 'Search this chat'}
                  >
                    <Search className="w-[18px] h-[18px]" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsNotesDrawerOpen(true)}
                    className="h-9 px-2.5 rounded-full flex items-center gap-1.5 text-[13px] text-slate-400 hover:bg-white/5 hover:text-slate-200 transition-colors tabular-nums"
                    title={isRtl ? 'الملاحظات المحفوظة' : 'Saved notes'}
                  >
                    <Bookmark className="w-[18px] h-[18px]" />
                    {savedNotes.length > 0 && <span>{savedNotes.length}</span>}
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsShareModalOpen(true)}
                    className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:bg-white/5 hover:text-slate-200 transition-colors"
                    title={isRtl ? 'مشاركة المحادثة' : 'Share chat'}
                    aria-label={isRtl ? 'مشاركة المحادثة' : 'Share chat'}
                  >
                    <Share2 className="w-[18px] h-[18px]" />
                  </button>
                </div>
              ) : null}

              {/* Expandable In-Chat Search Input */}
              {isChatSearchOpen && (
                <div className="px-3 py-2 border-b border-white/10 bg-slate-950/75 flex items-center gap-2 shrink-0">
                  <Search className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <input
                    type="text"
                    value={chatSearchQuery}
                    onChange={(e) => setChatSearchQuery(e.target.value)}
                    autoFocus
                    placeholder={isRtl ? 'ابحث عن معلومة أو مصطلح...' : 'Search topics, terms, or takeaways...'}
                    className="flex-1 bg-transparent text-xs text-white placeholder-slate-400 focus:outline-none"
                  />
                  {normalizedSearch.length >= 2 && (
                    <span className="text-xs font-mono text-cyan-300 tabular-nums shrink-0">
                      {searchFilteredMessages.length} {isRtl ? 'نتائج' : 'hits'}
                    </span>
                  )}
                  {chatSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setChatSearchQuery('')}
                      className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}

              {/* Messages Area */}
              <div ref={messagesContainerRef} className="flex-1 overflow-y-auto px-4 pt-2 pb-4 space-y-6 scroll-smooth">
                {searchFilteredMessages.length === 0 ? (
                  normalizedSearch.length >= 2 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center px-6 text-slate-400">
                      <Search className="w-6 h-6 mb-3 text-slate-500" />
                      <div className="text-[15px] font-medium text-slate-200">
                        {isRtl ? 'لا توجد نتائج مطابقة' : 'No matches'}
                      </div>
                      <div className="text-[13px] mt-1">
                        {isRtl ? 'جرّب كلمة أخرى أو امسح البحث.' : 'Try another word or clear the search.'}
                      </div>
                    </div>
                  ) : (
                    <div className="min-h-full flex flex-col justify-end px-2 pb-2">
                      <div className="mb-6">
                        <div className="text-[26px] leading-tight font-semibold text-slate-50">
                          {isRtl
                            ? `أهلاً${userProfile.isSignedIn && userProfile.name ? ` ${userProfile.name.split(' ')[0]}` : ''}`
                            : `Hello${userProfile.isSignedIn && userProfile.name ? `, ${userProfile.name.split(' ')[0]}` : ''}`}
                        </div>
                        <div className="text-[26px] leading-tight font-semibold text-slate-500">
                          {isRtl ? 'كيف أقدر أساعدك اليوم؟' : 'How can I help today?'}
                        </div>
                      </div>
                      <div className="space-y-2">
                        {notebookStarters.map((starter, sIdx) => (
                          <button
                            key={sIdx}
                            type="button"
                            onClick={() => submitChatPrompt(starter.prompt)}
                            className="w-full px-4 py-3 rounded-2xl bg-[var(--lt-surface)] hover:bg-[var(--lt-surface-2)] text-start transition-colors"
                          >
                            <div className="text-[15px] font-medium text-slate-100">{starter.label}</div>
                            <div className="text-[13px] text-slate-400 line-clamp-1 mt-0.5">{starter.prompt}</div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )
                ) : (
                  searchFilteredMessages.map((msg, idx) => {
                    const prevUserPrompt =
                      msg.role === 'assistant'
                        ? [...searchFilteredMessages.slice(0, idx)].reverse().find((m) => m.role === 'user')?.content || ''
                        : '';
                    const isSavedNote = savedNotes.some((n) => n.id === msg.id);

                    return (
                    <div 
                      key={msg.id} 
                      className={`flex flex-col ${
                        msg.role === 'user' ? 'items-end animate-message-user' : 'items-start animate-message-ai'
                      } space-y-1`}
                    >
                      {/* Assistant Header Avatar Badge */}
                      {msg.role === 'assistant' && (
                        <div className="flex items-center gap-2 px-1 text-[13px] text-slate-400">
                          <AiOrb active={false} />
                          <span className="font-medium text-slate-300">{isRtl ? 'لاتشين' : 'Latshin'}</span>
                        </div>
                      )}

                      <div
                        dir="auto"
                        className={`${
                          msg.role === 'assistant' ? 'w-full px-1 py-1' : 'max-w-[85%] px-4 py-2.5 rounded-3xl'
                        } text-[15px] leading-relaxed ${
                          msg.role === 'user'
                            ? `bg-[var(--lt-accent-600)]/20 text-slate-50 ${currentFontPreset.userClass}`
                            : `text-slate-100 ${currentFontPreset.aiClass}`
                        }`}
                      >
                        {/* Video Card Player, Clickable Image Card, or Interactive Notebook Response */}
                        {msg.media_type === 'video' && msg.video_data && msg.role === 'assistant' ? (
                          <div className="space-y-1.5">
                            <ChatVideoPlayer
                              video={msg.video_data}
                              isRtl={isRtl}
                              onEnlarge={(v) => {
                                openChatLightbox({
                                  messageId: msg.id,
                                  src: v.video_url,
                                  fallbackItem: {
                                    id: msg.id,
                                    type: 'video',
                                    src: v.video_url,
                                    fallbackSrc: v.remote_url,
                                    thumbnail: v.thumbnail,
                                    mimeType: v.mime_type || inferVideoMimeType(v.video_url),
                                    title: v.model || 'Video Studio',
                                    prompt: v.prompt,
                                    aspectRatio: v.aspect_ratio,
                                    provider: v.provider,
                                    model: v.model,
                                    resolution: v.resolution,
                                    duration: v.duration,
                                    tempFilename: v.temp_filename,
                                  },
                                });
                              }}
                              onCopyPrompt={(p) => handleCopy(p, msg.id)}
                            />
                          </div>
                        ) : msg.media_type === 'image' && msg.image_data ? (
                          <div className="space-y-2">
                            <div
                              onClick={() =>
                                openChatLightbox({
                                  messageId: msg.id,
                                  src: msg.image_data!.image_url,
                                  fallbackItem: {
                                    id: msg.id,
                                    type: 'image',
                                    src: msg.image_data!.image_url,
                                    fallbackSrc: msg.image_data!.remote_url,
                                    mimeType: msg.image_data!.mime_type,
                                    title: msg.image_data!.model || msg.image_data!.caption || 'Chat Image',
                                    prompt: msg.image_data!.prompt || msg.content,
                                    aspectRatio: msg.image_data!.aspect_ratio,
                                    provider: msg.image_data!.provider,
                                    model: msg.image_data!.model,
                                    tempFilename: msg.image_data!.temp_filename,
                                  },
                                })
                              }
                              className="relative rounded-2xl overflow-hidden border border-white/15 bg-slate-950/80 shadow-lg cursor-zoom-in group"
                            >
                              <img
                                src={msg.image_data.image_url}
                                alt={msg.image_data.prompt || msg.image_data.caption || 'Chat image'}
                                referrerPolicy="no-referrer"
                                className="w-auto max-w-full max-h-[300px] object-contain mx-auto block transition-transform duration-300 group-hover:scale-[1.02]"
                              />
                              <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 absolute top-2.5 right-2.5 px-2 py-1 rounded-xl bg-slate-950/75 backdrop-blur-xl border border-white/15 text-[11px] font-medium text-white flex items-center gap-1 shadow-lg">
                                <Maximize2 className="w-3 h-3 text-cyan-300" />
                                <span>{isRtl ? 'معاينة وتكبير' : 'Zoom'}</span>
                              </div>
                            </div>
                            {(msg.image_data.caption || msg.content) && (
                              <div className="text-[13px] leading-relaxed text-slate-100/90 px-0.5">
                                {msg.image_data.caption || msg.content}
                              </div>
                            )}
                          </div>
                        ) : msg.media_type === 'video' && msg.role === 'user' ? (
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-1.5 text-xs text-cyan-200 font-mono pb-1 border-b border-white/15">
                              <Film className="w-3.5 h-3.5 text-cyan-300" />
                              <span>{isRtl ? "طلب فيديو" : "Video request"}</span>
                            </div>
                            <p className="pt-0.5 leading-relaxed">{msg.content}</p>
                          </div>
                        ) : msg.role === 'assistant' ? (
                          <NotebookResponseCard
                            messageId={msg.id}
                            content={msg.content}
                            userPrompt={prevUserPrompt}
                            isRtl={isRtl}
                            isLatest={msg.id === latestAssistantMsgId}
                            isSaved={isSavedNote}
                            highlightQuery={chatSearchQuery}
                            sources={msg.sources}
                            researchVideos={msg.research_videos}
                            onToggleSaveNote={(payload) => toggleSaveNotebookNote(msg.id, payload)}
                            onAskFollowUp={(q) => submitChatPrompt(q)}
                            onWatchVideo={(vid) => setActiveWatchVideo(vid)}
                            onImageClick={(src, alt) =>
                              openChatLightbox({
                                src,
                                fallbackItem: {
                                  id: `${msg.id}-img`,
                                  type: 'image',
                                  src,
                                  title: alt || 'Chat Image',
                                  prompt: alt || undefined,
                                },
                              })
                            }
                          />
                        ) : (
                          <MarkdownMessage
                            content={msg.content}
                            isUser={true}
                            highlightQuery={chatSearchQuery}
                            onImageClick={(src, alt) =>
                              openChatLightbox({
                                src,
                                fallbackItem: {
                                  id: `${msg.id}-img`,
                                  type: 'image',
                                  src,
                                  title: alt || 'Chat Image',
                                  prompt: alt || undefined,
                                },
                              })
                            }
                          />
                        )}
                      </div>

                      {/* Assistant Response Actions & Timestamp */}
                      {msg.role === 'assistant' ? (
                        <div className="flex items-center gap-2 px-1 text-xs text-slate-400 font-ai-msg">
                          <button 
                            type="button"
                            onClick={() => handleCopy(msg.content, msg.id)}
                            className="hover:text-white flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            {copiedId === msg.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                            <span>{copiedId === msg.id ? (isRtl ? 'تم النسخ' : 'Copied') : (isRtl ? 'نسخ' : 'Copy')}</span>
                          </button>
                          <span>·</span>
                          <button 
                            type="button"
                            onClick={() => setReportingMessage(msg)}
                            className="hover:text-red-400 flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Flag className="w-3 h-3" />
                            <span>{isRtl ? 'إبلاغ' : 'Report'}</span>
                          </button>
                        </div>
                      ) : (
                        <div className="text-[11px] text-slate-400 px-1 font-mono">
                          {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      )}
                    </div>
                  );})
                )}

                {/* AI is preparing / streaming an answer */}
                {isStreaming && (
                  <div className="flex flex-col items-start animate-message-ai space-y-2">
                    <div className="flex items-center gap-2 px-1 text-[13px] text-slate-400">
                      <AiOrb active />
                      <span className="font-medium text-slate-300">{isRtl ? 'لاتشين' : 'Latshin'}</span>
                    </div>

                    {!streamingDelta ? (
                      <AiThinkingIndicator
                        isRtl={isRtl}
                        mode={pendingChatImage ? 'image' : researchModeEnabled ? 'research' : 'chat'}
                      />
                    ) : (
                      <div dir="auto" className={`lt-streaming w-full px-1 py-1 text-[15px] leading-[1.85] text-slate-100 ${currentFontPreset.aiClass}`}>
                        <MarkdownMessage content={streamingDelta} isUser={false} />
                        <span className="lt-caret" aria-hidden="true" />
                      </div>
                    )}
                  </div>
                )}

                {/* Live Video Synthesis Card (OpenRouter Wan 3.0) */}
                {isGeneratingChatVideo && (
                  <div className="flex flex-col items-start animate-message-ai space-y-1.5">
                    <div className="rounded-2xl p-4 bg-[var(--lt-surface)] w-full space-y-3">
                      <div className="flex items-center gap-2">
                        <Film className="w-4 h-4 text-[var(--lt-accent-300)]" />
                        <span className="text-[15px] font-medium text-slate-100">
                          {isRtl ? 'جارٍ إنشاء الفيديو…' : 'Creating your video…'}
                        </span>
                      </div>
                      <div className="text-[13px] text-slate-400 leading-relaxed">
                        {isRtl ? 'قد يستغرق ذلك بضع دقائق. يمكنك متابعة المحادثة.' : 'This can take a few minutes. You can keep chatting.'}
                      </div>
                      <div className="w-full h-1 bg-white/10 rounded-full overflow-hidden">
                        <div className="h-full bg-[var(--lt-accent-500)] w-2/3 animate-pulse rounded-full" />
                      </div>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Floating Frosted Chat Input Bar */}
              <div className="px-3 pt-1 pb-2">
                {creditBalanceCents <= 0 && (
                  <div className="mb-2 px-3 text-xs text-slate-500 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <span>
                        {isRtl
                          ? `متبقٍ مجاناً: ${freeMessagesRemaining} رسالة · ${freeImagesRemaining} صور`
                          : `Free left: ${freeMessagesRemaining} messages · ${freeImagesRemaining} images`}
                      </span>
                    </span>
                    <button 
                      type="button"
                      onClick={() => setShowSubscriptionModal(true)}
                      className="text-[var(--lt-accent-300)] font-medium hover:text-white"
                    >
                      {isRtl ? 'شحن الرصيد' : 'Top Up'}
                    </button>
                  </div>
                )}
                
                {/* Staged Photo Preview Bar (User chooses to send with or without message) */}
                {pendingChatImage && (
                  <div className="mb-2 px-2.5 py-2 rounded-2xl bg-slate-900/90 backdrop-blur-xl border border-cyan-400/35 flex items-center gap-2.5 shadow-lg animate-fade-in">
                    <div className="relative w-11 h-11 rounded-xl overflow-hidden border border-white/15 bg-black/50 shrink-0">
                      <img
                        src={pendingChatImage.dataUrl}
                        alt={pendingChatImage.fileName}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[13px] font-semibold text-white truncate">
                        {pendingChatImage.fileName}
                      </div>
                      <div className="text-[11px] text-cyan-300/90 truncate">
                        {inputMessage.trim()
                          ? (isRtl ? 'سيتم الإرسال مع رسالتك' : 'Will send with your message')
                          : (isRtl ? 'أضف رسالة أو اضغط إرسال لإرسال الصورة فقط' : 'Add a message or send photo only')}
                      </div>
                    </div>
                    {inputMessage.trim().length > 0 && (
                      <button
                        type="button"
                        onClick={sendPhotoOnly}
                        className="px-2 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/40 text-[11px] font-semibold text-cyan-200 shrink-0 transition-colors cursor-pointer"
                        title={isRtl ? 'إرسال الصورة بدون رسالة' : 'Send photo without message'}
                      >
                        {isRtl ? 'صورة فقط' : 'Photo only'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPendingChatImage(null)}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-rose-500/25 text-slate-400 hover:text-rose-200 transition-colors shrink-0 cursor-pointer"
                      title={isRtl ? 'إزالة الصورة' : 'Remove photo'}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* Auto-expanding multi-line input container */}
                <div 
                  className="flex items-end gap-1 bg-[var(--lt-surface)] border border-white/[0.07] rounded-[28px] px-1.5 py-1.5 focus-within:border-white/15 transition-colors"
                >
                  <input
                    ref={chatMediaInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleChatImageAttach}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => chatMediaInputRef.current?.click()}
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      pendingChatImage ? 'bg-white/10 text-slate-100' : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                    }`}
                    title={isRtl ? 'إرفاق صورة في المحادثة' : 'Attach photo to chat'}
                  >
                    <ImagePlus className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setResearchModeEnabled((prev) => {
                        const next = !prev;
                        showToast(
                          next
                            ? (isRtl ? 'تم تفعيل البحث في المصادر الموثوقة ومقاطع الشرح' : 'Trusted Sources & Video Research enabled')
                            : (isRtl ? 'تم إيقاف البحث التلقائي في المصادر' : 'Automatic source research paused')
                        );
                        return next;
                      });
                    }}
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      researchModeEnabled ? 'bg-[var(--lt-accent-600)]/20 text-[var(--lt-accent-300)]' : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                    }`}
                    title={
                      researchModeEnabled
                        ? (isRtl ? 'وضع المصادر الموثوقة والفيديو مُفعّل (NotebookLM)' : 'Trusted Sources & Video Research ON')
                        : (isRtl ? 'تفعيل البحث عن المصادر الموثوقة والفيديو' : 'Enable Trusted Sources & Video Research')
                    }
                  >
                    <BookOpen className="w-5 h-5" />
                  </button>
                  <textarea
                    ref={chatTextareaRef}
                    rows={1}
                    value={inputMessage}
                    onChange={(e) => {
                      setInputMessage(e.target.value);
                      const el = e.target;
                      el.style.height = 'auto';
                      el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSend();
                      }
                    }}
                    placeholder={
                      pendingChatImage
                        ? (isRtl ? 'أضف رسالة مع الصورة (اختياري)...' : 'Add a message with photo (optional)...')
                        : isRtl
                        ? 'اسأل لاتشين…'
                        : 'Ask Latshin…'
                    }
                    disabled={isStreaming}
                    dir="auto"
                    className={`flex-1 min-w-0 bg-transparent text-[15px] leading-relaxed text-white placeholder-slate-500 focus:outline-none resize-none max-h-[140px] overflow-y-auto py-2 px-1 ${currentFontPreset.userClass}`}
                  />
                  <button
                    type="button"
                    onClick={isStreaming ? () => { setIsStreaming(false); setStreamingDelta(''); } : handleSend}
                    disabled={!inputMessage.trim() && !pendingChatImage && !isStreaming}
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 relative overflow-hidden transition-all duration-200 select-none group ${
                      isStreaming
                        ? 'bg-slate-100 text-slate-900 active:scale-95'
                        : (inputMessage.trim() || pendingChatImage)
                        ? `bg-[var(--lt-accent-500)] text-white active:scale-95 ${isJustSent ? 'scale-95' : ''}`
                        : 'bg-white/5 text-slate-600 cursor-not-allowed'
                    }`}
                    title={
                      isStreaming
                        ? (isRtl ? 'إيقاف التوليد' : 'Stop generating')
                        : (isRtl ? 'إرسال الرسالة' : 'Send message')
                    }
                  >
                    {/* Instant tactile radiant pulse on click */}

                    {isStreaming ? (
                      <Square className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <div className={`transition-all duration-300 transform flex items-center justify-center ${
                        isJustSent ? '-translate-y-1.5 scale-110 text-cyan-200' : 'group-hover:-translate-y-0.5 group-active:translate-y-0'
                      }`}>
                        <ArrowUp className="w-4.5 h-4.5 stroke-[2.75]" />
                      </div>
                    )}
                  </button>
                </div>
              </div>

              {/* SAVED STUDY NOTES SHEET */}
              {isNotesDrawerOpen && (
                <div className="absolute inset-0 bg-black/80 backdrop-blur-md z-40 flex items-center justify-center p-3">
                  <div className={`w-full max-h-[90%] glass-panel border border-white/20 rounded-2xl p-4 flex flex-col gap-3 shadow-2xl ${isRtl ? 'font-arabic' : ''}`}>
                    <div className="flex items-center justify-between pb-2 border-b border-white/10">
                      <div className="flex items-center gap-2 text-xs font-bold text-white">
                        <Bookmark className="w-4 h-4 text-amber-400" />
                        <span>{isRtl ? 'مفكرة الدراسة والملخصات' : 'Saved Study Notes'}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsNotesDrawerOpen(false)}
                        className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto space-y-2.5">
                      {savedNotes.length === 0 ? (
                        <div className="py-8 text-center text-xs text-slate-400 space-y-1">
                          <p>{isRtl ? 'لا توجد ملاحظات محفوظة بعد.' : 'No saved notes yet.'}</p>
                          <p className="text-[13px] text-slate-500">
                            {isRtl
                              ? 'اضغط على زر "حفظ" في أي إجابة لحفظها هنا للمراجعة السريعة.'
                              : 'Tap "Save" on any assistant synthesis to pin it here for quick review.'}
                          </p>
                        </div>
                      ) : (
                        savedNotes.map((note) => (
                          <div key={note.id} className="p-3 rounded-xl border border-white/10 bg-black/35 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="text-xs font-bold text-white leading-snug">{note.title}</div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleCopy(`${note.title}\n\n${note.summary}\n\n- ${note.keyPoints.join('\n- ')}`, note.id)}
                                  className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
                                  title={isRtl ? 'نسخ' : 'Copy note'}
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleSaveNotebookNote(note.id, { title: note.title, summary: note.summary, keyPoints: note.keyPoints })}
                                  className="p-1 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 cursor-pointer"
                                  title={isRtl ? 'حذف' : 'Remove note'}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                            <p className="text-[13px] text-slate-300 leading-relaxed line-clamp-3">{note.summary}</p>
                            {note.keyPoints.length > 0 && (
                              <ul className="space-y-1 pt-1 border-t border-white/10">
                                {note.keyPoints.slice(0, 3).map((pt, pIdx) => (
                                  <li key={pIdx} className="text-xs text-cyan-200/90 leading-snug">
                                    • {pt}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
            );
          })()}

    </>
  );
}
