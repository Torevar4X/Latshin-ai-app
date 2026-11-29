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
import { ModelPickerOption, OfferBadge } from '../components/ModelPickerOption';
import { formatModelPrice } from '../../services/modelCatalog';

export function ImagesScreen() {
  const {
    activeFlowImageId,
    aspectRatio,
    attachedFile,
    attachedSecondFile,
    copiedId,
    creditBalanceCents,
    currentTab,
    fileInputRef,
    flowPopover,
    freeImagesRemaining,
    generatedImages,
    grokQuality,
    grokResolution,
    handleCopy,
    handleDeleteImage,
    handleFileUpload,
    handleGenerateImage,
    handleRemoveAttachment,
    handleRemoveSecondAttachment,
    handleSaveToDevice,
    handleSecondFileUpload,
    handleSelectPresetAttachment,
    imageFlowMode,
    imageGenProgress,
    imageGenStatus,
    imagePrompt,
    imageViewMode,
    isGeneratingImage,
    isImageGenEnabled,
    isRtl,
    isSavingToDeviceId,
    openSaveToPathModal,
    secondFileInputRef,
    selectedImageModel,
    modelCatalog,
    imageUnitCents,
    setActiveFlowImageId,
    setAspectRatio,
    setAttachedFile,
    setAttachedKeyframe,
    setCurrentTab,
    setFlowPopover,
    setGrokQuality,
    setGrokResolution,
    setImageFlowMode,
    setImagePrompt,
    setImageViewMode,
    setPreviewImageDims,
    setPreviewImageModal,
    setReelsVideoModel,
    setSelectedImageModel,
    setShowPresetAttachments,
    setShowSubscriptionModal,
    setSubscriptionNotice,
    setUnavailableBanner,
    setVideoFlowMode,
    setVideoPrompt,
    showPresetAttachments,
    showToast,
    unavailableBanner,
    isStandaloneNative,
} = useMobileApp();
  return (
    <>
          {/* TAB 2: GOOGLE FLOW IMAGE STUDIO */}
          {currentTab === 'image_demo' && (() => {
            const activeFlowImg = generatedImages.find(g => g.id === activeFlowImageId) || generatedImages[0];
            const activeImageModelMeta = HIGGSFIELD_MODELS[selectedImageModel] || { shortName: 'Grok Imagine 2.0', name: 'Grok Imagine 2.0' };
            const imageModeLabel =
              imageFlowMode === 'edit_image'
                ? (isRtl ? 'تعديل صورة' : 'Edit Image')
                : (isRtl ? 'نص لصورة' : 'Text to Image');

            return (
              <div key="tab-image_demo" className="flex-1 flex flex-col overflow-hidden animate-tab-switch bg-[#0d0e11]">
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                  accept="image/*,.pdf,.sketch,.png,.jpg,.jpeg"
                  className="hidden"
                />
                <input
                  type="file"
                  ref={secondFileInputRef}
                  onChange={handleSecondFileUpload}
                  accept="image/*,.png,.jpg,.jpeg"
                  className="hidden"
                />

                {/* Minimal Google Flow Project Header */}
                <div className="shrink-0 px-3 pt-2.5 pb-1.5 flex items-center justify-between gap-2 border-b border-white/[0.06]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[17px] font-semibold text-slate-50">{isRtl ? 'الصور' : 'Images'}</span>
                    {!isImageGenEnabled && (
                      <span className="text-[11px] text-amber-300 bg-amber-500/15 border border-amber-400/30 px-1.5 py-0.5 rounded-full">
                        {isRtl ? 'غير متاح حالياً' : 'Unavailable'}
                      </span>
                    )}
                    <span className="font-mono tabular-nums text-[11px] text-cyan-200 bg-white/[0.06] border border-white/10 px-1.5 py-0.5 rounded-full">
                      {freeImagesRemaining > 0
                        ? (isRtl ? `${freeImagesRemaining}/3 مجانية` : `${freeImagesRemaining}/3 free`)
                        : `${formatModelPrice(imageUnitCents)}/img`}
                    </span>
                    {modelCatalog.find(selectedImageModel) && <OfferBadge model={modelCatalog.find(selectedImageModel)!} isRtl={isRtl} compact />}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">

                    <button
                      type="button"
                      onClick={() => {
                        setSubscriptionNotice(null);
                        setShowSubscriptionModal(true);
                      }}
                      className="text-[11px] px-2 py-1 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-emerald-300 border border-white/10 font-mono font-semibold flex items-center gap-1 cursor-pointer"
                      title={isRtl ? 'شحن الرصيد' : 'Top up credits'}
                    >
                      <Coins className="w-2.5 h-2.5" />
                      <span>{formatUsdCents(creditBalanceCents)}</span>
                    </button>
                  </div>
                </div>

                {/* Flow Main Viewport: Canvas Scenebuilder OR Asset Grid */}
                <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-2.5" onClick={() => flowPopover !== 'none' && setFlowPopover('none')}>
                  <VideoHistoryCarousel
                    mediaKind="image"
                    isRtl={isRtl}
                    copiedId={copiedId}
                    videos={generatedImages.map((img) => ({
                      id: img.id,
                      title: img.prompt.length > 40 ? `${img.prompt.slice(0, 40)}…` : img.prompt,
                      prompt: img.prompt,
                      typeKey: 'commercial_promo',
                      thumbnail: img.url,
                      remoteUrl: img.remoteUrl,
                      savedPath: img.savedPath,
                      duration: '',
                      durationSec: 0,
                      fps: '',
                      aspectRatio: (['9:16', '16:9', '1:1'].includes(img.aspectRatio) ? img.aspectRatio : '1:1') as '9:16' | '16:9' | '1:1',
                      cameraMotion: '',
                      provider: '',
                      createdTime: img.createdTime,
                    }))}
                    onSelectVideo={(card) => {
                      const img = generatedImages.find((i) => i.id === card.id);
                      if (!img) return;
                      setActiveFlowImageId(img.id);
                      setPreviewImageDims(null);
                      setPreviewImageModal(img);
                    }}
                    onSaveVideo={(card) => {
                      const img = generatedImages.find((i) => i.id === card.id);
                      if (!img) return;
                      handleSaveToDevice({
                        id: img.id,
                        mediaType: 'image',
                        url: img.url,
                        remoteUrl: img.remoteUrl,
                        tempFilename: img.tempFilename,
                        savedPath: img.savedPath,
                        suggestedName: `latshin-image-${img.id}`,
                      });
                    }}
                    onDeleteVideo={handleDeleteImage}
                    onCopyPrompt={(prompt, id) => handleCopy(prompt, id)}
                    onGenerateNewClick={() => document.querySelector<HTMLTextAreaElement>('#latshin-image-prompt')?.focus()}
                  />
                </div>

                {/* GOOGLE FLOW FLOATING COMPOSER BAR (IMAGE) */}
                <div className="shrink-0 px-2.5 pb-2 pt-1 relative">
                  {/* Floating Popovers above the Flow Composer */}
                  {flowPopover === 'img_mode' && (
                    <div className="mb-1.5 rounded-2xl bg-[#1e1f22] border border-white/12 p-1.5 shadow-2xl space-y-0.5 animate-fade-in">
                      {[
                        { id: 'text_to_image' as const, labelEn: 'Text to Image', labelAr: 'نص إلى صورة', descEn: 'Generate directly from your prompt', descAr: 'إنشاء الصورة مباشرة من النص' },
                        { id: 'edit_image' as const, labelEn: 'Ingredients / Edit Image', labelAr: 'تعديل / توجيه بالصورة', descEn: 'Transform or edit a reference image', descAr: 'تعديل صورة مرفقة بدقة عالية' },
                      ].map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => {
                            setImageFlowMode(mode.id);
                            if (mode.id === 'edit_image' && !attachedFile) setShowPresetAttachments(true);
                            setFlowPopover('none');
                          }}
                          className={`w-full text-start px-3 py-2 rounded-xl transition-colors flex items-center justify-between cursor-pointer ${
                            imageFlowMode === mode.id ? 'bg-[#2c2e33] text-white' : 'text-[#c4c7c5] hover:bg-white/[0.05]'
                          }`}
                        >
                          <div>
                            <div className="text-[13px] font-semibold">{isRtl ? mode.labelAr : mode.labelEn}</div>
                            <div className="text-[11px] text-[#9aa0a6]">{isRtl ? mode.descAr : mode.descEn}</div>
                          </div>
                          {imageFlowMode === mode.id && <Check className="w-3.5 h-3.5 text-[var(--lt-accent-300)]" />}
                        </button>
                      ))}
                    </div>
                  )}

                  {flowPopover === 'img_model' && (
                    <div className="mb-1.5 rounded-2xl bg-[#1e1f22] border border-white/12 p-1.5 shadow-2xl space-y-1 animate-fade-in">
                      <div className="flex items-center justify-between px-2 pt-0.5 text-[11px] text-[#9aa0a6]">
                        <span>{isRtl ? 'النموذج' : 'Model'}</span>
                        
                      </div>
                      {modelCatalog.models.image.map((m) => (
                        <ModelPickerOption
                          key={m.model_id}
                          model={m}
                          isRtl={isRtl}
                          selected={selectedImageModel === m.model_id}
                          onSelect={() => {
                            setSelectedImageModel(m.model_id);
                            soundFx.playTabSwitch();
                            setFlowPopover('none');
                          }}
                        />
                      ))}
                    </div>
                  )}

                  {flowPopover === 'img_tune' && (
                    <div className="mb-1.5 rounded-2xl bg-[#1e1f22] border border-white/12 p-2.5 shadow-2xl space-y-2.5 text-xs animate-fade-in">
                      <div className="grid grid-cols-2 gap-2">
                        <label className="space-y-1 block">
                          <span className="text-[11px] text-[#9aa0a6]">{isRtl ? 'الجودة (Quality)' : 'Quality'}</span>
                          <select
                            value={grokQuality}
                            onChange={(e: any) => setGrokQuality(e.target.value)}
                            className="w-full bg-[#2a2b2f] border border-white/10 rounded-xl px-2 py-1.5 text-xs text-[#e8eaed] focus:outline-none"
                          >
                            <option value="auto">{isRtl ? 'تلقائي (auto)' : 'Auto'}</option>
                            <option value="medium">{isRtl ? 'متوسطة (medium)' : 'Medium'}</option>
                            <option value="low">{isRtl ? 'سريعة (low)' : 'Low'}</option>
                          </select>
                        </label>
                        <label className="space-y-1 block">
                          <span className="text-[11px] text-[#9aa0a6]">{isRtl ? 'الدقة (Resolution)' : 'Resolution'}</span>
                          <select
                            value={grokResolution}
                            onChange={(e: any) => setGrokResolution(e.target.value)}
                            className="w-full bg-[#2a2b2f] border border-white/10 rounded-xl px-2 py-1.5 text-xs text-[#e8eaed] focus:outline-none"
                          >
                            <option value="1k">1K</option>
                            <option value="2k">2K High-Res</option>
                          </select>
                        </label>
                      </div>
                    </div>
                  )}

                  {/* Preset / Upload Reference Tray */}
                  {showPresetAttachments && (!attachedFile || !attachedSecondFile) && (
                    <div className="mb-1.5 rounded-2xl bg-[#1e1f22] border border-white/12 p-2 space-y-1.5 shadow-2xl animate-fade-in">
                      <div className="flex items-center justify-between text-xs text-[#c4c7c5]">
                        <span>
                          {attachedFile
                            ? (isRtl ? 'إرفاق صورة مرجعية ثانية (اختياري):' : 'Add 2nd Reference Image (Optional):')
                            : (isRtl ? 'إرفاق صورة مرجعية للتعديل:' : 'Add Reference Image:')}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (attachedFile) {
                                secondFileInputRef.current?.click();
                              } else {
                                fileInputRef.current?.click();
                              }
                              setShowPresetAttachments(false);
                            }}
                            className="px-2 py-0.5 rounded-full bg-[#e8eaed] text-[#111315] font-semibold text-[11px] cursor-pointer"
                          >
                            {isRtl ? 'رفع ملف' : 'Upload'}
                          </button>
                          <button type="button" onClick={() => setShowPresetAttachments(false)} className="text-[#9aa0a6] hover:text-white cursor-pointer">
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                        {([] as Array<{ nameEn: string; nameAr: string; url: string; size: string }>).map((item, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => handleSelectPresetAttachment(isRtl ? item.nameAr : item.nameEn, item.url, item.size)}
                            className="shrink-0 flex items-center gap-1.5 p-1 pr-2 rounded-xl bg-[#27282c] hover:bg-[#32343a] border border-white/10 text-xs text-[#e8eaed] cursor-pointer"
                          >
                            <img src={item.url} alt={item.nameEn} className="w-6 h-6 rounded-lg object-cover" />
                            <span>{isRtl ? item.nameAr : item.nameEn}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Inline Unavailable Notice Banner (when user tries to generate Image while unavailable) */}
                  {unavailableBanner?.target === 'image' && (
                    <div className="mb-1.5 rounded-2xl bg-amber-950/90 border border-amber-400/40 px-3 py-2 flex items-center justify-between gap-2 text-[13px] text-amber-200 shadow-lg animate-fade-in">
                      <div className="flex items-center gap-2 min-w-0">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span className="leading-snug">{unavailableBanner.message}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setUnavailableBanner(null)}
                        className="text-amber-300/80 hover:text-white shrink-0 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {/* Signature Google Flow Floating Prompt Box */}
                  <div className="rounded-[22px] bg-[#1e1f22] border border-white/[0.12] p-2.5 space-y-2 shadow-[0_-10px_30px_rgba(0,0,0,0.75)]">
                    {/* Top Row: Flow Mode Dropdown Pill + Clickable Model Selector Pill */}
                    <div className="flex items-center justify-between gap-1.5">
                      <button
                        type="button"
                        onClick={() => setFlowPopover(p => p === 'img_mode' ? 'none' : 'img_mode')}
                        className="px-2.5 py-1 rounded-full bg-[#2a2b2f] hover:bg-[#35373c] text-[#e8eaed] text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <span>{imageModeLabel}</span>
                        <ChevronDown className="w-3 h-3 text-[#9aa0a6]" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setFlowPopover(p => p === 'img_model' ? 'none' : 'img_model')}
                        className="text-[11px] font-mono text-[var(--lt-accent-300)] bg-[var(--lt-accent-300)]/10 hover:bg-[var(--lt-accent-300)]/20 border border-[var(--lt-accent-300)]/25 px-2.5 py-0.5 rounded-full flex items-center gap-1 cursor-pointer transition-colors"
                        title={isRtl ? 'تبديل محرك توليد الصور' : 'Switch Image Model'}
                      >
                        <span className="truncate max-w-[130px]">{(() => { const m = modelCatalog.find(selectedImageModel); return m ? ((isRtl ? m.name_ar : m.name) || m.name) : activeImageModelMeta.shortName; })()}</span>
                        {modelCatalog.find(selectedImageModel)?.offer && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" aria-label={isRtl ? 'عرض' : 'Offer'} />}
                        <ChevronDown className="w-2.5 h-2.5 shrink-0" />
                      </button>
                    </div>

                    {/* Middle Row: + Ingredient Slot(s) + Clean Prompt Textarea */}
                    <div className="flex items-start gap-2">
                      <div className="flex items-center gap-1 shrink-0">
                        {attachedFile ? (
                          <div className="relative shrink-0 w-11 h-11 rounded-xl overflow-hidden border border-[var(--lt-accent-300)]/60 bg-black">
                            <img src={attachedFile.url} alt={attachedFile.name} className="w-full h-full object-cover" />
                            <button
                              type="button"
                              onClick={handleRemoveAttachment}
                              className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/80 text-white flex items-center justify-center hover:bg-rose-600 cursor-pointer"
                              title="Remove"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setFlowPopover('none');
                              setShowPresetAttachments(prev => !prev);
                            }}
                            className="shrink-0 w-11 h-11 rounded-xl border border-dashed border-white/20 hover:border-[var(--lt-accent-300)]/70 bg-[#141518] flex flex-col items-center justify-center text-[#9aa0a6] hover:text-white transition-colors cursor-pointer"
                            title={isRtl ? 'إرفاق صورة مرجعية' : 'Add ingredient image'}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span className="text-[11px]">{isRtl ? 'إضافة' : 'Add'}</span>
                          </button>
                        )}

                        {attachedFile && (
                          attachedSecondFile ? (
                            <div className="relative shrink-0 w-11 h-11 rounded-xl overflow-hidden border border-[var(--lt-accent-300)]/60 bg-black">
                              <img src={attachedSecondFile.url} alt={attachedSecondFile.name} className="w-full h-full object-cover" />
                              <button
                                type="button"
                                onClick={handleRemoveSecondAttachment}
                                className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/80 text-white flex items-center justify-center hover:bg-rose-600 cursor-pointer"
                                title="Remove 2nd image"
                              >
                                <X className="w-2.5 h-2.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setFlowPopover('none');
                                setShowPresetAttachments(true);
                              }}
                              className="shrink-0 w-9 h-11 rounded-xl border border-dashed border-white/15 hover:border-[var(--lt-accent-300)]/70 bg-[#141518] flex flex-col items-center justify-center text-[#9aa0a6] hover:text-white transition-colors cursor-pointer"
                              title={isRtl ? 'إضافة صورة مرجعية ثانية (اختياري)' : 'Add optional 2nd reference image'}
                            >
                              <Plus className="w-3 h-3" />
                              <span className="text-[7.5px]">+2</span>
                            </button>
                          )
                        )}
                      </div>

                      <textarea
                        value={imagePrompt}
                        id="latshin-image-prompt"
                        onChange={(e) => setImagePrompt(e.target.value)}
                        rows={2}
                        placeholder={isRtl ? 'صف الصورة التي تريدها…' : 'Describe the image you want…'}
                        dir="auto"
                        className="flex-1 bg-transparent text-[15px] text-[#e8eaed] placeholder-slate-500 resize-none focus:outline-none leading-relaxed pt-0.5"
                      />
                    </div>

                    {isGeneratingImage && (
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] font-mono text-[var(--lt-accent-300)]">
                          <span className="truncate">{imageGenStatus}</span>
                          <span>{imageGenProgress}%</span>
                        </div>
                        <div className="w-full bg-black/60 rounded-full h-1 overflow-hidden">
                          <div className="bg-[var(--lt-accent-300)] h-full transition-all duration-300" style={{ width: `${imageGenProgress}%` }} />
                        </div>
                      </div>
                    )}

                    {/* Bottom Toolbar Row: Aspect Pill + Resolution/Quality Badge + Round Alabaster Send CTA */}
                    <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-white/[0.06]">
                      <div className="flex items-center gap-1 overflow-x-auto">

                        <select
                          value={aspectRatio}
                          onChange={(e: any) => setAspectRatio(e.target.value)}
                          className="bg-[#2a2b2f] hover:bg-[#35373c] rounded-full text-xs font-mono text-[#e8eaed] px-2 py-1 focus:outline-none cursor-pointer"
                        >
                          <option value="auto">auto</option>
                          <option value="1:1">1:1</option>
                          <option value="16:9">16:9</option>
                          <option value="9:16">9:16</option>
                          <option value="4:3">4:3</option>
                          <option value="3:4">3:4</option>
                          <option value="3:2">3:2</option>
                          <option value="2:3">2:3</option>
                          <option value="21:9">21:9</option>
                          <option value="2:1">2:1</option>
                          <option value="1:2">1:2</option>
                        </select>

                        <button
                          type="button"
                          onClick={() => setFlowPopover(p => p === 'img_tune' ? 'none' : 'img_tune')}
                          className={`px-2 py-1 rounded-full transition-colors cursor-pointer flex items-center gap-1 text-[11px] font-mono ${
                            flowPopover === 'img_tune'
                              ? 'bg-[var(--lt-accent-300)] text-[#111315]'
                              : 'bg-[#2a2b2f] hover:bg-[#35373c] text-[#c4c7c5]'
                          }`}
                          title={isRtl ? 'ضبط الجودة والدقة (1K/2K)' : 'Tune quality & resolution (1K/2K)'}
                        >
                          <Sliders className="w-3 h-3" />
                          <span>{grokResolution.toUpperCase()} · {grokQuality}</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={handleGenerateImage}
                        disabled={isGeneratingImage}
                        className={`w-8 h-8 rounded-full flex items-center justify-center shadow-md transition-all shrink-0 cursor-pointer ${
                          isImageGenEnabled
                            ? 'bg-[#e8eaed] hover:bg-white text-[#111315]'
                            : 'bg-[#2e3035] hover:bg-[#3a3c42] text-[#9aa0a6] border border-white/10'
                        } disabled:opacity-45`}
                        title={
                          !isImageGenEnabled
                            ? (isRtl ? 'توليد الصور غير متاح حالياً' : 'Not available right now')
                            : (attachedFile ? (isRtl ? 'تعديل الصورة' : 'Edit Image') : (isRtl ? 'توليد الصورة' : 'Generate Image'))
                        }
                      >
                        {isGeneratingImage ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <ArrowUp className="w-4 h-4 stroke-[2.5]" />}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

    </>
  );
}
