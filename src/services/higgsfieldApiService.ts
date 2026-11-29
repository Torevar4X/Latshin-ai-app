import { isNativeApp, saveToGallery } from './deviceMedia';
/**
 * OpenRouter Multimodal Media Generation Service (Image, Video & Avatar Lip-Sync)
 *
 * Supports:
 * - x-ai/grok-imagine-image-2.0: Image generation & reference-guided editing
 * - alibaba/wan-3.0: Text-to-Video & Image-to-Video generation with audio
 * - heygen/heygen-avatar-6 ("Avatar"): Talking avatar photo + audio lip-sync video
 */
import { ApiKey, FeatureFlag } from '../types';
import { cacheMediaBlob, getCachedMediaBlob } from './tempMediaCacheService';

/** OpenRouter model id. Built-in: 'x-ai/grok-imagine-image-2.0'; more come from Web Admin → Model pricing. */
export type HiggsfieldImageModel = string;

/** OpenRouter model id. Built-in: 'alibaba/wan-3.0' (video), 'heygen/heygen-avatar-6' (avatar). */
export type HiggsfieldVideoModel = string;

export interface HiggsfieldModelInfo {
  id: string;
  name: string;
  shortName: string;
  category: 'image' | 'video';
  purposeEn: string;
  purposeAr: string;
  badge: string;
  provider: string;
  url?: string;
  supportsImageToVideo?: boolean;
  supportsImageEditing?: boolean;
  supportsLipSync?: boolean;
}

export const HIGGSFIELD_MODELS: Record<string, HiggsfieldModelInfo> = {
  'x-ai/grok-imagine-image-2.0': {
    id: 'x-ai/grok-imagine-image-2.0',
    name: 'Grok Imagine 2.0',
    shortName: 'Grok Imagine 2.0',
    category: 'image',
    purposeEn: 'Generates high-precision images and reference-guided edits via OpenRouter',
    purposeAr: 'توليد الصور وإجراء تعديلات دقيقة بالصور المرجعية عبر OpenRouter',
    badge: 'OPENROUTER · TEXT2IMG + EDIT',
    provider: 'OpenRouter / xAI Grok 2.0',
    url: 'https://openrouter.ai/models/x-ai/grok-imagine-image-2.0',
    supportsImageEditing: true,
  },
  'alibaba/wan-3.0': {
    id: 'alibaba/wan-3.0',
    name: 'Wan 3.0',
    shortName: 'Wan 3.0',
    category: 'video',
    purposeEn: 'Text-to-Video & First-Frame Image-to-Video synthesis with native audio via OpenRouter',
    purposeAr: 'توليد الفيديو من النص أو من صورة مرجعية مع صوت مدمج عبر OpenRouter',
    badge: 'OPENROUTER · WAN 3.0 VIDEO',
    provider: 'OpenRouter / Alibaba Wan 3.0',
    url: 'https://openrouter.ai/models/alibaba/wan-3.0',
    supportsImageToVideo: true,
  },
  'heygen/heygen-avatar-6': {
    id: 'heygen/heygen-avatar-6',
    name: 'Avatar',
    shortName: 'Avatar',
    category: 'video',
    purposeEn: 'Photo + Audio lip-sync talking avatar animation powered by HeyGen Avatar 6 on OpenRouter',
    purposeAr: 'تحريك صورة الشخصية ومزامنة الشفاه مع ملف الصوت المرفوع عبر نموذج Avatar',
    badge: 'OPENROUTER · AVATAR LIP-SYNC',
    provider: 'OpenRouter / HeyGen Avatar 6',
    url: 'https://openrouter.ai/models/heygen/heygen-avatar-6',
    supportsImageToVideo: true,
    supportsLipSync: true,
  },
};

/** @deprecated OpenRouter keys are stored server-side in Supabase only. */
export function hasLocalOpenRouterKeyConfigured(): boolean {
  return false;
}

