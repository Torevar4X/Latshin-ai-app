// Saves generated media to the phone's gallery (Android/iOS) in a "Latshin AI" album.
import { Capacitor } from '@capacitor/core';
import { Media } from '@capacitor-community/media';

const ALBUM_NAME = 'Latshin AI';
let albumIdPromise: Promise<string | undefined> | null = null;

export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

async function ensureAlbum(): Promise<string | undefined> {
  if (Capacitor.getPlatform() !== 'android') return undefined; // iOS: camera roll, no album needed
  if (!albumIdPromise) {
    albumIdPromise = (async () => {
      const { path } = await Media.getAlbumsPath();
      const find = async () => (await Media.getAlbums()).albums.find((a) => a.name === ALBUM_NAME && a.identifier.startsWith(path));
      let album = await find();
      if (!album) {
        await Media.createAlbum({ name: ALBUM_NAME });
        album = await find();
      }
      return album?.identifier;
    })().catch((err) => {
      albumIdPromise = null;
      throw err;
    });
  }
  return albumIdPromise;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

/**
 * Saves an image or video to the gallery. `source` may be a Blob (preferred: already cached
 * on the device), an https URL or a data: URL. Returns false when not running natively.
 */
export async function saveToGallery(kind: 'image' | 'video', source: Blob | string, fileName: string): Promise<boolean> {
  if (!isNativeApp()) return false;
  const albumIdentifier = await ensureAlbum();
  const path = typeof source === 'string' ? source : await blobToDataUrl(source);
  const safeName = fileName.replace(/\.[a-z0-9]+$/i, '').replace(/[^\w؀-ۿ-]+/g, '_').slice(0, 60) || `latshin-${Date.now()}`;
  if (kind === 'video') await Media.saveVideo({ path, albumIdentifier, fileName: safeName });
  else await Media.savePhoto({ path, albumIdentifier, fileName: safeName });
  return true;
}
