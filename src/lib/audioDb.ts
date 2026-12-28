import type { Song } from '../types/song';
import { formatTime } from './youtube';

const DB_NAME = 'songplay_local_audio_db';
const DB_VERSION = 1;
const STORE_NAME = 'tracks';

interface StoredLocalTrack {
  id: string;
  title: string;
  channelTitle: string;
  durationSec: number;
  durationLabel: string;
  mimeType: string;
  blob: Blob;
  addedAt: number;
}

function openAudioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not supported in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open local audio database.'));
  });
}

function mapToSong(rec: StoredLocalTrack): Song {
  return {
    id: rec.id,
    title: rec.title,
    channelTitle: rec.channelTitle,
    thumbnail: '',
    thumbnailHigh: '',
    durationSec: rec.durationSec,
    durationLabel: rec.durationLabel,
    playedAt: rec.addedAt,
    source: 'local',
  };
}

/**
 * Reads an audio file's duration using a temporary HTML5 <audio> element.
 */
function readAudioDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const audio = new Audio();
    const done = (sec: number) => {
      URL.revokeObjectURL(objectUrl);
      resolve(Number.isFinite(sec) && sec > 0 ? Math.floor(sec) : 0);
    };
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => done(audio.duration);
    audio.onerror = () => done(0);
    audio.src = objectUrl;
  });
}

/**
 * Lists all offline local audio tracks stored in IndexedDB (newest first).
 */
export async function listLocalAudioTracks(): Promise<Song[]> {
  try {
    const db = await openAudioDb();
    return await new Promise<Song[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const records = (req.result as StoredLocalTrack[]) || [];
        records.sort((a, b) => b.addedAt - a.addedAt);
        resolve(records.map(mapToSong));
      };
      req.onerror = () => reject(req.error || new Error('Could not read local tracks.'));
    });
  } catch {
    return [];
  }
}

/**
 * Saves an uploaded audio File into IndexedDB for guaranteed 100% ad-free offline playback.
 */
export async function saveLocalAudioFile(file: File): Promise<Song> {
  const db = await openAudioDb();
  const durationSec = await readAudioDuration(file);
  const cleanTitle = file.name.replace(/\.[^/.]+$/, '').trim() || 'Local Audio Track';
  const record: StoredLocalTrack = {
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: cleanTitle,
    channelTitle: 'Offline library · Direct Audio',
    durationSec,
    durationLabel: durationSec > 0 ? formatTime(durationSec) : 'Audio',
    mimeType: file.type || 'audio/mpeg',
    blob: file,
    addedAt: Date.now(),
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(record);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error || new Error('Could not save local audio track.'));
  });

  return mapToSong(record);
}

/**
 * Retrieves the raw Blob for a saved IndexedDB local track.
 */
export async function getLocalAudioBlob(id: string): Promise<Blob | null> {
  try {
    const db = await openAudioDb();
    return await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => {
        const rec = req.result as StoredLocalTrack | undefined;
        resolve(rec?.blob ?? null);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

/**
 * Deletes a saved local audio track from IndexedDB.
 */
export async function deleteLocalAudioTrack(id: string): Promise<void> {
  const db = await openAudioDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error || new Error('Could not delete local audio track.'));
  });
}
