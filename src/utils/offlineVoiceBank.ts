/**
 * Persistent local Offline Voice Bank backed by IndexedDB.
 * Stores generated character voice clips (raw 24kHz mono L16 PCM) directly on the
 * user's machine so replaying greetings, shoutouts, and saved lines works at 0ms
 * with ZERO external API calls and keeps full native accent, gender, age, and emotion.
 */

const DB_NAME = 'kairo_stage_offline_voices_v2';
const LEGACY_DB_NAME = 'kairo_stage_offline_voices_v1';
const STORE_NAME = 'clips';
const DB_VERSION = 1;
const MAX_OFFLINE_CLIPS = 150;

export interface OfflineVoiceClip {
  key: string;
  sampleRate: number;
  pcmBytes: Uint8Array;
  label?: string;
  savedAt: number;
}

let legacyCleaned = false;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    if (!legacyCleaned) {
      legacyCleaned = true;
      try {
        indexedDB.deleteDatabase(LEGACY_DB_NAME);
      } catch {
        // ignore
      }
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        store.createIndex('savedAt', 'savedAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open Offline Voice Bank'));
  });
}

export async function getOfflineClip(key: string): Promise<OfflineVoiceClip | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => {
        const row = req.result as
          | { key: string; sampleRate: number; buffer: ArrayBuffer; label?: string; savedAt: number }
          | undefined;
        if (!row || !row.buffer) {
          resolve(null);
          return;
        }
        resolve({
          key: row.key,
          sampleRate: row.sampleRate || 24000,
          pcmBytes: new Uint8Array(row.buffer),
          label: row.label,
          savedAt: row.savedAt,
        });
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function putOfflineClip(
  key: string,
  pcmBytes: Uint8Array,
  sampleRate = 24000,
  label?: string
): Promise<void> {
  if (pcmBytes.byteLength === 0) return;
  try {
    const db = await openDb();
    const copy = pcmBytes.slice();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put({
        key,
        sampleRate,
        buffer: copy.buffer,
        label,
        savedAt: Date.now(),
      });
      // Trim oldest clips if exceeding cap
      const countReq = store.count();
      countReq.onsuccess = () => {
        const excess = countReq.result - MAX_OFFLINE_CLIPS;
        if (excess > 0) {
          let removed = 0;
          const cursorReq = store.index('savedAt').openCursor();
          cursorReq.onsuccess = () => {
            const cursor = cursorReq.result;
            if (cursor && removed < excess) {
              cursor.delete();
              removed++;
              cursor.continue();
            }
          };
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore storage failures
  }
}

export async function countOfflineClips(): Promise<number> {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).count();
      req.onsuccess = () => resolve(req.result || 0);
      req.onerror = () => resolve(0);
    });
  } catch {
    return 0;
  }
}

export async function clearOfflineClips(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

/** Wraps headerless 16-bit mono little-endian PCM bytes in a standard RIFF WAV container. */
export function pcmToWavBlob(pcmBytes: Uint8Array, sampleRate = 24000): Blob {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmBytes.byteLength;
  const wavBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(wavBuffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  new Uint8Array(wavBuffer, 44).set(pcmBytes);
  return new Blob([wavBuffer], { type: 'audio/wav' });
}

/** Triggers a direct browser download of a WAV audio file to the user's machine. */
export function triggerWavDownload(blob: Blob, filename: string) {
  const safeName = filename.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '') || 'voice-clip';
  const finalName = safeName.toLowerCase().endsWith('.wav') ? safeName : `${safeName}.wav`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = finalName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/** Decodes base64 WAV audio into raw 16-bit PCM bytes + sampleRate for IndexedDB caching. */
export function extractPcmFromWavBase64(b64: string): { pcmBytes: Uint8Array; sampleRate: number } | null {
  try {
    const bin = window.atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    if (bytes.byteLength <= 44) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const sampleRate = view.getUint32(24, true) || 24000;
    return { pcmBytes: bytes.subarray(44).slice(), sampleRate };
  } catch {
    return null;
  }
}
