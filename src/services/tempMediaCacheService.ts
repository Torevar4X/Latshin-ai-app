/**
 * Temporary Local Caching Layer for Mobile Simulator
 * - Persists generated image & video URIs and metadata in localStorage (short-lived temp store)
 * - Caches binary media Blobs in IndexedDB so previews and downloads stay reliable & instant
 * - Tracks final device persistence path (`savedPath`) when user clicks "Save to Device" or "Save to Path"
 */

export interface CachedTempMediaEntry {
  id: string;
  mediaType: 'image' | 'video';
  uri: string;
  remoteUrl?: string;
  tempFilename?: string;
  tempPath?: string;
  savedPath?: string;
  mimeType?: string;
  sizeBytes?: number;
  cachedAt: number;
  expiresAt: number;
  payload: Record<string, any>;
}

const IMAGE_CACHE_KEY = 'latshin_sim_temp_images_v1';
const VIDEO_CACHE_KEY = 'latshin_sim_temp_videos_v1';
const IDB_NAME = 'latshin_mobile_temp_cache';
const IDB_STORE = 'media_blobs';
const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours temporary simulator cache
const MAX_ITEMS_PER_KIND = 60;

function openBlobDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function cacheMediaBlob(id: string, blob: Blob): Promise<void> {
  if (!id || !blob || blob.size === 0) return;
  const db = await openBlobDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put({
        id,
        blob,
        mimeType: blob.type,
        sizeBytes: blob.size,
        cachedAt: Date.now(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getCachedMediaBlob(id: string): Promise<Blob | null> {
  if (!id) return null;
  const db = await openBlobDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(id);
      req.onsuccess = () => {
        const rec = req.result;
        resolve(rec?.blob instanceof Blob && rec.blob.size > 0 ? rec.blob : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function deleteCachedMediaBlob(id: string): Promise<void> {
  if (!id) return;
  const db = await openBlobDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function readStorageList(key: string): CachedTempMediaEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    const valid = parsed.filter(
      (item: any) =>
        item &&
        typeof item.id === 'string' &&
        typeof item.uri === 'string' &&
        (!item.expiresAt || item.expiresAt > now)
    );
    if (valid.length !== parsed.length) {
      localStorage.setItem(key, JSON.stringify(valid));
    }
    return valid;
  } catch {
    return [];
  }
}

function writeStorageList(key: string, items: CachedTempMediaEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(items.slice(0, MAX_ITEMS_PER_KIND)));
  } catch {
    try {
      // Trim oldest if quota tight
      localStorage.setItem(key, JSON.stringify(items.slice(0, 10)));
    } catch {}
  }
}

export function cacheGeneratedImageUri(imageItem: {
  id: string;
  url: string;
  remoteUrl?: string;
  tempFilename?: string;
  tempPath?: string;
  savedPath?: string;
  mimeType?: string;
  [k: string]: any;
}): void {
  const existing = readStorageList(IMAGE_CACHE_KEY);
  const now = Date.now();
  const entry: CachedTempMediaEntry = {
    id: imageItem.id,
    mediaType: 'image',
    uri: imageItem.url,
    remoteUrl: imageItem.remoteUrl,
    tempFilename: imageItem.tempFilename,
    tempPath: imageItem.tempPath,
    savedPath: imageItem.savedPath,
    mimeType: imageItem.mimeType,
    cachedAt: now,
    expiresAt: now + DEFAULT_TTL_MS,
    payload: imageItem,
  };
  const next = [entry, ...existing.filter((e) => e.id !== imageItem.id)];
  writeStorageList(IMAGE_CACHE_KEY, next);

  // Also pre-warm binary Blob in IndexedDB asynchronously
  if (typeof window !== 'undefined' && imageItem.url) {
    const fetchUrl =
      imageItem.tempFilename || imageItem.url.startsWith('/api/media/')
        ? `/api/media/download?kind=image&tempFilename=${encodeURIComponent(imageItem.tempFilename || '')}&url=${encodeURIComponent(imageItem.url)}`
        : imageItem.url;
    fetch(fetchUrl)
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (blob && blob.size > 64 && !blob.type.includes('html') && !blob.type.includes('json')) {
          cacheMediaBlob(imageItem.id, blob);
        }
      })
      .catch(() => {});
  }
}

export function cacheGeneratedVideoUri(videoItem: {
  id: string;
  videoUrl?: string;
  thumbnail: string;
  remoteUrl?: string;
  tempFilename?: string;
  tempPath?: string;
  savedPath?: string;
  mimeType?: string;
  [k: string]: any;
}): void {
  const uri = videoItem.videoUrl || videoItem.thumbnail;
  if (!uri) return;
  const resolvedMime =
    videoItem.mimeType ||
    (uri.toLowerCase().includes('.webm')
      ? 'video/webm'
      : uri.toLowerCase().includes('.mov')
      ? 'video/quicktime'
      : 'video/mp4');
  const existing = readStorageList(VIDEO_CACHE_KEY);
  const now = Date.now();
  const entry: CachedTempMediaEntry = {
    id: videoItem.id,
    mediaType: 'video',
    uri,
    remoteUrl: videoItem.remoteUrl,
    tempFilename: videoItem.tempFilename,
    tempPath: videoItem.tempPath,
    savedPath: videoItem.savedPath,
    mimeType: resolvedMime,
    cachedAt: now,
    expiresAt: now + DEFAULT_TTL_MS,
    payload: { ...videoItem, mimeType: resolvedMime },
  };
  const next = [entry, ...existing.filter((e) => e.id !== videoItem.id)];
  writeStorageList(VIDEO_CACHE_KEY, next);

  // Pre-warm verified video binary Blob in IndexedDB asynchronously for instant reliable playback & download
  if (typeof window !== 'undefined' && videoItem.videoUrl) {
    const fetchUrl =
      videoItem.tempFilename || videoItem.videoUrl.startsWith('/api/media/') || videoItem.videoUrl.startsWith('/assets/')
        ? `/api/media/download?kind=video&tempFilename=${encodeURIComponent(videoItem.tempFilename || '')}&url=${encodeURIComponent(videoItem.videoUrl)}`
        : videoItem.videoUrl;
    fetch(fetchUrl)
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (
          blob &&
          blob.size > 128 &&
          !blob.type.includes('html') &&
          !blob.type.includes('json') &&
          !blob.type.includes('xml') &&
          !blob.type.includes('text/plain')
        ) {
          const typed = blob.type.startsWith('video/')
            ? blob
            : new Blob([blob], { type: resolvedMime });
          cacheMediaBlob(videoItem.id, typed);
        }
      })
      .catch(() => {});
  }
}

