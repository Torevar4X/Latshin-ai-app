import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Download,
  RefreshCw,
  Copy,
  Check,
  Image as ImageIcon,
  Film,
} from 'lucide-react';
import { GeneratedVideoPlayer } from '../../app-ai/components/GeneratedVideoPlayer';
import { downloadMediaSafely } from '../../services/higgsfieldApiService';

export interface MediaLightboxItem {
  id: string;
  type: 'image' | 'video';
  src: string;
  fallbackSrc?: string;
  thumbnail?: string;
  mimeType?: string;
  title?: string;
  prompt?: string;
  aspectRatio?: string;
  provider?: string;
  model?: string;
  resolution?: string;
  duration?: string;
  tempFilename?: string;
  savedPath?: string;
}

interface MediaLightboxProps {
  isOpen: boolean;
  items: MediaLightboxItem[];
  initialIndex: number;
  onClose: () => void;
  isRtl?: boolean;
  onCopyPrompt?: (text: string) => void;
  onNotify?: (message: string) => void;
}

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 4;
const ZOOM_STEP = 0.35;

export const MediaLightbox: React.FC<MediaLightboxProps> = ({
  isOpen,
  items,
  initialIndex,
  onClose,
  isRtl = false,
  onCopyPrompt,
  onNotify,
}) => {
  const [currentIndex, setCurrentIndex] = useState<number>(initialIndex);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [naturalDims, setNaturalDims] = useState<{ w: number; h: number } | null>(null);
  const [isDownloading, setIsDownloading] = useState<boolean>(false);
  const [downloadDone, setDownloadDone] = useState<boolean>(false);
  const [copiedPrompt, setCopiedPrompt] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);

  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const didPanRef = useRef<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      const clamped = Math.max(0, Math.min(initialIndex, Math.max(0, items.length - 1)));
      setCurrentIndex(clamped);
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setNaturalDims(null);
      setDownloadDone(false);
    }
  }, [isOpen, initialIndex, items.length]);

  const currentItem = items[currentIndex] || null;
  const hasMultiple = items.length > 1;

  const resetTransform = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  const goToIndex = useCallback(
    (nextIndex: number) => {
      if (items.length === 0) return;
      const wrapped = ((nextIndex % items.length) + items.length) % items.length;
      setCurrentIndex(wrapped);
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setNaturalDims(null);
      setDownloadDone(false);
    },
    [items.length]
  );

  const handlePrev = useCallback(() => {
    goToIndex(currentIndex - 1);
  }, [currentIndex, goToIndex]);

  const handleNext = useCallback(() => {
    goToIndex(currentIndex + 1);
  }, [currentIndex, goToIndex]);

  const adjustZoom = useCallback((delta: number) => {
    setZoom((prev) => {
      const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number((prev + delta).toFixed(2))));
      if (next <= 1) {
        setPan({ x: 0, y: 0 });
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft' && hasMultiple) {
        e.preventDefault();
        if (isRtl) handleNext();
        else handlePrev();
      } else if (e.key === 'ArrowRight' && hasMultiple) {
        e.preventDefault();
        if (isRtl) handlePrev();
        else handleNext();
      } else if ((e.key === '+' || e.key === '=') && currentItem?.type === 'image') {
        e.preventDefault();
        adjustZoom(ZOOM_STEP);
      } else if (e.key === '-' && currentItem?.type === 'image') {
        e.preventDefault();
        adjustZoom(-ZOOM_STEP);
      } else if (e.key === '0') {
        e.preventDefault();
        resetTransform();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, hasMultiple, isRtl, handlePrev, handleNext, onClose, adjustZoom, resetTransform, currentItem?.type]);

  if (!isOpen || !currentItem) return null;

  const handleDownload = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    setDownloadDone(false);
    try {
      const result = await downloadMediaSafely({
        mediaType: currentItem.type,
        url: currentItem.src,
        remoteUrl: currentItem.fallbackSrc,
        tempFilename: currentItem.tempFilename,
        filename:
          currentItem.tempFilename ||
          `latshin-${currentItem.type}-${Date.now()}.${currentItem.type === 'video' ? 'mp4' : 'png'}`,
      });
      if (result.success) {
        setDownloadDone(true);
        onNotify?.(
          isRtl
            ? `تم تنزيل ${currentItem.type === 'video' ? 'الفيديو' : 'الصورة'}: ${result.filename || ''}`
            : `Downloaded ${currentItem.type}: ${result.filename || ''}`
        );
        setTimeout(() => setDownloadDone(false), 2500);
      } else {
        onNotify?.(
          result.error || (isRtl ? 'تعذر تنزيل الملف' : 'Unable to download media file')
        );
      }
    } finally {
      setIsDownloading(false);
    }
  };

  const handleCopyPromptClick = () => {
    if (!currentItem.prompt) return;
    navigator.clipboard.writeText(currentItem.prompt);
    setCopiedPrompt(true);
    onCopyPrompt?.(currentItem.prompt);
    setTimeout(() => setCopiedPrompt(false), 2000);
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (currentItem.type !== 'image') return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.22 : -0.22;
    adjustZoom(delta);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (currentItem.type !== 'image' || zoom <= 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    didPanRef.current = false;
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      didPanRef.current = true;
    }
    setPan({
      x: dragStartRef.current.panX + dx,
      y: dragStartRef.current.panY + dy,
    });
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const handleStageBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (didPanRef.current) {
      didPanRef.current = false;
      return;
    }
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  const zoomPercent = Math.round(zoom * 100);

  return createPortal(
    <div
      dir={isRtl ? 'rtl' : 'ltr'}
      role="dialog"
      aria-modal="true"
      aria-label={isRtl ? 'عارض الوسائط بملء الشاشة' : 'Full-screen media viewer'}
      className={`glass-lightbox-backdrop ${isRtl ? 'font-arabic' : ''}`}
    >
      {/* Top Frosted Toolbar */}
      <div className="px-3 sm:px-5 pt-3 pb-2 flex items-center justify-between gap-2 z-20 shrink-0">
        <div className="glass-lightbox-bar rounded-2xl px-3 py-1.5 flex items-center gap-2.5 min-w-0 max-w-[60vw]">
          <div
            className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 border ${
              currentItem.type === 'video'
                ? 'bg-emerald-500/20 border-emerald-400/35 text-emerald-300'
                : 'bg-cyan-500/20 border-cyan-400/35 text-cyan-300'
            }`}
          >
            {currentItem.type === 'video' ? (
              <Film className="w-3.5 h-3.5" />
            ) : (
              <ImageIcon className="w-3.5 h-3.5" />
            )}
          </div>

          <div className="min-w-0">
            <div className="text-xs font-semibold text-white truncate">
              {currentItem.title ||
                currentItem.model ||
                (currentItem.type === 'video'
                  ? isRtl
                    ? 'معاينة الفيديو'
                    : 'Video Preview'
                  : isRtl
                  ? 'معاينة الصورة'
                  : 'Image Preview')}
            </div>
            <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-400 tabular-nums">
              {hasMultiple && (
                <span className="text-cyan-300 font-semibold">
                  {currentIndex + 1} / {items.length}
                </span>
              )}
              {hasMultiple && (naturalDims || currentItem.aspectRatio) && <span>·</span>}
              {naturalDims ? (
                <span>
                  {naturalDims.w}×{naturalDims.h}px
                </span>
              ) : (
                currentItem.aspectRatio && <span>{currentItem.aspectRatio}</span>
              )}
              {currentItem.duration && (
                <>
                  <span>·</span>
                  <span>{currentItem.duration}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Zoom + Dedicated Download + Close Controls */}
        <div className="glass-lightbox-bar rounded-2xl p-1.5 flex items-center gap-1 sm:gap-1.5 shrink-0">
          {/* Zoom controls */}
          <div className="flex items-center gap-1 pr-1 border-r border-white/10">
            <button
              type="button"
              onClick={() => adjustZoom(-ZOOM_STEP)}
              disabled={zoom <= MIN_ZOOM}
              className="glass-video-btn disabled:opacity-35 disabled:pointer-events-none"
              title={isRtl ? 'تصغير' : 'Zoom out (-)'}
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>

            <span className="px-1.5 text-[10.5px] font-mono tabular-nums text-slate-200 min-w-[40px] text-center">
              {zoomPercent}%
            </span>

            <button
              type="button"
              onClick={() => adjustZoom(ZOOM_STEP)}
              disabled={zoom >= MAX_ZOOM}
              className="glass-video-btn disabled:opacity-35 disabled:pointer-events-none"
              title={isRtl ? 'تكبير' : 'Zoom in (+)'}
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>

            {zoom !== 1 && (
              <button
                type="button"
                onClick={resetTransform}
                className="glass-video-btn"
                title={isRtl ? 'إعادة الضبط (100%)' : 'Reset zoom (0)'}
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {currentItem.prompt && (
            <button
              type="button"
              onClick={handleCopyPromptClick}
              className="glass-video-btn"
              title={isRtl ? 'نسخ الوصف' : 'Copy prompt'}
            >
              {copiedPrompt ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          )}

          {/* Dedicated Download Option */}
          <button
            type="button"
            onClick={handleDownload}
            disabled={isDownloading}
            className="h-7 px-2.5 sm:px-3 rounded-xl bg-gradient-to-r from-emerald-600/90 to-cyan-600/90 hover:from-emerald-500 hover:to-cyan-500 disabled:opacity-60 border border-emerald-300/35 text-white text-[11px] font-semibold flex items-center gap-1.5 shadow-[0_0_16px_rgba(16,185,129,0.3)] transition-all cursor-pointer shrink-0"
            title={isRtl ? 'تنزيل الملف' : 'Download file'}
          >
            {isDownloading ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : downloadDone ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">
              {isDownloading
                ? isRtl
                  ? 'جاري الحفظ...'
                  : 'Saving...'
                : downloadDone
                ? isRtl
                  ? 'تم الحفظ'
                  : 'Saved'
                : isRtl
                ? 'تحميل'
                : 'Download'}
            </span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="glass-video-btn hover:bg-rose-500/25 hover:border-rose-400/40"
            title={isRtl ? 'إغلاق (Esc)' : 'Close (Esc)'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Centered Media Stage */}
      <div
        onClick={handleStageBackdropClick}
        onWheel={handleWheel}
        className="flex-1 relative flex items-center justify-center px-4 sm:px-14 py-2 overflow-hidden min-h-0"
      >
        {/* Previous Arrow */}
        {hasMultiple && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handlePrev();
            }}
            className="absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 z-20 w-10 h-10 sm:w-11 sm:h-11 rounded-2xl glass-lightbox-bar text-white hover:bg-white/20 hover:scale-105 active:scale-95 flex items-center justify-center transition-all cursor-pointer"
            title={isRtl ? 'السابق' : 'Previous'}
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}

        {/* Active Media Container */}
        {currentItem.type === 'image' ? (
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onDoubleClick={(e) => {
              e.stopPropagation();
              if (zoom > 1.05) {
                resetTransform();
              } else {
                setZoom(2);
              }
            }}
            className={`relative max-w-full max-h-full flex items-center justify-center rounded-2xl overflow-hidden ${
              zoom > 1
                ? isDragging
                  ? 'cursor-grabbing'
                  : 'cursor-grab'
                : 'cursor-zoom-in'
            }`}
          >
            <img
              key={currentItem.id + currentItem.src}
              src={currentItem.src}
              alt={currentItem.prompt || currentItem.title || 'Chat image'}
              referrerPolicy="no-referrer"
              draggable={false}
              onLoad={(e) => {
                const el = e.currentTarget;
                if (el.naturalWidth && el.naturalHeight) {
                  setNaturalDims({ w: el.naturalWidth, h: el.naturalHeight });
                }
              }}
              style={{
                transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
                transition: isDragging ? 'none' : 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
              className="max-w-[88vw] max-h-[68vh] sm:max-h-[72vh] w-auto h-auto object-contain rounded-2xl border border-white/15 shadow-[0_24px_60px_rgba(0,0,0,0.75)] bg-black/50"
            />
          </div>
        ) : (
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              transform: `scale(${zoom})`,
              transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
            className="w-full max-w-3xl flex items-center justify-center origin-center"
          >
            <GeneratedVideoPlayer
              key={`lightbox-video-${currentItem.id}-${currentItem.src}`}
              mediaId={currentItem.id}
              src={currentItem.src}
              fallbackSrc={currentItem.fallbackSrc}
              mimeType={currentItem.mimeType}
              poster={currentItem.thumbnail}
              providerBadge={currentItem.provider || currentItem.model || 'Video Studio'}
              aspectBadge={
                currentItem.aspectRatio
                  ? `${currentItem.aspectRatio}${currentItem.duration ? ` · ${currentItem.duration}` : ''}`
                  : currentItem.duration
              }
              autoPlay={true}
              loop={true}
              muted={isMuted}
              onMutedChange={setIsMuted}
              onDimensionsDetected={(w, h) => setNaturalDims({ w, h })}
              maxHeightClass="max-h-[58vh]"
              isRtl={isRtl}
            />
          </div>
        )}

        {/* Next Arrow */}
        {hasMultiple && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleNext();
            }}
            className="absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 z-20 w-10 h-10 sm:w-11 sm:h-11 rounded-2xl glass-lightbox-bar text-white hover:bg-white/20 hover:scale-105 active:scale-95 flex items-center justify-center transition-all cursor-pointer"
            title={isRtl ? 'التالي' : 'Next'}
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Bottom Caption + Multi-Item Thumbnail Strip */}
      <div className="px-3 sm:px-5 pb-3 pt-1 flex flex-col items-center gap-2 z-20 shrink-0">
        {currentItem.prompt && (
          <div className="glass-lightbox-bar rounded-xl px-3.5 py-2 max-w-2xl w-full text-center">
            <p className="text-[11px] text-slate-200 line-clamp-2 leading-relaxed">
              {currentItem.prompt}
            </p>
          </div>
        )}

        {hasMultiple && (
          <div className="glass-lightbox-bar rounded-2xl p-1.5 flex items-center gap-1.5 max-w-full overflow-x-auto">
            {items.map((item, idx) => {
              const isActive = idx === currentIndex;
              return (
                <button
                  key={`${item.id}-${idx}`}
                  type="button"
                  onClick={() => goToIndex(idx)}
                  className={`relative w-12 h-12 rounded-xl overflow-hidden border shrink-0 transition-all cursor-pointer ${
                    isActive
                      ? 'border-cyan-400 ring-2 ring-cyan-400/50 scale-105 shadow-[0_0_14px_rgba(34,211,238,0.4)]'
                      : 'border-white/15 opacity-60 hover:opacity-100'
                  }`}
                  title={item.title || item.prompt || `${item.type} ${idx + 1}`}
                >
                  {item.type === 'image' ? (
                    <img
                      src={item.src}
                      alt={item.title || ''}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : item.thumbnail ? (
                    <img
                      src={item.thumbnail}
                      alt={item.title || ''}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-slate-900 flex items-center justify-center text-emerald-300">
                      <Film className="w-4 h-4" />
                    </div>
                  )}
                  {item.type === 'video' && (
                    <span className="absolute bottom-0.5 right-0.5 w-4 h-4 rounded-md bg-black/75 border border-white/20 flex items-center justify-center text-emerald-300">
                      <Film className="w-2.5 h-2.5" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
