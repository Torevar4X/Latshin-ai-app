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

export function ReportModal() {
  const {
    isRtl,
    onReportMessage,
    reportDetails,
    reportReason,
    reportingMessage,
    setReportDetails,
    setReportReason,
    setReportingMessage,
    showToast,
} = useMobileApp();
  return (
    <>
        {/* REPORT RESPONSE MODAL (FROSTED GLASS) */}
        {reportingMessage && (
          <div className="absolute inset-0 bg-black/75 backdrop-blur-md z-50 flex items-center justify-center p-4">
            <div className={`w-full glass-panel border border-white/20 rounded-3xl p-5 space-y-3.5 shadow-2xl ${isRtl ? 'font-arabic' : ''}`}>
              <div className="flex items-center justify-between pb-2 border-b border-white/10">
                <span className="text-xs font-bold text-red-400 flex items-center gap-1.5">
                  <Flag className="w-3.5 h-3.5" />
                  <span>{isRtl ? 'الإبلاغ عن إجابة الذكاء الاصطناعي' : 'Report AI Response'}</span>
                </span>
                <button onClick={() => setReportingMessage(null)} className="text-slate-400 hover:text-white transition-colors">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="text-[13px] text-slate-300">
                {isRtl ? 'يرجى تحديد سبب الإبلاغ لفحص الرد من قبل فريق المراجعة:' : 'Select reason for reporting this response to the moderation team:'}
              </div>

              <div className="space-y-1.5">
                {(['inaccurate', 'harmful', 'offensive'] as const).map((r) => (
                  <button
                    key={r}
                    onClick={() => setReportReason(r)}
                    className={`w-full text-left px-3.5 py-2 rounded-xl text-xs border transition-all ${
                      reportReason === r 
                        ? 'bg-red-500/25 border-red-500/50 text-red-200 font-semibold shadow-[0_0_12px_rgba(239,68,68,0.25)]' 
                        : 'bg-black/30 border-white/10 text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    {r === 'inaccurate' && (isRtl ? 'معلومات غير دقيقة علمياً' : 'Factually Inaccurate')}
                    {r === 'harmful' && (isRtl ? 'محتوى ضار أو خطر' : 'Harmful or Dangerous')}
                    {r === 'offensive' && (isRtl ? 'محتوى غير لائق' : 'Offensive Content')}
                  </button>
                ))}
              </div>

              <textarea
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder={isRtl ? 'ملاحظات إضافية (اختياري)...' : 'Additional comments (optional)...'}
                rows={2}
                className="w-full glass-input rounded-xl p-3 text-xs text-white placeholder-slate-400 focus:outline-none"
              />

              <div className="flex gap-2.5 pt-1">
                <button
                  onClick={() => {
                    onReportMessage(reportingMessage.id, reportReason, reportDetails);
                    setReportingMessage(null);
                    setReportDetails('');
                    showToast(isRtl ? 'تم تقديم البلاغ بنجاح وسيتم فحصه' : 'Report submitted for review');
                  }}
                  className="flex-1 py-1.5 px-3 bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white text-xs font-semibold rounded-lg shadow-sm transition-all cursor-pointer"
                >
                  {isRtl ? 'تأكيد البلاغ' : 'Submit Report'}
                </button>
                <button
                  onClick={() => setReportingMessage(null)}
                  className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-slate-300 text-xs rounded-lg transition-all cursor-pointer"
                >
                  {isRtl ? 'إلغاء' : 'Cancel'}
                </button>
              </div>
            </div>
          </div>
        )}

    </>
  );
}
