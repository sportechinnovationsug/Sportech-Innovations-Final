import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  ExternalLink,
} from 'lucide-react';
import { ResolvedStreamSource } from '../../utils/streamEmbed';
import { BrandMedallion, useServiceBrand } from '../common/BrandSurfaces';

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
  const brand = useServiceBrand('sportech-podcast');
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
      <div className="w-full bg-[#F7F7F2] text-black p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          {coverImage && (
            <img
              src={coverImage}
              alt={title}
              referrerPolicy="no-referrer"
              className="w-20 h-20 sm:w-24 sm:h-24 rounded-[16px] object-cover border border-[#E2E2DC] shrink-0"
            />
          )}
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-[13px] text-[#5E6168] tabular-nums">
              {[resolvedSource.providerLabel, episodeTag].filter(Boolean).join(' · ')}
            </p>
            <h3 className="text-[22px] sm:text-[26px] font-extrabold tracking-tight text-black leading-[1.15]">
              {title}
            </h3>
            {speakerLine && <p className="text-[14px] text-[#5E6168]">{speakerLine}</p>}
          </div>
          {resolvedSource.watchUrl && (
            <a
              href={resolvedSource.watchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary min-h-[44px] px-4 gap-1.5 text-[14px] shrink-0"
            >
              <span>Open original</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>

        <div className="rounded-[16px] overflow-hidden bg-white border border-[#E2E2DC]">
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

  return (
    <div className={`w-full bg-[#F7F7F2] text-black ${compact ? 'p-4' : 'p-4 sm:p-7'} space-y-5`}>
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
        <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-[16px] overflow-hidden shrink-0 bg-[radial-gradient(120%_90%_at_30%_20%,#FFFFFF_0%,#F1F1EC_55%,#E4E4DE_100%)] border border-[#E2E2DC] flex items-center justify-center">
          {coverImage ? (
            <img src={coverImage} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
          ) : (
            <BrandMedallion src={brand.logo} zoom={brand.zoom} keepInside className="w-20 h-20" />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="text-[13px] text-[#5E6168] tabular-nums">
            {directSrc ? episodeTag || 'Audio' : 'The audio is not ready yet'}
          </p>
          <h3 className="text-[22px] sm:text-[26px] font-extrabold tracking-tight text-black leading-[1.15]">
            {title}
          </h3>
          {speakerLine && <p className="text-[14px] text-[#5E6168]">{speakerLine}</p>}
        </div>
      </div>

      {/* Transport Scrubber & Controls */}
      <div className="p-3 sm:p-4 rounded-[16px] bg-white border border-[#E2E2DC] space-y-3">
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
            aria-valuetext={`${formatAudioTime(currentTime)} of ${duration > 0 ? formatAudioTime(duration) : 'unknown length'}`}
            className="block w-full h-6 accent-[#245BFF] cursor-pointer disabled:cursor-default"
          />
          <div className="flex items-center justify-between text-[13px] text-[#5E6168] tabular-nums">
            <span>{formatAudioTime(currentTime)}</span>
            <span>{duration > 0 ? formatAudioTime(duration) : '--:--'}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              disabled={!directSrc}
              onClick={() => skipBy(-15)}
              title="Back 15 seconds"
              aria-label="Back 15 seconds"
              className="min-h-[44px] min-w-[44px] justify-center px-2.5 sm:px-3.5 rounded-full bg-white hover:bg-[#F7F7F2] border border-[#C9CAC2] text-black text-[14px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 focus:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="tabular-nums">15s</span>
            </button>

            <button
              type="button"
              disabled={!directSrc}
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
              className="w-14 h-14 rounded-full bg-[#245BFF] hover:bg-[#1A46D6] text-white flex items-center justify-center cursor-pointer transition-colors disabled:opacity-40 focus:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40"
            >
              {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
            </button>

            <button
              type="button"
              disabled={!directSrc}
              onClick={() => skipBy(15)}
              title="Forward 15 seconds"
              aria-label="Forward 15 seconds"
              className="min-h-[44px] min-w-[44px] justify-center px-2.5 sm:px-3.5 rounded-full bg-white hover:bg-[#F7F7F2] border border-[#C9CAC2] text-black text-[14px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 focus:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40"
            >
              <span className="tabular-nums">15s</span>
              <RotateCw className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={cycleRate}
              title="Change playback speed"
              aria-label={`Playback speed ${playbackRate} times`}
              className="min-h-[44px] min-w-[44px] justify-center px-2.5 sm:px-3.5 rounded-full bg-white hover:bg-[#F7F7F2] border border-[#C9CAC2] text-black text-[14px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 focus:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40 tabular-nums"
            >
              {playbackRate}x
            </button>
            <button
              type="button"
              onClick={toggleMute}
              title={muted ? 'Unmute' : 'Mute'}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="min-h-[44px] min-w-[44px] justify-center px-2.5 sm:px-3.5 rounded-full bg-white hover:bg-[#F7F7F2] border border-[#C9CAC2] text-black text-[14px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 focus:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40"
            >
              {muted ? <VolumeX className="w-4 h-4 text-[#D21F2B]" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
