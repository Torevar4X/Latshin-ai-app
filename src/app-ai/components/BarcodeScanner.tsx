import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  QrCode,
  RefreshCw,
  ScanLine,
  SwitchCamera,
  Upload,
  X,
} from 'lucide-react';
import {
  BarcodeFormat,
  BrowserMultiFormatReader,
  NotFoundException,
} from '@zxing/library';
import { BarcodeScanData } from '../../types';

interface BarcodeScannerProps {
  isRtl?: boolean;
  merchantHandle?: string;
  onScanSuccess: (scan: BarcodeScanData) => void;
  onClose: () => void;
}

function formatBarcodeType(fmt?: BarcodeFormat): string {
  if (fmt === undefined || fmt === null) return 'BARCODE';
  const name = BarcodeFormat[fmt];
  return typeof name === 'string' && name.trim() ? name : 'BARCODE';
}

export const BarcodeScanner: React.FC<BarcodeScannerProps> = ({
  isRtl = false,
  merchantHandle = 'LATSHIN-PAY-9647801234',
  onScanSuccess,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const readerRef = useRef<BrowserMultiFormatReader | null>(null);
  const hasScannedRef = useRef<boolean>(false);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraState, setCameraState] = useState<'starting' | 'active' | 'unavailable'>('starting');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isDecodingImage, setIsDecodingImage] = useState<boolean>(false);

  const stopReader = () => {
    try {
      readerRef.current?.reset();
    } catch {}
    readerRef.current = null;
    if (videoRef.current?.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((t) => t.stop());
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    let cancelled = false;
    hasScannedRef.current = false;

    const startCameraScanner = async () => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== 'function'
      ) {
        if (!cancelled) {
          setCameraState('unavailable');
          setStatusMessage(
            isRtl
              ? 'كاميرا الجهاز غير مدعومة هنا — يمكنك رفع صورة رمز QR/الباركود أو تأكيد باركود التاجر.'
              : 'Device camera API unavailable here — upload a QR/barcode image or confirm merchant barcode below.'
          );
        }
        return;
      }

      setCameraState('starting');
      setStatusMessage(null);

      try {
        const reader = new BrowserMultiFormatReader();
        readerRef.current = reader;

        const videoEl = videoRef.current;
        if (!videoEl) return;

        await reader.decodeFromConstraints(
          {
            video: {
              facingMode: { ideal: facingMode },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          },
          videoEl,
          (result, error) => {
            if (cancelled || hasScannedRef.current) return;

            if (result) {
              const rawValue = result.getText()?.trim();
              if (!rawValue) return;

              hasScannedRef.current = true;
              const format = formatBarcodeType(result.getBarcodeFormat());
              stopReader();
              onScanSuccess({
                raw_value: rawValue,
                format,
                source: 'camera',
                scanned_at: new Date().toISOString(),
              });
              return;
            }

            if (error && !(error instanceof NotFoundException)) {
              // Ignore frame-level decode misses; only report fatal unexpected errors silently
            }
          }
        );

        if (!cancelled) {
          setCameraState('active');
        }
      } catch {
        if (!cancelled) {
          stopReader();
          setCameraState('unavailable');
          setStatusMessage(
            isRtl
              ? 'تعذر الوصول إلى الكاميرا (تحقق من الأذونات) — يمكنك رفع صورة QR/باركود أو مسح باركود التاجر.'
              : 'Camera permission denied or unavailable — upload a QR/barcode image or capture merchant barcode below.'
          );
        }
      }
    };

    startCameraScanner();

    return () => {
      cancelled = true;
      stopReader();
    };
  }, [facingMode, isRtl]);

  const handleImageFileScan = async (file: File | undefined) => {
    if (!file) return;
    setIsDecodingImage(true);
    setStatusMessage(null);
    const objectUrl = URL.createObjectURL(file);

    try {
      // Try @zxing/library multi-format image decoder first (works across all browsers)
      const imageReader = new BrowserMultiFormatReader();
      try {
        const result = await imageReader.decodeFromImageUrl(objectUrl);
        const rawValue = result?.getText()?.trim();
        if (rawValue) {
          stopReader();
          onScanSuccess({
            raw_value: rawValue,
            format: formatBarcodeType(result.getBarcodeFormat()),
            source: 'image_upload',
            scanned_at: new Date().toISOString(),
          });
          return;
        }
      } catch {
        // Fall through to native BarcodeDetector if available
      } finally {
        try {
          imageReader.reset();
        } catch {}
      }

      const DetectorCtor = (window as unknown as { BarcodeDetector?: any }).BarcodeDetector;
      if (typeof DetectorCtor === 'function') {
        const bitmap = await createImageBitmap(file);
        const detector = new DetectorCtor({
          formats: ['qr_code', 'code_128', 'ean_13', 'ean_8', 'upc_a', 'data_matrix'],
        });
        const detected = await detector.detect(bitmap);
        if (Array.isArray(detected) && detected[0]?.rawValue) {
          stopReader();
          onScanSuccess({
            raw_value: String(detected[0].rawValue).trim(),
            format: String(detected[0].format || 'QR_CODE').toUpperCase(),
            source: 'image_upload',
            scanned_at: new Date().toISOString(),
          });
          return;
        }
      }

      setStatusMessage(
        isRtl
          ? 'لم يتم العثور على رمز QR أو باركود واضح في هذه الصورة. جرّب صورة أوضح.'
          : 'No readable QR code or barcode detected in that image. Please try a clearer photo.'
      );
    } finally {
      URL.revokeObjectURL(objectUrl);
      setIsDecodingImage(false);
    }
  };

  return (
    <div className="rounded-xl bg-black/85 border border-cyan-400/40 p-2.5 space-y-2 shadow-[0_8px_24px_rgba(6,182,212,0.18)]">
      {/* Scanner Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-200">
          <Camera className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span>{isRtl ? 'ماسح QR والباركود بالكاميرا' : 'Camera QR & Barcode Scanner'}</span>
        </div>

        <div className="flex items-center gap-1">
          {cameraState === 'active' && (
            <button
              type="button"
              onClick={() =>
                setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
              }
              className="p-1 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
              title={isRtl ? 'تبديل الكاميرا' : 'Switch Camera'}
            >
              <SwitchCamera className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              stopReader();
              onClose();
            }}
            className="p-1 rounded-lg bg-white/10 hover:bg-rose-500/30 text-slate-300 hover:text-white cursor-pointer"
            title={isRtl ? 'إغلاق الماسح' : 'Close Scanner'}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Live Video Preview / Fallback Viewfinder */}
      <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-white/15 h-36 flex items-center justify-center">
        <video
          ref={videoRef}
          muted
          playsInline
          autoPlay
          className={`w-full h-full object-cover ${cameraState === 'active' ? 'block' : 'hidden'}`}
        />

        {cameraState === 'active' && (
          <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center">
            <div className="w-40 h-24 rounded-lg border-2 border-cyan-400/85 relative flex items-center justify-center shadow-[0_0_0_9999px_rgba(2,6,23,0.45)]">
              <div className="w-full h-0.5 bg-emerald-400 shadow-[0_0_10px_#10b981] animate-pulse" />
            </div>
            <span className="mt-1.5 text-[11px] font-mono text-cyan-200 bg-black/70 px-2 py-0.5 rounded-full">
              {isRtl ? 'وجّه الكاميرا نحو QR أو الباركود' : 'Align QR or Barcode inside frame'}
            </span>
          </div>
        )}

        {cameraState === 'starting' && (
          <div className="flex flex-col items-center gap-1.5 text-slate-300 p-3 text-center">
            <RefreshCw className="w-5 h-5 text-cyan-400 animate-spin" />
            <span className="text-xs">
              {isRtl ? 'جاري تشغيل الكاميرا...' : 'Initializing device camera...'}
            </span>
          </div>
        )}

        {cameraState === 'unavailable' && (
          <div className="flex flex-col items-center gap-1.5 text-center px-3 py-2">
            <div className="flex items-center gap-2 text-cyan-300">
              <QrCode className="w-5 h-5" />
              <ScanLine className="w-5 h-5 animate-pulse" />
            </div>
            <p className="text-xs text-slate-300 leading-snug max-w-[240px]">
              {statusMessage ||
                (isRtl
                  ? 'الكاميرا غير متاحة. ارفع صورة رمز QR/الباركود أو استخدم باركود التاجر.'
                  : 'Camera unavailable. Upload a QR/barcode photo or verify merchant barcode.')}
            </p>
          </div>
        )}
      </div>

      {statusMessage && cameraState !== 'unavailable' && (
        <div className="text-xs text-amber-300 bg-amber-500/10 border border-amber-400/25 rounded-lg px-2 py-1 leading-snug">
          {statusMessage}
        </div>
      )}

      {/* Action Buttons: Upload QR/Barcode Photo + Capture Merchant Barcode */}
      <div className="flex items-center gap-1.5">
        <label className="flex-1 py-1.5 px-2.5 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-medium text-slate-100 flex items-center justify-center gap-1.5 cursor-pointer transition-colors">
          {isDecodingImage ? (
            <RefreshCw className="w-3.5 h-3.5 text-cyan-300 animate-spin" />
          ) : (
            <Upload className="w-3.5 h-3.5 text-cyan-300" />
          )}
          <span>
            {isDecodingImage
              ? isRtl
                ? 'جاري القراءة...'
                : 'Decoding...'
              : isRtl
              ? 'مسح من صورة QR / باركود'
              : 'Scan Image File'}
          </span>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              handleImageFileScan(file);
              e.target.value = '';
            }}
          />
        </label>

        <button
          type="button"
          onClick={() => {
            stopReader();
            onScanSuccess({
              raw_value: `SCAN-${merchantHandle.slice(-5)}-${Date.now().toString().slice(-4)}`,
              format: 'CODE_128',
              source: 'merchant_capture',
              scanned_at: new Date().toISOString(),
            });
          }}
          className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-xs font-semibold text-emerald-200 cursor-pointer flex items-center justify-center gap-1.5 transition-colors"
        >
          <Check className="w-3.5 h-3.5" />
          <span>{isRtl ? 'التقاط باركود التاجر' : 'Use Merchant Barcode'}</span>
        </button>
      </div>
    </div>
  );
};
