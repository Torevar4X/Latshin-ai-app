import express from 'express';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

// Load environment variables from .env.local first, fallback to .env
dotenv.config({ path: '.env.local' });
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const LOCAL_VAULT_PATH = path.resolve(__dirname, '.latshin-vault.json');
const STORAGE_ROOT_DIR = path.resolve(__dirname, 'storage');
const TEMP_MEDIA_DIR = path.resolve(STORAGE_ROOT_DIR, 'temp');
const SAVED_MEDIA_DIR = path.resolve(STORAGE_ROOT_DIR, 'saved');

function ensureMediaStorageDirs(): void {
  try {
    fs.mkdirSync(TEMP_MEDIA_DIR, { recursive: true });
    fs.mkdirSync(path.resolve(SAVED_MEDIA_DIR, 'images'), { recursive: true });
    fs.mkdirSync(path.resolve(SAVED_MEDIA_DIR, 'videos'), { recursive: true });
  } catch (err) {
    console.warn('[MediaStorage] Could not create storage directories:', err);
  }
}

function getMimeTypeForFilename(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.mp4' || ext === '.m4v') return 'video/mp4';
  if (ext === '.webm') return 'video/webm';
  if (ext === '.mov' || ext === '.qt') return 'video/quicktime';
  if (ext === '.ogv' || ext === '.ogg') return 'video/ogg';
  if (ext === '.avi') return 'video/x-msvideo';
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  if (ext === '.mp3') return 'audio/mpeg';
  if (ext === '.wav') return 'audio/wav';
  if (ext === '.m4a' || ext === '.aac') return 'audio/mp4';
  if (ext === '.flac') return 'audio/flac';
  return 'application/octet-stream';
}

function detectMediaFormatFromBuffer(
  buf: Buffer,
  expectedKind?: 'image' | 'video'
): {
  ext?: string;
  mime?: string;
  mediaKind?: 'image' | 'video';
  isTextOrHtml?: boolean;
} {
  if (!buf || buf.length < 4) return { isTextOrHtml: true };

  // Detect HTML, XML, or JSON error responses masquerading as media files
  const headText = buf.slice(0, Math.min(buf.length, 256)).toString('utf8').trimStart().toLowerCase();
  if (
    headText.startsWith('<!doctype') ||
    headText.startsWith('<html') ||
    headText.startsWith('<head') ||
    headText.startsWith('<?xml') ||
    headText.startsWith('<error') ||
    headText.startsWith('{') ||
    headText.startsWith('[')
  ) {
    return { isTextOrHtml: true };
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: '.jpg', mime: 'image/jpeg', mediaKind: 'image' };
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: '.png', mime: 'image/png', mediaKind: 'image' };
  }
  // WEBP: RIFF....WEBP
  if (
    buf.length >= 12 &&
    buf.slice(0, 4).toString('ascii') === 'RIFF' &&
    buf.slice(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: '.webp', mime: 'image/webp', mediaKind: 'image' };
  }
  // GIF: GIF8
  if (buf.slice(0, 4).toString('ascii') === 'GIF8') {
    return { ext: '.gif', mime: 'image/gif', mediaKind: 'image' };
  }
  // MP4 / MOV / M4V: ISO BMFF boxes (ftyp, moov, mdat, free, wide, skip)
  if (buf.length >= 12) {
    const boxType = buf.slice(4, 8).toString('ascii');
    if (boxType === 'ftyp') {
      const brand = buf.slice(8, 12).toString('ascii').toLowerCase();
      if (brand.startsWith('qt')) {
        return { ext: '.mov', mime: 'video/quicktime', mediaKind: 'video' };
      }
      return { ext: '.mp4', mime: 'video/mp4', mediaKind: 'video' };
    }
    if (['moov', 'mdat', 'free', 'wide', 'skip'].includes(boxType)) {
      return { ext: '.mp4', mime: 'video/mp4', mediaKind: 'video' };
    }
  }
  // WebM / Matroska: 1A 45 DF A3
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return { ext: '.webm', mime: 'video/webm', mediaKind: 'video' };
  }
  // OGG / OGV: OggS
  if (buf.slice(0, 4).toString('ascii') === 'OggS') {
    return { ext: '.ogv', mime: 'video/ogg', mediaKind: 'video' };
  }
  // AVI: RIFF....AVI 
  if (
    buf.length >= 12 &&
    buf.slice(0, 4).toString('ascii') === 'RIFF' &&
    buf.slice(8, 12).toString('ascii') === 'AVI '
  ) {
    return { ext: '.avi', mime: 'video/x-msvideo', mediaKind: 'video' };
  }

  // Reject printable ASCII plain-text error bodies ("Access Denied", "Not Found", etc.)
  const sampleLen = Math.min(buf.length, 64);
  let allPrintable = sampleLen > 0;
  for (let i = 0; i < sampleLen; i++) {
    const b = buf[i];
    if (!((b >= 0x20 && b <= 0x7e) || b === 0x09 || b === 0x0a || b === 0x0d)) {
      allPrintable = false;
      break;
    }
  }
  if (allPrintable) {
    return { isTextOrHtml: true };
  }

  // For video targets, unknown unrecognized bytes without a video container header are treated as invalid
  if (expectedKind === 'video') {
    return { isTextOrHtml: true };
  }

  return {};
}

function normalizeFilenameWithDetectedExt(rawFilename: string, detectedExt: string | undefined, fallbackKind: 'image' | 'video'): string {
  const defaultExt = detectedExt || (fallbackKind === 'video' ? '.mp4' : '.png');
  const parsed = path.parse(rawFilename || `latshin-${fallbackKind}-${Date.now()}${defaultExt}`);
  const safeBase = (parsed.name || `latshin-${fallbackKind}-${Date.now()}`).replace(/[^a-zA-Z0-9._\-\u0600-\u06FF]/g, '_');
  if (detectedExt) {
    return `${safeBase}${detectedExt}`;
  }
  const existingExt = parsed.ext.toLowerCase();
  if (existingExt) {
    return `${safeBase}${existingExt}`;
  }
  return `${safeBase}${defaultExt}`;
}

function inferExtensionFromUrlAndType(url: string, contentType: string | null, kind: 'image' | 'video'): string {
  const ct = (contentType || '').toLowerCase();
  if (ct.includes('video/webm')) return '.webm';
  if (ct.includes('video/quicktime')) return '.mov';
  if (ct.includes('video/mp4')) return '.mp4';
  if (ct.includes('image/png')) return '.png';
  if (ct.includes('image/jpeg') || ct.includes('image/jpg')) return '.jpg';
  if (ct.includes('image/webp')) return '.webp';
  if (ct.includes('image/gif')) return '.gif';
  try {
    const pathname = new URL(url).pathname;
    const ext = path.extname(pathname).toLowerCase();
    if (['.mp4', '.webm', '.mov', '.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext)) {
      return ext;
    }
  } catch {}
  return kind === 'video' ? '.mp4' : '.png';
}

async function resolveMediaSourceBuffer(opts: {
  tempFilename?: string;
  savedPath?: string;
  remoteUrl?: string;
}): Promise<{ buffer: Buffer; sourceFilename?: string } | null> {
  // 1. Check validated savedPath first if provided
  if (opts.savedPath && typeof opts.savedPath === 'string') {
    const trimmedSaved = opts.savedPath.trim();
    if (trimmedSaved) {
      const candidateAbs = path.isAbsolute(trimmedSaved)
        ? path.resolve(trimmedSaved)
        : path.resolve(__dirname, trimmedSaved);
      if (isReadableSavedPath(candidateAbs) && fs.existsSync(candidateAbs) && fs.statSync(candidateAbs).isFile()) {
        return { buffer: fs.readFileSync(candidateAbs), sourceFilename: path.basename(candidateAbs) };
      }
    }
  }

  // 2. Check tempFilename in TEMP_MEDIA_DIR
  if (opts.tempFilename && typeof opts.tempFilename === 'string') {
    const cleanTemp = path.basename(opts.tempFilename);
    const tempCandidate = path.join(TEMP_MEDIA_DIR, cleanTemp);
    if (fs.existsSync(tempCandidate) && fs.statSync(tempCandidate).isFile()) {
      return { buffer: fs.readFileSync(tempCandidate), sourceFilename: cleanTemp };
    }
  }

  // 3. Fallback: resolve from URL (/api/media/temp/..., /api/media/saved-file?path=..., data:, remote HTTP(S), or local static asset)
  if (opts.remoteUrl && typeof opts.remoteUrl === 'string') {
    const trimmedUrl = opts.remoteUrl.trim();
    if (!trimmedUrl) return null;

    if (trimmedUrl.startsWith('/api/media/temp/')) {
      const urlTempName = path.basename(decodeURIComponent(trimmedUrl.split('?')[0].replace('/api/media/temp/', '')));
      const tempCandidate = path.join(TEMP_MEDIA_DIR, urlTempName);
      if (fs.existsSync(tempCandidate) && fs.statSync(tempCandidate).isFile()) {
        return { buffer: fs.readFileSync(tempCandidate), sourceFilename: urlTempName };
      }
    } else if (trimmedUrl.startsWith('/api/media/saved-file')) {
      try {
        const parsed = new URL(trimmedUrl, 'http://localhost');
        const p = parsed.searchParams.get('path') || '';
        if (p) {
          const candidateAbs = path.isAbsolute(p) ? path.resolve(p) : path.resolve(__dirname, p);
          if (isReadableSavedPath(candidateAbs) && fs.existsSync(candidateAbs) && fs.statSync(candidateAbs).isFile()) {
            return { buffer: fs.readFileSync(candidateAbs), sourceFilename: path.basename(candidateAbs) };
          }
        }
      } catch {}
    } else if (trimmedUrl.startsWith('data:')) {
      const match = trimmedUrl.match(/^data:[^;]+;base64,(.+)$/);
      if (match?.[1]) {
        return { buffer: Buffer.from(match[1], 'base64') };
      }
    } else if (/^https?:\/\//i.test(trimmedUrl)) {
      const upstream = await fetch(trimmedUrl, {
        redirect: 'follow',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; LatshinMediaFetcher/1.0)',
          Accept: 'image/*,video/*,*/*;q=0.8',
        },
      });
      if (upstream.ok) {
        const ct = (upstream.headers.get('content-type') || '').toLowerCase();
        if (
          ct.includes('text/html') ||
          ct.includes('application/json') ||
          ct.includes('application/xml') ||
          ct.includes('text/xml') ||
          ct.includes('text/plain')
        ) {
          console.warn(`[MediaStorage] Upstream returned non-media content-type (${ct}) for ${trimmedUrl}`);
          return null;
        }
        const buf = Buffer.from(await upstream.arrayBuffer());
        let srcName: string | undefined;
        try {
          srcName = path.basename(new URL(trimmedUrl).pathname);
        } catch {}
        return { buffer: buf, sourceFilename: srcName };
      }
    } else {
      const relAsset = trimmedUrl.split('?')[0].replace(/^\/+/, '');
      const candidates = [
        path.resolve(__dirname, relAsset),
        path.resolve(__dirname, 'public', relAsset),
        path.resolve(__dirname, 'dist', relAsset),
      ];
      for (const cand of candidates) {
        if (cand.startsWith(__dirname + path.sep) && fs.existsSync(cand) && fs.statSync(cand).isFile()) {
          return { buffer: fs.readFileSync(cand), sourceFilename: path.basename(cand) };
        }
      }
    }
  }

  return null;
}

async function cacheRemoteMediaToTemp(
  remoteUrl: string,
  kind: 'image' | 'video',
  fetchHeaders?: Record<string, string>
): Promise<{
  tempFilename: string;
  tempPath: string;
  localTempUrl: string;
  sizeBytes: number;
  mimeType: string;
} | null> {
  if (!remoteUrl || typeof remoteUrl !== 'string') return null;
  try {
    ensureMediaStorageDirs();
    const response = await fetch(remoteUrl, {
      redirect: 'follow',
      headers: fetchHeaders || undefined,
    });
    if (!response.ok) {
      console.warn(`[MediaStorage] Failed to fetch remote ${kind} (${response.status}): ${remoteUrl}`);
      return null;
    }
    const ct = (response.headers.get('content-type') || '').toLowerCase();
    if (
      ct.includes('text/html') ||
      ct.includes('application/json') ||
      ct.includes('application/xml') ||
      ct.includes('text/xml') ||
      ct.includes('text/plain')
    ) {
      console.warn(`[MediaStorage] Upstream returned non-media content-type (${ct}) for ${remoteUrl}`);
      return null;
    }
    const arrayBuf = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    const detected = detectMediaFormatFromBuffer(buffer, kind);
    if (detected.isTextOrHtml || buffer.length < 64) {
      console.warn(`[MediaStorage] Remote ${kind} payload appears invalid or HTML/error (${buffer.length} bytes): ${remoteUrl}`);
      return null;
    }
    const ext = detected.ext || inferExtensionFromUrlAndType(remoteUrl, response.headers.get('content-type'), kind);
    const tempFilename = `or-${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
    const tempAbsPath = path.join(TEMP_MEDIA_DIR, tempFilename);
    fs.writeFileSync(tempAbsPath, buffer);
    const relativeTempPath = path.relative(__dirname, tempAbsPath).replace(/\\/g, '/');
    const mimeType = detected.mime || getMimeTypeForFilename(tempFilename);
    console.log(`[MediaStorage] Cached ${kind} temporarily to ${relativeTempPath} (${buffer.length} bytes, ${mimeType})`);
    return {
      tempFilename,
      tempPath: relativeTempPath,
      localTempUrl: `/api/media/temp/${encodeURIComponent(tempFilename)}`,
      sizeBytes: buffer.length,
      mimeType,
    };
  } catch (err: any) {
    console.warn(`[MediaStorage] Could not cache remote ${kind} to temp file:`, err?.message || err);
    return null;
  }
}

function saveBase64MediaToTemp(
  b64Json: string,
  kind: 'image' | 'video'
): {
  tempFilename: string;
  tempPath: string;
  localTempUrl: string;
  sizeBytes: number;
  mimeType: string;
} | null {
  try {
    ensureMediaStorageDirs();
    const cleaned = b64Json.replace(/^data:[^;]+;base64,/i, '').trim();
    const buffer = Buffer.from(cleaned, 'base64');
    if (buffer.length < 64) return null;
    const detected = detectMediaFormatFromBuffer(buffer, kind);
    if (detected.isTextOrHtml) return null;
    const ext = detected.ext || (kind === 'video' ? '.mp4' : '.png');
    const tempFilename = `or-${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
    const tempAbsPath = path.join(TEMP_MEDIA_DIR, tempFilename);
    fs.writeFileSync(tempAbsPath, buffer);
    const relativeTempPath = path.relative(__dirname, tempAbsPath).replace(/\\/g, '/');
    const mimeType = detected.mime || getMimeTypeForFilename(tempFilename);
    return {
      tempFilename,
      tempPath: relativeTempPath,
      localTempUrl: `/api/media/temp/${encodeURIComponent(tempFilename)}`,
      sizeBytes: buffer.length,
      mimeType,
    };
  } catch (err: any) {
    console.warn(`[MediaStorage] Could not persist base64 ${kind}:`, err?.message || err);
    return null;
  }
}

function resolveReferenceMediaToOpenRouterUrl(
  rawRef: string,
  expectedKind: 'image' | 'audio'
): string | null {
  const trimmed = (rawRef || '').trim();
  if (!trimmed) return null;

  // Already a public HTTP(S) URL or data URI
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^data:(image|audio|application\/octet-stream)/i.test(trimmed)) return trimmed;

  let buffer: Buffer | null = null;
  let mimeType = expectedKind === 'audio' ? 'audio/mpeg' : 'image/png';

  if (trimmed.startsWith('/api/media/temp/')) {
    const cleanName = path.basename(decodeURIComponent(trimmed.split('?')[0].replace('/api/media/temp/', '')));
    const tempFile = path.join(TEMP_MEDIA_DIR, cleanName);
    if (fs.existsSync(tempFile) && fs.statSync(tempFile).isFile()) {
      buffer = fs.readFileSync(tempFile);
      const guessed = getMimeTypeForFilename(cleanName);
      if (guessed !== 'application/octet-stream') mimeType = guessed;
    }
  } else {
    const rel = trimmed.split('?')[0].replace(/^\/+/, '');
    const candidates = [
      path.resolve(__dirname, rel),
      path.resolve(__dirname, 'public', rel),
      path.resolve(__dirname, 'dist', rel),
    ];
    for (const cand of candidates) {
      if (cand.startsWith(__dirname + path.sep) && fs.existsSync(cand) && fs.statSync(cand).isFile()) {
        buffer = fs.readFileSync(cand);
        const guessed = getMimeTypeForFilename(cand);
        if (guessed !== 'application/octet-stream') mimeType = guessed;
        break;
      }
    }
  }

  if (!buffer || buffer.length === 0) return null;
  return `data:${mimeType};base64,${buffer.toString('base64')}`;
}

