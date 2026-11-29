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

export function VideoLightbox() {
  const {
    handleCopy,
    handleDeleteReel,
    handleSaveToDevice,
    isRtl,
    isSavingToDeviceId,
    isVideoMuted,
    openSaveToPathModal,
    previewVideoDims,
    previewVideoModal,
    setIsVideoMuted,
    setPreviewVideoDims,
    setPreviewVideoModal,
    isStandaloneNative,
} = useMobileApp();
  return (
    <>
        {/* VIDEO LIGHTBOX PLAYER MODAL (FLEXIBLE TO NATURAL VIDEO SIZE) */}
        {previewVideoModal && (
          <div className="absolute inset-0 bg-black/85 backdrop-blur-xl z-50 flex items-center justify-center p-3.5 animate-fade-in">
            <div className={`w-full max-h-[94%] glass-panel border border-white/20 rounded-3xl p-4 space-y-3 shadow-2xl flex flex-col overflow-y-auto ${isRtl ? 'font-arabic' : ''}`}>
              {/* Modal Top Bar */}
              <div className="flex items-center justify-between pb-2 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399] animate-pulse"></span>
                  <span className="text-xs font-bold text-white tracking-tight">
                    {isRtl ? 'معاينة الفيديو بكامل الدقة' : 'Full-Resolution Video Preview'}
                  </span>
                </div>
                <button 
                  onClick={() => setPreviewVideoModal(null)} 
                  className="p-1 hover:bg-white/10 rounded-xl text-slate-300 hover:text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Dedicated Flexible Video Player adapting to natural video resolution & aspect ratio */}
              <div className="rounded-2xl overflow-hidden border border-white/15 bg-black shadow-inner mx-auto w-full">
                {previewVideoModal.videoUrl ? (
                  <GeneratedVideoPlayer
                    key={`modal-player-${previewVideoModal.id}-${previewVideoModal.videoUrl}`}
                    mediaId={previewVideoModal.id}
                    src={previewVideoModal.videoUrl}
                    fallbackSrc={previewVideoModal.remoteUrl}
                    mimeType={previewVideoModal.mimeType}
                    poster={previewVideoModal.thumbnail || undefined}
                    providerBadge={previewVideoModal.provider || (isRtl ? 'توليد بالوصف' : 'Prompt-based')}
                    aspectBadge={`${previewVideoModal.aspectRatio} · ${previewVideoModal.fps}`}
                    autoPlay={true}
                    loop={true}
                    muted={isVideoMuted}
                    onMutedChange={setIsVideoMuted}
                    onDimensionsDetected={(w, h) => setPreviewVideoDims({ width: w, height: h })}
                    maxHeightClass="max-h-[390px]"
                    isRtl={isRtl}
                  />
                ) : (
                  <div className="relative bg-black flex items-center justify-center min-h-[150px]">
                    <img 
                      src={previewVideoModal.thumbnail} 
                      alt={previewVideoModal.prompt} 
                      referrerPolicy="no-referrer"
                      className="w-auto max-w-full h-auto max-h-[390px] object-contain mx-auto block" 
                    />
                  </div>
                )}
              </div>

              {/* Video Prompt & Motion Metadata */}
              <div className="bg-black/30 border border-white/10 rounded-xl p-3 space-y-2 text-xs">
                <div className="text-slate-200 text-[13px] leading-relaxed font-sans">
                  {previewVideoModal.prompt}
                </div>
                <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-white/10 text-xs text-slate-400 font-mono">
                  <div>Engine: <span className="text-white">{previewVideoModal.provider}</span></div>
                  <div>Ratio: <span className="text-white">{previewVideoModal.aspectRatio}</span></div>
                  <div>Size: <span className="text-white">{previewVideoDims ? `${previewVideoDims.width} × ${previewVideoDims.height}` : previewVideoModal.duration}</span></div>
                  <div>Status: <span className={previewVideoModal.savedPath ? 'text-emerald-300' : 'text-amber-300'}>{previewVideoModal.savedPath ? (isRtl ? 'محفوظ نهائياً' : 'Saved') : (isRtl ? 'كاش مؤقت' : 'Temp Cache')}</span></div>
                </div>
                {previewVideoModal.savedPath && (
                  <div dir="ltr" className="text-[11px] text-emerald-300 font-mono pt-0.5 break-all">
                    ✓ {previewVideoModal.savedPath}
                  </div>
                )}
                {previewVideoModal.hasAttachment && (
                  <div className="text-xs text-cyan-300 font-mono pt-1 flex items-center gap-1">
                    <Check className="w-3 h-3 text-cyan-400" />
                    <span>Guided by keyframe: {previewVideoModal.attachmentName || 'source'} ({previewVideoModal.motionStrength || 80}% motion)</span>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    handleSaveToDevice({
                      id: previewVideoModal.id,
                      mediaType: 'video',
                      url: previewVideoModal.videoUrl || previewVideoModal.thumbnail,
                      remoteUrl: previewVideoModal.remoteUrl,
                      tempFilename: previewVideoModal.tempFilename,
                      savedPath: previewVideoModal.savedPath,
                      suggestedName: previewVideoModal.tempFilename || `latshin-ai-reel-${previewVideoModal.typeKey}-${Date.now()}`,
                    })
                  }
                  disabled={isSavingToDeviceId === previewVideoModal.id}
                  className="flex-1 py-2 px-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-60 text-white text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 shadow-[0_0_15px_rgba(16,185,129,0.4)] transition-all cursor-pointer"
                >
                  {isSavingToDeviceId === previewVideoModal.id ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>{isRtl ? 'حفظ على الجهاز' : 'Save to Device'}</span>
                </button>

                {!isStandaloneNative && (
                  <button
                    type="button"
                    onClick={() => {
                      openSaveToPathModal({
                        mediaType: 'video',
                        itemId: previewVideoModal.id,
                        title: previewVideoModal.title,
                        url: previewVideoModal.videoUrl || previewVideoModal.thumbnail,
                        remoteUrl: previewVideoModal.remoteUrl,
                        tempFilename: previewVideoModal.tempFilename,
                        tempPath: previewVideoModal.tempPath,
                        existingSavedPath: previewVideoModal.savedPath,
                      });
                    }}
                    className="py-2 px-3 bg-white/10 hover:bg-white/20 text-slate-200 text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 border border-white/10 transition-colors cursor-pointer"
                    title={isRtl ? 'اختيار مسار الحفظ المخصص' : 'Save to Path...'}
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isRtl ? 'مسار' : 'Path'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    handleCopy(previewVideoModal.prompt, previewVideoModal.id);
                  }}
                  className="py-2 px-3 bg-white/10 hover:bg-white/20 text-slate-200 text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 border border-white/10 transition-colors cursor-pointer"
                  title={isRtl ? 'نسخ' : 'Copy prompt'}
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => handleDeleteReel(previewVideoModal.id)}
                  className="py-2 px-3 bg-rose-500/15 hover:bg-rose-600/80 text-rose-300 hover:text-white text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 border border-rose-400/30 transition-colors cursor-pointer"
                  title={isRtl ? 'حذف الفيديو' : 'Delete video'}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

    </>
  );
}
