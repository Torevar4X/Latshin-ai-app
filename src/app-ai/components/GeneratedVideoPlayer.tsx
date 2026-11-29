import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Maximize2,
  RefreshCw,
  AlertCircle,
  Volume2,
  VolumeX,
  Play,
  Pause,
  Repeat,
  Gauge,
} from 'lucide-react';
import { buildVideoSourceEntries, inferVideoMimeType, stripMediaFragment } from '../../utils/videoMime';
import { getCachedMediaBlob } from '../../services/tempMediaCacheService';

export interface GeneratedVideoPlayerProps {
  mediaId?: string;
  src: string;
  fallbackSrc?: string;
  mimeType?: string;
  poster?: string;
  title?: string;
  providerBadge?: string;
  statusBadge?: React.ReactNode;
  aspectBadge?: string;
  autoPlay?: boolean;
  loop?: boolean;
  muted: boolean;
  onMutedChange: (muted: boolean) => void;
  onFullscreen?: () => void;
  onDimensionsDetected?: (width: number, height: number) => void;
  maxHeightClass?: string;
  isRtl?: boolean;
  className?: string;
}

function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

const PLAYBACK_RATES = [1, 1.5, 2, 0.5] as const;

export const GeneratedVideoPlayer: React.FC<GeneratedVideoPlayerProps> = ({
  mediaId,
  src,
  fallbackSrc,
  mimeType,
  poster,
  providerBadge,
  statusBadge,
  aspectBadge,
  autoPlay = false,
  loop = true,
  muted,
  onMutedChange,
  onFullscreen,
  onDimensionsDetected,
  maxHeightClass = 'max-h-72',
  isRtl = false,
  className = '',
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const blobUrlRef = useRef<string | null>(null);

  const [recoveredBlobSrc, setRecoveredBlobSrc] = useState<string | null>(null);
  const [recoveredMime, setRecoveredMime] = useState<string | undefined>(undefined);
  const [isBuffering, setIsBuffering] = useState<boolean>(true);
  const [hasError, setHasError] = useState<boolean>(false);
  const [errorDetail, setErrorDetail] = useState<string>('');
  const [detectedDims, setDetectedDims] = useState<{ w: number; h: number } | null>(null);
  const [reloadNonce, setReloadNonce] = useState<number>(0);

  // Custom frosted glass transport state synced with <video>
  const [isPlaying, setIsPlaying] = useState<boolean>(autoPlay);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [isLooping, setIsLooping] = useState<boolean>(loop);

  const revokeBlobUrl = () => {
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
  };

  useEffect(() => {
    revokeBlobUrl();
    setRecoveredBlobSrc(null);
    setRecoveredMime(undefined);
    setHasError(false);
    setErrorDetail('');
    setIsBuffering(Boolean(src || fallbackSrc));
    setDetectedDims(null);
    setCurrentTime(0);
    setDuration(0);
    setIsPlaying(autoPlay);

    return () => {
      revokeBlobUrl();
    };
  }, [src, fallbackSrc, mimeType, mediaId, autoPlay]);

  const sourceEntries = useMemo(() => {
    if (recoveredBlobSrc) {
      return [
        {
          src: recoveredBlobSrc,
          type: inferVideoMimeType(recoveredBlobSrc, recoveredMime || mimeType),
        },
      ];
    }
    return buildVideoSourceEntries(src, fallbackSrc, mimeType);
  }, [recoveredBlobSrc, recoveredMime, src, fallbackSrc, mimeType]);

  const activeMimeLabel = useMemo(() => {
    return sourceEntries[0]?.type || inferVideoMimeType(src, mimeType);
  }, [sourceEntries, src, mimeType]);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || sourceEntries.length === 0) return;
    vid.muted = muted;
    vid.loop = isLooping;
    vid.playbackRate = playbackRate;
    vid.load();
    if (autoPlay) {
      vid.play().catch(() => {});
    }
  }, [sourceEntries, reloadNonce, autoPlay]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = muted;
    }
  }, [muted]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.loop = isLooping;
    }
  }, [isLooping]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  // Attempt Blob-backed recovery via IndexedDB cache or server /api/media/download proxy with strict MIME validation
  const attemptBlobRecovery = async () => {
    try {
      let recoveredBlob: Blob | null = null;
      if (mediaId) {
        const cached = await getCachedMediaBlob(mediaId);
        if (
          cached &&
          cached.size > 128 &&
          !cached.type.includes('html') &&
          !cached.type.includes('xml') &&
          !cached.type.includes('json')
        ) {
          recoveredBlob = cached;
        }
      }

      if (!recoveredBlob) {
        const rawCandidate = stripMediaFragment(src || fallbackSrc || '');
        if (rawCandidate) {
          const qs = new URLSearchParams({ kind: 'video', url: rawCandidate });
          const res = await fetch(`/api/media/download?${qs.toString()}`);
          if (res.ok) {
            const ct = (res.headers.get('content-type') || '').toLowerCase();
            if (!ct.includes('html') && !ct.includes('json') && !ct.includes('xml') && !ct.includes('text/plain')) {
              const fetched = await res.blob();
              if (fetched && fetched.size > 128) {
                const headerMime = res.headers.get('X-Detected-Mime') || ct || mimeType || 'video/mp4';
                recoveredBlob = fetched.type.startsWith('video/')
                  ? fetched
                  : new Blob([fetched], { type: headerMime });
              }
            }
          }
        }
      }

      if (recoveredBlob) {
        const finalMime = recoveredBlob.type.startsWith('video/')
          ? recoveredBlob.type
          : inferVideoMimeType(src, mimeType);
        const typedBlob =
          recoveredBlob.type === finalMime ? recoveredBlob : new Blob([recoveredBlob], { type: finalMime });
        revokeBlobUrl();
        const objectUrl = URL.createObjectURL(typedBlob);
        blobUrlRef.current = objectUrl;
        setRecoveredMime(finalMime);
        setRecoveredBlobSrc(objectUrl);
        setHasError(false);
        setErrorDetail('');
        setIsBuffering(true);
        return true;
      }
    } catch {}
    return false;
  };

  const handleVideoError = async () => {
    if (!recoveredBlobSrc) {
      const recovered = await attemptBlobRecovery();
      if (recovered) return;
    }
    setIsBuffering(false);
    setHasError(true);
    setErrorDetail(
      isRtl
        ? 'تعذر فتح ملف الفيديو أو أن تنسيقه غير مدعوم من المتصفح'
        : 'Unable to open or decode the video stream with this MIME type'
    );
  };

  const handleRetry = async () => {
    setHasError(false);
    setErrorDetail('');
    setIsBuffering(true);
    const recovered = await attemptBlobRecovery();
    if (!recovered) {
      setReloadNonce((n) => n + 1);
    }
  };

  const togglePlayPause = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextTime = Number(e.target.value);
    setCurrentTime(nextTime);
    if (videoRef.current && Number.isFinite(nextTime)) {
      videoRef.current.currentTime = nextTime;
    }
  };

  const cyclePlaybackRate = () => {
    const idx = PLAYBACK_RATES.indexOf(playbackRate as (typeof PLAYBACK_RATES)[number]);
    const next = PLAYBACK_RATES[(idx + 1) % PLAYBACK_RATES.length];
    setPlaybackRate(next);
  };

  const progressPct = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;
  const showHeader = Boolean(providerBadge || statusBadge || aspectBadge || detectedDims || onFullscreen);

  return (
    <div className={`w-full glass-video-shell ${className}`}>
      {/* Frosted Glass Top Header Bar */}
      {showHeader && (
        <div className="glass-video-header">
          <div className="flex items-center gap-1.5 min-w-0">
            {aspectBadge && <span className="glass-video-badge tabular-nums text-slate-300">{aspectBadge}</span>}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {statusBadge}
            {onFullscreen && (
              <button
                type="button"
                onClick={onFullscreen}
                className="glass-video-btn"
                title={isRtl ? 'تكبير المعاينة' : 'Fullscreen preview'}
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Pure Glassmorphic HTML5 <video> Viewport (preload="auto" + explicit MIME <source>) */}
      <div className="glass-video-stage min-h-[168px] group">
        {sourceEntries.length > 0 && !hasError ? (
          <>
            <video
              ref={videoRef}
              key={`${sourceEntries.map((s) => s.src).join('|')}-${reloadNonce}`}
              preload="auto"
              playsInline
              autoPlay={autoPlay}
              muted={muted}
              loop={isLooping}
              poster={poster || undefined}
              onClick={togglePlayPause}
              onLoadStart={() => setIsBuffering(true)}
              onWaiting={() => setIsBuffering(true)}
              onCanPlay={() => setIsBuffering(false)}
              onLoadedData={() => setIsBuffering(false)}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onEnded={() => setIsPlaying(false)}
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
              onDurationChange={(e) => {
                const d = e.currentTarget.duration;
                if (Number.isFinite(d)) setDuration(d);
              }}
              onVolumeChange={(e) => {
                const v = e.currentTarget;
                if (v.muted !== muted) {
                  onMutedChange(v.muted);
                }
              }}
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                setIsBuffering(false);
                if (Number.isFinite(v.duration)) {
                  setDuration(v.duration);
                }
                if (v.videoWidth && v.videoHeight) {
                  setDetectedDims({ w: v.videoWidth, h: v.videoHeight });
                  onDimensionsDetected?.(v.videoWidth, v.videoHeight);
                }
              }}
              onError={handleVideoError}
              className={`glass-video-element w-auto max-w-full h-auto ${maxHeightClass} object-contain mx-auto block cursor-pointer`}
            >
              {sourceEntries.map((entry) => (
                <source key={entry.src} src={entry.src} type={entry.type} />
              ))}
              {isRtl
                ? 'متصفحك لا يدعم تشغيل الفيديو المدمج.'
                : 'Your browser does not support embedded HTML5 video playback.'}
            </video>

            {!isPlaying && !isBuffering && (
              <button
                type="button"
                onClick={togglePlayPause}
                aria-label={isRtl ? 'تشغيل الفيديو' : 'Play video'}
                className="absolute inset-0 m-auto w-12 h-12 rounded-2xl bg-slate-950/65 hover:bg-emerald-500/85 backdrop-blur-xl border border-white/20 hover:border-emerald-300/60 text-white flex items-center justify-center shadow-[0_8px_28px_rgba(0,0,0,0.5)] transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer"
              >
                <Play className="w-5 h-5 fill-white ml-0.5" />
              </button>
            )}

            {isBuffering && (
              <div className="absolute top-3 right-3 pointer-events-none px-2.5 py-1 rounded-full bg-slate-900/80 backdrop-blur-xl border border-white/15 flex items-center gap-1.5 text-[11px] text-slate-100 shadow-lg">
                <RefreshCw className="w-3 h-3 animate-spin text-cyan-300" />
                <span>{isRtl ? 'جاري التحميل...' : 'Buffering...'}</span>
              </div>
            )}
          </>
        ) : (
          <div className="w-full py-8 px-4 flex flex-col items-center justify-center text-center space-y-2.5 bg-slate-950/80">
            {poster && (
              <img
                src={poster}
                alt="Video preview poster"
                referrerPolicy="no-referrer"
                className="w-auto max-w-full max-h-36 object-contain rounded-xl opacity-55 border border-white/10"
              />
            )}
            <div className="flex items-center gap-1.5 text-[13px] text-amber-300 font-medium">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{errorDetail || (isRtl ? 'تعذر تشغيل ملف الفيديو' : 'Unable to play video file')}</span>
            </div>
            <button
              type="button"
              onClick={handleRetry}
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs text-white flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <RefreshCw className="w-3 h-3" />
              <span>{isRtl ? 'إعادة التحميل والتشغيل' : 'Reload Video'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Synced Glassmorphic Transport Control Strip (Sits cleanly below <video controls>) */}
      {sourceEntries.length > 0 && !hasError && (
        <div dir="ltr" className="glass-video-controls">
          <button
            type="button"
            onClick={togglePlayPause}
            className="glass-video-btn-accent"
            title={isPlaying ? (isRtl ? 'إيقاف مؤقت' : 'Pause') : (isRtl ? 'تشغيل' : 'Play')}
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
          </button>

          <div className="flex-1 flex items-center gap-2 min-w-0">
            <input
              type="range"
              min={0}
              max={duration > 0 ? duration : 1}
              step={0.05}
              value={Math.min(currentTime, duration > 0 ? duration : 1)}
              onChange={handleSeek}
              aria-label="Seek video"
              style={{
                background: `linear-gradient(to right, rgba(52, 211, 153, 0.9) ${progressPct}%, rgba(255, 255, 255, 0.14) ${progressPct}%)`,
              }}
              className="glass-video-scrubber"
            />
            <span className="text-[11px] font-mono tabular-nums text-slate-300 shrink-0 whitespace-nowrap">
              {formatTimecode(currentTime)} / {formatTimecode(duration)}
            </span>
          </div>

          <button
            type="button"
            onClick={cyclePlaybackRate}
            className="h-7 px-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.16] border border-white/12 text-[11px] font-mono tabular-nums text-cyan-200 flex items-center gap-1 transition-colors cursor-pointer shrink-0"
            title={isRtl ? 'سرعة التشغيل' : 'Playback speed'}
          >
            <Gauge className="w-3 h-3 text-cyan-300" />
            <span>{playbackRate}x</span>
          </button>

          <button
            type="button"
            onClick={() => setIsLooping((prev) => !prev)}
            className={`glass-video-btn ${
              isLooping ? '!bg-emerald-500/20 !border-emerald-400/40 !text-emerald-300' : 'text-slate-400'
            }`}
            title={isRtl ? 'تكرار تلقائي' : 'Toggle loop'}
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onMutedChange(!muted)}
            className="glass-video-btn"
            title={muted ? (isRtl ? 'إلغاء الكتم' : 'Unmute') : (isRtl ? 'كتم الصوت' : 'Mute')}
          >
            {muted ? <VolumeX className="w-3.5 h-3.5 text-rose-300" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-300" />}
          </button>
        </div>
      )}
    </div>
  );
};
