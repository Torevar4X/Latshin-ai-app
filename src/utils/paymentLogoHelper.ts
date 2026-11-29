export interface PaymentLogoPreset {
  id: string;
  label: string;
  dataUrl: string;
}

const svgToDataUrl = (svg: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`;

export const PAYMENT_LOGO_PRESETS: PaymentLogoPreset[] = [
  {
    id: 'visa-mc',
    label: 'Visa / MC',
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 40">
        <rect width="64" height="40" rx="8" fill="#0f172a"/>
        <circle cx="26" cy="20" r="10" fill="#eb001b"/>
        <circle cx="38" cy="20" r="10" fill="#f79e1b" fill-opacity="0.9"/>
      </svg>
    `),
  },
  {
    id: 'zaincash',
    label: 'ZainCash',
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 40">
        <defs>
          <linearGradient id="zc" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#059669"/>
            <stop offset="100%" stop-color="#0ea5e9"/>
          </linearGradient>
        </defs>
        <rect width="64" height="40" rx="8" fill="url(#zc)"/>
        <text x="32" y="25" font-family="Arial,sans-serif" font-weight="bold" font-size="14" fill="#ffffff" text-anchor="middle">ZC</text>
      </svg>
    `),
  },
  {
    id: 'qicard',
    label: 'QiCard',
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 40">
        <rect width="64" height="40" rx="8" fill="#facc15"/>
        <text x="32" y="26" font-family="Arial,sans-serif" font-weight="900" font-size="17" fill="#0f172a" text-anchor="middle">Qi</text>
      </svg>
    `),
  },
  {
    id: 'apple-pay',
    label: 'Apple Pay',
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 40">
        <rect width="64" height="40" rx="8" fill="#111827"/>
        <text x="32" y="24" font-family="Arial,sans-serif" font-weight="bold" font-size="12" fill="#ffffff" text-anchor="middle">Pay</text>
      </svg>
    `),
  },
  {
    id: 'paypal',
    label: 'PayPal',
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 40">
        <rect width="64" height="40" rx="8" fill="#003087"/>
        <text x="32" y="26" font-family="Arial,sans-serif" font-weight="bold" font-style="italic" font-size="16" fill="#009cde" text-anchor="middle">PP</text>
      </svg>
    `),
  },
  {
    id: 'usdt',
    label: 'USDT',
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 40">
        <rect width="64" height="40" rx="8" fill="#26a17b"/>
        <text x="32" y="25" font-family="Arial,sans-serif" font-weight="bold" font-size="16" fill="#ffffff" text-anchor="middle">₮</text>
      </svg>
    `),
  },
  {
    id: 'scan-barcode',
    label: 'Scan Barcode',
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 40">
        <rect width="64" height="40" rx="8" fill="#0f172a"/>
        <path d="M12 14V10h6M46 10h6v4M12 26v4h6M46 30h6v-4" stroke="#22d3ee" stroke-width="2" fill="none" stroke-linecap="round"/>
        <rect x="19" y="13" width="2" height="14" fill="#e2e8f0"/>
        <rect x="23" y="13" width="4" height="14" fill="#e2e8f0"/>
        <rect x="29" y="13" width="2" height="14" fill="#e2e8f0"/>
        <rect x="33" y="13" width="3" height="14" fill="#e2e8f0"/>
        <rect x="38" y="13" width="2" height="14" fill="#e2e8f0"/>
        <rect x="42" y="13" width="3" height="14" fill="#e2e8f0"/>
        <line x1="15" y1="20" x2="49" y2="20" stroke="#10b981" stroke-width="1.6"/>
      </svg>
    `),
  },
  {
    id: 'mobile-card-qr',
    label: 'Mobile Card QR',
    dataUrl: svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 40">
        <rect width="64" height="40" rx="8" fill="#0f172a"/>
        <rect x="10" y="7" width="44" height="26" rx="4" fill="#1e293b" stroke="#38bdf8" stroke-width="1.5"/>
        <rect x="15" y="12" width="12" height="12" rx="2" fill="#f8fafc"/>
        <rect x="17" y="14" width="3" height="3" fill="#0f172a"/>
        <rect x="22" y="14" width="3" height="3" fill="#0f172a"/>
        <rect x="17" y="19" width="3" height="3" fill="#0f172a"/>
        <rect x="22" y="19" width="3" height="3" fill="#0f172a"/>
        <rect x="31" y="14" width="17" height="3" rx="1.5" fill="#38bdf8"/>
        <rect x="31" y="20" width="11" height="2.5" rx="1" fill="#94a3b8"/>
      </svg>
    `),
  },
];

export async function resizePaymentLogoFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) {
        reject(new Error('Empty image file'));
        return;
      }

      // Preserve crisp SVGs directly when small
      if (file.type === 'image/svg+xml' && rawDataUrl.length < 40000) {
        resolve(rawDataUrl);
        return;
      }

      const img = new window.Image();
      img.onload = () => {
        const maxDim = 128;
        const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
        const width = Math.max(1, Math.round((img.width || maxDim) * scale));
        const height = Math.max(1, Math.round((img.height || maxDim) * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/png', 0.92));
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export async function resizePaymentQrCodeFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read QR code image file'));
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) {
        reject(new Error('Empty QR code image file'));
        return;
      }

      // Preserve SVGs directly when reasonably sized
      if (file.type === 'image/svg+xml' && rawDataUrl.length < 80000) {
        resolve(rawDataUrl);
        return;
      }

      const img = new window.Image();
      img.onload = () => {
        const maxDim = 480;
        const scale = Math.min(1, maxDim / Math.max(img.width || maxDim, img.height || maxDim));
        const width = Math.max(1, Math.round((img.width || maxDim) * scale));
        const height = Math.max(1, Math.round((img.height || maxDim) * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/png', 0.96));
      };
      img.onerror = () => reject(new Error('Invalid QR code image file'));
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}
