import React, { useMemo, useRef, useState } from 'react';
import {
  Maximize2,
  Copy,
  Check,
  Download,
  Film,
  Info,
  RefreshCw,
  AlertCircle,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Gauge,
} from 'lucide-react';
import { VideoMessageData } from '../../types';
import { downloadMediaSafely } from '../../services/higgsfieldApiService';
import { buildVideoSourceEntries, inferVideoMimeType, stripMediaFragment } from '../../utils/videoMime';

interface ChatVideoPlayerProps {
  video: VideoMessageData;
  isRtl?: boolean;
  onEnlarge?: (video: VideoMessageData) => void;
  onCopyPrompt?: (prompt: string) => void;
}

function formatChatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

const RATES = [1, 1.5, 2, 0.5] as const;

export const ChatVideoPlayer: React.FC<ChatVideoPlayerProps> = ({
  video,
  isRtl = false,
  onEnlarge,
  onCopyPrompt,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [copied, setCopied] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [recoveredBlobUrl, setRecoveredBlobUrl] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [detectedDims, setDetectedDims] = useState<{ w: number; h: number } | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);

  const sourceEntries = useMemo(() => {
    if (recoveredBlobUrl) {
      return [
        {
          src: recoveredBlobUrl,
          type: inferVideoMimeType(video.video_url, video.mime_type),
        },
      ];
    }
    return buildVideoSourceEntries(video.video_url, video.remote_url, video.mime_type);
  }, [recoveredBlobUrl, video.video_url, video.remote_url, video.mime_type]);

  const handleVerifiedDownload = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      await downloadMediaSafely({
        mediaType: 'video',
        url: video.video_url,
        remoteUrl: video.remote_url,
        tempFilename: video.temp_filename,
        filename: video.temp_filename || `latshin-chat-video-${Date.now()}.mp4`,
      });
    } finally {
      setIsDownloading(false);
    }
  };

  const handleVideoError = async () => {
    if (!recoveredBlobUrl && video.video_url) {
      try {
        const cleanUrl = stripMediaFragment(video.video_url);
        const qs = new URLSearchParams({ kind: 'video', url: cleanUrl });
        if (video.temp_filename) qs.set('tempFilename', video.temp_filename);
        const res = await fetch(`/api/media/download?${qs.toString()}`);
        if (res.ok) {
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          if (!ct.includes('html') && !ct.includes('json') && !ct.includes('xml')) {
            const rawBlob = await res.blob();
            if (rawBlob.size > 128) {
              const finalMime = inferVideoMimeType(video.video_url, video.mime_type || ct);
              const typedBlob = rawBlob.type === finalMime ? rawBlob : new Blob([rawBlob], { type: finalMime });
              setRecoveredBlobUrl(URL.createObjectURL(typedBlob));
              setVideoError(false);
              return;
            }
          }
        }
      } catch {}
    }
    setVideoError(true);
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(video.prompt);
    setCopied(true);
    if (onCopyPrompt) onCopyPrompt(video.prompt);
    setTimeout(() => setCopied(false), 2000);
  };

  const triggerOpenLightbox = () => {
    if (!onEnlarge) return;
    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
    }
    onEnlarge(video);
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

  const toggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (videoRef.current) {
      videoRef.current.muted = nextMuted;
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = Number(e.target.value);
    setCurrentTime(next);
    if (videoRef.current && Number.isFinite(next)) {
      videoRef.current.currentTime = next;
    }
  };

  const cycleRate = () => {
    const idx = RATES.indexOf(playbackRate as (typeof RATES)[number]);
    const next = RATES[(idx + 1) % RATES.length];
    setPlaybackRate(next);
    if (videoRef.current) {
      videoRef.current.playbackRate = next;
    }
  };

  const progressPct = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <div className="w-full max-w-[332px] glass-video-shell text-white my-1">
      {/* Glass Video Header Metadata */}
      <div className="glass-video-header text-[10px] text-slate-300">
        <div className="flex items-center gap-1.5 font-semibold min-w-0">
          <div className="w-5 h-5 rounded-lg bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center shrink-0">
            <Film className="w-3 h-3 text-emerald-300" />
          </div>
          <span className="font-mono text-emerald-300 truncate">{video.model || 'Video Studio'}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="glass-video-badge font-mono tabular-nums text-[9px] text-slate-300">
            {detectedDims ? `${detectedDims.w}×${detectedDims.h}` : video.aspect_ratio} · {video.duration}
          </span>
          {onEnlarge && (
            <button
              type="button"
              onClick={triggerOpenLightbox}
              className="glass-video-btn"
              title={isRtl ? 'عرض بملء الشاشة' : 'Open in fullscreen viewer'}
            >
              <Maximize2 className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Frosted Stage with HTML5 <video preload="auto"> (controlled via custom glassmorphic bar & lightbox) */}
      <div className="glass-video-stage min-h-[144px] group">
        {!videoError && sourceEntries.length > 0 ? (
          <>
            <video
              ref={videoRef}
              key={sourceEntries.map((s) => s.src).join('|')}
              preload="auto"
              playsInline
              muted={isMuted}
              loop
              poster={video.thumbnail || undefined}
              onClick={() => {
                if (onEnlarge) {
                  triggerOpenLightbox();
                } else {
                  togglePlayPause();
                }
              }}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onEnded={() => setIsPlaying(false)}
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
              onDurationChange={(e) => {
                const d = e.currentTarget.duration;
                if (Number.isFinite(d)) setDuration(d);
              }}
              onVolumeChange={(e) => setIsMuted(e.currentTarget.muted)}
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                if (Number.isFinite(v.duration)) setDuration(v.duration);
                if (v.videoWidth && v.videoHeight) {
                  setDetectedDims({ w: v.videoWidth, h: v.videoHeight });
                }
              }}
              onError={handleVideoError}
              className={`glass-video-element w-auto max-w-full h-auto max-h-[340px] object-contain mx-auto block ${
                onEnlarge ? 'cursor-zoom-in' : 'cursor-pointer'
              }`}
            >
              {sourceEntries.map((entry) => (
                <source key={entry.src} src={entry.src} type={entry.type} />
              ))}
            </video>

            {!isPlaying && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  togglePlayPause();
                }}
                aria-label={isRtl ? 'تشغيل الفيديو' : 'Play video'}
                className="absolute inset-0 m-auto w-11 h-11 rounded-2xl bg-slate-950/65 hover:bg-emerald-500/85 backdrop-blur-xl border border-white/20 hover:border-emerald-300/60 text-white flex items-center justify-center shadow-[0_8px_24px_rgba(0,0,0,0.5)] transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer"
              >
                <Play className="w-4.5 h-4.5 fill-white ml-0.5" />
              </button>
            )}

            {onEnlarge && (
              <button
                type="button"
                onClick={triggerOpenLightbox}
                className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 absolute top-2.5 left-2.5 px-2 py-1 rounded-xl bg-slate-950/75 backdrop-blur-xl border border-white/15 text-[9.5px] font-medium text-white flex items-center gap-1 shadow-lg cursor-pointer"
              >
                <Maximize2 className="w-2.5 h-2.5 text-cyan-300" />
                <span>{isRtl ? 'ملء الشاشة' : 'Lightbox'}</span>
              </button>
            )}
          </>
        ) : (
          <div className="w-full py-6 px-3 flex flex-col items-center justify-center text-center space-y-2">
            {video.thumbnail && (
              <img
                src={video.thumbnail}
                alt={video.prompt}
                referrerPolicy="no-referrer"
                className="w-auto max-w-full max-h-40 object-contain rounded-xl opacity-60 border border-white/10"
              />
            )}
            <div className="flex items-center gap-1 text-[10px] text-amber-300">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{isRtl ? 'تعذر تشغيل ملف الفيديو' : 'Unable to open video stream'}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setVideoError(false);
                videoRef.current?.load();
              }}
              className="px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-[9.5px] text-white flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              <span>{isRtl ? 'إعادة المحاولة' : 'Retry'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Synced Frosted Glass Transport Bar */}
      {!videoError && sourceEntries.length > 0 && (
        <div dir="ltr" className="glass-video-controls">
          <button
            type="button"
            onClick={togglePlayPause}
            className="glass-video-btn-accent"
            title={isPlaying ? (isRtl ? 'إيقاف مؤقت' : 'Pause') : (isRtl ? 'تشغيل' : 'Play')}
          >
            {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 ml-0.5" />}
          </button>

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
            className="glass-video-scrubber flex-1"
          />

          <span className="text-[9px] font-mono tabular-nums text-slate-300 shrink-0">
            {formatChatTime(currentTime)}/{formatChatTime(duration)}
          </span>

          <button
            type="button"
            onClick={cycleRate}
            className="h-7 px-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.16] border border-white/12 text-[9px] font-mono text-cyan-200 flex items-center gap-0.5 cursor-pointer shrink-0"
            title={isRtl ? 'سرعة التشغيل' : 'Speed'}
          >
            <Gauge className="w-2.5 h-2.5 text-cyan-300" />
            <span>{playbackRate}x</span>
          </button>

          <button
            type="button"
            onClick={toggleMute}
            className="glass-video-btn"
            title={isMuted ? (isRtl ? 'إلغاء الكتم' : 'Unmute') : (isRtl ? 'كتم' : 'Mute')}
          >
            {isMuted ? <VolumeX className="w-3 h-3 text-rose-300" /> : <Volume2 className="w-3 h-3 text-emerald-300" />}
          </button>
        </div>
      )}

      {/* Video Details, Prompt & Actions */}
      <div className="px-3 py-2.5 space-y-2 bg-slate-950/35">
        <p className="text-[11px] leading-relaxed text-slate-200 line-clamp-2">
          {video.prompt}
        </p>

        {video.notice && (
          <div className="flex items-start gap-1.5 p-2 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-[9px] text-emerald-200/90 leading-tight">
            <Info className="w-3 h-3 text-emerald-400 shrink-0 mt-0.5" />
            <span>{video.notice}</span>
          </div>
        )}

        <div className="flex items-center justify-between pt-1.5 border-t border-white/10 text-[10px] text-slate-400">
          <span className="font-mono text-[9px] text-slate-400 truncate max-w-[100px]">
            {sourceEntries[0]?.type || 'video/mp4'}
          </span>

          <div className="flex items-center gap-2">
            {onEnlarge && (
              <>
                <button
                  type="button"
                  onClick={triggerOpenLightbox}
                  className="hover:text-cyan-300 flex items-center gap-1 transition-colors cursor-pointer"
                  title={isRtl ? 'تكبير' : 'Expand'}
                >
                  <Maximize2 className="w-3 h-3" />
                  <span>{isRtl ? 'تكبير' : 'Expand'}</span>
                </button>
                <span>·</span>
              </>
            )}
            <button
              type="button"
              onClick={handleCopy}
              className="hover:text-white flex items-center gap-1 transition-colors cursor-pointer"
              title={isRtl ? 'نسخ البرومبت' : 'Copy prompt'}
            >
              {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? (isRtl ? 'تم النسخ' : 'Copied') : (isRtl ? 'نسخ' : 'Copy')}</span>
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={handleVerifiedDownload}
              disabled={isDownloading}
              className="text-emerald-300 hover:text-emerald-200 disabled:opacity-50 flex items-center gap-1 transition-colors cursor-pointer"
              title={isRtl ? 'تحميل الفيديو' : 'Download video'}
            >
              <Download className="w-3 h-3" />
              <span>{isDownloading ? (isRtl ? 'جاري التحميل...' : 'Saving...') : (isRtl ? 'تحميل' : 'Download')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
