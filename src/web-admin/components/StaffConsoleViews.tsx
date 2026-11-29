import React, { useState } from 'react';
import {
  Activity, Users, UserCheck, ShieldCheck, Server, Cpu, Sliders,
  ShieldAlert, KeyRound, Eye, EyeOff, CheckCircle2, Lock, AlertTriangle, RefreshCw
} from 'lucide-react';
import { User, ApiKey, FeatureFlag, MessageReport, PaymentTransaction } from '../../types';
import { StaffCredentials, DEFAULT_STAFF_CREDENTIALS } from './AdminAccessGate';

interface StaffStatusMonitorProps {
  users: User[];
  apiKeys: ApiKey[];
  featureFlags: FeatureFlag[];
  reports: MessageReport[];
  paymentTransactions: PaymentTransaction[];
  minAppVersion: string;
  isHfConfigured: boolean;
  isSupabaseConnected: boolean;
}

export const StaffStatusMonitor: React.FC<StaffStatusMonitorProps> = ({
  users,
  apiKeys,
  featureFlags,
  reports,
  paymentTransactions,
  minAppVersion,
  isHfConfigured,
  isSupabaseConnected,
}) => {
  const onlineThreshold = Date.now() - 15 * 60 * 1000;
  const onlineUsersCount = users.filter((u) => new Date(u.last_seen).getTime() > onlineThreshold).length;
  const activeAccountsCount = users.filter((u) => !u.is_banned).length;
  const suspendedCount = users.filter((u) => u.is_banned).length;
  const paidSubscriberEmails = new Set(paymentTransactions.map((t) => t.user_email.toLowerCase()));
  const paidSubscribersCount = users.filter(
    (u) =>
      paidSubscriberEmails.has(u.email.toLowerCase()) ||
      (u.credit_balance_cents ?? 0) > 0 ||
      u.tier_id !== 'tier-1-free'
  ).length;
  const activeKeyCount = apiKeys.filter((k) => k.status === 'active').length;
  const enabledFlagsCount = featureFlags.filter((f) => f.is_enabled).length;
  const pendingReportsCount = reports.filter((r) => r.status === 'pending').length;

  return (
    <div className="space-y-6">
      {/* Scope Notice */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg font-bold text-white tracking-tight">
              Application Status &amp; Subscribers Monitor
            </h2>
            <span className="text-[10px] font-mono bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 px-2 py-0.5 rounded-full">
              STAFF READ-ONLY
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Live monitoring of platform health, active services, and subscriber totals
          </p>
        </div>

        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-400/25 text-amber-200 text-[11px]">
          <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span>Payment methods &amp; system settings are Super Admin only</span>
        </div>
      </div>

      {/* Subscriber KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card glass-card-hover rounded-2xl p-4.5 border border-white/10">
          <div className="text-slate-400 text-xs flex justify-between items-center">
            <span>Total Subscribers</span>
            <Users className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-3xl font-bold font-mono text-white mt-2 tabular-nums">
            {users.length}
          </div>
          <div className="text-[10px] text-slate-400 mt-1">
            {activeAccountsCount} active · {suspendedCount} suspended
          </div>
        </div>

        <div className="glass-card glass-card-hover rounded-2xl p-4.5 border border-white/10">
          <div className="text-slate-400 text-xs flex justify-between items-center">
            <span>Credited / Paid Subscribers</span>
            <UserCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-3xl font-bold font-mono text-emerald-400 mt-2 tabular-nums">
            {paidSubscribersCount}
          </div>
          <div className="text-[10px] text-slate-400 mt-1">
            {users.length - paidSubscribersCount} on Free Starter (30 msgs / 3 imgs)
          </div>
        </div>

        <div className="glass-card glass-card-hover rounded-2xl p-4.5 border border-white/10">
          <div className="text-slate-400 text-xs flex justify-between items-center">
            <span>Online Subscribers (15m)</span>
            <Activity className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-3xl font-bold font-mono text-cyan-300 mt-2 tabular-nums">
            {onlineUsersCount}
          </div>
          <div className="text-[10px] text-slate-400 mt-1">
            Recently active mobile sessions
          </div>
        </div>

        <div className="glass-card glass-card-hover rounded-2xl p-4.5 border border-white/10">
          <div className="text-slate-400 text-xs flex justify-between items-center">
            <span>Application Status</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-xl font-bold font-mono text-emerald-400 mt-2.5 flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>ONLINE · NOMINAL</span>
          </div>
          <div className="text-[10px] text-slate-400 mt-1.5 font-mono">
            Min Client v{minAppVersion}
          </div>
        </div>
      </div>

      {/* Application Infrastructure Status (Read-Only) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="glass-card rounded-2xl border border-white/10 p-5 space-y-3.5">
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
            <span className="text-xs font-bold text-white flex items-center gap-2">
              <Server className="w-4 h-4 text-blue-400" />
              <span>Service Health Status</span>
            </span>
            <span className="text-[10px] font-mono text-emerald-300 bg-emerald-500/15 border border-emerald-400/30 px-2 py-0.5 rounded-full">
              ALL CORE SERVICES UP
            </span>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between bg-black/30 border border-white/10 rounded-xl px-3.5 py-2.5">
              <span className="text-slate-300 flex items-center gap-2">
                <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                <span>AI Chat Routing Pool</span>
              </span>
              <span className="font-mono text-emerald-300">
                {activeKeyCount} / {apiKeys.length} Active Keys
              </span>
            </div>

            <div className="flex items-center justify-between bg-black/30 border border-white/10 rounded-xl px-3.5 py-2.5">
              <span className="text-slate-300 flex items-center gap-2">
                <Activity className="w-3.5 h-3.5 text-purple-400" />
                <span>OpenRouter Image, Video &amp; Avatar Studio</span>
              </span>
              <span className={`font-mono ${isHfConfigured ? 'text-emerald-300' : 'text-amber-300'}`}>
                {isHfConfigured ? 'LIVE CONNECTED' : 'PREVIEW / READY'}
              </span>
            </div>

            <div className="flex items-center justify-between bg-black/30 border border-white/10 rounded-xl px-3.5 py-2.5">
              <span className="text-slate-300 flex items-center gap-2">
                <Server className="w-3.5 h-3.5 text-emerald-400" />
                <span>Backend Sync &amp; Vault</span>
              </span>
              <span className={`font-mono ${isSupabaseConnected ? 'text-emerald-300' : 'text-blue-300'}`}>
                {isSupabaseConnected ? 'SUPABASE SYNCED' : 'LOCAL VAULT ACTIVE'}
              </span>
            </div>

            <div className="flex items-center justify-between bg-black/30 border border-white/10 rounded-xl px-3.5 py-2.5">
              <span className="text-slate-300 flex items-center gap-2">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                <span>Pending Moderation Queue</span>
              </span>
              <span className={`font-mono ${pendingReportsCount > 0 ? 'text-amber-300' : 'text-emerald-300'}`}>
                {pendingReportsCount} pending
              </span>
            </div>
          </div>
        </div>

        <div className="glass-card rounded-2xl border border-white/10 p-5 space-y-3.5">
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
            <span className="text-xs font-bold text-white flex items-center gap-2">
              <Sliders className="w-4 h-4 text-cyan-400" />
              <span>Application Module Status (View-Only)</span>
            </span>
            <span className="text-[10px] font-mono text-slate-400">
              {enabledFlagsCount} / {featureFlags.length} enabled
            </span>
          </div>

          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {featureFlags.map((flag) => (
              <div
                key={flag.key}
                className="flex items-center justify-between bg-black/30 border border-white/10 rounded-xl px-3 py-2 text-xs"
              >
                <div className="min-w-0 pr-2">
                  <div className="font-mono text-[11px] text-white truncate">{flag.key}</div>
                  <div className="text-[10px] text-slate-400 truncate">{flag.description}</div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-mono shrink-0 ${
                    flag.is_enabled
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                      : 'bg-white/5 text-slate-400 border border-white/10'
                  }`}
                >
                  {flag.is_enabled ? 'ENABLED' : 'DISABLED'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

interface StaffCredentialsFormProps {
  staffCredentials: StaffCredentials;
  onUpdateCredentials: (next: StaffCredentials) => void;
}

export const StaffCredentialsForm: React.FC<StaffCredentialsFormProps> = ({
  staffCredentials,
  onUpdateCredentials,
}) => {
  const [displayName, setDisplayName] = useState(staffCredentials.displayName);
  const [username, setUsername] = useState(staffCredentials.username);
  const [newPassword, setNewPassword] = useState(staffCredentials.password);
  const [confirmPassword, setConfirmPassword] = useState(staffCredentials.password);
  const [securityCode, setSecurityCode] = useState(staffCredentials.securityCode);
  const [showPass, setShowPass] = useState(false);
  const [showSecCode, setShowSecCode] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim() || !username.trim()) {
      setErrorMsg('Display name and login email/username are required.');
      return;
    }
    if (newPassword.trim().length < 4) {
      setErrorMsg('Password must be at least 4 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    if (securityCode.trim().length < 4) {
      setErrorMsg('Security code must be at least 4 characters.');
      return;
    }

    setErrorMsg(null);
    onUpdateCredentials({
      displayName: displayName.trim(),
      username: username.trim(),
      password: newPassword,
      securityCode: securityCode.trim(),
      hasCustomLogin: true,
      updatedAt: new Date().toISOString(),
    });
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 3000);
  };

  const handleResetDefaults = () => {
    setDisplayName(DEFAULT_STAFF_CREDENTIALS.displayName);
    setUsername(DEFAULT_STAFF_CREDENTIALS.username);
    setNewPassword(DEFAULT_STAFF_CREDENTIALS.password);
    setConfirmPassword(DEFAULT_STAFF_CREDENTIALS.password);
    setSecurityCode(DEFAULT_STAFF_CREDENTIALS.securityCode);
    setErrorMsg(null);
    onUpdateCredentials({
      ...DEFAULT_STAFF_CREDENTIALS,
      updatedAt: new Date().toISOString(),
    });
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 3000);
  };

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <div className="flex items-center gap-2.5">
          <h2 className="text-lg font-bold text-white tracking-tight">
            My Staff Login Credentials
          </h2>
          <span className="text-[10px] font-mono bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 px-2 py-0.5 rounded-full">
            SELF-SERVICE
          </span>
        </div>
        <p className="text-xs text-slate-400 mt-0.5">
          Update your staff login email/username, password, and personal security code.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="glass-card rounded-2xl border border-white/10 p-5 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="text-[11px] text-slate-300 block mb-1">Display Name</label>
            <input
              type="text"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full glass-input rounded-xl px-3.5 py-2 text-xs text-white"
            />
          </div>

          <div>
            <label className="text-[11px] text-slate-300 block mb-1">
              Login Email / Username
            </label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full glass-input rounded-xl px-3.5 py-2 text-xs text-white font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="text-[11px] text-slate-300 block mb-1">New Password</label>
            <div className="relative">
              <input
                type={showPass ? 'text' : 'password'}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full glass-input rounded-xl px-3.5 py-2 pr-9 text-xs text-white font-mono"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
              >
                {showPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div>
            <label className="text-[11px] text-slate-300 block mb-1">Confirm Password</label>
            <input
              type={showPass ? 'text' : 'password'}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full glass-input rounded-xl px-3.5 py-2 text-xs text-white font-mono"
            />
          </div>
        </div>

        <div>
          <label className="text-[11px] text-slate-300 block mb-1 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-cyan-400" />
              <span>Staff Security Code (for Admin Gate unlock)</span>
            </span>
            <span className="text-[10px] font-mono text-slate-400">Default: 4545</span>
          </label>
          <div className="relative max-w-xs">
            <input
              type={showSecCode ? 'text' : 'password'}
              required
              value={securityCode}
              onChange={(e) => setSecurityCode(e.target.value)}
              className="w-full glass-input rounded-xl px-3.5 py-2 pr-9 text-xs text-white font-mono tracking-widest"
            />
            <button
              type="button"
              onClick={() => setShowSecCode((v) => !v)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
            >
              {showSecCode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
          </div>
          <p className="text-[10px] text-slate-400 mt-1">
            Once saved, signing in as Staff Member will verify your updated email, password, and security code.
          </p>
        </div>

        {errorMsg && (
          <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {savedBanner && (
          <div className="p-2.5 rounded-xl bg-emerald-950/50 border border-emerald-500/40 text-emerald-200 text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Login credentials saved and active for your next Admin sign-in.</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="px-3 py-1.5 bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-xs rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
            <span>Reset to Default (4545)</span>
          </button>

          <button
            type="submit"
            className="px-4 py-2 bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 text-white text-xs font-semibold rounded-xl shadow-sm transition-all cursor-pointer"
          >
            Save Login Credentials
          </button>
        </div>
      </form>
    </div>
  );
};
