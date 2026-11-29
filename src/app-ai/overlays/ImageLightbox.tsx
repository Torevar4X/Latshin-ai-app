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

export function ImageLightbox() {
  const {
    handleCopy,
    handleDeleteImage,
    handleSaveToDevice,
    isRtl,
    isSavingToDeviceId,
    openSaveToPathModal,
    previewImageDims,
    previewImageModal,
    setPreviewImageDims,
    setPreviewImageModal,
    isStandaloneNative,
} = useMobileApp();
  return (
    <>
        {/* IMAGE LIGHTBOX MODAL (FROSTED GLASS) */}
        {previewImageModal && (
          <div className="absolute inset-0 bg-black/85 backdrop-blur-xl z-50 flex items-center justify-center p-3.5 animate-fade-in">
            <div className={`w-full max-h-[92%] glass-panel border border-white/20 rounded-3xl p-4 space-y-3.5 shadow-2xl flex flex-col overflow-y-auto ${isRtl ? 'font-arabic' : ''}`}>
              <div className="flex items-center justify-between pb-2 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-purple-400 shadow-[0_0_8px_#c084fc]"></span>
                  <span className="text-xs font-bold text-white tracking-tight">
                    {isRtl ? 'معاينة الصورة بكامل الدقة' : 'Full-Resolution Preview'}
                  </span>
                </div>
                <button 
                  onClick={() => setPreviewImageModal(null)} 
                  className="p-1 hover:bg-white/10 rounded-xl text-slate-300 hover:text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Flexible High-res Image Container adapting to natural aspect ratio */}
              <div className="relative rounded-2xl overflow-hidden border border-white/15 bg-black/85 shadow-inner flex items-center justify-center min-h-[150px]">
                <img 
                  src={previewImageModal.url} 
                  alt={previewImageModal.prompt} 
                  referrerPolicy="no-referrer"
                  onLoad={(e) => {
                    const imgEl = e.currentTarget;
                    if (imgEl.naturalWidth && imgEl.naturalHeight) {
                      setPreviewImageDims({ width: imgEl.naturalWidth, height: imgEl.naturalHeight });
                    }
                  }}
                  className="w-auto max-w-full h-auto max-h-[410px] object-contain mx-auto block" 
                />
                <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-1 pointer-events-none">
                  <span className="bg-purple-600/80 backdrop-blur-md border border-purple-400/40 text-white text-xs font-semibold px-2.5 py-0.5 rounded-full shadow-md truncate">
                    {previewImageModal.styleModelName || 'Grok Imagine 2.0'}
                  </span>
                  {previewImageDims && (
                    <span className="bg-black/70 backdrop-blur-md border border-white/20 text-purple-200 text-[11px] font-mono px-2 py-0.5 rounded-full shrink-0">
                      {previewImageDims.width}×{previewImageDims.height}px
                    </span>
                  )}
                </div>
              </div>

              {/* Image Metadata */}
              <div className="bg-black/30 border border-white/10 rounded-xl p-3 space-y-1.5 text-xs">
                <div className="text-slate-200 text-[13px] leading-relaxed font-sans">
                  {previewImageModal.prompt}
                </div>
                <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-white/10 text-xs text-slate-400 font-mono">
                  <div>Engine: <span className="text-white">{previewImageModal.provider}</span></div>
                  <div>Ratio: <span className="text-white">{previewImageModal.aspectRatio}</span></div>
                  <div>Size: <span className="text-white">{previewImageDims ? `${previewImageDims.width} × ${previewImageDims.height}` : previewImageModal.quality}</span></div>
                  <div>Status: <span className={previewImageModal.savedPath ? 'text-emerald-300' : 'text-amber-300'}>{previewImageModal.savedPath ? (isRtl ? 'محفوظ نهائياً' : 'Saved') : (isRtl ? 'كاش مؤقت' : 'Temp Cache')}</span></div>
                </div>
                {previewImageModal.savedPath && (
                  <div dir="ltr" className="text-[11px] text-emerald-300 font-mono pt-0.5 break-all">
                    ✓ {previewImageModal.savedPath}
                  </div>
                )}
                {previewImageModal.styleModelName && (
                  <div className="text-xs text-purple-300 font-mono pt-1 flex items-center gap-1 border-t border-white/5">
                    <Sparkles className="w-3 h-3 text-purple-400 shrink-0" />
                    <span>{isRtl ? 'نموذج التوليد المطبق:' : 'Applied Model:'} <span className="text-purple-100 font-semibold">{previewImageModal.styleModelName}</span></span>
                  </div>
                )}
                {previewImageModal.hasAttachment && (
                  <div className="text-xs text-emerald-400 font-mono pt-0.5">
                    ✓ {isRtl ? `موجه بالصورة المرجعية: ${previewImageModal.attachmentName || 'sketch'} (بنسبة ${previewImageModal.referenceStrength || 75}%)` : `Guided by reference: ${previewImageModal.attachmentName || 'sketch'} (${previewImageModal.referenceStrength || 75}%)`}
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex gap-2 pt-1 flex-wrap">
                <button
                  type="button"
                  onClick={() =>
                    handleSaveToDevice({
                      id: previewImageModal.id,
                      mediaType: 'image',
                      url: previewImageModal.url,
                      remoteUrl: previewImageModal.remoteUrl,
                      tempFilename: previewImageModal.tempFilename,
                      savedPath: previewImageModal.savedPath,
                      suggestedName: previewImageModal.tempFilename || `latshin-ai-${previewImageModal.typeKey}-${Date.now()}`,
                    })
                  }
                  disabled={isSavingToDeviceId === previewImageModal.id}
                  className="flex-1 py-2 px-3 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 disabled:opacity-60 text-white text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer"
                >
                  {isSavingToDeviceId === previewImageModal.id ? (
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
                        mediaType: 'image',
                        itemId: previewImageModal.id,
                        title: previewImageModal.prompt.slice(0, 32),
                        url: previewImageModal.url,
                        remoteUrl: previewImageModal.remoteUrl,
                        tempFilename: previewImageModal.tempFilename,
                        tempPath: previewImageModal.tempPath,
                        existingSavedPath: previewImageModal.savedPath,
                      });
                    }}
                    className="py-2 px-3 bg-white/10 hover:bg-white/20 text-slate-200 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 border border-white/10 transition-colors cursor-pointer"
                    title={isRtl ? 'اختيار مسار الحفظ المخصص' : 'Save to Path...'}
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isRtl ? 'مسار' : 'Path'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    handleCopy(previewImageModal.prompt, previewImageModal.id);
                  }}
                  className="py-2 px-3 bg-white/10 hover:bg-white/20 text-slate-200 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 border border-white/10 transition-colors cursor-pointer"
                  title={isRtl ? 'نسخ' : 'Copy prompt'}
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => handleDeleteImage(previewImageModal.id)}
                  className="py-2 px-3 bg-rose-500/15 hover:bg-rose-600/80 text-rose-300 hover:text-white text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 border border-rose-400/30 transition-colors cursor-pointer"
                  title={isRtl ? 'حذف الصورة' : 'Delete image'}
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
