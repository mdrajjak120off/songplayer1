import type { CachedAdminPicks, CachedNewSongs, RepeatMode, Song } from '../types/song';

const KEYS = {
  favorites: 'songplay_favorites_v1',
  history: 'songplay_history_v1',
  prefs: 'songplay_prefs_v1',
  trendingCache: 'songplay_trending_cache_v1',
  newSongsCache: 'songplay_new_songs_cache_v1',
  adminPicksCache: 'songplay_admin_picks_cache_v1',
  videoMetaCache: 'songplay_video_meta_cache_v1',
} as const;

const MAX_HISTORY_ITEMS = 50;

/** 24 hours in milliseconds — New Songs refreshes at most once per day to save API quota. */
export const NEW_SONGS_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export interface PlayerPrefs {
  volume: number;
  shuffle: boolean;
  repeat: RepeatMode;
  regionCode: string;
}

const DEFAULT_PREFS: PlayerPrefs = {
  volume: 80,
  shuffle: false,
  repeat: 'off',
  regionCode: 'BD',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-browsing errors cleanly
  }
}

export function loadFavorites(): Song[] {
  const list = readJson<Song[]>(KEYS.favorites, []);
  return Array.isArray(list) ? list : [];
}

export function saveFavorites(favorites: Song[]): void {
  writeJson(KEYS.favorites, favorites);
}

export function loadHistory(): Song[] {
  const list = readJson<Song[]>(KEYS.history, []);
  return Array.isArray(list) ? list : [];
}

export function pushHistoryItem(current: Song[], song: Song): Song[] {
  const entry: Song = { ...song, playedAt: Date.now() };
  const next = [entry, ...current.filter((item) => item.id !== song.id)].slice(
    0,
    MAX_HISTORY_ITEMS
  );
  writeJson(KEYS.history, next);
  return next;
}

export function clearStoredHistory(): void {
  writeJson<Song[]>(KEYS.history, []);
}

export function loadPrefs(): PlayerPrefs {
  const saved = readJson<Partial<PlayerPrefs>>(KEYS.prefs, {});
  return {
    volume:
      typeof saved.volume === 'number' && saved.volume >= 0 && saved.volume <= 100
        ? saved.volume
        : DEFAULT_PREFS.volume,
    shuffle: Boolean(saved.shuffle),
    repeat:
      saved.repeat === 'off' || saved.repeat === 'all' || saved.repeat === 'one'
        ? saved.repeat
        : DEFAULT_PREFS.repeat,
    regionCode: typeof saved.regionCode === 'string' ? saved.regionCode : DEFAULT_PREFS.regionCode,
  };
}

export function savePrefs(prefs: PlayerPrefs): void {
  writeJson(KEYS.prefs, prefs);
}

/**
 * Reads cached New Songs for the given regionCode.
 * Returns null if no cache exists for that region or if the data is malformed.
 */
export function loadNewSongsCache(regionCode: string): CachedNewSongs | null {
  const map = readJson<Record<string, CachedNewSongs>>(KEYS.newSongsCache, {});
  const key = regionCode || 'GLOBAL';
  const entry = map?.[key];
  if (
    !entry ||
    !Array.isArray(entry.songs) ||
    typeof entry.fetchedAt !== 'number'
  ) {
    return null;
  }
  return entry;
}

export function isNewSongsCacheFresh(entry: CachedNewSongs | null): boolean {
  if (!entry || entry.songs.length === 0) return false;
  return Date.now() - entry.fetchedAt < NEW_SONGS_CACHE_TTL_MS;
}

export function saveNewSongsCache(
  regionCode: string,
  songs: Song[],
  nextPageToken: string | null,
  fetchedAt = Date.now()
): CachedNewSongs {
  const map = readJson<Record<string, CachedNewSongs>>(KEYS.newSongsCache, {});
  const key = regionCode || 'GLOBAL';
  const entry: CachedNewSongs = {
    regionCode: key,
    fetchedAt,
    songs,
    nextPageToken,
  };
  map[key] = entry;
  writeJson(KEYS.newSongsCache, map);
  return entry;
}

/**
 * Reads cached Trending Music for silent fallback when API key is missing or quota is reached.
 */
export function loadTrendingCache(regionCode: string): CachedNewSongs | null {
  const map = readJson<Record<string, CachedNewSongs>>(KEYS.trendingCache, {});
  const key = regionCode || 'GLOBAL';
  const entry = map?.[key];
  if (
    !entry ||
    !Array.isArray(entry.songs) ||
    typeof entry.fetchedAt !== 'number'
  ) {
    return null;
  }
  return entry;
}

export function saveTrendingCache(
  regionCode: string,
  songs: Song[],
  nextPageToken: string | null,
  fetchedAt = Date.now()
): CachedNewSongs {
  const map = readJson<Record<string, CachedNewSongs>>(KEYS.trendingCache, {});
  const key = regionCode || 'GLOBAL';
  const entry: CachedNewSongs = {
    regionCode: key,
    fetchedAt,
    songs,
    nextPageToken,
  };
  map[key] = entry;
  writeJson(KEYS.trendingCache, map);
  return entry;
}

/**
 * Loads cached Admin Picks for immediate offline display.
 */
export function loadAdminPicksCache(): CachedAdminPicks | null {
  const entry = readJson<CachedAdminPicks | null>(KEYS.adminPicksCache, null);
  if (!entry || !Array.isArray(entry.songs) || typeof entry.fetchedAt !== 'number') {
    return null;
  }
  return entry;
}

export function saveAdminPicksCache(songs: Song[], fetchedAt = Date.now()): CachedAdminPicks {
  const entry: CachedAdminPicks = { fetchedAt, songs };
  writeJson(KEYS.adminPicksCache, entry);
  return entry;
}

/**
 * Compact per-video metadata cache: `[title, channelTitle, durationSec]`.
 * Keeps 3,250+ entries comfortably under typical localStorage limits (~350-450 KB).
 */
export type VideoMetaTuple = [title: string, channelTitle: string, durationSec: number];

export function loadVideoMetaCache(): Record<string, VideoMetaTuple> {
  const raw = readJson<Record<string, unknown>>(KEYS.videoMetaCache, {});
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const clean: Record<string, VideoMetaTuple> = {};
  for (const [id, val] of Object.entries(raw)) {
    if (
      Array.isArray(val) &&
      val.length >= 2 &&
      typeof val[0] === 'string' &&
      typeof val[1] === 'string'
    ) {
      const dur = typeof val[2] === 'number' && Number.isFinite(val[2]) && val[2] > 0 ? Math.round(val[2]) : 0;
      clean[id] = [val[0], val[1], dur];
    }
  }
  return clean;
}

export function saveVideoMetaCache(cache: Record<string, VideoMetaTuple>): void {
  writeJson(KEYS.videoMetaCache, cache);
}

