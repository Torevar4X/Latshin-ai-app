import React, { useState } from 'react';
import { adminLogin } from '../../services/higgsfieldApiService';
import { Shield, Lock, Users, Eye, EyeOff, AlertTriangle, ArrowRight, KeyRound } from 'lucide-react';

export type AdminAccessRole = 'super_admin' | 'staff_member';

export interface StaffCredentials {
  username: string;
  displayName: string;
  password: string;
  securityCode: string;
  hasCustomLogin: boolean;
  updatedAt?: string;
}

export const DEFAULT_STAFF_CREDENTIALS: StaffCredentials = {
  username: 'staff@latshin.ai',
  displayName: 'Staff Member',
  password: '',
  securityCode: '',
  hasCustomLogin: false,
};


interface AdminAccessGateProps {
  staffCredentials: StaffCredentials;
  onUnlock: (role: AdminAccessRole) => void;
}

export const AdminAccessGate: React.FC<AdminAccessGateProps> = ({
  staffCredentials,
  onUnlock,
}) => {
  const [selectedRole, setSelectedRole] = useState<AdminAccessRole>('super_admin');
  const [securityCode, setSecurityCode] = useState('');
  const [loginUsername, setLoginUsername] = useState(staffCredentials.username);
  const [loginPassword, setLoginPassword] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);

  // Codes are verified by the server (/api/admin/login); nothing secret lives in this bundle.
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCode = securityCode.trim();

    if (!trimmedCode) {
      setErrorMsg('Please enter the security code to access the Admin Console.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    const result = await adminLogin(trimmedCode);
    setIsSubmitting(false);

    if (!result.success || !result.role) {
      setErrorMsg(result.message || 'Invalid security code. Access denied.');
      return;
    }
    if (result.role !== selectedRole) setSelectedRole(result.role);
    onUnlock(result.role);
  };

  return (
    <div className="min-h-[680px] flex items-center justify-center p-4">
      <div className="w-full max-w-md glass-panel rounded-3xl border border-white/15 p-6 md:p-7 space-y-5 shadow-[0_25px_70px_rgba(0,0,0,0.6)] backdrop-blur-2xl animate-fade-in">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-cyan-500 p-[1px] mx-auto shadow-[0_0_24px_rgba(37,99,235,0.45)]">
            <div className="w-full h-full rounded-[15px] bg-slate-950/90 flex items-center justify-center">
              <Lock className="w-5 h-5 text-blue-300" />
            </div>
          </div>
          <h2 className="text-lg font-bold text-white tracking-tight">
            Admin Console Security Gate
          </h2>
          <p className="text-xs text-slate-400">
            Select your access level and enter your security code to continue.
          </p>
        </div>

        {/* Access Level Selector */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              setSelectedRole('super_admin');
              setErrorMsg(null);
            }}
            className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
              selectedRole === 'super_admin'
                ? 'bg-blue-600/20 border-blue-400/60 shadow-[0_0_16px_rgba(59,130,246,0.22)]'
                : 'bg-black/30 border-white/10 hover:border-white/25'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <div
                className={`w-7 h-7 rounded-xl flex items-center justify-center ${
                  selectedRole === 'super_admin'
                    ? 'bg-blue-500 text-white'
                    : 'bg-white/10 text-slate-400'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
              </div>
              <span
                className={`text-[9px] font-mono px-1.5 py-0.5 rounded-full ${
                  selectedRole === 'super_admin'
                    ? 'bg-blue-500/25 text-blue-200 border border-blue-400/30'
                    : 'bg-white/5 text-slate-400'
                }`}
              >
                FULL
              </span>
            </div>
            <div className="text-xs font-bold text-white">Super Admin</div>
            <div className="text-[10px] text-slate-400 mt-0.5 leading-tight">
              All controls, payments, keys &amp; settings
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedRole('staff_member');
              setErrorMsg(null);
            }}
            className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
              selectedRole === 'staff_member'
                ? 'bg-cyan-600/20 border-cyan-400/60 shadow-[0_0_16px_rgba(6,182,212,0.22)]'
                : 'bg-black/30 border-white/10 hover:border-white/25'
            }`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <div
                className={`w-7 h-7 rounded-xl flex items-center justify-center ${
                  selectedRole === 'staff_member'
                    ? 'bg-cyan-500 text-white'
                    : 'bg-white/10 text-slate-400'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
              </div>
              <span
                className={`text-[9px] font-mono px-1.5 py-0.5 rounded-full ${
                  selectedRole === 'staff_member'
                    ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/30'
                    : 'bg-white/5 text-slate-400'
                }`}
              >
                MONITOR
              </span>
            </div>
            <div className="text-xs font-bold text-white">Staff Member</div>
            <div className="text-[10px] text-slate-400 mt-0.5 leading-tight">
              App status, subscriber count &amp; own login
            </div>
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          {false && selectedRole === 'staff_member' && (
            <>
              <div>
                <label className="text-[11px] text-slate-300 block mb-1 font-medium">
                  Staff Login Email / Username
                </label>
                <input
                  type="text"
                  value={loginUsername}
                  onChange={(e) => {
                    setLoginUsername(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="staff@latshin.ai"
                  required
                  className="w-full glass-input rounded-xl px-3.5 py-2.5 text-xs text-white font-mono"
                />
              </div>

              <div>
                <label className="text-[11px] text-slate-300 block mb-1 font-medium">
                  Staff Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={loginPassword}
                    onChange={(e) => {
                      setLoginPassword(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="Enter your updated password"
                    required
                    className="w-full glass-input rounded-xl px-3.5 py-2.5 pr-10 text-xs text-white font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </>
          )}

          <div>
            <label className="text-[11px] text-slate-300 block mb-1 font-medium flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-blue-400" />
                <span>
                  {selectedRole === 'super_admin'
                    ? 'Super Admin Security Code'
                    : 'Staff Member Security Code'}
                </span>
              </span>
              <span className="text-[10px] font-mono text-slate-500">4+ digits</span>
            </label>
            <div className="relative">
              <input
                type={showCode ? 'text' : 'password'}
                inputMode="numeric"
                autoFocus
                value={securityCode}
                onChange={(e) => {
                  setSecurityCode(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="Enter security code..."
                className="w-full glass-input rounded-xl px-3.5 py-3 pr-10 text-sm font-mono tracking-[0.35em] text-white placeholder:tracking-normal placeholder:text-xs placeholder:text-slate-500"
              />
              <button
                type="button"
                onClick={() => setShowCode((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                aria-label="Toggle security code visibility"
              >
                {showCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2 animate-fade-in">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className={`w-full py-2.5 px-4 text-white text-xs font-bold rounded-xl shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer ${
              selectedRole === 'super_admin'
                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500'
                : 'bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500'
            }`}
          >
            <span>
              {isSubmitting
                ? 'Verifying…'
                : `Unlock as ${selectedRole === 'super_admin' ? 'Super Admin' : 'Staff Member'}`}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {/* Permission Scope Summary */}
        <div className="rounded-xl bg-black/35 border border-white/10 p-3 text-[11px] text-slate-400 space-y-1">
          {selectedRole === 'super_admin' ? (
            <div>
              <span className="text-blue-300 font-semibold">Super Admin:</span> Full control over payment methods, API keys, models, users, moderation, and configuration.
            </div>
          ) : (
            <div>
              <span className="text-cyan-300 font-semibold">Staff Member:</span> Read-only monitoring of application status &amp; subscriber count, plus updating own login credentials. Payment method changes are restricted.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
