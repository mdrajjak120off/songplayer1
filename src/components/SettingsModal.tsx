import { useRef } from 'react';
import {
  Globe,
  HardDrive,
  Play,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { Song } from '../types/song';
import { REGION_OPTIONS } from '../lib/youtube';

interface SettingsModalProps {
  isOpen: boolean;
  regionCode: string;
  localTracks: Song[];
  currentSongId: string | null;
  onClose: () => void;
  onRegionChange: (regionCode: string) => void;
  onUploadLocalFiles: (files: FileList) => void;
  onPlayLocalTrack: (song: Song) => void;
  onDeleteLocalTrack: (id: string) => void;
}

export function SettingsModal({
  isOpen,
  regionCode,
  localTracks,
  currentSongId,
  onClose,
  onRegionChange,
  onUploadLocalFiles,
  onPlayLocalTrack,
  onDeleteLocalTrack,
}: SettingsModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Settings"
    >
      <button
        type="button"
        aria-label="Close settings"
        onClick={onClose}
        className="absolute inset-0 bg-black/65 backdrop-blur-sm"
      />

      <div className="relative w-full max-w-lg max-h-[88vh] overflow-y-auto sp-scroll rounded-2xl bg-[#13151a] border border-white/[0.1] shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-[#13151a]/95 backdrop-blur border-b border-white/[0.08]">
          <h2 className="font-display text-lg font-semibold text-white">Settings</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings dialog"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6 space-y-7">
          {/* Ad-Free Mode Status */}
          <section aria-label="Ad-Free Mode Status">
            <div className="flex items-center gap-2 mb-3">
              <ShieldCheck size={17} className="text-[#1ed760]" />
              <h3 className="text-sm font-semibold text-white">Ad-Free Mode Status</h3>
            </div>
            <div className="rounded-xl bg-[#0d0f13] border border-white/[0.08] divide-y divide-white/[0.06]">
              <div className="flex items-center justify-between gap-4 px-4 py-3 text-[13.5px]">
                <span className="text-zinc-400">App UI Ads</span>
                <span className="font-medium text-[#1ed760]">Disabled</span>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-3 text-[13.5px]">
                <span className="text-zinc-400">Tracker/Annotation Filter</span>
                <span className="font-medium text-[#1ed760]">Active (youtube-nocookie)</span>
              </div>
              <div className="flex items-center justify-between gap-4 px-4 py-3 text-[13.5px]">
                <span className="text-zinc-400">Direct Audio / Offline Queue</span>
                <span className="font-medium text-[#1ed760]">100% Ad-Free</span>
              </div>
            </div>
            <p className="text-xs text-zinc-500 mt-2 leading-relaxed">
              YouTube embeds use privacy-enhanced mode with related-video clutter and annotations
              disabled, plus a client-side popup guard.
            </p>
          </section>

          {/* Region Setting */}
          <section aria-label="Region setting">
            <div className="flex items-center gap-2 mb-2.5">
              <Globe size={16} className="text-zinc-400" />
              <h3 className="text-sm font-semibold text-white">Music Region</h3>
            </div>
            <select
              value={regionCode}
              onChange={(e) => onRegionChange(e.target.value)}
              aria-label="Default region code"
              className="w-full h-11 px-4 rounded-xl bg-[#1a1d24] border border-white/[0.1] text-sm text-zinc-100 focus:outline-none focus:border-[#1ed760]/60 cursor-pointer"
            >
              {REGION_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code} className="bg-[#1a1d24]">
                  {opt.label} ({opt.code})
                </option>
              ))}
            </select>
            <p className="text-xs text-zinc-500 mt-1.5">
              Controls Trending Music and New Songs charts (default: BD).
            </p>
          </section>

          {/* Local Audio Queue (IndexedDB + HTML5 <audio>) */}
          <section aria-label="Offline Local Audio Queue">
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2">
                <HardDrive size={16} className="text-zinc-400" />
                <h3 className="text-sm font-semibold text-white">Local Audio Queue</h3>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 min-h-[34px] px-3.5 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] text-[#07110a] text-xs font-semibold transition-colors whitespace-nowrap"
              >
                <Upload size={13} />
                Add audio
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    onUploadLocalFiles(e.target.files);
                    e.target.value = '';
                  }
                }}
              />
            </div>

            {localTracks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/[0.12] bg-[#0d0f13] px-4 py-6 text-center">
                <p className="text-xs text-zinc-400 leading-relaxed">
                  Add MP3, M4A, WAV, or OGG files to store them locally in IndexedDB and play via
                  HTML5 audio — bypassing YouTube completely for guaranteed ad-free offline
                  playback.
                </p>
              </div>
            ) : (
              <ul className="rounded-xl bg-[#0d0f13] border border-white/[0.08] divide-y divide-white/[0.06] max-h-56 overflow-y-auto sp-scroll">
                {localTracks.map((track) => {
                  const active = currentSongId === track.id;
                  return (
                    <li
                      key={track.id}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-white/[0.04] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => onPlayLocalTrack(track)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left"
                      >
                        <span
                          className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                            active
                              ? 'bg-[#1ed760] text-[#07110a]'
                              : 'bg-white/[0.08] text-zinc-200'
                          }`}
                        >
                          <Play size={13} fill="currentColor" className="ml-0.5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span
                            className={`block text-[13px] font-medium truncate ${
                              active ? 'text-[#1ed760]' : 'text-zinc-100'
                            }`}
                          >
                            {track.title}
                          </span>
                          <span className="block text-[11.5px] text-zinc-500 font-mono tabular-nums">
                            {track.durationLabel} · Offline
                          </span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteLocalTrack(track.id)}
                        aria-label={`Delete ${track.title}`}
                        className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-full text-zinc-500 hover:text-white hover:bg-white/[0.08] shrink-0"
                      >
                        <Trash2 size={14} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
