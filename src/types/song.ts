export interface Song {
  id: string;
  title: string;
  channelTitle: string;
  thumbnail: string;
  thumbnailHigh: string;
  durationSec: number;
  durationLabel: string;
  playedAt?: number;
  /** Playback backend: YouTube nocookie iframe (default), local IndexedDB audio, or direct audio stream URL. */
  source?: 'youtube' | 'local' | 'direct';
  /** Direct audio stream URL (used when source === 'direct'). */
  audioUrl?: string;
  /** Canonical watch URL for YouTube videos. */
  url?: string;
  /** Owning category/collection label for strict player/related isolation. */
  category?: string;
}

export type RepeatMode = 'off' | 'all' | 'one';

export type ActiveTab = 'home' | 'favorites' | 'history';

export type ViewLayout = 'grid' | 'list';

/**
 * Video container presentation mode:
 * - 'hidden': audio plays uninterrupted in a tiny off-screen player slot
 * - 'mini': docked expandable video panel right above the bottom player bar
 * - 'expanded': full-screen theater overlay with playback and queue controls
 */
export type VideoMode = 'hidden' | 'mini' | 'expanded';

export type ApiErrorKind = 'missing_key' | 'quota_exceeded' | 'invalid_key' | 'network' | 'unknown';

export interface ApiErrorState {
  kind: ApiErrorKind;
  title: string;
  message: string;
}

export interface RegionOption {
  code: string;
  label: string;
}

export interface PaginatedSongsResult {
  songs: Song[];
  nextPageToken: string | null;
}

export interface CachedNewSongs {
  regionCode: string;
  fetchedAt: number;
  songs: Song[];
  nextPageToken: string | null;
}

export interface CachedAdminPicks {
  fetchedAt: number;
  songs: Song[];
}

export interface YTPlayerInstance {
  loadVideoById(options: { videoId: string; startSeconds?: number } | string): void;
  cueVideoById(options: { videoId: string; startSeconds?: number } | string): void;
  playVideo(): void;
  pauseVideo(): void;
  stopVideo(): void;
  seekTo(seconds: number, allowSeekAhead?: boolean): void;
  setVolume(volume: number): void;
  getVolume(): number;
  mute(): void;
  unMute(): void;
  isMuted(): boolean;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  destroy(): void;
}

export interface YTPlayerEvent {
  target: YTPlayerInstance;
  data: number;
}

export interface YTGlobal {
  Player: new (
    elementId: string | HTMLElement,
    options: {
      height?: string | number;
      width?: string | number;
      host?: string;
      videoId?: string;
      playerVars?: Record<string, string | number | undefined>;
      events?: {
        onReady?: (event: YTPlayerEvent) => void;
        onStateChange?: (event: YTPlayerEvent) => void;
        onError?: (event: YTPlayerEvent) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}
