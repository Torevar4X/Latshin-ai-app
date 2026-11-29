import React, { useState, useRef, useEffect, useCallback } from 'react';
import { getCachedMediaBlob } from '../../services/tempMediaCacheService';
import { 
  Play, 
  Copy, 
  Check, 
  Trash2, 
  ChevronLeft, 
  ChevronRight, 
  Film, 
  Maximize2, 
  Sparkles,
  Grid,
  Layers,
  Clock,
  Video,
  Scissors,
  Save
} from 'lucide-react';
import { inferVideoMimeType } from '../../utils/videoMime';

export type VideoTypeKey =
  | 'commercial_promo'  // فيديو إعلاني وترويجي
  | 'educational_sim'   // فيديو تعليمي ومحاكاة علمية
  | 'cinematic_drone'   // لقطة سينمائية ودرون
  | 'sketch_timelapse'  // تحريك سكيتش وتايم لابس
  | '3d_turntable'      // مجسم ثلاثي الأبعاد ودوران 360
  | 'vertical_reels'    // ريلز وشورتس سريع للميديا
  | 'ai_presenter'      // مقدم رقمي وشخصية ذكية
  | 'anime_vfx';        // أنمي ومؤثرات بصرية

export interface GeneratedReelItem {
  id: string;
  title: string;
  prompt: string;
  typeKey: VideoTypeKey;
  thumbnail: string;
  videoUrl?: string;
  remoteUrl?: string;
  tempFilename?: string;
  tempPath?: string;
  savedPath?: string;
  mimeType?: string;
  duration: string;
  durationSec: number;
  fps: string;
  aspectRatio: '9:16' | '16:9' | '1:1';
  cameraMotion: string;
  provider: string;
  hasAttachment?: boolean;
  attachmentName?: string;
  attachmentPreview?: string;
  motionStrength?: number;
  createdTime: string;
}


/** Shows the copy cached on this device (IndexedDB) when available, otherwise the network URL. */
const CachedImg: React.FC<{ id: string; src: string; alt: string; className?: string }> = ({ id, src, alt, className }) => {
  const [url, setUrl] = useState(src);
  useEffect(() => {
    let objectUrl: string | null = null;
    let alive = true;
    getCachedMediaBlob(id)
      .then((blob) => {
        if (alive && blob && blob.type.startsWith('image/')) {
          objectUrl = URL.createObjectURL(blob);
          setUrl(objectUrl);
        }
      })
      .catch(() => null);
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id, src]);
  return <img src={url} alt={alt} referrerPolicy="no-referrer" className={className} onError={() => url !== src && setUrl(src)} />;
};

export interface VideoHistoryCarouselProps {
  videos: GeneratedReelItem[];
  onSelectVideo: (video: GeneratedReelItem) => void;
  onEditVideo?: (video: GeneratedReelItem) => void;
  onSaveVideo?: (video: GeneratedReelItem) => void;
  onDeleteVideo?: (videoId: string) => void;
  onCopyPrompt?: (prompt: string, videoId: string) => void;
  copiedId?: string | null;
  isRtl?: boolean;
  videoTypeOptions?: Array<{
    id: string;
    labelEn: string;
    labelAr: string;
  }>;
  onGenerateNewClick?: () => void;
  /** 'image' renders the same cards for generated photos (no play button / duration). */
  mediaKind?: 'video' | 'image';
}

