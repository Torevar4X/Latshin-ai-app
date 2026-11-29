import React, { useState, useEffect, useRef } from 'react';
import { 
  Smartphone, Monitor, Moon, Sun, Sparkles, 
  ShieldCheck, Layers, ExternalLink, Activity, Info
} from 'lucide-react';

import { MobileAppSimulator } from './app-ai';
import { AdminWebPanel } from './web-admin';
import { ClerkAuthControls } from './components/common/ClerkAuthControls';
import { AuthModal } from './components/common/AuthModal';
import { isNativeAndroidRuntime } from './utils/nativeAndroid';

import { 
  INITIAL_TIERS, 
  INITIAL_MODELS, 
  INITIAL_API_KEYS, 
  INITIAL_KEY_EVENTS, 
  INITIAL_PERSONA_PROMPT, 
  INITIAL_USERS, 
  INITIAL_REPORTS, 
  INITIAL_ANNOUNCEMENTS, 
  INITIAL_PROMO_CODES, 
  INITIAL_AUDIT_LOGS, 
  INITIAL_FEATURE_FLAGS, 
  INITIAL_CONVERSATIONS, 
  INITIAL_MESSAGES,
  INITIAL_PAYMENT_METHODS,
  INITIAL_PAYMENT_TRANSACTIONS,
} from './data/mockData';

import { 
  SubscriptionTier, Model, ApiKey, ApiKeyChangeEvent, 
  User, MessageReport, Announcement, PromoCode, AuditLog, 
  FeatureFlag, Conversation, Message, PaymentMethod, PaymentTransaction,
  ResearchSource, ResearchVideo, BarcodeScanData
} from './types';

import { DEFAULT_FREE_MODELS, VISION_FREE_MODELS, isVisionCapableModel, fetchLiveFreeOpenRouterModels } from './utils/openRouterModels';
import { summarizeConversationContext } from './utils/conversationSummarizer';
import { backendUrl, fetchAdminVault, getHiggsfieldStatus } from './services/higgsfieldApiService';
import { requestTopup, useAccount } from './services/account';
import { AccountGate } from './app-ai/AccountGate';
import {
  FREE_TIER_MESSAGE_LIMIT,
  FREE_TIER_IMAGE_LIMIT,
  IMAGE_COST_CENTS,
  DEFAULT_PROMO_BONUS_CENTS,
  calculateVideoCostCents,
} from './utils/billingPricing';