// Image Request
export interface HiggsfieldImageRequest {
  prompt: string;
  model?: HiggsfieldImageModel | string;
  quality?: 'auto' | 'low' | 'medium' | 'high';
  resolution?: '1k' | '2k' | '1K' | '2K' | '4k';
  aspect_ratio?: 'auto' | '1:1' | '1:2' | '2:1' | '3:2' | '2:3' | '4:3' | '3:4' | '16:9' | '9:16' | '21:9';
  moderation?: 'auto' | 'low';
  preset_id?: string;
  enhance_prompt?: boolean;
  image_url?: string;
  image_urls?: string[];
  edit_mode?: boolean;
  instruction?: string;
  clientKey?: string;
}

export interface HiggsfieldImageResult {
  status: 'completed' | 'unavailable' | 'failed';
  image_url: string;
  remote_url?: string;
  temp_filename?: string;
  temp_path?: string;
  mime_type?: string;
  model: string;
  model_id?: string;
  prompt: string;
  provider: string;
  aspectRatio: string;
  quality?: string;
  resolution?: string;
  moderation?: string;
  enhance_prompt?: boolean;
  isEdited?: boolean;
  notice?: string;
  error?: string;
  request_id?: string;
}

export interface MarketingStudioPresetItem {
  id: string;
  type?: string;
  name: string;
  description?: string;
  cover_image?: {
    url?: string;
    width?: number;
    height?: number;
  };
  metadata?: {
    aspect_ratio?: string;
    group_name?: string;
  };
  thumbnail_url?: string;
  preview_url?: string;
  image_url?: string;
}

export interface MarketingStudioPresetsResponse {
  total: number;
  cursor: string | number | null;
  items: MarketingStudioPresetItem[];
  error?: string;
}

// Video Request
export interface HiggsfieldVideoRequest {
  prompt: string;
  model?: HiggsfieldVideoModel | string;
  duration?: number;
  resolution?: '480p' | '720p' | '1080p' | '2K';
  aspect_ratio?: '16:9' | '9:16' | '1:1' | '4:3' | '3:4' | '21:9';
  image_url?: string;
  audio_url?: string;
  clientKey?: string;
}

export interface HiggsfieldVideoResult {
  status: 'completed' | 'unavailable' | 'needs_credentials' | 'failed' | 'nsfw';
  video_url: string;
  remote_url?: string;
  temp_filename?: string;
  temp_path?: string;
  mime_type?: string;
  thumbnail?: string;
  model: string;
  prompt: string;
  duration: string;
  durationSec: number;
  aspectRatio: '16:9' | '9:16' | '1:1' | '4:3' | '3:4' | '21:9';
  resolution: string;
  provider: string;
  request_id?: string;
  notice?: string;
  error?: string;
}

export interface HiggsfieldStatusResponse {
  configured: boolean;
  supabaseConnected?: boolean;
  storageBackend?: string;
  models: Record<string, HiggsfieldModelInfo>;
  activeCredentialsPreview?: string;
  featureFlags?: FeatureFlag[];
}

export function emitConfigUpdatedEvent(detail: { configured?: boolean; featureFlags?: FeatureFlag[] }) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('latshin:config-updated', { detail }));
  }
}

export async function fetchMarketingStudioPresets(
  size = 50,
  cursor?: string | number | null
): Promise<MarketingStudioPresetsResponse> {
  try {
    const qs = new URLSearchParams({ size: String(size) });
    if (cursor !== null && cursor !== undefined && String(cursor).trim()) {
      qs.set('cursor', String(cursor));
    }
    const res = await fetch(`/api/higgsfield/marketing-studio/presets?${qs.toString()}`);
    const data = await res.json().catch(() => null);
    if (res.ok && data) {
      return {
        total: typeof data.total === 'number' ? data.total : (Array.isArray(data.items) ? data.items.length : 0),
        cursor: data.cursor ?? null,
        items: Array.isArray(data.items) ? data.items : [],
      };
    }
    return {
      total: 0,
      cursor: null,
      items: [],
      error: data?.error || `Failed to load presets (HTTP ${res.status})`,
    };
  } catch (err: any) {
    return {
      total: 0,
      cursor: null,
      items: [],
      error: err?.message || 'Network error while fetching presets',
    };
  }
}