function readHeaderMagicBytes(filePath: string, len = 32): Buffer {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(len);
    const bytesRead = fs.readSync(fd, buf, 0, len, 0);
    return buf.slice(0, bytesRead);
  } finally {
    fs.closeSync(fd);
  }
}

function sendFileWithRangeSupport(
  req: express.Request,
  res: express.Response,
  filePath: string,
  forceDownload = false,
  requestedDownloadFilename?: string
) {
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    return res.status(404).json({ error: 'Media file not found' });
  }

  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const filename = path.basename(filePath);
  const headerBuf = readHeaderMagicBytes(filePath, 64);
  const detected = detectMediaFormatFromBuffer(headerBuf);
  if (detected.isTextOrHtml || fileSize === 0) {
    return res.status(422).json({ error: 'Media file is empty or corrupted' });
  }

  const mimeType = detected.mime || getMimeTypeForFilename(filename);
  const fallbackKind: 'image' | 'video' = mimeType.startsWith('video/') ? 'video' : 'image';
  const safeDownloadName = normalizeFilenameWithDetectedExt(
    requestedDownloadFilename || filename,
    detected.ext,
    fallbackKind
  );

  res.setHeader('Content-Type', mimeType);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (detected.ext) res.setHeader('X-Detected-Ext', detected.ext);
  res.setHeader('X-Detected-Mime', mimeType);
  res.setHeader('X-Download-Filename', safeDownloadName);

  if (forceDownload) {
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${safeDownloadName.replace(/"/g, '')}"; filename*=UTF-8''${encodeURIComponent(safeDownloadName)}`
    );
    // Always return the complete file (200 OK) when downloading, ignoring Range headers
    res.status(200);
    res.setHeader('Content-Length', String(fileSize));
    const stream = fs.createReadStream(filePath);
    return stream.pipe(res);
  }

  const range = req.headers.range;
  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
    if (Number.isNaN(start) || start >= fileSize || end >= fileSize || start > end) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`);
      return res.end();
    }
    const chunkSize = end - start + 1;
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
    res.setHeader('Content-Length', String(chunkSize));
    const stream = fs.createReadStream(filePath, { start, end });
    stream.pipe(res);
  } else {
    res.status(200);
    res.setHeader('Content-Length', String(fileSize));
    const stream = fs.createReadStream(filePath);
    stream.pipe(res);
  }
}

function resolveSafeSaveDestination(rawTargetDir: string | undefined, rawFilename: string | undefined, mediaType: 'image' | 'video'): {
  absDir: string;
  absFile: string;
  relativePath: string;
  filename: string;
} | { error: string } {
  const defaultRelDir = mediaType === 'video' ? 'storage/saved/videos' : 'storage/saved/images';
  const cleanedDir = (rawTargetDir || defaultRelDir).trim() || defaultRelDir;

  let resolvedDir: string;
  if (path.isAbsolute(cleanedDir)) {
    resolvedDir = path.resolve(cleanedDir);
  } else {
    resolvedDir = path.resolve(__dirname, cleanedDir);
  }

  const inWorkspace = resolvedDir === __dirname || resolvedDir.startsWith(__dirname + path.sep);
  const inTmp = resolvedDir === '/tmp' || resolvedDir.startsWith('/tmp' + path.sep);
  if (!inWorkspace && !inTmp) {
    return { error: 'Target folder must be inside the workspace directory or /tmp' };
  }

  const forbiddenPrefixes = [
    path.resolve(__dirname, 'src'),
    path.resolve(__dirname, 'node_modules'),
    path.resolve(__dirname, '.git'),
  ];
  if (forbiddenPrefixes.some((p) => resolvedDir === p || resolvedDir.startsWith(p + path.sep))) {
    return { error: 'Cannot save media inside source or system directories' };
  }

  const defaultExt = mediaType === 'video' ? '.mp4' : '.png';
  let cleanName = path.basename((rawFilename || `latshin-${mediaType}-${Date.now()}${defaultExt}`).trim());
  cleanName = cleanName.replace(/[^a-zA-Z0-9._\-\u0600-\u06FF]/g, '_');
  if (!cleanName || cleanName === '.' || cleanName === '..') {
    cleanName = `latshin-${mediaType}-${Date.now()}${defaultExt}`;
  }
  if (!path.extname(cleanName)) {
    cleanName += defaultExt;
  }

  const absFile = path.join(resolvedDir, cleanName);
  const rel = inWorkspace ? path.relative(__dirname, absFile).replace(/\\/g, '/') : absFile;
  return {
    absDir: resolvedDir,
    absFile,
    relativePath: rel,
    filename: cleanName,
  };
}

function isReadableSavedPath(candidateAbs: string): boolean {
  const inTmp = candidateAbs.startsWith('/tmp' + path.sep);
  if (inTmp) return true;
  if (!candidateAbs.startsWith(__dirname + path.sep)) return false;
  const forbidden = [
    path.resolve(__dirname, 'src'),
    path.resolve(__dirname, 'node_modules'),
    path.resolve(__dirname, '.git'),
  ];
  if (forbidden.some((p) => candidateAbs === p || candidateAbs.startsWith(p + path.sep))) {
    return false;
  }
  const base = path.basename(candidateAbs);
  if (base.startsWith('.env') || base.includes('.latshin-vault')) return false;
  return true;
}

interface StoredOpenRouterKey {
  id: string;
  provider: string;
  account_id: string;
  key_label: string;
  encrypted_key: string;
  raw_key: string;
  key_hint: string;
  priority: number;
  status: 'active' | 'rate_limited' | 'expired' | 'failing' | 'disabled';
  consecutive_failures: number;
  last_used_at?: string;
  last_error?: string;
  is_live?: boolean;
}

interface StoredFeatureFlag {
  key: string;
  is_enabled: boolean;
  description: string;
  updated_at: string;
}

interface LocalVaultData {
  higgsfieldCredentials: string | null;
  openRouterKeys: StoredOpenRouterKey[];
  featureFlags: Record<string, boolean>;
}

const DEFAULT_FLAG_META: Record<string, string> = {
  image_generation_enabled: 'Enables AI image generation module in mobile client (Phase 2)',
  video_reels_enabled: 'Enables AI video reels generation in mobile client (Phase 2)',
  maintenance_mode: 'Temporarily disables conversational chat requests for maintenance',
};

// OpenRouter Multimodal Media Models (Images, Video & Lip-Sync Avatar)
const HIGGSFIELD_CATALOG = {
  'x-ai/grok-imagine-image-2.0': {
    name: 'Grok Imagine 2.0',
    category: 'image',
    provider: 'OpenRouter / xAI',
    badge: 'TEXT2IMG + EDIT · 1K/2K',
    supportsImageEditing: true,
  },
  'alibaba/wan-3.0': {
    name: 'Wan 3.0',
    category: 'video',
    provider: 'OpenRouter / Alibaba',
    badge: 'VIDEO · TEXT & FRAMES',
    supportsImageToVideo: true,
  },
  'heygen/heygen-avatar-6': {
    name: 'Avatar',
    category: 'video',
    provider: 'OpenRouter / HeyGen Avatar 6',
    badge: 'AVATAR · PHOTO + AUDIO LIP-SYNC',
    supportsLipSync: true,
  },
};

const HIGGSFIELD_MODEL_ALIASES: Record<string, string> = {
  'marketing-studio/image': 'x-ai/grok-imagine-image-2.0',
  'xai/grok-imagine-image-2.0': 'x-ai/grok-imagine-image-2.0',
  'xai/grok-imagine-2.0': 'x-ai/grok-imagine-image-2.0',
  'xai/grok-imagine': 'x-ai/grok-imagine-image-2.0',
  'higgsfield-ai/soul/standard': 'x-ai/grok-imagine-image-2.0',
  'higgsfield-ai/soul/v2/standard': 'x-ai/grok-imagine-image-2.0',
  'higgsfield-ai/soul/reference': 'x-ai/grok-imagine-image-2.0',
  'kling-video/v2.6/pro/text-to-video': 'alibaba/wan-3.0',
  'kling-video/v2.6/pro/image-to-video': 'alibaba/wan-3.0',
  'kling-video/v2.5-turbo/pro/text-to-video': 'alibaba/wan-3.0',
  'minimax/hailuo-02/pro/text-to-video': 'alibaba/wan-3.0',
  'wan/v2.6/text-to-video': 'alibaba/wan-3.0',
  'lightricks/ltx-2.5-pro': 'alibaba/wan-3.0',
  'kuaishou/kling-2.6-pro': 'alibaba/wan-3.0',
  'xai/grok-imagine-video-1.5': 'alibaba/wan-3.0',
  'higgsfield/supercomputer': 'alibaba/wan-3.0',
  'avatar': 'heygen/heygen-avatar-6',
  'heygen-avatar-6': 'heygen/heygen-avatar-6',
  'heygen/avatar-6': 'heygen/heygen-avatar-6',
};

function readLocalVault(): LocalVaultData {
  try {
    if (fs.existsSync(LOCAL_VAULT_PATH)) {
      const raw = fs.readFileSync(LOCAL_VAULT_PATH, 'utf-8');
      const parsed = JSON.parse(raw);
      return {
        higgsfieldCredentials: parsed.higgsfieldCredentials || null,
        openRouterKeys: Array.isArray(parsed.openRouterKeys) ? parsed.openRouterKeys : [],
        featureFlags: parsed.featureFlags || {
          image_generation_enabled: true,
          video_reels_enabled: true,
          maintenance_mode: false,
        },
      };
    }
  } catch (err) {
    console.warn('[Vault] Failed to read local vault:', err);
  }
  return {
    higgsfieldCredentials: null,
    openRouterKeys: [],
    featureFlags: {
      image_generation_enabled: true,
      video_reels_enabled: true,
      maintenance_mode: false,
    },
  };
}

