import type {
  ApiErrorState,
  PaginatedSongsResult,
  RegionOption,
  Song,
  YTGlobal,
} from '../types/song';

/**
 * Build-time YouTube Data API v3 configuration.
 * The key is read strictly from `import.meta.env.VITE_YOUTUBE_API_KEY`
 * and is never exposed in any user-facing UI.
 */
const PLACEHOLDER_KEYS = new Set([
  'your_youtube_data_api_v3_key_here',
  'PASTE_YOUR_API_KEY_HERE',
]);

export const DEFAULT_SEARCH_QUERY = 'top hits song';
export const DEFAULT_REGION_CODE = 'BD'; // Default region: Bangladesh ('BD'); changeable in Settings

/** Privacy-enhanced YouTube embed domain (fewer trackers, clean embed mode). */
export const YOUTUBE_NOCOOKIE_HOST = 'https://www.youtube-nocookie.com';

/** Admin-curated picks JSON feed (HTTP GET, follows Google Apps Script redirects). */
export const ADMIN_PICKS_URL =
  'https://script.google.com/macros/s/AKfycby-08d7_uWUsSJ73kRM_phMbtgcZJe3SM0x_OwXX00qwdMbLjV6yEEDkI5S4O9tMpRT9A/exec';

export const REGION_OPTIONS: RegionOption[] = [
  { code: 'BD', label: 'Bangladesh' },
  { code: 'IN', label: 'India' },
  { code: 'US', label: 'United States' },
  { code: 'GB', label: 'United Kingdom' },
  { code: 'CA', label: 'Canada' },
  { code: 'AU', label: 'Australia' },
  { code: 'JP', label: 'Japan' },
  { code: 'KR', label: 'South Korea' },
  { code: 'BR', label: 'Brazil' },
  { code: 'DE', label: 'Germany' },
  { code: 'FR', label: 'France' },
];

export const QUICK_DISCOVERY_QUERIES: string[] = [
  'আঞ্চলিক গান',
  'Hip-Hop',
  'Pop',
  'Top Hits',
  'Lo-Fi Beats',
  'Bollywood Hits',
  'Rock Classics',
  'R&B Soul',
  'Acoustic Chill',
];

/**
 * Returns the build-time YouTube API key from `import.meta.env.VITE_YOUTUBE_API_KEY`.
 */
export function resolveApiKey(): string {
  const envKey = (import.meta.env.VITE_YOUTUBE_API_KEY as string | undefined)?.trim() ?? '';
  if (!envKey || PLACEHOLDER_KEYS.has(envKey)) {
    return '';
  }
  return envKey;
}

export function isApiKeyConfigured(): boolean {
  return resolveApiKey().length > 0;
}

/**
 * Safely decodes HTML entities returned by YouTube snippets (e.g. &amp;, &#39;, &quot;)
 * without using innerHTML on live DOM elements.
 */
export function decodeHtmlEntities(input: string): string {
  if (!input) return '';
  const parser = new DOMParser();
  const doc = parser.parseFromString(input, 'text/html');
  return doc.documentElement.textContent || input;
}

/**
 * Parses an ISO 8601 duration string (e.g. "PT1H2M15S", "PT3M42S") into total seconds.
 */
export function parseIsoDuration(iso: string): number {
  const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return 0;
  const hours = Number(match[1] || 0);
  const minutes = Number(match[2] || 0);
  const seconds = Number(match[3] || 0);
  return hours * 3600 + minutes * 60 + seconds;
}

/**
 * Formats seconds as mm:ss or h:mm:ss for tabular display.
 */
