import {
  ChevronDown,
  ChevronUp,
  Heart,
  ListMusic,
  Maximize2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { RepeatMode, Song, VideoMode } from '../types/song';
import { formatTime } from '../lib/youtube';
import { SongArtwork } from './SongArtwork';

interface PlayerBarProps {
  currentSong: Song | null;
  isPlaying: boolean;
  isFavorite: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  queueCount: number;
  videoMode: VideoMode;
  wakeLockEnabled: boolean;
  wakeLockSupported: boolean;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (time: number) => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleFavorite: (song: Song) => void;
  onCycleVideoMode: () => void;
  onExpandVideo: () => void;
  onToggleQueue: () => void;
  onToggleWakeLock: () => void;
}

export function PlayerBar({
  currentSong,
  isPlaying,
  isFavorite,
  currentTime,
  duration,
  volume,
  isMuted,
  shuffle,
  repeat,
  queueCount,
  videoMode,
  wakeLockEnabled,
  wakeLockSupported,
  onTogglePlay,
  onNext,
  onPrev,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleShuffle,
  onCycleRepeat,
  onToggleFavorite,
  onCycleVideoMode,
  onExpandVideo,
  onToggleQueue,
  onToggleWakeLock,
}: PlayerBarProps) {
  const safeDuration = duration > 0 ? duration : currentSong?.durationSec || 0;
  const clampedTime = safeDuration > 0 ? Math.min(currentTime, safeDuration) : 0;
  const progressPct = safeDuration > 0 ? (clampedTime / safeDuration) * 100 : 0;
  const effectiveVolume = isMuted ? 0 : volume;

  const repeatLabel =
    repeat === 'one'
      ? 'Repeat one song'
      : repeat === 'all'
      ? 'Repeat all songs'
      : 'Repeat off';

  return (
    <footer
      aria-label="Music player"
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-white/[0.08] bg-[#101216]/95 backdrop-blur-xl pb-safe"
    >
      {/* Slim interactive progress strip along the top edge on mobile */}
      <div className="md:hidden relative h-1 w-full bg-white/[0.1]">
        <div
          className="h-full bg-[#1ed760] transition-[width] duration-150 ease-linear"
          style={{ width: `${progressPct}%` }}
        />
        <input
          type="range"
          min={0}
          max={Math.max(safeDuration, 1)}
          step={0.5}
          value={clampedTime}
          disabled={!currentSong}
          onChange={(e) => onSeek(Number(e.target.value))}
          aria-label="Seek position"
          className="absolute inset-0 -top-2.5 h-6 w-full opacity-0 cursor-pointer disabled:cursor-default"
        />
      </div>

      <div className="mx-auto max-w-[1440px] px-3 sm:px-5 pt-2 md:py-2.5 flex items-center justify-between gap-2 sm:gap-4">
        {/* Left: Active track thumbnail, title, channel, favorite */}
        <div className="flex items-center gap-3 min-w-0 flex-1 md:flex-none md:w-[30%] md:max-w-[340px]">
          <button
            type="button"
            disabled={!currentSong}
            onClick={onCycleVideoMode}
            title={videoMode === 'hidden' ? 'Show video player' : 'Hide video player'}
            aria-label={videoMode === 'hidden' ? 'Show video player' : 'Hide video player'}
            className="relative w-12 h-12 rounded-lg overflow-hidden shrink-0 bg-[#181b21] focus-visible:outline-2 focus-visible:outline-[#1ed760] disabled:opacity-60 group"
          >
            {currentSong ? (
              <>
                <SongArtwork
                  src={currentSong.thumbnail}
                  alt={currentSong.title}
                  className="w-full h-full"
                  iconSize={18}
                />
                <span className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white">
                  {videoMode === 'hidden' ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </span>
              </>
            ) : (
              <SongArtwork src="" alt="No track selected" className="w-full h-full" iconSize={18} />
            )}
          </button>

          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-medium text-white truncate leading-snug">
              {currentSong ? currentSong.title : 'Nothing playing'}
            </p>
            <p className="text-[12px] text-zinc-400 truncate mt-0.5">
              {currentSong ? currentSong.channelTitle : 'Choose a song to start'}
            </p>
          </div>

          {currentSong && (
            <button
              type="button"
              onClick={() => onToggleFavorite(currentSong)}
              aria-label={isFavorite ? 'Remove from favorites' : 'Save to favorites'}
              aria-pressed={isFavorite}
              className={`hidden sm:flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-[#1ed760] ${
                isFavorite
                  ? 'text-[#1ed760] hover:bg-[#1ed760]/10'
                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.08]'
              }`}
            >
              <Heart size={18} fill={isFavorite ? 'currentColor' : 'none'} />
            </button>
          )}
        </div>

        {/* Center: Transport controls + desktop seek bar */}
        <div className="flex flex-col items-center justify-center gap-1.5 shrink-0 md:flex-1 md:max-w-[540px]">
          <div className="flex items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label={shuffle ? 'Disable shuffle' : 'Enable shuffle'}
              aria-pressed={shuffle}
              title={shuffle ? 'Shuffle on' : 'Shuffle off'}
              className={`hidden sm:flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-[#1ed760] ${
                shuffle
                  ? 'text-[#1ed760] bg-[#1ed760]/10'
                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.07]'
              }`}
            >
              <Shuffle size={16} />
            </button>

            <button
              type="button"
              onClick={onPrev}
              disabled={!currentSong && queueCount === 0}
              aria-label="Previous song"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-zinc-200 hover:text-white hover:bg-white/[0.08] disabled:opacity-40 transition-colors focus-visible:outline-2 focus-visible:outline-[#1ed760]"
            >
              <SkipBack size={18} fill="currentColor" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              disabled={!currentSong && queueCount === 0}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-full bg-white text-[#0c0d10] hover:scale-105 active:scale-95 disabled:opacity-40 disabled:hover:scale-100 transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-[#1ed760] focus-visible:outline-offset-2"
            >
              {isPlaying ? (
                <Pause size={19} fill="currentColor" />
              ) : (
                <Play size={19} fill="currentColor" className="ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={onNext}
              disabled={!currentSong && queueCount === 0}
              aria-label="Next song"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-zinc-200 hover:text-white hover:bg-white/[0.08] disabled:opacity-40 transition-colors focus-visible:outline-2 focus-visible:outline-[#1ed760]"
            >
              <SkipForward size={18} fill="currentColor" />
            </button>

            <button
              type="button"
              onClick={onCycleRepeat}
              aria-label={repeatLabel}
              title={repeatLabel}
              className={`hidden sm:flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-[#1ed760] ${
                repeat !== 'off'
                  ? 'text-[#1ed760] bg-[#1ed760]/10'
                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.07]'
              }`}
            >
              {repeat === 'one' ? <Repeat1 size={16} /> : <Repeat size={16} />}
            </button>
          </div>

          <div className="hidden md:flex items-center gap-2.5 w-full">
            <span className="text-[11px] font-mono tabular-nums text-zinc-400 w-10 text-right">
              {formatTime(clampedTime)}
            </span>
            <div className="relative flex-1 h-4 flex items-center">
              <div className="w-full h-1 rounded-full bg-white/[0.15] overflow-hidden">
                <div
                  className="h-full bg-[#1ed760] rounded-full"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(safeDuration, 1)}
                step={0.5}
                value={clampedTime}
                disabled={!currentSong}
                onChange={(e) => onSeek(Number(e.target.value))}
                aria-label="Seek progress bar"
                className="sp-slider absolute inset-0 w-full h-full disabled:cursor-default"
              />
            </div>
            <span className="text-[11px] font-mono tabular-nums text-zinc-400 w-10">
              {formatTime(safeDuration)}
            </span>
          </div>
        </div>

        {/* Right: Wake lock, video toggle, queue, volume */}
        <div className="flex items-center justify-end gap-1 md:w-[30%] md:max-w-[340px] shrink-0">
          <button
            type="button"
            onClick={onToggleWakeLock}
            disabled={!wakeLockSupported}
            aria-label="Keep screen on"
            aria-pressed={wakeLockEnabled}
            title={
              wakeLockSupported
                ? wakeLockEnabled
                  ? 'Keep screen on: Active'
                  : 'Keep screen on'
                : 'Wake Lock not supported in this browser'
            }
            className={`hidden xl:inline-flex items-center gap-1.5 min-h-[38px] px-2.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#1ed760] disabled:opacity-40 ${
              wakeLockEnabled
                ? 'text-[#1ed760] bg-[#1ed760]/12'
                : 'text-zinc-400 hover:text-white hover:bg-white/[0.07]'
            }`}
          >
            <Sun size={14} />
            <span>Keep screen on</span>
          </button>

          <button
            type="button"
            onClick={onToggleWakeLock}
            disabled={!wakeLockSupported}
            aria-label="Keep screen on"
            aria-pressed={wakeLockEnabled}
            title={
              wakeLockSupported
                ? wakeLockEnabled
                  ? 'Keep screen on: Active'
                  : 'Keep screen on'
                : 'Wake Lock not supported in this browser'
            }
            className={`hidden sm:flex xl:hidden min-h-[38px] min-w-[38px] items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-[#1ed760] disabled:opacity-40 ${
              wakeLockEnabled
                ? 'text-[#1ed760] bg-[#1ed760]/12'
                : 'text-zinc-400 hover:text-white hover:bg-white/[0.07]'
            }`}
          >
            <Sun size={16} />
          </button>

          <button
            type="button"
            onClick={videoMode === 'hidden' ? onCycleVideoMode : onExpandVideo}
            disabled={!currentSong}
            aria-label={videoMode === 'hidden' ? 'Show video' : 'Expand video full screen'}
            title={videoMode === 'hidden' ? 'Show video player' : 'Expand video full screen'}
            className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-[#1ed760] disabled:opacity-40 ${
              videoMode !== 'hidden'
                ? 'text-[#1ed760] bg-[#1ed760]/10'
                : 'text-zinc-400 hover:text-white hover:bg-white/[0.07]'
            }`}
          >
            {videoMode === 'hidden' ? <ChevronUp size={18} /> : <Maximize2 size={16} />}
          </button>

          <button
            type="button"
            onClick={onToggleQueue}
            aria-label={`Open queue (${queueCount} songs)`}
            title="Play queue"
            className="hidden sm:flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full text-zinc-400 hover:text-white hover:bg-white/[0.07] transition-colors focus-visible:outline-2 focus-visible:outline-[#1ed760]"
          >
            <ListMusic size={17} />
          </button>

          <div className="hidden lg:flex items-center gap-1.5 pl-1">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted || volume === 0 ? 'Unmute' : 'Mute'}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full text-zinc-400 hover:text-white hover:bg-white/[0.07] transition-colors focus-visible:outline-2 focus-visible:outline-[#1ed760]"
            >
              {isMuted || volume === 0 ? <VolumeX size={17} /> : <Volume2 size={17} />}
            </button>
            <div className="relative w-24 h-4 flex items-center">
              <div className="w-full h-1 rounded-full bg-white/[0.15] overflow-hidden">
                <div
                  className="h-full bg-white rounded-full"
                  style={{ width: `${effectiveVolume}%` }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={effectiveVolume}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                aria-label="Volume"
                className="sp-slider absolute inset-0 w-full h-full"
              />
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
