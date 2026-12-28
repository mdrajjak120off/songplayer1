import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  ArrowDown,
  ArrowLeft,
  Clock,
  Download,
  ExternalLink,
  Globe,
  Heart,
  LayoutGrid,
  List,
  Loader2,
  Maximize2,
  Minimize2,
  Play,
  RefreshCw,
  Repeat,
  Repeat1,
  Search,
  Settings,
  Shuffle,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ActiveTab,
  ApiErrorState,
  RepeatMode,
  Song,
  VideoMode,
  ViewLayout,
  YTPlayerInstance,
} from './types/song';
import {
  DEFAULT_REGION_CODE,
  DEFAULT_SEARCH_QUERY,
  QUICK_DISCOVERY_QUERIES,
  REGION_OPTIONS,
  YOUTUBE_NOCOOKIE_HOST,
  YouTubeSearchError,
  describePlayerError,
  fetchAdminPicks,
  fetchNewSongs,
  fetchTrendingMusic,
  formatRelativeTime,
  loadYouTubeIFrameAPI,
  searchMusicSongs,
} from './lib/youtube';
import {
  clearStoredHistory,
  isNewSongsCacheFresh,
  loadAdminPicksCache,
  loadFavorites,
  loadHistory,
  loadNewSongsCache,
  loadPrefs,
  pushHistoryItem,
  saveAdminPicksCache,
  saveFavorites,
  saveNewSongsCache,
  savePrefs,
} from './lib/storage';
import {
  deleteLocalAudioTrack,
  getLocalAudioBlob,
  listLocalAudioTracks,
  saveLocalAudioFile,
} from './lib/audioDb';
import {
  allowDeliberateExternalNavigation,
  installPopupGuard,
} from './lib/popupGuard';
import { SongCard } from './components/SongCard';
import { SetupNotice } from './components/SetupNotice';
import { PlayerBar } from './components/PlayerBar';
import { QueueDrawer } from './components/QueueDrawer';
import { SettingsModal } from './components/SettingsModal';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener: (type: 'release', listener: () => void) => void;
}

type NavigatorWithWakeLock = Navigator & {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
};

