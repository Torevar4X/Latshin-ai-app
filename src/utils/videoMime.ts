/**
 * Video MIME-type inference & playable source utilities
 * Ensures `<video>` tags always provide an accurate `<source type="...">` attribute
 * alongside native `controls` and `preload="auto"`.
 */

const VIDEO_EXT_MIME_MAP: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.qt': 'video/quicktime',
  '.ogv': 'video/ogg',
  '.ogg': 'video/ogg',
  '.avi': 'video/x-msvideo',
  '.3gp': 'video/3gpp',
};

export interface VideoSourceEntry {
  src: string;
  type: string;
}

export function normalizeVideoMimeType(rawMime?: string | null): string | undefined {
  if (!rawMime || typeof rawMime !== 'string') return undefined;
  const cleaned = rawMime.split(';')[0].trim().toLowerCase();
  if (!cleaned) return undefined;
  if (cleaned === 'video/mp4' || cleaned === 'application/mp4') return 'video/mp4';
  if (cleaned === 'video/webm') return 'video/webm';
  if (cleaned === 'video/quicktime' || cleaned === 'video/mov') return 'video/quicktime';
  if (cleaned === 'video/ogg' || cleaned === 'application/ogg') return 'video/ogg';
  if (cleaned === 'video/x-msvideo' || cleaned === 'video/avi') return 'video/x-msvideo';
  if (cleaned.startsWith('video/')) return cleaned;
  return undefined;
}

export function inferVideoMimeType(src?: string | null, explicitMimeType?: string | null): string {
  const normalizedExplicit = normalizeVideoMimeType(explicitMimeType);
  if (normalizedExplicit) return normalizedExplicit;

  if (src && typeof src === 'string') {
    const trimmed = src.trim();
    if (trimmed.startsWith('data:')) {
      const dataMatch = trimmed.match(/^data:([^;,\s]+)/i);
      const normalizedDataMime = normalizeVideoMimeType(dataMatch?.[1]);
      if (normalizedDataMime) return normalizedDataMime;
    }

    // Check explicit format/mime query hints if present
    try {
      const parsed = new URL(trimmed, 'http://localhost');
      const qpMime =
        parsed.searchParams.get('mime') ||
        parsed.searchParams.get('mimeType') ||
        parsed.searchParams.get('contentType') ||
        parsed.searchParams.get('type');
      const normalizedQueryMime = normalizeVideoMimeType(qpMime);
      if (normalizedQueryMime) return normalizedQueryMime;

      const filenameParam = parsed.searchParams.get('filename') || '';
      const filenameDot = filenameParam.lastIndexOf('.');
      if (filenameDot >= 0) {
        const ext = filenameParam.slice(filenameDot).toLowerCase();
        if (VIDEO_EXT_MIME_MAP[ext]) return VIDEO_EXT_MIME_MAP[ext];
      }

      const pathLower = parsed.pathname.toLowerCase();
      for (const [ext, mime] of Object.entries(VIDEO_EXT_MIME_MAP)) {
        if (pathLower.endsWith(ext)) return mime;
      }
    } catch {
      const cleanPath = trimmed.split('#')[0].split('?')[0].toLowerCase();
      for (const [ext, mime] of Object.entries(VIDEO_EXT_MIME_MAP)) {
        if (cleanPath.endsWith(ext)) return mime;
      }
    }
  }

  return 'video/mp4';
}

export function stripMediaFragment(src: string): string {
  return src.split('#')[0].trim();
}

export function buildVideoSourceEntries(
  primarySrc?: string | null,
  fallbackSrc?: string | null,
  explicitMimeType?: string | null
): VideoSourceEntry[] {
  const seen = new Set<string>();
  const entries: VideoSourceEntry[] = [];

  for (const raw of [primarySrc, fallbackSrc]) {
    if (!raw || typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const dedupKey = stripMediaFragment(trimmed);
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);
    entries.push({
      src: trimmed,
      type: inferVideoMimeType(trimmed, explicitMimeType),
    });
  }

  return entries;
}
