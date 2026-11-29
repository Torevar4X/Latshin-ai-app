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
import { chargeCents, formatModelPrice } from '../../services/modelCatalog';

export function ReelsScreen() {
  const {
    activeFlowReelId,
    attachedAudioRef,
    attachedKeyframe,
    avatarAudioInputRef,
    avatarResolution,
    cameraMotion,
    copiedId,
    creditBalanceCents,
    currentTab,
    flowPopover,
    generatedReels,
    handleAvatarAudioUpload,
    handleCopy,
    handleDeleteReel,
    handleGenerateVideo,
    handleRemoveAvatarAudio,
    handleRemoveKeyframe,
    handleSaveToDevice,
    handleSelectPresetKeyframe,
    handleVideoFileUpload,
    isGeneratingVideo,
    isRtl,
    isSavingToDeviceId,
    isVideoGenEnabled,
    isVideoMuted,
    keyframeMotionStrength,
    openSaveToPathModal,
    presetKeyframes,
    reelsVideoModel,
    modelCatalog,
    reelsViewMode,
    setActiveFlowReelId,
    setAttachedFile,
    setAttachedKeyframe,
    setAvatarResolution,
    setCameraMotion,
    setCurrentTab,
    setFlowPopover,
    setImageFlowMode,
    setIsPlayingVideo,
    setIsStageVideoPlaying,
    setIsVideoMuted,
    setKeyframeMotionStrength,
    setPreviewVideoDims,
    setPreviewVideoModal,
    setReelsVideoModel,
    setReelsViewMode,
    setShowPresetKeyframes,
    setShowSubscriptionModal,
    setSubscriptionNotice,
    setUnavailableBanner,
    setVideoAspectRatio,
    setVideoDurationSec,
    setVideoFlowMode,
    setVideoFps,
    setVideoPrompt,
    showPresetKeyframes,
    showToast,
    unavailableBanner,
    videoAspectRatio,
    videoAttachmentInputRef,
    videoDurationSec,
    videoFlowMode,
    videoFps,
    videoGenStatus,
    videoProgress,
    videoPrompt,
    videoTypeOptions,
    isStandaloneNative,
} = useMobileApp();
  return (
    <>
          {/* TAB 3: GOOGLE FLOW VIDEO STUDIO */}
          {currentTab === 'video_demo' && (() => {
            const activeFlowReel = generatedReels.find(r => r.id === activeFlowReelId) || generatedReels[0];
            const activeVideoModelMeta = HIGGSFIELD_MODELS[reelsVideoModel] || { shortName: 'Wan 3.0', name: 'Wan 3.0' };
            const isAvatarSelected = modelCatalog.isAvatarModel(reelsVideoModel) || videoFlowMode === 'avatar_lipsync';
            const activeVideoModel = modelCatalog.find(reelsVideoModel) || modelCatalog.defaultOf(isAvatarSelected ? 'avatar' : 'video');
            const videoUnitCents = activeVideoModel?.effective_cents ?? 7;
            const videoModeLabel =
              videoFlowMode === 'avatar_lipsync'
                ? (isRtl ? 'أفاتار (مزامنة الشفاه)' : 'Avatar (Lip-Sync)')
                : videoFlowMode === 'frames_to_video'
                ? (isRtl ? 'إطار إلى فيديو' : 'Frames to Video')
                : (isRtl ? 'نص إلى فيديو' : 'Text to Video');

            return (
              <div key="tab-video_demo" className="flex-1 flex flex-col overflow-hidden animate-tab-switch bg-[#0d0e11]">
                <input
                  type="file"
                  ref={videoAttachmentInputRef}
                  onChange={handleVideoFileUpload}
                  accept="image/*,.png,.jpg,.jpeg,.webp"
                  className="hidden"
                />
                <input
                  type="file"
                  ref={avatarAudioInputRef}
                  onChange={handleAvatarAudioUpload}
                  accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac"
                  className="hidden"
                />

                {/* Minimal Google Flow Project Header */}
                <div className="shrink-0 px-3 pt-2.5 pb-1.5 flex items-center justify-between gap-2 border-b border-white/[0.06]">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[17px] font-semibold text-slate-50">{isRtl ? 'الفيديو' : 'Video'}</span>
                    {!isVideoGenEnabled && (
                      <span className="text-[11px] text-amber-300 bg-amber-500/15 border border-amber-400/30 px-1.5 py-0.5 rounded-full">
                        {isRtl ? 'غير متاح حالياً' : 'Unavailable'}
                      </span>
                    )}
                    <span className="font-mono tabular-nums text-[11px] text-amber-200 bg-white/[0.06] border border-white/10 px-1.5 py-0.5 rounded-full">
                      <span dir="ltr">{formatModelPrice(videoUnitCents)}</span> {isRtl ? 'للثانية' : '/ sec'}
                    </span>
                    {activeVideoModel && <OfferBadge model={activeVideoModel} isRtl={isRtl} compact />}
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

                {/* Top Scrollable Flow Cinema Stage OR Full Grid */}
                <div className="flex-1 overflow-y-auto px-3 py-2.5 space-y-2.5" onClick={() => flowPopover !== 'none' && setFlowPopover('none')}>
                  {reelsViewMode === 'gallery' ? (
                    <div id="reels-history-carousel" className="space-y-2">
                      <VideoHistoryCarousel
                        videos={generatedReels}
                        onSelectVideo={(reel) => {
                          setActiveFlowReelId(reel.id);
                          setPreviewVideoModal(reel);
                          setIsPlayingVideo(true);
                        }}
                        onSaveVideo={(reel) => {
                          handleSaveToDevice({
                            id: reel.id,
                            mediaType: 'video',
                            url: reel.videoUrl,
                            remoteUrl: reel.remoteUrl,
                            tempFilename: reel.tempFilename,
                            savedPath: reel.savedPath,
                            suggestedName: `latshin-video-${reel.id}`,
                          });
                        }}
                        onDeleteVideo={handleDeleteReel}
                        onCopyPrompt={(prompt, id) => handleCopy(prompt, id)}
                        copiedId={copiedId}
                        isRtl={isRtl}
                        videoTypeOptions={videoTypeOptions}
                        onGenerateNewClick={() => document.querySelector<HTMLTextAreaElement>('#latshin-video-prompt')?.focus()}
                      />
                    </div>
                  ) : (
                    <>
                      {/* Google Flow Full-Bleed Glassmorphic Video Viewport */}
                      {activeFlowReel ? (
                        <div className="relative glass-video-shell">
                          {activeFlowReel.videoUrl ? (
                            <GeneratedVideoPlayer
                              key={`stage-player-${activeFlowReel.id}-${activeFlowReel.videoUrl}`}
                              mediaId={activeFlowReel.id}
                              src={activeFlowReel.videoUrl}
                              fallbackSrc={activeFlowReel.remoteUrl}
                              mimeType={activeFlowReel.mimeType}
                              poster={activeFlowReel.thumbnail || undefined}
                              providerBadge={activeFlowReel.provider}
                              aspectBadge={`${activeFlowReel.duration} · ${activeFlowReel.aspectRatio}`}
                              statusBadge={
                                activeFlowReel.savedPath ? (
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-600/85 backdrop-blur-md border border-emerald-400/40 text-[11px] font-mono text-white">
                                    {isRtl ? 'محفوظ' : 'Saved'}
                                  </span>
                                ) : activeFlowReel.tempPath ? (
                                  <span className="px-2 py-0.5 rounded-full bg-amber-500/80 backdrop-blur-md border border-amber-300/40 text-[11px] font-mono text-black font-semibold">
                                    {isRtl ? 'غير محفوظ' : 'Not saved'}
                                  </span>
                                ) : null
                              }
                              autoPlay={false}
                              loop={true}
                              muted={isVideoMuted}
                              onMutedChange={setIsVideoMuted}
                              onFullscreen={() => {
                                setPreviewVideoDims(null);
                                setPreviewVideoModal(activeFlowReel);
                                setIsPlayingVideo(true);
                              }}
                              maxHeightClass="max-h-72"
                              isRtl={isRtl}
                              className="!rounded-none !border-0 !shadow-none !bg-transparent"
                            />
                          ) : activeFlowReel.thumbnail ? (
                            <div className="relative bg-black flex items-center justify-center min-h-[160px]">
                              <img
                                src={activeFlowReel.thumbnail}
                                alt={activeFlowReel.title}
                                referrerPolicy="no-referrer"
                                className="w-auto max-w-full h-auto max-h-72 object-contain mx-auto block"
                              />
                            </div>
                          ) : null}

                          {/* Flow Scenebuilder Floating Bottom Transport & Action Bar */}
                          <div className="p-2.5 bg-slate-950/60 backdrop-blur-xl border-t border-white/10 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-[13px] font-semibold text-[#e8eaed] truncate">{activeFlowReel.title}</div>
                                <div className="text-[11px] text-[#9aa0a6] truncate">{activeFlowReel.prompt}</div>
                                {(activeFlowReel.savedPath || activeFlowReel.tempPath) && (
                                  <div className="text-[11px] font-mono truncate mt-0.5 text-emerald-300/90">
                                    {activeFlowReel.savedPath
                                      ? `${isRtl ? 'محفوظ في:' : 'Saved:'} ${activeFlowReel.savedPath}`
                                      : `${isRtl ? 'ملف مؤقت:' : 'Temp:'} ${activeFlowReel.tempPath}`}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-1.5">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSaveToDevice({
                                      id: activeFlowReel.id,
                                      mediaType: 'video',
                                      url: activeFlowReel.videoUrl || activeFlowReel.thumbnail,
                                      remoteUrl: activeFlowReel.remoteUrl,
                                      tempFilename: activeFlowReel.tempFilename,
                                      savedPath: activeFlowReel.savedPath,
                                      suggestedName: activeFlowReel.tempFilename || `latshin-reel-${Date.now()}`,
                                    })
                                  }
                                  disabled={isSavingToDeviceId === activeFlowReel.id}
                                  className={`px-2.5 py-1 rounded-full text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-60 ${
                                    activeFlowReel.savedPath
                                      ? 'bg-emerald-500 hover:bg-emerald-400 text-[#071510]'
                                      : 'bg-[#e8eaed] hover:bg-white text-[#111315]'
                                  }`}
                                  title={isRtl ? 'حفظ الفيديو في المسار وتنزيله للجهاز' : 'Persist video to storage path & Save to Device'}
                                >
                                  {isSavingToDeviceId === activeFlowReel.id ? (
                                    <RefreshCw className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <Download className="w-3 h-3" />
                                  )}
                                  <span>{isRtl ? 'حفظ على الجهاز' : 'Save to Device'}</span>
                                </button>

                                {!isStandaloneNative && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openSaveToPathModal({
                                        mediaType: 'video',
                                        itemId: activeFlowReel.id,
                                        title: activeFlowReel.title,
                                        url: activeFlowReel.videoUrl || activeFlowReel.thumbnail,
                                        remoteUrl: activeFlowReel.remoteUrl,
                                        tempFilename: activeFlowReel.tempFilename,
                                        tempPath: activeFlowReel.tempPath,
                                        existingSavedPath: activeFlowReel.savedPath,
                                      })
                                    }
                                    className="px-2 py-1 rounded-full bg-[#24262b] hover:bg-[#303238] border border-white/10 text-[#e8eaed] text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors"
                                    title={isRtl ? 'حفظ الفيديو في مسار محدد' : 'Save video to custom path'}
                                  >
                                    <Save className="w-3 h-3" />
                                    <span>{isRtl ? 'مسار' : 'Path'}</span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => {
                                    setAttachedKeyframe({
                                      name: activeFlowReel.title.slice(0, 18) + '.jpg',
                                      url: activeFlowReel.thumbnail || '',
                                      size: '1.5 MB',
                                      type: 'image/jpeg',
                                    });
                                    setVideoFlowMode('frames_to_video');
                                    setVideoPrompt(activeFlowReel.prompt);
                                    showToast(isRtl ? 'تم تحميل اللقطة لتمديد المشهد' : 'Loaded frame to extend shot');
                                  }}
                                  className="px-2 py-1 rounded-full bg-[#24262b] hover:bg-[#303238] border border-white/10 text-[#e8eaed] text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>{isRtl ? 'تمديد' : 'Extend'}</span>
                                </button>

                                {activeFlowReel.thumbnail && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setAttachedFile({
                                        name: activeFlowReel.title.slice(0, 18) + '.jpg',
                                        url: activeFlowReel.thumbnail,
                                        size: '1.5 MB',
                                        type: 'image/jpeg',
                                      });
                                      setImageFlowMode('edit_image');
                                      soundFx.playTabSwitch();
                                      setCurrentTab('image_demo');
                                      showToast(isRtl ? 'تم فتح الإطار للتعديل' : 'Opened frame in Images');
                                    }}
                                    className="px-2 py-1 rounded-full bg-[#24262b] hover:bg-[#303238] border border-white/10 text-[#e8eaed] text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors"
                                  >
                                    <Wand2 className="w-3 h-3 text-[var(--lt-accent-300)]" />
                                    <span>{isRtl ? 'تعديل الإطار' : 'Edit Frame'}</span>
                                  </button>
                                )}
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPreviewVideoDims(null);
                                    setPreviewVideoModal(activeFlowReel);
                                    setIsPlayingVideo(true);
                                  }}
                                  className="w-7 h-7 rounded-full bg-[#24262b] hover:bg-[#303238] text-[#e8eaed] flex items-center justify-center cursor-pointer"
                                  title={isRtl ? 'تكبير' : 'Fullscreen'}
                                >
                                  <Maximize2 className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteReel(activeFlowReel.id)}
                                  className="w-7 h-7 rounded-full bg-[#24262b] hover:bg-rose-600/85 border border-white/10 hover:border-rose-400/50 text-rose-300 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                                  title={isRtl ? 'حذف الفيديو' : 'Delete video'}
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-2xl border border-white/10 bg-[#151619] p-6 text-center space-y-2">
                          <Film className="w-7 h-7 text-slate-400 mx-auto" />
                          <p className="text-xs font-medium text-slate-200">
                            {isRtl ? 'لا توجد مقاطع فيديو حالياً' : 'No generated videos'}
                          </p>
                          <p className="text-xs text-slate-400">
                            {isRtl ? 'اكتب وصفاً بالأسفل لتوليد فيديو جديد.' : 'Describe a scene below to generate a new video.'}
                          </p>
                        </div>
                      )}

                      {/* Google Flow Scenebuilder NLE Clip Track */}
                      <div className="rounded-2xl bg-[#151619] border border-white/[0.07] p-2 space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-[#9aa0a6] px-0.5">
                          <span className="font-medium text-[#c4c7c5]">
                            {isRtl ? 'مقاطعك' : 'Your clips'}
                          </span>
                          <span className="font-mono tabular-nums">
                            {generatedReels.length} {isRtl ? 'لقطات' : 'clips'}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                          {generatedReels.map((reel, idx) => {
                            const isSelected = activeFlowReel?.id === reel.id;
                            return (
                              <div
                                key={reel.id}
                                role="button"
                                tabIndex={0}
                                onClick={() => {
                                  setActiveFlowReelId(reel.id);
                                  setIsStageVideoPlaying(true);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    setActiveFlowReelId(reel.id);
                                    setIsStageVideoPlaying(true);
                                  }
                                }}
                                className={`relative shrink-0 w-24 rounded-xl overflow-hidden border transition-all text-start cursor-pointer bg-[#1c1d21] group ${
                                  isSelected
                                    ? 'border-[#e8eaed] ring-1 ring-[#e8eaed]/40'
                                    : 'border-white/10 opacity-70 hover:opacity-100'
                                }`}
                              >
                                <div className="relative h-11 bg-black">
                                  {reel.thumbnail ? (
                                    <img
                                      src={reel.thumbnail}
                                      alt={reel.title}
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : reel.videoUrl ? (
                                    <video
                                      preload="auto"
                                      muted
                                      playsInline
                                      className="w-full h-full object-cover"
                                    >
                                      <source
                                        src={`${reel.videoUrl}#t=0.1`}
                                        type={inferVideoMimeType(reel.videoUrl, reel.mimeType)}
                                      />
                                    </video>
                                  ) : null}
                                  <span className="absolute bottom-0.5 right-1 text-[11px] font-mono tabular-nums bg-black/75 text-[#e8eaed] px-1 rounded">
                                    {reel.duration}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDeleteReel(reel.id);
                                    }}
                                    className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/75 hover:bg-rose-600 text-slate-200 hover:text-white flex items-center justify-center opacity-85 group-hover:opacity-100 cursor-pointer transition-colors"
                                    title={isRtl ? 'حذف الفيديو' : 'Delete video'}
                                  >
                                    <Trash2 className="w-2.5 h-2.5" />
                                  </button>
                                </div>
                                <div className="px-1.5 py-1 text-[11px] text-[#e8eaed] truncate">
                                  0{idx + 1} · {reel.title}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* GOOGLE FLOW FLOATING VIDEO PROMPT DOCK */}
                <div className="shrink-0 px-2.5 pb-2 pt-1 relative">
                  {/* Floating Mode Selector Popover */}
                  {flowPopover === 'vid_mode' && (
                    <div className="mb-1.5 rounded-2xl bg-[#1e1f22] border border-white/12 p-1.5 shadow-2xl space-y-0.5 animate-fade-in">
                      {[
                        { id: 'text_to_video' as const, labelEn: 'Text to Video', labelAr: 'نص إلى فيديو', descEn: 'Generate video directly from your prompt (Wan 3.0)', descAr: 'توليد الفيديو مباشرة من الوصف النصي (Wan 3.0)', defaultModel: '' as HiggsfieldVideoModel },
                        { id: 'frames_to_video' as const, labelEn: 'Frames to Video', labelAr: 'إطار إلى فيديو', descEn: 'Animate a start frame guided by your prompt (Wan 3.0)', descAr: 'تحريك صورة مرجعية حسب وصفك (Wan 3.0)', defaultModel: '' as HiggsfieldVideoModel },
                        { id: 'avatar_lipsync' as const, labelEn: 'Avatar (Lip-Sync)', labelAr: 'أفاتار (مزامنة الشفاه)', descEn: 'Animate a portrait photo with uploaded spoken audio', descAr: 'رفع صورة شخصية وملف صوتي لمزامنة الشفاه', defaultModel: '' as HiggsfieldVideoModel },
                      ].map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => {
                            setVideoFlowMode(mode.id);
                            // keep the chosen model if it fits the mode, otherwise the admin's default for that kind
                            const wantsAvatar = mode.id === 'avatar_lipsync';
                            if (wantsAvatar !== modelCatalog.isAvatarModel(reelsVideoModel)) {
                              setReelsVideoModel(modelCatalog.defaultOf(wantsAvatar ? 'avatar' : 'video').model_id);
                            }
                            if (mode.id === 'frames_to_video' && !attachedKeyframe) setShowPresetKeyframes(true);
                            setFlowPopover('none');
                          }}
                          className={`w-full text-start px-3 py-2 rounded-xl transition-colors flex items-center justify-between cursor-pointer ${
                            videoFlowMode === mode.id ? 'bg-[#2c2e33] text-white' : 'text-[#c4c7c5] hover:bg-white/[0.05]'
                          }`}
                        >
                          <div>
                            <div className="text-[13px] font-semibold">{isRtl ? mode.labelAr : mode.labelEn}</div>
                            <div className="text-[11px] text-[#9aa0a6]">{isRtl ? mode.descAr : mode.descEn}</div>
                          </div>
                          {videoFlowMode === mode.id && <Check className="w-3.5 h-3.5 text-[var(--lt-accent-300)]" />}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Floating OpenRouter Video & Avatar Model Picker Popover */}
                  {flowPopover === 'vid_model' && (
                    <div className="mb-1.5 rounded-2xl bg-[#1e1f22] border border-white/12 p-1.5 shadow-2xl space-y-1 animate-fade-in">
                      <div className="flex items-center justify-between px-2 pt-0.5 text-[11px] text-[#9aa0a6]">
                        <span>{isRtl ? 'النموذج' : 'Model'}</span>
                        
                      </div>
                      {[...modelCatalog.models.video, ...modelCatalog.models.avatar].map((m) => (
                        <ModelPickerOption
                          key={m.model_id}
                          model={m}
                          isRtl={isRtl}
                          selected={reelsVideoModel === m.model_id}
                          onSelect={() => {
                            setReelsVideoModel(m.model_id);
                            if (m.kind === 'avatar') {
                              setVideoFlowMode('avatar_lipsync');
                            } else if (videoFlowMode === 'avatar_lipsync') {
                              setVideoFlowMode(attachedKeyframe ? 'frames_to_video' : 'text_to_video');
                            }
                            soundFx.playTabSwitch();
                            setFlowPopover('none');
                          }}
                        />
                      ))}
                    </div>
                  )}

                  {/* Floating Tune Popover (Camera Motion, Duration, FPS or Avatar Resolution) */}
                  {flowPopover === 'vid_tune' && (
                    <div className="mb-1.5 rounded-2xl bg-[#1e1f22] border border-white/12 p-2.5 shadow-2xl space-y-2 text-xs animate-fade-in">
                      {isAvatarSelected ? (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs text-[#9aa0a6]">{isRtl ? 'دقة إخراج الأفاتار:' : 'Avatar Output Resolution:'}</span>
                          <select
                            value={avatarResolution}
                            onChange={(e) => setAvatarResolution(e.target.value as '1080p' | '2K')}
                            className="bg-[#2a2b2f] border border-white/10 rounded-xl px-2.5 py-1.5 text-xs font-mono text-[#e8eaed] focus:outline-none"
                          >
                            <option value="1080p">1080p HD</option>
                            <option value="2K">2K Ultra</option>
                          </select>
                        </div>
                      ) : (
                        <>
                          <div className="grid grid-cols-3 gap-1.5">
                            <label className="space-y-1 block">
                              <span className="text-[11px] text-[#9aa0a6]">{isRtl ? 'الكاميرا' : 'Camera'}</span>
                              <select
                                value={cameraMotion}
                                onChange={(e) => setCameraMotion(e.target.value as any)}
                                className="w-full bg-[#2a2b2f] border border-white/10 rounded-xl px-1.5 py-1.5 text-xs text-[#e8eaed] focus:outline-none"
                              >
                                <option value="drone_orbit">{isRtl ? 'دوران' : 'Orbit'}</option>
                                <option value="pan_tracking">{isRtl ? 'تتبع' : 'Pan'}</option>
                                <option value="slow_zoom">{isRtl ? 'زووم' : 'Zoom'}</option>
                                <option value="handheld">{isRtl ? 'محمول' : 'Handheld'}</option>
                                <option value="static_tripod">{isRtl ? 'ثابت' : 'Tripod'}</option>
                              </select>
                            </label>
                            <label className="space-y-1 block">
                              <span className="text-[11px] text-[#9aa0a6]">{isRtl ? 'المدة' : 'Duration'}</span>
                              <select
                                value={videoDurationSec}
                                onChange={(e) => setVideoDurationSec(Number(e.target.value) as any)}
                                className="w-full bg-[#2a2b2f] border border-white/10 rounded-xl px-1.5 py-1.5 text-xs font-mono text-[#e8eaed] focus:outline-none"
                              >
                                <option value={5}>5s ({formatUsdCents(chargeCents(videoUnitCents, 5))})</option>
                                <option value={10}>10s ({formatUsdCents(chargeCents(videoUnitCents, 10))})</option>
                              </select>
                            </label>
                            <label className="space-y-1 block">
                              <span className="text-[11px] text-[#9aa0a6]">{isRtl ? 'الإطارات' : 'FPS'}</span>
                              <select
                                value={videoFps}
                                onChange={(e) => setVideoFps(e.target.value as any)}
                                className="w-full bg-[#2a2b2f] border border-white/10 rounded-xl px-1.5 py-1.5 text-xs font-mono text-[#e8eaed] focus:outline-none"
                              >
                                <option value="60fps">60fps</option>
                                <option value="24fps">24fps</option>
                              </select>
                            </label>
                          </div>
                          {attachedKeyframe && (
                            <div className="space-y-1 pt-1 border-t border-white/[0.08]">
                              <div className="flex justify-between text-[11px] text-[#9aa0a6]">
                                <span>{isRtl ? 'قوة الحركة' : 'Motion Intensity'}</span>
                                <span className="font-mono text-[var(--lt-accent-300)]">{keyframeMotionStrength}%</span>
                              </div>
                              <input
                                type="range"
                                min={25}
                                max={100}
                                step={5}
                                value={keyframeMotionStrength}
                                onChange={(e) => setKeyframeMotionStrength(Number(e.target.value))}
                                className="w-full accent-[var(--lt-accent-300)]"
                              />
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}

                  {/* Keyframe / Frame Tray */}
                  {showPresetKeyframes && !attachedKeyframe && (
                    <div className="mb-1.5 rounded-2xl bg-[#1e1f22] border border-white/12 p-2 space-y-1.5 shadow-2xl animate-fade-in">
                      <div className="flex items-center justify-between text-xs text-[#c4c7c5]">
                        <span>
                          {isAvatarSelected
                            ? (isRtl ? 'رفع صورة الشخصية لمزامنة الشفاه:' : 'Upload Character Photo (Avatar):')
                            : (isRtl ? 'إطار بداية الفيديو (Frames to Video):' : 'Select Start Frame:')}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              videoAttachmentInputRef.current?.click();
                              setShowPresetKeyframes(false);
                            }}
                            className="px-2 py-0.5 rounded-full bg-[#e8eaed] text-[#111315] font-semibold text-[11px] cursor-pointer"
                          >
                            {isRtl ? 'رفع صورة' : 'Upload'}
                          </button>
                          <button type="button" onClick={() => setShowPresetKeyframes(false)} className="text-[#9aa0a6] hover:text-white cursor-pointer">
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                        {presetKeyframes.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => handleSelectPresetKeyframe(preset)}
                            className="shrink-0 flex items-center gap-1.5 p-1 pr-2 rounded-xl bg-[#27282c] hover:bg-[#32343a] border border-white/10 text-xs text-[#e8eaed] cursor-pointer"
                          >
                            <img src={preset.url} alt={preset.nameEn} className="w-6 h-6 rounded-lg object-cover" />
                            <span>{isRtl ? preset.nameAr : preset.nameEn}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Inline Unavailable Notice Banner (when user tries to generate Reels while unavailable) */}
                  {unavailableBanner?.target === 'video' && (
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

                  {/* Signature Google Flow Floating Video Composer Box */}
                  <div className="rounded-[22px] bg-[#1e1f22] border border-white/[0.12] p-2.5 space-y-2 shadow-[0_-10px_30px_rgba(0,0,0,0.75)]">
                    {/* Top Row: Flow Video Mode Dropdown Pill + Active Model Picker Pill */}
                    <div className="flex items-center justify-between gap-1.5">
                      <button
                        type="button"
                        onClick={() => setFlowPopover(p => p === 'vid_mode' ? 'none' : 'vid_mode')}
                        className="px-2.5 py-1 rounded-full bg-[#2a2b2f] hover:bg-[#35373c] text-[#e8eaed] text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <span>{videoModeLabel}</span>
                        <ChevronDown className="w-3 h-3 text-[#9aa0a6]" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setFlowPopover(p => p === 'vid_model' ? 'none' : 'vid_model')}
                        className="px-2.5 py-1 rounded-full bg-[var(--lt-accent-300)]/15 hover:bg-[var(--lt-accent-300)]/25 border border-[var(--lt-accent-300)]/30 text-[var(--lt-accent-300)] text-xs font-medium flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <span className="truncate max-w-[125px]">{activeVideoModel ? ((isRtl ? activeVideoModel.name_ar : activeVideoModel.name) || activeVideoModel.name) : activeVideoModelMeta.shortName}</span>
                        {activeVideoModel?.offer && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" aria-label={isRtl ? 'عرض' : 'Offer'} />}
                        <ChevronDown className="w-3 h-3 shrink-0" />
                      </button>
                    </div>

                    {/* Avatar Lip-Sync Dual Upload Reference Strip (Character Photo + Audio Reference) */}
                    {isAvatarSelected && (
                      <div className="grid grid-cols-2 gap-1.5 bg-[#141518] border border-white/[0.08] rounded-xl p-1.5">
                        {/* Character Photo Upload Slot */}
                        {attachedKeyframe ? (
                          <div className="flex items-center gap-2 bg-[#1e2026] border border-[var(--lt-accent-300)]/40 rounded-lg p-1.5 min-w-0">
                            <img src={attachedKeyframe.url} alt={attachedKeyframe.name} className="w-8 h-8 rounded object-cover shrink-0" />
                            <div className="flex-1 min-w-0">
                              <div className="text-[11px] font-semibold text-white truncate">{attachedKeyframe.name}</div>
                              <div className="text-[11px] text-[var(--lt-accent-300)]">{isRtl ? 'صورة الشخصية' : 'Photo Ref'}</div>
                            </div>
                            <button
                              type="button"
                              onClick={handleRemoveKeyframe}
                              className="w-5 h-5 rounded-full bg-black/60 hover:bg-rose-600 text-slate-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                              title={isRtl ? 'إزالة الصورة' : 'Remove photo'}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => videoAttachmentInputRef.current?.click()}
                            className="flex items-center gap-2 border border-dashed border-white/20 hover:border-[var(--lt-accent-300)]/70 rounded-lg p-1.5 text-start text-[#c4c7c5] hover:text-white transition-colors cursor-pointer"
                          >
                            <div className="w-7 h-7 rounded-md bg-[#2a2b2f] flex items-center justify-center shrink-0 text-[var(--lt-accent-300)]">
                              <FileImage className="w-3.5 h-3.5" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-[11px] font-semibold truncate">{isRtl ? 'رفع صورة الشخصية' : 'Upload Photo'}</div>
                              <div className="text-[11px] text-[#9aa0a6] truncate">{isRtl ? 'مرجع الوجه' : 'Character ref'}</div>
                            </div>
                          </button>
                        )}

                        {/* Audio Reference Upload Slot + Player */}
                        {attachedAudioRef ? (
                          <div className="flex flex-col gap-1 bg-[#1e2026] border border-emerald-400/40 rounded-lg p-1.5 min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Volume2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                              <span className="text-[11px] font-semibold text-white truncate flex-1">{attachedAudioRef.name}</span>
                              {attachedAudioRef.durationSec && (
                                <span className="text-[11px] font-mono text-emerald-300 shrink-0">{attachedAudioRef.durationSec}s</span>
                              )}
                              <button
                                type="button"
                                onClick={handleRemoveAvatarAudio}
                                className="w-4 h-4 rounded-full bg-black/60 hover:bg-rose-600 text-slate-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                                title={isRtl ? 'إزالة الصوت' : 'Remove audio'}
                              >
                                <X className="w-2.5 h-2.5" />
                              </button>
                            </div>
                            <audio controls src={attachedAudioRef.url} className="w-full h-6 opacity-90" />
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => avatarAudioInputRef.current?.click()}
                            className="flex items-center gap-2 border border-dashed border-white/20 hover:border-emerald-400/70 rounded-lg p-1.5 text-start text-[#c4c7c5] hover:text-white transition-colors cursor-pointer"
                          >
                            <div className="w-7 h-7 rounded-md bg-[#2a2b2f] flex items-center justify-center shrink-0 text-emerald-400">
                              <Music className="w-3.5 h-3.5" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-[11px] font-semibold truncate">{isRtl ? 'رفع ملف صوتي' : 'Upload Audio'}</div>
                              <div className="text-[11px] text-[#9aa0a6] truncate">{isRtl ? 'مزامنة الشفاه' : 'MP3 / WAV / M4A'}</div>
                            </div>
                          </button>
                        )}
                      </div>
                    )}

                    {/* Middle Row: Start Frame Slot (Wan 3.0) + Clean Prompt Textarea */}
                    <div className="flex items-start gap-2">
                      {!isAvatarSelected && (attachedKeyframe ? (
                        <div className="relative shrink-0 w-11 h-11 rounded-xl overflow-hidden border border-[var(--lt-accent-300)]/60 bg-black">
                          <img src={attachedKeyframe.url} alt={attachedKeyframe.name} className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={handleRemoveKeyframe}
                            className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/80 text-white flex items-center justify-center hover:bg-rose-600 cursor-pointer"
                            title="Remove frame"
                          >
                            <X className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setFlowPopover('none');
                            setShowPresetKeyframes(prev => !prev);
                          }}
                          className="shrink-0 w-11 h-11 rounded-xl border border-dashed border-white/20 hover:border-[var(--lt-accent-300)]/70 bg-[#141518] flex flex-col items-center justify-center text-[#9aa0a6] hover:text-white transition-colors cursor-pointer"
                          title={isRtl ? 'إرفاق إطار بداية' : 'Attach start frame'}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span className="text-[11px]">{isRtl ? 'إطار' : 'Frame'}</span>
                        </button>
                      ))}

                      <textarea
                        id="latshin-video-prompt"
                        value={videoPrompt}
                        onChange={(e) => setVideoPrompt(e.target.value)}
                        rows={2}
                        placeholder={
                          isAvatarSelected
                            ? (isRtl ? 'توجيه إضافي لحركة وتعبيرات الأفاتار (اختياري)...' : 'Optional expression or camera notes for Avatar lip-sync...')
                            : (isRtl ? 'صف الفيديو الذي تريده…' : 'Describe the video you want…')
                        }
                        className="flex-1 bg-transparent text-[13px] text-[#e8eaed] placeholder-[#8e918f] resize-none focus:outline-none leading-snug pt-0.5"
                      />
                    </div>

                    {isGeneratingVideo && (
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] font-mono text-[var(--lt-accent-300)]">
                          <span className="truncate">{videoGenStatus}</span>
                          <span>{videoProgress}%</span>
                        </div>
                        <div className="w-full bg-black/60 rounded-full h-1 overflow-hidden">
                          <div className="bg-[var(--lt-accent-300)] h-full transition-all duration-300" style={{ width: `${videoProgress}%` }} />
                        </div>
                      </div>
                    )}

                    {/* Bottom Toolbar Row: Aspect/Resolution Pill + Duration Pill + Tune Button + Round Alabaster Send CTA */}
                    <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-white/[0.06]">
                      <div className="flex items-center gap-1 overflow-x-auto">
                        {isAvatarSelected ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setAvatarResolution(r => (r === '1080p' ? '2K' : '1080p'))}
                              className="bg-[#2a2b2f] hover:bg-[#35373c] rounded-full text-xs font-mono text-[#e8eaed] px-2.5 py-1 cursor-pointer"
                            >
                              {avatarResolution}
                            </button>
                            <span className="px-2 py-1 rounded-full bg-[#2a2b2f]/80 text-xs font-mono text-emerald-300">
                              {attachedAudioRef?.durationSec
                                ? `${Math.max(5, Math.min(30, attachedAudioRef.durationSec))}s · ${formatUsdCents(calculateVideoCostCents(Math.max(5, Math.min(30, attachedAudioRef.durationSec))))}`
                                : (isRtl ? 'مدة الصوت' : 'Audio Sync')}
                            </span>
                          </>
                        ) : (
                          <>
                            <select
                              value={videoAspectRatio}
                              onChange={(e) => setVideoAspectRatio(e.target.value as any)}
                              className="bg-[#2a2b2f] hover:bg-[#35373c] rounded-full text-xs font-mono text-[#e8eaed] px-2 py-1 focus:outline-none cursor-pointer"
                            >
                              <option value="9:16">9:16</option>
                              <option value="16:9">16:9</option>
                              <option value="1:1">1:1</option>
                            </select>

                            <button
                              type="button"
                              onClick={() => setVideoDurationSec(d => (d === 5 ? 10 : 5))}
                              className="px-2 py-1 rounded-full bg-[#2a2b2f] hover:bg-[#35373c] text-xs font-mono text-[#e8eaed] cursor-pointer"
                              title={isRtl ? 'تبديل المدة والتكلفة ($0.07/ث)' : 'Toggle duration ($0.07/sec)'}
                            >
                              {(videoDurationSec > 5 ? 10 : 5)}s · {formatUsdCents(calculateVideoCostCents(videoDurationSec > 5 ? 10 : 5))}
                            </button>
                          </>
                        )}

                        <button
                          type="button"
                          onClick={() => setFlowPopover(p => p === 'vid_tune' ? 'none' : 'vid_tune')}
                          className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                            flowPopover === 'vid_tune' ? 'bg-[var(--lt-accent-300)] text-[#111315]' : 'bg-[#2a2b2f] hover:bg-[#35373c] text-[#c4c7c5]'
                          }`}
                          title={isRtl ? 'ضبط الإعدادات' : 'Tune settings'}
                        >
                          <Sliders className="w-3 h-3" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={handleGenerateVideo}
                        disabled={isGeneratingVideo}
                        className={`w-8 h-8 rounded-full flex items-center justify-center shadow-md transition-all shrink-0 cursor-pointer ${
                          isVideoGenEnabled
                            ? 'bg-[#e8eaed] hover:bg-white text-[#111315]'
                            : 'bg-[#2e3035] hover:bg-[#3a3c42] text-[#9aa0a6] border border-white/10'
                        } disabled:opacity-45`}
                        title={
                          !isVideoGenEnabled
                            ? (isRtl ? 'توليد الفيديو غير متاح حالياً' : 'Not available right now')
                            : isAvatarSelected
                            ? (isRtl ? 'توليد فيديو أفاتار (Lip-Sync)' : 'Generate Avatar Lip-Sync')
                            : (isRtl ? 'توليد الفيديو' : 'Generate Video')
                        }
                      >
                        {isGeneratingVideo ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <ArrowUp className="w-4 h-4 stroke-[2.5]" />}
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
