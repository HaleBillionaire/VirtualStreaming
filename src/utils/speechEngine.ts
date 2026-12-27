import type { MoodState, VoiceConfig, VoiceGender } from '../types/vtuber';
import { VOICE_ACCENTS } from '../data/presets';
import {
  extractPcmFromWavBase64,
  getOfflineClip,
  pcmToWavBlob,
  putOfflineClip,
  triggerWavDownload,
} from './offlineVoiceBank';
import {
  loadLocalTtsConfig,
  normalizeLocalTtsUrl,
  resolveLocalVoiceName,
  type LocalTtsConfig,
} from './localTtsConfig';

export type SpeechStatusKind = 'ai-loading' | 'ai-speaking' | 'fallback' | 'rate-limit' | 'idle';

export interface SpeechStatus {
  kind: SpeechStatusKind;
  note: string | null;
}

const MAX_CACHE_ITEMS = 36;

/**
 * Clean single-path expressive speech engine (restored from the 11:37 architecture).
 * - Checks in-memory WAV cache and persistent v2 IndexedDB cache first (0ms replay, saves quota).
 * - Calls server-side POST /api/tts (gemini-3.8-flash-tts unary WAV, with automatic
 *   gemini-3.8-flash-lite-tts backup only when the flagship model hits 429).
 * - Clearly surfaces 429 Free Tier rate-limit messages instead of silently disguising them.
 * - Falls back strictly to pitch=1.0 conversational SpeechSynthesis if unavailable (never sing-songy).
 */
export class CharacterSpeechEngine {
  private synth: SpeechSynthesis | null =
    typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
  private audioCtx: AudioContext | null = null;
  private activeSource: AudioBufferSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private pulseTimer: number | null = null;
  private rafId: number | null = null;
  private abortController: AbortController | null = null;
  private generation = 0;
  private activeCharId: string | null = null;
  private wavCache = new Map<string, ArrayBuffer>();
  private fallbackCache = new Map<string, ArrayBuffer>();
  private aiUnavailable = false;
  private rateLimitedUntil = 0;
  private lastRateLimitMessage = '';
  private localTtsConfig: LocalTtsConfig = loadLocalTtsConfig();

  private onSpeakingChange: (characterId: string | null) => void;
  private onPulse: (value: number) => void;
  private onStatusChange?: (status: SpeechStatus) => void;
  private shouldPlayLocally: () => boolean = () => true;
  private onDispatchAudio?: (payload: { charId: string; audioBase64: string; volume: number }) => void;
  private onDispatchFallback?: (payload: {
    charId: string;
    text: string;
    lang: string;
    gender: VoiceGender;
    volume: number;
  }) => void;
  private onStopAudio?: () => void;

  constructor(
    onSpeakingChange: (characterId: string | null) => void,
    onPulse: (value: number) => void,
    onStatusChange?: (status: SpeechStatus) => void
  ) {
    this.onSpeakingChange = onSpeakingChange;
    this.onPulse = onPulse;
    this.onStatusChange = onStatusChange;
  }

  setAudioSyncHooks(hooks: {
    shouldPlayLocally: () => boolean;
    onDispatchAudio?: (payload: { charId: string; audioBase64: string; volume: number }) => void;
    onDispatchFallback?: (payload: {
      charId: string;
      text: string;
      lang: string;
      gender: VoiceGender;
      volume: number;
    }) => void;
    onStopAudio?: () => void;
  }) {
    this.shouldPlayLocally = hooks.shouldPlayLocally;
    this.onDispatchAudio = hooks.onDispatchAudio;
    this.onDispatchFallback = hooks.onDispatchFallback;
    this.onStopAudio = hooks.onStopAudio;
  }

  unlockAudio() {
    try {
      this.ensureAudioContext();
    } catch {
      // ignore if browser blocks audio context creation
    }
  }

  getLocalTtsConfig(): LocalTtsConfig {
    return this.localTtsConfig;
  }

  setLocalTtsConfig(config: LocalTtsConfig) {
    this.localTtsConfig = { ...config };
  }