export function formatTime(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '0:00';
  const sec = Math.floor(totalSeconds);
  const hours = Math.floor(sec / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const seconds = sec % 60;
  const pad = (n: number) => n.toString().padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${minutes}:${pad(seconds)}`;
}

/**
 * Formats a Unix millisecond timestamp as a short relative label for History.
 */
export function formatRelativeTime(timestamp?: number): string {
  if (!timestamp) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString();
}

export class YouTubeSearchError extends Error {
  public readonly state: ApiErrorState;
  constructor(state: ApiErrorState) {
    super(state.message);
    this.state = state;
  }
}

interface SearchItem {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    channelTitle?: string;
    thumbnails?: {
      medium?: { url?: string };
      high?: { url?: string };
      default?: { url?: string };
    };
  };
}

interface VideoDetailsItem {
  id: string;
  contentDetails?: { duration?: string };
  status?: { embeddable?: boolean };
  snippet?: {
    title?: string;
    channelTitle?: string;
    categoryId?: string;
    thumbnails?: {
      medium?: { url?: string };
      high?: { url?: string };
      default?: { url?: string };
    };
  };
}

function classifyApiError(status: number, reason: string, apiMessage: string): ApiErrorState {
  if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded') {
    return {
      kind: 'quota_exceeded',
      title: 'Feed unavailable',
      message: 'Showing cached and curated music.',
    };
  }
  if (
    status === 400 ||
    status === 403 ||
    reason === 'keyInvalid' ||
    reason === 'accessNotConfigured' ||
    reason === 'ipRefererBlocked'
  ) {
    return {
      kind: 'invalid_key',
      title: 'Feed unavailable',
      message: 'Showing cached and curated music.',
    };
  }
  return {
    kind: 'unknown',
    title: 'Feed unavailable',
    message: apiMessage ? 'Showing cached and curated music.' : `Request unavailable (${status}).`,
  };
}

/**
 * Searches YouTube Data API v3 for MUSIC ONLY videos.
 * Always passes `videoCategoryId=10` (Music) and `type=video`.
 * Enriches every result with duration via a batched `videos` lookup.
 */
export async function searchMusicSongs(
  query: string,
  regionCode: string,
  signal?: AbortSignal
): Promise<Song[]> {
  if (!isApiKeyConfigured()) {
    throw new YouTubeSearchError({
      kind: 'missing_key',
      title: 'Feed unavailable',
      message: 'Showing cached and curated music.',
    });
  }

  const key = resolveApiKey();
  const cleanQuery = query.trim() || DEFAULT_SEARCH_QUERY;

  const searchParams = new URLSearchParams({
    part: 'snippet',
    q: cleanQuery,
    type: 'video',
    videoCategoryId: '10', // Music category ONLY
    videoEmbeddable: 'true',
    maxResults: '24',
    key,
  });

  if (regionCode) {
    searchParams.set('regionCode', regionCode);
  }

  let searchRes: Response;
  try {
    searchRes = await fetch(
      `https://www.googleapis.com/youtube/v3/search?${searchParams.toString()}`,
      { signal }
    );
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new YouTubeSearchError({
      kind: 'network',
      title: 'Network connection error',
      message: 'Could not reach YouTube. Check your internet connection and try again.',
    });
  }

  const searchData = await searchRes.json().catch(() => ({}));
  if (!searchRes.ok) {
    const firstErr = searchData?.error?.errors?.[0];
    const reason = firstErr?.reason || '';
    const apiMessage = decodeHtmlEntities(searchData?.error?.message || '');
    throw new YouTubeSearchError(classifyApiError(searchRes.status, reason, apiMessage));
  }

  const items: SearchItem[] = Array.isArray(searchData.items) ? searchData.items : [];
  const videoIds = items
    .map((item) => item.id?.videoId)
    .filter((id): id is string => Boolean(id));

  if (videoIds.length === 0) {
    return [];
  }

  // Batched lookup for exact ISO 8601 durations and embeddability status
  const detailsMap = new Map<string, VideoDetailsItem>();
  try {
    const detailsParams = new URLSearchParams({
      part: 'contentDetails,status,snippet',
      id: videoIds.join(','),
      key,
    });
    const detailsRes = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?${detailsParams.toString()}`,
      { signal }
    );
    if (detailsRes.ok) {
      const detailsData = await detailsRes.json();
      const detailsItems: VideoDetailsItem[] = Array.isArray(detailsData.items)
        ? detailsData.items
        : [];
      for (const detail of detailsItems) {
        detailsMap.set(detail.id, detail);
      }
    }
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    // Non-fatal: continue with search snippet data if details lookup fails transiently
  }

  const songs: Song[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    const id = item.id?.videoId;
    if (!id || seen.has(id)) continue;

    const detail = detailsMap.get(id);
    // Double-check embeddability & music category when details are available
    if (detail?.status && detail.status.embeddable === false) continue;
    if (detail?.snippet?.categoryId && detail.snippet.categoryId !== '10') continue;

    const snippet = detail?.snippet || item.snippet;
    const title = decodeHtmlEntities(snippet?.title || 'Untitled Song');
    const channelTitle = decodeHtmlEntities(snippet?.channelTitle || 'Unknown Artist');
    const thumbMed =
      snippet?.thumbnails?.medium?.url ||
      snippet?.thumbnails?.default?.url ||
      `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
    const thumbHigh =
      snippet?.thumbnails?.high?.url ||
      thumbMed ||
      `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

    const durationSec = detail?.contentDetails?.duration
      ? parseIsoDuration(detail.contentDetails.duration)
      : 0;

    songs.push({
      id,
      title,
      channelTitle,
      thumbnail: thumbMed,
      thumbnailHigh: thumbHigh,
      durationSec,
      durationLabel: durationSec > 0 ? formatTime(durationSec) : 'Music',
    });
    seen.add(id);
  }

  return songs;
}

/**
 * Maps a `videos.list` item into a normalized Song entry.
 */
function mapVideoDetailToSong(detail: VideoDetailsItem): Song {
  const id = detail.id;
  const snippet = detail.snippet;
  const title = decodeHtmlEntities(snippet?.title || 'Untitled Song');
  const channelTitle = decodeHtmlEntities(snippet?.channelTitle || 'Unknown Artist');
  const thumbMed =
    snippet?.thumbnails?.medium?.url ||
    snippet?.thumbnails?.default?.url ||
    `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
  const thumbHigh =
    snippet?.thumbnails?.high?.url ||
    thumbMed ||
    `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
  const durationSec = detail.contentDetails?.duration
    ? parseIsoDuration(detail.contentDetails.duration)
    : 0;

  return {
    id,
    title,
    channelTitle,
    thumbnail: thumbMed,
    thumbnailHigh: thumbHigh,
    durationSec,
    durationLabel: durationSec > 0 ? formatTime(durationSec) : 'Music',
  };
}

/**
 * Fetches Trending Music via `videos.list` with `chart=mostPopular`,
 * `videoCategoryId=10`, and `regionCode` from Settings (default BD).
 * Supports pagination via `pageToken`. Costs only 1 API quota unit per page.
 */
export async function fetchTrendingMusic(
  regionCode: string,
  pageToken?: string | null,
  signal?: AbortSignal
): Promise<PaginatedSongsResult> {
  if (!isApiKeyConfigured()) {
    throw new YouTubeSearchError({
      kind: 'missing_key',
      title: 'Feed unavailable',
      message: 'Showing cached and curated music.',
    });
  }

  const key = resolveApiKey();
  const params = new URLSearchParams({
    part: 'snippet,contentDetails,status',
    chart: 'mostPopular',
    videoCategoryId: '10', // Music ONLY
    regionCode: regionCode || DEFAULT_REGION_CODE,
    maxResults: '12',
    key,
  });

  if (pageToken) {
    params.set('pageToken', pageToken);
  }

  let res: Response;
  try {
    res = await fetch(`https://www.googleapis.com/youtube/v3/videos?${params.toString()}`, {
      signal,
    });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new YouTubeSearchError({
      kind: 'network',
      title: 'Network connection error',
      message: 'Could not reach YouTube. Check your internet connection and try again.',
    });
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const firstErr = data?.error?.errors?.[0];
    const reason = firstErr?.reason || '';
    const apiMessage = decodeHtmlEntities(data?.error?.message || '');
    throw new YouTubeSearchError(classifyApiError(res.status, reason, apiMessage));
  }

  const items: VideoDetailsItem[] = Array.isArray(data.items) ? data.items : [];
  const songs: Song[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    if (!item.id || seen.has(item.id)) continue;
    if (item.status && item.status.embeddable === false) continue;
    songs.push(mapVideoDetailToSong(item));
    seen.add(item.id);
  }

  return {
    songs,
    nextPageToken: typeof data.nextPageToken === 'string' ? data.nextPageToken : null,
  };
}

