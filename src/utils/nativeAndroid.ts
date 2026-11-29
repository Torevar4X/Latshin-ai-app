import { Capacitor } from '@capacitor/core';

const DEFAULT_NATIVE_API_BASE =
  'https://latshin-webadmin.vercel.app';

export function isNativeAndroidRuntime(): boolean {
  try {
    if (Capacitor.isNativePlatform()) return true;
  } catch {
    // Ignore when running purely in browser context
  }
  if (import.meta.env.VITE_ANDROID_STANDALONE === 'true') {
    return true;
  }
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('app') === 'android' || params.get('standalone') === '1') {
      return true;
    }
  }
  return false;
}

export function getNativeApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  return configured || DEFAULT_NATIVE_API_BASE;
}

let bridgeInstalled = false;

/**
 * Inside a compiled Capacitor Android APK, the WebView origin is https://localhost.
 * This bridge rewrites relative `/api/*` requests to the hosted Express backend URL
 * so chat proxy, web research, media generation, and storage routes work seamlessly.
 */
export function installNativeApiFetchBridge(): void {
  if (bridgeInstalled || typeof window === 'undefined') return;

  let isNative = false;
  try {
    isNative = Capacitor.isNativePlatform();
  } catch {
    isNative = false;
  }
  if (!isNative) return;

  bridgeInstalled = true;
  const originalFetch = window.fetch.bind(window);
  const apiBase = getNativeApiBaseUrl();

  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof input === 'string' && input.startsWith('/api/')) {
      return originalFetch(`${apiBase}${input}`, init);
    }
    if (input instanceof Request) {
      const url = input.url;
      if (url.startsWith(`${window.location.origin}/api/`)) {
        const rewritten = `${apiBase}${url.slice(window.location.origin.length)}`;
        return originalFetch(new Request(rewritten, input), init);
      }
    }
    return originalFetch(input, init);
  };
}