  async testLocalTtsConnection(
    config: LocalTtsConfig
  ): Promise<{ ok: boolean; latencyMs?: number; message: string }> {
    const baseUrl = normalizeLocalTtsUrl(config.serverUrl);
    if (!baseUrl) {
      return { ok: false, message: 'Enter a valid http:// or https:// server URL.' };
    }
    const start = performance.now();
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 5000);
    try {
      const endpoints = ['/health', '/v1/models'];
      let lastStatus = 0;
      for (const ep of endpoints) {
        try {
          const res = await fetch(`${baseUrl}${ep}`, { method: 'GET', signal: controller.signal });
          if (res.ok) {
            const ms = Math.round(performance.now() - start);
            return { ok: true, latencyMs: ms, message: `Connected (${ms} ms) at ${baseUrl}` };
          }
          lastStatus = res.status;
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') throw err;
        }
      }
      return {
        ok: false,
        message: lastStatus
          ? `Server replied HTTP ${lastStatus} — verify it exposes /v1/audio/speech.`
          : `Could not reach ${baseUrl}. Make sure the server is running and CORS is enabled.`,
      };
    } catch {
      return {
        ok: false,
        message: `Timed out reaching ${baseUrl}. Verify it is running with CORS enabled.`,
      };
    } finally {
      window.clearTimeout(timeoutId);
    }
  }

  private buildLocalStyleHint(voiceConfig: VoiceConfig, mood?: MoodState): string {
    const gender = voiceConfig.gender ?? 'neutral';
    const age = voiceConfig.ageGroup ?? 'youngAdult';
    const preset = voiceConfig.modulation?.preset ?? 'hypeGamer';
    const accentMeta = VOICE_ACCENTS.find((a) => a.value === voiceConfig.accent);
    const moodParts: string[] = [];
    if (mood) {
      if (mood.happiness >= 60) moodParts.push('happy and energetic');
      if (mood.anger >= 55) moodParts.push('passionate and fired up');
      if (mood.sadness >= 55) moodParts.push('sad and deflated');
      if (mood.surprise >= 55) moodParts.push('shocked and surprised');
    }
    return [
      `${gender} ${age} speaker`,
      `style: ${preset}`,
      accentMeta ? `accent/language: ${accentMeta.label}` : '',
      moodParts.length > 0 ? `emotion: ${moodParts.join(', ')}` : 'emotion: expressive conversational',
      'Read as natural live-stream speech, never singing.',
    ]
      .filter(Boolean)
      .join(', ');
  }

  private async requestLocalTts(
    baseUrl: string,
    text: string,
    voiceConfig: VoiceConfig,
    mood: MoodState | undefined,
    signal?: AbortSignal
  ): Promise<ArrayBuffer> {
    const cfg = this.localTtsConfig;
    const accent = voiceConfig.accent ?? 'en-US';
    const gender = voiceConfig.gender ?? 'neutral';
    const resolvedVoice = resolveLocalVoiceName(cfg, accent, gender);
    const isRichPromptEngine =
      cfg.engine === 'qwen3' || cfg.engine === 'cosyvoice2' || cfg.engine === 'svara';

    const payload: Record<string, unknown> = {
      model: cfg.model.trim() || cfg.engine,
      input: text,
      voice: resolvedVoice,
      response_format: 'wav',
      speed: 1.0,
    };

    if (isRichPromptEngine) {
      payload.instructions = this.buildLocalStyleHint(voiceConfig, mood);
      payload.kairo = {
        accent,
        preset: voiceConfig.modulation?.preset ?? 'hypeGamer',
        gender,
        ageGroup: voiceConfig.ageGroup ?? 'youngAdult',
        mood: mood
          ? {
              happiness: mood.happiness,
              anger: mood.anger,
              sadness: mood.sadness,
              surprise: mood.surprise,
            }
          : undefined,
      };
    }

    const res = await fetch(`${baseUrl}/v1/audio/speech`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(errText ? `Local TTS HTTP ${res.status}: ${errText.slice(0, 140)}` : `Local TTS HTTP ${res.status}`);
    }
    const buf = await res.arrayBuffer();
    if (buf.byteLength < 64) {
      throw new Error('Local TTS server returned empty audio.');
    }
    return buf;
  }

  getVoices(): SpeechSynthesisVoice[] {
    if (!this.synth) return [];
    return this.synth.getVoices();
  }

  private ensureAudioContext(): AudioContext {
    if (!this.audioCtx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.audioCtx = new AudioCtx();
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume();
    }
    return this.audioCtx;
  }

  private buildCacheKey(text: string, voiceConfig: VoiceConfig, mood?: MoodState): string {
    const preset = voiceConfig.modulation?.preset ?? 'hypeGamer';
    const accent = voiceConfig.accent ?? 'en-US';
    const gender = voiceConfig.gender ?? 'neutral';
    const ageGroup = voiceConfig.ageGroup ?? 'youngAdult';
    const moodBucket = mood
      ? [
          mood.happiness >= 60 ? 'H' : '',
          mood.anger >= 55 ? 'A' : '',
          mood.sadness >= 55 ? 'S' : '',
          mood.surprise >= 55 ? 'U' : '',
        ].join('') || 'N'
      : 'N';
    if (this.localTtsConfig.enabled) {
      return `local|${this.localTtsConfig.engine}|${this.localTtsConfig.voiceName}|${preset}|${accent}|${gender}|${ageGroup}|${moodBucket}|${text}`;
    }
    return `v2|${preset}|${accent}|${gender}|${ageGroup}|${moodBucket}|${text}`;
  }

  private storeWavCache(key: string, buf: ArrayBuffer) {
    if (this.wavCache.size >= MAX_CACHE_ITEMS) {
      const firstKey = this.wavCache.keys().next().value;
      if (firstKey !== undefined) this.wavCache.delete(firstKey);
    }
    this.wavCache.set(key, buf.slice(0));
  }

  private base64ToArrayBuffer(b64: string): ArrayBuffer {
    const bin = window.atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes.buffer;
  }

  private arrayBufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    const chunkSize = 0x8000;
    let binary = '';
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const sub = bytes.subarray(i, i + chunkSize);
      binary += String.fromCharCode(...sub);
    }
    return window.btoa(binary);
  }

  async speak(
    characterId: string,
    text: string,
    voiceConfig: VoiceConfig,
    mood?: MoodState,
    onEnd?: () => void
  ) {
    const clean = text.trim();
    if (!clean) {
      onEnd?.();
      return;
    }

    if (voiceConfig.enabled === false) {
      onEnd?.();
      return;
    }

    this.stop();
    const myGen = ++this.generation;
    this.activeCharId = characterId;
    this.onSpeakingChange(characterId);

    const accent = voiceConfig.accent ?? 'en-US';
    const preset = voiceConfig.modulation?.preset ?? 'hypeGamer';
    const cacheKey = this.buildCacheKey(clean, voiceConfig, mood);

    // 1. Instant replay from in-memory WAV cache (0ms, zero quota!)
    const cachedWav = this.wavCache.get(cacheKey);
    if (cachedWav) {
      await this.playWavBuffer(cachedWav.slice(0), voiceConfig.volume, myGen, 'Speaking (Cached Native AI Voice)', onEnd);
      return;
    }

    // 2. Instant replay from persistent v2 IndexedDB cache (0ms, zero quota!)
    if (!this.localTtsConfig.enabled) {
      const storedClip = await getOfflineClip(cacheKey);
      if (myGen !== this.generation) return;
      if (storedClip) {
        const blob = pcmToWavBlob(storedClip.pcmBytes, storedClip.sampleRate);
        const buf = await blob.arrayBuffer();
        if (myGen !== this.generation) return;
        this.storeWavCache(cacheKey, buf);
        await this.playWavBuffer(buf, voiceConfig.volume, myGen, 'Speaking (Saved Native AI Voice)', onEnd);
        return;
      }
    }

    // 2b. Direct Local Open-Source TTS Server (Kokoro, Qwen3-TTS, CosyVoice 2, Svara-TTS, OpenAI-compatible)
    if (this.localTtsConfig.enabled) {
      const localUrl = normalizeLocalTtsUrl(this.localTtsConfig.serverUrl);
      if (!localUrl) {
        this.speakFallback(
          clean,
          voiceConfig,
          myGen,
          'Invalid Local TTS URL — enter a valid http://127.0.0.1:PORT address.',
          'fallback',
          onEnd
        );
        return;
      }
      this.ensureAudioContext();
      this.onStatusChange?.({
        kind: 'ai-loading',
        note: `Generating local voice (${this.localTtsConfig.engine})…`,
      });
      const localController = new AbortController();
      this.abortController = localController;
      try {
        const audioBuf = await this.requestLocalTts(
          localUrl,
          clean,
          voiceConfig,
          mood,
          localController.signal
        );
        if (myGen !== this.generation) return;
        this.storeWavCache(cacheKey, audioBuf);
        await this.playWavBuffer(
          audioBuf,
          voiceConfig.volume,
          myGen,
          `Speaking (Local ${this.localTtsConfig.engine})`,
          onEnd
        );
        return;
      } catch (err) {
        if (myGen !== this.generation || (err instanceof Error && err.name === 'AbortError')) {
          return;
        }
        const detail = err instanceof Error ? err.message : 'Server unreachable.';
        this.speakFallback(
          clean,
          voiceConfig,
          myGen,
          `Local TTS failed (${detail}) — start server at ${localUrl} or turn off Local TTS.`,
          'fallback',
          onEnd
        );
        return;
      } finally {
        if (this.abortController === localController) {
          this.abortController = null;
        }
      }
    }

    // 3. Respect active client-side cooldown after 429 so UI responds immediately
    if (Date.now() < this.rateLimitedUntil) {
      this.speakFallback(clean, voiceConfig, myGen, this.lastRateLimitMessage, 'rate-limit', onEnd);
      return;
    }

    if (this.aiUnavailable) {
      this.speakFallback(
        clean,
        voiceConfig,
        myGen,
        'Browser voice active (add GEMINI_API_KEY in Settings > Secrets for native AI voices).',
        'fallback',
        onEnd
      );
      return;
    }

    this.ensureAudioContext();
    this.onStatusChange?.({ kind: 'ai-loading', note: 'Generating native AI voice…' });
    const controller = new AbortController();
    this.abortController = controller;

    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          text: clean,
          accent,
          preset,
          gender: voiceConfig.gender ?? 'neutral',
          ageGroup: voiceConfig.ageGroup ?? 'youngAdult',
          mood: mood
            ? {
                happiness: mood.happiness,
                anger: mood.anger,
                sadness: mood.sadness,
                surprise: mood.surprise,
              }
            : undefined,
        }),
      });

      if (myGen !== this.generation) return;

      if (res.ok) {
        const data = (await res.json()) as { audioBase64?: string; model?: string; cached?: boolean };
        if (data.audioBase64) {
          const wavBuf = this.base64ToArrayBuffer(data.audioBase64);
          this.storeWavCache(cacheKey, wavBuf);
          const extracted = extractPcmFromWavBase64(data.audioBase64);
          if (extracted) {
            void putOfflineClip(cacheKey, extracted.pcmBytes, extracted.sampleRate, clean.slice(0, 60));
          }
          const label = data.cached
            ? 'Speaking (Cached Native AI Voice)'
            : data.model === 'gemini-3.8-flash-lite-tts'
              ? 'Speaking (Native AI Voice · Lite)'
              : 'Speaking (Native AI Voice)';
          await this.playWavBuffer(wavBuf, voiceConfig.volume, myGen, label, onEnd);
          return;
        }
      } else {
        const errBody = (await res.json().catch(() => ({}))) as {
          code?: string;
          error?: string;
          retryAfterMs?: number;
        };
        if (errBody.code === 'MISSING_API_KEY' || res.status === 503) {
          this.aiUnavailable = true;
          this.speakFallback(
            clean,
            voiceConfig,
            myGen,
            'Browser voice active (add GEMINI_API_KEY in Settings > Secrets for native AI voices).',
            'fallback',
            onEnd
          );
          return;
        }
        if (res.status === 429 || errBody.code === 'RATE_LIMIT') {
          const cooldownMs =
            typeof errBody.retryAfterMs === 'number' && errBody.retryAfterMs > 0
              ? Math.min(Math.max(errBody.retryAfterMs, 60 * 1000), 15 * 60 * 1000)
              : 10 * 60 * 1000;
          this.rateLimitedUntil = Date.now() + cooldownMs;
          this.lastRateLimitMessage =
            errBody.error ||
            'Daily Free Tier limit reached (10/day). Upgrade your key in Settings > Secrets for full native AI voices.';
          this.speakFallback(clean, voiceConfig, myGen, this.lastRateLimitMessage, 'rate-limit', onEnd);
          return;
        }
        this.speakFallback(
          clean,
          voiceConfig,
          myGen,
          errBody.error || 'AI voice temporarily unavailable — using neutral browser fallback.',
          'fallback',
          onEnd
        );
        return;
      }
    } catch (err) {
      if (myGen !== this.generation || (err instanceof Error && err.name === 'AbortError')) {
        return;
      }
      this.speakFallback(
        clean,
        voiceConfig,
        myGen,
        'Could not reach AI voice server — using neutral browser fallback.',
        'fallback',
        onEnd
      );
      return;
    } finally {
      if (this.abortController === controller) {
        this.abortController = null;
      }
    }
  }

  async saveLineAsWav(
    charName: string,
    text: string,
    voiceConfig: VoiceConfig,
    mood?: MoodState
  ): Promise<{ ok: boolean; error?: string }> {
    const clean = text.trim();
    if (!clean) return { ok: false, error: 'Enter a line first.' };
    if (voiceConfig.enabled === false) {
      return { ok: false, error: 'Voice is turned OFF for this character.' };
    }
    const cacheKey = this.buildCacheKey(clean, voiceConfig, mood);

    const cachedWav = this.wavCache.get(cacheKey);
    if (cachedWav) {
      triggerWavDownload(
        new Blob([cachedWav], { type: 'audio/wav' }),
        `${charName}-${voiceConfig.accent ?? 'en-US'}-${voiceConfig.modulation?.preset ?? 'natural'}`
      );
      return { ok: true };
    }

    if (this.localTtsConfig.enabled) {
      const localUrl = normalizeLocalTtsUrl(this.localTtsConfig.serverUrl);
      if (!localUrl) return { ok: false, error: 'Invalid Local TTS URL.' };
      try {
        const audioBuf = await this.requestLocalTts(localUrl, clean, voiceConfig, mood);
        this.storeWavCache(cacheKey, audioBuf);
        triggerWavDownload(
          new Blob([audioBuf], { type: 'audio/wav' }),
          `${charName}-${this.localTtsConfig.engine}-${voiceConfig.accent ?? 'en-US'}`
        );
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : `Could not reach local TTS at ${localUrl}.`,
        };
      }
    }

    const stored = await getOfflineClip(cacheKey);
    if (stored) {
      triggerWavDownload(
        pcmToWavBlob(stored.pcmBytes, stored.sampleRate),
        `${charName}-${voiceConfig.accent ?? 'en-US'}-${voiceConfig.modulation?.preset ?? 'natural'}`
      );
      return { ok: true };
    }

    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: clean,
          accent: voiceConfig.accent ?? 'en-US',
          preset: voiceConfig.modulation?.preset ?? 'natural',
          gender: voiceConfig.gender ?? 'neutral',
          ageGroup: voiceConfig.ageGroup ?? 'youngAdult',
          mood: mood
            ? {
                happiness: mood.happiness,
                anger: mood.anger,
                sadness: mood.sadness,
                surprise: mood.surprise,
              }
            : undefined,
        }),
      });
      const data = (await res.json()) as { audioBase64?: string; error?: string };
      if (!res.ok || !data.audioBase64) {
        return { ok: false, error: data.error || 'Could not generate WAV clip.' };
      }
      const wavBuf = this.base64ToArrayBuffer(data.audioBase64);
      this.storeWavCache(cacheKey, wavBuf);
      const extracted = extractPcmFromWavBase64(data.audioBase64);
      if (extracted) {
        await putOfflineClip(cacheKey, extracted.pcmBytes, extracted.sampleRate, clean.slice(0, 60));
      }
      triggerWavDownload(
        new Blob([wavBuf], { type: 'audio/wav' }),
        `${charName}-${voiceConfig.accent ?? 'en-US'}-${voiceConfig.modulation?.preset ?? 'natural'}`
      );
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error reaching voice server.' };
    }
  }

  async playRemoteWavBase64(characterId: string, audioBase64: string, volume = 0.9) {
    this.stopInternal(false);
    const myGen = this.generation;
    this.activeCharId = characterId;
    this.onSpeakingChange(characterId);
    try {
      const wavBuf = this.base64ToArrayBuffer(audioBase64);
      const ctx = this.ensureAudioContext();
      if (ctx.state === 'suspended') {
        try {
          await ctx.resume();
        } catch {
          // ignore if blocked
        }
      }
      const decoded = await ctx.decodeAudioData(wavBuf);
      if (myGen !== this.generation) return;

      const source = ctx.createBufferSource();
      source.buffer = decoded;

      const gain = ctx.createGain();
      gain.gain.value = Math.max(0, Math.min(1, volume));

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.55;
      this.analyser = analyser;

      source.connect(analyser);
      source.connect(gain);
      gain.connect(ctx.destination);

      this.activeSource = source;
      const timeData = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (myGen !== this.generation || !this.analyser) return;
        this.analyser.getByteTimeDomainData(timeData);
        let sumSq = 0;
        for (let i = 0; i < timeData.length; i++) {
          const norm = (timeData[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / timeData.length);
        this.onPulse(Math.min(1, Math.max(0, rms * 3.8)));
        this.rafId = window.requestAnimationFrame(tick);
      };
      this.rafId = window.requestAnimationFrame(tick);

      source.onended = () => {
        if (myGen === this.generation) {
          this.finish();
        }
      };
      source.start(0);
    } catch {
      if (myGen === this.generation) {
        this.finish();
      }
    }
  }

  private async playWavBuffer(
    wavBuf: ArrayBuffer,
    volume: number,
    myGen: number,
    statusNote: string,
    onEnd?: () => void,
    statusKind: SpeechStatusKind = 'ai-speaking'
  ) {
    try {
      const dispatchClone = this.onDispatchAudio ? wavBuf.slice(0) : null;
      if (dispatchClone && this.onDispatchAudio && this.activeCharId) {
        this.onDispatchAudio({
          charId: this.activeCharId,
          audioBase64: this.arrayBufferToBase64(dispatchClone),
          volume,
        });
      }

      const playLocally = this.shouldPlayLocally();
      const ctx = this.ensureAudioContext();
      if (ctx.state === 'suspended') {
        try {
          await ctx.resume();
        } catch {
          // ignore if blocked
        }
      }
      const decoded = await ctx.decodeAudioData(wavBuf.slice(0));
      if (myGen !== this.generation) return;

      if (this.pulseTimer !== null) {
        window.clearInterval(this.pulseTimer);
        this.pulseTimer = null;
      }

      const source = ctx.createBufferSource();
      source.buffer = decoded;

      // Feed analyser directly so lip-sync stays live even when local speaker output is muted
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.55;
      this.analyser = analyser;

      const gain = ctx.createGain();
      gain.gain.value = playLocally ? Math.max(0, Math.min(1, volume)) : 0;

      source.connect(analyser);
      source.connect(gain);
      gain.connect(ctx.destination);

      this.activeSource = source;
      this.onStatusChange?.({
        kind: statusKind,
        note: playLocally ? statusNote : `${statusNote} → OBS`,
      });

      const timeData = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (myGen !== this.generation || !this.analyser) return;
        this.analyser.getByteTimeDomainData(timeData);
        let sumSq = 0;
        for (let i = 0; i < timeData.length; i++) {
          const norm = (timeData[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / timeData.length);
        this.onPulse(Math.min(1, Math.max(0, rms * 3.8)));
        this.rafId = window.requestAnimationFrame(tick);
      };
      this.rafId = window.requestAnimationFrame(tick);

      source.onended = () => {
        if (myGen === this.generation) {
          this.finish(onEnd);
        }
      };

      source.start(0);
    } catch {
      if (myGen === this.generation) {
        this.finish(onEnd);
      }
    }
  }

  private pickBestFallbackVoice(
    voices: SpeechSynthesisVoice[],
    targetLang: string,
    gender: VoiceGender
  ): SpeechSynthesisVoice | undefined {
    const lowerLang = targetLang.toLowerCase();
    const langPrefix = lowerLang.split('-')[0];
    const femaleHints = /female|woman|samantha|ava|zira|aria|jenny|sonia|veena|lekha|heera|kyoko|yuna/i;
    const maleHints = /male|man|daniel|alex|david|mark|guy|rishi|prabhat|otoya|thomas/i;

    let best: SpeechSynthesisVoice | undefined;
    let bestScore = -Infinity;
    for (const v of voices) {
      const vLang = v.lang.toLowerCase();
      let score = 0;
      if (vLang === lowerLang) score += 100;
      else if (vLang.startsWith(langPrefix)) score += 60;
      if (gender === 'female' && femaleHints.test(v.name)) score += 20;
      if (gender === 'male' && maleHints.test(v.name)) score += 20;
      if (/natural|neural|enhanced|google/i.test(v.name)) score += 15;
      if (/espeak|mbrola/i.test(v.name)) score -= 25;
      if (score > bestScore) {
        bestScore = score;
        best = v;
      }
    }
    return best;
  }

  private storeFallbackCache(key: string, buf: ArrayBuffer) {
    if (this.fallbackCache.size >= 64) {
      const firstKey = this.fallbackCache.keys().next().value;
      if (firstKey !== undefined) this.fallbackCache.delete(firstKey);
    }
    this.fallbackCache.set(key, buf.slice(0));
  }

  private speakFallback(
    clean: string,
    voiceConfig: VoiceConfig,
    myGen: number,
    note: string,
    kind: SpeechStatusKind,
    onEnd?: () => void
  ) {
    if (myGen !== this.generation) return;
    const accentMeta = VOICE_ACCENTS.find((a) => a.value === voiceConfig.accent);
    const targetLang = accentMeta?.browserLang ?? 'en-US';
    const targetVol = Math.max(0, Math.min(1, voiceConfig.volume));
    const fbKey = `${targetLang}|${clean}`;

    // 1. Instant Web Audio replay from cache (guaranteed broadcast to OBS Studio mixer!)
    const cachedFb = this.fallbackCache.get(fbKey);
    if (cachedFb) {
      void this.playWavBuffer(cachedFb.slice(0), targetVol, myGen, note, onEnd, kind);
      return;
    }

    this.onStatusChange?.({ kind, note });
    this.ensureAudioContext();

    // 2. Synthesize real MP3/WAV via /api/tts-fallback so BOTH browser and OBS Browser Source capture it via Web Audio.
    const fbController = new AbortController();
    this.abortController = fbController;

    void fetch('/api/tts-fallback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: fbController.signal,
      body: JSON.stringify({
        text: clean,
        lang: targetLang,
        gender: voiceConfig.gender ?? 'neutral',
      }),
    })
      .then(async (res) => {
        if (myGen !== this.generation) return;
        if (!res.ok) throw new Error('Fallback TTS unavailable');
        const data = (await res.json()) as { audioBase64?: string };
        if (!data.audioBase64) throw new Error('Empty fallback audio');
        const audioBuf = this.base64ToArrayBuffer(data.audioBase64);
        this.storeFallbackCache(fbKey, audioBuf);
        if (myGen !== this.generation) return;
        await this.playWavBuffer(audioBuf, targetVol, myGen, note, onEnd, kind);
      })
      .catch((err: unknown) => {
        if (myGen !== this.generation || (err instanceof Error && err.name === 'AbortError')) {
          return;
        }
        // 3. Last-resort OS speechSynthesis (only if server audio fallback is unreachable)
        this.speakWithSpeechSynthesis(clean, voiceConfig, targetLang, targetVol, myGen, onEnd);
      })
      .finally(() => {
        if (this.abortController === fbController) {
          this.abortController = null;
        }
      });
  }

  private speakWithSpeechSynthesis(
    clean: string,
    voiceConfig: VoiceConfig,
    targetLang: string,
    targetVol: number,
    myGen: number,
    onEnd?: () => void
  ) {
    if (myGen !== this.generation) return;
    let phase = 0;
    this.pulseTimer = window.setInterval(() => {
      phase += 0.5;
      const val = Math.max(0.12, Math.min(0.88, 0.44 + Math.sin(phase) * 0.3 + Math.cos(phase * 2.1) * 0.14));
      this.onPulse(val);
    }, 60);

    if (!this.synth) {
      window.setTimeout(() => {
        if (myGen === this.generation) this.finish(onEnd);
      }, Math.min(6000, Math.max(1200, clean.length * 60)));
      return;
    }

    if (this.activeCharId && this.onDispatchFallback) {
      this.onDispatchFallback({
        charId: this.activeCharId,
        text: clean,
        lang: targetLang,
        gender: voiceConfig.gender ?? 'neutral',
        volume: targetVol,
      });
    }

    const utt = new SpeechSynthesisUtterance(clean);
    utt.lang = targetLang;
    // Keep pitch strictly conversational (1.0) so fallback never sounds sing-songy.
    utt.pitch = 1.0;
    utt.rate = 1.0;
    utt.volume = this.shouldPlayLocally() ? targetVol : 0;

    const match = this.pickBestFallbackVoice(
      this.synth.getVoices(),
      targetLang,
      voiceConfig.gender ?? 'neutral'
    );
    if (match) utt.voice = match;

    utt.onboundary = () => {
      this.onPulse(0.85);
    };
    utt.onend = () => {
      if (myGen === this.generation) this.finish(onEnd);
    };
    utt.onerror = () => {
      if (myGen === this.generation) this.finish(onEnd);
    };

    try {
      this.synth.speak(utt);
    } catch {
      if (myGen === this.generation) this.finish(onEnd);
    }
  }

  playRemoteFallbackSpeech(
    characterId: string,
    text: string,
    lang: string,
    gender: VoiceGender,
    volume = 0.9
  ) {
    this.stopInternal(false);
    const myGen = this.generation;
    this.activeCharId = characterId;
    this.onSpeakingChange(characterId);
    if (!this.synth) {
      window.setTimeout(() => {
        if (myGen === this.generation) this.finish();
      }, Math.min(6000, Math.max(1200, text.length * 60)));
      return;
    }
    const utt = new SpeechSynthesisUtterance(text);
    utt.lang = lang || 'en-US';
    utt.pitch = 1.0;
    utt.rate = 1.0;
    utt.volume = Math.max(0, Math.min(1, volume));
    const match = this.pickBestFallbackVoice(this.synth.getVoices(), utt.lang, gender);
    if (match) utt.voice = match;
    utt.onend = () => {
      if (myGen === this.generation) this.finish();
    };
    utt.onerror = () => {
      if (myGen === this.generation) this.finish();
    };
    try {
      this.synth.speak(utt);
    } catch {
      if (myGen === this.generation) this.finish();
    }
  }

  private clearTimersAndAudio() {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.pulseTimer !== null) {
      window.clearInterval(this.pulseTimer);
      this.pulseTimer = null;
    }
    if (this.activeSource) {
      try {
        this.activeSource.onended = null;
        this.activeSource.stop();
        this.activeSource.disconnect();
      } catch {
        // ignore
      }
      this.activeSource = null;
    }
    this.analyser = null;
  }

  private finish(onEnd?: () => void) {
    this.clearTimersAndAudio();
    this.activeCharId = null;
    this.onPulse(0);
    this.onSpeakingChange(null);
    this.onStatusChange?.({ kind: 'idle', note: null });
    onEnd?.();
  }

  private stopInternal(notifyRemote: boolean) {
    this.generation++;
    this.clearTimersAndAudio();
    if (this.synth) {
      try {
        this.synth.cancel();
      } catch {
        // ignore
      }
    }
    if (this.activeCharId !== null) {
      this.activeCharId = null;
      this.onPulse(0);
      this.onSpeakingChange(null);
    }
    this.onStatusChange?.({ kind: 'idle', note: null });
    if (notifyRemote) {
      this.onStopAudio?.();
    }
  }

  stop() {
    this.stopInternal(true);
  }
}
