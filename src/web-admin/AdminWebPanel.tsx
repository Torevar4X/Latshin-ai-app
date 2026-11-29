import React, { useState, useEffect } from 'react';
import { 
  LayoutDashboard, BarChart3, DollarSign, Key, Cpu, Sparkles, 
  Layers, Users, ShieldAlert, Radio, Sliders, FileText, Download, 
  Plus, Check, X, AlertTriangle, RefreshCw, Trash2, Shield, Eye, EyeOff,
  ArrowUpRight, Clock, Activity, Lock, Search, Filter, Play, CheckCircle2,
  Pencil, CreditCard, KeyRound
} from 'lucide-react';
import { 
  User, SubscriptionTier, ApiKey, ApiKeyChangeEvent, Model, 
  MessageReport, Announcement, PromoCode, AuditLog, FeatureFlag,
  Conversation, Message, PaymentMethod, PaymentTransaction
} from '../types';
import { INITIAL_PAYMENT_METHODS, INITIAL_PAYMENT_TRANSACTIONS } from '../data/mockData';
import { fetchLiveFreeOpenRouterModels } from '../utils/openRouterModels';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { ConversationInspectorModal } from './components/ConversationInspectorModal';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { MediaApisManager } from './components/MediaApisManager';
import { PaymentMethodsManager } from './components/PaymentMethodsManager';
import {
  AdminAccessGate,
  AdminAccessRole,
  DEFAULT_STAFF_CREDENTIALS,
  StaffCredentials,
} from './components/AdminAccessGate';
import {
  StaffStatusMonitor,
  StaffCredentialsForm,
} from './components/StaffConsoleViews';
import {
  getHiggsfieldStatus,
  saveOpenRouterKeyToVault,
  deleteOpenRouterKeyFromVault,
  saveFeatureFlagsToVault,
  fetchAdminVault,
  clearAdminSession,
  saveAdminSettings,
} from '../services/higgsfieldApiService';

interface AdminWebPanelProps {
  tiers: SubscriptionTier[];
  setTiers: React.Dispatch<React.SetStateAction<SubscriptionTier[]>>;
  models: Model[];
  setModels: React.Dispatch<React.SetStateAction<Model[]>>;
  apiKeys: ApiKey[];
  setApiKeys: React.Dispatch<React.SetStateAction<ApiKey[]>>;
  keyEvents: ApiKeyChangeEvent[];
  setKeyEvents: React.Dispatch<React.SetStateAction<ApiKeyChangeEvent[]>>;
  personaPrompt: string;
  setPersonaPrompt: React.Dispatch<React.SetStateAction<string>>;
  users: User[];
  setUsers: React.Dispatch<React.SetStateAction<User[]>>;
  reports: MessageReport[];
  setReports: React.Dispatch<React.SetStateAction<MessageReport[]>>;
  announcements: Announcement[];
  setAnnouncements: React.Dispatch<React.SetStateAction<Announcement[]>>;
  promoCodes: PromoCode[];
  setPromoCodes: React.Dispatch<React.SetStateAction<PromoCode[]>>;
  auditLogs: AuditLog[];
  setAuditLogs: React.Dispatch<React.SetStateAction<AuditLog[]>>;
  featureFlags: FeatureFlag[];
  setFeatureFlags: React.Dispatch<React.SetStateAction<FeatureFlag[]>>;
  minAppVersion: string;
  setMinAppVersion: React.Dispatch<React.SetStateAction<string>>;
  conversations?: Conversation[];
  messages?: Record<string, Message[]>;
  paymentMethods?: PaymentMethod[];
  setPaymentMethods?: React.Dispatch<React.SetStateAction<PaymentMethod[]>>;
  paymentTransactions?: PaymentTransaction[];
  setPaymentTransactions?: React.Dispatch<React.SetStateAction<PaymentTransaction[]>>;
}