/**
 * Fetches New Songs released in the last 7 days via `search.list` with
 * `type=video`, `videoCategoryId=10`, `videoEmbeddable=true`, `order=date`,
 * and `publishedAfter` = 7 days ago. Enriches durations via batched `videos.list`.
 */
export async function fetchNewSongs(
  regionCode: string,
  pageToken?: string | null,
  signal?: AbortSignal
): Promise<PaginatedSongsResult> {
  if (!isApiKeyConfigured()) {
    throw new YouTubeSearchError({
      kind: 'missing_key',
      title: 'Feed unavailable',
      message: 'Showing cached and curated music.',
    });
  }

  const key = resolveApiKey();
  const sevenDaysAgoIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const searchParams = new URLSearchParams({
    part: 'snippet',
    type: 'video',
    videoCategoryId: '10', // Music ONLY
    videoEmbeddable: 'true',
    order: 'date',
    publishedAfter: sevenDaysAgoIso,
    regionCode: regionCode || DEFAULT_REGION_CODE,
    maxResults: '12',
    key,
  });

  if (pageToken) {
    searchParams.set('pageToken', pageToken);
  }

  let searchRes: Response;
  try {
    searchRes = await fetch(
      `https://www.googleapis.com/youtube/v3/search?${searchParams.toString()}`,
      { signal }
    );
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new YouTubeSearchError({
      kind: 'network',
      title: 'Network connection error',
      message: 'Could not reach YouTube. Check your internet connection and try again.',
    });
  }

  const searchData = await searchRes.json().catch(() => ({}));
  if (!searchRes.ok) {
    const firstErr = searchData?.error?.errors?.[0];
    const reason = firstErr?.reason || '';
    const apiMessage = decodeHtmlEntities(searchData?.error?.message || '');
    throw new YouTubeSearchError(classifyApiError(searchRes.status, reason, apiMessage));
  }

  const items: SearchItem[] = Array.isArray(searchData.items) ? searchData.items : [];
  const nextPageToken =
    typeof searchData.nextPageToken === 'string' ? searchData.nextPageToken : null;
  const videoIds = items
    .map((item) => item.id?.videoId)
    .filter((id): id is string => Boolean(id));

  if (videoIds.length === 0) {
    return { songs: [], nextPageToken };
  }

  const detailsMap = new Map<string, VideoDetailsItem>();
  try {
    const detailsParams = new URLSearchParams({
      part: 'contentDetails,status,snippet',
      id: videoIds.join(','),
      key,
    });
    const detailsRes = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?${detailsParams.toString()}`,
      { signal }
    );
    if (detailsRes.ok) {
      const detailsData = await detailsRes.json();
      const detailsItems: VideoDetailsItem[] = Array.isArray(detailsData.items)
        ? detailsData.items
        : [];
      for (const detail of detailsItems) {
        detailsMap.set(detail.id, detail);
      }
    }
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
  }

  const songs: Song[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    const id = item.id?.videoId;
    if (!id || seen.has(id)) continue;

    const detail = detailsMap.get(id);
    if (detail?.status && detail.status.embeddable === false) continue;
    if (detail?.snippet?.categoryId && detail.snippet.categoryId !== '10') continue;

    if (detail) {
      songs.push(mapVideoDetailToSong(detail));
    } else {
      const sn = item.snippet;
      const thumbMed =
        sn?.thumbnails?.medium?.url ||
        sn?.thumbnails?.default?.url ||
        `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
      songs.push({
        id,
        title: decodeHtmlEntities(sn?.title || 'Untitled Song'),
        channelTitle: decodeHtmlEntities(sn?.channelTitle || 'Unknown Artist'),
        thumbnail: thumbMed,
        thumbnailHigh: sn?.thumbnails?.high?.url || thumbMed,
        durationSec: 0,
        durationLabel: 'Music',
      });
    }
    seen.add(id);
  }

  return { songs, nextPageToken };
}

