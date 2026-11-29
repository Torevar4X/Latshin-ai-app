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

export function BottomNav() {
  const {
    currentTab,
    isRtl,
    setCurrentTab,
    unreadCount,
    modelCatalog,
} = useMobileApp();
  const offerOn = {
    image_demo: modelCatalog.models.image.some((m) => m.offer),
    video_demo: [...modelCatalog.models.video, ...modelCatalog.models.avatar].some((m) => m.offer),
  } as Record<string, boolean>;
  const tabs = [
    { id: 'chat' as const, icon: MessageCircle, ar: 'المحادثة', en: 'Chat' },
    { id: 'image_demo' as const, icon: Image, ar: 'الصور', en: 'Images' },
    { id: 'video_demo' as const, icon: Film, ar: 'الفيديو', en: 'Video' },
    { id: 'inbox' as const, icon: Bell, ar: 'الإشعارات', en: 'Notifications' },
  ];
  return (
    <nav
      className="shrink-0 h-[68px] flex items-stretch justify-around px-2 border-t border-white/[0.06] bg-[var(--lt-bg)] z-20"
      aria-label={isRtl ? 'التنقل الرئيسي' : 'Main navigation'}
    >
      {tabs.map(({ id, icon: Icon, ar, en }) => {
        const active = currentTab === id;
        return (
          <button
            key={id}
            onClick={() => {
              if (!active) {
                soundFx.playTabSwitch();
                setCurrentTab(id);
              }
            }}
            aria-current={active ? 'page' : undefined}
            className="flex-1 flex flex-col items-center justify-center gap-1 text-xs"
          >
            <span
              className={`w-14 h-8 rounded-full flex items-center justify-center transition-colors ${
                active ? 'bg-[var(--lt-accent-600)]/20 text-[var(--lt-accent-200)]' : 'text-slate-400'
              }`}
            >
              <span className="relative">
                <Icon className="w-5 h-5" strokeWidth={active ? 2.2 : 1.8} />
                {offerOn[id] && (
                  <span
                    className="absolute -top-1 -end-1.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[var(--lt-bg)]"
                    aria-label={isRtl ? 'يوجد عرض' : 'Offer available'}
                  />
                )}
                {id === 'inbox' && unreadCount > 0 && (
                  <span className="absolute -top-1.5 -end-2 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-semibold leading-4 text-center tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </span>
            </span>
            <span className={active ? 'text-slate-100 font-medium' : 'text-slate-400'}>{isRtl ? ar : en}</span>
          </button>
        );
      })}
    </nav>
  );
}
