import { Heart, Pause, Play } from 'lucide-react';
import type { Song, ViewLayout } from '../types/song';
import { formatRelativeTime } from '../lib/youtube';
import { SongArtwork } from './SongArtwork';

interface SongCardProps {
  song: Song;
  index: number;
  layout: ViewLayout;
  isCurrent: boolean;
  isPlaying: boolean;
  isFavorite: boolean;
  showTimestamp?: boolean;
  onPlay: (song: Song) => void;
  onToggleFavorite: (song: Song) => void;
}

function EqualizerBars() {
  return (
    <span className="inline-flex items-end gap-[2px] h-3.5 w-3.5 shrink-0" aria-hidden="true">
      <span
        className="w-[3px] h-full rounded-[1px] bg-[#1ed760] sp-eq-bar"
        style={{ animationDelay: '0ms' }}
      />
      <span
        className="w-[3px] h-full rounded-[1px] bg-[#1ed760] sp-eq-bar"
        style={{ animationDelay: '220ms' }}
      />
      <span
        className="w-[3px] h-full rounded-[1px] bg-[#1ed760] sp-eq-bar"
        style={{ animationDelay: '440ms' }}
      />
    </span>
  );
}

export function SongCard({
  song,
  index,
  layout,
  isCurrent,
  isPlaying,
  isFavorite,
  showTimestamp = false,
  onPlay,
  onToggleFavorite,
}: SongCardProps) {
  const relative = showTimestamp ? formatRelativeTime(song.playedAt) : '';

  if (layout === 'list') {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => onPlay(song)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onPlay(song);
          }
        }}
        className={`group flex items-center gap-3 sm:gap-4 px-3 py-2.5 rounded-xl cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#1ed760] ${
          isCurrent
            ? 'bg-white/[0.08]'
            : 'hover:bg-white/[0.05]'
        }`}
      >
        <div className="w-6 shrink-0 flex items-center justify-center text-xs font-mono tabular-nums text-zinc-500">
          {isCurrent && isPlaying ? (
            <EqualizerBars />
          ) : (
            <>
              <span className="group-hover:hidden">{index + 1}</span>
              <span className="hidden group-hover:flex text-white">
                {isCurrent && isPlaying ? (
                  <Pause size={14} fill="currentColor" />
                ) : (
                  <Play size={14} fill="currentColor" />
                )}
              </span>
            </>
          )}
        </div>

        <div className="relative w-16 h-10 sm:w-20 sm:h-11 shrink-0 rounded-lg overflow-hidden bg-[#171920]">
          <SongArtwork
            src={song.thumbnail}
            alt={song.title}
            className="w-full h-full transition-transform duration-200 group-hover:scale-[1.04]"
            iconSize={18}
          />
          <div
            className={`absolute inset-0 bg-black/45 flex items-center justify-center transition-opacity duration-150 ${
              isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
            }`}
          >
            {isCurrent && isPlaying ? (
              <Pause size={16} className="text-white" fill="currentColor" />
            ) : (
              <Play size={16} className="text-white ml-0.5" fill="currentColor" />
            )}
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <p
            className={`text-[14px] font-medium leading-snug truncate tracking-[0.01em] ${
              isCurrent ? 'text-[#1ed760]' : 'text-[#f2f3f5]'
            }`}
          >
            {song.title}
          </p>
          <p className="text-[12.5px] text-zinc-400 truncate mt-0.5">
            <span>{song.channelTitle}</span>
            {relative ? (
              <>
                <span aria-hidden="true" className="mx-1.5 text-zinc-600">
                  ·
                </span>
                <span>{relative}</span>
              </>
            ) : null}
          </p>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {song.durationLabel ? (
            <span className="hidden sm:inline text-xs font-mono tabular-nums text-zinc-400 w-12 text-right">
              {song.durationLabel}
            </span>
          ) : null}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(song);
            }}
            aria-label={isFavorite ? `Remove ${song.title} from favorites` : `Add ${song.title} to favorites`}
            aria-pressed={isFavorite}
            className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#1ed760] ${
              isFavorite
                ? 'text-[#1ed760] hover:bg-[#1ed760]/10'
                : 'text-zinc-500 hover:text-white hover:bg-white/[0.08]'
            }`}
          >
            <Heart size={18} fill={isFavorite ? 'currentColor' : 'none'} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={() => onPlay(song)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onPlay(song);
        }
      }}
      className={`group flex flex-col p-3 rounded-2xl cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#1ed760] ${
        isCurrent
          ? 'bg-[#1b221e] ring-1 ring-[#1ed760]/35'
          : 'bg-[#15171c] hover:bg-[#1c1f26]'
      }`}
    >
      <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-[#101216] mb-3">
        <SongArtwork
          src={song.thumbnailHigh || song.thumbnail}
          alt={song.title}
          className="w-full h-full transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          iconSize={28}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent opacity-80 group-hover:opacity-100 transition-opacity duration-200" />

        {song.durationLabel ? (
          <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/75 text-[11px] font-mono tabular-nums text-white/95 backdrop-blur-sm">
            {song.durationLabel}
          </span>
        ) : null}

        <div
          className={`absolute bottom-2 left-2 w-10 h-10 rounded-full bg-[#1ed760] text-[#07110a] flex items-center justify-center shadow-lg transition-all duration-200 ${
            isCurrent
              ? 'opacity-100 translate-y-0'
              : 'opacity-0 translate-y-1.5 group-hover:opacity-100 group-hover:translate-y-0'
          }`}
        >
          {isCurrent && isPlaying ? (
            <Pause size={18} fill="currentColor" />
          ) : (
            <Play size={18} fill="currentColor" className="ml-0.5" />
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 min-w-0 flex-1">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            {isCurrent && isPlaying ? <EqualizerBars /> : null}
            <h3
              className={`text-[14px] font-semibold leading-snug line-clamp-2 tracking-[0.01em] ${
                isCurrent ? 'text-[#1ed760]' : 'text-[#f2f3f5]'
              }`}
            >
              {song.title}
            </h3>
          </div>
          <p className="text-[12.5px] text-zinc-400 truncate mt-1">
            <span>{song.channelTitle}</span>
            {relative ? (
              <>
                <span aria-hidden="true" className="mx-1.5 text-zinc-600">
                  ·
                </span>
                <span>{relative}</span>
              </>
            ) : null}
          </p>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(song);
          }}
          aria-label={isFavorite ? `Remove ${song.title} from favorites` : `Add ${song.title} to favorites`}
          aria-pressed={isFavorite}
          className={`-mr-1 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#1ed760] ${
            isFavorite
              ? 'text-[#1ed760] hover:bg-[#1ed760]/10'
              : 'text-zinc-500 hover:text-white hover:bg-white/[0.08]'
          }`}
        >
          <Heart size={18} fill={isFavorite ? 'currentColor' : 'none'} />
        </button>
      </div>
    </article>
  );
}