/**
 * Checks if a URL points to a direct audio stream (bypassing YouTube iframe).
 */
export function isDirectAudioUrl(url?: string): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  return /\.(mp3|m4a|aac|ogg|opus|wav|flac|webm)(\?.*)?$/i.test(trimmed);
}

interface RawAdminPick {
  id?: string | number;
  title?: string;
  channel?: string;
  thumbnail?: string;
  audioUrl?: string;
  streamUrl?: string;
  url?: string;
}

/**
 * Loads Admin Picks via HTTP GET (follows Google Apps Script redirects).
 * Expected response: JSON array of `{ id, title, channel, thumbnail }`.
 * Optional direct audio URLs (`audioUrl` / `streamUrl` / `url`) bypass YouTube iframe.
 */
export async function fetchAdminPicks(signal?: AbortSignal): Promise<Song[]> {
  const res = await fetch(ADMIN_PICKS_URL, {
    method: 'GET',
    redirect: 'follow',
    signal,
  });

  if (!res.ok) {
    throw new Error(`Admin Picks request failed (HTTP ${res.status})`);
  }

  const payload = (await res.json()) as unknown;
  if (!Array.isArray(payload)) {
    throw new Error('Admin Picks response was not a JSON array.');
  }

  const songs: Song[] = [];
  const seen = new Set<string>();

  for (const rawItem of payload as RawAdminPick[]) {
    if (!rawItem || typeof rawItem !== 'object') continue;
    const id = String(rawItem.id ?? '').trim();
    if (!id || seen.has(id)) continue;

    const title = decodeHtmlEntities(String(rawItem.title || 'Untitled Song'));
    const channelTitle = decodeHtmlEntities(String(rawItem.channel || 'Admin Pick'));

    const candidateDirectUrl = [rawItem.audioUrl, rawItem.streamUrl, rawItem.url].find(
      (u) => typeof u === 'string' && isDirectAudioUrl(u)
    );

    const safeThumb =
      typeof rawItem.thumbnail === 'string' && /^https?:\/\//i.test(rawItem.thumbnail.trim())
        ? rawItem.thumbnail.trim()
        : candidateDirectUrl
        ? ''
        : `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`;

    songs.push({
      id,
      title,
      channelTitle,
      thumbnail: safeThumb,
      thumbnailHigh: safeThumb,
      durationSec: 0,
      durationLabel: candidateDirectUrl ? 'Direct' : 'Pick',
      source: candidateDirectUrl ? 'direct' : 'youtube',
      audioUrl: candidateDirectUrl,
    });
    seen.add(id);
  }

  return songs;
}