export default function App() {
  const initialPrefs = useMemo(() => loadPrefs(), []);

  // Navigation & search state
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [viewLayout, setViewLayout] = useState<ViewLayout>('grid');
  const [searchInput, setSearchInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [isSearchMode, setIsSearchMode] = useState(false);
  const [regionCode, setRegionCode] = useState(
    initialPrefs.regionCode || DEFAULT_REGION_CODE
  );

  // Search results state
  const [searchResults, setSearchResults] = useState<Song[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<ApiErrorState | null>(null);

  // Trending Music section state (videos.list?chart=mostPopular&videoCategoryId=10)
  const [trendingSongs, setTrendingSongs] = useState<Song[]>([]);
  const [trendingPageToken, setTrendingPageToken] = useState<string | null>(null);
  const [isTrendingLoading, setIsTrendingLoading] = useState(false);
  const [isTrendingLoadingMore, setIsTrendingLoadingMore] = useState(false);
  const [trendingError, setTrendingError] = useState<ApiErrorState | null>(null);

  // New Songs section state (search.list order=date, last 7 days, cached 24h)
  const [newSongs, setNewSongs] = useState<Song[]>([]);
  const [newSongsPageToken, setNewSongsPageToken] = useState<string | null>(null);
  const [newSongsFetchedAt, setNewSongsFetchedAt] = useState<number | null>(null);
  const [isNewLoading, setIsNewLoading] = useState(false);
  const [isNewLoadingMore, setIsNewLoadingMore] = useState(false);
  const [newSongsError, setNewSongsError] = useState<ApiErrorState | null>(null);

  // Pull-to-refresh state for Trending Music
  const [pullDistance, setPullDistance] = useState(0);
  const [isPullRefreshing, setIsPullRefreshing] = useState(false);
  const pullStartYRef = useRef<number | null>(null);
  const PULL_THRESHOLD = 64;

  // Persisted library
  const [favorites, setFavorites] = useState<Song[]>(() => loadFavorites());
  const [history, setHistory] = useState<Song[]>(() => loadHistory());

  // Playback & queue state
  const [queue, setQueue] = useState<Song[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(initialPrefs.volume);
  const [isMuted, setIsMuted] = useState(false);
  const [shuffle, setShuffle] = useState(initialPrefs.shuffle);
  const [repeat, setRepeat] = useState<RepeatMode>(initialPrefs.repeat);

  // Admin Picks row state (Google Apps Script JSON feed, cached offline)
  const [adminPicks, setAdminPicks] = useState<Song[]>(
    () => loadAdminPicksCache()?.songs ?? []
  );
  const [isAdminLoading, setIsAdminLoading] = useState(false);

  // Local offline audio queue (IndexedDB + HTML5 <audio>, 100% ad-free)
  const [localTracks, setLocalTracks] = useState<Song[]>([]);

  // Overlays & UI chrome
  const [videoMode, setVideoMode] = useState<VideoMode>('hidden');
  const [queueOpen, setQueueOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Wake Lock ("Keep screen on")
  const wakeLockSupported =
    typeof navigator !== 'undefined' && Boolean((navigator as NavigatorWithWakeLock).wakeLock);
  const [wakeLockEnabled, setWakeLockEnabled] = useState(false);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);

  // Persistent YouTube IFrame API + HTML5 <audio> refs
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const playerReadyRef = useRef(false);
  const pendingVideoIdRef = useRef<string | null>(null);
  const ytContainerRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const localObjectUrlRef = useRef<string | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const trendingAbortRef = useRef<AbortController | null>(null);
  const newSongsAbortRef = useRef<AbortController | null>(null);
  const adminAbortRef = useRef<AbortController | null>(null);
  const consecutiveErrorsRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);

  // Keep fresh state refs for YT event callbacks & Media Session handlers
  const queueRef = useRef(queue);
  const currentIndexRef = useRef(currentIndex);
  const shuffleRef = useRef(shuffle);
  const repeatRef = useRef(repeat);
  const volumeRef = useRef(volume);
  const isMutedRef = useRef(isMuted);

  queueRef.current = queue;
  currentIndexRef.current = currentIndex;
  shuffleRef.current = shuffle;
  repeatRef.current = repeat;
  volumeRef.current = volume;
  isMutedRef.current = isMuted;

  const currentSong = currentIndex >= 0 && currentIndex < queue.length ? queue[currentIndex] : null;
  const favoriteIds = useMemo(() => new Set(favorites.map((s) => s.id)), [favorites]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3400);
  }, []);

  // Persist preferences whenever they change
  useEffect(() => {
    savePrefs({ volume, shuffle, repeat, regionCode });
  }, [volume, shuffle, repeat, regionCode]);

  const mergeUniqueSongs = (existing: Song[], incoming: Song[]): Song[] => {
    const seen = new Set(existing.map((s) => s.id));
    const merged = [...existing];
    for (const song of incoming) {
      if (!seen.has(song.id)) {
        merged.push(song);
        seen.add(song.id);
      }
    }
    return merged;
  };

  // Load Trending Music via videos.list (chart=mostPopular, videoCategoryId=10)
  const loadTrending = useCallback(
    async (region: string, options?: { pageToken?: string | null; append?: boolean }) => {
      const append = Boolean(options?.append);
      if (!append) {
        trendingAbortRef.current?.abort();
        const controller = new AbortController();
        trendingAbortRef.current = controller;
        setIsTrendingLoading(true);
        setTrendingError(null);

        try {
          const result = await fetchTrendingMusic(region, null, controller.signal);
          if (!controller.signal.aborted) {
            setTrendingSongs(result.songs);
            setTrendingPageToken(result.nextPageToken);
          }
        } catch (err) {
          if ((err as Error).name === 'AbortError') return;
          if (err instanceof YouTubeSearchError) {
            setTrendingError(err.state);
          } else {
            setTrendingError({
              kind: 'unknown',
              title: 'Could not load Trending Music',
              message: 'Please check your connection and try again.',
            });
          }
          setTrendingSongs([]);
          setTrendingPageToken(null);
        } finally {
          if (!controller.signal.aborted) {
            setIsTrendingLoading(false);
          }
        }
      } else {
        const token = options?.pageToken;
        if (!token || isTrendingLoadingMore) return;
        setIsTrendingLoadingMore(true);
        try {
          const result = await fetchTrendingMusic(region, token);
          setTrendingSongs((prev) => mergeUniqueSongs(prev, result.songs));
          setTrendingPageToken(result.nextPageToken);
        } catch (err) {
          showToast(
            err instanceof YouTubeSearchError
              ? err.state.title
              : 'Could not load more Trending Music'
          );
        } finally {
          setIsTrendingLoadingMore(false);
        }
      }
    },
    [isTrendingLoadingMore, showToast]
  );

  // Load New Songs (last 7 days) with 24-hour localStorage cache to save API quota
  const loadNewSongs = useCallback(
    async (
      region: string,
      options?: { pageToken?: string | null; append?: boolean; forceRefresh?: boolean }
    ) => {
      const append = Boolean(options?.append);
      const forceRefresh = Boolean(options?.forceRefresh);

      if (!append) {
        const cached = loadNewSongsCache(region);
        if (!forceRefresh && isNewSongsCacheFresh(cached) && cached) {
          setNewSongs(cached.songs);
          setNewSongsPageToken(cached.nextPageToken);
          setNewSongsFetchedAt(cached.fetchedAt);
          setNewSongsError(null);
          setIsNewLoading(false);
          return;
        }

        newSongsAbortRef.current?.abort();
        const controller = new AbortController();
        newSongsAbortRef.current = controller;
        setIsNewLoading(true);
        setNewSongsError(null);

        try {
          const result = await fetchNewSongs(region, null, controller.signal);
          if (!controller.signal.aborted) {
            setNewSongs(result.songs);
            setNewSongsPageToken(result.nextPageToken);
            if (result.songs.length > 0) {
              const saved = saveNewSongsCache(region, result.songs, result.nextPageToken);
              setNewSongsFetchedAt(saved.fetchedAt);
            } else {
              setNewSongsFetchedAt(Date.now());
            }
          }
        } catch (err) {
          if ((err as Error).name === 'AbortError') return;
          // If stale cache exists and refresh failed (e.g. quota exceeded), keep showing cached songs
          if (cached && cached.songs.length > 0) {
            setNewSongs(cached.songs);
            setNewSongsPageToken(cached.nextPageToken);
            setNewSongsFetchedAt(cached.fetchedAt);
            showToast('Showing cached New Songs (refresh failed)');
          } else {
            setNewSongs([]);
            setNewSongsPageToken(null);
            if (err instanceof YouTubeSearchError) {
              setNewSongsError(err.state);
            } else {
              setNewSongsError({
                kind: 'unknown',
                title: 'Could not load New Songs',
                message: 'Please check your connection and try again.',
              });
            }
          }
        } finally {
          if (!controller.signal.aborted) {
            setIsNewLoading(false);
          }
        }
      } else {
        const token = options?.pageToken;
        if (!token || isNewLoadingMore) return;
        setIsNewLoadingMore(true);
        try {
          const result = await fetchNewSongs(region, token);
          setNewSongs((prev) => {
            const merged = mergeUniqueSongs(prev, result.songs);
            const saved = saveNewSongsCache(
              region,
              merged,
              result.nextPageToken,
              newSongsFetchedAt ?? Date.now()
            );
            setNewSongsFetchedAt(saved.fetchedAt);
            return merged;
          });
          setNewSongsPageToken(result.nextPageToken);
        } catch (err) {
          showToast(
            err instanceof YouTubeSearchError ? err.state.title : 'Could not load more New Songs'
          );
        } finally {
          setIsNewLoadingMore(false);
        }
      }
    },
    [isNewLoadingMore, newSongsFetchedAt, showToast]
  );

  // Load Admin Picks (HTTP GET following redirects) & cache for offline display
  const loadAdminPicksList = useCallback(async () => {
    adminAbortRef.current?.abort();
    const controller = new AbortController();
    adminAbortRef.current = controller;
    setIsAdminLoading(true);
    try {
      const picks = await fetchAdminPicks(controller.signal);
      if (!controller.signal.aborted) {
        setAdminPicks(picks);
        if (picks.length > 0) {
          saveAdminPicksCache(picks);
        }
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      // Offline / transient failure: keep cached list visible
    } finally {
      if (!controller.signal.aborted) {
        setIsAdminLoading(false);
      }
    }
  }, []);

  // Pull-to-refresh handler for Admin Picks + Trending Music
  const handleRefreshTrending = useCallback(async () => {
    setIsPullRefreshing(true);
    try {
      await Promise.allSettled([
        loadAdminPicksList(),
        loadTrending(regionCode),
      ]);
      showToast('Home feed refreshed');
    } finally {
      setIsPullRefreshing(false);
      setPullDistance(0);
    }
  }, [loadAdminPicksList, loadTrending, regionCode, showToast]);

  // Fetch user search query (music only)
  const runSearch = useCallback(async (queryText: string, region: string) => {
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;

    const effectiveQuery = queryText.trim() || DEFAULT_SEARCH_QUERY;
    setActiveQuery(effectiveQuery);
    setIsSearchMode(true);
    setIsSearching(true);
    setSearchError(null);

    try {
      const results = await searchMusicSongs(effectiveQuery, region, controller.signal);
      if (!controller.signal.aborted) {
        setSearchResults(results);
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      if (err instanceof YouTubeSearchError) {
        setSearchError(err.state);
      } else {
        setSearchError({
          kind: 'unknown',
          title: 'Something went wrong',
          message: 'Could not load music results. Please check your connection and try again.',
        });
      }
      setSearchResults([]);
    } finally {
      if (!controller.signal.aborted) {
        setIsSearching(false);
      }
    }
  }, []);

  // Install popup/redirect guard once on mount
  useEffect(() => {
    return installPopupGuard();
  }, []);

  // Auto-load Admin Picks, Trending Music, cached New Songs, and offline Local Audio Queue
  useEffect(() => {
    const startRegion = initialPrefs.regionCode || DEFAULT_REGION_CODE;
    void loadAdminPicksList();
    void loadTrending(startRegion);
    void loadNewSongs(startRegion);
    void listLocalAudioTracks().then((tracks) => setLocalTracks(tracks));
    return () => {
      searchAbortRef.current?.abort();
      trendingAbortRef.current?.abort();
      newSongsAbortRef.current?.abort();
      adminAbortRef.current?.abort();
      if (localObjectUrlRef.current) {
        URL.revokeObjectURL(localObjectUrlRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isDirectSong = (song: Song | null): boolean =>
    Boolean(song && (song.source === 'local' || song.source === 'direct'));

  const stopDirectAudio = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    if (localObjectUrlRef.current) {
      URL.revokeObjectURL(localObjectUrlRef.current);
      localObjectUrlRef.current = null;
    }
  }, []);

  // Play a specific index inside the active queue (routes local/direct to HTML5 <audio>, YouTube to nocookie iframe)
  const loadQueueIndex = useCallback(
    (index: number, listOverride?: Song[]) => {
      const activeList = listOverride ?? queueRef.current;
      if (index < 0 || index >= activeList.length) return;
      const song = activeList[index];
      setCurrentIndex(index);
      setCurrentTime(0);
      setDuration(song.durationSec || 0);

      // Record in listening history (localStorage)
      setHistory((prev) => pushHistoryItem(prev, song));

      if (song.source === 'local' || song.source === 'direct') {
        // Bypass YouTube iframe completely for guaranteed 100% ad-free playback
        try {
          playerRef.current?.pauseVideo();
        } catch {
          // Ignore if YT player not initialized yet
        }
        setVideoMode('hidden');

        const startHtml5Audio = (src: string) => {
          const audio = audioRef.current;
          if (!audio) return;
          audio.src = src;
          audio.volume = isMutedRef.current ? 0 : volumeRef.current / 100;
          audio.muted = isMutedRef.current;
          void audio.play().catch(() => {
            setIsPlaying(false);
            showToast('Tap Play to start audio');
          });
        };

        if (song.source === 'direct' && song.audioUrl) {
          stopDirectAudio();
          startHtml5Audio(song.audioUrl);
        } else if (song.source === 'local') {
          stopDirectAudio();
          void getLocalAudioBlob(song.id).then((blob) => {
            if (!blob) {
              showToast('Offline audio file not found');
              return;
            }
            const objUrl = URL.createObjectURL(blob);
            localObjectUrlRef.current = objUrl;
            startHtml5Audio(objUrl);
          });
        }
        return;
      }

      // YouTube privacy-enhanced playback
      stopDirectAudio();
      setVideoMode((prev) => (prev === 'hidden' ? 'mini' : prev));

      if (playerReadyRef.current && playerRef.current) {
        playerRef.current.loadVideoById(song.id);
        if (isMutedRef.current) {
          playerRef.current.mute();
        } else {
          playerRef.current.unMute();
          playerRef.current.setVolume(volumeRef.current);
        }
      } else {
        pendingVideoIdRef.current = song.id;
      }
    },
    [showToast, stopDirectAudio]
  );

  // Advance to next track (handles shuffle, repeat-one, repeat-all, and error skips)
  const playNext = useCallback(
    (fromEnded = false) => {
      const list = queueRef.current;
      const idx = currentIndexRef.current;
      if (list.length === 0) return;
      const active = idx >= 0 && idx < list.length ? list[idx] : null;

      if (fromEnded && repeatRef.current === 'one') {
        consecutiveErrorsRef.current = 0;
        if (isDirectSong(active) && audioRef.current) {
          audioRef.current.currentTime = 0;
          void audioRef.current.play().catch(() => {});
        } else if (playerReadyRef.current && playerRef.current) {
          playerRef.current.seekTo(0, true);
          playerRef.current.playVideo();
        }
        return;
      }

      if (shuffleRef.current && list.length > 1) {
        let nextIdx = idx;
        while (nextIdx === idx) {
          nextIdx = Math.floor(Math.random() * list.length);
        }
        loadQueueIndex(nextIdx);
        return;
      }

      if (idx + 1 < list.length) {
        loadQueueIndex(idx + 1);
      } else if (repeatRef.current === 'all' || (!fromEnded && list.length > 0)) {
        loadQueueIndex(0);
      } else {
        setIsPlaying(false);
      }
    },
    [loadQueueIndex]
  );

  // Return to previous track (or restart if > 3s played)
  const playPrev = useCallback(() => {
    const list = queueRef.current;
    const idx = currentIndexRef.current;
    if (list.length === 0) return;
    const active = idx >= 0 && idx < list.length ? list[idx] : null;

    const elapsed = isDirectSong(active)
      ? audioRef.current?.currentTime || 0
      : playerReadyRef.current && playerRef.current
      ? playerRef.current.getCurrentTime()
      : 0;

    if (elapsed > 3) {
      if (isDirectSong(active) && audioRef.current) {
        audioRef.current.currentTime = 0;
      } else if (playerRef.current) {
        playerRef.current.seekTo(0, true);
      }
      setCurrentTime(0);
      return;
    }

    if (shuffleRef.current && list.length > 1) {
      let prevIdx = idx;
      while (prevIdx === idx) {
        prevIdx = Math.floor(Math.random() * list.length);
      }
      loadQueueIndex(prevIdx);
      return;
    }

    const target = idx - 1 >= 0 ? idx - 1 : repeatRef.current === 'all' ? list.length - 1 : 0;
    loadQueueIndex(target);
  }, [loadQueueIndex]);

  // Keep refs to navigation functions for YT/audio event callbacks
  const playNextRef = useRef(playNext);
  const playPrevRef = useRef(playPrev);
  playNextRef.current = playNext;
  playPrevRef.current = playPrev;

  // Initialize privacy-enhanced YouTube IFrame Player API (youtube-nocookie.com)
  useEffect(() => {
    let disposed = false;

    loadYouTubeIFrameAPI()
      .then((YT) => {
        if (disposed || !ytContainerRef.current) return;

        const player = new YT.Player(ytContainerRef.current, {
          width: '100%',
          height: '100%',
          host: YOUTUBE_NOCOOKIE_HOST,
          playerVars: {
            autoplay: 0,
            controls: 1,
            rel: 0,
            modestbranding: 1,
            iv_load_policy: 3,
            playsinline: 1,
            enablejsapi: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (event) => {
              if (disposed) return;
              playerRef.current = event.target;
              playerReadyRef.current = true;
              event.target.setVolume(volumeRef.current);
              if (isMutedRef.current) event.target.mute();

              if (pendingVideoIdRef.current) {
                const pending = pendingVideoIdRef.current;
                pendingVideoIdRef.current = null;
                event.target.loadVideoById(pending);
              }
            },
            onStateChange: (event) => {
              if (disposed) return;
              const active = queueRef.current[currentIndexRef.current];
              if (isDirectSong(active)) return;
              const state = event.data;
              if (state === YT.PlayerState.PLAYING) {
                consecutiveErrorsRef.current = 0;
                setIsPlaying(true);
                const d = event.target.getDuration();
                if (d > 0) setDuration(d);
              } else if (state === YT.PlayerState.PAUSED) {
                setIsPlaying(false);
              } else if (state === YT.PlayerState.ENDED) {
                setIsPlaying(false);
                playNextRef.current(true);
              }
            },
            onError: (event) => {
              if (disposed) return;
              const active = queueRef.current[currentIndexRef.current];
              if (isDirectSong(active)) return;
              const reason = describePlayerError(event.data);
              const listLength = queueRef.current.length;
              consecutiveErrorsRef.current += 1;

              if (listLength > 1 && consecutiveErrorsRef.current < listLength) {
                showToast(`${reason} — skipping to next song`);
                playNextRef.current(false);
              } else {
                setIsPlaying(false);
                showToast(`${reason}. Try choosing another song.`);
              }
            },
          },
        });

        playerRef.current = player;
      })
      .catch(() => {
        if (!disposed) {
          showToast('Could not load YouTube Player. Check your connection.');
        }
      });

    return () => {
      disposed = true;
      playerReadyRef.current = false;
      try {
        playerRef.current?.destroy();
      } catch {
        // Ignore teardown errors
      }
      playerRef.current = null;
    };
  }, [showToast]);

  // Poll playback progress while playing & sync Media Session position state
  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      const active = queueRef.current[currentIndexRef.current];
      try {
        let t = 0;
        let d = 0;
        if (isDirectSong(active) && audioRef.current) {
          t = audioRef.current.currentTime;
          d = audioRef.current.duration;
        } else if (playerReadyRef.current && playerRef.current) {
          t = playerRef.current.getCurrentTime();
          d = playerRef.current.getDuration();
        } else {
          return;
        }
        if (Number.isFinite(t)) setCurrentTime(t);
        if (Number.isFinite(d) && d > 0) {
          setDuration(d);
          if ('mediaSession' in navigator && typeof navigator.mediaSession.setPositionState === 'function') {
            navigator.mediaSession.setPositionState({
              duration: d,
              playbackRate: 1,
              position: Math.min(Math.max(t, 0), d),
            });
          }
        }
      } catch {
        // Ignore transient player polling errors
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [isPlaying]);

  // Media Session API: background playback & lock-screen/notification controls
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;

    if (currentSong) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: currentSong.title,
          artist: currentSong.channelTitle,
          album: 'SongPlay',
          artwork: [
            { src: currentSong.thumbnail, sizes: '320x180', type: 'image/jpeg' },
            { src: currentSong.thumbnailHigh || currentSong.thumbnail, sizes: '480x360', type: 'image/jpeg' },
          ],
        });
      } catch {
        // Ignore MediaMetadata errors on older browsers
      }
    }

    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
  }, [currentSong, isPlaying]);

  useEffect(() => {
    if (!('mediaSession' in navigator)) return;

    const safeSetHandler = (
      action: MediaSessionAction,
      handler: MediaSessionActionHandler | null
    ) => {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {
        // Action unsupported in this browser
      }
    };

    safeSetHandler('play', () => {
      const active = queueRef.current[currentIndexRef.current];
      if (isDirectSong(active)) void audioRef.current?.play().catch(() => {});
      else playerRef.current?.playVideo();
    });
    safeSetHandler('pause', () => {
      const active = queueRef.current[currentIndexRef.current];
      if (isDirectSong(active)) audioRef.current?.pause();
      else playerRef.current?.pauseVideo();
    });
    safeSetHandler('previoustrack', () => playPrevRef.current());
    safeSetHandler('nexttrack', () => playNextRef.current(false));
    safeSetHandler('seekto', (details) => {
      if (typeof details.seekTime !== 'number') return;
      const active = queueRef.current[currentIndexRef.current];
      if (isDirectSong(active) && audioRef.current) {
        audioRef.current.currentTime = details.seekTime;
      } else {
        playerRef.current?.seekTo(details.seekTime, true);
      }
      setCurrentTime(details.seekTime);
    });
    safeSetHandler('seekbackward', (details) => {
      const offset = details.seekOffset || 10;
      const active = queueRef.current[currentIndexRef.current];
      if (isDirectSong(active) && audioRef.current) {
        const target = Math.max(0, audioRef.current.currentTime - offset);
        audioRef.current.currentTime = target;
        setCurrentTime(target);
      } else if (playerRef.current) {
        const target = Math.max(0, playerRef.current.getCurrentTime() - offset);
        playerRef.current.seekTo(target, true);
        setCurrentTime(target);
      }
    });
    safeSetHandler('seekforward', (details) => {
      const offset = details.seekOffset || 10;
      const active = queueRef.current[currentIndexRef.current];
      if (isDirectSong(active) && audioRef.current) {
        const max = audioRef.current.duration || Infinity;
        const target = Math.min(max, audioRef.current.currentTime + offset);
        audioRef.current.currentTime = target;
        setCurrentTime(target);
      } else if (playerRef.current) {
        const max = playerRef.current.getDuration() || 0;
        const target = Math.min(max || Infinity, playerRef.current.getCurrentTime() + offset);
        playerRef.current.seekTo(target, true);
        setCurrentTime(target);
      }
    });
  }, []);

  // Wake Lock API ("Keep screen on") with auto re-acquire on visibility change
  const acquireWakeLock = useCallback(async () => {
    const nav = navigator as NavigatorWithWakeLock;
    if (!nav.wakeLock) return false;
    try {
      const sentinel = await nav.wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      sentinel.addEventListener('release', () => {
        if (wakeLockRef.current === sentinel) {
          wakeLockRef.current = null;
        }
      });
      return true;
    } catch {
      return false;
    }
  }, []);

  const releaseWakeLock = useCallback(async () => {
    if (wakeLockRef.current && !wakeLockRef.current.released) {
      try {
        await wakeLockRef.current.release();
      } catch {
        // Ignore release error
      }
    }
    wakeLockRef.current = null;
  }, []);

  const handleToggleWakeLock = useCallback(async () => {
    if (!wakeLockSupported) {
      showToast('Keep screen on is not supported by this browser.');
      return;
    }
    if (wakeLockEnabled) {
      setWakeLockEnabled(false);
      await releaseWakeLock();
      showToast('Screen sleep restored');
    } else {
      const ok = await acquireWakeLock();
      if (ok) {
        setWakeLockEnabled(true);
        showToast('Keeping screen awake');
      } else {
        setWakeLockEnabled(false);
        showToast('Could not enable Keep screen on');
      }
    }
  }, [wakeLockSupported, wakeLockEnabled, acquireWakeLock, releaseWakeLock, showToast]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && wakeLockEnabled && !wakeLockRef.current) {
        void acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      void releaseWakeLock();
    };
  }, [wakeLockEnabled, acquireWakeLock, releaseWakeLock]);

  // Escape key collapses expanded video or closes drawers/modals
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (settingsOpen) setSettingsOpen(false);
        else if (queueOpen) setQueueOpen(false);
        else if (videoMode === 'expanded') setVideoMode('mini');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settingsOpen, queueOpen, videoMode]);

  // Play song from any visible list & set that list as the active play queue
  const handlePlayFromList = useCallback(
    (sourceList: Song[], song: Song) => {
      if (currentSong?.id === song.id) {
        if (isDirectSong(song)) {
          if (isPlaying) audioRef.current?.pause();
          else void audioRef.current?.play().catch(() => {});
          return;
        }
        if (playerReadyRef.current && playerRef.current) {
          if (isPlaying) playerRef.current.pauseVideo();
          else playerRef.current.playVideo();
          return;
        }
      }

      consecutiveErrorsRef.current = 0;
      const idx = sourceList.findIndex((item) => item.id === song.id);
      if (idx === -1) return;
      setQueue(sourceList);
      loadQueueIndex(idx, sourceList);
    },
    [currentSong, isPlaying, loadQueueIndex]
  );

  const handleTogglePlay = useCallback(() => {
    if (!currentSong) {
      if (queue.length > 0 && currentIndex === -1) {
        loadQueueIndex(0);
      }
      return;
    }
    if (isDirectSong(currentSong)) {
      if (isPlaying) audioRef.current?.pause();
      else void audioRef.current?.play().catch(() => {});
      return;
    }
    if (!playerReadyRef.current || !playerRef.current) return;
    if (isPlaying) {
      playerRef.current.pauseVideo();
    } else {
      playerRef.current.playVideo();
    }
  }, [currentSong, isPlaying, queue.length, currentIndex, loadQueueIndex]);

  const handleSeek = useCallback((time: number) => {
    setCurrentTime(time);
    const active = queueRef.current[currentIndexRef.current];
    if (isDirectSong(active) && audioRef.current) {
      audioRef.current.currentTime = time;
    } else if (playerReadyRef.current && playerRef.current) {
      playerRef.current.seekTo(time, true);
    }
  }, []);

  const handleVolumeChange = useCallback((nextVol: number) => {
    setVolume(nextVol);
    setIsMuted(nextVol === 0);
    if (audioRef.current) {
      audioRef.current.volume = nextVol / 100;
      audioRef.current.muted = nextVol === 0;
    }
    if (playerReadyRef.current && playerRef.current) {
      playerRef.current.setVolume(nextVol);
      if (nextVol === 0) playerRef.current.mute();
      else playerRef.current.unMute();
    }
  }, []);

  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      if (audioRef.current) {
        audioRef.current.muted = next;
        if (!next) audioRef.current.volume = (volumeRef.current || 80) / 100;
      }
      if (playerReadyRef.current && playerRef.current) {
        if (next) playerRef.current.mute();
        else {
          playerRef.current.unMute();
          playerRef.current.setVolume(volumeRef.current || 80);
        }
      }
      return next;
    });
  }, []);

  const handleUploadLocalFiles = useCallback(
    async (files: FileList) => {
      let added = 0;
      for (const file of Array.from(files)) {
        try {
          await saveLocalAudioFile(file);
          added += 1;
        } catch {
          // Skip unreadable files
        }
      }
      const nextList = await listLocalAudioTracks();
      setLocalTracks(nextList);
      if (added > 0) {
        showToast(`Added ${added} offline ${added === 1 ? 'track' : 'tracks'}`);
      }
    },
    [showToast]
  );

  const handleDeleteLocalTrack = useCallback(
    async (id: string) => {
      try {
        await deleteLocalAudioTrack(id);
        const nextList = await listLocalAudioTracks();
        setLocalTracks(nextList);
        if (currentSong?.id === id) {
          stopDirectAudio();
          setIsPlaying(false);
        }
        showToast('Removed offline track');
      } catch {
        showToast('Could not remove track');
      }
    },
    [currentSong, showToast, stopDirectAudio]
  );

  const handleCycleRepeat = useCallback(() => {
    setRepeat((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  }, []);

  const handleToggleFavorite = useCallback(
    (song: Song) => {
      setFavorites((prev) => {
        const exists = prev.some((item) => item.id === song.id);
        const next = exists
          ? prev.filter((item) => item.id !== song.id)
          : [{ ...song, playedAt: undefined }, ...prev];
        saveFavorites(next);
        showToast(exists ? 'Removed from Favorites' : 'Saved to Favorites');
        return next;
      });
    },
    [showToast]
  );

  const handleClearHistory = useCallback(() => {
    clearStoredHistory();
    setHistory([]);
    showToast('History cleared');
  }, [showToast]);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = searchInput.trim();
    setActiveTab('home');
    if (!trimmed) {
      setIsSearchMode(false);
      setActiveQuery('');
      return;
    }
    void runSearch(trimmed, regionCode);
  };

  const handleBackToHomeFeed = () => {
    setIsSearchMode(false);
    setActiveQuery('');
    setSearchInput('');
    setSearchError(null);
  };

  const handleQuickDiscovery = (label: string) => {
    setActiveTab('home');
    if (label === 'Top Hits') {
      handleBackToHomeFeed();
      return;
    }
    setSearchInput(label);
    void runSearch(`${label} song`, regionCode);
  };

  const handleRegionChange = (nextRegion: string) => {
    setRegionCode(nextRegion);
    void loadTrending(nextRegion);
    void loadNewSongs(nextRegion);
    if (isSearchMode && activeQuery) {
      void runSearch(activeQuery, nextRegion);
    }
  };

  // Touch handlers for pull-to-refresh on Trending Music
  const handleTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (activeTab !== 'home' || isSearchMode || isPullRefreshing) return;
    if (window.scrollY <= 4) {
      pullStartYRef.current = e.touches[0].clientY;
    } else {
      pullStartYRef.current = null;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLElement>) => {
    if (pullStartYRef.current === null || activeTab !== 'home' || isSearchMode) return;
    const delta = e.touches[0].clientY - pullStartYRef.current;
    if (delta > 0 && window.scrollY <= 4) {
      setPullDistance(Math.min(92, Math.round(delta * 0.55)));
    } else {
      setPullDistance(0);
    }
  };

  const handleTouchEnd = () => {
    if (pullStartYRef.current === null) return;
    const shouldRefresh = pullDistance >= PULL_THRESHOLD && !isPullRefreshing;
    pullStartYRef.current = null;
    if (shouldRefresh) {
      void handleRefreshTrending();
    } else {
      setPullDistance(0);
    }
  };

  const handleRemoveQueueIndex = (index: number) => {
    setQueue((prev) => {
      const next = prev.filter((_, i) => i !== index);
      if (index === currentIndex) {
        if (next.length === 0) {
          setCurrentIndex(-1);
          setIsPlaying(false);
          setVideoMode('hidden');
          stopDirectAudio();
          playerRef.current?.stopVideo();
        } else {
          const nextIdx = Math.min(index, next.length - 1);
          loadQueueIndex(nextIdx, next);
        }
      } else if (index < currentIndex) {
        setCurrentIndex((ci) => ci - 1);
      }
      return next;
    });
  };

  const handleClearQueue = () => {
    setQueue([]);
    setCurrentIndex(-1);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setVideoMode('hidden');
    stopDirectAudio();
    playerRef.current?.stopVideo();
    showToast('Queue cleared');
  };

  const activeRegionLabel =
    REGION_OPTIONS.find((r) => r.code === regionCode)?.label ?? regionCode;

  const renderSongCollection = (
    list: Song[],
    keyPrefix: string,
    showTimestamp = false
  ) =>
    viewLayout === 'grid' ? (
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
        {list.map((song, idx) => (
          <SongCard
            key={`${keyPrefix}-${song.id}-${idx}`}
            song={song}
            index={idx}
            layout="grid"
            isCurrent={currentSong?.id === song.id}
            isPlaying={isPlaying}
            isFavorite={favoriteIds.has(song.id)}
            showTimestamp={showTimestamp}
            onPlay={(picked) => handlePlayFromList(list, picked)}
            onToggleFavorite={handleToggleFavorite}
          />
        ))}
      </div>
    ) : (
      <div className="flex flex-col divide-y divide-white/[0.04] rounded-2xl bg-[#14161b] p-2">
        {list.map((song, idx) => (
          <SongCard
            key={`${keyPrefix}-${song.id}-${idx}`}
            song={song}
            index={idx}
            layout="list"
            isCurrent={currentSong?.id === song.id}
            isPlaying={isPlaying}
            isFavorite={favoriteIds.has(song.id)}
            showTimestamp={showTimestamp}
            onPlay={(picked) => handlePlayFromList(list, picked)}
            onToggleFavorite={handleToggleFavorite}
          />
        ))}
      </div>
    );

  const nonHomeList = activeTab === 'favorites' ? favorites : history;
  const nonHomeTitle = activeTab === 'favorites' ? 'Favorites' : 'Recently played';
  const nonHomeMeta =
    activeTab === 'favorites'
      ? `${favorites.length} ${favorites.length === 1 ? 'song' : 'songs'} saved in browser`
      : `${history.length} ${history.length === 1 ? 'song' : 'songs'} in history`;

  const newSongsCacheMeta = newSongsFetchedAt
    ? `Last 7 days · Updated ${formatRelativeTime(newSongsFetchedAt).toLowerCase()} · Refreshes daily`
    : 'Last 7 days · Refreshes daily';

  // Compute CSS classes for the persistent YouTube player wrapper so it never unmounts
  const videoWrapperClass =
    videoMode === 'expanded'
      ? 'fixed inset-0 z-50 bg-[#090a0d]/97 backdrop-blur-xl flex flex-col'
      : videoMode === 'mini'
      ? 'fixed bottom-[82px] md:bottom-[90px] right-3 sm:right-5 z-30 w-[calc(100vw-24px)] max-w-[340px] rounded-2xl overflow-hidden bg-[#121419] border border-white/[0.1] shadow-2xl'
      : 'fixed -bottom-[9999px] -left-[9999px] w-[200px] h-[200px] opacity-0 pointer-events-none';

  return (
    <div className="min-h-screen bg-[#0c0d10] text-[#f2f3f5] flex flex-col">
      {/* Top Bar — 3-zone single-row contract */}
      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#0c0d10]/88 backdrop-blur-xl">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Brand wordmark */}
          <a
            href="#home"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('home');
            }}
            className="font-display text-xl font-bold tracking-[-0.02em] text-white whitespace-nowrap shrink-0 flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-[#1ed760] rounded"
          >
            <span
              className="w-7 h-7 rounded-full bg-[#1ed760] text-[#07110a] flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <Play size={13} fill="currentColor" className="ml-0.5" />
            </span>
            SongPlay
          </a>

          {/* Zone 2: Navigation tabs */}
          <nav aria-label="Library navigation" className="flex items-center gap-1 sm:gap-2">
            {(
              [
                { id: 'home', label: 'Home' },
                { id: 'favorites', label: 'Favorites' },
                { id: 'history', label: 'History' },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`min-h-[40px] px-3 sm:px-4 rounded-full text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#1ed760] ${
                    active
                      ? 'text-white bg-white/[0.1]'
                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="hidden sm:flex items-center shrink-0">
            <a
              href="/songplay.html"
              download="songplay.html"
              className="inline-flex items-center gap-2 min-h-[38px] px-4 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] text-[#07110a] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-white"
            >
              <Download size={14} />
              Download HTML
            </a>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className="flex-1 mx-auto w-full max-w-[1440px] px-4 sm:px-6 pt-6 pb-32 md:pb-28"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
      >
        {/* Pull-to-refresh indicator (touch drag on Home) */}
        {(pullDistance > 8 || isPullRefreshing) && activeTab === 'home' && !isSearchMode && (
          <div
            className="flex items-center justify-center gap-2 text-xs font-medium text-[#1ed760] transition-all overflow-hidden"
            style={{ height: isPullRefreshing ? 40 : Math.min(48, pullDistance) }}
            role="status"
            aria-live="polite"
          >
            {isPullRefreshing ? (
              <>
                <Loader2 size={15} className="animate-spin" />
                Refreshing Trending Music...
              </>
            ) : (
              <>
                <ArrowDown
                  size={15}
                  className={`transition-transform duration-150 ${
                    pullDistance >= PULL_THRESHOLD ? 'rotate-180' : ''
                  }`}
                />
                {pullDistance >= PULL_THRESHOLD
                  ? 'Release to refresh Trending Music'
                  : 'Pull to refresh Trending Music'}
              </>
            )}
          </div>
        )}

        {/* Prominent Search Bar + Region Setting */}
        <section aria-label="Search music" className="mb-6">
          <form
            onSubmit={handleSearchSubmit}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
          >
            <div className="relative flex-1 max-w-2xl">
              <Search
                size={18}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search songs, artists, or movies..."
                aria-label="Search songs, artists, or movies"
                className="w-full h-12 pl-11 pr-24 rounded-full bg-[#17191f] border border-white/[0.09] text-[15px] text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#1ed760]/60 focus:ring-2 focus:ring-[#1ed760]/20 transition-colors"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  aria-label="Clear search"
                  className="absolute right-[78px] top-1/2 -translate-y-1/2 min-h-[32px] min-w-[32px] flex items-center justify-center rounded-full text-zinc-400 hover:text-white"
                >
                  <X size={16} />
                </button>
              )}
              <button
                type="submit"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 px-4 rounded-full bg-white text-[#0c0d10] hover:bg-zinc-200 text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#1ed760]"
              >
                Search
              </button>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="relative flex items-center">
                <Globe
                  size={15}
                  className="absolute left-3.5 text-zinc-400 pointer-events-none"
                  aria-hidden="true"
                />
                <select
                  value={regionCode}
                  onChange={(e) => handleRegionChange(e.target.value)}
                  aria-label="Region setting for Trending Music and New Songs"
                  title="Region setting (default: BD)"
                  className="h-11 pl-9 pr-8 rounded-full bg-[#17191f] border border-white/[0.09] text-sm text-zinc-200 focus:outline-none focus:border-[#1ed760]/60 cursor-pointer"
                >
                  {REGION_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code} className="bg-[#17191f]">
                      {opt.label} ({opt.code})
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                aria-label="Open settings and Ad-Free Mode Status"
                title="Settings & Ad-Free Mode"
                className="h-11 px-3.5 rounded-full bg-[#17191f] hover:bg-[#22252e] border border-white/[0.09] text-sm text-zinc-200 inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#1ed760]"
              >
                <Settings size={15} />
                <span className="hidden md:inline">Settings</span>
              </button>
            </div>
          </form>

          {/* Interactive quick discovery filter buttons + layout switcher */}
          {activeTab === 'home' && (
            <div className="flex items-center justify-between gap-3 pt-4">
              <div className="flex items-center gap-2 overflow-x-auto sp-scroll pb-1 min-w-0">
                {QUICK_DISCOVERY_QUERIES.map((label) => {
                  const selected =
                    label === 'Top Hits'
                      ? !isSearchMode
                      : isSearchMode && activeQuery.toLowerCase() === `${label} song`.toLowerCase();
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => handleQuickDiscovery(label)}
                      className={`min-h-[34px] px-3.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#1ed760] ${
                        selected
                          ? 'bg-white text-[#0c0d10]'
                          : 'bg-[#181a20] text-zinc-300 hover:bg-[#23262f] hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <div
                className="flex items-center p-0.5 rounded-lg bg-[#17191f] border border-white/[0.07] shrink-0"
                role="group"
                aria-label="Layout view"
              >
                <button
                  type="button"
                  onClick={() => setViewLayout('grid')}
                  aria-label="Grid view"
                  aria-pressed={viewLayout === 'grid'}
                  className={`min-h-[34px] min-w-[34px] flex items-center justify-center rounded-md transition-colors ${
                    viewLayout === 'grid'
                      ? 'bg-white/[0.12] text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <LayoutGrid size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setViewLayout('list')}
                  aria-label="List view"
                  aria-pressed={viewLayout === 'list'}
                  className={`min-h-[34px] min-w-[34px] flex items-center justify-center rounded-md transition-colors ${
                    viewLayout === 'list'
                      ? 'bg-white/[0.12] text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <List size={16} />
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Home Tab: Search Results OR Two Sections (Trending Music + New Songs) */}
        {activeTab === 'home' && isSearchMode ? (
          <section aria-label={`Results for ${activeQuery}`}>
            <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={handleBackToHomeFeed}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-white mb-2 transition-colors"
                >
                  <ArrowLeft size={14} />
                  Back to Trending &amp; New Songs
                </button>
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-white truncate">
                  Results for &ldquo;{activeQuery}&rdquo;
                </h1>
                <p className="text-[13px] text-zinc-400 mt-1">
                  {activeRegionLabel} · Music only
                </p>
              </div>

              {searchResults.length > 0 && (
                <button
                  type="button"
                  onClick={() => handlePlayFromList(searchResults, searchResults[0])}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] text-[#07110a] text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-white"
                >
                  <Play size={14} fill="currentColor" />
                  Play all
                </button>
              )}
            </div>

            {isSearching ? (
              <div className="py-20 flex flex-col items-center justify-center gap-3 text-zinc-400">
                <Loader2 size={28} className="animate-spin text-[#1ed760]" />
                <p className="text-sm">Searching music...</p>
              </div>
            ) : searchError ? (
              <SetupNotice
                error={searchError}
                onRetry={() => void runSearch(activeQuery, regionCode)}
              />
            ) : searchResults.length === 0 ? (
              <div className="rounded-2xl border border-white/[0.07] bg-[#14161b] py-16 px-6 text-center max-w-xl">
                <Search size={22} className="mx-auto mb-3 text-zinc-400" />
                <h2 className="font-display text-lg font-semibold text-white">No songs found</h2>
                <p className="text-sm text-zinc-400 mt-1.5">
                  Try searching a different song title, artist name, or movie soundtrack.
                </p>
              </div>
            ) : (
              renderSongCollection(searchResults, 'search')
            )}
          </section>
        ) : activeTab === 'home' ? (
          <div className="space-y-12">
            {/* Section 0: Admin Picks (top of Home screen, cached for offline display) */}
            {(adminPicks.length > 0 || isAdminLoading) && (
              <section aria-label="Admin Picks">
                <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
                  <div className="min-w-0">
                    <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-white truncate">
                      Admin Picks
                    </h1>
                    <p className="text-[13px] text-zinc-400 mt-1">
                      Curated selections · Cached for offline display
                    </p>
                  </div>

                  {adminPicks.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handlePlayFromList(adminPicks, adminPicks[0])}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] text-[#07110a] text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-white"
                    >
                      <Play size={14} fill="currentColor" />
                      Play all
                    </button>
                  )}
                </div>

                {adminPicks.length === 0 && isAdminLoading ? (
                  <div className="py-10 flex items-center gap-3 text-zinc-400 text-sm">
                    <Loader2 size={20} className="animate-spin text-[#1ed760]" />
                    Loading Admin Picks...
                  </div>
                ) : (
                  <div className="flex gap-4 overflow-x-auto sp-scroll pb-2 -mx-1 px-1">
                    {adminPicks.map((song, idx) => (
                      <div key={`admin-${song.id}-${idx}`} className="w-[248px] sm:w-[268px] shrink-0">
                        <SongCard
                          song={song}
                          index={idx}
                          layout="grid"
                          isCurrent={currentSong?.id === song.id}
                          isPlaying={isPlaying}
                          isFavorite={favoriteIds.has(song.id)}
                          onPlay={(picked) => handlePlayFromList(adminPicks, picked)}
                          onToggleFavorite={handleToggleFavorite}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Section 1: Trending Music (videos.list chart=mostPopular, regionCode default BD) */}
            <section aria-label="Trending Music">
              <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
                <div className="min-w-0">
                  <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-white truncate">
                    Trending Music
                  </h2>
                  <p className="text-[13px] text-zinc-400 mt-1">
                    {activeRegionLabel} ({regionCode}) · Most popular · Pull down to refresh
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleRefreshTrending()}
                    disabled={isTrendingLoading || isPullRefreshing}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-full bg-white/[0.06] hover:bg-white/[0.11] text-xs font-medium text-zinc-200 transition-colors whitespace-nowrap disabled:opacity-50"
                  >
                    <RefreshCw
                      size={13}
                      className={isTrendingLoading || isPullRefreshing ? 'animate-spin' : ''}
                    />
                    Refresh
                  </button>
                  {trendingSongs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handlePlayFromList(trendingSongs, trendingSongs[0])}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] text-[#07110a] text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-white"
                    >
                      <Play size={14} fill="currentColor" />
                      Play all
                    </button>
                  )}
                </div>
              </div>

              {isTrendingLoading ? (
                <div className="py-16 flex flex-col items-center justify-center gap-3 text-zinc-400">
                  <Loader2 size={26} className="animate-spin text-[#1ed760]" />
                  <p className="text-sm">Loading Trending Music...</p>
                </div>
              ) : trendingError ? (
                <SetupNotice
                  error={trendingError}
                  onRetry={() => {
                    void loadTrending(regionCode);
                    void loadNewSongs(regionCode);
                  }}
                />
              ) : trendingSongs.length === 0 ? (
                <div className="rounded-2xl border border-white/[0.07] bg-[#14161b] py-12 px-6 text-center max-w-xl">
                  <p className="text-sm text-zinc-300">No trending songs available for {activeRegionLabel}.</p>
                </div>
              ) : (
                <>
                  {renderSongCollection(trendingSongs, 'trending')}
                  {trendingPageToken && (
                    <div className="mt-6 flex justify-center">
                      <button
                        type="button"
                        disabled={isTrendingLoadingMore}
                        onClick={() =>
                          void loadTrending(regionCode, {
                            pageToken: trendingPageToken,
                            append: true,
                          })
                        }
                        className="inline-flex items-center gap-2 min-h-[42px] px-6 rounded-full bg-[#181b22] hover:bg-[#232732] border border-white/[0.1] text-sm font-medium text-white transition-colors disabled:opacity-60"
                      >
                        {isTrendingLoadingMore ? (
                          <>
                            <Loader2 size={15} className="animate-spin text-[#1ed760]" />
                            Loading...
                          </>
                        ) : (
                          'Load more'
                        )}
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>

            {/* Section 2: New Songs (search.list last 7 days, cached 24h) */}
            <section aria-label="New Songs">
              <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
                <div className="min-w-0">
                  <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-white truncate">
                    New Songs
                  </h2>
                  <p className="text-[13px] text-zinc-400 mt-1">{newSongsCacheMeta}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {newSongs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handlePlayFromList(newSongs, newSongs[0])}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full bg-white/[0.1] hover:bg-white/[0.16] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                    >
                      <Play size={14} fill="currentColor" />
                      Play all
                    </button>
                  )}
                </div>
              </div>

              {isNewLoading ? (
                <div className="py-16 flex flex-col items-center justify-center gap-3 text-zinc-400">
                  <Loader2 size={26} className="animate-spin text-[#1ed760]" />
                  <p className="text-sm">Loading New Songs...</p>
                </div>
              ) : newSongsError ? (
                trendingError?.kind === newSongsError.kind ? (
                  <p className="text-sm text-zinc-400">
                    New Songs will load automatically once your YouTube API key is configured.
                  </p>
                ) : (
                  <SetupNotice
                    error={newSongsError}
                    onRetry={() => void loadNewSongs(regionCode, { forceRefresh: true })}
                  />
                )
              ) : newSongs.length === 0 ? (
                <div className="rounded-2xl border border-white/[0.07] bg-[#14161b] py-12 px-6 text-center max-w-xl">
                  <p className="text-sm text-zinc-300">No new songs found in the last 7 days.</p>
                </div>
              ) : (
                <>
                  {renderSongCollection(newSongs, 'new')}
                  {newSongsPageToken && (
                    <div className="mt-6 flex justify-center">
                      <button
                        type="button"
                        disabled={isNewLoadingMore}
                        onClick={() =>
                          void loadNewSongs(regionCode, {
                            pageToken: newSongsPageToken,
                            append: true,
                          })
                        }
                        className="inline-flex items-center gap-2 min-h-[42px] px-6 rounded-full bg-[#181b22] hover:bg-[#232732] border border-white/[0.1] text-sm font-medium text-white transition-colors disabled:opacity-60"
                      >
                        {isNewLoadingMore ? (
                          <>
                            <Loader2 size={15} className="animate-spin text-[#1ed760]" />
                            Loading...
                          </>
                        ) : (
                          'Load more'
                        )}
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        ) : (
          /* Favorites & History Tabs */
          <section aria-label={nonHomeTitle}>
            <div className="flex flex-wrap items-end justify-between gap-4 mb-5">
              <div className="min-w-0">
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-white truncate">
                  {nonHomeTitle}
                </h1>
                <p className="text-[13px] text-zinc-400 mt-1">{nonHomeMeta}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {nonHomeList.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handlePlayFromList(nonHomeList, nonHomeList[0])}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-4 rounded-full bg-[#1ed760] hover:bg-[#1fdf64] text-[#07110a] text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-white"
                  >
                    <Play size={14} fill="currentColor" />
                    Play all
                  </button>
                )}

                {activeTab === 'history' && history.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearHistory}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-full bg-white/[0.06] hover:bg-white/[0.11] text-xs font-medium text-zinc-200 transition-colors whitespace-nowrap"
                  >
                    <Trash2 size={14} />
                    Clear history
                  </button>
                )}

                <div
                  className="flex items-center p-0.5 rounded-lg bg-[#17191f] border border-white/[0.07]"
                  role="group"
                  aria-label="Layout view"
                >
                  <button
                    type="button"
                    onClick={() => setViewLayout('grid')}
                    aria-label="Grid view"
                    aria-pressed={viewLayout === 'grid'}
                    className={`min-h-[34px] min-w-[34px] flex items-center justify-center rounded-md transition-colors ${
                      viewLayout === 'grid'
                        ? 'bg-white/[0.12] text-white'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <LayoutGrid size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewLayout('list')}
                    aria-label="List view"
                    aria-pressed={viewLayout === 'list'}
                    className={`min-h-[34px] min-w-[34px] flex items-center justify-center rounded-md transition-colors ${
                      viewLayout === 'list'
                        ? 'bg-white/[0.12] text-white'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <List size={16} />
                  </button>
                </div>
              </div>
            </div>

            {nonHomeList.length === 0 ? (
              <div className="rounded-2xl border border-white/[0.07] bg-[#14161b] py-16 px-6 text-center max-w-xl">
                <div className="w-12 h-12 rounded-full bg-white/[0.06] flex items-center justify-center mx-auto mb-3 text-zinc-400">
                  {activeTab === 'favorites' ? <Heart size={20} /> : <Clock size={20} />}
                </div>
                <h2 className="font-display text-lg font-semibold text-white">
                  {activeTab === 'favorites'
                    ? 'No favorite songs yet'
                    : 'No listening history yet'}
                </h2>
                <p className="text-sm text-zinc-400 mt-1.5 leading-relaxed">
                  {activeTab === 'favorites'
                    ? 'Tap the heart button on any song to save it here for quick replay.'
                    : 'Songs you play appear here automatically so you can jump back in.'}
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('home')}
                  className="mt-5 inline-flex items-center min-h-[40px] px-5 rounded-full bg-white text-[#0c0d10] hover:bg-zinc-200 text-sm font-semibold transition-colors"
                >
                  Browse songs
                </button>
              </div>
            ) : (
              renderSongCollection(nonHomeList, activeTab, activeTab === 'history')
            )}
          </section>
        )}
      </main>

      {/* Persistent Expandable / Full-Screen YouTube Video Container */}
      <div className={videoWrapperClass} aria-label="Video player container">
        {videoMode === 'expanded' && (
          <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-white/[0.08] shrink-0">
            <div className="min-w-0">
              <p className="font-display text-base font-semibold text-white truncate">
                {currentSong?.title || 'Now playing'}
              </p>
              <p className="text-xs text-zinc-400 truncate mt-0.5">
                {currentSong?.channelTitle || 'SongPlay'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShuffle((s) => !s)}
                aria-label="Toggle shuffle"
                aria-pressed={shuffle}
                className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full transition-colors ${
                  shuffle ? 'text-[#1ed760] bg-[#1ed760]/12' : 'text-zinc-300 hover:bg-white/[0.08]'
                }`}
              >
                <Shuffle size={16} />
              </button>
              <button
                type="button"
                onClick={handleCycleRepeat}
                aria-label="Cycle repeat mode"
                className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full transition-colors ${
                  repeat !== 'off'
                    ? 'text-[#1ed760] bg-[#1ed760]/12'
                    : 'text-zinc-300 hover:bg-white/[0.08]'
                }`}
              >
                {repeat === 'one' ? <Repeat1 size={16} /> : <Repeat size={16} />}
              </button>
              {wakeLockSupported && (
                <button
                  type="button"
                  onClick={handleToggleWakeLock}
                  aria-label="Keep screen on"
                  aria-pressed={wakeLockEnabled}
                  className={`min-h-[38px] px-3 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    wakeLockEnabled
                      ? 'text-[#1ed760] bg-[#1ed760]/12'
                      : 'text-zinc-300 hover:bg-white/[0.08]'
                  }`}
                >
                  <Sun size={14} />
                  <span className="hidden sm:inline">Keep screen on</span>
                </button>
              )}
              {currentSong && !isDirectSong(currentSong) && (
                <button
                  type="button"
                  onClick={() => {
                    allowDeliberateExternalNavigation();
                    window.open(
                      `https://www.youtube.com/watch?v=${encodeURIComponent(currentSong.id)}`,
                      '_blank',
                      'noopener,noreferrer'
                    );
                  }}
                  aria-label="Open on YouTube"
                  title="Open on YouTube"
                  className="hidden sm:inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-full text-xs font-medium text-zinc-300 hover:text-white hover:bg-white/[0.08] transition-colors whitespace-nowrap"
                >
                  <ExternalLink size={14} />
                  Open on YouTube
                </button>
              )}
              <button
                type="button"
                onClick={() => setVideoMode('mini')}
                aria-label="Collapse video"
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-full bg-white/[0.1] hover:bg-white/[0.16] text-xs font-medium text-white transition-colors whitespace-nowrap"
              >
                <Minimize2 size={14} />
                Collapse
              </button>
            </div>
          </div>
        )}

        {videoMode === 'mini' && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-white/[0.08] bg-[#14171d]">
            <p className="text-xs font-medium text-zinc-200 truncate">
              {currentSong?.title || 'Video player'}
            </p>
            <div className="flex items-center gap-0.5 shrink-0">
              {currentSong && !isDirectSong(currentSong) && (
                <button
                  type="button"
                  onClick={() => {
                    allowDeliberateExternalNavigation();
                    window.open(
                      `https://www.youtube.com/watch?v=${encodeURIComponent(currentSong.id)}`,
                      '_blank',
                      'noopener,noreferrer'
                    );
                  }}
                  aria-label="Open on YouTube"
                  title="Open on YouTube"
                  className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-full text-zinc-300 hover:text-white hover:bg-white/[0.1]"
                >
                  <ExternalLink size={13} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setVideoMode('expanded')}
                aria-label="Expand video to full screen"
                title="Expand to full screen"
                className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-full text-zinc-300 hover:text-white hover:bg-white/[0.1]"
              >
                <Maximize2 size={13} />
              </button>
              <button
                type="button"
                onClick={() => setVideoMode('hidden')}
                aria-label="Hide video panel"
                title="Hide video (audio continues)"
                className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-full text-zinc-300 hover:text-white hover:bg-white/[0.1]"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}

        <div
          className={
            videoMode === 'expanded'
              ? 'flex-1 min-h-0 flex items-center justify-center p-4 sm:p-8 pb-24 sm:pb-28'
              : 'aspect-video w-full bg-black'
          }
        >
          <div
            className={
              videoMode === 'expanded'
                ? 'w-full max-w-5xl aspect-video rounded-2xl overflow-hidden bg-black shadow-2xl border border-white/[0.08]'
                : 'w-full h-full'
            }
          >
            <div ref={ytContainerRef} className="w-full h-full" />
          </div>
        </div>
      </div>

      {/* Queue Drawer */}
      <QueueDrawer
        isOpen={queueOpen}
        queue={queue}
        currentIndex={currentIndex}
        isPlaying={isPlaying}
        onClose={() => setQueueOpen(false)}
        onSelectIndex={(idx) => {
          consecutiveErrorsRef.current = 0;
          loadQueueIndex(idx);
        }}
        onRemoveIndex={handleRemoveQueueIndex}
        onClearQueue={handleClearQueue}
      />

      {/* Fixed Bottom Player Bar */}
      <PlayerBar
        currentSong={currentSong}
        isPlaying={isPlaying}
        isFavorite={currentSong ? favoriteIds.has(currentSong.id) : false}
        currentTime={currentTime}
        duration={duration}
        volume={volume}
        isMuted={isMuted}
        shuffle={shuffle}
        repeat={repeat}
        queueCount={queue.length}
        videoMode={videoMode}
        wakeLockEnabled={wakeLockEnabled}
        wakeLockSupported={wakeLockSupported}
        onTogglePlay={handleTogglePlay}
        onNext={() => {
          consecutiveErrorsRef.current = 0;
          playNext(false);
        }}
        onPrev={playPrev}
        onSeek={handleSeek}
        onVolumeChange={handleVolumeChange}
        onToggleMute={handleToggleMute}
        onToggleShuffle={() => setShuffle((s) => !s)}
        onCycleRepeat={handleCycleRepeat}
        onToggleFavorite={handleToggleFavorite}
        onCycleVideoMode={() =>
          setVideoMode((prev) => (prev === 'hidden' ? 'mini' : 'hidden'))
        }
        onExpandVideo={() => setVideoMode('expanded')}
        onToggleQueue={() => setQueueOpen((open) => !open)}
        onToggleWakeLock={() => void handleToggleWakeLock()}
      />

      {/* Hidden HTML5 <audio> engine for 100% ad-free local (IndexedDB) and direct stream playback */}
      <audio
        ref={audioRef}
        preload="metadata"
        onPlay={() => {
          consecutiveErrorsRef.current = 0;
          setIsPlaying(true);
        }}
        onPause={() => {
          const active = queueRef.current[currentIndexRef.current];
          if (isDirectSong(active)) setIsPlaying(false);
        }}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onEnded={() => {
          setIsPlaying(false);
          playNextRef.current(true);
        }}
        onError={() => {
          const active = queueRef.current[currentIndexRef.current];
          if (!isDirectSong(active)) return;
          setIsPlaying(false);
          showToast('Audio stream could not be played');
        }}
      />

      {/* Settings & Ad-Free Mode Modal */}
      <SettingsModal
        isOpen={settingsOpen}
        regionCode={regionCode}
        localTracks={localTracks}
        currentSongId={currentSong?.id ?? null}
        onClose={() => setSettingsOpen(false)}
        onRegionChange={handleRegionChange}
        onUploadLocalFiles={(files) => void handleUploadLocalFiles(files)}
        onPlayLocalTrack={(song) => handlePlayFromList(localTracks, song)}
        onDeleteLocalTrack={(id) => void handleDeleteLocalTrack(id)}
      />

      {/* Subtle Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[94px] md:bottom-[102px] left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[#1e2128] border border-white/[0.12] text-xs font-medium text-white shadow-xl whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
