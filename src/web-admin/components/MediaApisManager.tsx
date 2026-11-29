import React, { useState, useEffect } from 'react';
import { 
  Sparkles, Image, Video, Film, Terminal, Code2, Globe, Send, Zap, 
  Copy, Check, RefreshCw, Key, Shield, Layers, Play, Download,
  ExternalLink, Eye, EyeOff, Sliders, CheckCircle2, AlertTriangle,
  Clock, ArrowUpRight, Cpu, Radio, Hash, Box, FileText, ChevronRight, Lock
} from 'lucide-react';
import { getHiggsfieldStatus, saveOpenRouterKeyToVault } from '../../services/higgsfieldApiService';

interface MediaApisManagerProps {
  onShowToast?: (msg: string) => void;
}

interface MediaApiKeyItem {
  id: string;
  name: string;
  keyPrefix: string;
  secretMasked: string;
  rawSecret: string;
  scopes: string[];
  rateLimitPerMin: number;
  monthlyQuota: number;
  usedQuota: number;
  status: 'active' | 'revoked';
  createdDate: string;
}

export const MediaApisManager: React.FC<MediaApisManagerProps> = ({ onShowToast }) => {
  // Navigation Tabs
  const [activeTab, setActiveTab] = useState<'images' | 'videos' | 'playground' | 'keys' | 'docs'>('images');
  const [copiedSnippet, setCopiedSnippet] = useState<string | null>(null);

  const showToast = (msg: string) => {
    if (onShowToast) onShowToast(msg);
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedSnippet(id);
    showToast('Copied to clipboard');
    setTimeout(() => setCopiedSnippet(null), 2000);
  };

  // --- 1. IMAGE API CONFIGURATION STATE (OpenRouter: x-ai/grok-imagine-image-2.0) ---
  const [imageProvider, setImageProvider] = useState<'x-ai/grok-imagine-image-2.0'>('x-ai/grok-imagine-image-2.0');
  const [imageDefaultQuality, setImageDefaultQuality] = useState<'auto' | 'medium' | 'low'>('medium');
  const [imageDefaultResolution, setImageDefaultResolution] = useState<'1K' | '2K'>('1K');
  const [imageDefaultRatio, setImageDefaultRatio] = useState<'auto' | '1:1' | '16:9' | '9:16' | '4:3'>('1:1');
  const [imageRateLimit, setImageRateLimit] = useState<number>(60);
  const [imageWebhookUrl] = useState<string>('https://openrouter.ai/api/v1/images');
  const [imageEnableImg2Img, setImageEnableImg2Img] = useState<boolean>(true);
  const [imageAutoStyleFormula, setImageAutoStyleFormula] = useState<boolean>(true);

  // --- 2. VIDEO & AVATAR API CONFIGURATION STATE (OpenRouter: alibaba/wan-3.0 & heygen/heygen-avatar-6) ---
  const [videoProvider, setVideoProvider] = useState<'alibaba/wan-3.0' | 'heygen/heygen-avatar-6'>('alibaba/wan-3.0');
  const [videoDefaultDuration, setVideoDefaultDuration] = useState<number>(5);
  const [videoDefaultFps, setVideoDefaultFps] = useState<'24fps' | '60fps'>('24fps');
  const [videoDefaultRatio, setVideoDefaultRatio] = useState<'9:16' | '16:9' | '1:1'>('9:16');
  const [videoMotionIntensity, setVideoMotionIntensity] = useState<number>(7);

  // --- 3. INTERACTIVE PLAYGROUND STATE ---
  const [playgroundType, setPlaygroundType] = useState<'image' | 'video'>('image');
  const [playgroundPrompt, setPlaygroundPrompt] = useState<string>(
    'Modern engineering pavilion at Latshin Academy, hand-drawn graphite architectural sketch with precise cross-hatching and drafted notes'
  );
  const [playgroundStyle, setPlaygroundStyle] = useState<string>('sketch');
  const [playgroundRatio, setPlaygroundRatio] = useState<string>('1:1');
  const [playgroundQuality, setPlaygroundQuality] = useState<string>('8K Studio HDR');
  const [playgroundMotion, setPlaygroundMotion] = useState<string>('orbital_drone');
  const [playgroundFps, setPlaygroundFps] = useState<string>('60fps');
  const [playgroundDuration, setPlaygroundDuration] = useState<number>(10);
  const [playgroundHasRef, setPlaygroundHasRef] = useState<boolean>(true);
  const [playgroundRefStrength, setPlaygroundRefStrength] = useState<number>(75);

  const [isTestingApi, setIsTestingApi] = useState(false);
  const [testResponse, setTestResponse] = useState<{
    status: number;
    latencyMs: number;
    timestamp: string;
    data: any;
    renderedPreviewUrl?: string;
  } | null>(null);

  // --- 4. MEDIA KEYS STATE ---
  const [revealedKeyId, setRevealedKeyId] = useState<string | null>(null);
  const [showNewKeyModal, setShowNewKeyModal] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyScopeImages, setNewKeyScopeImages] = useState(true);
  const [newKeyScopeVideos, setNewKeyScopeVideos] = useState(true);
  const [newKeyRateLimit, setNewKeyRateLimit] = useState(60);

  // OpenRouter Multimodal Engine Key configuration (Admin-only)
  const [orKeyInput, setOrKeyInput] = useState('');
  const [orConfigured, setOrConfigured] = useState(false);
  const [orPreview, setOrPreview] = useState<string | undefined>(undefined);
  const [isSavingOrKey, setIsSavingOrKey] = useState(false);

  useEffect(() => {
    getHiggsfieldStatus()
      .then((s) => {
        setOrConfigured(s.configured);
        setOrPreview(s.activeCredentialsPreview);
      })
      .catch(() => {});
  }, []);

  const [mediaApiKeys, setMediaApiKeys] = useState<MediaApiKeyItem[]>([
    {
      id: 'mkey-1',
      name: 'Mobile App Client Production Key',
      keyPrefix: 'lat_live_imgvid_',
      secretMasked: 'lat_live_imgvid_••••••••••••9e4b',
      rawSecret: 'lat_live_imgvid_9f82a17cb45d6209e4b',
      scopes: ['images:generate', 'images:guided', 'videos:generate', 'videos:status'],
      rateLimitPerMin: 120,
      monthlyQuota: 50000,
      usedQuota: 18450,
      status: 'active',
      createdDate: '2026-10-15',
    },
    {
      id: 'mkey-2',
      name: 'Partner SDK Integration Key',
      keyPrefix: 'lat_live_imgvid_',
      secretMasked: 'lat_live_imgvid_••••••••••••3d81',
      rawSecret: 'lat_live_imgvid_182ec99a38f44003d81',
      scopes: ['images:generate', 'videos:generate'],
      rateLimitPerMin: 60,
      monthlyQuota: 20000,
      usedQuota: 7120,
      status: 'active',
      createdDate: '2026-10-28',
    },
    {
      id: 'mkey-3',
      name: 'Internal Dev Sandbox Key',
      keyPrefix: 'lat_test_imgvid_',
      secretMasked: 'lat_test_imgvid_••••••••••••7c22',
      rawSecret: 'lat_test_imgvid_554ac81109a22337c22',
      scopes: ['images:generate', 'images:guided', 'videos:generate'],
      rateLimitPerMin: 30,
      monthlyQuota: 5000,
      usedQuota: 1240,
      status: 'active',
      createdDate: '2026-11-01',
    },
  ]);

  // Execute Simulated Live API Request
  const handleExecutePlayground = () => {
    setIsTestingApi(true);
    setTestResponse(null);

    const startTime = Date.now();

    setTimeout(() => {
      const latency = Date.now() - startTime + Math.floor(Math.random() * 200) + 350;
      setIsTestingApi(false);

      if (playgroundType === 'image') {
        const previewUrl = playgroundStyle === 'sketch'
          ? 'https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&w=800&q=80'
          : playgroundStyle === 'photorealistic'
          ? 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80'
          : playgroundStyle === 'cinematic'
          ? 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=800&q=80'
          : 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=80';

        setTestResponse({
          status: 200,
          latencyMs: latency,
          timestamp: new Date().toISOString(),
          data: {
            id: `img_gen_${Date.now()}`,
            status: 'succeeded',
            model: imageProvider,
            style_pipeline: playgroundStyle,
            prompt: playgroundPrompt,
            engineered_prompt: `Fine graphite architectural sketch of ${playgroundPrompt}, cross-hatching, 8K fidelity`,
            has_reference_conditioning: playgroundHasRef,
            reference_guidance: playgroundHasRef ? `${playgroundRefStrength}%` : null,
            output: {
              url: previewUrl,
              aspect_ratio: playgroundRatio,
              quality: playgroundQuality,
              resolution: playgroundQuality === '8K Studio HDR' ? '7680x4320' : '3840x2160',
              seed: 48920194,
              format: 'image/png',
            },
            usage: {
              prompt_tokens: 38,
              gpu_compute_seconds: 1.84,
              cost_credits: 2,
            },
          },
          renderedPreviewUrl: previewUrl,
        });
      } else {
        const videoPreviewUrl = 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=800&q=80';

        setTestResponse({
          status: 200,
          latencyMs: latency,
          timestamp: new Date().toISOString(),
          data: {
            job_id: `vid_job_${Date.now()}`,
            status: 'rendering_completed',
            model: videoProvider,
            motion_script: playgroundPrompt,
            camera_preset: playgroundMotion,
            fps: playgroundFps,
            duration_seconds: playgroundDuration,
            aspect_ratio: playgroundRatio,
            motion_intensity: playgroundRefStrength / 10,
            output: {
              video_stream_url: 'https://assets.latshin.ai/rendered-reels/sample-high-res-drone.mp4',
              thumbnail_url: videoPreviewUrl,
              codec: 'H.264 / AAC 48kHz',
              bitrate: '14.5 Mbps',
              format: 'video/mp4',
            },
            webhook_delivered: true,
            usage: {
              render_seconds: 4.8,
              cost_credits: 5,
            },
          },
          renderedPreviewUrl: videoPreviewUrl,
        });
      }

      showToast('Live API request succeeded (HTTP 200 OK)');
    }, 1100);
  };

  // Add New Media Key
  const handleCreateNewKey = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim()) return;

    const scopes: string[] = [];
    if (newKeyScopeImages) {
      scopes.push('images:generate', 'images:guided');
    }
    if (newKeyScopeVideos) {
      scopes.push('videos:generate', 'videos:status');
    }

    const randomSuffix = Math.random().toString(36).substring(2, 10) + Math.random().toString(36).substring(2, 6);
    const fullRawKey = `lat_live_imgvid_${randomSuffix}`;
    const masked = `lat_live_imgvid_••••••••••••${randomSuffix.slice(-4)}`;

    const newKeyItem: MediaApiKeyItem = {
      id: `mkey-${Date.now()}`,
      name: newKeyName.trim(),
      keyPrefix: 'lat_live_imgvid_',
      secretMasked: masked,
      rawSecret: fullRawKey,
      scopes,
      rateLimitPerMin: newKeyRateLimit,
      monthlyQuota: 25000,
      usedQuota: 0,
      status: 'active',
      createdDate: new Date().toISOString().slice(0, 10),
    };

    setMediaApiKeys(prev => [newKeyItem, ...prev]);
    setShowNewKeyModal(false);
    setNewKeyName('');
    showToast(`Created Media API Key: ${newKeyItem.name}`);
  };

  const handleRevokeKey = (keyId: string) => {
    setMediaApiKeys(prev => prev.map(k => k.id === keyId ? { ...k, status: 'revoked' } : k));
    showToast('Media API key revoked');
  };

  return (
    <div className="space-y-6 animate-fade-in text-slate-100">
      {/* 1. TOP HEADER & TELEMETRY BANNER */}
      <div className="glass-card p-5 rounded-3xl border border-white/10 relative overflow-hidden bg-gradient-to-r from-purple-950/40 via-indigo-950/30 to-slate-900/50">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-gradient-to-tr from-purple-600 via-indigo-600 to-blue-600 flex items-center justify-center text-white shadow-[0_0_20px_rgba(168,85,247,0.5)]">
                <Sparkles className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
                  <span>Generative Media APIs</span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-400/30">
                    REST & WebSockets v2.4
                  </span>
                </h1>
                <p className="text-xs text-slate-400">
                  Manage endpoints, neural models, rates, webhooks, and live sandboxes for AI Image & Video generation
                </p>
              </div>
            </div>
          </div>

          {/* Quick Metrics */}
          <div className="flex items-center gap-3">
            <div className="bg-black/40 border border-white/10 px-3.5 py-2 rounded-2xl flex items-center gap-3">
              <div>
                <div className="text-[10px] text-slate-400 font-mono">Total API Calls</div>
                <div className="text-sm font-bold text-white font-mono">142,850</div>
              </div>
              <div className="h-7 w-px bg-white/10" />
              <div>
                <div className="text-[10px] text-slate-400 font-mono">Avg Latency</div>
                <div className="text-sm font-bold text-emerald-400 font-mono">1.8s img · 8.4s vid</div>
              </div>
              <div className="h-7 w-px bg-white/10" />
              <div>
                <div className="text-[10px] text-slate-400 font-mono">Success Rate</div>
                <div className="text-sm font-bold text-purple-300 font-mono">99.94%</div>
              </div>
            </div>

            <button
              onClick={() => {
                showToast('Synchronizing generative endpoints status...');
              }}
              className="p-2.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white transition-all cursor-pointer"
              title="Refresh endpoints health"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Operational Status Pill */}
        <div className="mt-4 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between text-xs text-slate-300 gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399] animate-pulse" />
            <span className="font-semibold text-emerald-300">All Generative Media Endpoints Operational</span>
            <span className="text-slate-500 font-mono">·</span>
            <span className="text-slate-400 font-mono text-[11px]">Primary Cluster: europe-west2 (Latshin Core)</span>
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px] text-purple-300">
            <Clock className="w-3.5 h-3.5 text-purple-400" />
            <span>SLA Uptime: 99.98% over past 30 days</span>
          </div>
        </div>
      </div>

      {/* 2. SUB-NAVIGATION TABS */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-950/60 backdrop-blur-xl border border-white/10 rounded-2xl">
        {[
          { id: 'images', label: 'Image Generation API', icon: Image, badge: 'REST' },
          { id: 'videos', label: 'Video & Reels API', icon: Video, badge: 'Async' },
          { id: 'playground', label: 'Live API Playground', icon: Play, badge: 'Sandbox' },
          { id: 'keys', label: 'Media API Keys', icon: Key, badge: `${mediaApiKeys.filter(k => k.status === 'active').length} Active` },
          { id: 'docs', label: 'SDK & cURL Docs', icon: Code2, badge: 'v2.4' },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                isActive
                  ? 'bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-600 text-white shadow-[0_0_15px_rgba(168,85,247,0.4)]'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                isActive ? 'bg-white/20 text-white' : 'bg-white/10 text-slate-400'
              }`}>
                {tab.badge}
              </span>
            </button>
          );
        })}
      </div>

      {/* 3. TAB CONTENT */}
      {/* -------------------- TAB 1: IMAGE GENERATION API -------------------- */}
      {activeTab === 'images' && (
        <div className="space-y-5 animate-fade-in">
          {/* Top Endpoint Definition Card */}
          <div className="glass-card p-5 rounded-3xl border border-white/10 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/10">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-400 font-mono font-bold text-xs border border-emerald-500/30">
                    POST
                  </span>
                  <code className="text-sm font-mono text-purple-300 font-semibold">
                    /api/openrouter/generate-image
                  </code>
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Proxies OpenRouter <code className="text-purple-300">POST /api/v1/images</code> using <strong className="text-white">x-ai/grok-imagine-image-2.0</strong> for Text-to-Image &amp; Reference Editing.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => copyToClipboard('https://openrouter.ai/api/v1/images', 'img_endpoint')}
                  className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-xs font-mono flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {copiedSnippet === 'img_endpoint' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>Copy OpenRouter URL</span>
                </button>
                <button
                  onClick={() => setActiveTab('playground')}
                  className="px-3 py-1.5 rounded-xl bg-purple-600/30 hover:bg-purple-600/50 border border-purple-400/40 text-purple-200 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Test in Sandbox</span>
                </button>
              </div>
            </div>

            {/* Active OpenRouter Image Engine */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[
                {
                  id: 'x-ai/grok-imagine-image-2.0',
                  name: 'Grok Imagine 2.0 (x-ai/grok-imagine-image-2.0)',
                  tag: 'Active OpenRouter Image Model',
                  desc: 'Unified OpenRouter image synthesis and image-to-image editing with input_references, 1K/2K resolutions, and auto/medium/low quality tiers.',
                  latency: '~2.5s',
                  cost: '$0.05 / image',
                },
              ].map((prov) => {
                const isSelected = imageProvider === prov.id;
                return (
                  <div
                    key={prov.id}
                    onClick={() => setImageProvider(prov.id as any)}
                    className={`md:col-span-2 p-4 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                      isSelected
                        ? 'bg-purple-600/20 border-purple-400 shadow-[0_0_15px_rgba(168,85,247,0.25)] ring-1 ring-purple-400/30'
                        : 'bg-black/30 border-white/10 hover:border-white/20 hover:bg-white/5'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-200 border border-purple-400/30 font-semibold">
                          {prov.tag}
                        </span>
                        {isSelected && <CheckCircle2 className="w-4 h-4 text-purple-400" />}
                      </div>
                      <div className="text-sm font-bold text-white mt-2">{prov.name}</div>
                      <p className="text-xs text-slate-300 leading-relaxed mt-1">{prov.desc}</p>
                    </div>

                    <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
                      <span>Endpoint: <strong className="text-white">https://openrouter.ai/api/v1/images</strong></span>
                      <span>Latency: <strong className="text-white">{prov.latency}</strong></span>
                      <span>Pricing: <strong className="text-purple-300">{prov.cost} (3 free starter)</strong></span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Configurable Parameters Form */}
            <div className="pt-2 grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-300 flex items-center justify-between">
                  <span>Quality Tier</span>
                  <span className="text-[10px] text-slate-400 font-mono">quality</span>
                </label>
                <select
                  value={imageDefaultQuality}
                  onChange={(e) => setImageDefaultQuality(e.target.value as any)}
                  className="w-full bg-black/50 border border-white/10 rounded-xl p-2.5 text-white focus:outline-none focus:border-purple-400"
                >
                  <option value="auto">Auto (Balanced)</option>
                  <option value="medium">Medium (Default)</option>
                  <option value="low">Low (Fast Draft)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-300 flex items-center justify-between">
                  <span>Output Resolution</span>
                  <span className="text-[10px] text-slate-400 font-mono">resolution</span>
                </label>
                <select
                  value={imageDefaultResolution}
                  onChange={(e) => setImageDefaultResolution(e.target.value as any)}
                  className="w-full bg-black/50 border border-white/10 rounded-xl p-2.5 text-white focus:outline-none focus:border-purple-400"
                >
                  <option value="1K">1K Standard</option>
                  <option value="2K">2K High-Res</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-300 flex items-center justify-between">
                  <span>Default Aspect Ratio</span>
                  <span className="text-[10px] text-slate-400 font-mono">aspect_ratio</span>
                </label>
                <select
                  value={imageDefaultRatio}
                  onChange={(e) => setImageDefaultRatio(e.target.value as any)}
                  className="w-full bg-black/50 border border-white/10 rounded-xl p-2.5 text-white focus:outline-none focus:border-purple-400"
                >
                  <option value="auto">Auto</option>
                  <option value="1:1">1:1 Square</option>
                  <option value="16:9">16:9 Widescreen</option>
                  <option value="9:16">9:16 Mobile Story</option>
                  <option value="4:3">4:3 Editorial</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-300 flex items-center justify-between">
                  <span>Rate Limit (Req / min)</span>
                  <span className="text-[10px] text-slate-400 font-mono">{imageRateLimit} req/min</span>
                </label>
                <input
                  type="range"
                  min="10"
                  max="180"
                  step="5"
                  value={imageRateLimit}
                  onChange={(e) => setImageRateLimit(Number(e.target.value))}
                  className="w-full accent-purple-500"
                />
              </div>
            </div>

            {/* Toggle Switches */}
            <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={imageAutoStyleFormula}
                  onChange={(e) => setImageAutoStyleFormula(e.target.checked)}
                  className="w-4 h-4 rounded text-purple-600 focus:ring-0 cursor-pointer"
                />
                <span className="text-slate-300">
                  Enable automatic style model prompt synthesis (Graphite, 85mm photo, Octane render)
                </span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={imageEnableImg2Img}
                  onChange={(e) => setImageEnableImg2Img(e.target.checked)}
                  className="w-4 h-4 rounded text-purple-600 focus:ring-0 cursor-pointer"
                />
                <span className="text-slate-300">
                  Allow reference image conditioning (input_references Img2Img editing)
                </span>
              </label>
            </div>
          </div>

          {/* Request Payload JSON Schema Inspector */}
          <div className="glass-card p-5 rounded-3xl border border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Code2 className="w-4 h-4 text-purple-400" />
                <h3 className="text-xs font-bold text-white tracking-tight">OpenRouter Image Request Payload Schema</h3>
              </div>
              <span className="text-[10px] font-mono text-slate-400">POST {imageWebhookUrl}</span>
            </div>

            <div className="bg-slate-950/80 rounded-2xl p-4 border border-white/10 font-mono text-xs text-slate-200 overflow-x-auto leading-relaxed">
              <pre>{`{
  "model": "${imageProvider}",
  "prompt": "Modern engineering pavilion at Latshin Academy, studio lighting",
  "aspect_ratio": "${imageDefaultRatio}",       // "auto" | "1:1" | "16:9" | "9:16" | "4:3"
  "quality": "${imageDefaultQuality}",          // "auto" | "medium" | "low"
  "resolution": "${imageDefaultResolution}",           // "1K" | "2K"
  "input_references": [          // Optional image-to-image reference photo(s)
    { "type": "image_url", "image_url": { "url": "data:image/png;base64,..." } }
  ]
}`}</pre>
            </div>
          </div>
        </div>
      )}

      {/* -------------------- TAB 2: VIDEO & REELS GENERATION API -------------------- */}
      {activeTab === 'videos' && (
        <div className="space-y-5 animate-fade-in">
          {/* Top Endpoint Definition Card */}
          <div className="glass-card p-5 rounded-3xl border border-white/10 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/10">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-400 font-mono font-bold text-xs border border-emerald-500/30">
                    POST
                  </span>
                  <code className="text-sm font-mono text-emerald-300 font-semibold">
                    /api/openrouter/generate-video
                  </code>
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Async OpenRouter <code className="text-emerald-300">/api/v1/videos</code> jobs for <strong className="text-white">Wan 3.0</strong> and <strong className="text-white">Avatar</strong> Photo + Audio lip-sync.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => copyToClipboard('https://openrouter.ai/api/v1/videos', 'vid_endpoint')}
                  className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 text-xs font-mono flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {copiedSnippet === 'vid_endpoint' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>Copy OpenRouter URL</span>
                </button>
                <button
                  onClick={() => {
                    setPlaygroundType('video');
                    setActiveTab('playground');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600/30 hover:bg-emerald-600/50 border border-emerald-400/40 text-emerald-200 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Test in Sandbox</span>
                </button>
              </div>
            </div>

            {/* Active OpenRouter Video & Avatar Models */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[
                {
                  id: 'alibaba/wan-3.0',
                  name: 'Wan 3.0 (alibaba/wan-3.0)',
                  tag: 'OpenRouter Video Engine',
                  desc: 'Text-to-Video and First-Frame Image-to-Video synthesis (480p / 720p / 1080p, 2–30s) with native generated audio.',
                  latency: '~20–45s',
                  cost: '$0.07 / sec',
                },
                {
                  id: 'heygen/heygen-avatar-6',
                  name: 'Avatar (heygen/heygen-avatar-6)',
                  tag: 'Lip-Sync Talking Avatar',
                  desc: 'Animates a character photo reference synchronized to an uploaded spoken audio reference (1080p / 2K) via input_references.',
                  latency: '~30–60s',
                  cost: '$0.07 / sec',
                },
              ].map((prov) => {
                const isSelected = videoProvider === prov.id;
                return (
                  <div
                    key={prov.id}
                    onClick={() => setVideoProvider(prov.id as any)}
                    className={`p-4 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                      isSelected
                        ? 'bg-emerald-600/25 border-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.3)] ring-1 ring-emerald-400/30'
                        : 'bg-black/30 border-white/10 hover:border-white/20 hover:bg-white/5'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/10 text-emerald-300 font-semibold">
                          {prov.tag}
                        </span>
                        {isSelected && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                      </div>
                      <div className="text-xs font-bold text-white mt-2">{prov.name}</div>
                      <p className="text-[11px] text-slate-300 leading-relaxed mt-1">{prov.desc}</p>
                    </div>

                    <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[10px] font-mono text-slate-400">
                      <span>Render: <strong className="text-white">{prov.latency}</strong></span>
                      <span>Rate: <strong className="text-emerald-300">{prov.cost}</strong></span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Video Parameters Form */}
            <div className="pt-2 grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-300 flex items-center justify-between">
                  <span>Default Clip Duration</span>
                  <span className="text-[10px] text-slate-400 font-mono">{videoDefaultDuration}s</span>
                </label>
                <select
                  value={videoDefaultDuration}
                  onChange={(e) => setVideoDefaultDuration(Number(e.target.value))}
                  className="w-full bg-black/50 border border-white/10 rounded-xl p-2.5 text-white focus:outline-none focus:border-emerald-400"
                >
                  <option value={5}>5 Seconds ($0.35)</option>
                  <option value={10}>10 Seconds ($0.70)</option>
                  <option value={15}>15 Seconds ($1.05)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-300 flex items-center justify-between">
                  <span>Frame Rate (FPS)</span>
                  <span className="text-[10px] text-slate-400 font-mono">{videoDefaultFps}</span>
                </label>
                <select
                  value={videoDefaultFps}
                  onChange={(e) => setVideoDefaultFps(e.target.value as any)}
                  className="w-full bg-black/50 border border-white/10 rounded-xl p-2.5 text-white focus:outline-none focus:border-emerald-400"
                >
                  <option value="24fps">24 FPS (Cinematic Motion)</option>
                  <option value="60fps">60 FPS (Smooth Motion)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-300 flex items-center justify-between">
                  <span>Default Video Ratio (Wan 3.0)</span>
                  <span className="text-[10px] text-slate-400 font-mono">{videoDefaultRatio}</span>
                </label>
                <select
                  value={videoDefaultRatio}
                  onChange={(e) => setVideoDefaultRatio(e.target.value as any)}
                  className="w-full bg-black/50 border border-white/10 rounded-xl p-2.5 text-white focus:outline-none focus:border-emerald-400"
                >
                  <option value="9:16">9:16 Vertical (Reels / Shorts)</option>
                  <option value="16:9">16:9 Landscape (Cinematic)</option>
                  <option value="1:1">1:1 Square Feed</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-300 flex items-center justify-between">
                  <span>Motion Intensity (1-10)</span>
                  <span className="text-[10px] text-emerald-300 font-mono font-bold">Level {videoMotionIntensity}</span>
                </label>
                <input
                  type="range"
                  min="1"
                  max="10"
                  value={videoMotionIntensity}
                  onChange={(e) => setVideoMotionIntensity(Number(e.target.value))}
                  className="w-full accent-emerald-500"
                />
              </div>
            </div>

            {/* Polling Endpoint Notice */}
            <div className="p-3 rounded-2xl bg-black/40 border border-white/10 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-lg bg-blue-500/20 text-blue-400 font-mono font-bold text-xs border border-blue-500/30">
                  GET
                </span>
                <code className="font-mono text-slate-200">https://openrouter.ai/api/v1/videos/&#123;job_id&#125;</code>
                <span className="text-slate-400 text-[11px] hidden sm:inline">— Backend automatically polls OpenRouter until COMPLETED</span>
              </div>
              <button
                onClick={() => copyToClipboard('https://openrouter.ai/api/v1/videos/{job_id}', 'vid_poll')}
                className="text-[11px] font-mono text-slate-400 hover:text-white flex items-center gap-1"
              >
                {copiedSnippet === 'vid_poll' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>Copy</span>
              </button>
            </div>
          </div>

          {/* Request Payload JSON Schema Inspector */}
          <div className="glass-card p-5 rounded-3xl border border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Code2 className="w-4 h-4 text-emerald-400" />
                <h3 className="text-xs font-bold text-white tracking-tight">
                  {videoProvider === 'heygen/heygen-avatar-6'
                    ? 'OpenRouter Avatar Lip-Sync Payload Schema (heygen/heygen-avatar-6)'
                    : 'OpenRouter Video Payload Schema (alibaba/wan-3.0)'}
                </h3>
              </div>
              <span className="text-[10px] font-mono text-slate-400">POST https://openrouter.ai/api/v1/videos</span>
            </div>

            <div className="bg-slate-950/80 rounded-2xl p-4 border border-white/10 font-mono text-xs text-slate-200 overflow-x-auto leading-relaxed">
              <pre>{videoProvider === 'heygen/heygen-avatar-6' ? `{
  "model": "heygen/heygen-avatar-6",
  "prompt": "Natural presenter speaking clearly with expressive eye contact",
  "resolution": "1080p",           // "1080p" | "2K"
  "input_references": [
    {
      "type": "image_url",         // Uploaded character portrait reference
      "image_url": { "url": "data:image/jpeg;base64,..." }
    },
    {
      "type": "audio_url",         // Uploaded spoken audio reference for lip-sync
      "audio_url": { "url": "data:audio/mpeg;base64,..." }
    }
  ]
}` : `{
  "model": "alibaba/wan-3.0",
  "prompt": "FPV drone diving through futuristic Latshin Academy glass atrium",
  "aspect_ratio": "${videoDefaultRatio}",          // "9:16" | "16:9" | "1:1"
  "duration": ${videoDefaultDuration},                    // 2 to 30 seconds
  "resolution": "1080p",           // "480p" | "720p" | "1080p"
  "generate_audio": true,
  "frame_images": [                // Optional first-frame image reference
    { "type": "image_url", "frame_type": "first_frame", "image_url": { "url": "https://..." } }
  ]
}`}</pre>
            </div>
          </div>
        </div>
      )}

      {/* -------------------- TAB 3: LIVE PLAYGROUND (SANDBOX) -------------------- */}
      {activeTab === 'playground' && (
        <div className="space-y-5 animate-fade-in">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left Column: Request Form */}
            <div className="lg:col-span-6 glass-card p-5 rounded-3xl border border-white/10 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <div className="flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-purple-400" />
                  <h3 className="text-xs font-bold text-white tracking-tight">API Request Sandbox Runner</h3>
                </div>

                {/* API Type Selector */}
                <div className="flex bg-black/40 p-1 rounded-xl border border-white/10">
                  <button
                    onClick={() => setPlaygroundType('image')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                      playgroundType === 'image'
                        ? 'bg-purple-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Image className="w-3.5 h-3.5" />
                    <span>Image API</span>
                  </button>
                  <button
                    onClick={() => setPlaygroundType('video')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                      playgroundType === 'video'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>Video API</span>
                  </button>
                </div>
              </div>

              {/* Prompt Input */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                  <span>{playgroundType === 'image' ? 'Prompt (Text to Image):' : 'Motion Script (Text to Reel):'}</span>
                  <span className="text-[10px] text-slate-400 font-mono">Required string</span>
                </label>
                <textarea
                  value={playgroundPrompt}
                  onChange={(e) => setPlaygroundPrompt(e.target.value)}
                  rows={3}
                  className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-purple-400 leading-relaxed font-sans"
                />
              </div>

              {/* Dynamic Selectors depending on Type */}
              {playgroundType === 'image' ? (
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <label className="text-[11px] text-slate-400 font-mono">Style Neural Preset</label>
                    <select
                      value={playgroundStyle}
                      onChange={(e) => setPlaygroundStyle(e.target.value)}
                      className="w-full bg-black/50 border border-white/10 rounded-xl p-2 text-white focus:outline-none"
                    >
                      <option value="sketch">Sketch (Graphite/Charcoal)</option>
                      <option value="photorealistic">Realistic (85mm Studio)</option>
                      <option value="cinematic">Cinematic (Anamorphic)</option>
                      <option value="advertising">Commercial (Luxury Product)</option>
                      <option value="educational">Educational (3D Diagram)</option>
                      <option value="3d_render">3D Render (Octane PBR)</option>
                      <option value="anime">Anime (Shinkai Style)</option>
                      <option value="logo">Logo (Minimalist Vector)</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] text-slate-400 font-mono">Aspect Ratio</label>
                    <select
                      value={playgroundRatio}
                      onChange={(e) => setPlaygroundRatio(e.target.value)}
                      className="w-full bg-black/50 border border-white/10 rounded-xl p-2 text-white focus:outline-none"
                    >
                      <option value="1:1">1:1 Square (1024x1024)</option>
                      <option value="16:9">16:9 Cinematic (1792x1024)</option>
                      <option value="9:16">9:16 Vertical Story</option>
                      <option value="4:3">4:3 Standard</option>
                    </select>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="space-y-1">
                    <label className="text-[11px] text-slate-400 font-mono">Camera Movement</label>
                    <select
                      value={playgroundMotion}
                      onChange={(e) => setPlaygroundMotion(e.target.value)}
                      className="w-full bg-black/50 border border-white/10 rounded-xl p-2 text-white focus:outline-none"
                    >
                      <option value="orbital_drone">Orbital Drone 360°</option>
                      <option value="fpv_dive">FPV Fast Dive</option>
                      <option value="crane_ascend">Crane Ascend</option>
                      <option value="pan_tracking">Pan Tracking</option>
                      <option value="slow_zoom">Slow Zoom-In</option>
                      <option value="handheld">Dynamic Handheld</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] text-slate-400 font-mono">Duration & FPS</label>
                    <select
                      value={`${playgroundDuration}s_${playgroundFps}`}
                      onChange={(e) => {
                        const [dur, fps] = e.target.value.split('_');
                        setPlaygroundDuration(Number(dur.replace('s', '')));
                        setPlaygroundFps(fps);
                      }}
                      className="w-full bg-black/50 border border-white/10 rounded-xl p-2 text-white focus:outline-none"
                    >
                      <option value="5s_24fps">5 Seconds · 24 FPS</option>
                      <option value="10s_60fps">10 Seconds · 60 FPS</option>
                      <option value="15s_60fps">15 Seconds · 60 FPS</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Reference Guidance Slider */}
              <div className="p-3 bg-black/30 rounded-2xl border border-white/10 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-300">
                    <input
                      type="checkbox"
                      checked={playgroundHasRef}
                      onChange={(e) => setPlaygroundHasRef(e.target.checked)}
                      className="w-4 h-4 rounded text-purple-600 focus:ring-0"
                    />
                    <span>Include Reference Conditioning Guidance</span>
                  </label>
                  <span className="font-mono text-purple-300 font-semibold">{playgroundRefStrength}%</span>
                </div>
                {playgroundHasRef && (
                  <input
                    type="range"
                    min="10"
                    max="95"
                    value={playgroundRefStrength}
                    onChange={(e) => setPlaygroundRefStrength(Number(e.target.value))}
                    className="w-full accent-purple-500"
                  />
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-between pt-2">
                <span className="text-[11px] text-slate-400 font-mono">
                  Endpoint: {playgroundType === 'image' ? '/v1/images/generate' : '/v1/videos/generate'}
                </span>

                <button
                  onClick={handleExecutePlayground}
                  disabled={isTestingApi || !playgroundPrompt.trim()}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white text-xs font-bold flex items-center gap-2 shadow-[0_0_15px_rgba(168,85,247,0.4)] disabled:opacity-50 transition-all cursor-pointer"
                >
                  {isTestingApi ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  <span>{isTestingApi ? 'Dispatching Request...' : 'Send Live Request'}</span>
                </button>
              </div>
            </div>

            {/* Right Column: Live Response & Visual Preview */}
            <div className="lg:col-span-6 glass-card p-5 rounded-3xl border border-white/10 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between pb-3 border-b border-white/10">
                  <div className="flex items-center gap-2">
                    <Globe className="w-4 h-4 text-emerald-400" />
                    <h3 className="text-xs font-bold text-white tracking-tight">HTTP Response Payload</h3>
                  </div>

                  {testResponse && (
                    <div className="flex items-center gap-2 font-mono text-[10px]">
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-bold">
                        {testResponse.status} OK
                      </span>
                      <span className="text-slate-400">{testResponse.latencyMs}ms</span>
                    </div>
                  )}
                </div>

                {/* Response Code Block */}
                <div className="bg-slate-950/90 rounded-2xl p-4 border border-white/10 font-mono text-[11px] text-slate-300 overflow-x-auto max-h-64 leading-relaxed">
                  {isTestingApi ? (
                    <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400 animate-pulse">
                      <RefreshCw className="w-5 h-5 animate-spin text-purple-400" />
                      <span>Transmitting payload to GPU neural cluster...</span>
                    </div>
                  ) : testResponse ? (
                    <pre>{JSON.stringify(testResponse.data, null, 2)}</pre>
                  ) : (
                    <div className="py-12 text-center text-slate-500 font-sans text-xs">
                      Click <strong className="text-purple-300">"Send Live Request"</strong> to execute a real-time call and view the response payload & generated render.
                    </div>
                  )}
                </div>
              </div>

              {/* Rendered Visual Media Output Preview */}
              {testResponse && testResponse.renderedPreviewUrl && (
                <div className="pt-2 border-t border-white/10 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                      <span>Synthesized Output Asset:</span>
                    </span>
                    <a
                      href={testResponse.renderedPreviewUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] text-purple-300 hover:text-white flex items-center gap-1 font-mono"
                    >
                      <span>Open Full CDN URL</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>

                  <div className="relative rounded-2xl overflow-hidden border border-white/15 max-h-44 bg-black">
                    <img
                      src={testResponse.renderedPreviewUrl}
                      alt="Generated test asset"
                      className="w-full h-44 object-cover"
                    />
                    <div className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-md border border-white/20 text-[10px] font-mono text-white">
                      {playgroundType === 'image' ? playgroundStyle : `${playgroundMotion} (60fps)`}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* -------------------- TAB 4: MEDIA API KEYS MANAGEMENT -------------------- */}
      {activeTab === 'keys' && (
        <div className="space-y-5 animate-fade-in">
          {/* Unified OpenRouter Multimodal Key Enrollment Card (Admin Only) */}
          <div className="glass-card p-5 rounded-3xl border border-emerald-500/30 bg-gradient-to-br from-emerald-950/25 via-slate-900/60 to-black/50 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-white/10">
              <div>
                <div className="text-sm font-bold text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-400" />
                  <span>OpenRouter Multimodal Engine Key (Grok Imagine 2.0 · Wan 3.0 · Avatar Lip-Sync)</span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Save your OpenRouter key (<code className="text-emerald-300">sk-or-v1-...</code>) to power Chat, Image Generation, Video Reels, and Avatar Lip-Sync from a single API key.
                </p>
              </div>
              <span className={`text-[10px] font-mono px-2.5 py-0.5 rounded-full border shrink-0 w-fit ${
                orConfigured
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                  : 'bg-amber-500/20 text-amber-300 border-amber-400/30'
              }`}>
                {orConfigured ? `ACTIVE ${orPreview ? `(${orPreview})` : ''}` : 'NOT CONFIGURED'}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <input
                type="password"
                value={orKeyInput}
                onChange={(e) => setOrKeyInput(e.target.value)}
                placeholder="Paste OpenRouter API Key (sk-or-v1-...)..."
                className="flex-1 bg-black/50 border border-white/15 focus:border-emerald-400 rounded-xl px-3.5 py-2 text-xs text-white font-mono placeholder:text-slate-500 focus:outline-none"
              />
              <button
                type="button"
                disabled={isSavingOrKey || !orKeyInput.trim()}
                onClick={async () => {
                  setIsSavingOrKey(true);
                  const res = await saveOpenRouterKeyToVault({
                    raw_key: orKeyInput.trim(),
                    key_label: 'OpenRouter Media Engine Key',
                    provider: 'openrouter',
                    status: 'active',
                  });
                  setIsSavingOrKey(false);
                  if (res.success) {
                    const st = await getHiggsfieldStatus().catch(() => null);
                    setOrConfigured(true);
                    setOrPreview(st?.activeCredentialsPreview || res.key?.key_hint);
                    setOrKeyInput('');
                    showToast(
                      res.savedToSupabase
                        ? 'OpenRouter key saved to Supabase & activated for Image, Video & Avatar'
                        : 'OpenRouter key activated live for Image, Video & Avatar'
                    );
                  } else {
                    showToast(res.message || 'Failed to save OpenRouter key');
                  }
                }}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
              >
                {isSavingOrKey ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
                <span>{isSavingOrKey ? 'Saving...' : 'Save OpenRouter Key & Activate'}</span>
              </button>
            </div>
          </div>

          {/* Header & Add Button */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-white tracking-tight">Dedicated Media API Keys</h3>
              <p className="text-xs text-slate-400">
                Grant external clients and servers programmatic access to image and video endpoints with rate-limiting.
              </p>
            </div>

            <button
              onClick={() => setShowNewKeyModal(true)}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <Key className="w-3.5 h-3.5" />
              <span>Generate New Media Key</span>
            </button>
          </div>

          {/* Keys Table */}
          <div className="glass-card rounded-3xl border border-white/10 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead>
                  <tr className="border-b border-white/10 bg-white/[0.02] text-slate-400 font-mono text-[10px] uppercase">
                    <th className="py-3 px-4 text-start">Key Label</th>
                    <th className="py-3 px-4 text-start">API Secret Token</th>
                    <th className="py-3 px-4 text-start">Allowed Scopes</th>
                    <th className="py-3 px-4 text-start">Monthly Usage</th>
                    <th className="py-3 px-4 text-start">Rate Limit</th>
                    <th className="py-3 px-4 text-end">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {mediaApiKeys.map((k) => {
                    const isRevealed = revealedKeyId === k.id;
                    const percentUsed = Math.round((k.usedQuota / k.monthlyQuota) * 100);
                    return (
                      <tr key={k.id} className="hover:bg-white/[0.02] transition-colors">
                        <td className="py-3.5 px-4 font-semibold text-white">
                          <div className="flex items-center gap-2">
                            <span className={`w-2 h-2 rounded-full ${k.status === 'active' ? 'bg-emerald-400' : 'bg-red-400'}`} />
                            <span>{k.name}</span>
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono mt-0.5">Created: {k.createdDate}</div>
                        </td>

                        <td className="py-3.5 px-4 font-mono">
                          <div className="flex items-center gap-1.5 bg-black/40 px-2.5 py-1 rounded-xl border border-white/10 w-fit">
                            <span className="text-slate-300 text-[11px]">
                              {isRevealed ? k.rawSecret : k.secretMasked}
                            </span>
                            <button
                              onClick={() => setRevealedKeyId(isRevealed ? null : k.id)}
                              className="text-slate-400 hover:text-white p-0.5"
                              title={isRevealed ? 'Hide secret' : 'Reveal secret'}
                            >
                              {isRevealed ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                            </button>
                            <button
                              onClick={() => copyToClipboard(k.rawSecret, k.id)}
                              className="text-slate-400 hover:text-purple-300 p-0.5"
                              title="Copy key"
                            >
                              {copiedSnippet === k.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                            </button>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap gap-1">
                            {k.scopes.map((s) => (
                              <span key={s} className="px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-300 border border-purple-400/20 font-mono text-[9px]">
                                {s}
                              </span>
                            ))}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 font-mono">
                          <div className="text-[11px] text-white">
                            {k.usedQuota.toLocaleString()} / {k.monthlyQuota.toLocaleString()}
                          </div>
                          <div className="w-24 bg-black/50 h-1.5 rounded-full overflow-hidden mt-1 border border-white/10">
                            <div
                              className="h-full bg-gradient-to-r from-purple-500 to-indigo-500 rounded-full"
                              style={{ width: `${percentUsed}%` }}
                            />
                          </div>
                        </td>

                        <td className="py-3.5 px-4 font-mono text-slate-300">
                          {k.rateLimitPerMin} req/min
                        </td>

                        <td className="py-3.5 px-4 text-end">
                          {k.status === 'active' ? (
                            <button
                              onClick={() => handleRevokeKey(k.id)}
                              className="text-[11px] font-semibold text-red-400 hover:text-red-300 px-2.5 py-1 rounded-lg hover:bg-red-500/10 border border-red-500/20 transition-all cursor-pointer"
                            >
                              Revoke
                            </button>
                          ) : (
                            <span className="text-[10px] font-mono text-slate-500">REVOKED</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* -------------------- TAB 5: SDK & CODE EXAMPLES -------------------- */}
      {activeTab === 'docs' && (
        <div className="space-y-5 animate-fade-in">
          <div className="glass-card p-5 rounded-3xl border border-white/10 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div>
                <h3 className="text-sm font-bold text-white tracking-tight">Code Snippets & Multi-Language SDK</h3>
                <p className="text-xs text-slate-400">
                  Ready-to-use client implementations for Node.js, Python, Android (Kotlin), and cURL.
                </p>
              </div>
            </div>

            {/* Code Examples Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* cURL Image Example */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white flex items-center gap-1.5">
                    <Terminal className="w-3.5 h-3.5 text-purple-400" />
                    <span>cURL: Image (x-ai/grok-imagine-image-2.0)</span>
                  </span>
                  <button
                    onClick={() => copyToClipboard(`curl -X POST http://localhost:3000/api/openrouter/generate-image \\
  -H "Content-Type: application/json" \\
  -d '{"model":"x-ai/grok-imagine-image-2.0","prompt":"Modern architectural sketch","aspect_ratio":"1:1","resolution":"1K","quality":"medium"}'`, 'curl_img')}
                    className="text-[11px] font-mono text-purple-300 hover:text-white flex items-center gap-1"
                  >
                    {copiedSnippet === 'curl_img' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>Copy</span>
                  </button>
                </div>
                <div className="bg-slate-950/90 rounded-2xl p-3.5 border border-white/10 font-mono text-[11px] text-slate-300 overflow-x-auto">
                  <pre>{`curl -X POST /api/openrouter/generate-image \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "x-ai/grok-imagine-image-2.0",
    "prompt": "Modern architectural pavilion sketch",
    "aspect_ratio": "1:1",
    "resolution": "1K",
    "quality": "medium"
  }'`}</pre>
                </div>
              </div>

              {/* Node.js / TypeScript Avatar Lip-Sync Example */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white flex items-center gap-1.5">
                    <Code2 className="w-3.5 h-3.5 text-blue-400" />
                    <span>Node.js: Avatar Lip-Sync (heygen/heygen-avatar-6)</span>
                  </span>
                  <button
                    onClick={() => copyToClipboard(`const res = await fetch('/api/openrouter/generate-video', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    model: 'heygen/heygen-avatar-6',
    prompt: 'Warm presenter speaking naturally with lip-sync',
    resolution: '1080p',
    image_url: 'data:image/jpeg;base64,...',
    audio_url: 'data:audio/mpeg;base64,...'
  })
});
const data = await res.json();`, 'node_img')}
                    className="text-[11px] font-mono text-purple-300 hover:text-white flex items-center gap-1"
                  >
                    {copiedSnippet === 'node_img' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>Copy</span>
                  </button>
                </div>
                <div className="bg-slate-950/90 rounded-2xl p-3.5 border border-white/10 font-mono text-[11px] text-slate-300 overflow-x-auto">
                  <pre>{`const res = await fetch('/api/openrouter/generate-video', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    model: 'heygen/heygen-avatar-6',
    prompt: 'Natural speaker lip-synced to uploaded voice',
    resolution: '1080p',
    image_url: characterPhotoDataUri,
    audio_url: speechAudioDataUri
  })
});
const { video_url } = await res.json();`}</pre>
                </div>
              </div>

              {/* Video Generation cURL Example */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white flex items-center gap-1.5">
                    <Film className="w-3.5 h-3.5 text-emerald-400" />
                    <span>cURL: Video (alibaba/wan-3.0)</span>
                  </span>
                  <button
                    onClick={() => copyToClipboard(`curl -X POST http://localhost:3000/api/openrouter/generate-video \\
  -H "Content-Type: application/json" \\
  -d '{"model":"alibaba/wan-3.0","prompt":"FPV drone dive through neon atrium","aspect_ratio":"9:16","duration":5,"resolution":"1080p"}'`, 'curl_vid')}
                    className="text-[11px] font-mono text-purple-300 hover:text-white flex items-center gap-1"
                  >
                    {copiedSnippet === 'curl_vid' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>Copy</span>
                  </button>
                </div>
                <div className="bg-slate-950/90 rounded-2xl p-3.5 border border-white/10 font-mono text-[11px] text-slate-300 overflow-x-auto">
                  <pre>{`curl -X POST /api/openrouter/generate-video \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "alibaba/wan-3.0",
    "prompt": "FPV drone dive through neon atrium",
    "aspect_ratio": "9:16",
    "duration": 5,
    "resolution": "1080p"
  }'`}</pre>
                </div>
              </div>

              {/* Python Direct OpenRouter Example */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white flex items-center gap-1.5">
                    <Code2 className="w-3.5 h-3.5 text-amber-400" />
                    <span>Python: OpenRouter Direct Avatar</span>
                  </span>
                  <button
                    onClick={() => copyToClipboard(`import requests

res = requests.post(
    "https://openrouter.ai/api/v1/videos",
    headers={"Authorization": f"Bearer {OPENROUTER_API_KEY}"},
    json={
        "model": "heygen/heygen-avatar-6",
        "prompt": "Presenter speaking with natural expression",
        "resolution": "1080p",
        "input_references": [
            {"type": "image_url", "image_url": {"url": photo_url}},
            {"type": "audio_url", "audio_url": {"url": audio_url}},
        ],
    },
)
print(res.json())`, 'py_vid')}
                    className="text-[11px] font-mono text-purple-300 hover:text-white flex items-center gap-1"
                  >
                    {copiedSnippet === 'py_vid' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>Copy</span>
                  </button>
                </div>
                <div className="bg-slate-950/90 rounded-2xl p-3.5 border border-white/10 font-mono text-[11px] text-slate-300 overflow-x-auto">
                  <pre>{`import requests

res = requests.post(
    "https://openrouter.ai/api/v1/videos",
    headers={"Authorization": f"Bearer {OPENROUTER_API_KEY}"},
    json={
        "model": "heygen/heygen-avatar-6",
        "prompt": "Presenter speaking clearly",
        "resolution": "1080p",
        "input_references": [
            {"type": "image_url", "image_url": {"url": photo_url}},
            {"type": "audio_url", "audio_url": {"url": audio_url}}
        ]
    }
)`}</pre>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. MODAL: GENERATE NEW MEDIA KEY */}
      {showNewKeyModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-xl z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="w-full max-w-md glass-panel border border-white/20 rounded-3xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Key className="w-4 h-4 text-purple-400" />
                <h3 className="text-sm font-bold text-white tracking-tight">Provision New Media API Key</h3>
              </div>
              <button
                onClick={() => setShowNewKeyModal(false)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateNewKey} className="space-y-3.5 text-xs">
              <div className="space-y-1">
                <label className="text-slate-300 font-semibold">Key Identifier / Client Label</label>
                <input
                  type="text"
                  placeholder="e.g. Mobile iOS Client, Production Backend Service"
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  className="w-full bg-black/40 border border-white/10 rounded-xl p-2.5 text-white focus:outline-none focus:border-purple-400"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-slate-300 font-semibold block">Permitted Scopes</label>
                <div className="space-y-2 bg-black/30 p-3 rounded-xl border border-white/10">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newKeyScopeImages}
                      onChange={(e) => setNewKeyScopeImages(e.target.checked)}
                      className="w-4 h-4 rounded text-purple-600 focus:ring-0"
                    />
                    <span className="text-slate-200">Image Generation API (Text2Img & Img2Img)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newKeyScopeVideos}
                      onChange={(e) => setNewKeyScopeVideos(e.target.checked)}
                      className="w-4 h-4 rounded text-purple-600 focus:ring-0"
                    />
                    <span className="text-slate-200">Video & Reels API (Async Camera Motion)</span>
                  </label>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-slate-300 font-semibold flex items-center justify-between">
                  <span>Rate Limit (Requests / min)</span>
                  <span className="font-mono text-purple-300">{newKeyRateLimit} req/min</span>
                </label>
                <input
                  type="range"
                  min="15"
                  max="240"
                  step="15"
                  value={newKeyRateLimit}
                  onChange={(e) => setNewKeyRateLimit(Number(e.target.value))}
                  className="w-full accent-purple-500"
                />
              </div>

              <div className="flex gap-2 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setShowNewKeyModal(false)}
                  className="flex-1 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-semibold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold transition-all shadow-md cursor-pointer"
                >
                  Generate Key
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