/**
 * Fetches real metadata (`[title, channelTitle, durationSec]`) for a batch of YouTube video IDs.
 * Uses batched YouTube Data API v3 `videos.list` when `VITE_YOUTUBE_API_KEY` is configured,
 * and silently falls back to YouTube's public oEmbed endpoint for any unresolved IDs.
 * Never fabricates fake titles or channels.
 */
export async function fetchVideoMetadataBatch(
  videoIds: string[],
  signal?: AbortSignal
): Promise<Record<string, [string, string, number]>> {
  const uniqueIds = Array.from(new Set(videoIds.filter(Boolean)));
  const result: Record<string, [string, string, number]> = {};
  if (uniqueIds.length === 0) return result;

  const key = resolveApiKey();
  if (key) {
    // YouTube Data API v3 videos.list accepts up to 50 comma-separated IDs per request
    for (let i = 0; i < uniqueIds.length; i += 50) {
      if (signal?.aborted) break;
      const chunk = uniqueIds.slice(i, i + 50);
      try {
        const params = new URLSearchParams({
          part: 'snippet,contentDetails',
          id: chunk.join(','),
          key,
        });
        const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?${params.toString()}`, {
          signal,
        });
        if (!res.ok) continue;
        const data = await res.json();
        const items: VideoDetailsItem[] = Array.isArray(data.items) ? data.items : [];
        for (const item of items) {
          if (!item?.id) continue;
          const title = decodeHtmlEntities(item.snippet?.title || '');
          const channelTitle = decodeHtmlEntities(item.snippet?.channelTitle || '');
          const durationSec = item.contentDetails?.duration
            ? parseIsoDuration(item.contentDetails.duration)
            : 0;
          if (title) {
            result[item.id] = [title, channelTitle, durationSec];
          }
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') break;
        // Silently fall through to oEmbed fallback
      }
    }
  }

  // Silently fill any unresolved IDs via YouTube's public no-key oEmbed endpoint
  const missingIds = uniqueIds.filter((id) => !result[id]);
  if (missingIds.length > 0 && !signal?.aborted) {
    const CONCURRENCY = 6;
    let cursor = 0;
    const worker = async () => {
      while (cursor < missingIds.length && !signal?.aborted) {
        const id = missingIds[cursor++];
        try {
          const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
            `https://www.youtube.com/watch?v=${id}`
          )}&format=json`;
          const res = await fetch(oembedUrl, { signal });
          if (!res.ok) continue;
          const data = (await res.json()) as { title?: string; author_name?: string };
          const title = decodeHtmlEntities(String(data.title || '').trim());
          const channelTitle = decodeHtmlEntities(String(data.author_name || '').trim());
          if (title) {
            result[id] = [title, channelTitle, 0];
          }
        } catch (err) {
          if ((err as Error).name === 'AbortError') break;
          // Ignore unavailable/private videos silently
        }
      }
    };
    const workers = Array.from(
      { length: Math.min(CONCURRENCY, missingIds.length) },
      () => worker()
    );
    await Promise.allSettled(workers);
  }

  return result;
}

/**
 * Loads the official YouTube IFrame Player API once and resolves with `window.YT`.
 */
let iframeApiPromise: Promise<YTGlobal> | null = null;

export function loadYouTubeIFrameAPI(): Promise<YTGlobal> {
  if (window.YT && window.YT.Player) {
    return Promise.resolve(window.YT);
  }
  if (iframeApiPromise) {
    return iframeApiPromise;
  }

  iframeApiPromise = new Promise<YTGlobal>((resolve, reject) => {
    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevCallback === 'function') prevCallback();
      if (window.YT) resolve(window.YT);
      else reject(new Error('YouTube IFrame API failed to initialize.'));
    };

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        iframeApiPromise = null;
        reject(new Error('Could not load YouTube IFrame Player API script.'));
      };
      document.head.appendChild(script);
    }
  });

  return iframeApiPromise;
}

/**
 * Returns a human-readable message for YouTube IFrame Player error codes.
 */
export function describePlayerError(code: number): string {
  switch (code) {
    case 2:
      return 'Invalid video request';
    case 5:
      return 'Playback error in browser player';
    case 100:
      return 'Song unavailable or removed';
    case 101:
    case 150:
      return 'Embedding disabled by uploader';
    default:
      return 'Song cannot be played here';
  }
}
