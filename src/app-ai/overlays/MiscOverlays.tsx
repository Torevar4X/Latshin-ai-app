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

export function MiscOverlays() {
  const {
    activeConvId,
    activeWatchVideo,
    conversations,
    getMessagesForConv,
    handleCopy,
    isAuthModalOpen,
    isRtl,
    isShareModalOpen,
    mediaLightboxState,
    setActiveWatchVideo,
    setIsAuthModalOpen,
    setIsShareModalOpen,
    setMediaLightboxState,
    showToast,
    updateUserProfile,
} = useMobileApp();
  return (
    <>
        {/* FULL-SCREEN MEDIA LIGHTBOX VIEWER (CHAT & MEDIA OVERLAY) */}
        <MediaLightbox
          isOpen={Boolean(mediaLightboxState)}
          items={mediaLightboxState?.items || []}
          initialIndex={mediaLightboxState?.index || 0}
          onClose={() => setMediaLightboxState(null)}
          isRtl={isRtl}
          onCopyPrompt={(txt) => handleCopy(txt, 'lightbox-prompt')}
          onNotify={(msg) => showToast(msg)}
        />

        {/* SHARE & EXPORT CONVERSATION MODAL */}
        <ShareChatModal
          isOpen={isShareModalOpen}
          onClose={() => setIsShareModalOpen(false)}
          conversations={conversations}
          activeConvId={activeConvId}
          getMessagesForConv={getMessagesForConv}
          isRtl={isRtl}
          onNotify={(msg) => showToast(msg)}
        />

        {/* AUTH MODAL (LOGIN & SIGNUP) */}
        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={() => setIsAuthModalOpen(false)}
          isRtl={isRtl}
          onSuccess={(u) => {
            updateUserProfile({ name: u.name, email: u.email, isSignedIn: true });
            soundFx.playReceive();
            showToast(isRtl ? `تم تسجيل الدخول بنجاح! مرحباً ${u.name}` : `Successfully logged in as ${u.name}`);
          }}
        />

        {/* IN-APP EXPLANATORY VIDEO PLAYER MODAL */}
        {activeWatchVideo && (
          <div
            className="absolute inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 animate-fade-in"
            onClick={() => setActiveWatchVideo(null)}
          >
            <div
              dir={isRtl ? 'rtl' : 'ltr'}
              className="w-full max-w-[350px] bg-slate-900 border border-white/20 rounded-2xl overflow-hidden shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-3 border-b border-white/10 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[12px] font-bold text-white truncate">
                    {activeWatchVideo.title}
                  </div>
                  <div className="text-xs text-slate-400 truncate">
                    {activeWatchVideo.channel}
                    {activeWatchVideo.duration ? ` · ${activeWatchVideo.duration}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveWatchVideo(null)}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white cursor-pointer shrink-0"
                  title={isRtl ? 'إغلاق' : 'Close'}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="aspect-video w-full bg-black">
                <iframe
                  src={
                    activeWatchVideo.embed_url ||
                    `https://www.youtube.com/embed/${activeWatchVideo.video_id}?autoplay=1&rel=0`
                  }
                  title={activeWatchVideo.title}
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>

              <div className="p-2.5 bg-slate-950/80 flex items-center justify-between gap-2 text-[13px]">
                <span className="text-slate-400 truncate">
                  {isRtl ? 'مقطع تعليمي مرتبط بسؤالك' : 'Related explanatory video'}
                </span>
                <a
                  href={activeWatchVideo.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-rose-200 font-semibold inline-flex items-center gap-1 shrink-0"
                >
                  <span>{isRtl ? 'فتح في YouTube' : 'Open YouTube'}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          </div>
        )}
    </>
  );
}