export const AdminWebPanel: React.FC<AdminWebPanelProps> = ({
  tiers, setTiers,
  models, setModels,
  apiKeys, setApiKeys,
  keyEvents, setKeyEvents,
  personaPrompt, setPersonaPrompt,
  users, setUsers,
  reports, setReports,
  announcements, setAnnouncements,
  promoCodes, setPromoCodes,
  auditLogs, setAuditLogs,
  featureFlags, setFeatureFlags,
  minAppVersion, setMinAppVersion,
  conversations = [],
  messages = {},
  paymentMethods: externalPaymentMethods,
  setPaymentMethods: externalSetPaymentMethods,
  paymentTransactions: externalPaymentTransactions,
}) => {
  const [fallbackPaymentMethods, setFallbackPaymentMethods] = useState<PaymentMethod[]>(INITIAL_PAYMENT_METHODS);
  const paymentMethods = externalPaymentMethods ?? fallbackPaymentMethods;
  const setPaymentMethods = externalSetPaymentMethods ?? setFallbackPaymentMethods;
  const paymentTransactions = externalPaymentTransactions ?? INITIAL_PAYMENT_TRANSACTIONS;

  const [activeModule, setActiveModule] = useState<string>('overview');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Role-Based Access Control: codes are verified server-side (/api/admin/login)
  const [adminRole, setAdminRole] = useState<AdminAccessRole | null>(null);
  const [staffCredentials, setStaffCredentials] = useState<StaffCredentials>(() => {
    try {
      const saved = localStorage.getItem('latshin_staff_credentials');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed.securityCode === 'string' && typeof parsed.username === 'string') {
          return parsed;
        }
      }
    } catch (e) {
      console.error(e);
    }
    return DEFAULT_STAFF_CREDENTIALS;
  });

  useEffect(() => {
    try {
      localStorage.setItem('latshin_staff_credentials', JSON.stringify(staffCredentials));
    } catch (e) {
      console.error(e);
    }
  }, [staffCredentials]);

  // Global Search & Conversation Inspector State
  const [isGlobalSearchOpen, setIsGlobalSearchOpen] = useState(false);
  const [inspectedConversation, setInspectedConversation] = useState<Conversation | null>(null);

  // Form states
  const [newKeyLabel, setNewKeyLabel] = useState('');
  const [newKeyAccountId, setNewKeyAccountId] = useState('account_primary');
  const [newKeyRaw, setNewKeyRaw] = useState('');
  const [newKeyPriority, setNewKeyPriority] = useState(1);

  // Live OpenRouter Testing State
  const [testingKeyId, setTestingKeyId] = useState<string | null>(null);
  const [liveTestResult, setLiveTestResult] = useState<{
    keyId: string;
    status: 'success' | 'error';
    message: string;
    latencyMs?: number;
    credits?: string;
    rateLimit?: string;
    model?: string;
    sampleResponse?: string;
  } | null>(null);

  const [quickKeyInput, setQuickKeyInput] = useState('');
  const [quickKeyLabel, setQuickKeyLabel] = useState('OpenRouter Primary Live Key');
  const [selectedTestModel, setSelectedTestModel] = useState<string>(
    models.find(m => m.is_default && m.is_enabled)?.id || 'meta-llama/llama-3.3-70b-instruct:free'
  );

  // Key Edit Modal states
  const [editingKey, setEditingKey] = useState<ApiKey | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editRawKey, setEditRawKey] = useState('');
  const [editAccountId, setEditAccountId] = useState('');
  const [editPriority, setEditPriority] = useState<number>(1);
  const [editStatus, setEditStatus] = useState<'active' | 'rate_limited' | 'expired' | 'failing' | 'disabled'>('active');
  const [showEditRawPassword, setShowEditRawPassword] = useState(false);

  // Syncing models state
  const [isSyncingModels, setIsSyncingModels] = useState(false);

  // OpenRouter Multimodal Media Engine & Supabase Sync State
  const [isHfConfigured, setIsHfConfigured] = useState(false);
  const [isSupabaseConnected, setIsSupabaseConnected] = useState(false);

  useEffect(() => {
    getHiggsfieldStatus()
      .then((st) => {
        setIsHfConfigured(st.configured);
        setIsSupabaseConnected(Boolean(st.supabaseConnected));
      })
      .catch(() => {});
  }, []);

  const [promptText, setPromptText] = useState(personaPrompt);
  const [userSearch, setUserSearch] = useState('');

  // Clerk User Creation modal
  const [showCreateUserModal, setShowCreateUserModal] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');

  // Announcement compose
  const [announcementTitle, setAnnouncementTitle] = useState('');
  const [announcementBody, setAnnouncementBody] = useState('');
  const [announcementTier, setAnnouncementTier] = useState<string>('all');

  // Promo Code compose
  const [newPromoCode, setNewPromoCode] = useState('');
  const [promoTier, setPromoTier] = useState<string>(tiers[1]?.id || 'pack-5');
  const [promoDuration, setPromoDuration] = useState(30);
  const [promoMax, setPromoMax] = useState(100);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3500);
  };

  // Global Keyboard Shortcut: Cmd+K / Ctrl+K or / to open Search (Super Admin only)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (adminRole !== 'super_admin') return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsGlobalSearchOpen(prev => !prev);
      } else if (e.key === '/' && !['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) {
        e.preventDefault();
        setIsGlobalSearchOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [adminRole]);

  const handleSearchNavigateToUser = (user: User) => {
    setActiveModule('users');
    setUserSearch(user.email);
    showToast(`Viewing user: ${user.display_name}`);
  };

  const handleSearchNavigateToAuditLog = (log: AuditLog) => {
    setActiveModule('audit');
    showToast(`Navigated to audit log: ${log.action}`);
  };

  const handleSearchInspectConversation = (conv: Conversation) => {
    setInspectedConversation(conv);
  };

  const addAudit = (action: string, entityTable: string, entityId?: string, beforeState?: any, afterState?: any) => {
    const newLog: AuditLog = {
      id: `log-${Date.now()}`,
      admin_email: adminRole === 'staff_member' ? staffCredentials.username : 'superadmin@latshin.ai',
      action,
      entity_table: entityTable,
      entity_id: entityId,
      before_state: beforeState || null,
      after_state: afterState || null,
      created_at: new Date().toISOString(),
    };
    setAuditLogs(prev => [newLog, ...prev]);
  };

  // 1. Key Vault — keys are verified by the server against OpenRouter and stored in Supabase.
  // The browser never keeps raw keys: the list below is re-read (masked) from Supabase.
  const refreshKeysFromVault = async () => {
    const vault = await fetchAdminVault();
    if (vault && Array.isArray(vault.openRouterKeys)) setApiKeys(vault.openRouterKeys);
    return vault;
  };

  const recordKeyEvent = (keyId: string, ok: boolean, message: string, latencyMs = 0) => {
    setKeyEvents(prev => [
      {
        id: `evt-${Date.now()}`,
        api_key_id: keyId,
        account_id: 'openrouter',
        event_type: ok ? 'recovered' : 'error',
        model_id: selectedTestModel,
        latency_ms: latencyMs,
        error_message: message,
        created_at: new Date().toISOString(),
      },
      ...prev,
    ]);
  };

  const handleTestKey = async (rawKeyToTest: string, keyId?: string, label?: string) => {
    const cleanKey = rawKeyToTest.trim();
    if (!cleanKey) {
      showToast('Please enter an OpenRouter API key (sk-or-v1-...)');
      return;
    }

    setTestingKeyId(keyId || 'quick');
    setLiveTestResult(null);
    const start = Date.now();
    const persisted = await saveOpenRouterKeyToVault({
      id: keyId,
      provider: 'openrouter',
      account_id: 'live_openrouter_account',
      key_label: label || quickKeyLabel || 'OpenRouter Primary Live Key',
      raw_key: cleanKey,
      priority: 1,
      status: 'active',
    });
    const latencyMs = Date.now() - start;
    setTestingKeyId(null);

    if (!persisted.success) {
      const errMsg = persisted.message || 'OpenRouter rejected the key';
      setLiveTestResult({ keyId: keyId || 'quick', status: 'error', message: errMsg });
      recordKeyEvent(keyId || 'live-key', false, `OpenRouter Verification Failed: ${errMsg}`);
      addAudit('KEY_VERIFICATION_FAILED', 'api_keys', keyId || 'live_key', null, { error: errMsg });
      showToast(`🔴 Key Verification Failed: ${errMsg}`);
      return;
    }

    setLiveTestResult({
      keyId: keyId || 'quick',
      status: 'success',
      message: `Verified with OpenRouter and saved to Supabase in ${latencyMs}ms. The app uses it immediately.`,
      latencyMs,
    });
    recordKeyEvent(persisted.key?.id || 'live-key', true, `Live OpenRouter Verification: OK (${latencyMs}ms)`, latencyMs);
    addAudit('KEY_VERIFIED_LIVE', 'api_keys', persisted.key?.id || 'live_key', null, {
      latencyMs,
      key_hint: `...${cleanKey.slice(-4)}`,
    });
    await refreshKeysFromVault();
    showToast(`🟢 OpenRouter API Key Verified & Saved (${latencyMs}ms)`);
  };

  // Add Key to pool & persist to Supabase Vault
  const handleAddKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanRaw = newKeyRaw.trim();
    if (!cleanRaw || !newKeyLabel.trim()) return;

    const persisted = await saveOpenRouterKeyToVault({
      provider: 'openrouter',
      account_id: newKeyAccountId.trim() || 'openrouter_pool',
      key_label: newKeyLabel.trim(),
      raw_key: cleanRaw,
      priority: Number(newKeyPriority) || 1,
      status: 'active',
    });

    if (!persisted.success) {
      showToast(`🔴 ${persisted.message || 'Could not save the key'}`);
      return;
    }

    addAudit('KEY_ADDED', 'api_keys', persisted.key?.id || 'new_key', null, {
      account_id: newKeyAccountId.trim() || 'openrouter_pool',
      label: newKeyLabel.trim(),
      key_hint: `...${cleanRaw.slice(-4)}`,
      saved_to_supabase: true,
    });
    setNewKeyRaw('');
    setNewKeyLabel('');
    await refreshKeysFromVault();
    showToast('OpenRouter key verified and saved to Supabase');
  };

  // Delete Key
  const handleDeleteKey = async (keyId: string) => {
    const ok = await deleteOpenRouterKeyFromVault(keyId);
    if (!ok) {
      showToast('🔴 Could not delete the key from Supabase');
      return;
    }
    addAudit('KEY_DELETED', 'api_keys', keyId);
    await refreshKeysFromVault();
    showToast('API Key deleted from Supabase');
  };

  // Set Primary Key (priority 1, every other key moves down one)
  const handleSetPrimaryKey = async (keyId: string) => {
    const target = apiKeys.find(k => k.id === keyId);
    if (!target) return;
    const others = apiKeys.filter(k => k.id !== keyId);
    const updates = [
      { k: target, priority: 1, status: 'active' as const },
      ...others.map((k, idx) => ({ k, priority: idx + 2, status: k.status })),
    ];
    const results = await Promise.all(
      updates.map(({ k, priority, status }) =>
        saveOpenRouterKeyToVault({
          id: k.id,
          key_label: k.key_label,
          account_id: k.account_id,
          raw_key: '',
          priority,
          status,
        })
      )
    );
    await refreshKeysFromVault();
    if (results.every(r => r.success)) {
      addAudit('KEY_SET_PRIMARY', 'api_keys', keyId);
      showToast('API Key set as primary live key');
    } else {
      showToast('🔴 Some key priorities could not be saved');
    }
  };

  // Start Editing Key
  const handleStartEditKey = (key: ApiKey) => {
    setEditingKey(key);
    setEditLabel(key.key_label);
    setEditRawKey('');
    setEditAccountId(key.account_id);
    setEditPriority(key.priority);
    setEditStatus(key.status);
    setShowEditRawPassword(false);
  };

  // Save Edited Key (leave the key field empty to keep the stored secret)
  const handleSaveEditKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingKey) return;

    const result = await saveOpenRouterKeyToVault({
      id: editingKey.id,
      provider: 'openrouter',
      account_id: editAccountId.trim() || editingKey.account_id,
      key_label: editLabel.trim() || editingKey.key_label,
      raw_key: editRawKey.trim(),
      priority: Number(editPriority) || editingKey.priority,
      status: editStatus,
    });

    if (!result.success) {
      showToast(`🔴 ${result.message || 'Could not update the key'}`);
      return;
    }

    addAudit('KEY_EDITED', 'api_keys', editingKey.id, null, {
      label: editLabel,
      priority: editPriority,
      status: editStatus,
    });

    setEditingKey(null);
    await refreshKeysFromVault();
    showToast('API Key updated in Supabase');
  };

  // Live Free Models Sync from OpenRouter
  const handleSyncModels = async () => {
    setIsSyncingModels(true);
    try {
      const live = await fetchLiveFreeOpenRouterModels();
      if (live && live.length > 0) {
        setModels(prev => {
          const defaultId = prev.find(m => m.is_default)?.id;
          const userDisabledIds = new Set(prev.filter(m => !m.is_enabled).map(m => m.id));

          const merged = live.map((m, idx) => ({
            ...m,
            is_default: defaultId ? m.id === defaultId : idx === 0,
            is_enabled: !userDisabledIds.has(m.id),
          }));

          try {
            localStorage.setItem('latshin_free_models', JSON.stringify(merged));
          } catch (e) {}

          return merged;
        });

        addAudit('MODELS_SYNCED_OPENROUTER', 'models', 'live_sync', null, { count: live.length });
        showToast(`Synced ${live.length} free models live from OpenRouter!`);
      }
    } catch (e: any) {
      showToast(`Failed to sync models: ${e?.message || 'Network error'}`);
    } finally {
      setIsSyncingModels(false);
    }
  };

  // 2. Persona Prompt Update
  const handleSavePrompt = async () => {
    const result = await saveAdminSettings({ systemPrompt: promptText });
    if (!result.success) {
      showToast(`🔴 Could not save the system prompt: ${result.message || 'server error'}`);
      return;
    }
    setPersonaPrompt(promptText);
    addAudit('SYSTEM_PROMPT_UPDATED', 'app_config', 'system_prompt', null, { prompt: promptText.slice(0, 80) + '...' });
    showToast('System prompt saved to Supabase — applied to every chat');
  };

  // 3. User Management
  const handleToggleUserBan = (userId: string, currentBanned: boolean) => {
    setUsers(prev => prev.map(u => u.id === userId ? { ...u, is_banned: !currentBanned, ban_reason: !currentBanned ? 'Administrative suspension' : undefined } : u));
    addAudit(!currentBanned ? 'USER_BANNED' : 'USER_UNBANNED', 'users', userId, { is_banned: currentBanned }, { is_banned: !currentBanned });
    showToast(!currentBanned ? 'User banned and sessions revoked' : 'User ban lifted');
  };

  const handleChangeTier = (userId: string, tierId: string) => {
    setUsers(prev => prev.map(u => u.id === userId ? { ...u, tier_id: tierId } : u));
    addAudit('USER_BILLING_PROFILE_UPDATED', 'users', userId, null, { tier_id: tierId });
    showToast('User credit plan updated and logged');
  };

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserEmail || !newUserName) return;

    const newUser: User = {
      id: `usr-${Date.now()}`,
      clerk_id: `user_clerk_${Math.random().toString(36).substring(2, 10)}`,
      email: newUserEmail,
      display_name: newUserName,
      tier_id: tiers[0]?.id || 'tier-1-free',
      is_banned: false,
      last_seen: new Date().toISOString(),
      created_at: new Date().toISOString(),
    };

    setUsers(prev => [newUser, ...prev]);
    addAudit('CLERK_USER_CREATED', 'users', newUser.id, null, { email: newUser.email, name: newUser.display_name });
    setShowCreateUserModal(false);
    setNewUserEmail('');
    setNewUserName('');
    setNewUserPassword('');
    showToast('User created via Clerk Backend API and synced with Free tier');
  };

  // 4. Moderation
  const handleResolveReport = (reportId: string, status: 'resolved' | 'dismissed') => {
    setReports(prev => prev.map(r => r.id === reportId ? { ...r, status, resolution_notes: status === 'resolved' ? 'Reviewed and flagged for dataset fine-tuning' : 'Dismissed as false positive' } : r));
    addAudit('REPORT_RESOLVED', 'message_reports', reportId, null, { status });
    showToast(`Report marked as ${status}`);
  };

  // 5. Announcements
  const handleSendAnnouncement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!announcementTitle.trim() || !announcementBody.trim()) return;

    const newAnn: Announcement = {
      id: `ann-${Date.now()}`,
      title: announcementTitle,
      body: announcementBody,
      target_tier_id: announcementTier === 'all' ? null : announcementTier,
      scheduled_at: new Date().toISOString(),
      is_sent: true,
      created_at: new Date().toISOString(),
    };

    setAnnouncements(prev => [newAnn, ...prev]);
    addAudit('ANNOUNCEMENT_BROADCASTED', 'announcements', newAnn.id, null, { title: newAnn.title });
    setAnnouncementTitle('');
    setAnnouncementBody('');
    showToast('Announcement dispatched to mobile clients via Realtime');
  };

  // 6. Promo Codes
  const handleCreatePromoCode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPromoCode.trim()) return;

    const selectedTier = tiers.find(t => t.id === promoTier);
    const newPromo: PromoCode = {
      id: `prm-${Date.now()}`,
      code: newPromoCode.trim().toUpperCase(),
      tier_id: promoTier,
      tier_name: selectedTier?.display_name || '$5.00 Bonus Credits',
      credit_bonus_cents: selectedTier?.price_cents || 500,
      duration_days: promoDuration,
      max_redemptions: promoMax,
      redemptions_count: 0,
      is_active: true,
      created_at: new Date().toISOString(),
    };

    setPromoCodes(prev => [newPromo, ...prev]);
    addAudit('PROMO_CODE_CREATED', 'promo_codes', newPromo.id, null, { code: newPromo.code });
    setNewPromoCode('');
    showToast(`Promo code ${newPromo.code} created`);
  };

  // 7. Feature Flags (persisted to Supabase + synced to mobile app)
  const handleToggleFlag = (key: string) => {
    const flag = featureFlags.find(f => f.key === key);
    const nextEnabled = !flag?.is_enabled;
    setFeatureFlags(prev => prev.map(f => f.key === key ? { ...f, is_enabled: nextEnabled, updated_at: new Date().toISOString() } : f));
    saveFeatureFlagsToVault({ key, is_enabled: nextEnabled }).then((r) => {
      if (!r.success) {
        setFeatureFlags(prev => prev.map(f => f.key === key ? { ...f, is_enabled: !nextEnabled } : f));
        showToast(`🔴 Could not save flag: ${r.message || 'server error'}`);
      }
    });
    addAudit('FEATURE_FLAG_TOGGLED', 'feature_flags', key, { is_enabled: flag?.is_enabled }, { is_enabled: nextEnabled });
    showToast(`Feature flag ${key} set to ${nextEnabled ? 'ENABLED' : 'DISABLED'}`);
  };

  // 8. CSV Export
  const handleExportCsv = () => {
    const csvHeader = 'Admin Email,Action,Entity Table,Entity ID,Timestamp\n';
    const csvRows = auditLogs.map(l => `"${l.admin_email}","${l.action}","${l.entity_table}","${l.entity_id || ''}","${l.created_at}"`).join('\n');
    const blob = new Blob([csvHeader + csvRows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `latshin-ai-audit-logs-${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('Audit logs exported to CSV');
  };

  // Navigation Items
  const navItems = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'media_apis', label: 'Media Gen APIs', icon: Sparkles },
    { id: 'revenue', label: 'Revenue', icon: DollarSign },
    { id: 'payments', label: 'Payment Methods', icon: CreditCard },
    { id: 'keys', label: 'API Key Vault', icon: Key },
    { id: 'models', label: 'Model Catalog', icon: Cpu },
    { id: 'persona', label: 'Latshin AI Soul', icon: Sparkles },
    { id: 'subscriptions', label: 'Credits & Pricing', icon: Layers },
    { id: 'users', label: 'User Directory', icon: Users },
    { id: 'moderation', label: 'Moderation Queue', icon: ShieldAlert },
    { id: 'announcements', label: 'Announcements', icon: Radio },
    { id: 'config', label: 'Remote Config', icon: Sliders },
    { id: 'audit', label: 'Audit Logs', icon: FileText },
  ];

  const visibleNavItems =
    adminRole === 'staff_member'
      ? [
          { id: 'overview', label: 'App Status & Subscribers', icon: LayoutDashboard },
        ]
      : navItems;

  const onlineThreshold = Date.now() - 15 * 60 * 1000;
  const onlineUsersCount = users.filter(u => new Date(u.last_seen).getTime() > onlineThreshold).length;

  if (!adminRole) {
    return (
      <AdminAccessGate
        staffCredentials={staffCredentials}
        onUnlock={(role) => {
          setAdminRole(role);
          setActiveModule('overview');
          setIsGlobalSearchOpen(false);
          showToast(
            role === 'super_admin'
              ? 'Unlocked Super Admin Console (Full Access)'
              : `Signed in as ${staffCredentials.displayName} (Status & Subscribers Monitor)`
          );
        }}
      />
    );
  }

  const isSuperAdmin = adminRole === 'super_admin';

  return (
    <div className="flex h-full min-h-[760px] glass-panel text-slate-100 rounded-3xl overflow-hidden border border-white/15 shadow-[0_20px_50px_rgba(0,0,0,0.5)] backdrop-blur-2xl">
      {/* 240px Frosted Acrylic Sidebar */}
      <aside className="w-60 bg-slate-950/40 backdrop-blur-xl border-r border-white/10 flex flex-col shrink-0">
        <div className="h-16 px-5 border-b border-white/10 flex items-center gap-3">
          <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-white text-xs ${
            isSuperAdmin
              ? 'bg-gradient-to-tr from-blue-600 to-indigo-600 shadow-[0_0_15px_rgba(37,99,235,0.4)]'
              : 'bg-gradient-to-tr from-cyan-600 to-teal-600 shadow-[0_0_15px_rgba(6,182,212,0.4)]'
          }`}>
            L
          </div>
          <div className="min-w-0">
            <div className="font-bold text-xs text-white tracking-tight truncate">
              {isSuperAdmin ? 'Latshin AI Admin' : staffCredentials.displayName}
            </div>
            <div className={`text-[10px] font-mono truncate ${isSuperAdmin ? 'text-blue-300' : 'text-cyan-300'}`}>
              {isSuperAdmin ? 'SUPER_ADMIN · FULL' : 'STAFF_MEMBER · MONITOR'}
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeModule === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveModule(item.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all duration-200 cursor-pointer ${
                  isActive 
                    ? 'glass-pill-active text-white shadow-md' 
                    : 'text-slate-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
                {isSuperAdmin && item.id === 'payments' && (
                  <span className="ml-auto bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[10px] px-1.5 py-0.2 rounded-full font-mono">
                    {paymentMethods.filter(m => m.is_enabled).length}
                  </span>
                )}
                {isSuperAdmin && item.id === 'moderation' && reports.filter(r => r.status === 'pending').length > 0 && (
                  <span className="ml-auto bg-red-500/20 border border-red-500/30 text-red-300 text-[10px] px-1.5 py-0.2 rounded-full font-mono shadow-[0_0_8px_rgba(239,68,68,0.4)]">
                    {reports.filter(r => r.status === 'pending').length}
                  </span>
                )}
              </button>
            );
          })}

          {!isSuperAdmin && (
            <div className="pt-3 mt-3 border-t border-white/10 space-y-1.5">
              <div className="px-3 text-[9.5px] font-mono uppercase tracking-wider text-slate-500">
                Super Admin Only
              </div>
              <div className="px-3 py-2 rounded-xl bg-black/30 border border-white/5 text-[11px] text-slate-500 flex items-center gap-2">
                <Lock className="w-3.5 h-3.5 text-amber-400/70 shrink-0" />
                <span className="truncate">Payment Methods (Locked)</span>
              </div>
              <div className="px-3 py-2 rounded-xl bg-black/30 border border-white/5 text-[11px] text-slate-500 flex items-center gap-2">
                <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span className="truncate">API Keys &amp; System Config</span>
              </div>
            </div>
          )}
        </nav>

        <div className="p-3.5 border-t border-white/10 text-[10px] text-slate-400 font-mono space-y-2">
          <div>
            Latshin Academy of Tech<br />
            Server Status: <span className="text-emerald-400 font-bold">NOMINAL</span>
          </div>
          <button
            type="button"
            onClick={() => {
              clearAdminSession();
              setAdminRole(null);
              setIsGlobalSearchOpen(false);
            }}
            className="w-full py-1.5 px-2.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white text-[10.5px] font-sans font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Lock className="w-3 h-3 text-blue-400" />
            <span>Lock / Switch Access</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden bg-transparent">
        {/* Header Breadcrumb & Global Search */}
        <header className="h-16 bg-slate-950/30 backdrop-blur-xl border-b border-white/10 px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2 text-xs font-mono text-slate-400 shrink-0">
            <span>Latshin Console</span>
            <span>/</span>
            <span className="text-white font-sans capitalize font-semibold">{activeModule.replace('_', ' ')}</span>
          </div>

          {isSuperAdmin ? (
            /* Global Search Component Trigger (Super Admin Only) */
            <button
              type="button"
              onClick={() => setIsGlobalSearchOpen(true)}
              className="flex items-center gap-2.5 bg-slate-900/70 hover:bg-slate-900/95 border border-white/15 hover:border-blue-400/50 rounded-2xl px-3.5 py-1.5 text-xs text-slate-400 hover:text-slate-200 transition-all shadow-[0_2px_12px_rgba(0,0,0,0.3)] group cursor-pointer w-64 md:w-80"
              title="Global Search users, conversations, and audit logs (Ctrl+K or /)"
            >
              <Search className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-400 transition-colors shrink-0" />
              <span className="flex-1 text-left truncate">Search users, chats, audit logs...</span>
              <kbd className="hidden sm:inline-flex items-center gap-0.5 font-mono text-[10px] text-slate-400 bg-white/5 border border-white/10 px-1.5 py-0.5 rounded-md">
                ⌘K
              </kbd>
            </button>
          ) : (
            <div className="hidden md:flex items-center gap-2 text-[11px] font-mono text-cyan-300 bg-cyan-500/10 border border-cyan-400/25 px-3 py-1 rounded-xl">
              <Users className="w-3.5 h-3.5" />
              <span>Staff Access: {staffCredentials.username}</span>
            </div>
          )}

          <div className="flex items-center gap-2.5 shrink-0">
            {toastMsg && (
              <span className="text-xs bg-blue-500/20 border border-blue-400/40 text-blue-200 px-3 py-1 rounded-xl animate-fade-in font-medium backdrop-blur-md shadow-[0_0_12px_rgba(59,130,246,0.3)]">
                {toastMsg}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                clearAdminSession();
              setAdminRole(null);
                setIsGlobalSearchOpen(false);
              }}
              className="flex items-center gap-1.5 text-xs text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 px-2.5 py-1 rounded-xl transition-colors cursor-pointer"
              title="Lock Console or Switch Access Level"
            >
              <Lock className="w-3.5 h-3.5 text-blue-400" />
              <span className="hidden sm:inline font-medium">Switch Role</span>
            </button>
            <div className="hidden lg:flex items-center gap-2 text-xs text-slate-300 bg-white/5 border border-white/10 px-3 py-1 rounded-xl backdrop-blur-md">
              <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399] animate-pulse"></span>
              <span className="font-mono text-[11px] text-slate-300">
                {isSuperAdmin ? 'Super Admin Session' : 'Staff Monitor Session'}
              </span>
            </div>
          </div>
        </header>

        {/* Viewport Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">

          {/* STAFF MEMBER VIEWS */}
          {!isSuperAdmin && activeModule === 'overview' && (
            <StaffStatusMonitor
              users={users}
              apiKeys={apiKeys}
              featureFlags={featureFlags}
              reports={reports}
              paymentTransactions={paymentTransactions}
              minAppVersion={minAppVersion}
              isHfConfigured={isHfConfigured}
              isSupabaseConnected={isSupabaseConnected}
            />
          )}

          {!isSuperAdmin && activeModule === 'staff_credentials' && (
            <StaffCredentialsForm
              staffCredentials={staffCredentials}
              onUpdateCredentials={(nextCreds) => {
                setStaffCredentials(nextCreds);
                addAudit('STAFF_CREDENTIALS_UPDATED', 'admin_staff', nextCreds.username, null, {
                  username: nextCreds.username,
                  displayName: nextCreds.displayName,
                  security_code_updated: nextCreds.securityCode !== '4545',
                });
                showToast('Staff login credentials updated');
              }}
            />
          )}

          {!isSuperAdmin && activeModule !== 'overview' && activeModule !== 'staff_credentials' && (
            <div className="glass-card rounded-2xl border border-amber-500/30 p-8 text-center space-y-3">
              <Lock className="w-8 h-8 text-amber-400 mx-auto" />
              <div className="text-sm font-bold text-white">
                Access Restricted — Super Admin Only
              </div>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Staff Members can only monitor application status and subscriber counts, and update their own login credentials. Modifying payment methods or system configuration requires Super Admin access.
              </p>
            </div>
          )}

          {/* MODULE 1: OVERVIEW (SUPER ADMIN) */}
          {isSuperAdmin && activeModule === 'overview' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-white tracking-tight">Executive Dashboard</h2>
                <p className="text-xs text-slate-400 mt-0.5">High-level operational health and system metrics</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="glass-card glass-card-hover rounded-2xl p-4.5 border border-white/10">
                  <div className="text-slate-400 text-xs flex justify-between items-center">
                    <span>Total Registered Users</span>
                    <Users className="w-4 h-4 text-blue-400" />
                  </div>
                  <div className="text-2xl font-bold font-mono text-white mt-2 tabular-nums">{users.length}</div>
                  <div className="text-[10px] text-slate-400 mt-1">Synced with Clerk Backend</div>
                </div>

                <div className="glass-card glass-card-hover rounded-2xl p-4.5 border border-white/10">
                  <div className="text-slate-400 text-xs flex justify-between items-center">
                    <span>Signed-In Users (15m)</span>
                    <Activity className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div className="text-2xl font-bold font-mono text-emerald-400 mt-2 tabular-nums">{onlineUsersCount}</div>
                  <div className="text-[10px] text-slate-400 mt-1">Tracked via last_seen timestamp</div>
                </div>

                <div className="glass-card glass-card-hover rounded-2xl p-4.5 border border-white/10">
                  <div className="text-slate-400 text-xs flex justify-between items-center">
                    <span>Active Key Pool</span>
                    <Key className="w-4 h-4 text-amber-400" />
                  </div>
                  <div className="text-2xl font-bold font-mono text-white mt-2 tabular-nums">
                    {apiKeys.filter(k => k.status === 'active').length} / {apiKeys.length}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-1">Multi-account OpenRouter pool</div>
                </div>

                <div className="glass-card glass-card-hover rounded-2xl p-4.5 border border-white/10">
                  <div className="text-slate-400 text-xs flex justify-between items-center">
                    <span>Pending Reports</span>
                    <ShieldAlert className="w-4 h-4 text-red-400" />
                  </div>
                  <div className="text-2xl font-bold font-mono text-red-400 mt-2 tabular-nums">
                    {reports.filter(r => r.status === 'pending').length}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-1">Google Play compliance queue</div>
                </div>
              </div>

              {/* Quick Key Failover Status Bar */}
              <div className="glass-card rounded-2xl p-5 space-y-3.5 border border-white/10">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">Live OpenRouter Key Pool Health</span>
                  <button onClick={() => setActiveModule('keys')} className="text-blue-400 hover:text-blue-300 hover:underline text-xs font-medium">
                    Manage Vault →
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {apiKeys.map(k => (
                    <div key={k.id} className="bg-black/30 border border-white/10 p-3.5 rounded-xl flex items-center justify-between">
                      <div>
                        <div className="text-xs font-semibold text-white">{k.key_label}</div>
                        <div className="text-[10px] text-slate-400 font-mono">{k.account_id} · {k.key_hint}</div>
                      </div>
                      <span className={`text-[10px] font-mono px-2.5 py-0.5 rounded-full ${
                        k.status === 'active' 
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30' 
                          : 'bg-amber-500/20 text-amber-300 border border-amber-400/30'
                      }`}>
                        {k.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* MODULE 2: ANALYTICS (RECHARTS POWERED DAU & TOKEN VISUALIZATIONS) */}
          {isSuperAdmin && activeModule === 'analytics' && (
            <AnalyticsDashboard
              keyEvents={keyEvents}
              auditLogs={auditLogs}
              users={users}
              models={models}
              conversations={conversations}
              messages={messages}
            />
          )}

          {/* MODULE: GENERATIVE MEDIA APIS (IMAGE & VIDEO GENERATION) */}
          {isSuperAdmin && activeModule === 'media_apis' && (
            <MediaApisManager onShowToast={showToast} />
          )}

          {/* MODULE 3: REVENUE */}
          {isSuperAdmin && activeModule === 'revenue' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-white tracking-tight">Revenue &amp; Credit Top-Ups</h2>
                  <p className="text-xs text-slate-400 mt-0.5">Pay-as-you-go wallet top-ups, image ($0.05) &amp; video ($0.07/s) consumption</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModule('payments')}
                  className="px-3.5 py-2 bg-white/10 hover:bg-white/15 border border-white/15 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <CreditCard className="w-4 h-4 text-blue-400" />
                  <span>Manage Ways to Pay</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="glass-card glass-card-hover rounded-2xl p-5 border border-white/10">
                  <div className="text-slate-400 text-xs flex justify-between items-center">
                    <span>Credit Top-Up Volume</span>
                    <DollarSign className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div className="text-2xl font-bold font-mono text-emerald-400 mt-2 tabular-nums">
                    ${(paymentTransactions.reduce((sum, t) => sum + (t.amount_cents || 0), 0) / 100).toFixed(2)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-1">{paymentTransactions.length} completed wallet top-ups</div>
                </div>

                <div className="glass-card glass-card-hover rounded-2xl p-5 border border-white/10">
                  <div className="text-slate-400 text-xs flex justify-between items-center">
                    <span>Media Unit Rates</span>
                    <Layers className="w-4 h-4 text-blue-400" />
                  </div>
                  <div className="text-2xl font-bold font-mono text-white mt-2 tabular-nums">$0.05 / $0.07</div>
                  <div className="text-[10px] text-slate-400 mt-1">$0.05 per image · $0.07 per video sec</div>
                </div>

                <div className="glass-card glass-card-hover rounded-2xl p-5 border border-white/10">
                  <div className="text-slate-400 text-xs flex justify-between items-center">
                    <span>Free Starter Tier</span>
                    <Activity className="w-4 h-4 text-amber-400" />
                  </div>
                  <div className="text-2xl font-bold font-mono text-amber-400 mt-2 tabular-nums">30m · 3i</div>
                  <div className="text-[10px] text-slate-400 mt-1">30 messages + 3 generated images included</div>
                </div>
              </div>
            </div>
          )}

          {/* MODULE 3B: PAYMENT METHODS & CHECKOUT CONTROL */}
          {isSuperAdmin && activeModule === 'payments' && (
            <PaymentMethodsManager
              paymentMethods={paymentMethods}
              setPaymentMethods={setPaymentMethods}
              paymentTransactions={paymentTransactions}
              onAddAudit={addAudit}
              onShowToast={showToast}
            />
          )}

          {/* MODULE 4: API KEY VAULT & HEALTH MONITOR */}
          {isSuperAdmin && activeModule === 'keys' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-white tracking-tight">API Key Vault & Live OpenRouter Engine</h2>
                  <p className="text-xs text-slate-400 mt-0.5">Live OpenRouter key pools with real-time connectivity verification & chat test connection</p>
                </div>
              </div>

              {/* Dedicated Live OpenRouter Quick Connect & Test Hub */}
              <div className="glass-card rounded-3xl p-6 space-y-4 border border-blue-500/30 bg-gradient-to-b from-blue-950/20 to-slate-900/60 shadow-[0_0_25px_rgba(37,99,235,0.15)]">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 pb-3 border-b border-white/10">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-blue-500/20 border border-blue-400/40 flex items-center justify-center text-blue-400">
                      <Key className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-white flex items-center gap-2">
                        <span>OpenRouter Live Connection Hub</span>
                        {apiKeys.some(k => k.status === 'active') ? (
                          <span className="bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] px-2 py-0.5 rounded-full font-mono flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                            LIVE ACTIVE
                          </span>
                        ) : (
                          <span className="bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[10px] px-2 py-0.5 rounded-full font-mono">
                            AWAITING LIVE KEY
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400">
                        Attach your real OpenRouter API key to power live conversations in the mobile simulator
                      </div>
                    </div>
                  </div>
                </div>

                {/* Quick Connect Input Bar */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
                  <div className="md:col-span-5">
                    <label className="text-[11px] text-slate-300 block mb-1 font-mono">OpenRouter API Key (sk-or-v1-...)</label>
                    <input
                      type="password"
                      placeholder="sk-or-v1-xxxxxxxxxxxxxxxxxxxx"
                      value={quickKeyInput}
                      onChange={e => setQuickKeyInput(e.target.value)}
                      className="w-full glass-input rounded-xl px-3.5 py-2.5 text-xs text-white font-mono placeholder:text-slate-600 focus:border-blue-400"
                    />
                  </div>

                  <div className="md:col-span-4">
                    <label className="text-[11px] text-slate-300 block mb-1 font-mono">Test Completion Model</label>
                    <select
                      value={selectedTestModel}
                      onChange={e => setSelectedTestModel(e.target.value)}
                      className="w-full glass-input rounded-xl px-3.5 py-2.5 text-xs text-slate-200"
                    >
                      {models.map(m => (
                        <option key={m.id} value={m.id} className="bg-slate-900 text-white">
                          {m.display_name} ({m.is_free ? 'Free' : 'Standard'})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-3 flex items-end">
                    <button
                      type="button"
                      disabled={testingKeyId === 'quick'}
                      onClick={() => handleTestKey(quickKeyInput, undefined, 'OpenRouter Primary Live Key')}
                      className="w-full py-1.5 px-3 bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white text-xs font-semibold rounded-lg shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {testingKeyId === 'quick' ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Testing OpenRouter...</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Test & Activate Live</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Diagnostic Result Modal / Card */}
                {liveTestResult && (
                  <div className={`mt-3 p-4 rounded-2xl border text-xs space-y-2.5 animate-fade-in ${
                    liveTestResult.status === 'success'
                      ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                      : 'bg-red-950/40 border-red-500/40 text-red-200'
                  }`}>
                    <div className="flex items-center justify-between">
                      <span className="font-bold flex items-center gap-1.5">
                        {liveTestResult.status === 'success' ? (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                            <span>Verification Passed: OpenRouter Connected</span>
                          </>
                        ) : (
                          <>
                            <AlertTriangle className="w-4 h-4 text-red-400" />
                            <span>Verification Failed: OpenRouter Rejected Request</span>
                          </>
                        )}
                      </span>
                      {liveTestResult.latencyMs != null && (
                        <span className="font-mono text-[11px] bg-black/40 px-2.5 py-0.5 rounded-full border border-white/10">
                          ⚡ {liveTestResult.latencyMs} ms
                        </span>
                      )}
                    </div>

                    <div className="text-slate-300 text-xs">
                      {liveTestResult.message}
                    </div>

                    {liveTestResult.status === 'success' && (
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-2 pt-1 font-mono text-[11px]">
                        <div className="bg-black/30 p-2 rounded-xl border border-white/5">
                          <span className="text-slate-400 block text-[9px] uppercase">Usage / Credits</span>
                          <span className="text-emerald-300 font-bold">{liveTestResult.credits || 'Active'}</span>
                        </div>
                        <div className="bg-black/30 p-2 rounded-xl border border-white/5">
                          <span className="text-slate-400 block text-[9px] uppercase">Rate Limit</span>
                          <span className="text-blue-300 font-bold">{liveTestResult.rateLimit || 'Standard'}</span>
                        </div>
                        <div className="bg-black/30 p-2 rounded-xl border border-white/5 col-span-2 md:col-span-1">
                          <span className="text-slate-400 block text-[9px] uppercase">Model</span>
                          <span className="text-slate-200 truncate block">{liveTestResult.model}</span>
                        </div>
                      </div>
                    )}

                    {liveTestResult.sampleResponse && (
                      <div className="bg-black/40 p-3 rounded-xl border border-white/10 space-y-1">
                        <span className="text-[10px] text-slate-400 uppercase font-mono block">Live AI Response Ping:</span>
                        <div className="font-mono text-slate-200 text-xs italic">
                          "{liveTestResult.sampleResponse}"
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* OpenRouter Multimodal Media Engine Status & Model Routing */}
              <div className="glass-card rounded-3xl p-6 space-y-4 border border-emerald-500/30 bg-gradient-to-b from-emerald-950/20 to-slate-900/60 shadow-[0_0_25px_rgba(16,185,129,0.12)]">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 pb-3 border-b border-white/10">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-white flex items-center gap-2">
                        <span>OpenRouter Multimodal Media Engine (Image, Video &amp; Avatar)</span>
                        {isHfConfigured || apiKeys.some(k => k.status === 'active') ? (
                          <span className="bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] px-2 py-0.5 rounded-full font-mono flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                            UNIFIED OPENROUTER ACTIVE
                          </span>
                        ) : (
                          <span className="bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[10px] px-2 py-0.5 rounded-full font-mono">
                            ADD OPENROUTER KEY ABOVE
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400">
                        Powered directly by your active OpenRouter keys above for Grok Imagine 2.0, Wan 3.0 Video, and HeyGen Avatar 6 Lip-Sync
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bound OpenRouter Media Models Strip */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px]">
                  {[
                    {
                      name: 'Grok Imagine 2.0',
                      modelId: 'x-ai/grok-imagine-image-2.0',
                      role: 'Image Gen & Edit (/v1/images)',
                      url: 'https://openrouter.ai/models/x-ai/grok-imagine-image-2.0',
                    },
                    {
                      name: 'Wan 3.0',
                      modelId: 'alibaba/wan-3.0',
                      role: 'Text & Frame Video (/v1/videos)',
                      url: 'https://openrouter.ai/models/alibaba/wan-3.0',
                    },
                    {
                      name: 'Avatar (Lip-Sync)',
                      modelId: 'heygen/heygen-avatar-6',
                      role: 'Photo + Audio Lip-Sync (/v1/videos)',
                      url: 'https://openrouter.ai/models/heygen/heygen-avatar-6',
                    },
                  ].map((m) => (
                    <div key={m.modelId} className="bg-black/35 border border-white/10 rounded-xl px-3.5 py-2.5 flex flex-col justify-between gap-1">
                      <div className="font-semibold text-white flex items-center justify-between gap-1">
                        <span className="truncate">{m.name}</span>
                        <a href={m.url} target="_blank" rel="noopener noreferrer" className="text-emerald-300 hover:text-white shrink-0" title="View on OpenRouter">
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </a>
                      </div>
                      <span className="text-[10px] font-mono text-cyan-300 truncate">{m.modelId}</span>
                      <span className="text-[10px] text-slate-400">{m.role}</span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono pt-1">
                  <span className={`px-2 py-0.5 rounded-full border ${
                    isSupabaseConnected
                      ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300'
                      : 'bg-slate-800/80 border-white/10 text-slate-300'
                  }`}>
                    {isSupabaseConnected
                      ? 'Supabase Storage: Connected (api_keys + feature_flags)'
                      : 'Storage: Server OpenRouter Vault + Feature Flags Synced'}
                  </span>
                  <span className="text-slate-400">
                    All chat, image, video, and Avatar endpoints share the OpenRouter key pool above.
                  </span>
                </div>
              </div>

              {/* Add Additional Key Form */}
              <form onSubmit={handleAddKey} className="glass-card rounded-2xl p-5 space-y-4 border border-white/10">
                <div className="text-xs font-semibold text-white flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Plus className="w-4 h-4 text-blue-400" />
                    <span>Enroll Additional Key to Pool</span>
                  </div>
                  <span className="text-[10px] text-slate-400 font-mono">For multi-account load distribution & failover</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1 font-mono">Key Label</label>
                    <input
                      type="text"
                      placeholder="e.g. Latshin Secondary Key"
                      value={newKeyLabel}
                      onChange={e => setNewKeyLabel(e.target.value)}
                      required
                      className="w-full glass-input rounded-xl px-3.5 py-2 text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1 font-mono">Account Group ID</label>
                    <input
                      type="text"
                      placeholder="e.g. account_alpha"
                      value={newKeyAccountId}
                      onChange={e => setNewKeyAccountId(e.target.value)}
                      required
                      className="w-full glass-input rounded-xl px-3.5 py-2 text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1 font-mono">Raw API Key</label>
                    <input
                      type="password"
                      placeholder="sk-or-v1-..."
                      value={newKeyRaw}
                      onChange={e => setNewKeyRaw(e.target.value)}
                      required
                      className="w-full glass-input rounded-xl px-3.5 py-2 text-xs text-white font-mono"
                    />
                  </div>

                  <div className="flex items-end">
                    <button
                      type="submit"
                      className="w-full py-1.5 px-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-semibold rounded-lg shadow-sm transition-all cursor-pointer"
                    >
                      Save to Pool
                    </button>
                  </div>
                </div>
              </form>

              {/* Keys Table */}
              <div className="glass-card rounded-2xl border border-white/10 overflow-hidden">
                <div className="p-4 border-b border-white/10 flex items-center justify-between bg-white/[0.02]">
                  <span className="text-xs font-semibold text-white">Active Key Pool ({apiKeys.length})</span>
                  <span className="text-[10px] text-blue-300 font-mono">Encrypted with AES-GCM 256</span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-white/[0.04] text-slate-400 text-[11px] font-mono border-b border-white/10">
                      <tr>
                        <th className="py-3 px-4">Label</th>
                        <th className="py-3 px-4">Account ID</th>
                        <th className="py-3 px-4">Key Hint</th>
                        <th className="py-3 px-4">Priority</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Failures</th>
                        <th className="py-3 px-4 text-right">Key Actions & Live Verification</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 font-mono">
                      {apiKeys.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-slate-400 font-sans">
                            <div className="flex flex-col items-center justify-center space-y-2">
                              <Key className="w-6 h-6 text-slate-500" />
                              <div className="text-xs font-semibold text-slate-300">
                                No API Keys Enrolled in Vault
                              </div>
                              <div className="text-[11px] text-slate-500 max-w-sm">
                                Enter your OpenRouter API key in the Quick Connect Hub above to enable live AI responses.
                              </div>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        apiKeys.map(k => (
                          <tr key={k.id} className="hover:bg-white/[0.04] transition-colors">
                          <td className="py-3 px-4 text-slate-100 font-sans font-medium">
                            <div className="flex items-center gap-1.5">
                              {k.priority === 1 && (
                                <span className="w-2 h-2 rounded-full bg-blue-400"></span>
                              )}
                              <span>{k.key_label}</span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-400">{k.account_id}</td>
                          <td className="py-3 px-4 text-slate-300">{k.key_hint}</td>
                          <td className="py-3 px-4">{k.priority}</td>
                          <td className="py-3 px-4">
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono ${
                              k.status === 'active' 
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30' 
                                : 'bg-amber-500/20 text-amber-300 border border-amber-400/30'
                            }`}>
                              {k.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 tabular-nums">{k.consecutive_failures}</td>
                          <td className="py-3 px-4 text-right space-x-1.5 font-sans">
                            {/* Live Test Button */}
                            <button
                              disabled={testingKeyId === k.id}
                              onClick={() => {
                                if (k.raw_key) {
                                  handleTestKey(k.raw_key, k.id, k.key_label);
                                } else {
                                  const prompted = window.prompt(`أدخل مفتاح OpenRouter الخام لـ (${k.key_label}):`);
                                  if (prompted) {
                                    handleTestKey(prompted, k.id, k.key_label);
                                  }
                                }
                              }}
                              className="px-2.5 py-1 bg-blue-500/20 border border-blue-400/30 text-blue-300 text-[11px] rounded-lg hover:bg-blue-500/30 transition-colors shadow-xs cursor-pointer inline-flex items-center gap-1"
                              title="اختبار الاتصال المباشر بـ OpenRouter"
                            >
                              {testingKeyId === k.id ? (
                                <RefreshCw className="w-3 h-3 animate-spin" />
                              ) : (
                                <Play className="w-3 h-3 fill-current" />
                              )}
                              <span>Test Live</span>
                            </button>

                            {/* Edit Key Button */}
                            <button
                              onClick={() => handleStartEditKey(k)}
                              className="px-2.5 py-1 bg-white/10 hover:bg-white/20 border border-white/10 text-slate-200 text-[11px] rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1"
                              title="Edit Key Details"
                            >
                              <Pencil className="w-3 h-3 text-slate-300" />
                              <span>Edit</span>
                            </button>

                            {/* Set Primary Button */}
                            {k.priority !== 1 && (
                              <button
                                onClick={() => handleSetPrimaryKey(k.id)}
                                className="px-2.5 py-1 bg-white/5 border border-white/10 text-slate-300 text-[11px] rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                                title="تعيين كمفتاح أساسي"
                              >
                                Set Primary
                              </button>
                            )}

                            {/* Delete Key Button */}
                            <button
                              onClick={() => handleDeleteKey(k.id)}
                              className="p-1.5 hover:bg-red-500/20 text-slate-400 hover:text-red-300 rounded-lg transition-colors cursor-pointer inline-flex items-center"
                              title="Delete Key"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      )))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Verified Key Events Log */}
              <div className="glass-card rounded-2xl border border-white/10 p-5 space-y-3">
                <span className="text-xs font-semibold text-white">Live Health & Verification Events</span>
                <div className="space-y-2">
                  {keyEvents.length === 0 ? (
                    <div className="text-center py-4 text-slate-500 text-xs font-mono">
                      No failover or health events recorded yet. Real-time events will populate here when keys are tested or failovers occur.
                    </div>
                  ) : (
                    keyEvents.map(ev => (
                    <div key={ev.id} className="bg-black/30 border border-white/10 p-3.5 rounded-xl flex items-center justify-between text-xs backdrop-blur-md">
                      <div className="space-y-0.5">
                        <div className={`font-mono font-semibold ${
                          ev.event_type === 'recovered' ? 'text-emerald-400' : 'text-amber-400'
                        }`}>
                          {ev.event_type}
                        </div>
                        <div className="text-slate-300 text-[11px]">{ev.error_message}</div>
                      </div>
                      <div className="text-right text-[10px] text-slate-400 font-mono">
                        <div>Latency: {ev.latency_ms}ms</div>
                        <div>{new Date(ev.created_at).toLocaleTimeString()}</div>
                      </div>
                    </div>
                  )))}
                </div>
              </div>
            </div>
          )}

          {/* EDIT KEY MODAL */}
          {isSuperAdmin && editingKey && (
            <div className="fixed inset-0 bg-black/70 backdrop-blur-md z-50 flex items-center justify-center p-4">
              <div className="w-full max-w-lg glass-panel rounded-3xl p-6 border border-white/20 shadow-2xl space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-white/10">
                  <div className="flex items-center gap-2">
                    <Pencil className="w-4 h-4 text-blue-400" />
                    <span className="text-sm font-bold text-white">Edit API Key: {editingKey.key_label}</span>
                  </div>
                  <button
                    onClick={() => setEditingKey(null)}
                    className="p-1 hover:bg-white/10 rounded-lg text-slate-400 hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleSaveEditKey} className="space-y-3.5">
                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">Key Label</label>
                    <input
                      type="text"
                      value={editLabel}
                      onChange={e => setEditLabel(e.target.value)}
                      required
                      className="w-full glass-input rounded-xl px-3.5 py-2 text-xs text-white"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-300 block mb-1">Account Group ID</label>
                    <input
                      type="text"
                      value={editAccountId}
                      onChange={e => setEditAccountId(e.target.value)}
                      required
                      className="w-full glass-input rounded-xl px-3.5 py-2 text-xs text-white"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-slate-300">Raw API Key (sk-or-v1-...)</label>
                      <button
                        type="button"
                        onClick={() => setShowEditRawPassword(!showEditRawPassword)}
                        className="text-[10px] text-blue-400 hover:text-blue-300 flex items-center gap-1 cursor-pointer"
                      >
                        {showEditRawPassword ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                        <span>{showEditRawPassword ? 'Hide' : 'Show'}</span>
                      </button>
                    </div>
                    <input
                      type={showEditRawPassword ? 'text' : 'password'}
                      value={editRawKey}
                      onChange={e => setEditRawKey(e.target.value)}
                      placeholder="sk-or-v1-..."
                      className="w-full glass-input rounded-xl px-3.5 py-2 text-xs text-white font-mono"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-slate-300 block mb-1">Priority Rank (1 = Primary)</label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={editPriority}
                        onChange={e => setEditPriority(Number(e.target.value))}
                        className="w-full glass-input rounded-xl px-3.5 py-2 text-xs text-white font-mono"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-semibold text-slate-300 block mb-1">Status</label>
                      <select
                        value={editStatus}
                        onChange={e => setEditStatus(e.target.value as any)}
                        className="w-full glass-input rounded-xl px-3.5 py-2 text-xs text-slate-200"
                      >
                        <option value="active" className="bg-slate-900 text-white">active</option>
                        <option value="rate_limited" className="bg-slate-900 text-white">rate_limited</option>
                        <option value="failing" className="bg-slate-900 text-white">failing</option>
                        <option value="disabled" className="bg-slate-900 text-white">disabled</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-white/10">
                    <button
                      type="button"
                      disabled={!editRawKey.trim() || testingKeyId === editingKey.id}
                      onClick={() => handleTestKey(editRawKey, editingKey.id, editLabel)}
                      className="px-3 py-1.5 bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 border border-blue-400/30 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {testingKeyId === editingKey.id ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                      <span>Test This Key</span>
                    </button>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingKey(null)}
                        className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-slate-300 rounded-lg text-xs font-medium transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-3.5 py-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-semibold rounded-lg shadow-sm transition-all cursor-pointer"
                      >
                        Save Changes
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* MODULE 5: MODEL CATALOG & FALLBACK CHAIN */}
          {isSuperAdmin && activeModule === 'models' && (
            <div className="space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-white tracking-tight">Model Catalog & Resilient Fallback Chain</h2>
                  <p className="text-xs text-slate-400 mt-0.5">Control enabled OpenRouter free models and automatic sequential fallback chain for chat</p>
                </div>
                <button
                  type="button"
                  disabled={isSyncingModels}
                  onClick={handleSyncModels}
                  className="px-3 py-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-semibold rounded-lg shadow-sm flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingModels ? 'animate-spin' : ''}`} />
                  <span>{isSyncingModels ? 'Syncing Models...' : 'Sync Free Models from OpenRouter'}</span>
                </button>
              </div>

              <div className="glass-card rounded-2xl border border-white/10 overflow-hidden">
                <div className="p-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 bg-white/[0.02]">
                  <span className="text-xs font-semibold text-white">
                    Available Free Models Catalog ({models.filter(m => m.is_enabled).length} / {models.length} Active)
                  </span>
                  <span className="text-[10px] text-emerald-300 bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-0.5 rounded-full font-mono">
                    Auto-Loaded on Startup · Round-Robin + 429 Failover Active
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-white/[0.04] text-slate-400 text-[11px] font-mono border-b border-white/10">
                      <tr>
                        <th className="py-3 px-4">Display Name</th>
                        <th className="py-3 px-4">Model Identifier</th>
                        <th className="py-3 px-4">Fallback Rank</th>
                        <th className="py-3 px-4">Default</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 font-mono">
                      {models.map(m => (
                        <tr key={m.id} className="hover:bg-white/[0.04] transition-colors">
                          <td className="py-3 px-4 font-sans font-medium text-slate-100">{m.display_name}</td>
                          <td className="py-3 px-4 text-[11px] text-slate-400">{m.id}</td>
                          <td className="py-3 px-4">#{m.fallback_rank}</td>
                          <td className="py-3 px-4">
                            {m.is_default && (
                              <span className="text-[10px] bg-blue-500/20 border border-blue-400/40 text-blue-200 px-2 py-0.5 rounded-full font-mono shadow-[0_0_8px_rgba(59,130,246,0.3)]">
                                PRIMARY
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <span className={m.is_enabled ? 'text-emerald-400 font-semibold' : 'text-slate-500'}>
                              {m.is_enabled ? 'Enabled' : 'Disabled'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right space-x-2 font-sans">
                            <button
                              onClick={() => {
                                setModels(prev => prev.map(mod => mod.id === m.id ? { ...mod, is_enabled: !mod.is_enabled } : mod));
                                showToast(`Model ${m.display_name} toggled`);
                              }}
                              className="text-xs text-blue-400 hover:text-blue-300 hover:underline"
                            >
                              {m.is_enabled ? 'Disable' : 'Enable'}
                            </button>
                            {!m.is_default && m.is_enabled && (
                              <button
                                onClick={() => {
                                  setModels(prev => prev.map(mod => ({ ...mod, is_default: mod.id === m.id })));
                                  showToast(`${m.display_name} set as primary default`);
                                }}
                                className="text-xs text-slate-300 hover:text-white hover:underline"
                              >
                                Set Default
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* MODULE 6: LATSHIN AI SOUL / PERSONA PROMPT */}
          {isSuperAdmin && activeModule === 'persona' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-white tracking-tight">Latshin AI Persona & Soul Prompt</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Server-side system instructions injected into every chat completion. Changes apply instantly with zero app store releases.
                </p>
              </div>

              <div className="glass-card rounded-2xl border border-white/10 p-5 space-y-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">System Persona Directives</span>
                  <span className="font-mono text-slate-400">Tokens: ~{Math.ceil(promptText.length / 4)}</span>
                </div>

                <textarea
                  value={promptText}
                  onChange={e => setPromptText(e.target.value)}
                  rows={12}
                  className="w-full glass-input rounded-2xl p-4 text-xs font-mono text-slate-200 leading-relaxed focus:border-blue-400"
                />

                <div className="flex items-center justify-between">
                  <div className="text-[11px] text-slate-400 font-mono">
                    Security Rule: Model concealing instructions are strictly enforced.
                  </div>
                  <button
                    onClick={handleSavePrompt}
                    className="px-3.5 py-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-semibold rounded-lg shadow-sm transition-all cursor-pointer"
                  >
                    Save & Deploy Persona
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* MODULE 7: CREDITS, USAGE PRICING & PROMO CODES */}
          {isSuperAdmin && activeModule === 'subscriptions' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-white tracking-tight">Credit Packs, Free Allowance &amp; Promo Codes</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Free tier includes 30 messages + 3 generated images · Paid usage deducts $0.05/image &amp; $0.07/sec video from wallet credits
                </p>
              </div>

              {/* Tiers / Credit Packs Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                {tiers.map(t => (
                  <div key={t.id} className="glass-card glass-card-hover rounded-2xl p-5 border border-white/10 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-white">{t.display_name}</span>
                      <span className="text-xs font-mono text-emerald-400 font-semibold">
                        {t.price_cents === 0 ? 'Free' : `$${(t.price_cents / 100).toFixed(2)}`}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400">{t.description}</div>
                    <div className="space-y-1 py-2 border-y border-white/10 font-mono text-[11px] text-slate-300">
                      <div>Messages: <span className="text-white font-semibold">{t.price_cents === 0 ? `${t.daily_message_limit} free` : 'Unlimited'}</span></div>
                      <div>Image Rate: <span className="text-cyan-300 font-semibold">{t.price_cents === 0 ? `${t.daily_image_limit ?? 3} free` : '$0.05 / img'}</span></div>
                      <div>Video Rate: <span className="text-amber-300 font-semibold">{t.price_cents === 0 ? '0 free' : '$0.07 / sec'}</span></div>
                    </div>
                    <ul className="text-[11px] text-slate-400 space-y-1.5">
                      {t.features.map((f, i) => (
                        <li key={i} className="flex items-center gap-2">
                          <Check className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              {/* Promo Codes */}
              <div className="glass-card rounded-2xl border border-white/10 p-5 space-y-4">
                <div className="text-xs font-semibold text-white">Create Promo Campaign Code</div>
                <form onSubmit={handleCreatePromoCode} className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <input
                    type="text"
                    placeholder="CODE (e.g. LATSHINAI2026)"
                    value={newPromoCode}
                    onChange={e => setNewPromoCode(e.target.value)}
                    required
                    className="glass-input rounded-xl px-3.5 py-2 text-xs text-white uppercase font-mono"
                  />
                  <select
                    value={promoTier}
                    onChange={e => setPromoTier(e.target.value)}
                    className="glass-input rounded-xl px-3.5 py-2 text-xs text-slate-200"
                  >
                    {tiers.filter(t => t.price_cents > 0).map(t => (
                      <option key={t.id} value={t.id} className="bg-slate-900 text-white">{t.display_name}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    placeholder="Duration Days"
                    value={promoDuration}
                    onChange={e => setPromoDuration(Number(e.target.value))}
                    className="glass-input rounded-xl px-3.5 py-2 text-xs text-white font-mono"
                  />
                  <button type="submit" className="py-1.5 px-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-semibold rounded-lg shadow-sm transition-all cursor-pointer">
                    Generate Code
                  </button>
                </form>

                {/* Promo Codes Table */}
                <div className="rounded-xl border border-white/10 overflow-hidden">
                  <table className="w-full text-left text-xs text-slate-300">
                    <thead className="bg-white/[0.04] text-slate-400 text-[11px] font-mono border-b border-white/10">
                      <tr>
                        <th className="py-2.5 px-3">Code</th>
                        <th className="py-2.5 px-3">Bonus Credit Granted</th>
                        <th className="py-2.5 px-3">Duration</th>
                        <th className="py-2.5 px-3">Redeemed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 font-mono">
                      {promoCodes.map(p => (
                        <tr key={p.id} className="hover:bg-white/[0.04]">
                          <td className="py-2.5 px-3 text-blue-400 font-bold">{p.code}</td>
                          <td className="py-2.5 px-3 text-slate-300">{p.tier_name || '$5.00 Bonus Credits'}</td>
                          <td className="py-2.5 px-3">{p.duration_days} days</td>
                          <td className="py-2.5 px-3">{p.redemptions_count} / {p.max_redemptions}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* MODULE 8: USER DIRECTORY & CLERK ACTIONS */}
          {isSuperAdmin && activeModule === 'users' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-white tracking-tight">User Directory & Clerk Sync</h2>
                  <p className="text-xs text-slate-400 mt-0.5">Manage users, last_seen activity, manual tier promotions, and Clerk accounts</p>
                </div>
                <button
                  onClick={() => setShowCreateUserModal(true)}
                  className="px-3 py-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-semibold rounded-lg shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create User (Clerk Backend API)</span>
                </button>
              </div>

              {/* Search input */}
              <div className="flex items-center gap-2.5 glass-input rounded-xl px-3.5 py-2 max-w-sm">
                <Search className="w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search by name, email or Clerk ID..."
                  value={userSearch}
                  onChange={e => setUserSearch(e.target.value)}
                  className="bg-transparent text-xs text-white placeholder-slate-400 focus:outline-none w-full"
                />
              </div>

              {/* Users Table */}
              <div className="glass-card rounded-2xl border border-white/10 overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-white/[0.04] text-slate-400 text-[11px] font-mono border-b border-white/10">
                    <tr>
                      <th className="py-3 px-4">User</th>
                      <th className="py-3 px-4">Clerk ID</th>
                      <th className="py-3 px-4">Tier</th>
                      <th className="py-3 px-4">Last Seen</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 font-sans">
                    {users
                      .filter(u => u.display_name.toLowerCase().includes(userSearch.toLowerCase()) || u.email.toLowerCase().includes(userSearch.toLowerCase()))
                      .map(u => (
                        <tr key={u.id} className="hover:bg-white/[0.04] transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-100">{u.display_name}</div>
                            <div className="text-[11px] text-slate-400">{u.email}</div>
                          </td>
                          <td className="py-3 px-4 font-mono text-[11px] text-slate-400">{u.clerk_id}</td>
                          <td className="py-3 px-4">
                            <select
                              value={u.tier_id}
                              onChange={e => handleChangeTier(u.id, e.target.value)}
                              className="glass-input rounded-lg text-slate-200 text-xs px-2.5 py-1"
                            >
                              {tiers.map(t => (
                                <option key={t.id} value={t.id} className="bg-slate-900 text-white">{t.display_name}</option>
                              ))}
                            </select>
                          </td>
                          <td className="py-3 px-4 font-mono text-[11px] text-slate-400">
                            {new Date(u.last_seen).toLocaleString()}
                          </td>
                          <td className="py-3 px-4">
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono ${
                              u.is_banned 
                                ? 'bg-red-500/20 text-red-300 border border-red-500/30' 
                                : 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                            }`}>
                              {u.is_banned ? 'Banned' : 'Active'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              onClick={() => handleToggleUserBan(u.id, u.is_banned)}
                              className={`text-xs font-medium ${u.is_banned ? 'text-emerald-400 hover:text-emerald-300' : 'text-red-400 hover:text-red-300'} hover:underline`}
                            >
                              {u.is_banned ? 'Unban User' : 'Ban User'}
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* MODULE 9: CONTENT MODERATION QUEUE */}
          {isSuperAdmin && activeModule === 'moderation' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-white tracking-tight">Content Moderation Queue</h2>
                <p className="text-xs text-slate-400 mt-0.5">Review reported AI responses with preserved evidence snapshots</p>
              </div>

              <div className="space-y-4">
                {reports.map(rep => (
                  <div key={rep.id} className="glass-card rounded-2xl border border-white/10 p-5 space-y-3.5">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-red-400 font-bold uppercase bg-red-500/10 border border-red-500/30 px-2 py-0.5 rounded-md text-[10px]">{rep.reason}</span>
                        <span className="text-slate-500">·</span>
                        <span className="text-slate-400">Reporter: {rep.user_email}</span>
                      </div>
                      <span className="text-slate-400 font-mono text-[11px]">{new Date(rep.created_at).toLocaleString()}</span>
                    </div>

                    <div className="bg-black/35 border border-white/10 p-3.5 rounded-xl text-xs font-mono text-slate-200">
                      <div className="text-[10px] text-slate-400 mb-1 font-semibold uppercase tracking-wider">Preserved Message Evidence Snapshot:</div>
                      {rep.message_snapshot}
                    </div>

                    {rep.details && (
                      <div className="text-xs text-slate-300">
                        <span className="text-slate-400 font-medium">User Notes: </span>{rep.details}
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-2 border-t border-white/10 text-xs">
                      <div>
                        Status: <span className={rep.status === 'pending' ? 'text-amber-400 font-semibold' : 'text-emerald-400 font-semibold'}>{rep.status}</span>
                      </div>
                      {rep.status === 'pending' && (
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleResolveReport(rep.id, 'resolved')}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium rounded-lg shadow-sm transition-all cursor-pointer"
                          >
                            Resolve & Action
                          </button>
                          <button
                            onClick={() => handleResolveReport(rep.id, 'dismissed')}
                            className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-slate-200 text-xs font-medium rounded-lg transition-all cursor-pointer"
                          >
                            Dismiss
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* MODULE 10: ANNOUNCEMENTS & REALTIME BROADCAST */}
          {isSuperAdmin && activeModule === 'announcements' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-white tracking-tight">Announcements & Realtime Broadcaster</h2>
                <p className="text-xs text-slate-400 mt-0.5">Compose announcements and deliver instantly to mobile client inboxes</p>
              </div>

              <form onSubmit={handleSendAnnouncement} className="glass-card rounded-2xl border border-white/10 p-5 space-y-3.5">
                <div className="text-xs font-semibold text-white">Broadcast New Announcement</div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="md:col-span-2">
                    <input
                      type="text"
                      placeholder="Announcement Title"
                      value={announcementTitle}
                      onChange={e => setAnnouncementTitle(e.target.value)}
                      required
                      className="w-full glass-input rounded-xl px-3.5 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <select
                      value={announcementTier}
                      onChange={e => setAnnouncementTier(e.target.value)}
                      className="w-full glass-input rounded-xl px-3.5 py-2 text-xs text-slate-200"
                    >
                      <option value="all" className="bg-slate-900 text-white">Target All Tiers</option>
                      {tiers.map(t => (
                        <option key={t.id} value={t.id} className="bg-slate-900 text-white">{t.display_name} Only</option>
                      ))}
                    </select>
                  </div>
                </div>

                <textarea
                  placeholder="Announcement body text..."
                  value={announcementBody}
                  onChange={e => setAnnouncementBody(e.target.value)}
                  rows={3}
                  required
                  className="w-full glass-input rounded-xl p-3.5 text-xs text-white"
                />

                <button type="submit" className="px-3.5 py-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-semibold rounded-lg shadow-sm transition-all cursor-pointer">
                  Broadcast via Realtime
                </button>
              </form>

              {/* History */}
              <div className="space-y-3">
                <span className="text-xs font-semibold text-white">Broadcast History</span>
                {announcements.map(ann => (
                  <div key={ann.id} className="glass-card rounded-2xl border border-white/10 p-4.5 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-white">{ann.title}</span>
                      <span className="text-emerald-400 font-mono text-[10px] bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded-full">DELIVERED</span>
                    </div>
                    <p className="text-xs text-slate-300">{ann.body}</p>
                    <div className="text-[10px] text-slate-400 font-mono pt-1">
                      Sent on {new Date(ann.created_at).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* MODULE 11: REMOTE CONFIG & FEATURE FLAGS */}
          {isSuperAdmin && activeModule === 'config' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-white tracking-tight">Remote Config & Feature Flags</h2>
                <p className="text-xs text-slate-400 mt-0.5">Toggle future modules and control minimum Android app versions remotely</p>
              </div>

              {/* Minimum Version Enforcer */}
              <div className="glass-card rounded-2xl border border-white/10 p-5 space-y-3">
                <span className="text-xs font-semibold text-white">Minimum Required App Version (Play Store Force Update)</span>
                <div className="flex items-center gap-3">
                  <input
                    type="text"
                    value={minAppVersion}
                    onChange={e => setMinAppVersion(e.target.value)}
                    className="glass-input rounded-xl px-3.5 py-2 text-xs text-white font-mono w-32"
                  />
                  <button
                    onClick={() => {
                      addAudit('MIN_VERSION_UPDATED', 'app_config', 'min_app_version', null, { min_version: minAppVersion });
                      showToast(`Minimum required app version set to ${minAppVersion}`);
                    }}
                    className="px-3 py-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-semibold rounded-lg shadow-sm transition-all cursor-pointer"
                  >
                    Save Minimum Version
                  </button>
                </div>
              </div>

              {/* Feature Flags Grid */}
              <div className="glass-card rounded-2xl border border-white/10 overflow-hidden">
                <div className="p-4 border-b border-white/10 font-semibold text-xs text-white bg-white/[0.02]">
                  Dynamic Feature Toggles
                </div>
                <div className="divide-y divide-white/5">
                  {featureFlags.map(flag => (
                    <div key={flag.key} className="p-4 flex items-center justify-between hover:bg-white/[0.03] transition-colors">
                      <div>
                        <div className="text-xs font-bold text-white font-mono">{flag.key}</div>
                        <div className="text-xs text-slate-400 mt-0.5">{flag.description}</div>
                      </div>
                      <button
                        onClick={() => handleToggleFlag(flag.key)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold font-mono transition-all ${
                          flag.is_enabled 
                            ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 shadow-[0_0_10px_rgba(16,185,129,0.3)]' 
                            : 'bg-white/5 border border-white/10 text-slate-400'
                        }`}
                      >
                        {flag.is_enabled ? 'ENABLED' : 'DISABLED'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* MODULE 12: AUDIT LOGS & CSV EXPORT */}
          {isSuperAdmin && activeModule === 'audit' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-white tracking-tight">Immutable Audit Logs</h2>
                  <p className="text-xs text-slate-400 mt-0.5">Tamper-proof record of all admin write mutations</p>
                </div>
                <button
                  onClick={handleExportCsv}
                  className="px-3 py-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-semibold rounded-lg shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Export Logs to CSV</span>
                </button>
              </div>

              <div className="glass-card rounded-2xl border border-white/10 overflow-hidden">
                <table className="w-full text-left text-xs text-slate-300">
                  <thead className="bg-white/[0.04] text-slate-400 text-[11px] font-mono border-b border-white/10">
                    <tr>
                      <th className="py-3 px-4">Admin</th>
                      <th className="py-3 px-4">Action</th>
                      <th className="py-3 px-4">Entity</th>
                      <th className="py-3 px-4">Details</th>
                      <th className="py-3 px-4 text-right">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 font-mono">
                    {auditLogs.map(l => (
                      <tr key={l.id} className="hover:bg-white/[0.04] transition-colors">
                        <td className="py-3 px-4 text-slate-200">{l.admin_email}</td>
                        <td className="py-3 px-4 text-blue-400 font-semibold">{l.action}</td>
                        <td className="py-3 px-4 text-slate-400">{l.entity_table}</td>
                        <td className="py-3 px-4 text-slate-300 truncate max-w-xs">
                          {l.after_state ? JSON.stringify(l.after_state) : '—'}
                        </td>
                        <td className="py-3 px-4 text-right text-slate-400">
                          {new Date(l.created_at).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* CREATE USER MODAL */}
      {isSuperAdmin && showCreateUserModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-md glass-panel rounded-3xl p-6 space-y-4 border border-white/20 shadow-[0_25px_60px_rgba(0,0,0,0.6)] animate-fade-in">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <span className="text-sm font-bold text-white">Create User via Clerk Backend API</span>
              <button onClick={() => setShowCreateUserModal(false)} className="text-slate-400 hover:text-white transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-3.5">
              <div>
                <label className="text-xs text-slate-300 block mb-1">Full Name</label>
                <input
                  type="text"
                  placeholder="e.g. Maryam Al-Nuaimi"
                  value={newUserName}
                  onChange={e => setNewUserName(e.target.value)}
                  required
                  className="w-full glass-input rounded-xl px-3.5 py-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="text-xs text-slate-300 block mb-1">Email Address</label>
                <input
                  type="email"
                  placeholder="e.g. maryam@latshin.ai"
                  value={newUserEmail}
                  onChange={e => setNewUserEmail(e.target.value)}
                  required
                  className="w-full glass-input rounded-xl px-3.5 py-2 text-xs text-white"
                />
              </div>

              <div>
                <label className="text-xs text-slate-300 block mb-1">Temporary Password</label>
                <input
                  type="password"
                  placeholder="••••••••••••"
                  value={newUserPassword}
                  onChange={e => setNewUserPassword(e.target.value)}
                  className="w-full glass-input rounded-xl px-3.5 py-2 text-xs text-white"
                />
              </div>

              <div className="flex gap-2.5 pt-2">
                <button type="submit" className="flex-1 py-1.5 px-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-semibold rounded-lg shadow-sm transition-all cursor-pointer">
                  Create User
                </button>
                <button type="button" onClick={() => setShowCreateUserModal(false)} className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-slate-300 text-xs rounded-lg transition-all cursor-pointer">
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* GLOBAL SEARCH MODAL */}
      {isSuperAdmin && (
        <GlobalSearchModal
          isOpen={isGlobalSearchOpen}
          onClose={() => setIsGlobalSearchOpen(false)}
          users={users}
          conversations={conversations}
          messages={messages}
          auditLogs={auditLogs}
          tiers={tiers}
          onNavigateToUser={handleSearchNavigateToUser}
          onInspectConversation={handleSearchInspectConversation}
          onNavigateToAuditLog={handleSearchNavigateToAuditLog}
        />
      )}

      {/* CONVERSATION INSPECTOR MODAL */}
      {isSuperAdmin && (
        <ConversationInspectorModal
          conversation={inspectedConversation}
          messages={inspectedConversation ? (messages[inspectedConversation.id] || []) : []}
          onClose={() => setInspectedConversation(null)}
        />
      )}
    </div>
  );
};
