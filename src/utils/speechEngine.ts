import type { MoodState, VoiceConfig } from '../types/vtuber';
import { VOICE_ACCENTS } from '../data/presets';

export type SpeechStatusKind = 'ai-loading' | 'ai-speaking' | 'fallback' | 'idle';

export interface SpeechStatus {
  kind: SpeechStatusKind;
  note: string | null;
}

/**
 * Expressive gamer & native-accent speech engine.
 * - Calls server-side POST /api/tts (gemini-3.8-flash-tts on v1beta) for authentic
 *   non-singing emotional gamer speech and native regional accents.
 * - Plays WAV output through Web Audio with an AnalyserNode for real RMS lip-sync.
 * - Gracefully falls back to browser SpeechSynthesis (natural pitch 1.0 + matching lang)
 *   if GEMINI_API_KEY is unavailable or the request fails.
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
  private aiUnavailable = false;

  private onSpeakingChange: (characterId: string | null) => void;
  private onPulse: (value: number) => void;
  private onStatusChange?: (status: SpeechStatus) => void;

  constructor(
    onSpeakingChange: (characterId: string | null) => void,
    onPulse: (value: number) => void,
    onStatusChange?: (status: SpeechStatus) => void
  ) {
    this.onSpeakingChange = onSpeakingChange;
    this.onPulse = onPulse;
    this.onStatusChange = onStatusChange;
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
    return `${preset}|${accent}|${gender}|${ageGroup}|${moodBucket}|${text}`;
  }

  private storeCache(key: string, buf: ArrayBuffer) {
    if (this.wavCache.size >= 24) {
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

    this.stop();
    const myGen = ++this.generation;
    this.activeCharId = characterId;
    this.onSpeakingChange(characterId);

    const accent = voiceConfig.accent ?? 'en-US';
    const preset = voiceConfig.modulation?.preset ?? 'hypeGamer';

    // Try cached AI WAV first, then server-side /api/tts
    if (!this.aiUnavailable) {
      const cacheKey = this.buildCacheKey(clean, voiceConfig, mood);
      const cached = this.wavCache.get(cacheKey);
      if (cached) {
        await this.playWavBuffer(cached.slice(0), voiceConfig.volume, myGen, onEnd);
        return;
      }

      this.onStatusChange?.({ kind: 'ai-loading', note: 'Generating native gamer voice…' });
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
          const data = (await res.json()) as { audioBase64?: string };
          if (data.audioBase64) {
            const wavBuf = this.base64ToArrayBuffer(data.audioBase64);
            this.storeCache(cacheKey, wavBuf);
            await this.playWavBuffer(wavBuf, voiceConfig.volume, myGen, onEnd);
            return;
          }
        } else {
          const errBody = (await res.json().catch(() => ({}))) as { code?: string; error?: string };
          if (errBody.code === 'MISSING_API_KEY' || res.status === 503) {
            this.aiUnavailable = true;
            this.speakFallback(
              clean,
              voiceConfig,
              myGen,
              'Browser voice active (add GEMINI_API_KEY for native AI gamer accents).',
              onEnd
            );
            return;
          }
          this.speakFallback(
            clean,
            voiceConfig,
            myGen,
            errBody.error || 'AI voice unavailable — using browser fallback.',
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
          'Could not reach AI voice server — using browser fallback.',
          onEnd
        );
        return;
      } finally {
        if (this.abortController === controller) {
          this.abortController = null;
        }
      }
    }

    this.speakFallback(
      clean,
      voiceConfig,
      myGen,
      'Browser voice active (add GEMINI_API_KEY for native AI gamer accents).',
      onEnd
    );
  }

  private async playWavBuffer(
    wavBuf: ArrayBuffer,
    volume: number,
    myGen: number,
    onEnd?: () => void
  ) {
    try {
      const ctx = this.ensureAudioContext();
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

      source.connect(gain);
      gain.connect(analyser);
      analyser.connect(ctx.destination);

      this.activeSource = source;
      this.onStatusChange?.({ kind: 'ai-speaking', note: 'Speaking with Native AI Gamer Voice' });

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
        const mouth = Math.min(1, Math.max(0, rms * 3.8));
        this.onPulse(mouth);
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

  private speakFallback(
    clean: string,
    voiceConfig: VoiceConfig,
    myGen: number,
    note: string,
    onEnd?: () => void
  ) {
    if (myGen !== this.generation) return;
    this.onStatusChange?.({ kind: 'fallback', note });

    // Subtle rhythmic pulse for fallback SpeechSynthesis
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

    const accentMeta = VOICE_ACCENTS.find((a) => a.value === voiceConfig.accent);
    const targetLang = accentMeta?.browserLang ?? 'en-US';

    const utt = new SpeechSynthesisUtterance(clean);
    utt.lang = targetLang;
    // Keep pitch strictly conversational (1.0) so fallback never sounds sing-songy.
    utt.pitch = 1.0;
    utt.rate = Math.min(1.12, Math.max(0.92, voiceConfig.rate || 1.0));
    utt.volume = voiceConfig.volume;

    const voices = this.synth.getVoices();
    const langPrefix = targetLang.split('-')[0].toLowerCase();
    const exactMatch = voices.find((v) => v.lang.toLowerCase() === targetLang.toLowerCase());
    const prefixMatch = voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));
    if (exactMatch) utt.voice = exactMatch;
    else if (prefixMatch) utt.voice = prefixMatch;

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
        // ignore stop errors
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

  stop() {
    this.generation++;
    this.clearTimersAndAudio();
    if (this.synth) {
      try {
        this.synth.cancel();
      } catch {
        // ignore cancel errors
      }
    }
    if (this.activeCharId !== null) {
      this.activeCharId = null;
      this.onPulse(0);
      this.onSpeakingChange(null);
    }
    this.onStatusChange?.({ kind: 'idle', note: null });
  }
}
