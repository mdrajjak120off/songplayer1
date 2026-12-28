import { ListMusic, Trash2, X } from 'lucide-react';
import type { Song } from '../types/song';
import { SongArtwork } from './SongArtwork';

interface QueueDrawerProps {
  isOpen: boolean;
  queue: Song[];
  currentIndex: number;
  isPlaying: boolean;
  onClose: () => void;
  onSelectIndex: (index: number) => void;
  onRemoveIndex: (index: number) => void;
  onClearQueue: () => void;
}

export function QueueDrawer({
  isOpen,
  queue,
  currentIndex,
  isPlaying,
  onClose,
  onSelectIndex,
  onRemoveIndex,
  onClearQueue,
}: QueueDrawerProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Play queue">
      <button
        type="button"
        aria-label="Close queue"
        onClick={onClose}
        className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
      />
      <aside className="relative w-full max-w-sm h-full bg-[#121418] border-l border-white/[0.08] flex flex-col shadow-2xl">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5 min-w-0">
            <ListMusic size={18} className="text-[#1ed760] shrink-0" />
            <h2 className="font-display text-base font-semibold text-white truncate">
              Play queue
            </h2>
            <span className="text-xs font-mono tabular-nums text-zinc-400">
              {queue.length}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {queue.length > 0 && (
              <button
                type="button"
                onClick={onClearQueue}
                className="min-h-[36px] px-2.5 rounded-lg text-xs font-medium text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors whitespace-nowrap"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close queue panel"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto sp-scroll p-3">
          {queue.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6 py-12">
              <ListMusic size={28} className="text-zinc-600 mb-3" />
              <p className="text-sm font-medium text-zinc-300">Your queue is empty</p>
              <p className="text-xs text-zinc-500 mt-1">
                Play any song to queue its entire list automatically.
              </p>
            </div>
          ) : (
            <ul className="space-y-1">
              {queue.map((song, idx) => {
                const active = idx === currentIndex;
                return (
                  <li
                    key={`${song.id}-${idx}`}
                    className={`group flex items-center gap-3 p-2 rounded-xl transition-colors ${
                      active ? 'bg-white/[0.08]' : 'hover:bg-white/[0.05]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectIndex(idx)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left focus-visible:outline-2 focus-visible:outline-[#1ed760] rounded-lg"
                    >
                      <div className="w-12 h-9 rounded-md overflow-hidden shrink-0 bg-[#181b21]">
                        <SongArtwork
                          src={song.thumbnail}
                          alt={song.title}
                          className="w-full h-full"
                          iconSize={15}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-[13px] font-medium truncate ${
                            active ? 'text-[#1ed760]' : 'text-zinc-100'
                          }`}
                        >
                          {song.title}
                        </p>
                        <p className="text-[11.5px] text-zinc-400 truncate mt-0.5">
                          <span>{song.channelTitle}</span>
                          <span aria-hidden="true" className="mx-1 text-zinc-600">
                            ·
                          </span>
                          <span className="font-mono tabular-nums">
                            {active && isPlaying ? 'Playing' : song.durationLabel}
                          </span>
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveIndex(idx)}
                      aria-label={`Remove ${song.title} from queue`}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full text-zinc-500 hover:text-white hover:bg-white/[0.08] opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shrink-0"
                    >
                      <Trash2 size={14} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}
