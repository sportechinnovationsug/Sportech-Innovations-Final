import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Headphones,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  ExternalLink,
} from 'lucide-react';
import { ResolvedStreamSource } from '../../utils/streamEmbed';

interface PodcastAudioPlayerProps {
  title: string;
  speakerLine?: string;
  episodeTag?: string;
  coverImage?: string;
  resolvedSource: ResolvedStreamSource;
  fallbackBlobUrl?: string | null;
  autoPlay?: boolean;
  compact?: boolean;
}

const formatAudioTime = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

const SPEED_OPTIONS = [1, 1.25, 1.5, 2] as const;

export const PodcastAudioPlayer: React.FC<PodcastAudioPlayerProps> = ({
  title,
  speakerLine,
  episodeTag,
  coverImage,
  resolvedSource,
  fallbackBlobUrl,
  autoPlay = false,
  compact = false,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [muted, setMuted] = useState(false);

  const directSrc = useMemo(() => {
    if (resolvedSource.kind === 'audio' && resolvedSource.src) return resolvedSource.src;
    if (fallbackBlobUrl) return fallbackBlobUrl;
    return '';
  }, [resolvedSource, fallbackBlobUrl]);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
  }, [directSrc, resolvedSource.src]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play().catch(() => {});
    } else {
      el.pause();
    }
  };

  const skipBy = (delta: number) => {
    const el = audioRef.current;
    if (!el) return;
    const next = Math.max(0, Math.min(el.duration || duration || 0, el.currentTime + delta));
    el.currentTime = next;
    setCurrentTime(next);
  };

  const handleSeek = (val: number) => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = val;
    setCurrentTime(val);
  };

  const cycleRate = () => {
    const currentIdx = SPEED_OPTIONS.indexOf(playbackRate as (typeof SPEED_OPTIONS)[number]);
    const nextRate = SPEED_OPTIONS[(currentIdx + 1) % SPEED_OPTIONS.length];
    setPlaybackRate(nextRate);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextRate;
    }
  };

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      if (audioRef.current) audioRef.current.muted = next;
      return next;
    });
  };

  // Embedded Audio Provider (Spotify, SoundCloud, Apple Podcasts, Google Drive)
  if (!directSrc && resolvedSource.kind === 'iframe' && resolvedSource.src) {
    return (
      <div className="w-full bg-slate-950 text-white p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          {coverImage && (
            <img
              src={coverImage}
              alt={title}
              referrerPolicy="no-referrer"
              className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-cover border border-white/10 shrink-0"
            />
          )}
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-violet-300">
              <Headphones className="w-3.5 h-3.5 shrink-0" />
              <span>{resolvedSource.providerLabel}</span>
              {episodeTag && (
                <>
                  <span className="text-slate-600">·</span>
                  <span className="tabular-nums text-blue-300">{episodeTag}</span>
                </>
              )}
            </div>
            <h3 className="text-base sm:text-xl font-extrabold font-['Space_Grotesk'] text-white line-clamp-2">
              {title}
            </h3>
            {speakerLine && <p className="text-xs text-slate-300 truncate">{speakerLine}</p>}
          </div>
          {resolvedSource.watchUrl && (
            <a
              href={resolvedSource.watchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <span>Open in Provider</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>

        <div className="rounded-2xl overflow-hidden bg-slate-900 border border-white/10">
          <iframe
            src={resolvedSource.src}
            title={title}
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            loading="lazy"
            className={`w-full border-0 ${
              resolvedSource.providerLabel === 'Spotify Podcast'
                ? 'h-[152px] sm:h-[232px]'
                : 'h-[180px] sm:h-[220px]'
            }`}
          />
        </div>
      </div>
    );
  }

  // Custom HTML5 Audio Studio Deck
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className={`w-full bg-linear-to-br from-slate-950 via-[#13172e] to-slate-950 text-white ${compact ? 'p-4' : 'p-5 sm:p-7'} space-y-5`}>
      <audio
        ref={audioRef}
        src={directSrc || undefined}
        autoPlay={autoPlay}
        preload="metadata"
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          if (Number.isFinite(el.duration)) setDuration(el.duration);
          el.playbackRate = playbackRate;
          el.muted = muted;
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime);
        }}
      />

      <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5">
        <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-2xl overflow-hidden bg-slate-900 border border-white/15 shrink-0 shadow-lg">
          {coverImage ? (
            <img
              src={coverImage}
              alt={title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-violet-950">
              <Headphones className="w-10 h-10 text-violet-300" />
            </div>
          )}
          <div className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded-md bg-slate-950/85 border border-white/15 flex items-end gap-0.5 h-5">
            {[0.45, 0.9, 0.65, 1, 0.55].map((heightRatio, idx) => (
              <span
                key={idx}
                className={`w-0.5 rounded-full bg-violet-400 transition-all ${
                  isPlaying ? 'animate-pulse' : 'opacity-60'
                }`}
                style={{
                  height: `${Math.round((isPlaying ? heightRatio : 0.35) * 12)}px`,
                  animationDelay: `${idx * 120}ms`,
                }}
              />
            ))}
          </div>
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-violet-300">
            <Headphones className="w-3.5 h-3.5 shrink-0" />
            <span>{directSrc ? resolvedSource.providerLabel || 'Audio Studio Player' : 'Audio Pending'}</span>
            {episodeTag && (
              <>
                <span className="text-slate-600">·</span>
                <span className="tabular-nums text-blue-300">{episodeTag}</span>
              </>
            )}
          </div>
          <h3 className="text-lg sm:text-2xl font-extrabold font-['Space_Grotesk'] text-white leading-tight line-clamp-2">
            {title}
          </h3>
          {speakerLine && <p className="text-xs sm:text-sm text-slate-300 truncate">{speakerLine}</p>}
        </div>
      </div>

      {/* Transport Scrubber & Controls */}
      <div className="p-4 rounded-2xl bg-white/[0.06] border border-white/10 space-y-3">
        <div className="space-y-1.5">
          <input
            type="range"
            min={0}
            max={duration > 0 ? duration : 100}
            step={0.5}
            value={duration > 0 ? currentTime : 0}
            disabled={!directSrc || duration <= 0}
            onChange={(e) => handleSeek(Number(e.target.value))}
            aria-label="Audio playback progress"
            className="w-full accent-violet-500 cursor-pointer h-1.5 rounded-lg bg-slate-800"
          />
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
            <span>{formatAudioTime(currentTime)}</span>
            <div className="flex-1 mx-3 h-1 rounded-full bg-white/10 overflow-hidden hidden sm:block">
              <div
                className="h-full bg-linear-to-r from-[#245BFF] to-violet-500 transition-all duration-150"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span>{duration > 0 ? formatAudioTime(duration) : '--:--'}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!directSrc}
              onClick={() => skipBy(-15)}
              title="Rewind 15 seconds"
              className="px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="tabular-nums">15s</span>
            </button>

            <button
              type="button"
              disabled={!directSrc}
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
              className="w-11 h-11 rounded-full bg-[#245BFF] hover:bg-violet-600 text-white flex items-center justify-center shadow-lg cursor-pointer transition-colors disabled:opacity-40"
            >
              {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
            </button>

            <button
              type="button"
              disabled={!directSrc}
              onClick={() => skipBy(15)}
              title="Skip forward 15 seconds"
              className="px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
            >
              <span className="tabular-nums">15s</span>
              <RotateCw className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={cycleRate}
              title="Change playback speed"
              className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-mono font-bold tabular-nums cursor-pointer"
            >
              {playbackRate}x
            </button>
            <button
              type="button"
              onClick={toggleMute}
              title={muted ? 'Unmute' : 'Mute'}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