// OpenRouter Image API Caller (x-ai/grok-imagine-image-2.0)
export async function requestHiggsfieldImage(
  req: HiggsfieldImageRequest
): Promise<HiggsfieldImageResult> {
  const model = req.model || 'x-ai/grok-imagine-image-2.0';
  const quality = req.quality === 'low' || req.quality === 'medium' || req.quality === 'auto' ? req.quality : 'medium';
  const resolution = String(req.resolution || '1K').toUpperCase() === '2K' ? '2K' : '1K';
  const aspect_ratio = req.aspect_ratio || 'auto';
  const modelMeta = HIGGSFIELD_MODELS[model];
  try {
    const res = await fetch(backendUrl('/api/generate-image'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: req.prompt,
        model,
        quality,
        resolution,
        aspect_ratio,
        moderation: req.moderation,
        preset_id: req.preset_id,
        enhance_prompt: req.enhance_prompt,
        image_url: req.image_url,
        image_urls: req.image_urls,
        edit_mode: req.edit_mode,
        instruction: req.instruction,
      }),
    });

    const data = await res.json().catch(() => null);
    if (res.ok && data?.status === 'completed') {
      return data;
    }

    return {
      status: res.status === 503 || data?.status === 'unavailable' ? 'unavailable' : 'failed',
      image_url: '',
      model: modelMeta?.name || model,
      prompt: req.prompt,
      provider: modelMeta?.provider || 'OpenRouter / xAI Grok 2.0',
      aspectRatio: aspect_ratio,
      error: res.status === 402 ? 'INSUFFICIENT_BALANCE' : data?.error || 'Image generation is not available right now',
      notice: data?.notice || 'Image generation is not available right now.',
    };
  } catch (e: any) {
    return {
      status: 'unavailable',
      image_url: '',
      model: modelMeta?.name || model,
      prompt: req.prompt,
      provider: modelMeta?.provider || 'OpenRouter / xAI Grok 2.0',
      aspectRatio: aspect_ratio,
      error: e?.message || 'Image generation is not available right now',
      notice: 'Image generation is not available right now.',
    };
  }
}

// OpenRouter Video & Avatar API Caller (alibaba/wan-3.0 & heygen/heygen-avatar-6)
export async function requestHiggsfieldVideo(
  req: HiggsfieldVideoRequest
): Promise<HiggsfieldVideoResult> {
  const model = req.model || 'alibaba/wan-3.0';
  const duration = req.duration || 5;
  const resolution = req.resolution || '1080p';
  const aspect_ratio = req.aspect_ratio || '9:16';
  const modelInfo = HIGGSFIELD_MODELS[model] || {
    name: model === 'heygen/heygen-avatar-6' ? 'Avatar' : model,
    provider: 'OpenRouter',
  };

  try {
    // 1. Submit the job (returns quickly with a signed job handle)
    let res = await fetch(backendUrl('/api/video/submit'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: req.prompt,
        model,
        duration,
        resolution,
        aspect_ratio,
        image_url: req.image_url,
        audio_url: req.audio_url,
      }),
    });
    let data = await res.json().catch(() => null);

    // 2. Poll until the video is rendered and hosted (up to ~10 minutes)
    const deadline = Date.now() + 10 * 60 * 1000;
    while (res.ok && data?.status === 'pending' && data?.job && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 10_000));
      try {
        res = await fetch(backendUrl(`/api/video/status?job=${encodeURIComponent(data.job)}`));
        data = await res.json().catch(() => data);
      } catch {
        // transient network error while polling: keep waiting
      }
    }

    if (res.ok && data?.status === 'completed') {
      return data;
    }
    if (data?.status === 'pending') {
      data = { ...data, status: 'failed', error: 'Video is taking longer than expected. Please try again later.' };
    }

    return {
      status: res.status === 503 || data?.status === 'unavailable' ? 'unavailable' : (data?.status || 'failed'),
      video_url: '',
      model: modelInfo.name,
      prompt: req.prompt,
      duration: `0:${duration < 10 ? '0' : ''}${duration}`,
      durationSec: duration,
      aspectRatio: aspect_ratio,
      resolution,
      provider: modelInfo.provider,
      error: res.status === 402 ? 'INSUFFICIENT_BALANCE' : data?.error || 'Video and Avatar generation is not available right now',
      notice: data?.notice || 'Video and Avatar generation is not available right now.',
    };
  } catch (e: any) {
    return {
      status: 'unavailable',
      video_url: '',
      model: modelInfo.name,
      prompt: req.prompt,
      duration: `0:${duration < 10 ? '0' : ''}${duration}`,
      durationSec: duration,
      aspectRatio: aspect_ratio,
      resolution,
      provider: modelInfo.provider,
      error: e?.message || 'Video and Avatar generation is not available right now',
      notice: 'Video and Avatar generation is not available right now.',
    };
  }
}