export const VideoHistoryCarousel: React.FC<VideoHistoryCarouselProps> = ({
  videos,
  onSelectVideo,
  onEditVideo,
  onSaveVideo,
  onDeleteVideo,
  onCopyPrompt,
  copiedId,
  isRtl = false,
  mediaKind = 'video',
  videoTypeOptions = [],
  onGenerateNewClick,
}) => {
  const isImage = mediaKind === 'image';
  const carouselRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [filterRatio, setFilterRatio] = useState<'all' | '9:16' | '16:9' | 'guided'>('all');
  const [viewLayout, setViewLayout] = useState<'carousel' | 'grid'>('carousel');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Drag-to-scroll support for touch & mouse simulation
  const [isDragging, setIsDragging] = useState(false);
  const [startX, setStartX] = useState(0);
  const [scrollLeftState, setScrollLeftState] = useState(0);
  const isPointerDown = useRef(false);

  // Filter videos based on selection
  const filteredVideos = videos.filter((v) => {
    if (filterRatio === '9:16') return v.aspectRatio === '9:16';
    if (filterRatio === '16:9') return v.aspectRatio === '16:9';
    if (filterRatio === 'guided') return Boolean(v.hasAttachment);
    return true;
  });

  // Check scroll boundary to enable/disable navigation chevrons
  const updateScrollStatus = useCallback(() => {
    const el = carouselRef.current;
    if (!el) return;

    const { scrollLeft, scrollWidth, clientWidth } = el;
    // In RTL, scrollLeft can be negative or inverted depending on browser engine
    const maxScroll = scrollWidth - clientWidth;
    const currentScroll = Math.abs(scrollLeft);

    setCanScrollLeft(currentScroll > 10);
    setCanScrollRight(currentScroll < maxScroll - 10);

    // Calculate currently centered/visible card index
    const cardWidth = 276; // 264px card + 12px gap
    if (cardWidth > 0) {
      const calculatedIndex = Math.min(
        Math.max(0, Math.round(currentScroll / cardWidth)),
        Math.max(0, filteredVideos.length - 1)
      );
      setActiveIndex(calculatedIndex);
    }
  }, [filteredVideos.length]);

  useEffect(() => {
    updateScrollStatus();
    const el = carouselRef.current;
    if (el) {
      el.addEventListener('scroll', updateScrollStatus, { passive: true });
      window.addEventListener('resize', updateScrollStatus);
      return () => {
        el.removeEventListener('scroll', updateScrollStatus);
        window.removeEventListener('resize', updateScrollStatus);
      };
    }
  }, [updateScrollStatus]);

  // Scroll to a specific card index
  const scrollToIndex = (index: number) => {
    const el = carouselRef.current;
    if (!el) return;

    const targetIndex = Math.max(0, Math.min(index, filteredVideos.length - 1));
    const cardWidth = 276;
    const scrollAmount = isRtl ? -targetIndex * cardWidth : targetIndex * cardWidth;

    el.scrollTo({
      left: scrollAmount,
      behavior: 'smooth',
    });
    setActiveIndex(targetIndex);
  };

  const handlePrev = () => {
    scrollToIndex(activeIndex - 1);
  };

  const handleNext = () => {
    scrollToIndex(activeIndex + 1);
  };

  // Mouse Drag handlers for fluid desktop testing of horizontal swipe
  const handleMouseDown = (e: React.MouseEvent) => {
    const el = carouselRef.current;
    if (!el) return;
    isPointerDown.current = true;
    setIsDragging(false);
    setStartX(e.pageX - el.offsetLeft);
    setScrollLeftState(el.scrollLeft);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isPointerDown.current) return;
    const el = carouselRef.current;
    if (!el) return;
    e.preventDefault();
    const x = e.pageX - el.offsetLeft;
    const walk = (x - startX) * 1.5; // swipe speed multiplier
    if (Math.abs(walk) > 5) {
      setIsDragging(true);
    }
    el.scrollLeft = scrollLeftState - walk;
  };

  const handleMouseUp = () => {
    isPointerDown.current = false;
    setTimeout(() => setIsDragging(false), 50);
  };

  // Resolve category label
  const getTypeLabel = (typeKey: VideoTypeKey) => {
    const found = videoTypeOptions.find((o) => o.id === typeKey);
    if (!found) return typeKey;
    return isRtl ? found.labelAr : found.labelEn;
  };

  return (
    <div className="space-y-3 select-none">
      {/* 1. CAROUSEL HEADER & VIEW CONTROLS */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-400">
            <Film className="w-3.5 h-3.5" />
          </div>
          <div>
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <span>{isImage ? (isRtl ? 'سجل الصور المولدة' : 'Your generated images') : isRtl ? 'سجل مقاطع الفيديو المولدة' : 'Generated Video Reels History'}</span>
            </div>
            <div className="text-xs text-slate-400 font-mono flex items-center gap-1.5">
              <span>{filteredVideos.length} {isImage ? (isRtl ? 'صور محفوظة' : 'images') : isRtl ? 'مقاطع مسجلة' : 'reels'}</span>
              {filteredVideos.length > 0 && viewLayout === 'carousel' && (
                <>
                  <span>·</span>
                  <span className="text-emerald-400">
                    {isRtl ? `${isImage ? 'صورة' : 'مقطع'} ${activeIndex + 1} من ${filteredVideos.length}` : `${activeIndex + 1} of ${filteredVideos.length}`}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Action Controls & Layout Switcher */}
        <div className="flex items-center gap-1.5">
          {/* Layout Toggle Button */}
          <div className="flex items-center bg-black/40 border border-white/10 rounded-lg p-0.5">
            <button
              onClick={() => setViewLayout('carousel')}
              className={`p-1 rounded-md text-xs transition-colors ${
                viewLayout === 'carousel'
                  ? 'bg-emerald-500/30 text-emerald-300 shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
              title={isRtl ? 'عرض كعرض أفقي متتالي (كاروسيل)' : 'Swipeable Carousel'}
            >
              <Layers className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setViewLayout('grid')}
              className={`p-1 rounded-md text-xs transition-colors ${
                viewLayout === 'grid'
                  ? 'bg-emerald-500/30 text-emerald-300 shadow-xs'
                  : 'text-slate-400 hover:text-white'
              }`}
              title={isRtl ? 'عرض كشبكة عمودية' : 'Vertical Grid'}
            >
              <Grid className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Carousel Arrows (only in carousel view) */}
          {viewLayout === 'carousel' && filteredVideos.length > 1 && (
            <div className="flex items-center gap-1">
              <button
                onClick={isRtl ? handleNext : handlePrev}
                disabled={isRtl ? !canScrollRight : !canScrollLeft}
                className="w-7 h-7 rounded-lg bg-black/40 border border-white/10 hover:border-white/20 disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center text-slate-300 hover:text-white transition-all cursor-pointer"
                title={isRtl ? 'التالي' : 'Previous'}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                onClick={isRtl ? handlePrev : handleNext}
                disabled={isRtl ? !canScrollLeft : !canScrollRight}
                className="w-7 h-7 rounded-lg bg-black/40 border border-white/10 hover:border-white/20 disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center text-slate-300 hover:text-white transition-all cursor-pointer"
                title={isRtl ? 'السابق' : 'Next'}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 2. CATEGORY / RATIO FILTER PILLS */}
      {videos.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-xs">
          <button
            onClick={() => {
              setFilterRatio('all');
              setActiveIndex(0);
            }}
            className={`px-2.5 py-1 rounded-lg font-medium transition-colors whitespace-nowrap cursor-pointer ${
              filterRatio === 'all'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                : 'text-slate-400 hover:text-slate-200 bg-white/5 border border-white/5'
            }`}
          >
            {isRtl ? 'الكل' : 'All'} ({videos.length})
          </button>
          <button
            onClick={() => {
              setFilterRatio('9:16');
              setActiveIndex(0);
            }}
            className={`px-2.5 py-1 rounded-lg font-medium transition-colors whitespace-nowrap cursor-pointer ${
              filterRatio === '9:16'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                : 'text-slate-400 hover:text-slate-200 bg-white/5 border border-white/5'
            }`}
          >
            {isImage ? (isRtl ? 'عمودي 9:16' : 'Portrait 9:16') : isRtl ? 'ريلز عمودي 9:16' : 'Vertical Reels (9:16)'}
          </button>
          <button
            onClick={() => {
              setFilterRatio('16:9');
              setActiveIndex(0);
            }}
            className={`px-2.5 py-1 rounded-lg font-medium transition-colors whitespace-nowrap cursor-pointer ${
              filterRatio === '16:9'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                : 'text-slate-400 hover:text-slate-200 bg-white/5 border border-white/5'
            }`}
          >
            {isImage ? (isRtl ? 'أفقي 16:9' : 'Landscape 16:9') : isRtl ? 'سينمائي 16:9' : 'Cinematic (16:9)'}
          </button>
          {!isImage && <button
            onClick={() => {
              setFilterRatio('guided');
              setActiveIndex(0);
            }}
            className={`px-2.5 py-1 rounded-lg font-medium transition-colors whitespace-nowrap cursor-pointer ${
              filterRatio === 'guided'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/30'
                : 'text-slate-400 hover:text-slate-200 bg-white/5 border border-white/5'
            }`}
          >
            {isRtl ? 'متحرك بصورة (Img2Video)' : 'Image-to-Video'}
          </button>}
        </div>
      )}

      {/* 3. MAIN CAROUSEL / GRID CONTENT */}
      {filteredVideos.length === 0 ? (
        <div className="glass-card rounded-2xl p-6 text-center border border-white/10 space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-400/20 text-emerald-400 mx-auto flex items-center justify-center">
            <Video className="w-6 h-6 opacity-80" />
          </div>
          <div className="space-y-1">
            <h4 className="text-xs font-semibold text-slate-200">
              {isImage ? (isRtl ? 'لا توجد صور بعد' : 'No images yet') : isRtl ? 'لا توجد مقاطع فيديو بعد' : 'No videos yet'}
            </h4>
            <p className="text-[13px] text-slate-400 max-w-xs mx-auto">
              {isImage
                ? isRtl
                  ? 'اكتب وصفاً بالأسفل لإنشاء أول صورة. تُحفظ صورك على جهازك تلقائياً.'
                  : 'Describe an image below to create your first one. Your images are kept on this device.'
                : isRtl
                  ? 'اكتب وصفاً بالأسفل لإنشاء أول فيديو. تُحفظ مقاطعك على جهازك تلقائياً.'
                  : 'Describe a video below to create your first one. Your videos are kept on this device.'}
            </p>
          </div>
          {onGenerateNewClick && (
            <button
              onClick={onGenerateNewClick}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-medium rounded-xl shadow-sm transition-all cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isImage ? (isRtl ? 'إنشاء صورة' : 'Create an image') : isRtl ? 'إنشاء فيديو' : 'Create a video'}</span>
            </button>
          )}
        </div>
      ) : viewLayout === 'carousel' ? (
        /* HORIZONTAL SWIPEABLE CAROUSEL */
        <div className="relative">
          <div
            ref={carouselRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            className={`flex gap-3 overflow-x-auto scrollbar-none snap-x snap-mandatory py-2 px-1 scroll-smooth cursor-grab ${
              isDragging ? 'cursor-grabbing select-none' : ''
            }`}
            style={{
              WebkitOverflowScrolling: 'touch',
            }}
          >
            {filteredVideos.map((reel, idx) => {
              const isCurrentActive = idx === activeIndex;

              return (
                <div
                  key={reel.id}
                  onClick={() => {
                    if (!isDragging) {
                      setActiveIndex(idx);
                    }
                  }}
                  className={`w-[264px] shrink-0 snap-start glass-card rounded-2xl overflow-hidden border transition-all duration-300 flex flex-col group relative ${
                    isCurrentActive
                      ? 'border-emerald-400/40 shadow-[0_4px_20px_rgba(16,185,129,0.18)] scale-[1.01]'
                      : 'border-white/10 opacity-90 hover:opacity-100 hover:border-white/20'
                  }`}
                >
                  {/* Thumbnail & Video Preview Area */}
                  <div
                    className="relative h-40 overflow-hidden cursor-pointer bg-slate-950"
                    onClick={(e) => {
                      if (!isDragging) {
                        e.stopPropagation();
                        onSelectVideo(reel);
                      }
                    }}
                  >
                    {reel.thumbnail ? (
                      <CachedImg
                        id={reel.id}
                        src={reel.thumbnail}
                        alt={reel.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : reel.videoUrl ? (
                      <video
                        preload="auto"
                        muted
                        playsInline
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      >
                        <source
                          src={`${reel.videoUrl}#t=0.1`}
                          type={inferVideoMimeType(reel.videoUrl, reel.mimeType)}
                        />
                      </video>
                    ) : null}

                    {/* Dark Scrim */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent pointer-events-none" />

                    {/* Play Button Overlay with Pulse Glow on Hover */}
                    {!isImage && <div className="absolute inset-0 flex items-center justify-center">
                      <div className="w-11 h-11 rounded-full bg-emerald-500/85 backdrop-blur-md border border-emerald-300/60 flex items-center justify-center text-white shadow-[0_0_20px_rgba(16,185,129,0.5)] group-hover:scale-110 active:scale-95 transition-all">
                        <Play className="w-4 h-4 fill-white ml-0.5" />
                      </div>
                    </div>}

                    {/* Top Floating Badges */}
                    <div className="absolute top-2 right-2 flex items-center gap-1.5">
                      <span className="bg-black/65 backdrop-blur-md border border-white/20 text-white text-[11px] px-2 py-0.5 rounded-full font-mono">
                        {reel.aspectRatio}
                      </span>
                      {reel.duration && <span className="bg-black/65 backdrop-blur-md border border-white/20 text-white text-[11px] px-2 py-0.5 rounded-full font-mono">
                        {reel.duration}
                      </span>}
                      {reel.hasAttachment && (
                        <span className="bg-cyan-500/40 backdrop-blur-md border border-cyan-400/50 text-cyan-200 text-[11px] px-2 py-0.5 rounded-full font-mono">
                          Img2Video
                        </span>
                      )}
                    </div>

                    {/* Bottom Left Badge (Category) */}
                    <div className="absolute bottom-2 left-2">
                      <span className="bg-emerald-600/80 backdrop-blur-md border border-emerald-400/40 text-white text-[11px] px-2.5 py-0.5 rounded-full font-medium shadow-xs">
                        {isImage ? (isRtl ? 'صورة' : 'Image') : getTypeLabel(reel.typeKey)}
                      </span>
                    </div>

                    {/* Quick Lightbox Enlarge trigger */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectVideo(reel);
                      }}
                      className="absolute bottom-2 right-2 p-1.5 rounded-full bg-black/60 hover:bg-black/80 text-white/80 hover:text-white transition-colors"
                      title={isRtl ? 'تكبير' : 'Enlarge'}
                    >
                      <Maximize2 className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Card Body */}
                  <div className="p-3 flex-1 flex flex-col justify-between space-y-2">
                    <div className="space-y-1">
                      <h5 className="text-[13px] font-semibold text-white line-clamp-1">
                        {reel.title || (isRtl ? 'ريل سينمائي مخصص' : 'Cinematic Video Reel')}
                      </h5>
                      <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed">
                        {reel.prompt}
                      </p>
                    </div>

                    {/* Metadata line without pill enclosures */}
                    <div className="text-[11px] text-slate-400 font-mono flex items-center gap-1.5 flex-wrap pt-1 border-t border-white/10">
                      {!isImage && (
                        <>
                          <span>{reel.fps}</span>
                          <span>·</span>
                          <span className="truncate max-w-[100px]">{reel.cameraMotion}</span>
                          <span>·</span>
                        </>
                      )}
                      {isImage && reel.aspectRatio && (
                        <>
                          <span>{reel.aspectRatio}</span>
                          <span>·</span>
                        </>
                      )}
                      <span className="text-slate-500">{reel.createdTime}</span>
                    </div>

                    {/* Card Actions Footer */}
                    <div className="flex items-center justify-between pt-1 text-xs text-slate-300">
                      {/* Play & Edit actions */}
                      <div className="flex items-center gap-2">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectVideo(reel);
                          }}
                          className="text-emerald-300 hover:text-emerald-200 font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          {isImage ? <Maximize2 className="w-3 h-3" /> : <Play className="w-3 h-3 fill-emerald-300" />}
                          <span>{isImage ? (isRtl ? 'عرض' : 'View') : isRtl ? 'تشغيل' : 'Play'}</span>
                        </button>

                        {onEditVideo && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditVideo(reel);
                            }}
                            className="text-cyan-300 hover:text-cyan-200 font-semibold flex items-center gap-1 transition-colors cursor-pointer bg-cyan-500/10 hover:bg-cyan-500/20 px-1.5 py-0.5 rounded-md border border-cyan-400/30"
                            title={isRtl ? 'تحرير المقطع في صانع الموشن جرافيك' : 'Edit in Motion Graphics Creator'}
                          >
                            <Sparkles className="w-2.5 h-2.5" />
                            <span>{isRtl ? 'موشن' : 'Motion'}</span>
                          </button>
                        )}
                      </div>

                      {/* Right action icons */}
                      <div className="flex items-center gap-2">
                        {onSaveVideo && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onSaveVideo(reel);
                            }}
                            className={`flex items-center gap-1 transition-colors px-1.5 py-0.5 rounded-md border ${
                              reel.savedPath
                                ? 'text-emerald-300 border-emerald-400/35 bg-emerald-500/15'
                                : 'text-slate-300 hover:text-white border-white/15 bg-white/5 hover:bg-white/10'
                            }`}
                            title={isRtl ? 'حفظ في المعرض' : 'Save to gallery'}
                          >
                            <Save className="w-2.5 h-2.5" />
                            <span className="text-[11px]">{reel.savedPath ? (isRtl ? 'محفوظ' : 'Saved') : isRtl ? 'حفظ' : 'Save'}</span>
                          </button>
                        )}
                        {/* Copy Prompt */}
                        {onCopyPrompt && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onCopyPrompt(reel.prompt, reel.id);
                            }}
                            className="hover:text-white flex items-center gap-1 transition-colors p-1"
                            title={isRtl ? 'نسخ البرومبت' : 'Copy prompt'}
                          >
                            {copiedId === reel.id ? (
                              <Check className="w-3 h-3 text-emerald-400" />
                            ) : (
                              <Copy className="w-3 h-3 text-slate-400 hover:text-white" />
                            )}
                            <span className="text-[11px]">{isRtl ? 'نسخ' : 'Copy'}</span>
                          </button>
                        )}

                        {/* Delete confirmation or icon */}
                        {onDeleteVideo && (
                          confirmDeleteId === reel.id ? (
                            <div className="flex items-center gap-1 bg-red-950/80 border border-red-500/40 rounded px-1.5 py-0.5">
                              <span className="text-[11px] text-red-200">{isRtl ? 'حذف؟' : 'Delete?'}</span>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDeleteVideo(reel.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="text-[11px] font-bold text-red-400 hover:text-red-300 underline"
                              >
                                {isRtl ? 'نعم' : 'Yes'}
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmDeleteId(null);
                                }}
                                className="text-[11px] text-slate-400 hover:text-white"
                              >
                                {isRtl ? 'إلغاء' : 'No'}
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmDeleteId(reel.id);
                              }}
                              className="text-slate-500 hover:text-red-400 p-1 transition-colors"
                              title={isRtl ? 'حذف من السجل' : 'Delete from history'}
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 4. CAROUSEL PAGINATION DOTS */}
          {filteredVideos.length > 1 && (
            <div className="flex items-center justify-center gap-1.5 pt-2">
              {filteredVideos.map((_, i) => (
                <button
                  key={i}
                  onClick={() => scrollToIndex(i)}
                  className={`transition-all duration-300 cursor-pointer ${
                    i === activeIndex
                      ? 'w-5 h-1.5 bg-emerald-400 rounded-full shadow-[0_0_8px_rgba(16,185,129,0.5)]'
                      : 'w-1.5 h-1.5 bg-white/20 hover:bg-white/40 rounded-full'
                  }`}
                  aria-label={`Go to slide ${i + 1}`}
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        /* VERTICAL GRID VIEW OPTION */
        <div className="grid grid-cols-1 gap-3">
          {filteredVideos.map((reel) => (
            <div key={reel.id} className="glass-card rounded-2xl overflow-hidden border border-white/10 group">
              <div className="relative overflow-hidden cursor-pointer bg-slate-950 h-40" onClick={() => onSelectVideo(reel)}>
                {reel.thumbnail ? (
                  <CachedImg
                    id={reel.id}
                    src={reel.thumbnail}
                    alt={reel.title}
                    className="w-full h-40 object-cover group-hover:scale-102 transition-transform duration-300" 
                  />
                ) : reel.videoUrl ? (
                  <video
                    preload="auto"
                    muted
                    playsInline
                    className="w-full h-40 object-cover group-hover:scale-102 transition-transform duration-300"
                  >
                    <source
                      src={`${reel.videoUrl}#t=0.1`}
                      type={inferVideoMimeType(reel.videoUrl, reel.mimeType)}
                    />
                  </video>
                ) : null}

                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent pointer-events-none" />

                {!isImage && <div className="absolute inset-0 flex items-center justify-center">
                  <div className="w-11 h-11 rounded-full bg-emerald-500/80 backdrop-blur-md border border-emerald-300/60 flex items-center justify-center text-white shadow-[0_0_20px_rgba(16,185,129,0.5)] group-hover:scale-110 transition-transform">
                    <Play className="w-4 h-4 fill-white ml-0.5" />
                  </div>
                </div>}

                <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                  <span className="bg-black/60 backdrop-blur-md border border-white/20 text-white text-[11px] px-2 py-0.5 rounded-full font-mono">
                    {reel.aspectRatio}
                  </span>
                  {reel.duration && <span className="bg-black/60 backdrop-blur-md border border-white/20 text-white text-[11px] px-2 py-0.5 rounded-full font-mono">
                    {reel.duration}
                  </span>}
                  {reel.hasAttachment && (
                    <span className="bg-cyan-500/40 backdrop-blur-md border border-cyan-400/50 text-cyan-200 text-[11px] px-2 py-0.5 rounded-full font-mono">
                      Img2Video
                    </span>
                  )}
                </div>

                <div className="absolute bottom-2.5 left-2.5">
                  <span className="bg-emerald-600/80 backdrop-blur-md border border-emerald-400/40 text-white text-xs px-2.5 py-0.5 rounded-full font-semibold shadow-sm">
                    {isImage ? (isRtl ? 'صورة' : 'Image') : getTypeLabel(reel.typeKey)}
                  </span>
                </div>
              </div>

              <div className="p-3 space-y-2">
                <p className="text-[13px] text-slate-100 line-clamp-2 leading-relaxed">
                  {reel.prompt}
                </p>

                <div className="flex items-center justify-between pt-1 border-t border-white/10 text-xs text-slate-400">
                  <span className="font-mono">{isImage ? `${reel.aspectRatio} · ${reel.createdTime}` : `${reel.fps} · ${reel.cameraMotion}`}</span>
                  
                  <div className="flex items-center gap-2">
                    {onSaveVideo && (
                      <>
                        <button
                          onClick={() => onSaveVideo(reel)}
                          className="text-emerald-300 hover:text-emerald-200 flex items-center gap-1 font-medium transition-colors cursor-pointer"
                          title={isRtl ? 'حفظ في المعرض' : 'Save to gallery'}
                        >
                          <Save className="w-3 h-3" />
                          <span>{isRtl ? 'حفظ' : 'Save'}</span>
                        </button>
                        <span>·</span>
                      </>
                    )}
                    {onCopyPrompt && (
                      <button
                        onClick={() => onCopyPrompt(reel.prompt, reel.id)}
                        className="hover:text-white flex items-center gap-1 transition-colors"
                        title={isRtl ? 'نسخ البرومبت' : 'Copy prompt'}
                      >
                        {copiedId === reel.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        <span>{isRtl ? 'نسخ' : 'Copy'}</span>
                      </button>
                    )}
                    <span>·</span>
                    <button
                      onClick={() => onSelectVideo(reel)}
                      className="text-emerald-300 hover:text-emerald-200 flex items-center gap-1 font-medium transition-colors cursor-pointer"
                    >
                      {isImage ? <Maximize2 className="w-3 h-3" /> : <Play className="w-3 h-3 fill-emerald-300" />}
                      <span>{isImage ? (isRtl ? 'عرض' : 'View') : isRtl ? 'تشغيل' : 'Play'}</span>
                    </button>
                    {onDeleteVideo && (
                      confirmDeleteId === reel.id ? (
                        <div className="flex items-center gap-1 bg-red-950/80 border border-red-500/40 rounded px-1.5 py-0.5">
                          <span className="text-[11px] text-red-200">{isRtl ? 'حذف؟' : 'Delete?'}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteVideo(reel.id);
                              setConfirmDeleteId(null);
                            }}
                            className="text-[11px] font-bold text-red-400 hover:text-red-300 underline cursor-pointer"
                          >
                            {isRtl ? 'نعم' : 'Yes'}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteId(null);
                            }}
                            className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
                          >
                            {isRtl ? 'إلغاء' : 'No'}
                          </button>
                        </div>
                      ) : (
                        <>
                          <span>·</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteId(reel.id);
                            }}
                            className="hover:text-red-400 flex items-center gap-1 transition-colors text-slate-500 cursor-pointer"
                            title={isRtl ? 'حذف' : 'Delete'}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </>
                      )
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
