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

export function SavePathModal() {
  const {
    handleConfirmSaveToPath,
    isRtl,
    isSavingToPath,
    saveFilenameInput,
    savePathModal,
    savePathResult,
    saveTargetDirInput,
    setSaveFilenameInput,
    setSavePathModal,
    setSaveTargetDirInput,
    showToast,
} = useMobileApp();
  return (
    <>
        {/* EXPLICIT SAVE-TO-PATH MODAL (TEMP CACHE -> DESTINATION PATH) */}
        {savePathModal && (
          <div className="absolute inset-0 bg-black/85 backdrop-blur-xl z-[60] flex items-center justify-center p-3.5 animate-fade-in">
            <div className={`w-full glass-panel border border-white/20 rounded-3xl p-4 space-y-3 shadow-2xl ${isRtl ? 'font-arabic' : ''}`}>
              <div className="flex items-center justify-between pb-2 border-b border-white/10">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0">
                    <FolderOpen className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs font-bold text-white truncate">
                      {isRtl ? 'حفظ الملف في مسار محدد' : 'Save File to Specific Path'}
                    </h3>
                    <p className="text-[11px] text-slate-400 truncate">
                      {savePathModal.title}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSavePathModal(null)}
                  className="p-1 hover:bg-white/10 rounded-xl text-slate-300 hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Temp File Status Box */}
              <div className="rounded-xl bg-amber-950/35 border border-amber-400/25 p-2.5 text-xs space-y-1">
                <div className="flex items-center gap-1.5 text-amber-200 font-semibold">
                  <HardDrive className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span>{isRtl ? 'موقع الحفظ المؤقت التلقائي:' : 'Auto Temporary File Location:'}</span>
                </div>
                <div className="font-mono text-[11px] text-amber-100/90 break-all">
                  {savePathModal.tempPath || (isRtl ? 'الوسائط المصدرية جاهزة للحفظ في المسار' : 'Source media ready to persist to path')}
                </div>
              </div>

              {/* Target Directory Input + Quick Path Presets */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-200 block">
                  {isRtl ? 'مسار المجلد المستهدف (Folder Path)' : 'Target Folder Path'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={saveTargetDirInput}
                  onChange={(e) => setSaveTargetDirInput(e.target.value)}
                  placeholder={savePathModal.mediaType === 'video' ? 'storage/saved/videos' : 'storage/saved/images'}
                  className="w-full bg-[#131418] border border-white/15 focus:border-emerald-400/60 rounded-xl px-2.5 py-2 text-[13px] font-mono text-white focus:outline-none"
                />
                <div className="flex items-center gap-1 flex-wrap pt-0.5">
                  {[
                    savePathModal.mediaType === 'video' ? 'storage/saved/videos' : 'storage/saved/images',
                    'exports',
                    '/tmp/latshin-saved',
                  ].map((presetDir) => (
                    <button
                      key={presetDir}
                      type="button"
                      onClick={() => setSaveTargetDirInput(presetDir)}
                      className={`px-2 py-0.5 rounded-lg text-[11px] font-mono border transition-colors cursor-pointer ${
                        saveTargetDirInput === presetDir
                          ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200'
                          : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {presetDir}
                    </button>
                  ))}
                </div>
              </div>

              {/* Filename Input */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-200 block">
                  {isRtl ? 'اسم الملف (Filename)' : 'Filename'}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={saveFilenameInput}
                  onChange={(e) => setSaveFilenameInput(e.target.value)}
                  className="w-full bg-[#131418] border border-white/15 focus:border-emerald-400/60 rounded-xl px-2.5 py-2 text-[13px] font-mono text-white focus:outline-none"
                />
              </div>

              {/* Confirmed Saved Banner */}
              {savePathResult && (
                <div className="rounded-xl bg-emerald-950/60 border border-emerald-400/40 p-2.5 space-y-1.5 text-xs">
                  <div className="flex items-center gap-1.5 text-emerald-300 font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{isRtl ? 'تم حفظ الملف بنجاح في المسار:' : 'File successfully saved to path:'}</span>
                  </div>
                  <div dir="ltr" className="font-mono text-[11px] text-white break-all bg-black/40 px-2 py-1 rounded-lg">
                    {savePathResult.savedPath}
                  </div>
                </div>
              )}

              {/* Actions */}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleConfirmSaveToPath}
                  disabled={isSavingToPath}
                  className="flex-1 py-2 px-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 text-white text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer"
                >
                  {isSavingToPath ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isSavingToPath
                      ? (isRtl ? 'جاري الحفظ...' : 'Saving...')
                      : (isRtl ? 'حفظ في هذا المسار' : 'Save to Path')}
                  </span>
                </button>

                {savePathResult?.savedPath && (
                  <button
                    type="button"
                    onClick={async () => {
                      const dl = await downloadMediaSafely({
                        id: savePathModal.itemId,
                        mediaType: savePathModal.mediaType,
                        url: savePathModal.url,
                        remoteUrl: savePathModal.remoteUrl,
                        tempFilename: savePathModal.tempFilename,
                        savedPath: savePathResult.savedPath,
                        filename: saveFilenameInput || undefined,
                      });
                      if (!dl.success) {
                        showToast(dl.error || (isRtl ? 'تعذر تنزيل الملف' : 'Download failed'));
                      } else {
                        showToast(isRtl ? `تم تنزيل: ${dl.filename}` : `Downloaded: ${dl.filename}`);
                      }
                    }}
                    className="py-2 px-3 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 border border-white/15 transition-colors cursor-pointer"
                    title={isRtl ? 'تنزيل نسخة صالحة على جهازك' : 'Download verified copy to device'}
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

    </>
  );
}