export interface SaveMediaResponse {
  success: boolean;
  savedPath?: string;
  absolutePath?: string;
  filename?: string;
  sizeBytes?: number;
  downloadUrl?: string;
  error?: string;
}

export async function saveGeneratedMediaToPath(params: {
  tempFilename?: string;
  remoteUrl?: string;
  mediaType: 'image' | 'video';
  targetDir: string;
  filename: string;
}): Promise<SaveMediaResponse> {
  try {
    const res = await fetch('/api/media/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.success) {
      return data;
    }
    return {
      success: false,
      error: data?.error || 'Failed to save media file to specified path',
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Network error while saving media file',
    };
  }
}

async function detectBlobExtensionAndValidity(blob: Blob, kind: 'image' | 'video'): Promise<{
  valid: boolean;
  ext: string;
  mime: string;
}> {
  if (!blob || blob.size < 64) {
    return { valid: false, ext: kind === 'video' ? '.mp4' : '.jpg', mime: blob?.type || '' };
  }
  const typeLower = (blob.type || '').toLowerCase();
  if (
    typeLower.includes('text/html') ||
    typeLower.includes('application/json') ||
    typeLower.includes('application/xml') ||
    typeLower.includes('text/xml') ||
    typeLower.includes('text/plain')
  ) {
    return { valid: false, ext: '', mime: typeLower };
  }
  try {
    const headBuf = new Uint8Array(await blob.slice(0, 64).arrayBuffer());
    const asciiHead = String.fromCharCode(...Array.from(headBuf.slice(0, Math.min(headBuf.length, 48))));
    const asciiTrimmed = asciiHead.trimStart().toLowerCase();
    if (
      asciiTrimmed.startsWith('<!doctype') ||
      asciiTrimmed.startsWith('<html') ||
      asciiTrimmed.startsWith('<head') ||
      asciiTrimmed.startsWith('<?xml') ||
      asciiTrimmed.startsWith('<error') ||
      asciiTrimmed.startsWith('{') ||
      asciiTrimmed.startsWith('[')
    ) {
      return { valid: false, ext: '', mime: 'text/plain' };
    }
    // JPEG
    if (headBuf[0] === 0xff && headBuf[1] === 0xd8 && headBuf[2] === 0xff) {
      return { valid: true, ext: '.jpg', mime: 'image/jpeg' };
    }
    // PNG
    if (headBuf[0] === 0x89 && headBuf[1] === 0x50 && headBuf[2] === 0x4e && headBuf[3] === 0x47) {
      return { valid: true, ext: '.png', mime: 'image/png' };
    }
    // WEBP
    if (
      headBuf.length >= 12 &&
      String.fromCharCode(...Array.from(headBuf.slice(0, 4))) === 'RIFF' &&
      String.fromCharCode(...Array.from(headBuf.slice(8, 12))) === 'WEBP'
    ) {
      return { valid: true, ext: '.webp', mime: 'image/webp' };
    }
    // GIF
    if (String.fromCharCode(...Array.from(headBuf.slice(0, 4))) === 'GIF8') {
      return { valid: true, ext: '.gif', mime: 'image/gif' };
    }
    // MP4 / MOV / M4V (ISO BMFF: ftyp, moov, mdat, free, wide, skip at offset 4)
    if (headBuf.length >= 12) {
      const boxType = String.fromCharCode(...Array.from(headBuf.slice(4, 8)));
      if (boxType === 'ftyp') {
        const brand = String.fromCharCode(...Array.from(headBuf.slice(8, 12))).toLowerCase();
        if (brand.startsWith('qt')) {
          return { valid: true, ext: '.mov', mime: 'video/quicktime' };
        }
        return { valid: true, ext: '.mp4', mime: 'video/mp4' };
      }
      if (['moov', 'mdat', 'free', 'wide', 'skip'].includes(boxType)) {
        return { valid: true, ext: '.mp4', mime: 'video/mp4' };
      }
    }
    // WebM / Matroska
    if (headBuf[0] === 0x1a && headBuf[1] === 0x45 && headBuf[2] === 0xdf && headBuf[3] === 0xa3) {
      return { valid: true, ext: '.webm', mime: 'video/webm' };
    }
    // OGG / OGV
    if (String.fromCharCode(...Array.from(headBuf.slice(0, 4))) === 'OggS') {
      return { valid: true, ext: '.ogv', mime: 'video/ogg' };
    }
    // AVI
    if (
      headBuf.length >= 12 &&
      String.fromCharCode(...Array.from(headBuf.slice(0, 4))) === 'RIFF' &&
      String.fromCharCode(...Array.from(headBuf.slice(8, 12))) === 'AVI '
    ) {
      return { valid: true, ext: '.avi', mime: 'video/x-msvideo' };
    }

    // Reject printable-ASCII plain text error responses masquerading as binary media
    const isPlainAsciiText = Array.from(headBuf.slice(0, 32)).every(
      (b) => (b >= 0x20 && b <= 0x7e) || b === 0x09 || b === 0x0a || b === 0x0d
    );
    if (isPlainAsciiText) {
      return { valid: false, ext: '', mime: 'text/plain' };
    }
  } catch {}

  const fallbackExt =
    typeLower.includes('png')
      ? '.png'
      : typeLower.includes('webp')
      ? '.webp'
      : typeLower.includes('webm')
      ? '.webm'
      : typeLower.includes('quicktime') || typeLower.includes('mov')
      ? '.mov'
      : typeLower.includes('ogg')
      ? '.ogv'
      : kind === 'video'
      ? '.mp4'
      : '.jpg';
  const fallbackMime =
    typeLower && typeLower !== 'application/octet-stream'
      ? typeLower.split(';')[0].trim()
      : kind === 'video'
      ? 'video/mp4'
      : 'image/jpeg';
  return { valid: true, ext: fallbackExt, mime: fallbackMime };
}

