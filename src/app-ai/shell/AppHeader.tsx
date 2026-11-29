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

export function AppHeader() {
  const {
    creditBalanceCents,
    isMaintenanceMode,
    isRtl,
    selectedAvatarPreset,
    setIsAuthModalOpen,
    setIsDrawerOpen,
    setIsSettingsOpen,
    setShowSubscriptionModal,
    setSubscriptionNotice,
    toastMessage,
    userProfile,
    unreadCount,
    setCurrentTab,
} = useMobileApp();
  const hasCredit = creditBalanceCents > 0;
  return (
    <>
      {/* In-app toast */}
      {toastMessage && (
        <div
          role="status"
          className="absolute top-16 inset-x-4 z-50 rounded-2xl bg-[var(--lt-surface-2)] border border-white/10 px-4 py-3 text-sm text-slate-100 text-center animate-fade-in"
        >
          {toastMessage}
        </div>
      )}

      {/* Maintenance banner */}
      {isMaintenanceMode && (
        <div className="mx-4 mt-2 rounded-xl bg-amber-500/10 px-3 py-2 text-[13px] text-amber-300 flex items-center justify-center gap-2 z-20">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{isRtl ? 'التطبيق في وضع الصيانة مؤقتاً' : 'Latshin AI is in maintenance mode'}</span>
        </div>
      )}

      {/* App bar */}
      <header className="h-14 shrink-0 flex items-center justify-between gap-2 px-3 z-20">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            onClick={() => setIsDrawerOpen(true)}
            className="w-10 h-10 flex items-center justify-center rounded-full text-slate-300 hover:bg-white/5 transition-colors shrink-0"
            aria-label={isRtl ? 'القائمة' : 'Menu'}
            title={isRtl ? 'القائمة' : 'Menu'}
          >
            <Menu className="w-5 h-5" />
          </button>
          <h1 className="text-[17px] font-semibold text-slate-50 truncate">
            {isRtl ? 'لاتشين' : 'Latshin'}
            <span className="text-slate-400 font-normal"> AI</span>
          </h1>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => {
              setSubscriptionNotice(null);
              setShowSubscriptionModal(true);
            }}
            className={`h-8 flex items-center gap-1.5 px-3 rounded-full text-[13px] font-medium tabular-nums transition-colors ${
              hasCredit
                ? 'bg-white/5 text-slate-200 hover:bg-white/10'
                : 'bg-[var(--lt-accent-600)]/15 text-[var(--lt-accent-300)] hover:bg-[var(--lt-accent-600)]/25'
            }`}
            title={isRtl ? 'المحفظة' : 'Wallet'}
          >
            <Wallet className="w-4 h-4 shrink-0" />
            <span dir="ltr">{hasCredit ? formatUsdCents(creditBalanceCents) : isRtl ? 'شحن' : 'Top up'}</span>
          </button>

          <button
            onClick={() => setCurrentTab('inbox')}
            className="relative w-10 h-10 flex items-center justify-center rounded-full text-slate-300 hover:bg-white/5 transition-colors shrink-0"
            title={isRtl ? 'الإشعارات' : 'Notifications'}
            aria-label={
              unreadCount > 0
                ? isRtl
                  ? `الإشعارات، ${unreadCount} جديد`
                  : `Notifications, ${unreadCount} new`
                : isRtl
                  ? 'الإشعارات'
                  : 'Notifications'
            }
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 end-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[11px] font-semibold leading-[18px] text-center tabular-nums ring-2 ring-[var(--lt-bg)]">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          <button
            onClick={() => (userProfile.isSignedIn ? setIsSettingsOpen(true) : setIsAuthModalOpen(true))}
            className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-white/5 transition-colors shrink-0"
            title={userProfile.isSignedIn ? userProfile.name : isRtl ? 'تسجيل الدخول' : 'Sign in'}
            aria-label={userProfile.isSignedIn ? userProfile.name : isRtl ? 'تسجيل الدخول' : 'Sign in'}
          >
            <span className="w-8 h-8 rounded-full overflow-hidden flex items-center justify-center bg-white/5">
              {userProfile.isSignedIn ? (
                userProfile.customAvatarUrl ? (
                  <img src={userProfile.customAvatarUrl} alt="" className="w-full h-full object-cover" />
                ) : (
                  (() => {
                    const AvatarIcon = selectedAvatarPreset.icon;
                    return (
                      <span className={`w-full h-full bg-gradient-to-br ${selectedAvatarPreset.gradient} flex items-center justify-center text-white`}>
                        <AvatarIcon className="w-4 h-4" />
                      </span>
                    );
                  })()
                )
              ) : (
                <UserIcon className="w-4 h-4 text-slate-300" />
              )}
            </span>
          </button>

          <button
            onClick={() => setIsSettingsOpen(true)}
            className="w-10 h-10 flex items-center justify-center rounded-full text-slate-300 hover:bg-white/5 transition-colors shrink-0"
            title={isRtl ? 'الإعدادات' : 'Settings'}
            aria-label={isRtl ? 'الإعدادات' : 'Settings'}
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>
    </>
  );
}