export default function App() {
  const isNativeAndroid = isNativeAndroidRuntime();

  // Navigation View (Android App and Web Admin alone)
  const [viewMode, setViewMode] = useState<'mobile' | 'admin'>(() => {
    if (!isNativeAndroid && typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('mode') === 'admin') return 'admin';
    }
    return 'mobile';
  });
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);

  // Automatic OpenRouter round-robin pointer & per-model rate-limit cooldown cache
  const modelCooldownRef = useRef<Record<string, number>>({});
  const roundRobinCursorRef = useRef<number>(0);

  // Synchronized Ecosystem State
  const [tiers, setTiers] = useState<SubscriptionTier[]>(INITIAL_TIERS);
  const [models, setModels] = useState<Model[]>(() => {
    try {
      const saved = localStorage.getItem('latshin_free_models');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {
      console.error(e);
    }
    return DEFAULT_FREE_MODELS;
  });

  // Automatically fetch latest free models from OpenRouter public registry
  useEffect(() => {
    fetchLiveFreeOpenRouterModels().then(liveModels => {
      if (liveModels && liveModels.length > 0) {
        setModels(prev => {
          const userDefaultId = prev.find(m => m.is_default)?.id;
          const userDisabledIds = new Set(prev.filter(m => !m.is_enabled).map(m => m.id));

          const merged = liveModels.map((m, idx) => ({
            ...m,
            is_default: userDefaultId ? m.id === userDefaultId : idx === 0,
            is_enabled: !userDisabledIds.has(m.id),
          }));

          try {
            localStorage.setItem('latshin_free_models', JSON.stringify(merged));
          } catch (e) {}

          return merged;
        });
      }
    });
  }, []);
  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
  useEffect(() => {
    // Purge raw keys left in localStorage by older builds (keys now live only in Supabase)
    try {
      localStorage.removeItem('latshin_live_api_keys');
    } catch {}
  }, []);
  const [keyEvents, setKeyEvents] = useState<ApiKeyChangeEvent[]>(INITIAL_KEY_EVENTS);
  const [personaPrompt, setPersonaPrompt] = useState<string>(INITIAL_PERSONA_PROMPT);
  const [users, setUsers] = useState<User[]>(INITIAL_USERS);
  const [reports, setReports] = useState<MessageReport[]>(INITIAL_REPORTS);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [promoCodes, setPromoCodes] = useState<PromoCode[]>(INITIAL_PROMO_CODES);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(INITIAL_AUDIT_LOGS);
  const [featureFlags, setFeatureFlags] = useState<FeatureFlag[]>(INITIAL_FEATURE_FLAGS);
  const [minAppVersion, setMinAppVersion] = useState<string>('1.0.0');

  const [conversations, setConversations] = useState<Conversation[]>(() => {
    try {
      const saved = localStorage.getItem('latshin_conversations');
      if (saved) {
        const parsed = JSON.parse(saved);
        const real = Array.isArray(parsed) ? parsed.filter((c: Conversation) => !/^conv-[1-9]$/.test(c.id)) : [];
        if (real.length > 0) return real;
      }
    } catch (e) {
      console.error(e);
    }
    return [
      {
        id: 'conv-welcome',
        user_id: 'local',
        title: 'محادثة جديدة',
        is_pinned: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
    ];
  });

  // Chat history is kept on this device (localStorage, newest 200 messages per chat)
  const [messages, setMessages] = useState<Record<string, Message[]>>(() => {
    try {
      const saved = localStorage.getItem('latshin_messages_v2');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {}
    return {};
  });

  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        const trimmed: Record<string, Message[]> = {};
        for (const [id, list] of Object.entries(messages)) trimmed[id] = (list || []).slice(-200);
        localStorage.setItem('latshin_messages_v2', JSON.stringify(trimmed));
      } catch {
        // storage full: keep only the 50 newest messages per chat
        try {
          const small: Record<string, Message[]> = {};
          for (const [id, list] of Object.entries(messages)) small[id] = (list || []).slice(-50);
          localStorage.setItem('latshin_messages_v2', JSON.stringify(small));
        } catch {}
      }
    }, 400);
    return () => window.clearTimeout(t);
  }, [messages]);

  useEffect(() => {
    try {
      localStorage.setItem('latshin_conversations', JSON.stringify(conversations));
    } catch (e) {
      console.error(e);
    }
  }, [conversations]);

  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>(() => {
    try {
      const saved = localStorage.getItem('latshin_payment_methods');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const hydrated: PaymentMethod[] = parsed.map((item: PaymentMethod) => {
            const initialMatch = INITIAL_PAYMENT_METHODS.find((m) => m.id === item.id);
            return {
              ...item,
              logo_url: 'logo_url' in item ? item.logo_url : initialMatch?.logo_url,
              qr_code_url: 'qr_code_url' in item ? item.qr_code_url : initialMatch?.qr_code_url,
              supports_barcode:
                item.supports_barcode ?? initialMatch?.supports_barcode,
            };
          });
          for (const requiredId of ['pm-wallet-barcode', 'pm-mobile-card-qr']) {
            const defaultMethod = INITIAL_PAYMENT_METHODS.find((m) => m.id === requiredId);
            if (defaultMethod && !hydrated.some((m: PaymentMethod) => m.id === defaultMethod.id)) {
              hydrated.push(defaultMethod);
            }
          }
          return hydrated;
        }
      }
    } catch (e) {
      console.error(e);
    }
    return INITIAL_PAYMENT_METHODS;
  });

  const [paymentTransactions, setPaymentTransactions] = useState<PaymentTransaction[]>(() => {
    try {
      const saved = localStorage.getItem('latshin_payment_transactions');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {
      console.error(e);
    }
    return INITIAL_PAYMENT_TRANSACTIONS;
  });

  useEffect(() => {
    try {
      localStorage.setItem('latshin_payment_methods', JSON.stringify(paymentMethods));
    } catch (e) {
      console.error(e);
    }
  }, [paymentMethods]);

  useEffect(() => {
    try {
      localStorage.setItem('latshin_payment_transactions', JSON.stringify(paymentTransactions));
    } catch (e) {
      console.error(e);
    }
  }, [paymentTransactions]);

  // Payment methods are managed in the Web Admin console (Supabase app_config.payment_methods)
  useEffect(() => {
    getHiggsfieldStatus().then((st: any) => {
      if (Array.isArray(st?.paymentMethods) && st.paymentMethods.length > 0) setPaymentMethods(st.paymentMethods);
    });
  }, []);

  // Real account (Supabase Auth) + server-side wallet. Balance and free allowance are read-only
  // here: the API charges usage and admins approve top-ups.
  const account = useAccount();
  const creditBalanceCents = account.profile?.balance_cents ?? 0;
  const freeMessagesRemaining = account.profile?.free_messages_remaining ?? 0;
  const freeImagesRemaining = account.profile?.free_images_remaining ?? 0;

  // Mirror the signed-in user into the mobile profile UI
  useEffect(() => {
    if (!account.profile) return;
    window.dispatchEvent(
      new CustomEvent('latshin:clerk-user-updated', {
        detail: {
          isSignedIn: true,
          name: account.profile.display_name || account.profile.email?.split('@')[0] || '',
          email: account.profile.email || '',
        },
      })
    );
  }, [account.profile?.id, account.profile?.display_name]);

  // Usage is charged by the server; just refresh the wallet afterwards.
  const handleConsumeMessage = () => account.refreshSoon();
  const handleConsumeImage = (): { usedFree: boolean; chargedCents: number } => {
    const usedFree = freeImagesRemaining > 0;
    account.refreshSoon();
    return { usedFree, chargedCents: usedFree ? 0 : IMAGE_COST_CENTS };
  };
  const handleConsumeVideo = (durationSec: number): { chargedCents: number } => {
    account.refreshSoon();
    return { chargedCents: calculateVideoCostCents(durationSec) };
  };
  const handleResetBillingQuota = () => account.refreshSoon();
  const handleAddTestCredits = () => account.refreshSoon();

  // Hydrate API keys & feature flags from Supabase/Server Vault on load + live sync listener
  useEffect(() => {
    // Keys, flags and the system prompt come from Supabase (via /api/admin/vault) once signed in.
    const loadVault = () => {
      fetchAdminVault().then((vault) => {
        if (!vault) return;
        if (Array.isArray(vault.featureFlags) && vault.featureFlags.length > 0) setFeatureFlags(vault.featureFlags);
        if (Array.isArray(vault.openRouterKeys)) setApiKeys(vault.openRouterKeys);
        if (typeof vault.systemPrompt === 'string' && vault.systemPrompt.trim()) setPersonaPrompt(vault.systemPrompt);
      });
    };
    loadVault();
    window.addEventListener('latshin:admin-session', loadVault);

    const handleConfigUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent<{ configured?: boolean; featureFlags?: FeatureFlag[] }>).detail;
      if (detail?.featureFlags && Array.isArray(detail.featureFlags) && detail.featureFlags.length > 0) {
        setFeatureFlags(detail.featureFlags);
      }
    };

    window.addEventListener('latshin:config-updated', handleConfigUpdate);
    return () => {
      window.removeEventListener('latshin:config-updated', handleConfigUpdate);
      window.removeEventListener('latshin:admin-session', loadVault);
    };
  }, []);

  // Toggle Dark Mode on <html> tag
  const toggleTheme = () => {
    setIsDarkMode(prev => {
      const next = !prev;
      if (next) {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
      return next;
    });
  };

  // Synchronized Handlers: Sending a message in mobile (tier-aware & live OpenRouter powered + NotebookLM research)
  const handleSendMessage = async (
    convId: string,
    text: string,
    tierId?: string,
    imageAttachment?: { dataUrl: string; mimeType: string; fileName?: string },
    enableResearch = true
  ): Promise<string> => {
    // Append user message
    const userMsg: Message = {
      id: `usr-msg-${Date.now()}`,
      conversation_id: convId,
      role: 'user',
      content: text,
      created_at: new Date().toISOString(),
    };

    setMessages(prev => ({
      ...prev,
      [convId]: [...(prev[convId] || []), userMsg],
    }));

    // Update conversation timestamp
    setConversations(prev => prev.map(c => c.id === convId ? { ...c, updated_at: new Date().toISOString() } : c));

    // Discover real trusted sources + explanatory video clips for substantive non-image research queries
    let discoveredSources: ResearchSource[] = [];
    let discoveredVideos: ResearchVideo[] = [];
    let discoveredQuery = '';

    const trimmedText = text.trim();
    const isCasualGreeting =
      /^(?:(?:hi+|hey+|hello+|yo+|hola|good\s+(?:morning|afternoon|evening)|مرحبا+|أهلا+|اهلا+|السلام\s+عليكم|هلا+|صباح\s+الخير|مساء\s+الخير)[\s،,!.]*)*(?:how\s+are\s+you\??|what'?s\s+up\??|thanks?(?:\s+you)?|thx|ok(?:ay)?|cool|nice|great|bye|goodbye|كيف\s+حالك[م]?\??|كيفك[م]?\??|شو\s+أخبارك\??|شكرا+|شكراً+|تمام|مع\s+السلامة)?[!.\s؟?]*$/i.test(
        trimmedText
      ) &&
      /(hi+|hey+|hello+|yo+|hola|good\s+(?:morning|afternoon|evening)|how\s+are\s+you|what'?s\s+up|thanks|thx|okay|bye|مرحبا|أهلا|اهلا|السلام\s+عليكم|هلا|صباح\s+الخير|مساء\s+الخير|كيف\s+حالك|كيفك|شو\s+أخبارك|شكرا|تمام|مع\s+السلامة)/i.test(
        trimmedText
      );

    const isMetaFollowUp =
      /(المسألة\s+(الأولى|الثانية|الثالثة|السابقة)|السؤال\s+(الأول|الثاني|السابق)|هذا\s+(الكود|الحل|المثال|الشرح|الموضوع)|النقطة\s+(الأولى|الثانية)|أعلاه|problem\s*[123]|question\s*[123]|this\s+(code|solution|answer|example)|above\s+(code|solution))/i.test(
        trimmedText
      ) ||
      /^(أعطني\s+أمثلة(?:\s+(?:تطبيقية|واقعية|مبسطة|عملية|بسيطة|سريعة))*|اعطني\s+امثلة(?:\s+(?:تطبيقية|واقعية|مبسطة|عملية|بسيطة|سريعة))*|أمثلة(?:\s+(?:تطبيقية|مبسطة|واقعية|عملية))+|لخ[ّ]?ص\s+(?:أبرز\s+المحطات|أهم\s+النقاط).*|اختصر.*|أكمل.*|تابع.*|وضح\s+أكثر.*|اشرح\s+(?:أكثر|لي\s+أكثر|هذا|خطوة\s+بخطوة).*|اختبر\s+فهمي.*|اسألني.*|أضف\s+أمثلة\s+اختبار.*|حول\s+ذلك\s+إلى.*|أنشئ\s+جدول\s+مقارنة.*|ماهي\s+ابرز\s+(?:اختصاصات|المحطات)\s+والاحداث.*|ما\s+هي\s+الحالات\s+الحدية.*|summarize(?:\s+the|\s+this|\s+key|\s+briefly)?|quiz\s+me.*|test\s+my\s+understanding.*|give\s+me\s+(?:an?\s+)?(?:practical\s+|simple\s+)*examples?(?:\s+please)?|walk\s+me\s+through.*|what\s+edge\s+cases.*|show\s+quick\s+test\s+cases.*|continue|elaborate)[!.\s؟?]*$/i.test(
        trimmedText
      );

    if (
      enableResearch &&
      !imageAttachment?.dataUrl &&
      !isCasualGreeting &&
      !isMetaFollowUp &&
      trimmedText.length >= 3
    ) {
      try {
        const res = await fetch(backendUrl('/api/research/discover'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: trimmedText, includeVideos: true }),
          signal: AbortSignal.timeout(5500),
        });
        if (res.ok) {
          const data = await res.json();
          if (!data?.skippedMeta) {
            if (Array.isArray(data?.sources)) discoveredSources = data.sources;
            if (Array.isArray(data?.videos)) discoveredVideos = data.videos;
            if (typeof data?.query === 'string') discoveredQuery = data.query;
          }
        }
      } catch (researchErr) {
        console.warn('Research discovery skipped:', researchErr);
      }
    }

    const researchGroundingBlock =
      discoveredSources.length > 0 || discoveredVideos.length > 0
        ? `\n\n[LIVE_INTERNET_RESEARCH_RESULTS for "${discoveredQuery || text}"]:\n` +
          (discoveredSources.length > 0
            ? discoveredSources
                .map(
                  (s) =>
                    `[${s.index}] ${s.title} (${s.provider}${s.year ? `, ${s.year}` : ''}) - ${s.url}${
                      s.snippet ? `\nDetails: ${s.snippet}` : ''
                    }`
                )
                .join('\n')
            : '') +
          (discoveredVideos.length > 0
            ? `\nRelated YouTube videos found:\n` +
              discoveredVideos.map((v) => `- "${v.title}" (${v.channel})`).join('\n')
            : '') +
          `\nIMPORTANT: These results were retrieved live from the internet right now. Synthesize an accurate, helpful answer directly from these retrieved facts and cite sources inline as [1], [2], etc. NEVER claim that you have no internet access or no reliable information when facts appear above. Do NOT invent extra URLs. These verified sources${
            discoveredVideos.length > 0 ? ` and ${discoveredVideos.length} explanatory video(s)` : ''
          } are attached directly below your message.`
        : '';

    // Order candidate free models with cooldown awareness + automatic round-robin rotation
    let baseEnabledModels = [...models.filter(m => m.is_enabled)].sort((a, b) => {
      if (a.is_default) return -1;
      if (b.is_default) return 1;
      return a.fallback_rank - b.fallback_rank;
    });

    if (imageAttachment?.dataUrl) {
      const enabledVisionModels = baseEnabledModels.filter(m => isVisionCapableModel(m));
      const seenIds = new Set(enabledVisionModels.map(m => m.id));
      const mergedVisionModels = [...enabledVisionModels];
      for (const vm of VISION_FREE_MODELS) {
        if (!seenIds.has(vm.id)) {
          mergedVisionModels.push(vm);
          seenIds.add(vm.id);
        }
      }
      baseEnabledModels = mergedVisionModels;
    } else if (baseEnabledModels.length === 0) {
      baseEnabledModels.push({
        id: 'meta-llama/llama-3.3-70b-instruct:free',
        provider_id: 'openrouter',
        display_name: 'Llama 3.3 70B Instruct (Free)',
        pricing_prompt: 0,
        pricing_completion: 0,
        is_free: true,
        is_enabled: true,
        is_default: true,
        fallback_rank: 1,
        context_length: 131072,
      });
    }

    const nowTs = Date.now();
    const healthyModels = baseEnabledModels.filter(m => (modelCooldownRef.current[m.id] || 0) <= nowTs);
    const cooledModels = baseEnabledModels.filter(m => (modelCooldownRef.current[m.id] || 0) > nowTs);

    let candidateModels: Model[] = baseEnabledModels;
    if (healthyModels.length > 0) {
      const startIdx = roundRobinCursorRef.current % healthyModels.length;
      roundRobinCursorRef.current = (roundRobinCursorRef.current + 1) % 100000;
      candidateModels = [
        ...healthyModels.slice(startIdx),
        ...healthyModels.slice(0, startIdx),
        ...cooledModels,
      ];
    }

    const currentUserMessageContent:
      | string
      | Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }> =
      imageAttachment?.dataUrl
        ? [
            { type: 'text', text: text || 'Please examine this image and respond.' },
            { type: 'image_url', image_url: { url: imageAttachment.dataUrl } },
          ]
        : text;

    const isCreditFunded = creditBalanceCents > 0 || tierId === 'credits-funded';

    let aiResponseText = '';
    let modelUsed = candidateModels[0]?.id || 'meta-llama/llama-3.3-70b-instruct:free';

    const adaptiveStructureDirective =
      ' Adapt your structure and tone naturally to what the user specifically asked—do NOT force every answer into a single rigid template: ' +
      '(1) Casual greetings, quick factual lookups, or image-identification requests: reply directly and naturally without extra sections or headings; ' +
      '(2) Learning paths or "resources to learn" requests: organize practical, actionable learning stages/resources grounded in the retrieved verified sources [1], [2]; ' +
      '(3) Comparisons ("difference between X and Y" / "vs"): present a concise markdown comparison table plus clear guidance on when to pick each; ' +
      '(4) Coding or debugging: show clean working code first with brief explanation; ' +
      '(5) Math or physics problems: show clean numbered derivation steps using standard LaTeX math (\\[...\\], \\(...\\)) and end with the clear final result; ' +
      '(6) Follow-up requests (summarizing, simplifying, examples, quizzes, problem 1/2): stay strictly anchored to the prior messages and [HISTORY-CONTEXT] in this conversation and NEVER drift to unrelated topics. ' +
      'Never include promotional subscription upsells or unrelated filler questions.';

    const tierDirective = (isCreditFunded
      ? '\n\n[USER BILLING: Pay-As-You-Go Credits active. Provide comprehensive, accurate, and thoroughly reasoned answers tailored to the complexity of the request. Never insert subscription upsells.'
      : '\n\n[USER BILLING: Free Starter tier (30 messages & 3 images included). Keep the response clear, accurate, helpful, and directly focused on what the user asked. CRITICAL: Never insert subscription upsells or promotional pitches, and never cut off mid-sentence.') +
      adaptiveStructureDirective +
      ']';

    // Condense the last 15 messages into a structured [HISTORY-CONTEXT] block + recent verbatim turns
    const priorConversationMessages = messages[convId] || [];
    const contextSummary = await summarizeConversationContext({
      conversationId: convId,
      messages: priorConversationMessages,
      currentPrompt: text,
      candidateModels: baseEnabledModels,
      windowSize: 15,
      recentVerbatimCount: 2,
      timeoutMs: 3500,
    });

    const historyContextSection = contextSummary.historyContextBlock
      ? `\n\n${contextSummary.historyContextBlock}`
      : '';
    const fullSystemPrompt = `${personaPrompt}${tierDirective}${historyContextSection}${researchGroundingBlock}`;

    let chatFailureStatus = 0;
    // Server-side OpenRouter chat proxy (reads from Supabase api_keys / OPENROUTER_API_KEY env)
    let proxySucceeded = false;
    try {
      chatFailureStatus = 0;
      const proxyRes = await fetch(backendUrl('/api/chat'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidateModels: candidateModels.map(m => m.id),
          requiresVision: Boolean(imageAttachment?.dataUrl),
          messages: [
            { role: 'system', content: fullSystemPrompt },
            ...contextSummary.recentMessages,
            { role: 'user', content: currentUserMessageContent },
          ],
          temperature: 0.7,
          max_tokens: isCreditFunded ? 4000 : 2500,
        }),
      });
      const proxyData = await proxyRes.json().catch(() => null);
      if (!proxyRes.ok) chatFailureStatus = proxyRes.status;
      if (proxyRes.ok && proxyData?.content) {
        aiResponseText = proxyData.content;
        modelUsed = proxyData.model || modelUsed;
        proxySucceeded = true;
      }
    } catch {}

    if (!proxySucceeded) {
      const ar = /[\u0600-\u06FF]/.test(text) || (() => { try { return localStorage.getItem('latshin_app_language') !== 'en'; } catch { return true; } })();
      if (chatFailureStatus === 402) {
        aiResponseText = ar
          ? 'انتهت رسائلك المجانية. اشحن رصيدك من المحفظة للمتابعة.'
          : 'You have used your free messages. Top up your wallet to keep chatting.';
      } else if (chatFailureStatus === 401) {
        aiResponseText = ar ? 'انتهت جلستك. سجّل الدخول مرة أخرى.' : 'Your session expired. Please sign in again.';
      } else if (chatFailureStatus === 403) {
        aiResponseText = ar ? 'تم إيقاف هذا الحساب. تواصل مع الدعم.' : 'This account is suspended. Please contact support.';
      } else {
        aiResponseText = ar
          ? 'تعذّر الحصول على رد الآن. حاول مرة أخرى بعد قليل.'
          : 'Couldn’t get a reply right now. Please try again in a moment.';
      }
    }

    const aiMsg: Message = {
      id: `ai-msg-${Date.now()}`,
      conversation_id: convId,
      role: 'assistant',
      content: aiResponseText,
      model_used: modelUsed,
      created_at: new Date().toISOString(),
      sources: discoveredSources.length > 0 ? discoveredSources : undefined,
      research_videos: discoveredVideos.length > 0 ? discoveredVideos : undefined,
      research_query: discoveredQuery || undefined,
    };

    setMessages(prev => {
      const existing = prev[convId] || [];
      const hasUser = existing.some(m => m.id === userMsg.id || (m.role === 'user' && m.content === text));
      const withUser = hasUser ? existing : [...existing, userMsg];
      return {
        ...prev,
        [convId]: [...withUser, aiMsg],
      };
    });

    return aiResponseText;
  };

  // Synchronized Handler: Report Message in Mobile -> Pushes to Admin Moderation Queue
  const handleReportMessage = (messageId: string, reason: string, details: string) => {
    // Find the message
    let foundMsg: Message | undefined;
    let foundConvId: string | undefined;

    for (const [cId, msgList] of Object.entries(messages)) {
      const match = msgList.find(m => m.id === messageId);
      if (match) {
        foundMsg = match;
        foundConvId = cId;
        break;
      }
    }

    const newReport: MessageReport = {
      id: `rep-${Date.now()}`,
      message_id: messageId,
      conversation_id: foundConvId,
      user_id: 'usr-1',
      user_email: 'tariq.mansour@latshin.edu',
      message_snapshot: foundMsg?.content || 'Message content snapshot',
      reason: reason as any,
      details: details || undefined,
      status: 'pending',
      created_at: new Date().toISOString(),
    };

    setReports(prev => [newReport, ...prev]);

    // Record in audit log
    setAuditLogs(prev => [
      {
        id: `log-${Date.now()}`,
        admin_email: 'system@latshin.ai',
        action: 'MESSAGE_REPORTED',
        entity_table: 'message_reports',
        entity_id: newReport.id,
        before_state: null,
        after_state: { reason, user_id: 'usr-1' },
        created_at: new Date().toISOString(),
      },
      ...prev,
    ]);
  };

  // Synchronized Handler: Sign Out in Mobile
  const handleSignOut = () => {
    void account.signOut();
    setAuditLogs(prev => [
      {
        id: `log-${Date.now()}`,
        admin_email: 'system@latshin.ai',
        action: 'USER_SIGNED_OUT',
        entity_table: 'users',
        entity_id: 'usr-1',
        before_state: { email: 'tariq.mansour@latshin.edu' },
        after_state: { signed_in: false },
        created_at: new Date().toISOString(),
      },
      ...prev,
    ]);
  };

  // Helper to keep pinned conversations sorted first while preserving recent order
  const sortConversationsWithPins = (list: Conversation[]): Conversation[] => {
    const pinned = list.filter((c) => c.is_pinned);
    const unpinned = list.filter((c) => !c.is_pinned);
    return [...pinned, ...unpinned];
  };

  // Synchronized Handler: Create New Conversation
  const handleCreateConversation = (title?: string): string => {
    const newId = `conv-${Date.now()}`;
    const newConv: Conversation = {
      id: newId,
      user_id: 'usr-1',
      title: title || 'محادثة جديدة',
      is_pinned: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    setConversations((prev) => sortConversationsWithPins([newConv, ...prev]));
    setMessages((prev) => ({ ...prev, [newId]: [] }));
    return newId;
  };

  // Synchronized Handler: Rename / Update Conversation Title
  const handleUpdateConversationTitle = (convId: string, newTitle: string) => {
    setConversations((prev) =>
      prev.map((c) =>
        c.id === convId
          ? { ...c, title: newTitle.trim() || c.title, updated_at: new Date().toISOString() }
          : c
      )
    );
  };

  // Synchronized Handler: Pin or Unpin Conversation
  const handleTogglePinConversation = (convId: string) => {
    setConversations((prev) =>
      sortConversationsWithPins(
        prev.map((c) =>
          c.id === convId
            ? { ...c, is_pinned: !c.is_pinned }
            : c
        )
      )
    );
  };

  // Synchronized Handler: Delete Conversation (returns fallback active conversation id)
  const handleDeleteConversation = (convId: string): string => {
    const remaining = conversations.filter((c) => c.id !== convId);
    setMessages((prev) => {
      const next = { ...prev };
      delete next[convId];
      return next;
    });

    if (remaining.length === 0) {
      const fallbackId = `conv-${Date.now()}`;
      const freshConv: Conversation = {
        id: fallbackId,
        user_id: 'usr-1',
        title: 'محادثة جديدة',
        is_pinned: false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      setConversations([freshConv]);
      setMessages((prev) => ({ ...prev, [fallbackId]: [] }));
      return fallbackId;
    }

    setConversations(remaining);
    return remaining[0].id;
  };

  // Synchronized Handler: Record Credit Top-Up Checkout from Mobile App
  const handleMobilePaymentCheckout = (payload: {
    tierId: string;
    tierName: string;
    amountCents: number;
    creditsAddedCents?: number;
    paymentMethodId: string;
    paymentMethodName: string;
    referenceCode: string;
    promoCodeUsed?: string;
    barcodeData?: BarcodeScanData;
  }) => {
    const resolvedReference =
      payload.referenceCode?.trim() || payload.barcodeData?.raw_value?.trim() || `REF-${Date.now().toString().slice(-6)}`;

    let creditsToAdd = payload.creditsAddedCents ?? payload.amountCents;
    if (payload.promoCodeUsed) {
      const codeUpper = payload.promoCodeUsed.trim().toUpperCase();
      const matchedPromo = promoCodes.find((p) => p.code.toUpperCase() === codeUpper);
      creditsToAdd = payload.creditsAddedCents ?? matchedPromo?.credit_bonus_cents ?? DEFAULT_PROMO_BONUS_CENTS;
      setPromoCodes(prev =>
        prev.map(p =>
          p.code.toUpperCase() === codeUpper
            ? { ...p, redemptions_count: p.redemptions_count + 1 }
            : p
        )
      );
    }

    void requestTopup({
      amount_cents: Math.round(payload.amountCents),
      payment_method_id: payload.paymentMethodId,
      payment_method_name: payload.paymentMethodName,
      reference_code: resolvedReference,
      details: payload.barcodeData ? { barcode: payload.barcodeData } : undefined,
    }).then(() => account.refresh());

    const newTxn: PaymentTransaction = {
      id: `txn-${Date.now()}`,
      user_email: 'tariq.mansour@latshin.edu',
      tier_id: payload.tierId,
      tier_name: payload.tierName,
      amount_cents: payload.amountCents,
      credits_added_cents: creditsToAdd,
      transaction_type: 'credit_topup',
      payment_method_id: payload.paymentMethodId,
      payment_method_name: payload.paymentMethodName,
      reference_code: resolvedReference,
      barcode_data: payload.barcodeData,
      status: 'pending_verification',
      created_at: new Date().toISOString(),
    };
    setPaymentTransactions(prev => [newTxn, ...prev]);

    setAuditLogs(prev => [
      {
        id: `log-${Date.now()}`,
        admin_email: 'billing@latshin.ai',
        action: 'CREDIT_TOPUP_COMPLETED',
        entity_table: 'payment_transactions',
        entity_id: newTxn.id,
        before_state: null,
        after_state: {
          pack_id: payload.tierId,
          method: payload.paymentMethodName,
          amount_cents: payload.amountCents,
          credits_added_cents: creditsToAdd,
          reference_code: resolvedReference,
          ...(payload.barcodeData
            ? {
                barcode_format: payload.barcodeData.format,
                barcode_source: payload.barcodeData.source,
              }
            : {}),
        },
        created_at: new Date().toISOString(),
      },
      ...prev,
    ]);
  };

  if (isNativeAndroid) {
    return (
      <div className="min-h-[100dvh] bg-[#07090e] text-slate-100 flex flex-col">
        <AccountGate account={account}>
        <MobileAppSimulator
          tiers={tiers}
          featureFlags={featureFlags}
          announcements={announcements}
          conversations={conversations}
          messages={messages}
          onSendMessage={handleSendMessage}
          onReportMessage={handleReportMessage}
          onSignOut={handleSignOut}
          minAppVersion={minAppVersion}
          onCreateConversation={handleCreateConversation}
          onUpdateConversationTitle={handleUpdateConversationTitle}
          onTogglePinConversation={handleTogglePinConversation}
          onDeleteConversation={handleDeleteConversation}
          paymentMethods={paymentMethods}
          promoCodes={promoCodes}
          onRecordPayment={handleMobilePaymentCheckout}
          creditBalanceCents={creditBalanceCents}
          freeMessagesRemaining={freeMessagesRemaining}
          freeImagesRemaining={freeImagesRemaining}
          freeTierResetsAt={account.freeResetAt}
          onConsumeMessage={handleConsumeMessage}
          onConsumeImage={handleConsumeImage}
          onConsumeVideo={handleConsumeVideo}
          onResetBillingQuota={handleResetBillingQuota}
          onAddTestCredits={handleAddTestCredits}
          isStandaloneNative={true}
        />
        </AccountGate>

        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={() => setIsAuthModalOpen(false)}
          isRtl={false}
          onSuccess={(u) => {
            console.log('Logged in:', u);
          }}
        />

        <div id="clerk-captcha" className="fixed bottom-4 right-4 z-[60] empty:hidden" />
      </div>
    );
  }

  return (
    <div className={`min-h-screen ${isDarkMode ? 'dark bg-[#07090e] text-slate-100' : 'bg-[#0f172a] text-slate-100'} flex flex-col relative selection:bg-blue-500/30 selection:text-white`}>
      {/* Ambient background glow orbs */}
      <div className="ambient-glow-1"></div>
      <div className="ambient-glow-2"></div>
      <div className="ambient-glow-3"></div>

      {/* Floating Modern Frosted Glass Header */}
      <div className="sticky top-0 z-50 px-4 pt-3 pb-1 max-w-7xl mx-auto w-full">
        <header className="h-16 glass-panel rounded-2xl px-6 flex items-center justify-between border border-white/15 shadow-[0_8px_32px_rgba(0,0,0,0.4)] backdrop-blur-xl">
          {/* Brand Lockup with Glass Icon */}
          <div className="flex items-center gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-cyan-400 p-[1px] shadow-[0_0_20px_rgba(37,99,235,0.4)] flex items-center justify-center">
              <div className="w-full h-full bg-slate-950/80 rounded-[11px] flex items-center justify-center font-bold text-white text-base">
                L
              </div>
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-white flex items-center gap-2">
                <span>Latshin AI</span>
              </div>
              <div className="text-[10px] text-slate-400">
                Latshin Academy of Technology
              </div>
            </div>
          </div>

          {/* Android App & Web Admin Switcher (2 modes only) */}
          <div className="flex bg-black/40 p-1 rounded-xl border border-white/10 backdrop-blur-md gap-1">
            <button
              onClick={() => setViewMode('mobile')}
              className={`flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-semibold transition-all duration-300 cursor-pointer ${
                viewMode === 'mobile'
                  ? 'glass-pill-active text-white'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Smartphone className="w-4 h-4" />
              <span>Android App</span>
            </button>

            <button
              onClick={() => setViewMode('admin')}
              className={`flex items-center gap-2 px-4 py-1.5 rounded-lg text-xs font-semibold transition-all duration-300 cursor-pointer ${
                viewMode === 'admin'
                  ? 'glass-pill-active text-white'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Monitor className="w-4 h-4" />
              <span>Web Admin Console</span>
              {reports.filter(r => r.status === 'pending').length > 0 && (
                <span className="w-2 h-2 rounded-full bg-red-400 shadow-[0_0_8px_#f87171] animate-pulse"></span>
              )}
            </button>
          </div>

          {/* Right Status Indicator & Clerk Auth */}
          <div className="flex items-center gap-3">
            <ClerkAuthControls />

            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 text-slate-300 transition-colors cursor-pointer"
              title="Toggle Theme Glow"
            >
              {isDarkMode ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4 text-blue-300" />}
            </button>
          </div>
        </header>
      </div>

      {/* Main Suite Viewport with Glass Depth */}
      <main className="flex-1 p-4 md:p-6 max-w-7xl mx-auto w-full relative z-10">
        {viewMode === 'mobile' && (
          <div className="flex flex-col items-center">
            <AccountGate account={account}>
            <MobileAppSimulator
              tiers={tiers}
              featureFlags={featureFlags}
              announcements={announcements}
              conversations={conversations}
              messages={messages}
              onSendMessage={handleSendMessage}
              onReportMessage={handleReportMessage}
              onSignOut={handleSignOut}
              minAppVersion={minAppVersion}
              onCreateConversation={handleCreateConversation}
              onUpdateConversationTitle={handleUpdateConversationTitle}
              onTogglePinConversation={handleTogglePinConversation}
              onDeleteConversation={handleDeleteConversation}
              paymentMethods={paymentMethods}
              promoCodes={promoCodes}
              onRecordPayment={handleMobilePaymentCheckout}
              creditBalanceCents={creditBalanceCents}
              freeMessagesRemaining={freeMessagesRemaining}
              freeImagesRemaining={freeImagesRemaining}
          freeTierResetsAt={account.freeResetAt}
              onConsumeMessage={handleConsumeMessage}
              onConsumeImage={handleConsumeImage}
              onConsumeVideo={handleConsumeVideo}
              onResetBillingQuota={handleResetBillingQuota}
              onAddTestCredits={handleAddTestCredits}
            />
            </AccountGate>
          </div>
        )}

        {viewMode === 'admin' && (
          <AdminWebPanel
            tiers={tiers} setTiers={setTiers}
            models={models} setModels={setModels}
            apiKeys={apiKeys} setApiKeys={setApiKeys}
            keyEvents={keyEvents} setKeyEvents={setKeyEvents}
            personaPrompt={personaPrompt} setPersonaPrompt={setPersonaPrompt}
            users={users} setUsers={setUsers}
            reports={reports} setReports={setReports}
            announcements={announcements} setAnnouncements={setAnnouncements}
            promoCodes={promoCodes} setPromoCodes={setPromoCodes}
            auditLogs={auditLogs} setAuditLogs={setAuditLogs}
            featureFlags={featureFlags} setFeatureFlags={setFeatureFlags}
            minAppVersion={minAppVersion} setMinAppVersion={setMinAppVersion}
            conversations={conversations}
            messages={messages}
            paymentMethods={paymentMethods} setPaymentMethods={setPaymentMethods}
            paymentTransactions={paymentTransactions} setPaymentTransactions={setPaymentTransactions}
          />
        )}
      </main>

      {/* Global Auth Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        isRtl={false}
        onSuccess={(u) => {
          console.log('Logged in:', u);
        }}
      />

      {/* Clerk Smart CAPTCHA mount target for custom OAuth/sign-up flows */}
      <div id="clerk-captcha" className="fixed bottom-4 right-4 z-[60] empty:hidden" />
    </div>
  );
}