function replaceExt(baseFilename: string, ext: string): string {
  const clean = (baseFilename || 'latshin-media').replace(/[\\/:*?"<>|]/g, '_');
  const dotIdx = clean.lastIndexOf('.');
  const stem = dotIdx > 0 ? clean.slice(0, dotIdx) : clean;
  return `${stem}${ext}`;
}

export async function downloadMediaSafely(params: {
  id?: string;
  mediaType: 'image' | 'video';
  url?: string;
  remoteUrl?: string;
  tempFilename?: string;
  savedPath?: string;
  filename?: string;
}): Promise<{ success: boolean; filename?: string; error?: string; savedToGallery?: boolean }> {
  const kind = params.mediaType;
  let blob: Blob | null = null;

  // 1. Check client-side IndexedDB temporary Blob cache first
  if (params.id) {
    const cachedBlob = await getCachedMediaBlob(params.id);
    if (cachedBlob) {
      const check = await detectBlobExtensionAndValidity(cachedBlob, kind);
      if (check.valid) {
        blob = cachedBlob;
      }
    }
  }

  // 2. Otherwise fetch it directly (public Supabase Storage URL, https URL or data: URL)
  let serverFilenameHeader = '';
  let detectedExtHeader = '';
  const sourceUrl = params.url || params.remoteUrl || '';
  if (!blob && sourceUrl) {
    try {
      const res = await fetch(sourceUrl);
      if (res.ok) blob = await res.blob();
    } catch {
      // fall through: on the phone we can still hand the URL to the gallery saver below
    }
  }

  if (!blob) {
    if (isNativeApp() && /^https:\/\//i.test(sourceUrl)) {
      try {
        const name = params.filename || `latshin-${kind}-${Date.now()}`;
        await saveToGallery(kind, sourceUrl, name);
        return { success: true, filename: name, savedToGallery: true };
      } catch (err: any) {
        return { success: false, error: err?.message || 'Could not save to the gallery' };
      }
    }
    return { success: false, error: 'Media binary data could not be retrieved.' };
  }

  const check = await detectBlobExtensionAndValidity(blob, kind);
  if (!check.valid) {
    return {
      success: false,
      error: 'Downloaded data is not a valid image or video file.',
    };
  }

  // Ensure correct MIME type on Blob
  const typedBlob = blob.type === check.mime ? blob : new Blob([blob], { type: check.mime });

  // Cache validated Blob in IndexedDB for instant offline/re-download availability
  if (params.id) {
    cacheMediaBlob(params.id, typedBlob).catch(() => {});
  }

  const trueExt = detectedExtHeader || check.ext;
  const rawName = params.filename || serverFilenameHeader || params.tempFilename || `latshin-${kind}-${Date.now()}${trueExt}`;
  const finalFilename = replaceExt(rawName, trueExt);

  // On the phone: save into the gallery ("Latshin AI" album)
  if (isNativeApp()) {
    try {
      await saveToGallery(kind, typedBlob, finalFilename);
      return { success: true, filename: finalFilename, savedToGallery: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Could not save to the gallery' };
    }
  }

  const objectUrl = URL.createObjectURL(typedBlob);
  try {
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = finalFilename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } finally {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 30000);
  }

  return { success: true, filename: finalFilename };
}

// ---------------------------------------------------------------------------
// Backend: Vercel Functions in web-admin/api (keys live in Supabase, never in the browser)
// ---------------------------------------------------------------------------
const ADMIN_TOKEN_STORAGE = 'latshin_admin_session';

export function backendUrl(path: string): string {
  const base = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  return base ? `${base}${path}` : path;
}

export function getAdminToken(): string | null {
  try {
    const raw = window.sessionStorage.getItem(ADMIN_TOKEN_STORAGE);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.token !== 'string' || Number(parsed?.expiresAt) < Date.now()) return null;
    return parsed.token;
  } catch {
    return null;
  }
}

export function clearAdminSession(): void {
  try {
    window.sessionStorage.removeItem(ADMIN_TOKEN_STORAGE);
  } catch {}
}

function adminHeaders(json = true): Record<string, string> {
  const headers: Record<string, string> = {};
  if (json) headers['Content-Type'] = 'application/json';
  const token = getAdminToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

/** Exchanges a security code for a server-signed admin session. */
export async function adminLogin(code: string): Promise<{
  success: boolean;
  role?: 'super_admin' | 'staff_member';
  message?: string;
}> {
  try {
    const res = await fetch(backendUrl('/api/admin/login'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.success && data.token) {
      try {
        window.sessionStorage.setItem(
          ADMIN_TOKEN_STORAGE,
          JSON.stringify({ token: data.token, role: data.role, expiresAt: data.expiresAt })
        );
      } catch {}
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('latshin:admin-session', { detail: { role: data.role } }));
      }
      return { success: true, role: data.role };
    }
    return { success: false, message: data?.message || `Sign-in failed (HTTP ${res.status})` };
  } catch (err: any) {
    return { success: false, message: err?.message || 'Could not reach the server' };
  }
}

export async function getHiggsfieldStatus(): Promise<HiggsfieldStatusResponse> {
  try {
    const res = await fetch(backendUrl('/api/status'));
    if (res.ok) {
      const data = await res.json();
      return { ...data, models: HIGGSFIELD_MODELS };
    }
  } catch {}
  return {
    configured: false,
    supabaseConnected: false,
    models: HIGGSFIELD_MODELS,
  };
}

export async function fetchAdminVault(): Promise<{
  supabaseConnected: boolean;
  higgsfield: { configured: boolean; preview?: string };
  openRouterKeys: ApiKey[];
  featureFlags: FeatureFlag[];
  mediaModels?: { image_model: string; video_model: string; avatar_model: string };
  systemPrompt?: string | null;
} | null> {
  if (!getAdminToken()) return null;
  try {
    const res = await fetch(backendUrl('/api/admin/vault'), { headers: adminHeaders(false) });
    if (res.status === 401) clearAdminSession();
    if (res.ok) {
      return await res.json();
    }
  } catch {}
  return null;
}

/**
 * Adds or updates an OpenRouter key in Supabase. The server verifies new keys with
 * OpenRouter before saving. Pass an empty raw_key with an id to update only
 * label / priority / status.
 */
export async function saveOpenRouterKeyToVault(key: Partial<ApiKey> & { raw_key: string }): Promise<{
  success: boolean;
  savedToSupabase?: boolean;
  key?: ApiKey;
  message?: string;
}> {
  try {
    const res = await fetch(backendUrl('/api/admin/openrouter-keys'), {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify(key),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.success) {
      emitConfigUpdatedEvent({ configured: true });
      return data;
    }
    return { success: false, message: data?.message || 'Failed to save OpenRouter key' };
  } catch (err: any) {
    return { success: false, message: err?.message || 'Failed to save OpenRouter key' };
  }
}

export async function deleteOpenRouterKeyFromVault(id: string): Promise<boolean> {
  try {
    const res = await fetch(backendUrl(`/api/admin/openrouter-keys?id=${encodeURIComponent(id)}`), {
      method: 'DELETE',
      headers: adminHeaders(false),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function saveFeatureFlagsToVault(
  payload: { key: string; is_enabled: boolean } | { flags: FeatureFlag[] }
): Promise<{ success: boolean; savedToSupabase?: boolean; featureFlags?: FeatureFlag[]; message?: string }> {
  return saveAdminSettings(payload);
}

/** Saves feature flags, OpenRouter media model ids and/or the server system prompt. */
export async function saveAdminSettings(payload: {
  key?: string;
  is_enabled?: boolean;
  flags?: FeatureFlag[];
  mediaModels?: Partial<{ image_model: string; video_model: string; avatar_model: string }>;
  systemPrompt?: string;
}): Promise<{ success: boolean; savedToSupabase?: boolean; featureFlags?: FeatureFlag[]; message?: string }> {
  try {
    const res = await fetch(backendUrl('/api/admin/settings'), {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.success) {
      emitConfigUpdatedEvent({ featureFlags: data.featureFlags });
      return data;
    }
    return { success: false, message: data?.message || `Failed to save settings (HTTP ${res.status})` };
  } catch (err: any) {
    return { success: false, message: err?.message || 'Failed to save settings' };
  }
}