export function markCachedMediaSaved(
  mediaType: 'image' | 'video',
  id: string,
  savedPath: string
): void {
  const key = mediaType === 'image' ? IMAGE_CACHE_KEY : VIDEO_CACHE_KEY;
  const existing = readStorageList(key);
  const next = existing.map((entry) =>
    entry.id === id
      ? {
          ...entry,
          savedPath,
          payload: { ...entry.payload, savedPath },
        }
      : entry
  );
  writeStorageList(key, next);
}

export function removeCachedMediaEntry(mediaType: 'image' | 'video', id: string): void {
  const key = mediaType === 'image' ? IMAGE_CACHE_KEY : VIDEO_CACHE_KEY;
  const existing = readStorageList(key);
  writeStorageList(
    key,
    existing.filter((e) => e.id !== id)
  );
  deleteCachedMediaBlob(id).catch(() => {});
}

export function getCachedGeneratedImages<T = any>(): T[] {
  return readStorageList(IMAGE_CACHE_KEY).map((e) => ({
    ...e.payload,
    id: e.id,
    url: e.uri,
    remoteUrl: e.remoteUrl,
    tempFilename: e.tempFilename,
    tempPath: e.tempPath,
    savedPath: e.savedPath,
    mimeType: e.mimeType || e.payload?.mimeType,
  })) as T[];
}

const LEGACY_SEED_VIDEO_MAP: Record<string, string> = {
  'reel-seed-1': '/assets/videos/seed_desert_hypercar.mp4',
  'reel-seed-2': '/assets/videos/seed_architecture_oasis.mp4',
  'reel-seed-3': '/assets/videos/seed_explorer_canyon.mp4',
  'reel-seed-4': '/assets/videos/seed_product_watch.mp4',
};

export function getCachedGeneratedVideos<T = any>(): T[] {
  return readStorageList(VIDEO_CACHE_KEY).map((e) => {
    const rawUri = e.uri || e.payload?.videoUrl || '';
    const healedUri =
      rawUri.includes('assets.mixkit.co') && LEGACY_SEED_VIDEO_MAP[e.id]
        ? LEGACY_SEED_VIDEO_MAP[e.id]
        : rawUri;
    return {
      ...e.payload,
      id: e.id,
      videoUrl: healedUri,
      remoteUrl: e.remoteUrl,
      tempFilename: e.tempFilename,
      tempPath: e.tempPath,
      savedPath: e.savedPath,
      mimeType: e.mimeType || e.payload?.mimeType || 'video/mp4',
    };
  }) as T[];
}
