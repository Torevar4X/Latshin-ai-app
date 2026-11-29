import React, { useState, useEffect, useRef, useMemo } from 'react';
import { openExternalUrl, useAppNotifications } from '../services/notifications';
import { chargeCents, formatModelPrice, useModelCatalog } from '../services/modelCatalog';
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
import { Conversation, Message, SubscriptionTier, FeatureFlag, Announcement, PaymentMethod, PromoCode, ResearchVideo, BarcodeScanData, CreditPack } from '../types';
import { INITIAL_PAYMENT_METHODS } from '../data/mockData';
import {
  FREE_TIER_MESSAGE_LIMIT,
  FREE_TIER_IMAGE_LIMIT,
  IMAGE_COST_CENTS,
  VIDEO_COST_PER_SECOND_CENTS,
  DEFAULT_PROMO_BONUS_CENTS,
  formatUsdCents,
  formatResetCountdown,
  calculateVideoCostCents,
} from '../utils/billingPricing';
import { soundFx } from '../utils/audioEffects';
import { MarkdownMessage, extractMarkdownImages } from '../components/common/MarkdownMessage';
import { VideoHistoryCarousel } from './components/VideoHistoryCarousel';
import { GeneratedVideoPlayer } from './components/GeneratedVideoPlayer';
import { ChatVideoPlayer } from '../components/common/ChatVideoPlayer';
import { MediaLightbox, MediaLightboxItem } from '../components/common/MediaLightbox';
import { ShareChatModal } from '../components/common/ShareChatModal';
import { NotebookResponseCard, SavedNotebookNote } from './components/NotebookResponseCard';
import { BarcodeScanner } from './components/BarcodeScanner';
import { AuthModal } from '../components/common/AuthModal';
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
} from '../services/higgsfieldApiService';
import {
  cacheGeneratedImageUri,
  cacheGeneratedVideoUri,
  getCachedGeneratedImages,
  getCachedGeneratedVideos,
  markCachedMediaSaved,
  removeCachedMediaEntry,
} from '../services/tempMediaCacheService';
import { inferVideoMimeType } from '../utils/videoMime';

export interface MobileAppSimulatorProps {
  tiers: SubscriptionTier[];
  featureFlags: FeatureFlag[];
  announcements: Announcement[];
  conversations: Conversation[];
  messages: Record<string, Message[]>;
  onSendMessage: (
    conversationId: string,
    text: string,
    tierId?: string,
    imageAttachment?: { dataUrl: string; mimeType: string; fileName?: string },
    enableResearch?: boolean
  ) => Promise<string>;
  onReportMessage: (messageId: string, reason: string, details: string) => void;
  onSignOut?: () => void;
  minAppVersion: string;
  onCreateConversation?: (title?: string) => string;
  onUpdateConversationTitle?: (convId: string, newTitle: string) => void;
  onTogglePinConversation?: (convId: string) => void;
  onDeleteConversation?: (convId: string) => string;
  paymentMethods?: PaymentMethod[];
  promoCodes?: PromoCode[];
  onRecordPayment?: (payload: {
    tierId: string;
    tierName: string;
    amountCents: number;
    creditsAddedCents?: number;
    paymentMethodId: string;
    paymentMethodName: string;
    referenceCode: string;
    promoCodeUsed?: string;
    barcodeData?: BarcodeScanData;
  }) => void;
  creditBalanceCents?: number;
  freeMessagesRemaining?: number;
  freeImagesRemaining?: number;
  /** ISO time when the free daily allowance (30 messages + 3 images) refills. */
  freeTierResetsAt?: string | null;
  onConsumeMessage?: () => void;
  onConsumeImage?: () => { usedFree: boolean; chargedCents: number };
  onConsumeVideo?: (durationSec: number) => { chargedCents: number };
  onResetBillingQuota?: () => void;
  onAddTestCredits?: (amountCents?: number) => void;
  isStandaloneNative?: boolean;
}

/**
 * All state + handlers for the mobile app. Screens read them through MobileAppContext.
 */