function writeLocalVault(data: LocalVaultData): void {
  try {
    fs.writeFileSync(LOCAL_VAULT_PATH, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[Vault] Failed to write local vault:', err);
  }
}

function createSupabaseAdmin(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL?.trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY)?.trim();
  if (!url || !key || url.includes('your-project-ref')) {
    return null;
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function normalizeHiggsfieldCredentials(creds?: string | null): string | null {
  if (!creds || typeof creds !== 'string') return null;
  let cleaned = creds.trim().replace(/^(Key|Bearer)\s+/i, '').trim();
  if (!cleaned || cleaned === 'your-key-id:your-key-secret' || cleaned === 'hf_key_id:hf_key_secret') {
    return null;
  }
  const parts = cleaned.split(':');
  if (parts.length !== 2) return null;
  const keyId = parts[0].trim();
  const keySecret = parts[1].trim();
  if (keyId.length < 4 || keySecret.length < 8) return null;
  return `${keyId}:${keySecret}`;
}

function maskHiggsfieldPreview(creds?: string | null): string | undefined {
  const normalized = normalizeHiggsfieldCredentials(creds);
  if (!normalized) return undefined;
  const [keyId] = normalized.split(':');
  return `${keyId.slice(0, 4)}...:***`;
}

function isValidCredentialValue(creds?: string | null): boolean {
  return Boolean(normalizeHiggsfieldCredentials(creds));
}

function applyHiggsfieldSdkConfig(_credentials: string) {
  // Media generation now routes directly through OpenRouter endpoints.
}

function isHiggsfieldStatusCode(err: any, statusCode: number): boolean {
  return (
    err?.statusCode === statusCode ||
    err?.response?.status === statusCode ||
    new RegExp(`\\b${statusCode}\\b`).test(err?.message || '')
  );
}

async function verifyHiggsfieldCredentialsOnline(credentials: string): Promise<{ valid: boolean; reason?: string }> {
  const normalized = normalizeHiggsfieldCredentials(credentials);
  if (!normalized) {
    return { valid: false, reason: 'Credentials must be formatted as KEY_ID:KEY_SECRET or provide an OpenRouter sk-or-... key.' };
  }
  return { valid: true };
}

async function startServer() {
  ensureMediaStorageDirs();
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '50mb' }));

  const supabase = createSupabaseAdmin();
  const localInitial = readLocalVault();

  // In-memory runtime vault cache hydrated from Supabase (or local fallback)
  let runtimeHiggsfieldCredentials: string | null = localInitial.higgsfieldCredentials;
  let runtimeOpenRouterKeys: StoredOpenRouterKey[] = localInitial.openRouterKeys;
  let runtimeFeatureFlags: Record<string, boolean> = {
    image_generation_enabled: true,
    video_reels_enabled: true,
    maintenance_mode: false,
    ...localInitial.featureFlags,
  };

  // Free OpenRouter models pool + Round-Robin & Rate-Limit Cooldown tracking
  const FALLBACK_FREE_MODEL_IDS = [
    'openrouter/free',
    'meta-llama/llama-3.3-70b-instruct:free',
    'deepseek/deepseek-r1:free',
    'google/gemini-2.0-flash-exp:free',
    'qwen/qwen-2.5-72b-instruct:free',
    'meta-llama/llama-3.1-8b-instruct:free',
    'mistralai/mistral-7b-instruct:free',
  ];
  const FALLBACK_VISION_MODEL_IDS = [
    'google/gemma-4-31b-it:free',
    'google/gemma-4-26b-a4b-it:free',
    'nvidia/nemotron-3.5-super-vl:free',
    'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
    'inclusionai/ling-3.2-flash:free',
  ];
  let runtimeFreeModels: Array<{
    id: string;
    display_name: string;
    context_length: number;
    fallback_rank: number;
    supports_vision?: boolean;
  }> = FALLBACK_FREE_MODEL_IDS.map((id, idx) => ({
    id,
    display_name: id,
    context_length: 32768,
    fallback_rank: idx + 1,
    supports_vision: id.includes('gemini-2') || FALLBACK_VISION_MODEL_IDS.includes(id),
  }));
  let lastFreeModelsSyncAt = 0;
  let roundRobinCursor = 0;
  const modelCooldownUntil = new Map<string, number>();

  const scoreOpenRouterModel = (id: string, name: string): number => {
    const lower = `${id} ${name}`.toLowerCase();
    if (lower.includes('deepseek-r1')) return 100;
    if (lower.includes('llama-3.3-70b')) return 95;
    if (lower.includes('gemini-2.0-flash')) return 90;
    if (lower.includes('qwen-2.5-72b')) return 88;
    if (lower.includes('deepseek-chat') || lower.includes('deepseek-v3')) return 85;
    if (lower.includes('llama-3.1-70b')) return 82;
    if (lower.includes('mistral-small') || lower.includes('gemma-2-27b')) return 80;
    if (lower.includes('llama-3.1-8b') || lower.includes('mistral-7b')) return 75;
    if (lower.includes('qwen')) return 70;
    return 50;
  };

  const loadFreeOpenRouterModelsFromRegistry = async (): Promise<void> => {
    try {
      const res = await fetch('https://openrouter.ai/api/v1/models', {
        headers: {
          'HTTP-Referer': process.env.APP_URL || 'http://localhost:3000',
          'X-Title': 'Latshin AI',
        },
      });
      if (!res.ok) return;
      const json: any = await res.json().catch(() => null);
      const rawList: any[] = Array.isArray(json?.data) ? json.data : [];
      const freeRaw = rawList.filter((m: any) => {
        const isFreeId = typeof m.id === 'string' && (m.id.endsWith(':free') || m.id === 'openrouter/free');
        const isZeroPrice =
          m.pricing &&
          (m.pricing.prompt === '0' || m.pricing.prompt === 0) &&
          (m.pricing.completion === '0' || m.pricing.completion === 0);
        return isFreeId || isZeroPrice;
      });
      if (freeRaw.length === 0) return;

      const sorted = [...freeRaw].sort(
        (a, b) => scoreOpenRouterModel(b.id, b.name || '') - scoreOpenRouterModel(a.id, a.name || '')
      );
      runtimeFreeModels = sorted.map((m, idx) => ({
        id: m.id,
        display_name: m.name || m.id,
        context_length: m.context_length || 32768,
        fallback_rank: idx + 1,
        supports_vision:
          Array.isArray(m.architecture?.input_modalities) &&
          m.architecture.input_modalities.includes('image'),
      }));
      lastFreeModelsSyncAt = Date.now();
      console.log(`[OpenRouter] Loaded ${runtimeFreeModels.length} free models on startup.`);

      if (supabase) {
        await supabase.from('providers').upsert({ id: 'openrouter', name: 'OpenRouter Chat AI', is_active: true }, { onConflict: 'id' });
        const modelRows = runtimeFreeModels.slice(0, 50).map((m, idx) => ({
          id: m.id,
          provider_id: 'openrouter',
          display_name: m.display_name,
          pricing_prompt: 0,
          pricing_completion: 0,
          is_free: true,
          is_enabled: true,
          is_default: idx === 0,
          fallback_rank: m.fallback_rank,
          context_length: m.context_length,
        }));
        await supabase.from('models').upsert(modelRows, { onConflict: 'id' });
      }
    } catch (err: any) {
      console.warn('[OpenRouter] Startup free-model sync skipped:', err?.message || err);
    }
  };

  const getActiveOpenRouterKeys = (clientKey?: string): string[] => {
    return [
      ...runtimeOpenRouterKeys
        .filter((k) => k.status === 'active' && k.raw_key?.trim())
        .sort((a, b) => a.priority - b.priority)
        .map((k) => k.raw_key.trim()),
      ...(process.env.OPENROUTER_API_KEY?.trim() ? [process.env.OPENROUTER_API_KEY.trim()] : []),
      ...(typeof clientKey === 'string' && clientKey.trim() ? [clientKey.trim()] : []),
    ].filter((key, idx, arr) => arr.indexOf(key) === idx);
  };

  const getEffectiveHiggsfieldCredentials = (): string | undefined => {
    const orKeys = getActiveOpenRouterKeys();
    if (orKeys.length > 0) return orKeys[0];
    const candidates = [
      runtimeHiggsfieldCredentials,
      process.env.HF_CREDENTIALS,
      process.env.HF_KEY,
    ];
    for (const c of candidates) {
      const normalized = normalizeHiggsfieldCredentials(c);
      if (normalized) return normalized;
    }
    return undefined;
  };

  const buildFeatureFlagsArray = (): StoredFeatureFlag[] => {
    const now = new Date().toISOString();
    return Object.keys(DEFAULT_FLAG_META).map((key) => ({
      key,
      is_enabled: Boolean(runtimeFeatureFlags[key]),
      description: DEFAULT_FLAG_META[key],
      updated_at: now,
    }));
  };

  const syncLocalCache = () => {
    writeLocalVault({
      higgsfieldCredentials: runtimeHiggsfieldCredentials,
      openRouterKeys: runtimeOpenRouterKeys,
      featureFlags: runtimeFeatureFlags,
    });
  };

  // Hydrate initial state from Supabase if configured
  const hydrateFromSupabase = async () => {
    if (!supabase) return;
    try {
      // 1. Load Higgsfield credentials from app_config first
      const { data: hfConfigRow } = await supabase
        .from('app_config')
        .select('value')
        .eq('key', 'higgsfield_api_credentials')
        .maybeSingle();

      const storedCreds = hfConfigRow?.value?.credentials;
      if (typeof storedCreds === 'string' && isValidCredentialValue(storedCreds)) {
        const cleanCreds = storedCreds.trim();
        runtimeHiggsfieldCredentials = cleanCreds;
        applyHiggsfieldSdkConfig(cleanCreds);
      } else {
        // Fallback: check api_keys for provider = 'higgsfield'
        const { data: hfKeyRow } = await supabase
          .from('api_keys')
          .select('encrypted_key')
          .eq('provider', 'higgsfield')
          .eq('status', 'active')
          .order('priority', { ascending: true })
          .limit(1)
          .maybeSingle();

        if (typeof hfKeyRow?.encrypted_key === 'string' && isValidCredentialValue(hfKeyRow.encrypted_key)) {
          const cleanCreds = hfKeyRow.encrypted_key.trim();
          runtimeHiggsfieldCredentials = cleanCreds;
          applyHiggsfieldSdkConfig(cleanCreds);
        }
      }

      // 2. Load OpenRouter keys from api_keys
      const { data: orKeys } = await supabase
        .from('api_keys')
        .select('*')
        .eq('provider', 'openrouter')
        .order('priority', { ascending: true });

      if (Array.isArray(orKeys) && orKeys.length > 0) {
        runtimeOpenRouterKeys = orKeys.map((row: any) => ({
          id: row.id,
          provider: row.provider,
          account_id: row.account_id,
          key_label: row.key_label,
          encrypted_key: row.encrypted_key,
          raw_key: row.encrypted_key,
          key_hint: row.key_hint,
          priority: row.priority,
          status: row.status,
          consecutive_failures: row.consecutive_failures || 0,
          last_used_at: row.last_used_at,
          last_error: row.last_error,
          is_live: true,
        }));
      }

      // 3. Load feature flags from feature_flags
      const { data: flagRows } = await supabase.from('feature_flags').select('*');
      if (Array.isArray(flagRows) && flagRows.length > 0) {
        for (const row of flagRows) {
          if (row.key in DEFAULT_FLAG_META) {
            runtimeFeatureFlags[row.key] = Boolean(row.is_enabled);
          }
        }
      }

      syncLocalCache();
      console.log('[Supabase Vault] Hydrated runtime keys & feature flags from Supabase.');
    } catch (err: any) {
      console.warn('[Supabase Vault] Hydration warning (using local state):', err?.message || err);
    }
  };

  await hydrateFromSupabase();
  await loadFreeOpenRouterModelsFromRegistry();
  setInterval(() => {
    void loadFreeOpenRouterModelsFromRegistry();
  }, 30 * 60 * 1000);

  const persistFeatureFlagsToSupabase = async (flags: Record<string, boolean>): Promise<boolean> => {
    if (!supabase) return false;
    try {
      const now = new Date().toISOString();
      const rows = Object.entries(flags).map(([key, is_enabled]) => ({
        key,
        is_enabled: Boolean(is_enabled),
        description: DEFAULT_FLAG_META[key] || '',
        updated_at: now,
      }));
      const { error } = await supabase.from('feature_flags').upsert(rows, { onConflict: 'key' });
      if (error) {
        console.warn('[Supabase] feature_flags upsert error:', error.message);
        return false;
      }
      return true;
    } catch (err: any) {
      console.warn('[Supabase] feature_flags upsert failed:', err?.message || err);
      return false;
    }
  };

  const ensureProviderRow = async (providerId: 'openrouter' | 'higgsfield'): Promise<void> => {
    if (!supabase) return;
    const name = providerId === 'higgsfield' ? 'Higgsfield Media AI' : 'OpenRouter Chat AI';
    await supabase.from('providers').upsert(
      { id: providerId, name, is_active: true },
      { onConflict: 'id' }
    );
  };

  const persistHiggsfieldToSupabase = async (credentials: string | null): Promise<boolean> => {
    if (!supabase) return false;
    try {
      const now = new Date().toISOString();
      await ensureProviderRow('higgsfield');

      if (credentials) {
        const preview = maskHiggsfieldPreview(credentials) || '***';
        const { error: cfgErr } = await supabase.from('app_config').upsert(
          {
            key: 'higgsfield_api_credentials',
            value: {
              credentials,
              configured: true,
              preview,
              updated_at: now,
            },
            is_public: false,
            description: 'Server-side Higgsfield API credentials',
            updated_at: now,
          },
          { onConflict: 'key' }
        );
        if (cfgErr) console.warn('[Supabase] app_config error:', cfgErr.message);

        // Upsert active Higgsfield record in api_keys
        const { data: existing } = await supabase
          .from('api_keys')
          .select('id')
          .eq('provider', 'higgsfield')
          .limit(1)
          .maybeSingle();

        if (existing?.id) {
          await supabase
            .from('api_keys')
            .update({
              encrypted_key: credentials,
              key_hint: preview,
              status: 'active',
              consecutive_failures: 0,
              last_used_at: now,
              updated_at: now,
            })
            .eq('id', existing.id);
        } else {
          await supabase.from('api_keys').insert({
            provider: 'higgsfield',
            account_id: 'higgsfield_media_cluster',
            key_label: 'Higgsfield Production Media Key',
            encrypted_key: credentials,
            key_hint: preview,
            priority: 1,
            status: 'active',
          });
        }
        return !cfgErr;
      } else {
        await supabase.from('app_config').upsert(
          {
            key: 'higgsfield_api_credentials',
            value: { configured: false, updated_at: now },
            is_public: false,
            description: 'Server-side Higgsfield API credentials',
            updated_at: now,
          },
          { onConflict: 'key' }
        );
        await supabase
          .from('api_keys')
          .update({ status: 'disabled', updated_at: now })
          .eq('provider', 'higgsfield');
        return true;
      }
    } catch (err: any) {
      console.warn('[Supabase] Higgsfield save failed:', err?.message || err);
      return false;
    }
  };

  // =========================================================================
  // OPENROUTER IMAGE GENERATION & EDITING (x-ai/grok-imagine-image-2.0)
  // =========================================================================
  app.get('/api/higgsfield/marketing-studio/presets', async (_req, res) => {
    return res.json({ total: 0, cursor: null, items: [] });
  });

  const handleOpenRouterGenerateImage = async (req: express.Request, res: express.Response) => {
    try {
      const {
        prompt,
        quality,
        resolution,
        aspect_ratio = 'auto',
        image_url,
        image_urls,
        instruction,
        clientKey,
      } = req.body;

      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        return res.status(400).json({ error: 'Prompt is required' });
      }

      const trimmedPrompt = prompt.trim();
      if (trimmedPrompt.length > 5000) {
        return res.status(400).json({
          status: 'failed',
          error: 'Prompt must be 5000 characters or fewer.',
        });
      }

      const activeKeys = getActiveOpenRouterKeys(clientKey);
      const isConfigured = activeKeys.length > 0;
      const isEnabled = Boolean(runtimeFeatureFlags.image_generation_enabled) && !runtimeFeatureFlags.maintenance_mode;

      if (!isConfigured || !isEnabled) {
        return res.status(503).json({
          status: 'unavailable',
          needs_credentials: !isConfigured,
          feature_disabled: !isEnabled,
          error: !isConfigured
            ? 'No OpenRouter API key configured. Add an OpenRouter key in Web Admin Console -> API Key Vault.'
            : 'Image generation is currently disabled in Web Admin Console.',
          notice: 'Image generation is not available right now.',
        });
      }

      const collectedRefs: string[] = [];
      if (Array.isArray(image_urls)) {
        for (const u of image_urls) {
          if (typeof u === 'string' && u.trim()) collectedRefs.push(u.trim());
        }
      }
      if (typeof image_url === 'string' && image_url.trim() && !collectedRefs.includes(image_url.trim())) {
        collectedRefs.push(image_url.trim());
      }

      const resolvedRefs: string[] = [];
      for (const rawRef of collectedRefs.slice(0, 5)) {
        const resolved = resolveReferenceMediaToOpenRouterUrl(rawRef, 'image');
        if (resolved) resolvedRefs.push(resolved);
      }

      if (collectedRefs.length > 0 && resolvedRefs.length === 0) {
        return res.status(400).json({
          status: 'failed',
          error: 'Could not read reference image for image editing.',
        });
      }

      const targetModel = 'x-ai/grok-imagine-image-2.0';
      const validRatios = [
        '1:1', '3:4', '4:3', '9:16', '16:9', '2:3', '3:2',
        '9:19.5', '19.5:9', '9:20', '20:9', '1:2', '2:1',
        'auto', '21:9', '5:2',
      ];
      const normalizedAspect = validRatios.includes(String(aspect_ratio)) ? String(aspect_ratio) : 'auto';
      const normalizedResolution =
        String(resolution || '').toLowerCase() === '2k' || String(resolution || '').toLowerCase() === '4k'
          ? '2K'
          : '1K';
      const normalizedQuality =
        quality === 'low' ? 'low' : quality === 'medium' ? 'medium' : 'auto';
      const finalPrompt =
        instruction && resolvedRefs.length > 0
          ? `${trimmedPrompt}. Edit instruction: ${String(instruction).trim()}`
          : trimmedPrompt;

      const orBody: Record<string, any> = {
        model: targetModel,
        prompt: finalPrompt,
        n: 1,
        aspect_ratio: normalizedAspect,
        resolution: normalizedResolution,
        quality: normalizedQuality,
      };
      if (resolvedRefs.length > 0) {
        orBody.input_references = resolvedRefs.map((url) => ({
          type: 'image_url',
          image_url: { url },
        }));
      }

      let lastError = 'OpenRouter image generation request failed';
      let lastStatus = 500;
      let resultData: any = null;

      for (const apiKey of activeKeys) {
        console.log(`[OpenRouter Image API] Calling ${targetModel} (${normalizedResolution}, ${normalizedQuality}, ${normalizedAspect})...`);
        try {
          const orRes = await fetch('https://openrouter.ai/api/v1/images', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${apiKey}`,
              'HTTP-Referer': process.env.APP_URL || 'http://localhost:3000',
              'X-Title': 'Latshin AI',
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(orBody),
          });

          const data: any = await orRes.json().catch(() => null);
          if (!orRes.ok) {
            lastStatus = orRes.status;
            lastError = data?.error?.message || data?.message || `OpenRouter image API error (HTTP ${orRes.status})`;
            if (orRes.status === 401 || orRes.status === 402 || orRes.status === 403) {
              continue;
            }
            break;
          }

          resultData = data;
          break;
        } catch (err: any) {
          lastError = err?.message || 'Network error calling OpenRouter Image API';
        }
      }

      if (!resultData) {
        return res.status(lastStatus === 401 || lastStatus === 402 ? 401 : 502).json({
          status: 'failed',
          needs_credentials: lastStatus === 401,
          error: lastError,
        });
      }

      const firstItem = resultData?.data?.[0] || resultData?.output?.[0];
      const remoteUrl = typeof firstItem?.url === 'string' ? firstItem.url : undefined;
      const b64Json = typeof firstItem?.b64_json === 'string' ? firstItem.b64_json : undefined;

      let cached: {
        tempFilename: string;
        tempPath: string;
        localTempUrl: string;
        sizeBytes: number;
        mimeType: string;
      } | null = null;

      if (b64Json) {
        cached = saveBase64MediaToTemp(b64Json, 'image');
      } else if (remoteUrl) {
        cached = await cacheRemoteMediaToTemp(remoteUrl, 'image');
      }

      const resolvedDisplayUrl = cached ? cached.localTempUrl : remoteUrl;
      if (!resolvedDisplayUrl) {
        return res.status(422).json({
          status: 'failed',
          error: 'OpenRouter returned no image URL or base64 payload.',
        });
      }

      const catalogMeta = HIGGSFIELD_CATALOG['x-ai/grok-imagine-image-2.0'];
      return res.json({
        status: 'completed',
        request_id: resultData?.id || `or-img-${Date.now()}`,
        image_url: resolvedDisplayUrl,
        remote_url: remoteUrl || resolvedDisplayUrl,
        temp_filename: cached?.tempFilename,
        temp_path: cached?.tempPath,
        mime_type: cached?.mimeType || 'image/png',
        model: catalogMeta.name,
        model_id: targetModel,
        prompt: trimmedPrompt,
        quality: normalizedQuality,
        resolution: normalizedResolution,
        aspectRatio: normalizedAspect,
        provider: catalogMeta.provider,
        isEdited: resolvedRefs.length > 0,
      });
    } catch (error: any) {
      console.error('[OpenRouter Image API Error]', error?.message || error);
      return res.status(500).json({
        status: 'failed',
        error: error?.message || 'Error generating image via OpenRouter',
      });
    }
  };

  app.post('/api/higgsfield/generate-image', handleOpenRouterGenerateImage);
  app.post('/api/openrouter/generate-image', handleOpenRouterGenerateImage);

  // =========================================================================
  // OPENROUTER VIDEO & AVATAR LIP-SYNC GENERATION
  // - alibaba/wan-3.0 (Text-to-Video & Frames-to-Video)
  // - heygen/heygen-avatar-6 ("Avatar": Photo + Audio Reference Lip-Sync)
  // =========================================================================
  const handleOpenRouterGenerateVideo = async (req: express.Request, res: express.Response) => {
    try {
      const {
        prompt,
        duration = 5,
        resolution = '1080p',
        aspect_ratio = '9:16',
        model = 'alibaba/wan-3.0',
        image_url,
        audio_url,
        clientKey,
      } = req.body;

      const normalizedRequested = HIGGSFIELD_MODEL_ALIASES[model] || model || 'alibaba/wan-3.0';
      const targetModel =
        normalizedRequested === 'heygen/heygen-avatar-6' ? 'heygen/heygen-avatar-6' : 'alibaba/wan-3.0';
      const isAvatarModel = targetModel === 'heygen/heygen-avatar-6';

      const trimmedPrompt = typeof prompt === 'string' ? prompt.trim() : '';
      if (!isAvatarModel && !trimmedPrompt) {
        return res.status(400).json({ error: 'Prompt is required for Wan 3.0 video generation.' });
      }

      const activeKeys = getActiveOpenRouterKeys(clientKey);
      const isConfigured = activeKeys.length > 0;
      const isEnabled = Boolean(runtimeFeatureFlags.video_reels_enabled) && !runtimeFeatureFlags.maintenance_mode;

      if (!isConfigured || !isEnabled) {
        return res.status(503).json({
          status: 'unavailable',
          needs_credentials: !isConfigured,
          feature_disabled: !isEnabled,
          error: !isConfigured
            ? 'No OpenRouter API key configured. Add an OpenRouter key in Web Admin Console -> API Key Vault.'
            : 'Video generation is currently disabled in Web Admin Console.',
          notice: 'Reels and video generation is not available right now.',
        });
      }

      const resolvedImageUrl =
        typeof image_url === 'string' && image_url.trim()
          ? resolveReferenceMediaToOpenRouterUrl(image_url.trim(), 'image')
          : null;
      const resolvedAudioUrl =
        typeof audio_url === 'string' && audio_url.trim()
          ? resolveReferenceMediaToOpenRouterUrl(audio_url.trim(), 'audio')
          : null;

      if (isAvatarModel) {
        if (!resolvedImageUrl) {
          return res.status(400).json({
            status: 'failed',
            error: 'Avatar (heygen/heygen-avatar-6) requires an uploaded character photo reference.',
          });
        }
        if (!resolvedAudioUrl) {
          return res.status(400).json({
            status: 'failed',
            error: 'Avatar (heygen/heygen-avatar-6) requires an uploaded spoken audio reference for lip-sync.',
          });
        }
      }

      const finalPrompt =
        trimmedPrompt ||
        'Natural expressive lip-sync speaking animation matching the character portrait and uploaded spoken audio.';

      // Build OpenRouter request payload matching verified model schemas
      let requestBody: Record<string, any>;
      let appliedDurationSec = Math.min(30, Math.max(2, Math.round(Number(duration) || 5)));
      let appliedAspectRatio: '16:9' | '9:16' | '1:1' = ['16:9', '9:16', '1:1'].includes(aspect_ratio)
        ? aspect_ratio
        : '9:16';
      let appliedResolution = '1080p';

      if (isAvatarModel) {
        // heygen/heygen-avatar-6: supported_resolutions=['1080p','2K'], generate_audio=false,
        // supported_aspect_ratios=null, supported_durations=null, supported_frame_images=null
        const avatarRes = String(resolution || '').toLowerCase() === '2k' ? '2K' : '1080p';
        appliedResolution = avatarRes;
        requestBody = {
          model: 'heygen/heygen-avatar-6',
          prompt: finalPrompt,
          resolution: avatarRes,
          input_references: [
            {
              type: 'image_url',
              image_url: { url: resolvedImageUrl! },
            },
            {
              type: 'audio_url',
              audio_url: { url: resolvedAudioUrl! },
            },
          ],
        };
      } else {
        // alibaba/wan-3.0: supported_resolutions=['480p','720p','1080p'], aspect_ratio=['16:9','4:3','1:1','3:4','9:16','21:9'], duration=2..30, generate_audio=true
        const wanRes = ['480p', '720p', '1080p'].includes(String(resolution)) ? String(resolution) : '1080p';
        const wanAspect = ['16:9', '4:3', '1:1', '3:4', '9:16', '21:9'].includes(String(aspect_ratio))
          ? String(aspect_ratio)
          : '9:16';
        appliedResolution = wanRes;
        if (wanAspect === '16:9' || wanAspect === '9:16' || wanAspect === '1:1') {
          appliedAspectRatio = wanAspect;
        }
        requestBody = {
          model: 'alibaba/wan-3.0',
          prompt: finalPrompt,
          resolution: wanRes,
          aspect_ratio: wanAspect,
          duration: appliedDurationSec,
          generate_audio: true,
        };
        if (resolvedImageUrl) {
          requestBody.frame_images = [
            {
              type: 'image_url',
              image_url: { url: resolvedImageUrl },
              frame_type: 'first_frame',
            },
          ];
        }
      }

      let activeApiKey = '';
      let createJson: any = null;
      let lastError = 'OpenRouter video generation request failed';
      let lastStatus = 500;

      for (const apiKey of activeKeys) {
        console.log(`[OpenRouter Video API] Submitting job to ${targetModel} (Avatar=${isAvatarModel}, refImg=${Boolean(resolvedImageUrl)}, refAudio=${Boolean(resolvedAudioUrl)})`);
        try {
          const submitRes = await fetch('https://openrouter.ai/api/v1/videos', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${apiKey}`,
              'HTTP-Referer': process.env.APP_URL || 'http://localhost:3000',
              'X-Title': 'Latshin AI',
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(requestBody),
          });
          const data: any = await submitRes.json().catch(() => null);
          if (!submitRes.ok) {
            lastStatus = submitRes.status;
            lastError = data?.error?.message || data?.message || `OpenRouter video submit error (HTTP ${submitRes.status})`;
            if (submitRes.status === 401 || submitRes.status === 402 || submitRes.status === 403) {
              continue;
            }
            break;
          }
          activeApiKey = apiKey;
          createJson = data;
          break;
        } catch (err: any) {
          lastError = err?.message || 'Network error calling OpenRouter Video API';
        }
      }

      if (!createJson || !activeApiKey) {
        return res.status(lastStatus === 401 || lastStatus === 402 ? 401 : 502).json({
          status: 'failed',
          needs_credentials: lastStatus === 401,
          error: lastError,
        });
      }

      const jobId = createJson.id || `or-vid-${Date.now()}`;
      let pollData: any = createJson;
      const rawPollingUrl: string =
        typeof createJson.polling_url === 'string' && createJson.polling_url.trim()
          ? createJson.polling_url.startsWith('http')
            ? createJson.polling_url
            : `https://openrouter.ai${createJson.polling_url.startsWith('/') ? '' : '/'}${createJson.polling_url}`
          : `https://openrouter.ai/api/v1/videos/${encodeURIComponent(jobId)}`;

      // Async poll loop until OpenRouter finishes rendering (up to ~5.5 mins)
      const maxPollAttempts = 66;
      for (let attempt = 0; attempt < maxPollAttempts; attempt++) {
        const statusLower = String(pollData?.status || '').toLowerCase();
        if (statusLower === 'completed' || statusLower === 'succeeded') {
          break;
        }
        if (statusLower === 'failed' || statusLower === 'cancelled' || statusLower === 'expired') {
          return res.status(422).json({
            status: 'failed',
            request_id: jobId,
            error: pollData?.error?.message || pollData?.error || `Video generation ${statusLower} on OpenRouter`,
          });
        }

        await new Promise((resolve) => setTimeout(resolve, 5000));
        try {
          const pollRes = await fetch(rawPollingUrl, {
            headers: {
              Authorization: `Bearer ${activeApiKey}`,
              'HTTP-Referer': process.env.APP_URL || 'http://localhost:3000',
              'X-Title': 'Latshin AI',
            },
          });
          if (pollRes.ok) {
            pollData = await pollRes.json().catch(() => pollData);
          }
        } catch (pollErr: any) {
          console.warn(`[OpenRouter Video API] Poll retry (${attempt + 1}/${maxPollAttempts}):`, pollErr?.message || pollErr);
        }
      }

      const finalStatusLower = String(pollData?.status || '').toLowerCase();
      if (finalStatusLower !== 'completed' && finalStatusLower !== 'succeeded') {
        return res.status(504).json({
          status: 'failed',
          request_id: jobId,
          error: `Timed out waiting for OpenRouter video job ${jobId} (status: ${pollData?.status || 'pending'})`,
        });
      }

      const signedUrl = Array.isArray(pollData?.urls) ? pollData.urls[0] : undefined;
      const unsignedOrContentUrl =
        (Array.isArray(pollData?.unsigned_urls) ? pollData.unsigned_urls[0] : undefined) ||
        `https://openrouter.ai/api/v1/videos/${encodeURIComponent(jobId)}/content?index=0`;

      const targetDownloadUrl = signedUrl || unsignedOrContentUrl;
      const downloadHeaders = signedUrl ? undefined : { Authorization: `Bearer ${activeApiKey}` };

      const cached = await cacheRemoteMediaToTemp(targetDownloadUrl, 'video', downloadHeaders);
      if (!cached && !signedUrl) {
        return res.status(422).json({
          status: 'failed',
          request_id: jobId,
          error: 'Could not download rendered video stream from OpenRouter content endpoint.',
        });
      }

      const modelMeta = HIGGSFIELD_CATALOG[targetModel as keyof typeof HIGGSFIELD_CATALOG];
      return res.json({
        status: 'completed',
        request_id: jobId,
        video_url: cached ? cached.localTempUrl : signedUrl,
        remote_url: signedUrl || targetDownloadUrl,
        temp_filename: cached?.tempFilename,
        temp_path: cached?.tempPath,
        mime_type: cached?.mimeType || 'video/mp4',
        thumbnail: resolvedImageUrl || '',
        model: modelMeta.name,
        model_id: targetModel,
        prompt: finalPrompt,
        duration: `0:${appliedDurationSec < 10 ? '0' : ''}${appliedDurationSec}`,
        durationSec: appliedDurationSec,
        aspectRatio: appliedAspectRatio,
        resolution: appliedResolution,
        provider: modelMeta.provider,
      });
    } catch (error: any) {
      console.error('[OpenRouter Video API Error]', error?.message || error);
      return res.status(500).json({
        status: 'failed',
        error: error?.message || 'Internal server error while generating video via OpenRouter',
      });
    }
  };

  app.post('/api/higgsfield/generate-video', handleOpenRouterGenerateVideo);
  app.post('/api/openrouter/generate-video', handleOpenRouterGenerateVideo);

  // =========================================================================
  // TEMPORARY MEDIA CACHE & EXPLICIT SAVE-TO-PATH FILE ENDPOINTS
  // =========================================================================
  app.get('/api/media/temp/:filename', (req, res) => {
    const cleanName = path.basename(req.params.filename || '');
    if (!cleanName || cleanName !== req.params.filename) {
      return res.status(400).json({ error: 'Invalid filename' });
    }
    const target = path.join(TEMP_MEDIA_DIR, cleanName);
    const forceDownload = req.query.download === '1' || req.query.download === 'true';
    const requestedName = typeof req.query.filename === 'string' ? req.query.filename : undefined;
    return sendFileWithRangeSupport(req, res, target, forceDownload, requestedName);
  });

  // Explicit Range & MIME-verified static handler for built-in seed videos
  app.get('/assets/videos/:filename', (req, res) => {
    const cleanName = path.basename(req.params.filename || '');
    if (!cleanName || cleanName !== req.params.filename) {
      return res.status(400).json({ error: 'Invalid video filename' });
    }
    const target = path.resolve(__dirname, 'public', 'assets', 'videos', cleanName);
    const forceDownload = req.query.download === '1' || req.query.download === 'true';
    return sendFileWithRangeSupport(req, res, target, forceDownload, cleanName);
  });

  app.get('/api/media/download', async (req, res) => {
    try {
      const tempFilename = typeof req.query.tempFilename === 'string' ? req.query.tempFilename.trim() : '';
      const savedPath = typeof req.query.savedPath === 'string' ? req.query.savedPath.trim() : '';
      const url = typeof req.query.url === 'string' ? req.query.url.trim() : '';
      const requestedFilename = typeof req.query.filename === 'string' ? req.query.filename.trim() : '';
      const kind: 'image' | 'video' = req.query.kind === 'video' ? 'video' : 'image';

      const resolved = await resolveMediaSourceBuffer({
        tempFilename,
        savedPath,
        remoteUrl: url,
      });

      if (!resolved || !resolved.buffer || resolved.buffer.length < 64) {
        return res.status(404).json({
          success: false,
          error: 'Requested media file could not be loaded or is empty.',
        });
      }

      const detected = detectMediaFormatFromBuffer(resolved.buffer, kind);
      if (detected.isTextOrHtml) {
        return res.status(422).json({
          success: false,
          error: 'Source returned HTML/XML/text error instead of a valid image or video file.',
        });
      }

      const fileBasedMime = resolved.sourceFilename ? getMimeTypeForFilename(resolved.sourceFilename) : '';
      const mimeType =
        detected.mime ||
        (fileBasedMime && fileBasedMime !== 'application/octet-stream' ? fileBasedMime : '') ||
        (kind === 'video' ? 'video/mp4' : 'image/png');

      const finalExt =
        detected.ext ||
        (resolved.sourceFilename ? path.extname(resolved.sourceFilename).toLowerCase() : '') ||
        (kind === 'video' ? '.mp4' : '.png');
      const finalFilename = normalizeFilenameWithDetectedExt(
        requestedFilename || resolved.sourceFilename || `latshin-${kind}-${Date.now()}${finalExt}`,
        detected.ext || finalExt,
        kind
      );

      res.setHeader('Content-Type', mimeType);
      res.setHeader('Content-Length', String(resolved.buffer.length));
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Detected-Ext', detected.ext || finalExt);
      res.setHeader('X-Detected-Mime', mimeType);
      res.setHeader('X-Download-Filename', finalFilename);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${finalFilename.replace(/"/g, '')}"; filename*=UTF-8''${encodeURIComponent(finalFilename)}`
      );

      return res.status(200).send(resolved.buffer);
    } catch (err: any) {
      console.error('[MediaStorage] Download error:', err?.message || err);
      return res.status(500).json({
        success: false,
        error: err?.message || 'Failed to prepare verified media download',
      });
    }
  });

  app.post('/api/media/save', async (req, res) => {
    try {
      const {
        tempFilename,
        remoteUrl,
        mediaType = 'video',
        targetDir,
        filename,
      } = req.body as {
        tempFilename?: string;
        remoteUrl?: string;
        mediaType?: 'image' | 'video';
        targetDir?: string;
        filename?: string;
      };

      const kind: 'image' | 'video' = mediaType === 'image' ? 'image' : 'video';
      const resolved = await resolveMediaSourceBuffer({ tempFilename, remoteUrl });
      const fileBuffer = resolved?.buffer || null;

      if (!fileBuffer || fileBuffer.length < 64) {
        return res.status(404).json({
          success: false,
          error: 'Temporary or source media file could not be located to save.',
        });
      }

      const detected = detectMediaFormatFromBuffer(fileBuffer, kind);
      if (detected.isTextOrHtml) {
        return res.status(422).json({
          success: false,
          error: 'Source returned HTML, XML, or plain text instead of a valid binary media file.',
        });
      }

      const correctedFilename = normalizeFilenameWithDetectedExt(
        filename || resolved?.sourceFilename || `latshin-${kind}-${Date.now()}`,
        detected.ext,
        kind
      );

      const dest = resolveSafeSaveDestination(targetDir, correctedFilename, kind);
      if ('error' in dest) {
        return res.status(400).json({ success: false, error: dest.error });
      }

      fs.mkdirSync(dest.absDir, { recursive: true });
      fs.writeFileSync(dest.absFile, fileBuffer);
      console.log(`[MediaStorage] Permanently saved ${kind} to ${dest.absFile} (${fileBuffer.length} bytes, ${detected.mime || detected.ext || 'binary'})`);

      return res.json({
        success: true,
        savedPath: dest.relativePath,
        absolutePath: dest.absFile,
        filename: dest.filename,
        sizeBytes: fileBuffer.length,
        mimeType: detected.mime || getMimeTypeForFilename(dest.filename),
        downloadUrl: `/api/media/saved-file?path=${encodeURIComponent(dest.relativePath)}&download=1&filename=${encodeURIComponent(dest.filename)}`,
      });
    } catch (err: any) {
      console.error('[MediaStorage] Error saving media to path:', err);
      return res.status(500).json({
        success: false,
        error: err?.message || 'Failed to save media file to target path',
      });
    }
  });

  app.get('/api/media/saved-file', (req, res) => {
    const rawPath = typeof req.query.path === 'string' ? req.query.path.trim() : '';
    if (!rawPath) {
      return res.status(400).json({ error: 'Missing path parameter' });
    }
    const candidateAbs = path.isAbsolute(rawPath)
      ? path.resolve(rawPath)
      : path.resolve(__dirname, rawPath);
    if (!isReadableSavedPath(candidateAbs)) {
      return res.status(403).json({ error: 'Access denied for requested path' });
    }
    const forceDownload = req.query.download === '1' || req.query.download === 'true';
    const requestedName = typeof req.query.filename === 'string' ? req.query.filename : undefined;
    return sendFileWithRangeSupport(req, res, candidateAbs, forceDownload, requestedName);
  });

  app.get('/api/media/list', (_req, res) => {
    ensureMediaStorageDirs();
    const listDirRecursive = (dir: string, base: string): Array<{ path: string; sizeBytes: number; mtime: string }> => {
      if (!fs.existsSync(dir)) return [];
      const items: Array<{ path: string; sizeBytes: number; mtime: string }> = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          items.push(...listDirRecursive(full, base));
        } else if (entry.isFile()) {
          const st = fs.statSync(full);
          items.push({
            path: path.relative(base, full).replace(/\\/g, '/'),
            sizeBytes: st.size,
            mtime: st.mtime.toISOString(),
          });
        }
      }
      return items;
    };

    return res.json({
      tempDir: 'storage/temp',
      savedRoot: 'storage/saved',
      tempFiles: listDirRecursive(TEMP_MEDIA_DIR, __dirname),
      savedFiles: listDirRecursive(SAVED_MEDIA_DIR, __dirname),
    });
  });

  // =========================================================================
  // HIGGSFIELD CREDENTIALS CONFIGURATION (Web Admin -> Supabase + Live App)
  // =========================================================================
  app.post('/api/higgsfield/config', async (req, res) => {
    try {
      const { credentials, apiKey, apiSecret, autoEnableFlags = true } = req.body;
      const combined =
        typeof apiKey === 'string' && typeof apiSecret === 'string' && apiKey.trim() && apiSecret.trim()
          ? `${apiKey.trim()}:${apiSecret.trim()}`
          : credentials;

      const cleanCreds = normalizeHiggsfieldCredentials(combined);
      if (!cleanCreds) {
        return res.status(400).json({
          success: false,
          message: 'Invalid format. Please provide both key_id and key_secret separated by ":" (e.g. key_id:key_secret).',
        });
      }

      const check = await verifyHiggsfieldCredentialsOnline(cleanCreds);
      if (!check.valid) {
        return res.status(401).json({
          success: false,
          message: check.reason || 'Invalid Higgsfield API credentials.',
        });
      }

      runtimeHiggsfieldCredentials = cleanCreds;
      applyHiggsfieldSdkConfig(cleanCreds);

      // Immediately take action in the app by enabling image & reels flags unless disabled explicitly
      if (autoEnableFlags) {
        runtimeFeatureFlags.image_generation_enabled = true;
        runtimeFeatureFlags.video_reels_enabled = true;
      }

      syncLocalCache();

      const savedToSupabase = await persistHiggsfieldToSupabase(cleanCreds);
      if (autoEnableFlags) {
        await persistFeatureFlagsToSupabase(runtimeFeatureFlags);
      }

      const preview = maskHiggsfieldPreview(cleanCreds);
      return res.json({
        success: true,
        configured: true,
        savedToSupabase,
        storageBackend: savedToSupabase ? 'supabase' : 'local_vault',
        activeCredentialsPreview: preview,
        featureFlags: buildFeatureFlagsArray(),
        message: savedToSupabase
          ? 'Higgsfield API key verified, saved to Supabase, and activated live in the app.'
          : 'Higgsfield API key verified and activated live in the app.',
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        message: err?.message || 'Failed to save Higgsfield credentials',
      });
    }
  });

  app.delete('/api/higgsfield/config', async (_req, res) => {
    runtimeHiggsfieldCredentials = null;
    runtimeFeatureFlags.image_generation_enabled = false;
    runtimeFeatureFlags.video_reels_enabled = false;
    syncLocalCache();
    await persistHiggsfieldToSupabase(null);
    await persistFeatureFlagsToSupabase(runtimeFeatureFlags);
    return res.json({
      success: true,
      configured: false,
      featureFlags: buildFeatureFlagsArray(),
    });
  });

  // Health / Config Status & Catalog endpoint
  const buildMediaStatusPayload = () => {
    const activeKeys = getActiveOpenRouterKeys();
    const isConfigured = activeKeys.length > 0;
    const preview = isConfigured ? `...${activeKeys[0].slice(-4)}` : undefined;
    return {
      configured: isConfigured,
      supabaseConnected: Boolean(supabase),
      storageBackend: supabase ? 'supabase' : 'local_vault',
      models: HIGGSFIELD_CATALOG,
      activeCredentialsPreview: preview,
      featureFlags: buildFeatureFlagsArray(),
    };
  };

  app.get('/api/higgsfield/status', (_req, res) => {
    res.json(buildMediaStatusPayload());
  });

  app.get('/api/openrouter/media-status', (_req, res) => {
    res.json(buildMediaStatusPayload());
  });

  // =========================================================================
  // ADMIN VAULT: OPENROUTER CHAT KEYS & FEATURE FLAGS (SUPABASE SYNCED)
  // =========================================================================
  app.get('/api/admin/vault', async (_req, res) => {
    if (supabase) {
      await hydrateFromSupabase();
    }
    const activeKeys = getActiveOpenRouterKeys();
    const preview = activeKeys.length > 0 ? `...${activeKeys[0].slice(-4)}` : undefined;
    res.json({
      supabaseConnected: Boolean(supabase),
      higgsfield: {
        configured: activeKeys.length > 0,
        preview,
      },
      openRouterKeys: runtimeOpenRouterKeys.map((k) => ({
        ...k,
        // Keep raw_key available for existing admin test flow if stored, or fallback gracefully
        raw_key: k.raw_key || k.encrypted_key,
      })),
      featureFlags: buildFeatureFlagsArray(),
    });
  });

  app.post('/api/admin/openrouter-keys', async (req, res) => {
    try {
      const {
        id,
        key_label = 'OpenRouter Primary Live Key',
        account_id = 'openrouter_pool',
        raw_key,
        priority = 1,
        status = 'active',
      } = req.body;

      const cleanKey = typeof raw_key === 'string' ? raw_key.trim() : '';
      if (!cleanKey) {
        return res.status(400).json({ success: false, message: 'OpenRouter API key is required' });
      }

      const keyHint = `...${cleanKey.slice(-4)}`;
      const now = new Date().toISOString();
      let savedId = id;
      let savedToSupabase = false;

      if (supabase) {
        try {
          await ensureProviderRow('openrouter');
          const isUuid = typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

          if (isUuid) {
            const { data, error } = await supabase
              .from('api_keys')
              .update({
                account_id,
                key_label,
                encrypted_key: cleanKey,
                key_hint: keyHint,
                priority: Number(priority) || 1,
                status,
                consecutive_failures: 0,
                last_used_at: now,
                updated_at: now,
              })
              .eq('id', id)
              .select('*')
              .single();
            if (!error && data) {
              savedId = data.id;
              savedToSupabase = true;
            }
          } else {
            const { data, error } = await supabase
              .from('api_keys')
              .insert({
                provider: 'openrouter',
                account_id,
                key_label,
                encrypted_key: cleanKey,
                key_hint: keyHint,
                priority: Number(priority) || 1,
                status,
                consecutive_failures: 0,
                last_used_at: now,
              })
              .select('*')
              .single();
            if (!error && data) {
              savedId = data.id;
              savedToSupabase = true;
            } else if (error) {
              console.warn('[Supabase] openrouter api_keys insert error:', error.message);
            }
          }
        } catch (err: any) {
          console.warn('[Supabase] openrouter save error:', err?.message || err);
        }
      }

      const keyRecord: StoredOpenRouterKey = {
        id: savedId || `key-live-${Date.now()}`,
        provider: 'openrouter',
        account_id,
        key_label,
        encrypted_key: `AES-GCM-LIVE-${cleanKey.slice(-6).toUpperCase()}`,
        raw_key: cleanKey,
        is_live: true,
        key_hint: keyHint,
        priority: Number(priority) || 1,
        status,
        consecutive_failures: 0,
        last_used_at: now,
      };

      runtimeOpenRouterKeys = [
        keyRecord,
        ...runtimeOpenRouterKeys.filter((k) => k.id !== keyRecord.id && k.raw_key !== cleanKey),
      ];
      syncLocalCache();

      return res.json({
        success: true,
        savedToSupabase,
        key: keyRecord,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, message: err?.message || 'Failed to save OpenRouter key' });
    }
  });

  app.delete('/api/admin/openrouter-keys/:id', async (req, res) => {
    const { id } = req.params;
    runtimeOpenRouterKeys = runtimeOpenRouterKeys.filter((k) => k.id !== id);
    syncLocalCache();
    let deletedFromSupabase = false;
    if (supabase) {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
      if (isUuid) {
        const { error } = await supabase.from('api_keys').delete().eq('id', id);
        deletedFromSupabase = !error;
      }
    }
    return res.json({ success: true, deletedFromSupabase });
  });

  app.post('/api/admin/feature-flags', async (req, res) => {
    const { key, is_enabled, flags } = req.body;
    if (typeof key === 'string' && typeof is_enabled === 'boolean') {
      runtimeFeatureFlags[key] = is_enabled;
    } else if (Array.isArray(flags)) {
      for (const item of flags) {
        if (item?.key && typeof item.is_enabled === 'boolean') {
          runtimeFeatureFlags[item.key] = item.is_enabled;
        }
      }
    }
    syncLocalCache();
    const savedToSupabase = await persistFeatureFlagsToSupabase(runtimeFeatureFlags);
    return res.json({
      success: true,
      savedToSupabase,
      featureFlags: buildFeatureFlagsArray(),
    });
  });

  // Expose live OpenRouter free models catalog & active cooldown state
  app.get('/api/openrouter/free-models', async (req, res) => {
    const forceRefresh = req.query.refresh === '1';
    if (forceRefresh || Date.now() - lastFreeModelsSyncAt > 30 * 60 * 1000) {
      await loadFreeOpenRouterModelsFromRegistry();
    }
    const now = Date.now();
    res.json({
      count: runtimeFreeModels.length,
      lastSyncedAt: lastFreeModelsSyncAt || null,
      models: runtimeFreeModels.map((m) => ({
        ...m,
        provider_id: 'openrouter',
        pricing_prompt: 0,
        pricing_completion: 0,
        is_free: true,
        is_enabled: true,
        is_default: m.fallback_rank === 1,
        cooldownUntil: (modelCooldownUntil.get(m.id) || 0) > now ? modelCooldownUntil.get(m.id) : null,
      })),
    });
  });

  // Server-side OpenRouter Chat Proxy (Automatic Round-Robin + Rate-Limit Failover + Multi-Key Rotation)
  app.post('/api/chat', async (req, res) => {
    try {
      if (runtimeFeatureFlags.maintenance_mode) {
        return res.status(503).json({ error: 'System is currently in maintenance mode' });
      }

      const {
        messages,
        candidateModels = [],
        max_tokens = 2500,
        temperature = 0.7,
        clientKey,
        requiresVision = false,
      } = req.body;

      if (!Array.isArray(messages) || messages.length === 0) {
        return res.status(400).json({ error: 'messages array is required' });
      }

      const hasVisionContent =
        Boolean(requiresVision) ||
        messages.some(
          (m: any) =>
            Array.isArray(m?.content) &&
            m.content.some((part: any) => part?.type === 'image_url')
        );

      // Collect all active OpenRouter keys (Vault + Env + Optional client fallback)
      const activeKeys = [
        ...runtimeOpenRouterKeys
          .filter((k) => k.status === 'active' && k.raw_key?.trim())
          .sort((a, b) => a.priority - b.priority)
          .map((k) => k.raw_key.trim()),
        ...(process.env.OPENROUTER_API_KEY?.trim() ? [process.env.OPENROUTER_API_KEY.trim()] : []),
        ...(typeof clientKey === 'string' && clientKey.trim() ? [clientKey.trim()] : []),
      ].filter((key, idx, arr) => arr.indexOf(key) === idx);

      if (activeKeys.length === 0) {
        return res.status(503).json({
          needs_key: true,
          error: 'No OpenRouter API key configured. Please add your OpenRouter key in Web Admin Console -> API Key Vault.',
        });
      }

      // Ensure free model pool is populated
      if (runtimeFreeModels.length <= FALLBACK_FREE_MODEL_IDS.length && Date.now() - lastFreeModelsSyncAt > 60_000) {
        await loadFreeOpenRouterModelsFromRegistry();
      }

      const runtimeVisionIds = runtimeFreeModels
        .filter((m) => m.supports_vision || FALLBACK_VISION_MODEL_IDS.includes(m.id))
        .map((m) => m.id);

      // Merge requested candidateModels + vision models when images are attached
      const poolIds = (
        hasVisionContent
          ? [
              ...(Array.isArray(candidateModels) ? candidateModels : []),
              ...runtimeVisionIds,
              ...FALLBACK_VISION_MODEL_IDS,
            ]
          : [
              ...(Array.isArray(candidateModels) ? candidateModels : []),
              ...runtimeFreeModels.map((m) => m.id),
            ]
      ).filter((id, idx, arr): id is string => typeof id === 'string' && id.length > 0 && arr.indexOf(id) === idx);

      const now = Date.now();
      const healthyIds = poolIds.filter((id) => (modelCooldownUntil.get(id) || 0) <= now);
      const coolingIds = poolIds.filter((id) => (modelCooldownUntil.get(id) || 0) > now);

      // Round-robin rotation across healthy free models so consecutive calls rotate models automatically
      let orderedIds: string[] = [];
      if (healthyIds.length > 0) {
        const startIdx = roundRobinCursor % healthyIds.length;
        roundRobinCursor = (roundRobinCursor + 1) % 100000;
        orderedIds = [...healthyIds.slice(startIdx), ...healthyIds.slice(0, startIdx), ...coolingIds];
      } else {
        orderedIds = poolIds;
      }

      let lastError = 'OpenRouter request failed';
      const attempted: string[] = [];

      for (const apiKey of activeKeys) {
        for (const modelId of orderedIds) {
          attempted.push(modelId);
          const start = Date.now();
          try {
            const orRes = await fetch('https://openrouter.ai/api/v1/chat/completions', {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${apiKey}`,
                'HTTP-Referer': process.env.APP_URL || 'http://localhost:3000',
                'X-Title': 'Latshin AI',
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                model: modelId,
                messages,
                temperature,
                max_tokens,
              }),
            });

            const latencyMs = Date.now() - start;
            const data = await orRes.json().catch(() => null);

            if (!orRes.ok) {
              const errMsg = data?.error?.message || `HTTP ${orRes.status}`;
              lastError = errMsg;

              // Put model on cooldown when rate-limited (429) or unavailable (404/502/503)
              if (orRes.status === 429 || /limit|quota|rate|capacity/i.test(errMsg)) {
                modelCooldownUntil.set(modelId, Date.now() + 90_000);
              } else if (orRes.status === 404 || orRes.status >= 500) {
                modelCooldownUntil.set(modelId, Date.now() + 300_000);
              }

              // If the API key itself is invalid/exhausted (401/402), switch to next OpenRouter key
              if (orRes.status === 401 || orRes.status === 402) {
                break;
              }
              continue;
            }

            const content = data?.choices?.[0]?.message?.content;
            if (!content) {
              lastError = 'Empty completion returned by OpenRouter';
              modelCooldownUntil.set(modelId, Date.now() + 60_000);
              continue;
            }

            return res.json({
              content,
              model: data?.model || modelId,
              latencyMs,
              attempted,
              rotated: attempted.length > 1,
            });
          } catch (err: any) {
            lastError = err?.message || 'Network error calling OpenRouter';
            modelCooldownUntil.set(modelId, Date.now() + 60_000);
          }
        }
      }

      return res.status(502).json({
        error: lastError,
        attempted,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Chat proxy error' });
    }
  });

  // Lightweight Clerk OAuth popup callback handler (runs cleanly outside AI Studio iframe)
  app.get(['/sso-callback', '/sso-callback/'], (_req, res) => {
    const pubKey = process.env.VITE_CLERK_PUBLISHABLE_KEY || '';
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Completing Google Sign-In...</title>
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #070b14; color: #f8fafc; display: flex; align-items: center; justify-content: center; min-height: 100vh; }
    .card { text-align: center; padding: 28px; border-radius: 20px; background: rgba(15,23,42,0.85); border: 1px solid rgba(255,255,255,0.12); max-width: 340px; }
    .spinner { width: 32px; height: 32px; border: 3px solid rgba(56,189,248,0.25); border-top-color: #38bdf8; border-radius: 50%; margin: 0 auto 16px; animation: spin 0.8s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
    p { font-size: 13px; color: #94a3b8; margin: 8px 0 0; }
  </style>
</head>
<body>
  <div class="card">
    <div class="spinner"></div>
    <strong>Completing Google Sign-In</strong>
    <p id="status">Syncing your session with Latshin AI...</p>
    <div id="clerk-captcha" style="margin-top:12px;"></div>
  </div>
  <script>
    (async function() {
      try {
        if (window.opener) {
          window.opener.postMessage({
            type: 'CLERK_OAUTH_CALLBACK',
            href: window.location.href,
            search: window.location.search,
            hash: window.location.hash
          }, '*');
        }
      } catch (e) {}

      var pubKey = ${JSON.stringify(pubKey)};
      if (pubKey) {
        try {
          var encoded = pubKey.replace(/^pk_(test|live)_/, '');
          var domain = atob(encoded).replace(/\\$$/, '');
          if (domain) {
            await new Promise(function(resolve) {
              var s = document.createElement('script');
              s.async = true;
              s.crossOrigin = 'anonymous';
              s.setAttribute('data-clerk-publishable-key', pubKey);
              s.src = 'https://' + domain + '/npm/@clerk/clerk-js@5/dist/clerk.browser.js';
              s.onload = resolve;
              s.onerror = resolve;
              document.head.appendChild(s);
            });
            if (window.Clerk) {
              await window.Clerk.load();
              if (typeof window.Clerk.handleRedirectCallback === 'function') {
                await window.Clerk.handleRedirectCallback({
                  afterSignInUrl: '/sso-callback?done=1',
                  afterSignUpUrl: '/sso-callback?done=1'
                }).catch(function(){});
              }
              try {
                if (window.opener && window.Clerk.session) {
                  window.opener.postMessage({
                    type: 'CLERK_OAUTH_SESSION',
                    sessionId: window.Clerk.session.id,
                    user: window.Clerk.user ? {
                      name: window.Clerk.user.fullName || window.Clerk.user.firstName || 'Google User',
                      email: (window.Clerk.user.primaryEmailAddress && window.Clerk.user.primaryEmailAddress.emailAddress) || ''
                    } : null
                  }, '*');
                }
              } catch (e) {}
            }
          }
        } catch (err) {}
      }

      document.getElementById('status').textContent = 'Signed in! Closing window...';
      setTimeout(function() {
        try { window.close(); } catch (e) {}
      }, 450);
    })();
  </script>
</body>
</html>`);
  });

  // NotebookLM-style Trusted Sources & Explanatory Video Discovery API
  const isMetaFollowUpQuery = (rawPrompt: string): boolean => {
    const trimmed = String(rawPrompt || '').trim();
    if (!trimmed || trimmed.length < 3) return true;

    // Pure or combined greetings / acknowledgements (e.g. "مرحبا كيف حالك", "hi how are you")
    if (
      /^(?:(?:hi+|hey+|hello+|yo+|hola|good\s+(?:morning|afternoon|evening)|مرحبا+|أهلا+|اهلا+|السلام\s+عليكم|هلا+|صباح\s+الخير|مساء\s+الخير)[\s،,!.]*)*(?:how\s+are\s+you\??|what'?s\s+up\??|thanks?(?:\s+you)?|thx|ok(?:ay)?|cool|nice|great|bye|goodbye|كيف\s+حالك[م]?\??|كيفك[م]?\??|شو\s+أخبارك\??|شكرا+|شكراً+|تمام|مع\s+السلامة)?[!.\s؟?]*$/i.test(
        trimmed
      ) &&
      /(hi+|hey+|hello+|yo+|hola|good\s+(?:morning|afternoon|evening)|how\s+are\s+you|what'?s\s+up|thanks|thx|okay|bye|مرحبا|أهلا|اهلا|السلام\s+عليكم|هلا|صباح\s+الخير|مساء\s+الخير|كيف\s+حالك|كيفك|شو\s+أخبارك|شكرا|تمام|مع\s+السلامة)/i.test(
        trimmed
      )
    ) {
      return true;
    }

    // Referential prompts about the current conversation / problem / code
    if (
      /(المسألة\s+(الأولى|الثانية|الثالثة|السابقة)|السؤال\s+(الأول|الثاني|السابق)|هذا\s+(الكود|الحل|المثال|الشرح|الموضوع)|النقطة\s+(الأولى|الثانية)|أعلاه|problem\s*[123]|question\s*[123]|this\s+(code|solution|answer|example)|above\s+(code|solution))/i.test(
        trimmed
      )
    ) {
      return true;
    }

    // Generic examples/quiz/summary requests without an explicit standalone external topic
    if (
      /^(أعطني\s+أمثلة(?:\s+(?:تطبيقية|واقعية|مبسطة|عملية|بسيطة|سريعة))*|اعطني\s+امثلة(?:\s+(?:تطبيقية|واقعية|مبسطة|عملية|بسيطة|سريعة))*|أمثلة(?:\s+(?:تطبيقية|مبسطة|واقعية|عملية))+|اختبر\s+فهمي.*|اسألني.*|اختصر.*|أكمل.*|تابع.*|وضح\s+أكثر.*|اشرح\s+(?:أكثر|لي\s+أكثر|هذا|خطوة\s+بخطوة).*|أضف\s+أمثلة\s+اختبار.*|حول\s+ذلك\s+إلى.*|أنشئ\s+جدول\s+مقارنة.*|ما\s+هي\s+الحالات\s+الحدية.*|quiz\s+me.*|test\s+my\s+understanding.*|give\s+me\s+(?:an?\s+)?(?:practical\s+|simple\s+)*examples?(?:\s+please)?|walk\s+me\s+through.*|what\s+edge\s+cases.*|show\s+quick\s+test\s+cases.*|continue|elaborate)[!.\s؟?]*$/i.test(
        trimmed
      )
    ) {
      return true;
    }

    // Synthetic / summary commands: allow ONLY if a real multi-word external topic follows (e.g. "لخص تاريخ الأندلس")
    if (
      /^(لخ[ّ]?ص|ماهي\s+ابرز\s+(?:اختصاصات|المحطات)\s+والاحداث|ما\s+هي\s+أبرز\s+العوامل\s+والنتائج\s+التاريخية|summarize)/i.test(
        trimmed
      )
    ) {
      const stripped = trimmed
        .replace(/^(لخ[ّ]?ص|summarize(?:\s+the)?)\s+/i, '')
        .replace(
          /(أبرز\s+المحطات|والأحداث\s+الزمنية|الأحداث\s+الزمنية|في\s+نقاط\s+سريعة|نقاط\s+عملية\s+مختصرة|بشكل\s+مختصر|أهم\s+النقاط|العملية|الزمنية|فهمي|خطوة\s+بخطوة|هذا\s+الكود|هذا\s+الموضوع|concisely|briefly|in\s+bullet\s+points|step\s+by\s+step|key\s+milestones|chronological\s+milestones)/gi,
          ''
        )
        .replace(/[؟?!.,،؛:\s]+/g, ' ')
        .trim();
      if (stripped.length < 4 || stripped.split(/\s+/).length < 2) {
        return true;
      }
      if (/^(عن|حول|في|لـ|this|that|it|the|of|and)$/i.test(stripped)) {
        return true;
      }
    }

    return false;
  };

  type ResearchIntent =
    | 'place'
    | 'comparison'
    | 'learning_tech'
    | 'medical_health'
    | 'history_bio'
    | 'academic_science'
    | 'general';

  interface ParsedResearchQuery {
    core: string;
    intent: ResearchIntent;
    isPlaceQuery: boolean;
    explicitHistory: boolean;
    explicitEthics: boolean;
    comparisonEntities?: [string, string];
    enQueries: string[];
    arQueries: string[];
    githubQueries: string[];
    devtoTags: string[];
    youtubeQuery: string;
  }

  const buildSmartResearchPlan = (rawPrompt: string): ParsedResearchQuery => {
    const original = String(rawPrompt || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/https?:\/\/\S+/g, ' ')
      .replace(/[؟?!.,،؛:()[\]{}"'`]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const explicitHistory = /(تاريخ|حقبة|عهد|عصر|امبراطورية|خلافة|معركة|ثورة|حرب|الأندلس|history|historical|empire|dynasty|century)/i.test(
      original
    );
    const explicitEthics = /(أخلاق|أخلاقيات|ethics|ethical)/i.test(original);

    // Strip conversational & resource-seeking openers
    let q = original;
    const prefixes = [
      /^(please\s+)?(can you|could you|would you|help me|tell me|what do you know about|explain|what is|what are|who is|who was|where is|how does|how do|how to|why is|why does|why do|define|summarize|search the internet for|search for|find sources on|look up|best resources to learn|resources to learn|resources for|how to learn|roadmap for|tutorials for|compare|difference between)\s+/i,
      /^(ممكن|من فضلك|لو سمحت|شو بتعرف عن|شو تعرف عن|ايش تعرف عن|إيش تعرف عن|ماذا تعرف عن|خبرني عن|قل لي عن|قولي عن|عطيني معلومات عن|أعطني معلومات عن|معلومات عن|نبذة عن|اشرح لي|اشرح|وضح لي|وضح|حدثني عن|تكلم عن|ابحث في الانترنت عن|ابحث في الإنترنت عن|ابحث لي عن|ابحث عن|مصادر لتعلم|مصادر للتعلم|مصادر تعلم|مصادر موثوقة عن|مصادر موثوقة لـ|مصادر عن|أفضل مصادر لتعلم|أفضل مصادر|أفضل كورسات|كورسات لتعلم|كورسات تعلم|دورات لتعلم|دورات تعلم|مسار تعلم|خارطة طريق لتعلم|كيف أتعلم|كيف اتعلم|طرق تعلم|طريقة تعلم|أريد تعلم|اريد تعلم|أعطني|اعطني|ما هو|ما هي|شو هو|شو هي|ما معنى|من هو|من هي|وين تقع|أين تقع|اين تقع|كيف يعمل|كيف تعمل|لماذا|متى|أين|اين)\s+/i,
    ];
    for (let i = 0; i < 3; i++) {
      for (const rx of prefixes) {
        q = q.replace(rx, '').trim();
      }
    }

    // Clean trailing fluff words ("باختصار", "بشكل مبسط", "بالتفصيل")
    q = q
      .replace(/\s+(باختصار|بشكل مبسط|ببساطة|بالتفصيل|وكيف تعمل|وكيف يعمل|وعلاجه|وعلاجها|briefly|concisely|in detail|step by step)$/i, '')
      .trim();

    let isPlaceQuery = false;
    const placePrefixRx = /^(بلدة|قرية|مدينة|منطقة|محافظة|ناحية|قرى|مدن|town of|village of|city of)\s+/i;
    if (placePrefixRx.test(q) || /^(وين تقع|أين تقع|اين تقع|شو بتعرف عن بلدة|شو تعرف عن بلدة)/i.test(original)) {
      isPlaceQuery = true;
      q = q.replace(placePrefixRx, '').trim();
    }

    // Detect Comparison Queries ("الفرق بين X و Y", "X vs Y", "compare X and Y")
    let comparisonEntities: [string, string] | undefined;
    const arCompareMatch =
      original.match(/(?:ما\s*هو\s*|ما\s*)?(?:الفرق|مقارنة)\s+بين\s+(.+?)\s+و\s*(.+)$/i) ||
      q.match(/^(?:الفرق|مقارنة)\s+بين\s+(.+?)\s+و\s*(.+)$/i);
    const enCompareMatch =
      original.match(/^(.+?)\s+(?:vs\.?|versus)\s+(.+)$/i) ||
      original.match(/(?:difference between|compare)\s+(.+?)\s+(?:and|with|to)\s+(.+)$/i);

    if (arCompareMatch && arCompareMatch[1] && arCompareMatch[2]) {
      comparisonEntities = [arCompareMatch[1].trim(), arCompareMatch[2].trim()];
    } else if (enCompareMatch && enCompareMatch[1] && enCompareMatch[2]) {
      comparisonEntities = [enCompareMatch[1].trim(), enCompareMatch[2].trim()];
    }

    const isMedical =
      /(?:^|\s)(?:مرض|أمراض|علاج|أعراض|اعراض|أسباب\s+نقص|نقص\s+فيتامين|فيتامين|دواء|أدوية|التهاب|السكري|ضغط\s+الدم|صداع|طبيب|طبية|صحة|symptom|symptoms|treatment|disease|vitamin|diabetes|medicine|medical|therapy)(?:\s|$)/i.test(
        original
      );
    const isLearningOrTech =
      /(مصادر|تعلم|للتعلم|لتعلم|برمجة|بايثون|جافا|جافاسكربت|رياكت|تايب\s*سكربت|ذكاء\s+اصطناعي|تدريب\s+نماذج|نموذج\s+ذكاء|تعلم\s+الآلة|تعلم\s+عميق|الشبكات\s+العصبية|قواعد\s+البيانات|الأمن\s+السيبراني|تطوير\s+الويب|كورس|دورة|pytorch|tensorflow|keras|huggingface|hugging\s*face|llm|fine.?tuning|machine\s+learning|deep\s+learning|python|javascript|typescript|react|node\.?js|sql|docker|kubernetes|git|programming|coding|tutorial|course)/i.test(
        original
      );
    const isAcademicScience =
      /(كمية|كمومي|الكمومية|فيزياء|كيمياء|رياضيات|نظرية|نسبية|بيولوجيا|جينات|فلك|كهرومغناطيس|مغناطيس|quantum|physics|chemistry|relativity|genetics|astrophysics|neuroscience|biochemistry|theorem)/i.test(
        original
      );

    let intent: ResearchIntent = 'general';
    if (isPlaceQuery) intent = 'place';
    else if (comparisonEntities) intent = 'comparison';
    else if (isMedical) intent = 'medical_health';
    else if (isLearningOrTech) intent = 'learning_tech';
    else if (explicitHistory) intent = 'history_bio';
    else if (isAcademicScience) intent = 'academic_science';

    // Clean core further if it starts with "الفرق بين" / "أسباب"
    if (comparisonEntities) {
      q = `${comparisonEntities[0]} ${comparisonEntities[1]}`;
    } else if (/^أسباب\s+/.test(q)) {
      q = q.replace(/^أسباب\s+/, '').trim();
    }

    const core = (q || original).slice(0, 140).trim();
    const enQueries: string[] = [];
    const arQueries: string[] = [];
    const githubQueries: string[] = [];
    const devtoTags: string[] = [];

    const isArabic = /[\u0600-\u06FF]/.test(core);
    if (isArabic) {
      arQueries.push(core);
    } else {
      enQueries.push(core);
    }

    // Domain enrichment for high-precision cross-language learning & tech queries
    if (/ذكاء\s+اصطناعي|تدريب\s+نماذج|تعلم\s+الآلة|تعلم\s+عميق|fine.?tuning|llm|machine\s+learning|deep\s+learning/i.test(original)) {
      if (/تدريب\s+نماذج|fine.?tuning|llm/i.test(original)) {
        enQueries.push('Fine-tuning (deep learning)', 'Large language model', 'Machine learning');
        arQueries.push('تعلم عميق', 'تعلم الآلة');
        githubQueries.push('llm fine tuning tutorial', 'transformers tutorials');
        devtoTags.push('machinelearning', 'ai');
      } else {
        enQueries.push('Machine learning', 'Deep learning', 'Artificial intelligence');
        arQueries.push('تعلم الآلة', 'ذكاء اصطناعي');
        githubQueries.push('machine learning tutorial');
        devtoTags.push('machinelearning', 'ai');
      }
    }

    if (/بايثون|python/i.test(original)) {
      enQueries.push('Python (programming language)');
      arQueries.push('بايثون (لغة برمجة)');
      githubQueries.push('python tutorial language:python');
      devtoTags.push('python');
    }

    if (/javascript|جافا\s*سكربت/i.test(original)) {
      enQueries.push('JavaScript');
      arQueries.push('جافا سكريبت');
      githubQueries.push('javascript tutorial');
      devtoTags.push('javascript');
    }

    if (/typescript|تايب\s*سكربت/i.test(original)) {
      enQueries.push('TypeScript');
      githubQueries.push('typescript tutorial');
      devtoTags.push('typescript');
    }

    if (/\breact\b|رياكت/i.test(original)) {
      enQueries.push('React (software)');
      githubQueries.push('react tutorial');
      devtoTags.push('react');
    }

    if (/pytorch/i.test(original)) {
      enQueries.push('PyTorch');
      githubQueries.push('pytorch tutorial');
      devtoTags.push('pytorch');
    }

    if (/tensorflow/i.test(original)) {
      enQueries.push('TensorFlow');
      githubQueries.push('tensorflow tutorial');
      devtoTags.push('tensorflow');
    }

    if (/تطوير\s+الويب|web\s+dev/i.test(original)) {
      enQueries.push('Web development');
      arQueries.push('تطوير الويب');
      githubQueries.push('web developer roadmap');
      devtoTags.push('webdev');
    }

    if (/قواعد\s+البيانات|sql/i.test(original) && !/nosql/i.test(original)) {
      enQueries.push('SQL');
      arQueries.push('إس كيو إل');
      githubQueries.push('sql tutorial');
      devtoTags.push('sql');
    }

    if (/الأمن\s+السيبراني|cybersecurity/i.test(original)) {
      enQueries.push('Computer security');
      arQueries.push('أمن الحاسوب');
      githubQueries.push('awesome cybersecurity');
      devtoTags.push('security');
    }

    // Fallback English GitHub query for generic English tech prompts
    if (intent === 'learning_tech' && githubQueries.length === 0 && /^[a-zA-Z0-9\s.+_-]+$/.test(core)) {
      githubQueries.push(`${core} tutorial`);
    }

    // Smart YouTube query matching user intent cleanly
    let youtubeQuery = core;
    if (intent === 'place') {
      youtubeQuery = core;
    } else if (comparisonEntities) {
      youtubeQuery = isArabic
        ? `الفرق بين ${comparisonEntities[0]} و ${comparisonEntities[1]}`
        : `${comparisonEntities[0]} vs ${comparisonEntities[1]}`;
    } else if (intent === 'learning_tech') {
      youtubeQuery = isArabic
        ? (/تعلم|كورس|دورة|شرح/.test(core) ? core : `تعلم ${core}`)
        : (/tutorial|course|learn|guide/i.test(core) ? core : `${core} tutorial`);
    } else {
      youtubeQuery = isArabic
        ? (/شرح|تعلم|دليل|وثائقي|تاريخ|أسباب|علاج/.test(core) ? core : `${core} شرح`)
        : (/explain|tutorial|course|lecture|overview/i.test(core) ? core : `${core} explained`);
    }

    return {
      core,
      intent,
      isPlaceQuery,
      explicitHistory,
      explicitEthics,
      comparisonEntities,
      enQueries: Array.from(new Set(enQueries)),
      arQueries: Array.from(new Set(arQueries)),
      githubQueries: Array.from(new Set(githubQueries)),
      devtoTags: Array.from(new Set(devtoTags)),
      youtubeQuery,
    };
  };

  const fetchWikipediaByTitles = async (titles: string[], lang: 'ar' | 'en') => {
    if (titles.length === 0) return { sources: [], englishTitle: undefined };
    const host = lang === 'ar' ? 'ar.wikipedia.org' : 'en.wikipedia.org';
    const detailUrl = `https://${host}/w/api.php?action=query&titles=${encodeURIComponent(
      titles.join('|')
    )}&redirects=1&prop=extracts|info|langlinks&exintro=1&explaintext=1&exchars=950&inprop=url&lllang=en&lllimit=5&format=json`;
    const res = await fetch(detailUrl, {
      headers: { 'User-Agent': 'LatshinAI/1.0 (https://latshin.ai)' },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return { sources: [], englishTitle: undefined };
    const json: any = await res.json();
    const pages = Object.values(json?.query?.pages || {}) as any[];
    let englishTitle: string | undefined;
    const sources: Array<{
      id: string;
      title: string;
      url: string;
      domain: string;
      source_type: 'encyclopedia';
      provider: string;
      snippet: string;
      trust_badge: string;
    }> = [];
    for (const p of pages) {
      if (!p?.pageid || p?.missing) continue;
      if (!englishTitle && Array.isArray(p?.langlinks) && p.langlinks[0]?.['*']) {
        englishTitle = p.langlinks[0]['*'];
      }
      const extract = typeof p.extract === 'string' ? p.extract.trim() : '';
      if (!extract) continue;
      sources.push({
        id: `wiki-${lang}-${p.pageid}`,
        title: String(p.title || ''),
        url: p.fullurl || `https://${host}/wiki/${encodeURIComponent(String(p.title || '').replace(/\s+/g, '_'))}`,
        domain: host,
        source_type: 'encyclopedia',
        provider: lang === 'ar' ? 'Wikipedia (العربية)' : 'Wikipedia (English)',
        snippet: extract.slice(0, 900),
        trust_badge: lang === 'ar' ? 'موسوعة موثوقة' : 'Encyclopedia',
      });
    }
    return { sources, englishTitle };
  };

  const fetchWikipediaSources = async (
    query: string,
    lang: 'ar' | 'en',
    limit = 3,
    options?: { allowHistory?: boolean; allowEthics?: boolean }
  ): Promise<{
    sources: Array<{
      id: string;
      title: string;
      url: string;
      domain: string;
      source_type: 'encyclopedia';
      provider: string;
      snippet: string;
      trust_badge: string;
    }>;
    englishTitle?: string;
  }> => {
    const host = lang === 'ar' ? 'ar.wikipedia.org' : 'en.wikipedia.org';
    const hasMultipleWords = query.trim().split(/\s+/).length >= 2;

    const runWikiSearch = async (srsearch: string, srlimit: number) => {
      const searchUrl = `https://${host}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
        srsearch
      )}&srlimit=${srlimit}&utf8=1&format=json`;
      const searchRes = await fetch(searchUrl, {
        headers: { 'User-Agent': 'LatshinAI/1.0 (https://latshin.ai)' },
        signal: AbortSignal.timeout(4000),
      });
      if (!searchRes.ok) return [] as any[];
      const searchJson: any = await searchRes.json();
      return Array.isArray(searchJson?.query?.search) ? searchJson.query.search : [];
    };

    const [exactSettled, broadSettled] = await Promise.allSettled([
      hasMultipleWords ? runWikiSearch(`"${query}"`, 3) : Promise.resolve([]),
      runWikiSearch(query, 6),
    ]);

    const exactHits = exactSettled.status === 'fulfilled' ? exactSettled.value : [];
    const broadHits = broadSettled.status === 'fulfilled' ? broadSettled.value : [];

    const queryTokens = query
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 3);

    const isOffTopicTangent = (title: string): boolean => {
      if (!options?.allowEthics && /^(أخلاقيات\s+|ethics\s+(of|in)\s+)/i.test(title)) return true;
      if (!options?.allowHistory && /^(تاريخ\s+|history\s+of\s+)/i.test(title)) return true;
      return false;
    };

    const combinedHits: any[] = [];
    const seenIds = new Set<number>();
    for (const h of exactHits) {
      if (h?.pageid && !seenIds.has(h.pageid) && !isOffTopicTangent(String(h.title || ''))) {
        seenIds.add(h.pageid);
        combinedHits.push(h);
      }
    }
    for (const h of broadHits) {
      if (!h?.pageid || seenIds.has(h.pageid)) continue;
      const titleStr = String(h.title || '');
      if (isOffTopicTangent(titleStr)) continue;
      const hay = `${titleStr} ${String(h.snippet || '').replace(/<[^>]+>/g, '')}`.toLowerCase();
      const matchedTokens = queryTokens.filter((t) => hay.includes(t));
      if (exactHits.length > 0 && matchedTokens.length < Math.min(2, queryTokens.length)) continue;
      if (queryTokens.length >= 2 && matchedTokens.length === 0) continue;
      seenIds.add(h.pageid);
      combinedHits.push(h);
    }

    const topHits = combinedHits.slice(0, limit);
    if (topHits.length === 0) return { sources: [] };

    const pageIds = topHits.map((h) => h.pageid).filter(Boolean).join('|');
    const detailUrl = `https://${host}/w/api.php?action=query&pageids=${pageIds}&prop=extracts|info|langlinks&exintro=1&explaintext=1&exchars=950&inprop=url&lllang=en&lllimit=5&format=json`;
    const detailRes = await fetch(detailUrl, {
      headers: { 'User-Agent': 'LatshinAI/1.0 (https://latshin.ai)' },
      signal: AbortSignal.timeout(4000),
    });
    const detailJson: any = detailRes.ok ? await detailRes.json() : null;
    const pages = detailJson?.query?.pages || {};

    let englishTitle: string | undefined;
    const sources: Array<{
      id: string;
      title: string;
      url: string;
      domain: string;
      source_type: 'encyclopedia';
      provider: string;
      snippet: string;
      trust_badge: string;
    }> = [];

    for (const h of topHits) {
      const p = pages[String(h.pageid)];
      const rawSnippet =
        (typeof p?.extract === 'string' && p.extract.trim()) ||
        String(h.snippet || '').replace(/<[^>]+>/g, '');
      const canonicalUrl =
        p?.fullurl || `https://${host}/wiki/${encodeURIComponent(String(h.title || '').replace(/\s+/g, '_'))}`;
      if (!englishTitle && Array.isArray(p?.langlinks) && p.langlinks[0]?.['*']) {
        englishTitle = p.langlinks[0]['*'];
      }
      sources.push({
        id: `wiki-${lang}-${h.pageid}`,
        title: String(h.title || ''),
        url: canonicalUrl,
        domain: host,
        source_type: 'encyclopedia',
        provider: lang === 'ar' ? 'Wikipedia (العربية)' : 'Wikipedia (English)',
        snippet: rawSnippet.slice(0, 900).trim(),
        trust_badge: lang === 'ar' ? 'موسوعة موثوقة' : 'Encyclopedia',
      });
    }
    return { sources, englishTitle };
  };

  const fetchOpenStreetMapPlace = async (query: string) => {
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
      query
    )}&format=json&addressdetails=1&extratags=1&accept-language=ar,en&limit=2`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'LatshinAI/1.0 (https://latshin.ai)' },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return { sources: [], wikiHints: [] as Array<{ lang: 'ar' | 'en'; title: string }> };
    const items: any[] = await res.json();
    if (!Array.isArray(items) || items.length === 0) {
      return { sources: [], wikiHints: [] as Array<{ lang: 'ar' | 'en'; title: string }> };
    }

    const wikiHints: Array<{ lang: 'ar' | 'en'; title: string }> = [];
    const sources = items
      .filter((it) => it?.display_name && it?.lat && it?.lon)
      .slice(0, 1)
      .map((it) => {
        const extra = it.extratags || {};
        if (typeof extra.wikipedia === 'string' && extra.wikipedia.includes(':')) {
          const [wLang, ...rest] = extra.wikipedia.split(':');
          const wTitle = rest.join(':').trim();
          if ((wLang === 'ar' || wLang === 'en') && wTitle) {
            wikiHints.push({ lang: wLang, title: wTitle });
          }
        }
        const altNames = [extra['name:ar'], extra['name:en'], extra['name:ku'], extra['alt_name']]
          .filter(Boolean)
          .join(' / ');
        const popNote = extra.population ? ` · عدد السكان التقريبي: ${extra.population}` : '';
        const osmType = it.osm_type === 'node' ? 'node' : it.osm_type === 'way' ? 'way' : 'relation';
        return {
          id: `osm-${it.place_id}`,
          title: `${it.name || query} — خريطة وموقع جغرافي`,
          url: `https://www.openstreetmap.org/${osmType}/${it.osm_id}`,
          domain: 'openstreetmap.org',
          source_type: 'web' as const,
          provider: 'OpenStreetMap Nominatim',
          snippet: `الموقع الإداري: ${it.display_name}${altNames ? ` | أسماء أخرى: ${altNames}` : ''}${popNote} | الإحداثيات: ${Number(it.lat).toFixed(4)}, ${Number(it.lon).toFixed(4)}`,
          trust_badge: 'بيانات جغرافية موثقة',
        };
      });

    return { sources, wikiHints };
  };

  const fetchGitHubLearningRepos = async (query: string, limit = 2) => {
    if (!query || query.trim().length < 2) return [];
    const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(
      query
    )}&sort=stars&order=desc&per_page=${limit + 2}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'LatshinAI/1.0',
        Accept: 'application/vnd.github+json',
      },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return [];
    const json: any = await res.json();
    const items: any[] = Array.isArray(json?.items) ? json.items : [];
    return items
      .filter((r) => r?.html_url && r?.full_name && !r?.archived && (r?.stargazers_count || 0) >= 100)
      .slice(0, limit)
      .map((r) => ({
        id: `gh-${r.id}`,
        title: `${r.full_name}`,
        url: String(r.html_url),
        domain: 'github.com',
        source_type: 'documentation' as const,
        provider: `GitHub · ⭐ ${Number(r.stargazers_count).toLocaleString()}`,
        snippet: r.description ? String(r.description).slice(0, 260) : 'Open-source learning repository & examples',
        trust_badge: 'مصدر مفتوح موثق',
      }));
  };

  const fetchDevToArticles = async (tag: string, limit = 1) => {
    if (!tag) return [];
    const url = `https://dev.to/api/articles?tag=${encodeURIComponent(tag)}&top=30&per_page=${limit + 3}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'LatshinAI/1.0' },
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) return [];
    const items: any[] = await res.json();
    if (!Array.isArray(items)) return [];
    return items
      .filter((a) => a?.url && a?.title && (a?.positive_reactions_count || 0) >= 20)
      .slice(0, limit)
      .map((a) => ({
        id: `devto-${a.id}`,
        title: String(a.title),
        url: String(a.url),
        domain: 'dev.to',
        source_type: 'web' as const,
        provider: 'DEV Community',
        snippet: a.description ? String(a.description).slice(0, 260) : '',
        authors: a.user?.name || undefined,
        trust_badge: 'دليل تطبيقي عملي',
      }));
  };

  const GENERIC_ACADEMIC_NOISE_TOKENS = new Set([
    'model',
    'models',
    'learning',
    'training',
    'data',
    'system',
    'systems',
    'study',
    'analysis',
    'method',
    'methods',
    'based',
    'using',
    'approach',
    'research',
    'review',
    'introduction',
  ]);

  const fetchSemanticScholarSources = async (query: string, limit = 2) => {
    const url = `https://api.semanticscholar.org/graph/v1/paper/search?query=${encodeURIComponent(
      query
    )}&limit=${limit + 2}&fields=title,url,year,authors,venue,abstract`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'LatshinAI/1.0' },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return [];
    const json: any = await res.json();
    const papers: any[] = Array.isArray(json?.data) ? json.data : [];
    const queryTokens = query
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 4 && !GENERIC_ACADEMIC_NOISE_TOKENS.has(t));
    const minMatch = queryTokens.length >= 2 ? 2 : 1;

    return papers
      .filter((p) => {
        if (!p?.title || !p?.url) return false;
        if (queryTokens.length === 0) return false;
        const hay = `${p.title} ${p.abstract || ''}`.toLowerCase();
        const matches = queryTokens.filter((t) => hay.includes(t)).length;
        return matches >= minMatch;
      })
      .slice(0, limit)
      .map((p, idx) => {
        const authorList = Array.isArray(p.authors)
          ? p.authors
              .slice(0, 3)
              .map((a: any) => a?.name)
              .filter(Boolean)
              .join(', ')
          : '';
        return {
          id: `s2-${p.paperId || idx}`,
          title: String(p.title),
          url: String(p.url),
          domain: 'semanticscholar.org',
          source_type: 'academic' as const,
          provider: p.venue ? `Semantic Scholar · ${p.venue}` : 'Semantic Scholar',
          snippet: typeof p.abstract === 'string' ? p.abstract.slice(0, 320).trim() : '',
          authors: authorList || undefined,
          year: p.year || undefined,
          trust_badge: 'ورقة علمية محكمة',
        };
      });
  };

  const fetchCrossrefSources = async (query: string, limit = 2) => {
    const url = `https://api.crossref.org/works?query=${encodeURIComponent(
      query
    )}&rows=${limit + 3}&sort=relevance&select=DOI,title,author,published,container-title,URL`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'LatshinAI/1.0 (mailto:support@latshin.ai)' },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return [];
    const json: any = await res.json();
    const items: any[] = json?.message?.items || [];
    const queryTokens = query
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 4 && !GENERIC_ACADEMIC_NOISE_TOKENS.has(t));
    const minMatch = queryTokens.length >= 2 ? 2 : 1;

    return items
      .filter((it) => {
        if (!Array.isArray(it?.title) || !it.title[0] || (!it.URL && !it.DOI)) return false;
        if (queryTokens.length === 0) return false;
        const titleLower = String(it.title[0]).toLowerCase();
        const matches = queryTokens.filter((t) => titleLower.includes(t)).length;
        return matches >= minMatch;
      })
      .slice(0, limit)
      .map((it, idx) => {
        const authors = Array.isArray(it.author)
          ? it.author
              .slice(0, 3)
              .map((a: any) => [a.given, a.family].filter(Boolean).join(' '))
              .filter(Boolean)
              .join(', ')
          : undefined;
        const year = it.published?.['date-parts']?.[0]?.[0];
        const journal = Array.isArray(it['container-title']) ? it['container-title'][0] : '';
        const targetUrl = it.URL || `https://doi.org/${it.DOI}`;
        return {
          id: `cr-${it.DOI || idx}`,
          title: String(it.title[0]),
          url: String(targetUrl),
          domain: 'doi.org',
          source_type: 'academic' as const,
          provider: journal ? `Crossref · ${journal}` : 'Crossref Academic',
          snippet: journal ? `Published in ${journal}${year ? ` (${year})` : ''}` : '',
          authors,
          year,
          trust_badge: 'مرجع أكاديمي DOI',
        };
      });
  };

  const fetchYouTubeExplanatoryVideos = async (
    searchQuery: string,
    isArabic: boolean,
    limit = 3
  ) => {
    const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(searchQuery)}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        'Accept-Language': isArabic ? 'ar,en-US;q=0.9,en;q=0.8' : 'en-US,en;q=0.9',
      },
      signal: AbortSignal.timeout(4800),
    });
    if (!res.ok) return [];
    const html = await res.text();
    const marker = 'var ytInitialData = ';
    const idx = html.indexOf(marker);
    if (idx === -1) return [];
    const start = idx + marker.length;
    const end = html.indexOf(';</script>', start);
    if (end === -1) return [];

    let data: any;
    try {
      data = JSON.parse(html.slice(start, end));
    } catch {
      return [];
    }

    const sections =
      data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
    const videos: Array<{
      id: string;
      video_id: string;
      title: string;
      url: string;
      embed_url: string;
      thumbnail: string;
      channel: string;
      duration?: string;
      views?: string;
      platform: 'youtube';
    }> = [];
    const seen = new Set<string>();

    for (const sec of sections) {
      for (const item of sec?.itemSectionRenderer?.contents || []) {
        const vr = item?.videoRenderer;
        if (!vr?.videoId || seen.has(vr.videoId)) continue;
        const duration = vr?.lengthText?.simpleText;
        if (!duration) continue;
        const title = Array.isArray(vr?.title?.runs)
          ? vr.title.runs.map((r: any) => r.text || '').join('').trim()
          : '';
        if (!title) continue;
        seen.add(vr.videoId);
        const channel = vr?.ownerText?.runs?.[0]?.text || vr?.longBylineText?.runs?.[0]?.text || 'YouTube';
        const views = vr?.shortViewCountText?.simpleText || undefined;
        videos.push({
          id: `yt-${vr.videoId}`,
          video_id: vr.videoId,
          title,
          url: `https://www.youtube.com/watch?v=${vr.videoId}`,
          embed_url: `https://www.youtube.com/embed/${vr.videoId}?autoplay=1&rel=0`,
          thumbnail: `https://i.ytimg.com/vi/${vr.videoId}/hqdefault.jpg`,
          channel: String(channel).trim(),
          duration: String(duration),
          views: views ? String(views) : undefined,
          platform: 'youtube',
        });
        if (videos.length >= limit) break;
      }
      if (videos.length >= limit) break;
    }

    return videos;
  };

  app.post('/api/research/discover', async (req, res) => {
    try {
      const rawQuery = String(req.body?.query || '').trim();
      const includeVideos = req.body?.includeVideos !== false;

      if (isMetaFollowUpQuery(rawQuery)) {
        return res.json({ query: '', intent: 'meta_followup', skippedMeta: true, sources: [], videos: [] });
      }

      const plan = buildSmartResearchPlan(rawQuery);
      const isArabic = /[\u0600-\u06FF]/.test(plan.core);
      const wikiOpts = { allowHistory: plan.explicitHistory, allowEthics: plan.explicitEthics };

      let rawSources: any[] = [];
      let videos: any[] = [];
      let detectedEnglishTitle: string | undefined;

      if (plan.intent === 'comparison' && plan.comparisonEntities) {
        const [entA, entB] = plan.comparisonEntities;
        const [wikiASettled, wikiBSettled, ghSettled, ytSettled] = await Promise.allSettled([
          fetchWikipediaSources(entA, /[\u0600-\u06FF]/.test(entA) ? 'ar' : 'en', 2, wikiOpts),
          fetchWikipediaSources(entB, /[\u0600-\u06FF]/.test(entB) ? 'ar' : 'en', 2, wikiOpts),
          plan.githubQueries[0] ? fetchGitHubLearningRepos(plan.githubQueries[0], 2) : Promise.resolve([]),
          includeVideos ? fetchYouTubeExplanatoryVideos(plan.youtubeQuery, isArabic, 3) : Promise.resolve([]),
        ]);

        if (wikiASettled.status === 'fulfilled') rawSources.push(...wikiASettled.value.sources);
        if (wikiBSettled.status === 'fulfilled') rawSources.push(...wikiBSettled.value.sources);
        if (ghSettled.status === 'fulfilled') rawSources.push(...ghSettled.value);
        if (ytSettled.status === 'fulfilled') videos = ytSettled.value;
      } else if (plan.intent === 'learning_tech') {
        const primaryArWiki = plan.arQueries[0]
          ? fetchWikipediaSources(plan.arQueries[0], 'ar', 2, wikiOpts)
          : Promise.resolve({ sources: [], englishTitle: undefined });
        const primaryEnWiki = plan.enQueries[0]
          ? fetchWikipediaByTitles(plan.enQueries.slice(0, 3), 'en')
          : Promise.resolve({ sources: [], englishTitle: undefined });
        const ghPromise = plan.githubQueries[0]
          ? fetchGitHubLearningRepos(plan.githubQueries[0], 3)
          : Promise.resolve([]);
        const devtoPromise = plan.devtoTags[0] ? fetchDevToArticles(plan.devtoTags[0], 1) : Promise.resolve([]);
        const ytPromise = includeVideos
          ? fetchYouTubeExplanatoryVideos(plan.youtubeQuery, isArabic, 3)
          : Promise.resolve([]);

        const [ghRes, enWikiRes, arWikiRes, devtoRes, ytRes] = await Promise.allSettled([
          ghPromise,
          primaryEnWiki,
          primaryArWiki,
          devtoPromise,
          ytPromise,
        ]);

        if (ghRes.status === 'fulfilled') rawSources.push(...ghRes.value);
        if (enWikiRes.status === 'fulfilled') rawSources.push(...enWikiRes.value.sources);
        if (arWikiRes.status === 'fulfilled') rawSources.push(...arWikiRes.value.sources);
        if (devtoRes.status === 'fulfilled') rawSources.push(...devtoRes.value);
        if (ytRes.status === 'fulfilled') videos = ytRes.value;
      } else {
        // Place / Medical / History / Academic / General
        const [primaryWikiSettled, osmSettled, ytSettled] = await Promise.allSettled([
          fetchWikipediaSources(plan.core, isArabic ? 'ar' : 'en', 3, wikiOpts),
          plan.intent === 'place' || plan.intent === 'general'
            ? fetchOpenStreetMapPlace(plan.core)
            : Promise.resolve({ sources: [], wikiHints: [] as Array<{ lang: 'ar' | 'en'; title: string }> }),
          includeVideos ? fetchYouTubeExplanatoryVideos(plan.youtubeQuery, isArabic, 3) : Promise.resolve([]),
        ]);

        const primaryWiki =
          primaryWikiSettled.status === 'fulfilled' ? primaryWikiSettled.value : { sources: [] };
        const osmData =
          osmSettled.status === 'fulfilled' ? osmSettled.value : { sources: [], wikiHints: [] };
        videos = ytSettled.status === 'fulfilled' ? ytSettled.value : [];
        detectedEnglishTitle = primaryWiki.englishTitle;

        if (includeVideos && videos.length === 0) {
          videos = await fetchYouTubeExplanatoryVideos(plan.core, isArabic, 3).catch(() => []);
        }
        if (includeVideos && videos.length === 0 && isArabic) {
          videos = await fetchYouTubeExplanatoryVideos(`وثائقي ${plan.core}`, isArabic, 3).catch(() => []);
        }

        // OSM direct Wikipedia hint (crucial for local names/villages like كركي لكي -> المعبدة)
        for (const hint of osmData.wikiHints) {
          const alreadyHave = primaryWiki.sources.some(
            (s) => s.title.toLowerCase() === hint.title.toLowerCase()
          );
          if (!alreadyHave) {
            const direct = await fetchWikipediaByTitles([hint.title], hint.lang).catch(() => ({
              sources: [],
              englishTitle: undefined,
            }));
            rawSources.push(...direct.sources);
            if (!detectedEnglishTitle && direct.englishTitle) {
              detectedEnglishTitle = direct.englishTitle;
            }
          }
        }

        rawSources.push(...primaryWiki.sources, ...osmData.sources);

        const detectedPlaceEntity = plan.isPlaceQuery || osmData.sources.length > 0;
        const allowAcademicPapers =
          !detectedPlaceEntity &&
          (plan.intent === 'academic_science' ||
            plan.intent === 'medical_health' ||
            (plan.intent === 'general' && Boolean(detectedEnglishTitle)));
        const academicTerm = detectedEnglishTitle || plan.core;

        const [enWikiSettled, s2Settled, crSettled] = await Promise.allSettled([
          isArabic && detectedEnglishTitle
            ? fetchWikipediaByTitles([detectedEnglishTitle], 'en')
            : Promise.resolve({ sources: [] }),
          allowAcademicPapers ? fetchSemanticScholarSources(academicTerm, 2) : Promise.resolve([]),
          allowAcademicPapers ? fetchCrossrefSources(academicTerm, 2) : Promise.resolve([]),
        ]);

        if (enWikiSettled.status === 'fulfilled') rawSources.push(...enWikiSettled.value.sources);
        if (s2Settled.status === 'fulfilled') rawSources.push(...s2Settled.value);
        if (crSettled.status === 'fulfilled') rawSources.push(...crSettled.value);
      }

      // Deduplicate by normalized URL and cap at 5 crisp sources
      const seenUrls = new Set<string>();
      const sources = rawSources
        .filter((s) => {
          if (!s?.url || !s?.title) return false;
          const norm = s.url.toLowerCase().replace(/\/+$/, '');
          if (seenUrls.has(norm)) return false;
          seenUrls.add(norm);
          return true;
        })
        .slice(0, 5)
        .map((s, idx) => ({
          ...s,
          index: idx + 1,
        }));

      res.json({
        query: plan.core,
        intent: plan.intent,
        sources,
        videos,
      });
    } catch (err: any) {
      console.error('Research discover error:', err?.message || err);
      res.status(200).json({ query: req.body?.query || '', sources: [], videos: [] });
    }
  });

  // Mount Vite in dev mode
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: process.env.DISABLE_HMR !== 'true' },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Server] Express + Vite running on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
});
