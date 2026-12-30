import { useEffect, useState } from 'react';
import { ListMusic, Trash2, X } from 'lucide-react';
import type { Song } from '../types/song';
import { SongArtwork } from './SongArtwork';

const QUEUE_WINDOW_STEP = 50;

interface QueueDrawerProps {
  isOpen: boolean;
  queue: Song[];
  currentIndex: number;
  isPlaying: boolean;
  categoryLabel?: string;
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
  categoryLabel,
  onClose,
  onSelectIndex,
  onRemoveIndex,
  onClearQueue,
}: QueueDrawerProps) {
  const [windowStart, setWindowStart] = useState(0);
  const [windowEnd, setWindowEnd] = useState(QUEUE_WINDOW_STEP);

  useEffect(() => {
    if (!isOpen) return;
    if (queue.length <= QUEUE_WINDOW_STEP) {
      setWindowStart(0);
      setWindowEnd(queue.length);
      return;
    }
    const anchor = currentIndex >= 0 ? Math.max(0, currentIndex - 10) : 0;
    setWindowStart(anchor);
    setWindowEnd(Math.min(queue.length, anchor + QUEUE_WINDOW_STEP));
  }, [isOpen, currentIndex, queue.length]);

  if (!isOpen) return null;

  const safeStart = Math.max(0, Math.min(windowStart, queue.length));
  const safeEnd = Math.max(safeStart, Math.min(windowEnd, queue.length));
  const visibleSlice = queue.slice(safeStart, safeEnd);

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
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base font-semibold text-white truncate">
                  Play queue
                </h2>
                <span className="text-xs font-mono tabular-nums text-zinc-400">
                  {queue.length.toLocaleString()}
                </span>
              </div>
              {categoryLabel ? (
                <p className="text-[11px] text-zinc-400 truncate">{categoryLabel}</p>
              ) : null}
            </div>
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
            <div className="space-y-2">
              {safeStart > 0 && (
                <button
                  type="button"
                  onClick={() => setWindowStart((prev) => Math.max(0, prev - QUEUE_WINDOW_STEP))}
                  className="w-full min-h-[38px] rounded-xl bg-white/[0.05] hover:bg-white/[0.09] text-xs font-medium text-zinc-300 transition-colors"
                >
                  Show earlier ({safeStart.toLocaleString()} before)
                </button>
              )}

              <ul className="space-y-1">
                {visibleSlice.map((song, offset) => {
                  const idx = safeStart + offset;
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
                            {active && isPlaying ? (
                              <>
                                <span aria-hidden="true" className="mx-1 text-zinc-600">
                                  ·
                                </span>
                                <span className="font-mono tabular-nums text-[#1ed760]">
                                  Playing
                                </span>
                              </>
                            ) : song.durationLabel ? (
                              <>
                                <span aria-hidden="true" className="mx-1 text-zinc-600">
                                  ·
                                </span>
                                <span className="font-mono tabular-nums">
                                  {song.durationLabel}
                                </span>
                              </>
                            ) : null}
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

              {safeEnd < queue.length && (
                <button
                  type="button"
                  onClick={() =>
                    setWindowEnd((prev) => Math.min(queue.length, prev + QUEUE_WINDOW_STEP))
                  }
                  className="w-full min-h-[38px] rounded-xl bg-white/[0.05] hover:bg-white/[0.09] text-xs font-medium text-zinc-300 transition-colors"
                >
                  Load more ({(queue.length - safeEnd).toLocaleString()} remaining)
                </button>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