export function useMobileAppController({
  tiers,
  featureFlags,
  announcements,
  conversations,
  messages,
  onSendMessage,
  onReportMessage,
  onSignOut,
  minAppVersion,
  onCreateConversation,
  onUpdateConversationTitle,
  onTogglePinConversation,
  onDeleteConversation,
  paymentMethods,
  promoCodes = [],
  onRecordPayment,
  creditBalanceCents: externalCreditBalanceCents,
  freeMessagesRemaining: externalFreeMessagesRemaining,
  freeImagesRemaining: externalFreeImagesRemaining,
  freeTierResetsAt = null,
  onConsumeMessage,
  onConsumeImage,
  onConsumeVideo,
  onResetBillingQuota,
  onAddTestCredits,
  isStandaloneNative = false,
}: MobileAppSimulatorProps) {
  // App state
  const [currentTab, setCurrentTab] = useState<'chat' | 'image_demo' | 'video_demo' | 'inbox'>('chat');
  const [activeConvId, setActiveConvId] = useState<string>(conversations[0]?.id || 'conv-1');
  const [editingConvId, setEditingConvId] = useState<string | null>(null);
  const [editingTitleText, setEditingTitleText] = useState<string>('');
  const [deletingConvId, setDeletingConvId] = useState<string | null>(null);
  const [inputMessage, setInputMessage] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingDelta, setStreamingDelta] = useState('');
  const [isJustSent, setIsJustSent] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isSoundOn, setIsSoundOn] = useState<boolean>(() => soundFx.isEnabled());

  // Credit-Based Billing & Free Starter Quotas (30 messages + 3 images free; $0.05/img, $0.07/s video)
  const [localCreditBalanceCents, setLocalCreditBalanceCents] = useState<number>(0);
  const [localFreeMessages, setLocalFreeMessages] = useState<number>(FREE_TIER_MESSAGE_LIMIT);
  const [localFreeImages, setLocalFreeImages] = useState<number>(FREE_TIER_IMAGE_LIMIT);
  const creditBalanceCents = externalCreditBalanceCents ?? localCreditBalanceCents;
  const freeMessagesRemaining = externalFreeMessagesRemaining ?? localFreeMessages;
  const freeImagesRemaining = externalFreeImagesRemaining ?? localFreeImages;
  const [showSubscriptionModal, setShowSubscriptionModal] = useState<boolean>(false);
  const [subscriptionNotice, setSubscriptionNotice] = useState<string | null>(null);

  // Dynamic Checkout & Payment Methods (synced with Web Admin Panel)
  const enabledPaymentMethods = useMemo(() => {
    const list = paymentMethods ?? INITIAL_PAYMENT_METHODS;
    return [...list]
      .filter((m) => m.is_enabled)
      .sort((a, b) => a.sort_order - b.sort_order);
  }, [paymentMethods]);

  const [checkoutTargetPack, setCheckoutTargetPack] = useState<CreditPack | null>(null);
  const [selectedPaymentMethodId, setSelectedPaymentMethodId] = useState<string>('');
  const [cardHolder, setCardHolder] = useState<string>('Tariq Mansour');
  const [cardNumber, setCardNumber] = useState<string>('4242 4242 4242 4242');
  const [cardExpiry, setCardExpiry] = useState<string>('12/28');
  const [cardCvc, setCardCvc] = useState<string>('424');
  const [paymentRefInput, setPaymentRefInput] = useState<string>('');
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [isProcessingPayment, setIsProcessingPayment] = useState<boolean>(false);
  const [copiedHandle, setCopiedHandle] = useState<boolean>(false);
  const [failedMobileLogoIds, setFailedMobileLogoIds] = useState<Record<string, boolean>>({});
  const [showBarcodeScanner, setShowBarcodeScanner] = useState<boolean>(false);
  const [scannedBarcodeData, setScannedBarcodeData] = useState<BarcodeScanData | null>(null);
  const [customTopUpAmount, setCustomTopUpAmount] = useState<string>('10.00');
  const [customAmountError, setCustomAmountError] = useState<string | null>(null);

  const isQrOrBarcodeMethod = (m: PaymentMethod) =>
    Boolean(m.qr_code_url?.trim()) ||
    Boolean(m.supports_barcode) ||
    m.id === 'pm-wallet-barcode' ||
    m.id === 'pm-mobile-card-qr' ||
    /barcode|\bqr\b/i.test(`${m.name} ${m.provider_label}`);

  const isManualCardMethod = (m: PaymentMethod) =>
    m.category === 'card' && !isQrOrBarcodeMethod(m);

  const handleProceedWithCustomAmount = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = customTopUpAmount.replace(/[^0-9.]/g, '');
    const parsed = parseFloat(cleaned);
    if (!Number.isFinite(parsed) || parsed < 1) {
      setCustomAmountError(
        isRtl
          ? 'يرجى إدخال مبلغ صحيح لا يقل عن $1.00.'
          : 'Please enter a valid payment amount of at least $1.00.'
      );
      return;
    }
    if (parsed > 1000) {
      setCustomAmountError(
        isRtl
          ? 'الحد الأقصى للدفعة الواحدة هو $1,000.00.'
          : 'Maximum single payment amount is $1,000.00.'
      );
      return;
    }
    const amountCents = Math.round(parsed * 100);
    setCustomAmountError(null);
    const customPack: CreditPack = {
      id: `pack-custom-${amountCents}`,
      name: `${formatUsdCents(amountCents)} Credit Top-Up`,
      name_ar: `شحن رصيد بقيمة ${formatUsdCents(amountCents)}`,
      amount_cents: amountCents,
      credits_cents: amountCents,
      description: `~${Math.floor(amountCents / IMAGE_COST_CENTS)} images or ~${Math.floor(amountCents / VIDEO_COST_PER_SECOND_CENTS)}s video`,
      description_ar: `يكفي حتى ${Math.floor(amountCents / IMAGE_COST_CENTS)} صورة أو ${Math.floor(amountCents / VIDEO_COST_PER_SECOND_CENTS)} ثانية فيديو`,
    };
    handleStartCreditTopUpCheckout(customPack);
  };

  const handleBarcodeScanSuccess = (scan: BarcodeScanData) => {
    setScannedBarcodeData(scan);
    setPaymentRefInput(scan.raw_value);
    setCheckoutError(null);
    setShowBarcodeScanner(false);
    soundFx.playTabSwitch();
    showToast(
      isRtl
        ? `تمت قراءة (${scan.format}): ${scan.raw_value}`
        : `Decoded ${scan.format}: ${scan.raw_value}`
    );
  };

  useEffect(() => {
    setFailedMobileLogoIds({});
  }, [paymentMethods]);

  useEffect(() => {
    if (enabledPaymentMethods.length === 0) {
      setSelectedPaymentMethodId('');
      return;
    }
    const stillValid = enabledPaymentMethods.some((m) => m.id === selectedPaymentMethodId);
    if (!stillValid) {
      const def = enabledPaymentMethods.find((m) => m.is_default) || enabledPaymentMethods[0];
      setSelectedPaymentMethodId(def.id);
    }
  }, [enabledPaymentMethods, selectedPaymentMethodId]);

  // Localization (English LTR vs Arabic RTL)
  // Arabic-first: default to Arabic, remember the user's choice
  const [language, setLanguage] = useState<'en' | 'ar'>(() => {
    try {
      return localStorage.getItem('latshin_app_language') === 'en' ? 'en' : 'ar';
    } catch {
      return 'ar';
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('latshin_app_language', language);
    } catch {}
    document.documentElement.lang = language;
  }, [language]);
  const isRtl = language === 'ar';

  // Interactive Font Preset Options
  type FontPresetKey = 'modern_tech' | 'cairo_classic' | 'geometric_modern';
  const [fontPreset, setFontPreset] = useState<FontPresetKey>(() => {
    try {
      return (localStorage.getItem('latshin_font_preset') as FontPresetKey) || 'modern_tech';
    } catch {
      return 'modern_tech';
    }
  });

  const fontOptions: {
    id: FontPresetKey;
    titleAr: string;
    titleEn: string;
    descAr: string;
    descEn: string;
    userClass: string;
    aiClass: string;
    userFontName: string;
    aiFontName: string;
    badgeAr?: string;
    badgeEn?: string;
  }[] = [
    {
      id: 'modern_tech',
      titleAr: 'عصري فائق التقنية (IBM Plex & Alexandria)',
      titleEn: 'Modern Tech (IBM Plex & Alexandria)',
      descAr: 'الخط الأحدث، فائق الوضوح وسلس القراءة مع تباين ممتاز للأكواد والشروحات',
      descEn: 'Ultra-crisp reading flow with optimal line spacing for code & science',
      userClass: 'font-user-msg',
      aiClass: 'font-ai-msg',
      userFontName: 'IBM Plex Sans Arabic',
      aiFontName: 'Alexandria Editorial',
      badgeAr: 'موصى به',
      badgeEn: 'RECOMMENDED',
    },
    {
      id: 'cairo_classic',
      titleAr: 'كايرو الكلاسيكي الأصيل (Cairo Pro)',
      titleEn: 'Classic Cairo Pro',
      descAr: 'خط عربي كلاسيكي متزن ومألوف بتصميم أنيق ومريح للعين',
      descEn: 'Familiar, well-balanced Arabic editorial font standard',
      userClass: 'font-arabic',
      aiClass: 'font-arabic',
      userFontName: 'Cairo Bold / Regular',
      aiFontName: 'Cairo SemiBold',
      badgeAr: 'كلاسيكي',
      badgeEn: 'CLASSIC',
    },
    {
      id: 'geometric_modern',
      titleAr: 'نمط رقمي مستقبلي (Plus Jakarta & Alexandria)',
      titleEn: 'Futuristic Digital (Plus Jakarta & Alexandria)',
      descAr: 'طابع رقمي مستقبلي يناسب واجهات ومنتجات الذكاء الاصطناعي',
      descEn: 'Futuristic geometric aesthetic tailored for AI design suites',
      userClass: 'font-display',
      aiClass: 'font-ai-msg',
      userFontName: 'Plus Jakarta Sans',
      aiFontName: 'Alexandria Editorial',
      badgeAr: 'رقمي',
      badgeEn: 'DIGITAL',
    },
  ];

  const currentFontPreset = fontOptions.find(f => f.id === fontPreset) || fontOptions[0];

  const handleSelectFontPreset = (presetId: FontPresetKey) => {
    setFontPreset(presetId);
    try {
      localStorage.setItem('latshin_font_preset', presetId);
    } catch (e) {}
    soundFx.playTabSwitch();
    showToast(isRtl ? 'تم تطبيق نمط الخط الجديد' : 'Font style updated');
  };

  // Drawers and Modals
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [reportingMessage, setReportingMessage] = useState<Message | null>(null);
  const [reportReason, setReportReason] = useState<'harmful' | 'inaccurate' | 'offensive'>('inaccurate');
  const [reportDetails, setReportDetails] = useState('');
  const [showAiDisclosure, setShowAiDisclosure] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Interactive Notebook Search & Saved Study Notes State
  const [isChatSearchOpen, setIsChatSearchOpen] = useState(false);
  const [chatSearchQuery, setChatSearchQuery] = useState('');
  const [isNotesDrawerOpen, setIsNotesDrawerOpen] = useState(false);
  const [savedNotes, setSavedNotes] = useState<SavedNotebookNote[]>(() => {
    try {
      const raw = localStorage.getItem('latshin_saved_notes');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  });

  const toggleSaveNotebookNote = (
    noteId: string,
    payload: { title: string; summary: string; keyPoints: string[] }
  ) => {
    setSavedNotes((prev) => {
      const exists = prev.some((n) => n.id === noteId);
      const next = exists
        ? prev.filter((n) => n.id !== noteId)
        : [
            {
              id: noteId,
              title: payload.title,
              summary: payload.summary,
              keyPoints: payload.keyPoints,
              conversationId: activeConvId,
              createdAt: new Date().toISOString(),
            },
            ...prev,
          ];
      try {
        localStorage.setItem('latshin_saved_notes', JSON.stringify(next));
      } catch {}
      showToast(
        exists
          ? isRtl
            ? 'تمت إزالة الملاحظة من المفكرة'
            : 'Removed from Study Notes'
          : isRtl
          ? 'تم حفظ الملخص في مفكرة الدراسة'
          : 'Saved synthesis to Study Notes'
      );
      return next;
    });
  };

  // User Name & Profile Selector State
  interface UserProfileState {
    name: string;
    email: string;
    avatarId: string;
    customAvatarUrl?: string;
    isSignedIn: boolean;
  }

  const PROFILE_AVATARS = [
    { id: 'avatar-1', labelAr: 'أكاديمي', labelEn: 'Scholar', gradient: 'from-cyan-500 to-blue-600', icon: GraduationCap },
    { id: 'avatar-2', labelAr: 'مبدع', labelEn: 'Creator', gradient: 'from-violet-500 to-indigo-600', icon: Sparkles },
    { id: 'avatar-3', labelAr: 'مستكشف', labelEn: 'Explorer', gradient: 'from-emerald-500 to-teal-600', icon: Compass },
    { id: 'avatar-4', labelAr: 'احترافي', labelEn: 'Pro', gradient: 'from-amber-500 to-orange-600', icon: Crown },
    { id: 'avatar-5', labelAr: 'مصمم', labelEn: 'Studio', gradient: 'from-rose-500 to-pink-600', icon: Camera },
    { id: 'avatar-6', labelAr: 'ذكي', labelEn: 'Visionary', gradient: 'from-sky-400 to-indigo-500', icon: Wand2 },
  ];

  const [userProfile, setUserProfile] = useState<UserProfileState>(() => {
    try {
      const saved = localStorage.getItem('latshin_user_profile');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed.name === 'string') {
          return {
            name: parsed.name || 'Tariq Mansour',
            email: parsed.email || 'tariq.mansour@latshin.edu',
            avatarId: parsed.avatarId || 'avatar-1',
            customAvatarUrl: parsed.customAvatarUrl,
            isSignedIn: parsed.isSignedIn !== false,
          };
        }
      }
    } catch {}
    return {
      name: 'Tariq Mansour',
      email: 'tariq.mansour@latshin.edu',
      avatarId: 'avatar-1',
      isSignedIn: true,
    };
  });

  const [isEditingProfileName, setIsEditingProfileName] = useState(false);
  const [profileNameDraft, setProfileNameDraft] = useState(userProfile.name);
  const profileFileInputRef = useRef<HTMLInputElement>(null);

  const updateUserProfile = (patch: Partial<UserProfileState>) => {
    setUserProfile(prev => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem('latshin_user_profile', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  useEffect(() => {
    const handleClerkUserSync = (ev: Event) => {
      const detail = (ev as CustomEvent<{
        isSignedIn?: boolean;
        name?: string;
        email?: string;
        imageUrl?: string;
      }>).detail;
      if (!detail) return;
      if (detail.isSignedIn) {
        updateUserProfile({
          isSignedIn: true,
          ...(detail.name ? { name: detail.name } : {}),
          ...(detail.email ? { email: detail.email } : {}),
        });
        setIsAuthModalOpen(false);
      }
    };
    window.addEventListener('latshin:clerk-user-updated', handleClerkUserSync);
    return () => window.removeEventListener('latshin:clerk-user-updated', handleClerkUserSync);
  }, []);

  const selectedAvatarPreset = PROFILE_AVATARS.find(a => a.id === userProfile.avatarId) || PROFILE_AVATARS[0];

  // Phase 2 Image Studio Types & State
  type ImageTypeKey = 
    | 'advertising'      // صورة إعلانية
    | 'educational'      // صورة تعليمية
    | 'sketch'           // صورة سكيتش
    | 'photorealistic'   // واقعية فوتوغرافية
    | 'cinematic'        // لقطة سينمائية
    | '3d_render'        // ثلاثية الأبعاد
    | 'anime'            // أنمي / كرتون
    | 'logo';            // شعار / أيقونة

  interface GeneratedImageItem {
    id: string;
    url: string;
    remoteUrl?: string;
    tempFilename?: string;
    tempPath?: string;
    savedPath?: string;
    prompt: string;
    engineeredPrompt?: string;
    styleModelName?: string;
    provider: string;
    typeKey: ImageTypeKey;
    aspectRatio: string;
    lighting: string;
    quality: string;
    hasAttachment?: boolean;
    attachmentName?: string;
    attachmentPreview?: string;
    referenceStrength?: number;
    createdTime: string;
  }

  const [selectedImageType] = useState<ImageTypeKey>('photorealistic');
  const [selectedImageModel, setSelectedImageModel] = useState<HiggsfieldImageModel>('x-ai/grok-imagine-image-2.0');
  const [imagePrompt, setImagePrompt] = useState('');
  const [imageProvider, setImageProvider] = useState<string>('OpenRouter / xAI Grok 2.0');
  const [aspectRatio, setAspectRatio] = useState<'auto' | '1:1' | '1:2' | '2:1' | '3:2' | '2:3' | '4:3' | '3:4' | '16:9' | '9:16' | '21:9'>('auto');
  const [lightingMood, setLightingMood] = useState<'studio' | 'neon' | 'golden_hour' | 'cinematic_dark'>('studio');
  const [qualityPreset, setQualityPreset] = useState<'HD 1080p' | 'Ultra 4K' | '8K Studio HDR'>('Ultra 4K');
  const [grokQuality, setGrokQuality] = useState<'auto' | 'low' | 'medium'>('medium');
  const [grokResolution, setGrokResolution] = useState<'1k' | '2k'>('1k');
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);
  const [imageGenProgress, setImageGenProgress] = useState(0);
  const [imageGenStatus, setImageGenStatus] = useState('');

  // Attachment / Reference File States (1st = Primary/Product, optional 2nd = Model/Extra ref)
  const [attachedFile, setAttachedFile] = useState<{ name: string; url: string; remoteUrl?: string; size: string; type: string } | null>(null);
  const [attachedSecondFile, setAttachedSecondFile] = useState<{ name: string; url: string; remoteUrl?: string; size: string; type: string } | null>(null);
  const [referenceStrength, setReferenceStrength] = useState<number>(75);
  const [showPresetAttachments, setShowPresetAttachments] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const secondFileInputRef = useRef<HTMLInputElement>(null);

  // Lightbox Modal for Full Image View & Natural Aspect/Resolution Tracking
  const [previewImageModal, setPreviewImageModal] = useState<GeneratedImageItem | null>(null);
  const [previewImageDims, setPreviewImageDims] = useState<{ width: number; height: number } | null>(null);
  const [isSavingToDeviceId, setIsSavingToDeviceId] = useState<string | null>(null);

  const defaultSeedImages: GeneratedImageItem[] = [];

  const [generatedImages, setGeneratedImages] = useState<GeneratedImageItem[]>(() => {
    const cached = getCachedGeneratedImages<GeneratedImageItem>().filter((c) => !c.id.startsWith('img-seed'));
    if (!cached.length) return defaultSeedImages;
    const cachedIds = new Set(cached.map(c => c.id));
    return [...cached, ...defaultSeedImages.filter(s => !cachedIds.has(s.id))];
  });
  const [activeFlowImageId, setActiveFlowImageId] = useState<string>(() => {
    const cached = getCachedGeneratedImages<GeneratedImageItem>();
    return cached[0]?.id || '';
  });
  const imageViewMode = 'grid' as 'scenebuilder' | 'grid';
  const setImageViewMode = (_mode: 'scenebuilder' | 'grid') => {};
  const [imageFlowMode, setImageFlowMode] = useState<'text_to_image' | 'edit_image'>('text_to_image');
  const [videoFlowMode, setVideoFlowMode] = useState<'text_to_video' | 'frames_to_video' | 'avatar_lipsync'>('text_to_video');
  const [flowPopover, setFlowPopover] = useState<'none' | 'img_mode' | 'img_model' | 'img_tune' | 'vid_mode' | 'vid_model' | 'vid_tune'>('none');

  // Phase 2 Video Studio Types & State
  type VideoTypeKey = 
    | 'commercial_promo'  // فيديو إعلاني وترويجي
    | 'educational_sim'   // فيديو تعليمي ومحاكاة علمية
    | 'cinematic_drone'   // لقطة سينمائية ودرون
    | 'sketch_timelapse'  // تحريك سكيتش وتايم لابس
    | '3d_turntable'      // مجسم ثلاثي الأبعاد ودوران 360
    | 'vertical_reels'    // ريلز وشورتس سريع للميديا
    | 'ai_presenter'      // مقدم رقمي وشخصية ذكية
    | 'anime_vfx';        // أنمي ومؤثرات بصرية

  interface GeneratedReelItem {
    id: string;
    title: string;
    prompt: string;
    typeKey: VideoTypeKey;
    thumbnail: string;
    videoUrl?: string;
    remoteUrl?: string;
    tempFilename?: string;
    tempPath?: string;
    savedPath?: string;
    mimeType?: string;
    duration: string;
    durationSec: number;
    fps: string;
    aspectRatio: '9:16' | '16:9' | '1:1';
    cameraMotion: string;
    provider: string;
    hasAttachment?: boolean;
    attachmentName?: string;
    attachmentPreview?: string;
    motionStrength?: number;
    createdTime: string;
  }

  const [selectedVideoType, setSelectedVideoType] = useState<VideoTypeKey>('cinematic_drone');
  const [videoPrompt, setVideoPrompt] = useState('');
  const [videoProvider, setVideoProvider] = useState<string>('Latshin Video Engine');
  const [videoAspectRatio, setVideoAspectRatio] = useState<'9:16' | '16:9' | '1:1'>('9:16');
  const [cameraMotion, setCameraMotion] = useState<'drone_orbit' | 'pan_tracking' | 'slow_zoom' | 'handheld' | 'static_tripod'>('drone_orbit');
  const [videoDurationSec, setVideoDurationSec] = useState<5 | 10 | 15>(10);
  const [videoFps, setVideoFps] = useState<'24fps' | '60fps'>('60fps');
  const [isGeneratingVideo, setIsGeneratingVideo] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [videoGenStatus, setVideoGenStatus] = useState('');

  // Keyframe & Avatar Photo/Audio Reference Attachment States (Image-to-Video & Lip-Sync)
  const [attachedKeyframe, setAttachedKeyframe] = useState<{ name: string; url: string; size: string; type: string } | null>(null);
  const [attachedAudioRef, setAttachedAudioRef] = useState<{ name: string; url: string; size: string; type: string; durationSec?: number } | null>(null);
  const [avatarResolution, setAvatarResolution] = useState<'1080p' | '2K'>('1080p');
  const [keyframeMotionStrength, setKeyframeMotionStrength] = useState<number>(80);
  const [showPresetKeyframes, setShowPresetKeyframes] = useState(false);
  const videoAttachmentInputRef = useRef<HTMLInputElement>(null);
  const avatarAudioInputRef = useRef<HTMLInputElement>(null);

  // Lightbox Modal for Full Video View & Dynamic Natural Dimensions
  const [previewVideoModal, setPreviewVideoModal] = useState<GeneratedReelItem | null>(null);
  const [previewVideoDims, setPreviewVideoDims] = useState<{ width: number; height: number } | null>(null);
  const [isPlayingVideo, setIsPlayingVideo] = useState(true);
  const [isVideoMuted, setIsVideoMuted] = useState(false);

  // Full-Screen Chat & Media Lightbox State
  const [mediaLightboxState, setMediaLightboxState] = useState<{
    items: MediaLightboxItem[];
    index: number;
  } | null>(null);
  const chatMediaInputRef = useRef<HTMLInputElement>(null);
  const [isShareModalOpen, setIsShareModalOpen] = useState<boolean>(false);

  // Selected OpenRouter AI model for Reels & Avatar Studio
  const [reelsVideoModel, setReelsVideoModel] = useState<HiggsfieldVideoModel>('alibaba/wan-3.0');

  // Models, prices and offers from Web Admin → Model pricing
  const modelCatalog = useModelCatalog(Boolean(userProfile.isSignedIn));
  // Keep the selected models valid when the admin hides / adds models
  useEffect(() => {
    const img = modelCatalog.models.image;
    if (img.length && !img.some((m) => m.model_id === selectedImageModel)) setSelectedImageModel(modelCatalog.defaultOf('image').model_id);
    const vids = [...modelCatalog.models.video, ...modelCatalog.models.avatar];
    if (vids.length && !vids.some((m) => m.model_id === reelsVideoModel)) {
      setReelsVideoModel((modelCatalog.isAvatarModel(reelsVideoModel) ? modelCatalog.defaultOf('avatar') : modelCatalog.defaultOf('video')).model_id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelCatalog.models]);
  /** Price (fractional cents) per image of the selected image model, after offers */
  const imageUnitCents = modelCatalog.unitCents(selectedImageModel, 'image');
  const imageChargeCents = chargeCents(imageUnitCents);
  const reelsViewMode = 'gallery' as 'flow' | 'gallery';
  const setReelsViewMode = (_mode: 'flow' | 'gallery') => {};
  const [activeFlowReelId, setActiveFlowReelId] = useState<string>(() => {
    const cached = getCachedGeneratedVideos<GeneratedReelItem>();
    return cached[0]?.id || 'reel-seed-1';
  });
  const [isStageVideoPlaying, setIsStageVideoPlaying] = useState<boolean>(false);
  const stageVideoRef = useRef<HTMLVideoElement>(null);

  // Explicit Save-to-Path Modal State (Temp Cache -> Chosen Destination Path)
  const [savePathModal, setSavePathModal] = useState<{
    mediaType: 'image' | 'video';
    itemId: string;
    title: string;
    url: string;
    remoteUrl?: string;
    tempFilename?: string;
    tempPath?: string;
    existingSavedPath?: string;
  } | null>(null);
  const [saveTargetDirInput, setSaveTargetDirInput] = useState<string>('storage/saved/videos');
  const [saveFilenameInput, setSaveFilenameInput] = useState<string>('');
  const [isSavingToPath, setIsSavingToPath] = useState<boolean>(false);
  const [savePathResult, setSavePathResult] = useState<{
    savedPath: string;
    downloadUrl?: string;
  } | null>(null);

  const openSaveToPathModal = (params: {
    mediaType: 'image' | 'video';
    itemId: string;
    title: string;
    url: string;
    remoteUrl?: string;
    tempFilename?: string;
    tempPath?: string;
    existingSavedPath?: string;
  }) => {
    const ext = params.mediaType === 'video' ? '.mp4' : '.png';
    const suggestedName = params.tempFilename
      ? params.tempFilename
      : `latshin-${params.mediaType}-${Date.now()}${ext}`;
    setSavePathModal(params);
    setSaveTargetDirInput(params.mediaType === 'video' ? 'storage/saved/videos' : 'storage/saved/images');
    setSaveFilenameInput(suggestedName);
    setSavePathResult(params.existingSavedPath ? { savedPath: params.existingSavedPath } : null);
  };

  const handleConfirmSaveToPath = async () => {
    if (!savePathModal) return;
    setIsSavingToPath(true);
    try {
      const resp = await saveGeneratedMediaToPath({
        tempFilename: savePathModal.tempFilename,
        remoteUrl: savePathModal.url || savePathModal.remoteUrl,
        mediaType: savePathModal.mediaType,
        targetDir: saveTargetDirInput.trim() || (savePathModal.mediaType === 'video' ? 'storage/saved/videos' : 'storage/saved/images'),
        filename: saveFilenameInput.trim(),
      });

      if (!resp.success || !resp.savedPath) {
        showToast(resp.error || (isRtl ? 'تعذر الحفظ في المسار المحدد' : 'Failed to save to specified path'));
        return;
      }

      if (savePathModal.mediaType === 'video') {
        setGeneratedReels(prev =>
          prev.map(r => (r.id === savePathModal.itemId ? { ...r, savedPath: resp.savedPath } : r))
        );
        setPreviewVideoModal(prev =>
          prev && prev.id === savePathModal.itemId ? { ...prev, savedPath: resp.savedPath } : prev
        );
        markCachedMediaSaved('video', savePathModal.itemId, resp.savedPath);
      } else {
        setGeneratedImages(prev =>
          prev.map(img => (img.id === savePathModal.itemId ? { ...img, savedPath: resp.savedPath } : img))
        );
        setPreviewImageModal(prev =>
          prev && prev.id === savePathModal.itemId ? { ...prev, savedPath: resp.savedPath } : prev
        );
        markCachedMediaSaved('image', savePathModal.itemId, resp.savedPath);
      }

      if (resp.filename) {
        setSaveFilenameInput(resp.filename);
      }

      setSavePathResult({
        savedPath: resp.savedPath,
        downloadUrl: resp.downloadUrl,
      });
      soundFx.playReceive();
      showToast(isRtl ? `تم الحفظ في: ${resp.savedPath}` : `Saved to: ${resp.savedPath}`);
    } finally {
      setIsSavingToPath(false);
    }
  };

  // Dedicated 'Save to Device' Action:
  // 1) Triggers final persistence from temporary cache to permanent local storage path (/api/media/save)
  // 2) Downloads the verified format-matched binary file onto the user's device
  const handleSaveToDevice = async (params: {
    id: string;
    mediaType: 'image' | 'video';
    url?: string;
    remoteUrl?: string;
    tempFilename?: string;
    savedPath?: string;
    suggestedName?: string;
  }) => {
    if (isSavingToDeviceId === params.id) return;
    setIsSavingToDeviceId(params.id);
    try {
      const persistedPath = params.savedPath;
      const persistedFilename = params.suggestedName || params.tempFilename || `latshin-${params.mediaType}-${Date.now()}`;

      const dlResp = await downloadMediaSafely({
        id: params.id,
        mediaType: params.mediaType,
        url: params.url,
        remoteUrl: params.remoteUrl,
        tempFilename: params.tempFilename,
        savedPath: persistedPath,
        filename: persistedFilename,
      });

      if (!dlResp.success) {
        if (dlResp.error) console.warn('[save] failed:', dlResp.error);
        showToast(isRtl ? 'تعذّر حفظ الملف. تحقق من الاتصال وحاول مرة أخرى.' : 'Couldn’t save the file. Check your connection and try again.');
        return;
      }

      const savedMark = 'gallery';
      if (params.mediaType === 'video') {
        setGeneratedReels(prev => prev.map(r => (r.id === params.id ? { ...r, savedPath: savedMark } : r)));
        markCachedMediaSaved('video', params.id, savedMark);
      } else {
        setGeneratedImages(prev => prev.map(img => (img.id === params.id ? { ...img, savedPath: savedMark } : img)));
        markCachedMediaSaved('image', params.id, savedMark);
      }

      soundFx.playReceive();
      showToast(
        dlResp.savedToGallery
          ? isRtl
            ? (params.mediaType === 'video' ? 'تم حفظ الفيديو في المعرض (ألبوم Latshin AI)' : 'تم حفظ الصورة في المعرض (ألبوم Latshin AI)')
            : `Saved to your gallery (Latshin AI album)`
          : isRtl
            ? 'تم تنزيل الملف'
            : 'File downloaded'
      );
    } finally {
      setIsSavingToDeviceId(null);
    }
  };

  // In-Chat Text-to-Video generation using OpenRouter Video Models
  const [showChatVideoInput, setShowChatVideoInput] = useState(false);
  const [chatVideoModel, setChatVideoModel] = useState<HiggsfieldVideoModel>('alibaba/wan-3.0');
  const [chatVideoPrompt, setChatVideoPrompt] = useState('A cinematic scene at sunset');
  const [chatVideoAspectRatio, setChatVideoAspectRatio] = useState<'16:9' | '9:16' | '1:1'>('16:9');
  const [chatVideoDuration, setChatVideoDuration] = useState<5 | 10>(10);
  const [chatVideoResolution, setChatVideoResolution] = useState<'720p' | '1080p'>('1080p');
  const [isGeneratingChatVideo, setIsGeneratingChatVideo] = useState(false);
  const [chatVideoStage, setChatVideoStage] = useState('');
  const [localVideoMessages, setLocalVideoMessages] = useState<Record<string, Message[]>>({});

  const defaultSeedReels: GeneratedReelItem[] = [];

  const [generatedReels, setGeneratedReels] = useState<GeneratedReelItem[]>(() => {
    const cached = getCachedGeneratedVideos<GeneratedReelItem>().filter((c) => !c.id.startsWith('reel-seed'));
    if (!cached.length) return defaultSeedReels;
    const cachedIds = new Set(cached.map(c => c.id));
    return [...cached, ...defaultSeedReels.filter(s => !cachedIds.has(s.id))];
  });

  // Ensure the active stage video immediately reloads and plays when a new reel is generated/selected
  useEffect(() => {
    if (currentTab !== 'video_demo' || reelsViewMode !== 'flow') return;
    const vid = stageVideoRef.current;
    if (!vid) return;
    vid.load();
    if (isStageVideoPlaying) {
      vid.play().catch(() => {});
    }
  }, [activeFlowReelId, currentTab, reelsViewMode, generatedReels[0]?.id]);

  const handleDeleteImage = (id: string) => {
    setGeneratedImages(prev => {
      const next = prev.filter(img => img.id !== id);
      if (activeFlowImageId === id) {
        setActiveFlowImageId(next[0]?.id || '');
      }
      return next;
    });
    setPreviewImageModal(prev => (prev?.id === id ? null : prev));
    removeCachedMediaEntry('image', id);
    soundFx.playReceive();
    showToast(isRtl ? 'تم حذف الصورة من السجل' : 'Image deleted');
  };

  const handleDeleteReel = (id: string) => {
    setGeneratedReels(prev => {
      const next = prev.filter(r => r.id !== id);
      if (activeFlowReelId === id) {
        setActiveFlowReelId(next[0]?.id || '');
      }
      return next;
    });
    setPreviewVideoModal(prev => (prev?.id === id ? null : prev));
    removeCachedMediaEntry('video', id);
    soundFx.playReceive();
    showToast(isRtl ? 'تم حذف مقطع الفيديو من السجل' : 'Video reel deleted');
  };

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const chatTextareaRef = useRef<HTMLTextAreaElement>(null);

  // Optimistic pending user message to ensure the user message stays in chat while awaiting AI response
  const [pendingUserMessage, setPendingUserMessage] = useState<{
    id: string;
    convId: string;
    content: string;
    created_at: string;
  } | null>(null);

  const [pendingChatImage, setPendingChatImage] = useState<{
    dataUrl: string;
    mimeType: string;
    fileName: string;
    defaultCaption: string;
  } | null>(null);
  const [researchModeEnabled, setResearchModeEnabled] = useState(true);
  const [activeWatchVideo, setActiveWatchVideo] = useState<ResearchVideo | null>(null);

  const activeMessages = messages[activeConvId] || [];

  // Combined messages: activeMessages from parent + localVideoMessages + pendingUserMessage
  const displayedMessages = useMemo(() => {
    const localForConv = localVideoMessages[activeConvId] || [];
    const list = activeMessages.filter((m) => {
      if (m.role !== 'user' || m.media_type) return true;
      const mTs = new Date(m.created_at).getTime();
      return !localForConv.some(
        (lm) =>
          lm.role === 'user' &&
          lm.media_type === 'image' &&
          lm.content &&
          lm.content === m.content &&
          Math.abs(new Date(lm.created_at).getTime() - mTs) < 10000
      );
    });
    for (const msg of localForConv) {
      if (!list.some(m => m.id === msg.id)) {
        list.push(msg);
      }
    }
    // Sort chronologically
    list.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

    if (pendingUserMessage && pendingUserMessage.convId === activeConvId) {
      const alreadyPresent = list.some(
        m => m.id === pendingUserMessage.id || (m.role === 'user' && m.content === pendingUserMessage.content)
      );
      if (!alreadyPresent) {
        list.push({
          id: pendingUserMessage.id,
          conversation_id: pendingUserMessage.convId,
          role: 'user',
          content: pendingUserMessage.content,
          created_at: pendingUserMessage.created_at,
        });
      }
    }
    return list;
  }, [activeMessages, localVideoMessages, pendingUserMessage, activeConvId]);

  const getMessagesForConv = (convId: string): Message[] => {
    const localForConv = localVideoMessages[convId] || [];
    const base = (messages[convId] || []).filter((m) => {
      if (m.role !== 'user' || m.media_type) return true;
      const mTs = new Date(m.created_at).getTime();
      return !localForConv.some(
        (lm) =>
          lm.role === 'user' &&
          lm.media_type === 'image' &&
          lm.content &&
          lm.content === m.content &&
          Math.abs(new Date(lm.created_at).getTime() - mTs) < 10000
      );
    });
    for (const msg of localForConv) {
      if (!base.some((m) => m.id === msg.id)) {
        base.push(msg);
      }
    }
    base.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
    return base;
  };

  const chatMediaItems = useMemo<MediaLightboxItem[]>(() => {
    const items: MediaLightboxItem[] = [];
    for (const msg of displayedMessages) {
      if (msg.media_type === 'video' && msg.video_data?.video_url) {
        items.push({
          id: msg.id,
          type: 'video',
          src: msg.video_data.video_url,
          fallbackSrc: msg.video_data.remote_url,
          thumbnail: msg.video_data.thumbnail,
          mimeType: msg.video_data.mime_type || inferVideoMimeType(msg.video_data.video_url),
          title: msg.video_data.model || 'Video Studio',
          prompt: msg.video_data.prompt,
          aspectRatio: msg.video_data.aspect_ratio,
          provider: msg.video_data.provider,
          model: msg.video_data.model,
          resolution: msg.video_data.resolution,
          duration: msg.video_data.duration,
          tempFilename: msg.video_data.temp_filename,
        });
      } else if (msg.media_type === 'image' && msg.image_data?.image_url) {
        items.push({
          id: msg.id,
          type: 'image',
          src: msg.image_data.image_url,
          fallbackSrc: msg.image_data.remote_url,
          mimeType: msg.image_data.mime_type,
          title: msg.image_data.model || msg.image_data.caption || 'Chat Image',
          prompt: msg.image_data.prompt || msg.image_data.caption || msg.content,
          aspectRatio: msg.image_data.aspect_ratio,
          provider: msg.image_data.provider,
          model: msg.image_data.model,
          tempFilename: msg.image_data.temp_filename,
        });
      } else if (msg.content) {
        const mdImages = extractMarkdownImages(msg.content);
        mdImages.forEach((img, i) => {
          items.push({
            id: `${msg.id}-md-${i}`,
            type: 'image',
            src: img.src,
            title: img.alt || 'Chat Image',
            prompt: img.alt || undefined,
          });
        });
      }
    }
    return items;
  }, [displayedMessages]);

  const openChatLightbox = (target: {
    messageId?: string;
    src?: string;
    fallbackItem?: MediaLightboxItem;
  }) => {
    const matchedIdx = chatMediaItems.findIndex(
      (it) =>
        (target.messageId && (it.id === target.messageId || it.id.startsWith(`${target.messageId}-`))) ||
        (target.src && it.src === target.src)
    );
    if (matchedIdx >= 0) {
      setMediaLightboxState({ items: chatMediaItems, index: matchedIdx });
      return;
    }
    if (target.fallbackItem) {
      setMediaLightboxState({ items: [target.fallbackItem], index: 0 });
    }
  };

  const handleChatImageAttach = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (chatMediaInputRef.current) {
      chatMediaInputRef.current.value = '';
    }
    const reader = new FileReader();
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) return;
      const defaultCaption = file.name.replace(/\.[^.]+$/, '');
      const rawMime = file.type || 'image/png';

      const commitStagedImage = (dataUrl: string, mimeType: string) => {
        setPendingChatImage({
          dataUrl,
          mimeType,
          fileName: file.name,
          defaultCaption,
        });
        soundFx.playTabSwitch();
        setTimeout(() => chatTextareaRef.current?.focus(), 50);
      };

      // Downscale oversized photos so multimodal vision endpoints accept the payload cleanly
      if (rawDataUrl.length > 1_400_000) {
        const img = new window.Image();
        img.onload = () => {
          const maxDim = 1600;
          let targetW = img.width;
          let targetH = img.height;
          if (targetW > maxDim || targetH > maxDim) {
            const scale = Math.min(maxDim / targetW, maxDim / targetH);
            targetW = Math.max(1, Math.round(targetW * scale));
            targetH = Math.max(1, Math.round(targetH * scale));
          }
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0, targetW, targetH);
            const compressed = canvas.toDataURL('image/jpeg', 0.85);
            commitStagedImage(compressed, 'image/jpeg');
            return;
          }
          commitStagedImage(rawDataUrl, rawMime);
        };
        img.onerror = () => commitStagedImage(rawDataUrl, rawMime);
        img.src = rawDataUrl;
        return;
      }

      commitStagedImage(rawDataUrl, rawMime);
    };
    reader.readAsDataURL(file);
  };

  const sendPhotoOnly = () => {
    if (!pendingChatImage || isStreaming) return;
    const photo = pendingChatImage;
    setPendingChatImage(null);
    const imgMsg: Message = {
      id: `usr-img-${Date.now()}`,
      conversation_id: activeConvId,
      role: 'user',
      content: '',
      media_type: 'image',
      created_at: new Date().toISOString(),
      image_data: {
        image_url: photo.dataUrl,
        mime_type: photo.mimeType,
        temp_filename: photo.fileName,
        prompt: photo.defaultCaption,
        caption: '',
      },
    };
    setLocalVideoMessages((prev) => ({
      ...prev,
      [activeConvId]: [...(prev[activeConvId] || []), imgMsg],
    }));
    setIsJustSent(true);
    setTimeout(() => setIsJustSent(false), 500);
    soundFx.playSend();
  };

  // Scroll to bottom helper
  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior, block: 'end' });
    }
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
    }
  };

  // Immediate auto-scroll to the bottom whenever switching to 'chat' tab or switching conversations
  useEffect(() => {
    if (currentTab === 'chat') {
      const t1 = setTimeout(() => scrollToBottom('auto'), 20);
      const t2 = setTimeout(() => scrollToBottom('auto'), 100);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
      };
    }
  }, [currentTab, activeConvId]);

  // Smooth scroll when new messages arrive or while AI streaming response develops
  useEffect(() => {
    if (currentTab === 'chat') {
      scrollToBottom('smooth');
    }
  }, [displayedMessages.length, streamingDelta]);

  // Live Higgsfield configuration sync from server/Supabase
  const [isHfConfigured, setIsHfConfigured] = useState(false);
  const [liveFlags, setLiveFlags] = useState<Record<string, boolean> | null>(null);
  const [unavailableBanner, setUnavailableBanner] = useState<{ target: 'image' | 'video'; message: string } | null>(null);

  useEffect(() => {
    let active = true;
    const syncStatus = () => {
      getHiggsfieldStatus()
        .then((st) => {
          if (!active) return;
          setIsHfConfigured(Boolean(st.configured));
          if (Array.isArray(st.featureFlags) && st.featureFlags.length > 0) {
            setLiveFlags(Object.fromEntries(st.featureFlags.map((fl) => [fl.key, Boolean(fl.is_enabled)])));
          }
          if (st.configured) {
            setUnavailableBanner(null);
          }
        })
        .catch(() => {});
    };

    syncStatus();
    const handleConfigUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent<{ configured?: boolean }>).detail;
      if (typeof detail?.configured === 'boolean') {
        setIsHfConfigured(detail.configured);
        if (detail.configured) setUnavailableBanner(null);
      } else {
        syncStatus();
      }
    };
    window.addEventListener('latshin:config-updated', handleConfigUpdate);
    return () => {
      active = false;
      window.removeEventListener('latshin:config-updated', handleConfigUpdate);
    };
  }, [currentTab]);

  // Check feature flags + live OpenRouter media key readiness (server vault or client vault)
  const hasMediaApiKey = isHfConfigured || hasLocalOpenRouterKeyConfigured();
  const flagValue = (key: string, fallback: boolean) =>
    liveFlags && key in liveFlags ? liveFlags[key] : (featureFlags.find(f => f.key === key)?.is_enabled ?? fallback);
  const isImageGenEnabled = flagValue('image_generation_enabled', true) && hasMediaApiKey;
  const isVideoGenEnabled = flagValue('video_reels_enabled', true) && hasMediaApiKey;
  const isMaintenanceMode = flagValue('maintenance_mode', false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleOpenLiveSupport = () => {
    const tawk = (window as any).Tawk_API;
    if (tawk) {
      try {
        tawk.showWidget?.();
        if (typeof tawk.setAttributes === 'function' && userProfile.name) {
          tawk.setAttributes({ name: userProfile.name }, () => {});
        }
        if (typeof tawk.maximize === 'function') {
          tawk.maximize();
          soundFx.playTabSwitch();
          return;
        }
      } catch {}
    }
    showToast(
      isRtl
        ? 'الدعم المباشر غير متاح الآن. حاول بعد قليل.'
        : 'Live support is not available right now. Please try again shortly.'
    );
  };

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    showToast(isRtl ? 'تم نسخ النص إلى الحافظة' : 'Copied to clipboard');
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Credit Consumption & Top-Up Checkout Helpers
  const consumeMessageAllowance = () => {
    if (onConsumeMessage) {
      onConsumeMessage();
    } else {
      setLocalFreeMessages((prev) => (prev > 0 ? prev - 1 : 0));
    }
  };

  const consumeImageAllowance = (): { usedFree: boolean; chargedCents: number } => {
    if (onConsumeImage) {
      return onConsumeImage();
    }
    if (freeImagesRemaining > 0) {
      setLocalFreeImages((prev) => Math.max(0, prev - 1));
      return { usedFree: true, chargedCents: 0 };
    }
    setLocalCreditBalanceCents((prev) => Math.max(0, prev - IMAGE_COST_CENTS));
    return { usedFree: false, chargedCents: IMAGE_COST_CENTS };
  };

  const consumeVideoCredits = (durationSec: number): { chargedCents: number } => {
    if (onConsumeVideo) {
      return onConsumeVideo(durationSec);
    }
    const costCents = calculateVideoCostCents(durationSec);
    setLocalCreditBalanceCents((prev) => Math.max(0, prev - costCents));
    return { chargedCents: costCents };
  };

  const handleStartCreditTopUpCheckout = (pack: CreditPack, preferVoucher = false) => {
    setCheckoutTargetPack(pack);
    setCheckoutError(null);
    setPaymentRefInput('');
    setScannedBarcodeData(null);
    setShowBarcodeScanner(false);
    const voucherMethod = preferVoucher
      ? enabledPaymentMethods.find((m) => m.category === 'voucher')
      : undefined;
    const def = voucherMethod || enabledPaymentMethods.find((m) => m.is_default) || enabledPaymentMethods[0];
    if (def) setSelectedPaymentMethodId(def.id);
    soundFx.playTabSwitch();
  };

  const handleCompletePaymentCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutTargetPack) return;

    const method = enabledPaymentMethods.find((m) => m.id === selectedPaymentMethodId);
    if (!method) {
      setCheckoutError(
        isRtl
          ? 'لا توجد وسيلة دفع مفعّلة حالياً من لوحة الإدارة.'
          : 'No payment method is currently enabled by the Admin.'
      );
      return;
    }

    let finalRefCode = `${method.provider_label.split(' ')[0].toUpperCase()}-${Date.now().toString().slice(-6)}`;
    let promoCodeUsed: string | undefined = undefined;
    let chargedCents = checkoutTargetPack.amount_cents;
    let creditsAddedCents = checkoutTargetPack.credits_cents;

    if (isManualCardMethod(method)) {
      const digits = cardNumber.replace(/\D/g, '');
      if (digits.length < 12 || cardCvc.trim().length < 3 || !cardHolder.trim()) {
        setCheckoutError(
          isRtl
            ? 'يرجى إدخال بيانات البطاقة البنكية بشكل صحيح.'
            : 'Please enter valid cardholder, card number, and CVC details.'
        );
        return;
      }
      finalRefCode = `CARD-••••${digits.slice(-4)}`;
    } else if (method.category === 'voucher') {
      const code = paymentRefInput.trim().toUpperCase();
      if (!code) {
        setCheckoutError(
          isRtl ? 'يرجى إدخال كود الخصم أو القسيمة.' : 'Please enter your promo or voucher code.'
        );
        return;
      }
      const matchedPromo = promoCodes.find(
        (p) => p.code.toUpperCase() === code && p.is_active && p.redemptions_count < p.max_redemptions
      );
      const fallbackHandle = method.account_handle?.trim().toUpperCase();
      if (!matchedPromo && (!fallbackHandle || code !== fallbackHandle)) {
        setCheckoutError(
          isRtl
            ? 'كود القسيمة غير صالح أو منتهي الصلاحية.'
            : 'Invalid or expired voucher code. Check active codes in Admin Billing.'
        );
        return;
      }
      finalRefCode = `PROMO-${code}`;
      promoCodeUsed = matchedPromo ? matchedPromo.code : code;
      chargedCents = 0;
      creditsAddedCents = matchedPromo?.credit_bonus_cents ?? DEFAULT_PROMO_BONUS_CENTS;
    } else if (method.requires_reference) {
      if (!paymentRefInput.trim()) {
        setCheckoutError(
          isRtl
            ? 'يرجى إدخال رقم عملية التحويل أو الإيصال للمتابعة.'
            : 'Please enter your transfer reference or transaction ID.'
        );
        return;
      }
      finalRefCode = paymentRefInput.trim();
    } else if (isQrOrBarcodeMethod(method)) {
      finalRefCode =
        paymentRefInput.trim() ||
        scannedBarcodeData?.raw_value?.trim() ||
        `${method.category === 'card' ? 'QRCARD' : 'QRPAY'}-${Date.now().toString().slice(-6)}`;
    }

    setCheckoutError(null);
    setIsProcessingPayment(true);

    setTimeout(() => {
      if (onRecordPayment) {
        onRecordPayment({
          tierId: checkoutTargetPack.id,
          tierName: promoCodeUsed ? `${formatUsdCents(creditsAddedCents)} Bonus Credits` : `${formatUsdCents(creditsAddedCents)} Credit Pack`,
          amountCents: chargedCents,
          creditsAddedCents,
          paymentMethodId: method.id,
          paymentMethodName: method.name,
          referenceCode: finalRefCode,
          promoCodeUsed,
          barcodeData: scannedBarcodeData || undefined,
        });
      } else {
        setLocalCreditBalanceCents((prev) => prev + creditsAddedCents);
      }

      setIsProcessingPayment(false);
      setShowBarcodeScanner(false);
      setCheckoutTargetPack(null);
      setSubscriptionNotice(null);
      setShowSubscriptionModal(false);
      soundFx.playUpgradeSuccess();
      showToast(
        isRtl
          ? `تم إرسال طلب شحن ${formatUsdCents(creditsAddedCents)}. سيُضاف الرصيد بعد مراجعة الدفع.`
          : `Top-up request for ${formatUsdCents(creditsAddedCents)} sent. Credit is added once the payment is reviewed.`
      );
    }, 550);
  };

  const handleResetQuotas = () => {
    if (onResetBillingQuota) {
      onResetBillingQuota();
    } else {
      setLocalFreeMessages(FREE_TIER_MESSAGE_LIMIT);
      setLocalFreeImages(FREE_TIER_IMAGE_LIMIT);
    }
    soundFx.playTabSwitch();
    showToast(
      isRtl
        ? 'تمت إعادة تعيين الحصة المجانية (30 رسالة + 3 صور)'
        : 'Free tier reset: 30 messages & 3 images'
    );
  };

  const handleSandboxAddCredits = () => {
    if (onAddTestCredits) {
      onAddTestCredits(500);
    } else {
      setLocalCreditBalanceCents((prev) => prev + 500);
    }
    soundFx.playUpgradeSuccess();
    showToast(isRtl ? 'تمت إضافة $5.00 رصيد تجريبي' : 'Added $5.00 test credits');
  };

  const handleGenerateChatVideo = async (overridePrompt?: string) => {
    const promptToUse = (overridePrompt || chatVideoPrompt).trim();
    if (!promptToUse || isGeneratingChatVideo) return;

    if (isMaintenanceMode) {
      showToast(isRtl ? 'النظام في وضع الصيانة حالياً' : 'System is currently in maintenance mode');
      return;
    }

    if (!isVideoGenEnabled) {
      const msg = isRtl
        ? 'توليد الريلز والفيديو غير متاح حالياً'
        : 'Reels & video generation is not available right now';
      showToast(msg);
      setLocalVideoMessages(prev => ({
        ...prev,
        [activeConvId]: [
          ...(prev[activeConvId] || []),
          {
            id: `sys-unavail-${Date.now()}`,
            conversation_id: activeConvId,
            role: 'assistant',
            content: isRtl
              ? '⏳ **توليد الريلز والفيديو غير متاح حالياً.** يرجى المحاولة لاحقاً.'
              : '⏳ **Reels & video generation is not available right now.** Please try again later.',
            created_at: new Date().toISOString(),
          },
        ],
      }));
      return;
    }

    const chatVideoUnitCents = modelCatalog.defaultOf('video').effective_cents;
    const requiredVideoCents = chargeCents(chatVideoUnitCents, chatVideoDuration);
    if (creditBalanceCents < requiredVideoCents) {
      setSubscriptionNotice(
        isRtl
          ? `توليد الفيديو يكلف ${formatModelPrice(chatVideoUnitCents)}/ثانية (${formatUsdCents(requiredVideoCents)} لـ ${chatVideoDuration} ثوانٍ). رصيدك الحالي ${formatUsdCents(creditBalanceCents)}. اشحن رصيدك للمتابعة.`
          : `Video generation costs ${formatModelPrice(chatVideoUnitCents)}/sec (${formatUsdCents(requiredVideoCents)} for ${chatVideoDuration}s). Current balance: ${formatUsdCents(creditBalanceCents)}. Top up credits to continue.`
      );
      setShowSubscriptionModal(true);
      return;
    }

    soundFx.playSend();

    // 1. User Message in chat with video badge
    const userMsgId = `usr-vid-${Date.now()}`;
    const userMsg: Message = {
      id: userMsgId,
      conversation_id: activeConvId,
      role: 'user',
      content: promptToUse,
      media_type: 'video',
      created_at: new Date().toISOString(),
      video_data: {
        prompt: promptToUse,
        video_url: '',
        duration: `0:0${chatVideoDuration}`,
        durationSec: chatVideoDuration,
        aspect_ratio: chatVideoAspectRatio,
        resolution: chatVideoResolution,
        model: chatVideoModel,
        status: 'generating',
      },
    };

    setLocalVideoMessages(prev => ({
      ...prev,
      [activeConvId]: [...(prev[activeConvId] || []), userMsg],
    }));

    setIsGeneratingChatVideo(true);
    const modelInfo = HIGGSFIELD_MODELS[chatVideoModel] || { name: chatVideoModel, provider: 'OpenRouter' };
    setChatVideoStage(
      isRtl 
        ? `جاري إرسال الطلب إلى نموذج ${modelInfo.name} عبر OpenRouter...` 
        : `Submitting to ${modelInfo.name} via OpenRouter API...`
    );

    try {
      const t1 = setTimeout(() => {
        setChatVideoStage(
          isRtl ? 'جاري فحص وتتبع المهمة (Polling OpenRouter)...' : 'Polling OpenRouter video pipeline...'
        );
      }, 1200);

      const t2 = setTimeout(() => {
        setChatVideoStage(
          isRtl ? 'جاري تركيب الإطارات والمزامنة الصوتية (1080p)...' : 'Synthesizing video frames & audio...'
        );
      }, 2400);

      const result = await requestHiggsfieldVideo({
        prompt: promptToUse,
        duration: chatVideoDuration,
        resolution: chatVideoResolution,
        aspect_ratio: chatVideoAspectRatio,
        model: chatVideoModel,
      });

      clearTimeout(t1);
      clearTimeout(t2);

      if (result.status !== 'completed' || !result.video_url) {
        const errMsg = isRtl
          ? (result.error || 'توليد الريلز والفيديو غير متاح حالياً')
          : (result.error || 'Reels & video generation is not available right now');
        showToast(errMsg);
        setLocalVideoMessages(prev => ({
          ...prev,
          [activeConvId]: [
            ...(prev[activeConvId] || []),
            {
              id: `ai-unavail-${Date.now()}`,
              conversation_id: activeConvId,
              role: 'assistant',
              content: `⏳ **${errMsg}**`,
              created_at: new Date().toISOString(),
            },
          ],
        }));
        return;
      }

      const safeAspectRatio: '9:16' | '16:9' | '1:1' =
        result.aspectRatio === '16:9' || result.aspectRatio === '1:1' || result.aspectRatio === '9:16'
          ? result.aspectRatio
          : chatVideoAspectRatio;

      // 2. Assistant Response Message with Playable Video
      const aiMsgId = `ai-vid-${Date.now()}`;
      const aiMsg: Message = {
        id: aiMsgId,
        conversation_id: activeConvId,
        role: 'assistant',
        content: `🎬 **Video generated with ${modelInfo.name} (OpenRouter)**\n\n**Prompt:** ${result.prompt}`,
        media_type: 'video',
        model_used: chatVideoModel,
        created_at: new Date().toISOString(),
        video_data: {
          video_url: result.video_url,
          remote_url: result.remote_url,
          temp_filename: result.temp_filename,
          temp_path: result.temp_path,
          mime_type: result.mime_type || inferVideoMimeType(result.video_url),
          thumbnail: result.thumbnail,
          prompt: result.prompt,
          duration: result.duration,
          durationSec: result.durationSec,
          aspect_ratio: safeAspectRatio,
          resolution: result.resolution,
          model: result.model,
          provider: result.provider,
          notice: result.notice,
          status: result.status,
        },
      };

      setLocalVideoMessages(prev => ({
        ...prev,
        [activeConvId]: [...(prev[activeConvId] || []), aiMsg],
      }));

      // Also add to generatedReels so it appears immediately in the Video Stage & Carousel
      const newReel: GeneratedReelItem = {
        id: `reel-${Date.now()}`,
        title: result.prompt.slice(0, 32) + '...',
        prompt: result.prompt,
        typeKey: 'commercial_promo',
        thumbnail: result.thumbnail || '',
        videoUrl: result.video_url,
        remoteUrl: result.remote_url,
        tempFilename: result.temp_filename,
        tempPath: result.temp_path,
        mimeType: result.mime_type || inferVideoMimeType(result.video_url),
        duration: result.duration,
        durationSec: result.durationSec,
        fps: '60fps',
        aspectRatio: safeAspectRatio,
        cameraMotion: 'drone_orbit',
        provider: modelInfo.provider,
        createdTime: isRtl ? 'الآن' : 'Just now',
      };
      setGeneratedReels(prev => [newReel, ...prev]);
      cacheGeneratedVideoUri(newReel);
      setActiveFlowReelId(newReel.id);
      setReelsViewMode('flow');
      setIsStageVideoPlaying(true);

      const billedSec = result.durationSec || chatVideoDuration;
      const { chargedCents } = consumeVideoCredits(billedSec);

      soundFx.playReceive();
      showToast(
        isRtl
          ? `تم توليد الفيديو (${billedSec}ث · خُصم ${formatUsdCents(chargedCents)})`
          : `Video generated (${billedSec}s · ${formatUsdCents(chargedCents)} deducted)`
      );
    } catch (err: any) {
      console.error('Chat video generation error:', err);
      showToast(isRtl ? 'توليد الريلز والفيديو غير متاح حالياً' : 'Reels & video generation is not available right now');
    } finally {
      setIsGeneratingChatVideo(false);
      setChatVideoStage('');
    }
  };

  const submitChatPrompt = async (
    rawPrompt: string,
    imageAttachment?: { dataUrl: string; mimeType: string; fileName?: string }
  ) => {
    const trimmed = rawPrompt.trim();
    if (!trimmed || isStreaming) return;
    if (isMaintenanceMode) {
      showToast(isRtl ? 'النظام في وضع الصيانة حالياً' : 'System is currently in maintenance mode');
      return;
    }

    if (freeMessagesRemaining <= 0 && creditBalanceCents <= 0) {
      setSubscriptionNotice(
        isRtl
          ? `لقد استخدمت رسائلك المجانية اليومية (30 رسالة). تتجدد خلال ${formatResetCountdown(freeTierResetsAt, true) || '24 ساعة'}، أو اشحن رصيدك للمتابعة الآن.`
          : `You've used today's 30 free messages. They refill in ${formatResetCountdown(freeTierResetsAt, false) || '24 hours'} — or top up to keep chatting now.`
      );
      setShowSubscriptionModal(true);
      return;
    }

    soundFx.playSend(); // Delicate, tactile message send sound

    // Trigger instant launch responsiveness animation on the send button
    setIsJustSent(true);
    setTimeout(() => setIsJustSent(false), 500);

    // Immediately anchor user message in chat so it stays visible while AI answers
    const pendingMsg = {
      id: `usr-pending-${Date.now()}`,
      convId: activeConvId,
      content: trimmed,
      created_at: new Date().toISOString(),
    };
    setPendingUserMessage(pendingMsg);
    setIsStreaming(true);
    setStreamingDelta('');

    try {
      // Simulate token streaming in mobile UI with credit-balance awareness + NotebookLM trusted research
      const fullResponse = await onSendMessage(
        activeConvId,
        trimmed,
        creditBalanceCents > 0 ? 'credits-funded' : 'tier-1-free',
        imageAttachment,
        researchModeEnabled
      );
      consumeMessageAllowance();

      // Delicate harmonious glass chime when response arrives
      soundFx.playReceive();

      // Animated streaming word by word
      const words = fullResponse.split(' ');
      let current = '';
      for (let i = 0; i < words.length; i++) {
        current += (i === 0 ? '' : ' ') + words[i];
        setStreamingDelta(current);
        await new Promise(r => setTimeout(r, 18));
      }
    } finally {
      setIsStreaming(false);
      setStreamingDelta('');
      setPendingUserMessage(null);
    }
  };

  const handleSend = async () => {
    if (isStreaming) return;
    const textToSend = inputMessage.trim();
    const photoToSend = pendingChatImage;
    if (!textToSend && !photoToSend) return;

    setInputMessage('');
    if (chatTextareaRef.current) {
      chatTextareaRef.current.style.height = 'auto';
    }

    let imageAttachment: { dataUrl: string; mimeType: string; fileName?: string } | undefined;

    if (photoToSend) {
      setPendingChatImage(null);
      const imgMsg: Message = {
        id: `usr-img-${Date.now()}`,
        conversation_id: activeConvId,
        role: 'user',
        content: textToSend,
        media_type: 'image',
        created_at: new Date().toISOString(),
        image_data: {
          image_url: photoToSend.dataUrl,
          mime_type: photoToSend.mimeType,
          temp_filename: photoToSend.fileName,
          prompt: textToSend || photoToSend.defaultCaption,
          caption: textToSend,
        },
      };
      setLocalVideoMessages((prev) => ({
        ...prev,
        [activeConvId]: [...(prev[activeConvId] || []), imgMsg],
      }));
      if (!textToSend) {
        setIsJustSent(true);
        setTimeout(() => setIsJustSent(false), 500);
        soundFx.playSend();
        return;
      }
      imageAttachment = {
        dataUrl: photoToSend.dataUrl,
        mimeType: photoToSend.mimeType,
        fileName: photoToSend.fileName,
      };
    } else if (displayedMessages.length > 0) {
      const lastMsg = displayedMessages[displayedMessages.length - 1];
      if (
        lastMsg?.role === 'user' &&
        lastMsg.media_type === 'image' &&
        !lastMsg.content &&
        lastMsg.image_data?.image_url
      ) {
        imageAttachment = {
          dataUrl: lastMsg.image_data.image_url,
          mimeType: lastMsg.image_data.mime_type || 'image/png',
          fileName: lastMsg.image_data.temp_filename,
        };
      } else if (/(المسألة|السؤال|الصورة|التمرين|الفقرة|الورقة|حلها|problem|question|exercise|image|photo)/i.test(textToSend)) {
        const recentPhoto = [...displayedMessages]
          .slice(-6)
          .reverse()
          .find((m) => m.role === 'user' && m.media_type === 'image' && m.image_data?.image_url);
        if (recentPhoto?.image_data?.image_url) {
          imageAttachment = {
            dataUrl: recentPhoto.image_data.image_url,
            mimeType: recentPhoto.image_data.mime_type || 'image/png',
            fileName: recentPhoto.image_data.temp_filename,
          };
        }
      }
    }

    await submitChatPrompt(textToSend, imageAttachment);
  };

  // Handle File Upload from device
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      setAttachedFile({
        name: file.name,
        url: reader.result as string,
        size: `${(file.size / 1024).toFixed(0)} KB`,
        type: file.type || 'image/png',
      });
      showToast(isRtl ? `تم إرفاق: ${file.name}` : `Attached: ${file.name}`);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSecondFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      setAttachedSecondFile({
        name: file.name,
        url: reader.result as string,
        size: `${(file.size / 1024).toFixed(0)} KB`,
        type: file.type || 'image/png',
      });
      showToast(isRtl ? `تم إرفاق الصورة الثانية: ${file.name}` : `Attached 2nd image: ${file.name}`);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSelectPresetAttachment = (name: string, url: string, size: string) => {
    if (!attachedFile) {
      setAttachedFile({ name, url, size, type: 'image/png' });
    } else {
      setAttachedSecondFile({ name, url, size, type: 'image/png' });
    }
    setShowPresetAttachments(false);
    showToast(isRtl ? `تم إرفاق النموذج: ${name}` : `Attached preset: ${name}`);
  };

  const handleRemoveAttachment = () => {
    if (attachedSecondFile) {
      setAttachedFile(attachedSecondFile);
      setAttachedSecondFile(null);
    } else {
      setAttachedFile(null);
    }
    showToast(isRtl ? 'تمت إزالة الملف المرفق' : 'Attachment removed');
  };

  const handleRemoveSecondAttachment = () => {
    setAttachedSecondFile(null);
    showToast(isRtl ? 'تمت إزالة الصورة الثانية' : 'Second attachment removed');
  };

  // Image Types Definition with Integrated AI Model Pipelines & Prompt Synthesis
  const imageTypeOptions: Array<{
    id: ImageTypeKey;
    labelEn: string;
    labelAr: string;
    descEn: string;
    descAr: string;
    modelName: string;
    icon: any;
    color: string;
    placeholderEn: string;
    placeholderAr: string;
    defaultPromptEn: string;
    defaultPromptAr: string;
    synthesizePrompt: (userPrompt: string, hasAttachment: boolean, attachmentName?: string, referenceStrength?: number, isRtl?: boolean) => string;
  }> = [
    {
      id: 'sketch',
      labelEn: 'Sketch',
      labelAr: 'سكيتش',
      descEn: 'Hand-drawn graphite & charcoal drafting',
      descAr: 'نموذج السكيتش: رسم يدوي وتظليل بالرصاص والفحم',
      modelName: 'Latshin Sketch Neural v3.2',
      icon: PenTool,
      color: 'from-rose-500/20 to-pink-500/20 text-rose-300 border-rose-500/30',
      placeholderAr: 'اكتب موضوع السكيتش (مثال: مبنى كلية الهندسة مع ملاحظات إنشائية)...',
      placeholderEn: 'Describe your sketch (e.g. Modern engineering pavilion with drafted structural annotations)...',
      defaultPromptAr: 'سكيتش معماري يدوي بالرصاص والفحم لمبنى كلية الهندسة في أكاديمية لاتشين، خطوط تظليل دقيقة، شروحات وملاحظات إنشائية على ورق رسم عتيق',
      defaultPromptEn: 'Architectural concept graphite pencil sketch of the Latshin engineering pavilion, fine graphite cross-hatching, structural annotations on beige drawing parchment',
      synthesizePrompt: (userPrompt, hasAttachment, attachmentName, referenceStrength = 75, isRtl = false) => {
        if (hasAttachment) {
          return isRtl
            ? `توليد سكيتش موجه بالصورة المرجعية (${attachmentName || 'ملف مرجعي'}) بقوة إلزام ${referenceStrength}%: تحويل المعالم والخطوط الأساسية إلى رسم سكيتش يدوي عالي الاحترافية بقلم الرصاص والغرافيت والفحم لـ "${userPrompt}"، مع خطوط تظليل متقاطعة دقيقة (Cross-Hatching) وتدرجات كياروسكورو درامية على ورق رسم عتيق ملموس بدقة 8K.`
            : `Conditioned Sketch-to-Image synthesis on reference [${attachmentName || 'reference image'}] at ${referenceStrength}% structural guidance: Transforming base contours and topology into a masterclass pencil and charcoal architectural sketch of "${userPrompt}", intricate graphite cross-hatching, contour line art on textured sepia parchment, dramatic chiaroscuro lighting, 8k hand-drawn draft.`;
        }
        return isRtl
          ? `رسم سكيتش يدوي متقن بالرصاص والفحم لـ "${userPrompt}"، خطوط تظليل دقيقة (Graphite Cross-Hatching)، تباين ضوء وظل كياروسكورو، مساقط وتفاصيل فنية مرسومة على ورق رسم عتيق بيج ملموس، أسلوب المسودات الهندسية والتشكيلية الكلاسيكية بدقة 8K.`
          : `Masterful hand-drawn pencil and charcoal sketch of "${userPrompt}", fine graphite line art, precise architectural cross-hatching, dramatic chiaroscuro contrast, drafted on textured ivory parchment paper, 8k resolution sketch aesthetic.`;
      },
    },
    {
      id: 'photorealistic',
      labelEn: 'Realistic',
      labelAr: 'فوتوغرافي',
      descEn: '85mm f/1.4 realistic studio capture',
      descAr: 'تصوير فوتوغرافي واقعي فائق الدقة بعدسة 85 مم',
      modelName: 'Latshin Photoreal Master v2.4',
      icon: Camera,
      color: 'from-emerald-500/20 to-teal-500/20 text-emerald-300 border-emerald-500/30',
      placeholderAr: 'اكتب موضوع الصورة (مثال: باحث روبوتات يختبر يداً آلية داخل مختبر أبحاث)...',
      placeholderEn: 'Describe photo subject (e.g. AI researcher testing an articulated robotic hand in lab)...',
      defaultPromptAr: 'صورة فوتوغرافية واقعية فائقة الدقة بعدسة 85 مم لباحث روبوتات يختبر يداً آلية دقيقة داخل مختبر أكاديمية لاتشين، عزل خلفية وإضاءة طبيعية',
      defaultPromptEn: 'Ultra-realistic 85mm photograph of an AI robotics researcher testing an articulated robotic hand inside a clean laboratory, bokeh depth of field, natural lighting',
      synthesizePrompt: (userPrompt, hasAttachment, attachmentName, referenceStrength = 75, isRtl = false) => {
        if (hasAttachment) {
          return isRtl
            ? `إعادة بناء وتوليد فوتوغرافي واقعي فائق الدقة موجه بالصورة المرجعية (${attachmentName || 'ملف مرجعي'}) بقوة ${referenceStrength}%: محاكاة أبعاد وتكوين الصورة بدقة مع تطبيق تفاصيل فوتوغرافية لـ "${userPrompt}"، تصوير بعدسة 85mm f/1.4 احترافية، عزل بوكيه عميق، تفاصيل خامات واقعية وإضاءة استوديو طبيعية.`
            : `Guided realistic photo synthesis from reference [${attachmentName || 'reference image'}] at ${referenceStrength}% guidance: Generating true-to-life 85mm f/1.4 photograph of "${userPrompt}", authentic skin/material micro-textures, natural ambient lighting, rich depth of field, 8k RAW camera capture.`;
        }
        return isRtl
          ? `تصوير فوتوغرافي واقعي فائق الدقة 8K لـ "${userPrompt}"، تم التقاطه بعدسة 85mm f/1.4 احترافية، إضاءة طبيعية متوازنة، عمق ميداني حقيقي بوكيه، تفاصيل خامات دقيقة جداً وملمس طبيعي.`
          : `Hyper-realistic raw photograph of "${userPrompt}", shot on Sony A7R V with 85mm f/1.4 prime lens, shallow depth of field, authentic material textures, natural ambient lighting, 8k resolution.`;
      },
    },
    {
      id: 'cinematic',
      labelEn: 'Cinematic',
      labelAr: 'سينمائي',
      descEn: '2.39:1 anamorphic Hollywood film frame',
      descAr: 'مشهد سينمائي عريض وإضاءة درامية أنامورفيك',
      modelName: 'Latshin Panavision Cinematic v4',
      icon: Clapperboard,
      color: 'from-purple-500/20 to-indigo-500/20 text-purple-300 border-purple-500/30',
      placeholderAr: 'اكتب المشهد السينمائي (مثال: مسبار استكشافي يعبر كهوفاً بلورية متوهجة على قمر متجمد)...',
      placeholderEn: 'Describe movie scene (e.g. Exploration rover traveling across glowing crystal caverns on a frozen moon)...',
      defaultPromptAr: 'لقطة سينمائية عريضة من فيلم خيال علمي هوليوودي، مسبار استكشافي عملاق يعبر أودية جليدية مضيئة على قمر متجمد، توهج عدسة أنامورفيك زرقاء، ضباب كوني وإضاءة حافة درامية',
      defaultPromptEn: 'Cinematic wide frame from a sci-fi motion picture, exploration rover traveling across glowing bioluminescent crystal caverns on a frozen moon, blue anamorphic lens flare, volumetric fog',
      synthesizePrompt: (userPrompt, hasAttachment, attachmentName, referenceStrength = 75, isRtl = false) => {
        if (hasAttachment) {
          return isRtl
            ? `مشهد سينمائي هوليوودي موجه بالتكوين المرجعي (${attachmentName || 'ملف مرجعي'}) بقوة ${referenceStrength}%: تحويل ملامح الصورة إلى لقطة سينمائية عريضة لـ "${userPrompt}"، عدسات أنامورفيك عريضة 2.39:1، إضاءة حجمية درامية (Volumetric Fog)، تدرج لوني سينمائي Teak & Orange، وكاميرات Panavision 70mm.`
            : `Cinematic wide frame conditioned on reference [${attachmentName || 'reference image'}] at ${referenceStrength}%: Blockbuster cinematic adaptation of "${userPrompt}", 2.39:1 anamorphic ratio, dramatic volumetric light shafts, Panavision 70mm aesthetic, cinematic color grading.`;
        }
        return isRtl
          ? `لقطة سينمائية عريضة 2.39:1 من فيلم ملحمي لـ "${userPrompt}"، إضاءة حجمية درامية، توهج عدسات أنامورفيك، تدرج لوني سينمائي Teak & Orange، أسلوب كاميرات Panavision 70mm.`
          : `Cinematic movie frame still of "${userPrompt}", wide anamorphic aspect ratio 2.39:1, intense volumetric haze, dramatic rim lighting, blockbuster color grading, Panavision 65mm cinematography aesthetic.`;
      },
    },
    {
      id: 'advertising',
      labelEn: 'Commercial',
      labelAr: 'إعلاني',
      descEn: 'Luxury commercial studio product shot',
      descAr: 'تصوير تجاري استوديو وتسويق للمنتجات',
      modelName: 'Latshin Commercial Ad Studio v2',
      icon: Megaphone,
      color: 'from-amber-500/20 to-orange-500/20 text-amber-300 border-amber-500/30',
      placeholderAr: 'اكتب المنتج التجاري (مثال: سماعات رأس مستقبلية عازلة للضوضاء مع رذاذ ماء)...',
      placeholderEn: 'Describe commercial product (e.g. Futuristic wireless headphones floating with water droplets)...',
      defaultPromptAr: 'تصوير إعلاني استوديو فاخر لسماعات رأس ذكية مستقبلية عازلة للضوضاء، رذاذ ماء نقي متطاير، إضاءة نيون محيطية مبهرة، انعكاسات ميتاليك على سطح أسود عاكس، ملصق دعائي بدقة 8k فائق النقاء',
      defaultPromptEn: 'High-end commercial studio product photography of futuristic noise-canceling headphones, suspended in air with crisp water droplets, dark polished reflective surface, neon rim lighting, 8k advertising banner',
      synthesizePrompt: (userPrompt, hasAttachment, attachmentName, referenceStrength = 75, isRtl = false) => {
        if (hasAttachment) {
          return isRtl
            ? `تصوير إعلاني تجاري فاخر للمنتج موجه بالصورة المرجعية (${attachmentName || 'ملف مرجعي'}) بقوة ${referenceStrength}%: إبراز تفاصيل "${userPrompt}" كإعلان تجاري عالمي، إضاءة استوديو ريم لايت نيون، رذاذ ماء نقي، انعكاسات ميتاليك على سطح عاكس أسود، ملصق دعائي بدقة 8K.`
            : `Luxury commercial advertising shoot guided by reference [${attachmentName || 'reference image'}] at ${referenceStrength}%: Showcasing "${userPrompt}" with high-end product ad aesthetics, neon studio rim lighting, crisp droplet reflections, luxury marketing poster format.`;
        }
        return isRtl
          ? `تصوير إعلاني استوديو احترافي لـ "${userPrompt}"، إضاءة محيطية متدرجة، تفاصيل تجارية فائقة الدقة 8K، زاوية كاميرا سينمائية وعزل خلفية ناعم، ملصق تسويقي عالمي.`
          : `High-end commercial advertising photo of "${userPrompt}", studio rim lighting, crisp textures, floating particles, luxury product campaign aesthetic, 8K resolution, octane render quality.`;
      },
    },
    {
      id: 'educational',
      labelEn: 'Educational',
      labelAr: 'تعليمي',
      descEn: '3D technical diagram & scientific cutaway',
      descAr: 'مخططات إنفوجرافيك تعليمية ومقاطع تشريحية',
      modelName: 'Latshin Infographic Diagram v3',
      icon: GraduationCap,
      color: 'from-blue-500/20 to-cyan-500/20 text-blue-300 border-blue-500/30',
      placeholderAr: 'اكتب المفهوم العلمي أو التقني (مثال: مقطع عرضي ثلاثي الأبعاد لمعالج حاسوبي كمومي)...',
      placeholderEn: 'Describe diagram concept (e.g. 3D cutaway diagram of a quantum computing processor)...',
      defaultPromptAr: 'مخطط إنفوجرافيك تعليمي متقن يشرح المعمارية الداخلية للمعالجات الكمومية والشبكات العصبية، شروحات علمية وأسلوب الكتب الأكاديمية',
      defaultPromptEn: 'Detailed educational infographic explaining the inner architecture of a quantum processor, clean vector callouts, circuit pathways, scientific textbook illustration style',
      synthesizePrompt: (userPrompt, hasAttachment, attachmentName, referenceStrength = 75, isRtl = false) => {
        if (hasAttachment) {
          return isRtl
            ? `مخطط إنفوجرافيك تعليمي وتشريحي موجه بالرسم المرجعي (${attachmentName || 'ملف مرجعي'}) بقوة ${referenceStrength}%: تحويل التكوين إلى رسم بياني أكاديمي متقن يشرح "${userPrompt}"، مقاطع عرضية إيضاحية، تسميات بيانية وشروح علمية دقيقة بأسلوب الموسوعات والكتب المنهجية.`
            : `Educational technical infographic conditioned on reference [${attachmentName || 'reference image'}] at ${referenceStrength}%: Detailed academic 3D cutaway diagram of "${userPrompt}", labeled scientific callouts, textbook illustration standard.`;
        }
        return isRtl
          ? `مخطط توضيحي إنفوجرافيك تعليمي مفصل لـ "${userPrompt}"، مقاطع عرضية إيضاحية، تسميات بيانية دقيقة، أسلوب الكتب الأكاديمية والرسوم العلمية الموثقة.`
          : `Educational infographic and technical cross-section diagram of "${userPrompt}", labeled scientific components, clean visual callouts, academic textbook illustration style.`;
      },
    },
    {
      id: '3d_render',
      labelEn: '3D Render',
      labelAr: 'مجسم 3D',
      descEn: 'Octane & Blender ray-traced visualization',
      descAr: 'مجسم ثلاثي الأبعاد فائق الاحتراف وخامات PBR',
      modelName: 'Latshin Octane 3D Engine v5',
      icon: Box,
      color: 'from-cyan-500/20 to-blue-500/20 text-cyan-300 border-cyan-500/30',
      placeholderAr: 'اكتب المجسم ثلاثي الأبعاد (مثال: منصة شحن طائرات درون ذاتية القيادة)...',
      placeholderEn: 'Describe 3D scene (e.g. Autonomous drone delivery docking station with frosted glass)...',
      defaultPromptAr: 'تصميم ثلاثي الأبعاد مجسم لمنصة شحن طائرات الدرون الذكية، أسطح زجاجية بلورية مصنفرة، تظليل محيطي ناعم، أسلوب رندر أوكتان',
      defaultPromptEn: 'Glossy 3D isometric render of an autonomous drone delivery docking station, frosted glass panels, ambient occlusion, Octane render aesthetic',
      synthesizePrompt: (userPrompt, hasAttachment, attachmentName, referenceStrength = 75, isRtl = false) => {
        if (hasAttachment) {
          return isRtl
            ? `ريندر ثلاثي الأبعاد مجسم موجه بالصورة المرجعية (${attachmentName || 'ملف مرجعي'}) بقوة ${referenceStrength}%: تحويل وتجسيم "${userPrompt}" بتقنية تتبع الأشعة Ray-Tracing بمحرك Octane، خامات PBR واقعية، تظليل محيطي وإضاءة استوديو ناعمة.`
            : `3D volumetric render conditioned on reference [${attachmentName || 'reference image'}] at ${referenceStrength}%: Translating geometry into ray-traced Octane 3D render of "${userPrompt}", PBR materials, ambient occlusion, polished studio lighting.`;
        }
        return isRtl
          ? `رندر مجسم ثلاثي الأبعاد فائق الاحتراف لـ "${userPrompt}"، خامات واقعية متقدمة PBR، زجاج مصنفر وكروم ميتاليك، إضاءة استوديو HDRI ناعمة، تظليل محيطي دقيق بمحرك Octane & Blender Cycles.`
          : `Polished 3D render of "${userPrompt}", ray-traced Octane Render with Blender Cycles, subsurface scattering, ambient occlusion, photorealistic PBR materials and soft studio lighting.`;
      },
    },
    {
      id: 'anime',
      labelEn: 'Anime',
      labelAr: 'أنمي',
      descEn: 'Makoto Shinkai & Studio Trigger aesthetic',
      descAr: 'رسوم أنمي يابانية مفعمة بالحيوية وألوان مشبعة',
      modelName: 'Latshin Shinkai Anime Engine v2',
      icon: Palette,
      color: 'from-fuchsia-500/20 to-pink-500/20 text-fuchsia-300 border-fuchsia-500/30',
      placeholderAr: 'اكتب فكرة مشهد الأنمي (مثال: طلاب هندسة برمجيات أمام واجهة هولوغرامية مضيئة)...',
      placeholderEn: 'Describe anime visual (e.g. Engineering students collaborating on holographic robot interface)...',
      defaultPromptAr: 'رسم أنمي حديث مفعم بالحيوية لطلاب هندسة برمجيات يتعاونون حول واجهة هولوغرامية ذكية، أسلوب أفلام شينكاي، ألوان مشبعة ساحرة',
      defaultPromptEn: 'Modern vibrant anime illustration of computer science engineering students collaborating on a floating holographic robot interface, Makoto Shinkai style',
      synthesizePrompt: (userPrompt, hasAttachment, attachmentName, referenceStrength = 75, isRtl = false) => {
        if (hasAttachment) {
          return isRtl
            ? `رسم أنمي ياباني متقن موجه بالصورة المرجعية (${attachmentName || 'ملف مرجعي'}) بقوة ${referenceStrength}%: تحويل التكوين إلى رسم أنمي مفعم بالحيوية لـ "${userPrompt}"، خطوط دقيقة متقنة، ألوان مشبعة ساحرة، وتأثيرات ضوئية بأسلوب أفلام ماكوتو شينكاي.`
            : `Vibrant anime illustration conditioned on reference [${attachmentName || 'reference image'}] at ${referenceStrength}%: Converting composition into Makoto Shinkai & Studio Trigger aesthetic for "${userPrompt}", crisp linework, saturated palette, cinematic anime lighting.`;
        }
        return isRtl
          ? `رسم أنمي ياباني فائق الجودة لـ "${userPrompt}"، خطوط دقيقة متقنة، ألوان مبهجة مشبعة، إضاءة درامية وذرات غبار ضوئية ساحرة، أسلوب استوديوهات الأنمي اليابانية الشهيرة عالية الدقة.`
          : `Vibrant Japanese anime style illustration of "${userPrompt}", crisp clean linework, richly saturated color palette, celestial light rays, expressive art direction, trending on Pixiv and ArtStation.`;
      },
    },
    {
      id: 'logo',
      labelEn: 'Logo',
      labelAr: 'شعار',
      descEn: 'Minimalist vector emblem & branding mark',
      descAr: 'تصميم شعارات وأيقونات متجهة بنسب هندسية',
      modelName: 'Latshin Vector Identity v2.5',
      icon: Sparkles,
      color: 'from-yellow-500/20 to-amber-500/20 text-yellow-300 border-yellow-500/30',
      placeholderAr: 'اكتب فكرة الشعار (مثال: شعار هندسي يدمج رقاقة ذكاء اصطناعي مع جناح صقر)...',
      placeholderEn: 'Describe logo concept (e.g. Minimalist geometric emblem fusing AI chip and falcon wings)...',
      defaultPromptAr: 'تصميم شعار تقني مينيمالي لمختبر الذكاء الاصطناعي وهندسة الفضاء، أجنحة هندسية متداخلة مع عقد عصبية، أيقونة فيكتور على خلفية داكنة',
      defaultPromptEn: 'Minimalist high-tech logo for an advanced aerospace AI lab, geometric interlocking wings and neural nodes, clean vector icon on dark background',
      synthesizePrompt: (userPrompt, hasAttachment, attachmentName, referenceStrength = 75, isRtl = false) => {
        if (hasAttachment) {
          return isRtl
            ? `تصميم شعار وهوية بصرية فيكتور موجه بالصورة المرجعية (${attachmentName || 'ملف مرجعي'}) بقوة ${referenceStrength}%: تبسيط وتجريد معالم الصورة وتحويلها إلى شعار حديث مينيمالي لـ "${userPrompt}"، خطوط هندسية نظيفة، توازن بصري ومساحات سلبية ذكية على خلفية صلبة.`
            : `Vector logo and brand identity synthesis guided by reference [${attachmentName || 'reference image'}] at ${referenceStrength}%: Abstracting reference into a modern minimalist logo mark for "${userPrompt}", golden ratio geometry, negative space, clean vector silhouette.`;
        }
        return isRtl
          ? `تصميم شعار وهوية بصرية فيكتور احترافية لـ "${userPrompt}"، خطوط هندسية نظيفة، توازن بصري متقن، رمز أيقوني حديث مع مساحات سلبية ذكية، عالي التباين وقابل للتكبير.`
          : `Modern vector logo design for "${userPrompt}", minimalist geometric badge, golden ratio composition, clever negative space, clean iconic symbol on solid background, professional brand identity.`;
      },
    },
  ];

  // Prompt-driven image generation (no forced visual style preset)

  // Image Generation Handler (x-ai/grok-imagine-image-2.0 via OpenRouter)
  const handleGenerateImage = () => {
    if (!isImageGenEnabled || isMaintenanceMode) {
      const msg = isRtl
        ? 'إنشاء الصور غير متاح حالياً. حاول مرة أخرى لاحقاً.'
        : 'Image creation isn’t available right now. Please try again later.';
      soundFx.playTabSwitch();
      setUnavailableBanner({ target: 'image', message: msg });
      showToast(isRtl ? 'توليد الصور غير متاح حالياً' : 'Image generation is not available right now');
      return;
    }

    const rawUserPrompt = imagePrompt.trim();
    if (!rawUserPrompt) {
      showToast(isRtl ? 'يرجى كتابة وصف الصورة أولاً' : 'Please enter an image prompt first');
      return;
    }
    if (rawUserPrompt.length > 5000) {
      showToast(isRtl ? 'الحد الأقصى للوصف هو 5000 حرف' : 'Prompt must be 5000 characters or fewer');
      return;
    }

    const refUrls = [
      attachedFile?.remoteUrl || attachedFile?.url,
      attachedSecondFile?.remoteUrl || attachedSecondFile?.url,
    ].filter((u): u is string => Boolean(u && u.trim()));

    // Credit-Based & Free Tier (3 images) Gating ($0.05 per image after 3 free images)
    if (freeImagesRemaining <= 0 && creditBalanceCents < imageChargeCents) {
      setSubscriptionNotice(
        isRtl
          ? `استخدمت صورك المجانية اليومية الـ 3 (تتجدد خلال ${formatResetCountdown(freeTierResetsAt, true) || '24 ساعة'}). تكلفة كل صورة إضافية بهذا النموذج ${formatModelPrice(imageUnitCents)} من رصيدك (رصيدك الحالي ${formatUsdCents(creditBalanceCents)}).`
          : `You've used today's 3 free images (they refill in ${formatResetCountdown(freeTierResetsAt, false) || '24 hours'}). Extra images with this model cost ${formatModelPrice(imageUnitCents)} each from your balance (current: ${formatUsdCents(creditBalanceCents)}).`
      );
      setShowSubscriptionModal(true);
      return;
    }

    const modelLabel = HIGGSFIELD_MODELS[selectedImageModel]?.name || 'Grok Imagine 2.0';
    const effectiveQuality = grokQuality;
    const effectiveResolution = grokResolution;

    setUnavailableBanner(null);
    setIsGeneratingImage(true);
    setImageGenProgress(15);
    setImageGenStatus(
      isRtl 
        ? (refUrls.length > 0
            ? `تعديل وتوجيه الصورة بواسطة ${modelLabel} عبر OpenRouter...` 
            : `توليد الصورة بواسطة ${modelLabel} عبر OpenRouter...`) 
        : (refUrls.length > 0
            ? `Editing image with ${modelLabel} via OpenRouter...` 
            : `Synthesizing via ${modelLabel} on OpenRouter...`)
    );

    const progressTimer = setTimeout(() => {
      setImageGenProgress(60);
      setImageGenStatus(
        isRtl
          ? `معالجة جودة ${modelLabel} بدقة ${effectiveResolution.toUpperCase()}...`
          : `Processing ${modelLabel} ${effectiveResolution.toUpperCase()} synthesis...`
      );
    }, 900);

    requestHiggsfieldImage({
      prompt: rawUserPrompt,
      model: selectedImageModel,
      quality: effectiveQuality,
      resolution: effectiveResolution,
      aspect_ratio: aspectRatio,
      image_url: refUrls[0],
      image_urls: refUrls.length > 0 ? refUrls : undefined,
      edit_mode: refUrls.length > 0,
    }).then((hfResult) => {
      clearTimeout(progressTimer);
      setIsGeneratingImage(false);
      setImageGenProgress(0);
      setImageGenStatus('');

      if (hfResult.status !== 'completed' || !hfResult.image_url) {
        if (hfResult.error) console.warn('[image] generation failed:', hfResult.error);
        if (hfResult.error === 'INSUFFICIENT_BALANCE') {
          const lowMsg = isRtl ? 'رصيدك غير كافٍ لإنشاء صورة. اشحن المحفظة للمتابعة.' : 'Not enough balance for an image. Top up your wallet to continue.';
          setUnavailableBanner({ target: 'image', message: lowMsg });
          showToast(lowMsg);
          setShowSubscriptionModal(true);
          return;
        }
        const msg =
          hfResult.status === 'unavailable'
            ? isRtl
              ? 'إنشاء الصور غير متاح حالياً. حاول مرة أخرى لاحقاً.'
              : 'Image creation isn’t available right now. Please try again later.'
            : isRtl
              ? 'تعذّر إنشاء الصورة. جرّب وصفاً مختلفاً أو حاول بعد قليل.'
              : 'Couldn’t create the image. Try a different description or try again shortly.';
        setUnavailableBanner({ target: 'image', message: msg });
        showToast(msg);
        return;
      }

      const usage = consumeImageAllowance();

      const appliedRes = (hfResult.resolution || effectiveResolution).toUpperCase();
      const appliedQuality = hfResult.quality || effectiveQuality;
      const newImage: GeneratedImageItem = {
        id: `img-${Date.now()}`,
        url: hfResult.image_url,
        remoteUrl: hfResult.remote_url,
        tempFilename: hfResult.temp_filename,
        tempPath: hfResult.temp_path,
        prompt: rawUserPrompt,
        engineeredPrompt: rawUserPrompt,
        styleModelName: hfResult.model || modelLabel,
        provider: hfResult.provider || HIGGSFIELD_MODELS[selectedImageModel]?.provider || 'OpenRouter / xAI Grok 2.0',
        typeKey: selectedImageType,
        aspectRatio: hfResult.aspectRatio || aspectRatio,
        lighting: lightingMood,
        quality: `${appliedRes} · ${appliedQuality}`,
        hasAttachment: refUrls.length > 0,
        attachmentName: attachedFile?.name,
        attachmentPreview: attachedFile?.url,
        referenceStrength: attachedFile ? referenceStrength : undefined,
        createdTime: isRtl ? 'الآن' : 'Just now',
      };

      setGeneratedImages(prev => [newImage, ...prev]);
      cacheGeneratedImageUri(newImage);
      setActiveFlowImageId(newImage.id);
      setImageViewMode('scenebuilder');
      soundFx.playReceive();
      showToast(
        usage.usedFree
          ? (isRtl
              ? `تم توليد الصورة (من الحصة المجانية — متبقي ${Math.max(0, freeImagesRemaining - 1)} من 3) ✨`
              : `Image generated (Free starter — ${Math.max(0, freeImagesRemaining - 1)} of 3 free left) ✨`)
          : (isRtl
              ? `تم توليد الصورة (خُصم ${formatUsdCents(usage.chargedCents)} من رصيدك) ✨`
              : `Image generated (${formatUsdCents(usage.chargedCents)} deducted from credits) ✨`)
      );
    }).catch(() => {
      clearTimeout(progressTimer);
      setIsGeneratingImage(false);
      setImageGenProgress(0);
      setImageGenStatus('');
      const msg = isRtl ? 'توليد الصور غير متاح حالياً.' : 'Image generation is not available right now.';
      setUnavailableBanner({ target: 'image', message: msg });
      showToast(msg);
    });
  };

  // 8 Video Category & Style Options (Shortened names)
  const videoTypeOptions = [
    {
      id: 'commercial_promo' as const,
      labelEn: 'Commercial',
      labelAr: 'إعلاني',
      descEn: 'Commercial ads & product marketing',
      descAr: 'إعلان تجاري وتسويق منتجات سينمائي',
      icon: Megaphone,
      color: 'from-amber-500/20 to-orange-500/20 text-amber-300 border-amber-500/30',
      defaultPromptEn: 'High-end commercial advertisement of a futuristic smartwatch floating above ripple water surface, gold neon rim light, slow motion turntable 4K',
      defaultPromptAr: 'إعلان تجاري فاخر عالي الدقة لمنتج ساعة ذكية تطفو فوق سطح زجاجي مائي مع إضاءة استوديو وانعكاسات ذهبية، حركة دوران سينمائية بطيئة',
    },
    {
      id: 'educational_sim' as const,
      labelEn: 'Educational',
      labelAr: 'تعليمي',
      descEn: 'Physics & engineering simulations',
      descAr: 'شرح هندسي وتجارب فيزيائية تفاعلية',
      icon: GraduationCap,
      color: 'from-blue-500/20 to-cyan-500/20 text-blue-300 border-blue-500/30',
      defaultPromptEn: 'Detailed educational 3D explosion view of a turbofan jet engine, showing aerodynamic airflow streamlines and thermal gradients with dynamic physics',
      defaultPromptAr: 'فيديو تعليمي عالي الدقة يوضح تفكيك محرك نفاث ثلاثي الأبعاد وعرض تدفق الهواء والحرارة بالألوان الطيفية مع أسهم إرشادية ديناميكية',
    },
    {
      id: 'cinematic_drone' as const,
      labelEn: 'Cinematic',
      labelAr: 'سينمائي',
      descEn: 'Sweeping aerial & anamorphic shot',
      descAr: 'مشاهد جوية وعدسات سينمائية احترافية',
      icon: Clapperboard,
      color: 'from-emerald-500/20 to-teal-500/20 text-emerald-300 border-emerald-500/30',
      defaultPromptEn: 'Sweeping aerial FPV drone shot flying through a mountain valley towards a futuristic cyber metropolis at sunset, cinematic lighting, 60fps',
      defaultPromptAr: 'لقطة درون سينمائية جوية تتنقل بسلاسة فوق جبال شاهقة ومدينة ذكية مستقبلية في وقت الغروب الذهبي، حركة كاميرا مدارية فائقة السلاسة',
    },
    {
      id: 'sketch_timelapse' as const,
      labelEn: 'Sketch',
      labelAr: 'سكيتش',
      descEn: 'Bring sketches & drawings to life',
      descAr: 'بث الحياة في الرسم اليدوي وتجسيده حركياً',
      icon: PenTool,
      color: 'from-rose-500/20 to-pink-500/20 text-rose-300 border-rose-500/30',
      defaultPromptEn: 'Hand-drawn pencil sketch of a planetary exploration rover gradually evolving into fully rendered realistic vehicle driving across Martian dunes',
      defaultPromptAr: 'تحريك سكيتش يدوي لمركبة استكشاف فضائية، تحول تدريجي ساحر من خطوط قلم الرصاص إلى مجسم حقيقي يتحرك على رمال كوكب المريخ',
    },
    {
      id: '3d_turntable' as const,
      labelEn: '3D Render',
      labelAr: 'مجسم 3D',
      descEn: '360 turntable & Octane render',
      descAr: 'استعراض مجسمات ثلاثية الأبعاد بدوران كامل',
      icon: Box,
      color: 'from-indigo-500/20 to-purple-500/20 text-indigo-300 border-indigo-500/30',
      defaultPromptEn: 'Full 360 turntable spin of a high-precision medical surgical robot, brushed titanium finish, studio softbox reflections, Octane render',
      defaultPromptAr: 'دوران 360 درجة كامل لمجسم روبوت جراحي نانوي، أسطح تيتانيوم مصقولة مع انعكاسات إضاءة استوديو معقدة وظلال ناعمة',
    },
    {
      id: 'vertical_reels' as const,
      labelEn: 'Reels / Shorts',
      labelAr: 'ريلز وشورتس',
      descEn: 'Fast-paced vertical social reels',
      descAr: 'محتوى عمودي سريع وجذاب لمنصات التواصل',
      icon: Play,
      color: 'from-cyan-500/20 to-sky-500/20 text-cyan-300 border-cyan-500/30',
      defaultPromptEn: 'Fast-paced vertical 9:16 short reel showcasing futuristic inventions at Latshin Academy, rapid cinematic camera cuts, viral sound visualizer beats',
      defaultPromptAr: 'مقطع ريلز عمودي 9:16 سريع الإيقاع يستعرض 5 اختراعات تقنية مدهشة في أكاديمية لاتشين، انتقالات بصرية ديناميكية وتأثيرات توهج ملفتة',
    },
    {
      id: 'ai_presenter' as const,
      labelEn: 'AI Presenter',
      labelAr: 'مقدم رقمي',
      descEn: 'Photoreal talking digital human',
      descAr: 'شخصية رقمية متحدثة بواقعية وإيماءات طبيعية',
      icon: UserIcon,
      color: 'from-teal-500/20 to-emerald-500/20 text-teal-300 border-teal-500/30',
      defaultPromptEn: 'Photorealistic AI digital human avatar in modern tech blazer, delivering welcome keynote on AI innovations with natural micro-expressions and eye contact',
      defaultPromptAr: 'مقدمة إخبارية رقمية فائقة الواقعية ترتدي زياً أكاديمياً عصرياً، تلقي كلمة ترحيبية في مؤتمر الذكاء الاصطناعي مع حركة شفاه وتعبيرات طبيعية',
    },
    {
      id: 'anime_vfx' as const,
      labelEn: 'Anime VFX',
      labelAr: 'أنمي',
      descEn: 'High-octane anime action & VFX',
      descAr: 'تحريك كرتوني ياباني ومؤثرات طاقة خارقة',
      icon: Palette,
      color: 'from-violet-500/20 to-fuchsia-500/20 text-violet-300 border-violet-500/30',
      defaultPromptEn: 'Epic anime action sequence, cyberpunk hero summoning glowing cyan plasma blade with crackling electricity particles, dramatic camera swoop, Shinkai style',
      defaultPromptAr: 'مشهد حركة أنمي ملحمي، مقاتل سايبربانك يستدعي سيفاً من البلازما الزرقاء مع جسيمات كهربائية متطايرة وإضاءة نيون مبهرة، أسلوب أفلام ماكوتو',
    },
  ];

  // Preset Keyframes for Video Motion & Storyboards
  const presetKeyframes: Array<{ id: string; nameAr: string; nameEn: string; url: string; type: VideoTypeKey; size: string }> = [];

  const handleVideoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        setAttachedKeyframe({
          name: file.name,
          url: reader.result as string,
          size: `${(file.size / (1024 * 1024)).toFixed(1)} MB`,
          type: file.type,
        });
        showToast(
          isRtl
            ? `تم إرفاق الصورة المرجعية: ${file.name}`
            : `Image reference attached: ${file.name}`
        );
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  const handleAvatarAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      showToast(isRtl ? 'حجم ملف الصوت يتجاوز الحد الأقصى (20 ميجابايت)' : 'Audio file must be 20 MB or smaller');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const sizeStr = file.size >= 1024 * 1024
        ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.max(1, Math.round(file.size / 1024))} KB`;
      setAttachedAudioRef({
        name: file.name,
        url: dataUrl,
        size: sizeStr,
        type: file.type || 'audio/mpeg',
      });
      try {
        const probe = new Audio(dataUrl);
        probe.addEventListener('loadedmetadata', () => {
          if (Number.isFinite(probe.duration) && probe.duration > 0) {
            const rounded = Math.max(1, Math.round(probe.duration));
            setAttachedAudioRef(prev => (prev && prev.url === dataUrl ? { ...prev, durationSec: rounded } : prev));
          }
        });
      } catch {}
      showToast(isRtl ? `تم إرفاق الملف الصوتي لمزامنة الشفاه: ${file.name}` : `Audio reference attached: ${file.name}`);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRemoveAvatarAudio = () => {
    setAttachedAudioRef(null);
    if (avatarAudioInputRef.current) {
      avatarAudioInputRef.current.value = '';
    }
    showToast(isRtl ? 'تمت إزالة الملف الصوتي' : 'Audio reference removed');
  };

  const handleSelectPresetKeyframe = (preset: typeof presetKeyframes[0]) => {
    setAttachedKeyframe({
      name: isRtl ? preset.nameAr : preset.nameEn,
      url: preset.url,
      size: preset.size,
      type: 'image/jpeg',
    });
    setSelectedVideoType(preset.type);
    setShowPresetKeyframes(false);
    showToast(isRtl ? `تم تفعيل إطار: ${preset.nameAr}` : `Keyframe loaded: ${preset.nameEn}`);
  };

  const handleRemoveKeyframe = () => {
    setAttachedKeyframe(null);
    if (videoAttachmentInputRef.current) {
      videoAttachmentInputRef.current.value = '';
    }
    showToast(isRtl ? 'تمت إزالة الصورة المرجعية' : 'Image reference removed');
  };

  // Video & Avatar Lip-Sync Handler via OpenRouter (alibaba/wan-3.0 & heygen/heygen-avatar-6)
  const handleGenerateVideo = async () => {
    if (!isVideoGenEnabled || isMaintenanceMode) {
      const msg = isRtl
        ? 'إنشاء الفيديو غير متاح حالياً. حاول مرة أخرى لاحقاً.'
        : 'Video creation isn’t available right now. Please try again later.';
      soundFx.playTabSwitch();
      setUnavailableBanner({ target: 'video', message: msg });
      showToast(isRtl ? 'توليد الريلز غير متاح حالياً' : 'Video generation is not available right now');
      return;
    }

    const isAvatarMode = modelCatalog.isAvatarModel(reelsVideoModel) || videoFlowMode === 'avatar_lipsync';
    const effectiveModel: HiggsfieldVideoModel = isAvatarMode
      ? (modelCatalog.isAvatarModel(reelsVideoModel) ? reelsVideoModel : modelCatalog.defaultOf('avatar').model_id)
      : (modelCatalog.isAvatarModel(reelsVideoModel) ? modelCatalog.defaultOf('video').model_id : reelsVideoModel);
    const videoUnitCents = modelCatalog.unitCents(effectiveModel, isAvatarMode ? 'avatar' : 'video');

    if (isAvatarMode) {
      if (!attachedKeyframe?.url) {
        setShowPresetKeyframes(true);
        showToast(
          isRtl
            ? 'وضع Avatar (Lip-Sync) يتطلب رفع صورة الشخصية المرجعية أولاً'
            : 'Avatar lip-sync requires uploading a reference character photo'
        );
        return;
      }
      if (!attachedAudioRef?.url) {
        showToast(
          isRtl
            ? 'وضع Avatar (Lip-Sync) يتطلب رفع ملف صوتي للمزامنة (MP3 / WAV / M4A)'
            : 'Avatar lip-sync requires uploading an audio reference file (MP3 / WAV / M4A)'
        );
        avatarAudioInputRef.current?.click();
        return;
      }
    } else if (!videoPrompt.trim()) {
      showToast(isRtl ? 'يرجى كتابة وصف الفيديو أولاً' : 'Please enter a video prompt first');
      return;
    }

    const promptToSend = videoPrompt.trim() || (isAvatarMode
      ? 'Natural expressive lip-sync talking avatar video matching the uploaded character photo and spoken audio reference.'
      : '');

    // Credit-Based Gating: $0.07 per second of video (0 free videos)
    const plannedDurationSec = isAvatarMode && attachedAudioRef?.durationSec
      ? Math.max(5, Math.min(30, attachedAudioRef.durationSec))
      : (videoDurationSec > 5 ? 10 : 5);
    const requiredVideoCents = chargeCents(videoUnitCents, plannedDurationSec);
    if (creditBalanceCents < requiredVideoCents) {
      setSubscriptionNotice(
        isRtl
          ? `توليد الفيديو بهذا النموذج يكلف ${formatModelPrice(videoUnitCents)} للثانية (${formatUsdCents(requiredVideoCents)} لفيديو ${plannedDurationSec} ثوانٍ). رصيدك الحالي ${formatUsdCents(creditBalanceCents)}.`
          : `This model costs ${formatModelPrice(videoUnitCents)}/sec (${formatUsdCents(requiredVideoCents)} for a ${plannedDurationSec}s clip). Current balance: ${formatUsdCents(creditBalanceCents)}. Top up credits to generate.`
      );
      setShowSubscriptionModal(true);
      return;
    }

    setUnavailableBanner(null);
    setIsGeneratingVideo(true);
    setVideoProgress(15);
    const selectedModelMeta = HIGGSFIELD_MODELS[effectiveModel] || { name: isAvatarMode ? 'Avatar' : 'Wan 3.0', shortName: isAvatarMode ? 'Avatar' : 'Wan 3.0' };
    setVideoGenStatus(
      isRtl 
        ? `جاري الإرسال إلى ${selectedModelMeta.name} عبر OpenRouter...` 
        : `Submitting to ${selectedModelMeta.name} via OpenRouter API...`
    );

    try {
      setVideoProgress(35);
      setVideoGenStatus(
        isAvatarMode
          ? (isRtl ? 'جاري مزامنة الشفاه وتحريك ملامح الصورة مع الصوت...' : 'Synchronizing avatar lip-sync with audio reference...')
          : (isRtl ? 'حساب مسار الكاميرا ومزامنة الصوت عبر Wan 3.0...' : 'Synthesizing frames & audio via Wan 3.0...')
      );

      const resp = await requestHiggsfieldVideo({
        model: effectiveModel,
        prompt: promptToSend,
        aspect_ratio: videoAspectRatio,
        duration: plannedDurationSec,
        resolution: isAvatarMode ? avatarResolution : '1080p',
        image_url: attachedKeyframe?.url,
        audio_url: isAvatarMode ? attachedAudioRef?.url : undefined,
      });

      if (resp.status !== 'completed' || !resp.video_url) {
        if (resp.error) console.warn('[video] generation failed:', resp.error);
        if (resp.error === 'INSUFFICIENT_BALANCE') {
          const lowMsg = isRtl ? 'رصيدك غير كافٍ لهذا الفيديو. اشحن المحفظة للمتابعة.' : 'Not enough balance for this video. Top up your wallet to continue.';
          setUnavailableBanner({ target: 'video', message: lowMsg });
          showToast(lowMsg);
          setShowSubscriptionModal(true);
          return;
        }
        const msg =
          resp.status === 'unavailable'
            ? isRtl
              ? 'إنشاء الفيديو غير متاح حالياً. حاول مرة أخرى لاحقاً.'
              : 'Video creation isn’t available right now. Please try again later.'
            : isRtl
              ? 'تعذّر إنشاء الفيديو. جرّب وصفاً مختلفاً أو حاول بعد قليل.'
              : 'Couldn’t create the video. Try a different description or try again shortly.';
        setUnavailableBanner({ target: 'video', message: msg });
        showToast(msg);
        return;
      }

      setVideoProgress(85);
      setVideoGenStatus(isRtl ? 'مزامنة الصوت وحفظ الملف مؤقتاً...' : 'Finalizing stream & saving temp file...');

      const pickedThumb = resp.thumbnail || attachedKeyframe?.url || '';
      const billedDurationSec = resp.durationSec || plannedDurationSec;

      const newReel: GeneratedReelItem = {
        id: `reel-${Date.now()}`,
        title: isAvatarMode
          ? (videoPrompt.trim() ? videoPrompt.trim().slice(0, 32) : `Avatar · ${attachedAudioRef?.name || 'Lip-Sync'}`)
          : (promptToSend.slice(0, 32) + '...'),
        prompt: promptToSend,
        typeKey: isAvatarMode ? 'ai_presenter' : selectedVideoType,
        thumbnail: pickedThumb,
        videoUrl: resp.video_url,
        remoteUrl: resp.remote_url,
        tempFilename: resp.temp_filename,
        tempPath: resp.temp_path,
        mimeType: resp.mime_type || inferVideoMimeType(resp.video_url),
        duration: `0:${billedDurationSec < 10 ? '0' + billedDurationSec : billedDurationSec}`,
        durationSec: billedDurationSec,
        fps: videoFps,
        aspectRatio: videoAspectRatio,
        cameraMotion: cameraMotion,
        provider: `${selectedModelMeta.shortName} · OpenRouter`,
        hasAttachment: !!attachedKeyframe,
        attachmentName: attachedKeyframe?.name,
        attachmentPreview: attachedKeyframe?.url,
        motionStrength: keyframeMotionStrength,
        createdTime: isRtl ? 'الآن' : 'Just now',
      };

      setVideoProgress(100);
      soundFx.playReceive();
      setGeneratedReels(prev => [newReel, ...prev]);
      cacheGeneratedVideoUri(newReel);
      setReelsViewMode('flow');
      setActiveFlowReelId(newReel.id);
      setIsStageVideoPlaying(true);
      const { chargedCents } = consumeVideoCredits(billedDurationSec);
      showToast(
        isRtl
          ? `تم توليد الفيديو (${billedDurationSec}ث · خُصم ${formatUsdCents(chargedCents)}) ✨`
          : `Video generated (${billedDurationSec}s · ${formatUsdCents(chargedCents)} deducted) ✨`
      );
    } catch (err: any) {
      console.error('Error generating reel:', err);
      const msg = isRtl ? 'إنشاء الفيديو غير متاح حالياً. حاول مرة أخرى لاحقاً.' : 'Video creation isn’t available right now. Please try again later.';
      setUnavailableBanner({ target: 'video', message: msg });
      showToast(msg);
    } finally {
      setIsGeneratingVideo(false);
      setVideoProgress(0);
      setVideoGenStatus('');
    }
  };

  // Scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [displayedMessages.length, streamingDelta]);



  // In-app notifications from Web Admin → Notifications
  const appNotifications = useAppNotifications(Boolean(userProfile.isSignedIn));
  const [dismissedPopupIds, setDismissedPopupIds] = useState<string[]>([]);

  /** Runs a notification button: in-app screen (latshin:…) or external link / download. */
  const handleNotificationAction = (url: string | null | undefined) => {
    if (!url) return;
    switch (url) {
      case 'latshin:wallet':
        setSubscriptionNotice(null);
        setShowSubscriptionModal(true);
        return;
      case 'latshin:chat':
        setCurrentTab('chat');
        return;
      case 'latshin:images':
        setCurrentTab('image_demo');
        return;
      case 'latshin:video':
        setCurrentTab('video_demo');
        return;
      case 'latshin:inbox':
        setCurrentTab('inbox');
        return;
      case 'latshin:settings':
        setIsSettingsOpen(true);
        return;
      default:
        if (/^https?:\/\//i.test(url)) void openExternalUrl(url).catch(() => showToast(isRtl ? 'تعذّر فتح الرابط' : 'Could not open the link'));
    }
  };

  return {
    PROFILE_AVATARS,
    activeFlowImageId,
    activeFlowReelId,
    activeWatchVideo,
    announcements,
    attachedAudioRef,
    attachedKeyframe,
    attachedSecondFile,
    cardCvc,
    cardExpiry,
    cardHolder,
    cardNumber,
    chatSearchQuery,
    chatVideoStage,
    checkoutError,
    checkoutTargetPack,
    copiedHandle,
    copiedId,
    currentFontPreset,
    customAmountError,
    customTopUpAmount,
    deletingConvId,
    editingConvId,
    editingTitleText,
    enabledPaymentMethods,
    failedMobileLogoIds,
    flowPopover,
    freeMessagesRemaining,
    generatedImages,
    grokQuality,
    grokResolution,
    handleBarcodeScanSuccess,
    handleProceedWithCustomAmount,
    imageFlowMode,
    imageGenProgress,
    imageGenStatus,
    imagePrompt,
    imageViewMode,
    inputMessage,
    isAuthModalOpen,
    isChatSearchOpen,
    isDrawerOpen,
    isEditingProfileName,
    isGeneratingChatVideo,
    isGeneratingImage,
    isGeneratingVideo,
    isJustSent,
    isManualCardMethod,
    isNotesDrawerOpen,
    isProcessingPayment,
    isQrOrBarcodeMethod,
    isSavingToDeviceId,
    isSavingToPath,
    isSettingsOpen,
    isShareModalOpen,
    isSoundOn,
    isStandaloneNative,
    isStreaming,
    isVideoMuted,
    language,
    mediaLightboxState,
    onCreateConversation,
    onDeleteConversation,
    onReportMessage,
    onSignOut,
    onTogglePinConversation,
    onUpdateConversationTitle,
    paymentRefInput,
    pendingChatImage,
    previewImageDims,
    previewImageModal,
    previewVideoDims,
    previewVideoModal,
    profileNameDraft,
    promoCodes,
    reportDetails,
    reportReason,
    reportingMessage,
    saveFilenameInput,
    savePathModal,
    savePathResult,
    saveTargetDirInput,
    savedNotes,
    selectedPaymentMethodId,
    setActiveConvId,
    setActiveFlowImageId,
    setActiveFlowReelId,
    setActiveWatchVideo,
    setAspectRatio,
    setAttachedFile,
    setAttachedKeyframe,
    setAvatarResolution,
    setCameraMotion,
    setCardCvc,
    setCardExpiry,
    setCardHolder,
    setCardNumber,
    setChatSearchQuery,
    setCheckoutError,
    setCheckoutTargetPack,
    setCopiedHandle,
    setCurrentTab,
    setCustomAmountError,
    setCustomTopUpAmount,
    setDeletingConvId,
    setEditingConvId,
    setEditingTitleText,
    setFailedMobileLogoIds,
    setFlowPopover,
    setGrokQuality,
    setGrokResolution,
    setImageFlowMode,
    setImagePrompt,
    setImageViewMode,
    setInputMessage,
    setIsAuthModalOpen,
    setIsChatSearchOpen,
    setIsDrawerOpen,
    setIsEditingProfileName,
    setIsNotesDrawerOpen,
    setIsPlayingVideo,
    setIsSettingsOpen,
    setIsShareModalOpen,
    setIsSoundOn,
    setIsStageVideoPlaying,
    setIsStreaming,
    setIsVideoMuted,
    setKeyframeMotionStrength,
    setLanguage,
    setLocalVideoMessages,
    setMediaLightboxState,
    setPaymentRefInput,
    setPendingChatImage,
    setPreviewImageDims,
    setPreviewImageModal,
    setPreviewVideoDims,
    setPreviewVideoModal,
    setProfileNameDraft,
    setReelsVideoModel,
    setReelsViewMode,
    setReportDetails,
    setReportReason,
    setReportingMessage,
    setResearchModeEnabled,
    setSaveFilenameInput,
    setSavePathModal,
    setSaveTargetDirInput,
    setScannedBarcodeData,
    setSelectedImageModel,
    setSelectedPaymentMethodId,
    setShowAiDisclosure,
    setShowBarcodeScanner,
    setShowPresetAttachments,
    setShowPresetKeyframes,
    setShowSubscriptionModal,
    setStreamingDelta,
    setSubscriptionNotice,
    setUnavailableBanner,
    setVideoAspectRatio,
    setVideoDurationSec,
    setVideoFlowMode,
    setVideoFps,
    setVideoPrompt,
    showAiDisclosure,
    showBarcodeScanner,
    showPresetAttachments,
    showPresetKeyframes,
    showSubscriptionModal,
    streamingDelta,
    subscriptionNotice,
    toastMessage,
    toggleSaveNotebookNote,
    unavailableBanner,
    userProfile,
    videoDurationSec,
    videoGenStatus,
    videoProgress,
    videoPrompt,
  
    activeConvId,
    aspectRatio,
    attachedFile,
    avatarAudioInputRef,
    avatarResolution,
    cameraMotion,
    chatMediaInputRef,
    chatTextareaRef,
    conversations,
    creditBalanceCents,
    freeTierResetsAt,
    ...appNotifications,
    modelCatalog,
    imageUnitCents,
    dismissedPopupIds,
    setDismissedPopupIds,
    handleNotificationAction,
    currentTab,
    displayedMessages,
    fileInputRef,
    freeImagesRemaining,
    generatedReels,
    getMessagesForConv,
    handleAvatarAudioUpload,
    handleChatImageAttach,
    handleCompletePaymentCheckout,
    handleConfirmSaveToPath,
    handleCopy,
    handleDeleteImage,
    handleDeleteReel,
    handleFileUpload,
    handleGenerateImage,
    handleGenerateVideo,
    handleOpenLiveSupport,
    handleRemoveAttachment,
    handleRemoveAvatarAudio,
    handleRemoveKeyframe,
    handleRemoveSecondAttachment,
    handleResetQuotas,
    handleSandboxAddCredits,
    handleSaveToDevice,
    handleSecondFileUpload,
    handleSelectPresetAttachment,
    handleSelectPresetKeyframe,
    handleSend,
    handleStartCreditTopUpCheckout,
    handleVideoFileUpload,
    isImageGenEnabled,
    isMaintenanceMode,
    isRtl,
    isVideoGenEnabled,
    keyframeMotionStrength,
    messagesContainerRef,
    messagesEndRef,
    openChatLightbox,
    openSaveToPathModal,
    presetKeyframes,
    profileFileInputRef,
    reelsVideoModel,
    reelsViewMode,
    researchModeEnabled,
    scannedBarcodeData,
    secondFileInputRef,
    selectedAvatarPreset,
    selectedImageModel,
    sendPhotoOnly,
    showToast,
    submitChatPrompt,
    updateUserProfile,
    videoAspectRatio,
    videoAttachmentInputRef,
    videoFlowMode,
    videoFps,
    videoTypeOptions,
};
}
