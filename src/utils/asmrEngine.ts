import type { AsmrSoundPreset, CharacterAsmrConfig, EmoteCustomConfig, EmoteType } from '../types/vtuber';

export interface AsmrPresetMeta {
  value: AsmrSoundPreset;
  label: string;
  hint: string;
}

export interface AsmrDispatchPayload {
  preset: AsmrSoundPreset;
  volume: number;
  customAudioDataUrl?: string;
}

export const ASMR_SOUND_PRESETS: AsmrPresetMeta[] = [
  { value: 'none', label: 'Off / Silent', hint: 'No ASMR sound cue' },
  { value: 'softChime', label: 'Soft Chime', hint: 'Warm celesta bell arpeggio' },
  { value: 'whisperBrush', label: 'Whisper Brush', hint: 'Gentle filtered mic brush sweep' },
  { value: 'woodenTap', label: 'Bamboo Tap', hint: 'Cozy soft wooden tapping' },
  { value: 'crinkleSpark', label: 'Sparkle Crinkle', hint: 'Delicate shimmering paper sparkle' },
  { value: 'crystalPurr', label: 'Crystal Hum', hint: 'Soothing warm glass harmonic' },
  { value: 'bubblePop', label: 'Bubble Pop', hint: 'Playful soft water drop pop' },
  { value: 'catBell', label: 'Collar Bell', hint: 'Cute double greeting bell' },
  { value: 'pixelBeep', label: 'Soft Blip', hint: 'Gentle retro sparkle note' },
  { value: 'custom', label: 'Custom Upload', hint: 'Play your uploaded audio clip' },
];

export const DEFAULT_EMOTE_ASMR: Record<EmoteType, AsmrSoundPreset> = {
  like: 'bubblePop',
  subscribe: 'softChime',
  follow: 'catBell',
  cheer: 'crinkleSpark',
  heart: 'crystalPurr',
};

export const DEFAULT_CHARACTER_ASMR_MAP: Record<string, CharacterAsmrConfig> = {
  'char-kairo': { enabled: true, preset: 'softChime', volume: 0.45 },
  'char-aria': { enabled: true, preset: 'pixelBeep', volume: 0.42 },
  'char-pico': { enabled: true, preset: 'bubblePop', volume: 0.48 },
  'char-verdant': { enabled: true, preset: 'crystalPurr', volume: 0.48 },
};

export const DEFAULT_EMOTE_LABELS: Record<EmoteType, string> = {
  like: 'LIKE',
  subscribe: 'SUB',
  follow: 'FOLLOW',
  cheer: 'CHEER',
  heart: 'LOVE',
};

export const DEFAULT_EMOTE_VIEWER_TEXT: Record<EmoteType, string> = {
  like: 'Thanks {name} for the like on {platform}!',
  subscribe: 'Welcome new subscriber {name} on {platform}!',
  follow: 'Thanks {name} for following on {platform}!',
  cheer: 'Big cheers for {name} on {platform}!',
  heart: 'Sending big love to {name} on {platform}!',
};

export function getDefaultCharacterAsmr(charId: string, index = 0): CharacterAsmrConfig {
  if (DEFAULT_CHARACTER_ASMR_MAP[charId]) {
    return { ...DEFAULT_CHARACTER_ASMR_MAP[charId] };
  }
  const cycle: AsmrSoundPreset[] = ['softChime', 'catBell', 'bubblePop', 'crystalPurr', 'whisperBrush', 'woodenTap'];
  return { enabled: true, preset: cycle[index % cycle.length], volume: 0.45 };
}

export function isSafeAudioDataUrl(url: unknown): url is string {
  return (
    typeof url === 'string' &&
    url.length <= 600_000 &&
    /^data:audio\/(wav|x-wav|mpeg|mp3|ogg|webm|mp4|aac|flac|x-m4a);base64,[a-zA-Z0-9+/=]+$/.test(url)
  );
}

export function isSafeImageDataUrl(url: unknown): url is string {
  return (
    typeof url === 'string' &&
    url.length <= 280_000 &&
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=]+$/.test(url)
  );
}

export function readImageAsResizedPng(file: File, maxDim = 192): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable.'));
          return;
        }
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function readAudioFileAsDataUrl(file: File, maxBytes = 420_000): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > maxBytes) {
      reject(new Error(`Audio file is too large (max ${Math.round(maxBytes / 1000)} KB short clip).`));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read audio file.'));
    reader.onload = () => {
      const url = String(reader.result);
      if (!isSafeAudioDataUrl(url)) {
        reject(new Error('Unsupported audio format. Use .wav, .mp3, .ogg, .webm, or .m4a.'));
        return;
      }
      resolve(url);
    };
    reader.readAsDataURL(file);
  });
}

class AsmrSoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private customAudioCache = new Map<string, AudioBuffer>();
  private shouldPlayLocally: () => boolean = () => true;
  private onDispatchAsmr?: (payload: AsmrDispatchPayload) => void;

  setAudioSyncHooks(hooks: {
    shouldPlayLocally: () => boolean;
    onDispatchAsmr?: (payload: AsmrDispatchPayload) => void;
  }) {
    this.shouldPlayLocally = hooks.shouldPlayLocally;
    this.onDispatchAsmr = hooks.onDispatchAsmr;
  }

  private async ensureRunningContext(): Promise<AudioContext | null> {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        // OBS Chromium may require one interaction or autoplay flag
      }
    }
    return this.ctx;
  }

  unlock(): void {
    void this.ensureRunningContext();
  }

  private getPinkNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 1.2);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.04) * 1.8));
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private async playCustomDataUrl(ctx: AudioContext, dataUrl: string, volume: number): Promise<boolean> {
    if (!isSafeAudioDataUrl(dataUrl)) return false;
    try {
      let decoded = this.customAudioCache.get(dataUrl);
      if (!decoded) {
        const res = await fetch(dataUrl);
        const arr = await res.arrayBuffer();
        decoded = await ctx.decodeAudioData(arr);
        if (this.customAudioCache.size > 16) {
          const first = this.customAudioCache.keys().next().value;
          if (first) this.customAudioCache.delete(first);
        }
        this.customAudioCache.set(dataUrl, decoded);
      }
      const src = ctx.createBufferSource();
      src.buffer = decoded;
      const gain = ctx.createGain();
      gain.gain.value = Math.max(0, Math.min(1, volume));
      src.connect(gain);
      gain.connect(ctx.destination);
      src.start();
      return true;
    } catch {
      return false;
    }
  }

  private async playPresetInternal(
    preset: AsmrSoundPreset,
    vol: number,
    customAudioDataUrl?: string
  ): Promise<void> {
    const ctx = await this.ensureRunningContext();
    if (!ctx) return;

    if (preset === 'custom' && customAudioDataUrl) {
      await this.playCustomDataUrl(ctx, customAudioDataUrl, vol);
      return;
    }

    const now = ctx.currentTime + 0.01;
    const master = ctx.createGain();
    master.gain.value = vol * 0.65;
    master.connect(ctx.destination);

    if (preset === 'softChime') {
      [1046.5, 1318.5, 1568, 1975.5].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.065);
        g.gain.setValueAtTime(0.0001, now + i * 0.065);
        g.gain.exponentialRampToValueAtTime(0.32 - i * 0.04, now + i * 0.065 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.065 + 0.65);
        osc.connect(g);
        g.connect(master);
        osc.start(now + i * 0.065);
        osc.stop(now + i * 0.065 + 0.7);
      });
    } else if (preset === 'whisperBrush') {
      const src = ctx.createBufferSource();
      src.buffer = this.getPinkNoiseBuffer(ctx);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 1.6;
      filter.frequency.setValueAtTime(1400, now);
      filter.frequency.exponentialRampToValueAtTime(3800, now + 0.24);
      filter.frequency.exponentialRampToValueAtTime(1600, now + 0.52);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(0.75, now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
      src.connect(filter);
      filter.connect(g);
      g.connect(master);
      src.start(now);
      src.stop(now + 0.6);
    } else if (preset === 'woodenTap') {
      [0, 0.11, 0.21].forEach((offset, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        const base = 620 + i * 85;
        osc.frequency.setValueAtTime(base, now + offset);
        osc.frequency.exponentialRampToValueAtTime(base * 0.42, now + offset + 0.075);
        g.gain.setValueAtTime(0.001, now + offset);
        g.gain.exponentialRampToValueAtTime(0.55 - i * 0.1, now + offset + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.09);
        osc.connect(g);
        g.connect(master);
        osc.start(now + offset);
        osc.stop(now + offset + 0.1);
      });
    } else if (preset === 'crinkleSpark') {
      for (let i = 0; i < 6; i++) {
        const t = now + i * 0.048;
        const src = ctx.createBufferSource();
        src.buffer = this.getPinkNoiseBuffer(ctx);
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 3200 + i * 450;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, t);
        g.gain.exponentialRampToValueAtTime(0.28, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
        src.connect(hp);
        hp.connect(g);
        g.connect(master);
        src.start(t, (i * 0.13) % 0.6, 0.07);
      }
      const chime = ctx.createOscillator();
      const cg = ctx.createGain();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(2093, now + 0.12);
      chime.frequency.exponentialRampToValueAtTime(2637, now + 0.42);
      cg.gain.setValueAtTime(0.0001, now + 0.12);
      cg.gain.exponentialRampToValueAtTime(0.18, now + 0.16);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
      chime.connect(cg);
      cg.connect(master);
      chime.start(now + 0.12);
      chime.stop(now + 0.6);
    } else if (preset === 'crystalPurr') {
      [523.25, 783.99, 1046.5].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.exponentialRampToValueAtTime(0.24 - idx * 0.05, now + 0.08);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
        osc.connect(g);
        g.connect(master);
        osc.start(now);
        osc.stop(now + 0.76);
      });
    } else if (preset === 'bubblePop') {
      [0, 0.09].forEach((offset, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        const f0 = i === 0 ? 420 : 620;
        const f1 = i === 0 ? 890 : 1220;
        osc.frequency.setValueAtTime(f0, now + offset);
        osc.frequency.exponentialRampToValueAtTime(f1, now + offset + 0.085);
        g.gain.setValueAtTime(0.0001, now + offset);
        g.gain.exponentialRampToValueAtTime(0.42 - i * 0.1, now + offset + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.14);
        osc.connect(g);
        g.connect(master);
        osc.start(now + offset);
        osc.stop(now + offset + 0.16);
      });
    } else if (preset === 'catBell') {
      [0, 0.12].forEach((offset, i) => {
        const f = i === 0 ? 1568 : 1975.5;
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const g = ctx.createGain();
        osc1.type = 'sine';
        osc2.type = 'triangle';
        osc1.frequency.setValueAtTime(f, now + offset);
        osc2.frequency.setValueAtTime(f * 2.01, now + offset);
        g.gain.setValueAtTime(0.0001, now + offset);
        g.gain.exponentialRampToValueAtTime(0.28, now + offset + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.36);
        osc1.connect(g);
        osc2.connect(g);
        g.connect(master);
        osc1.start(now + offset);
        osc2.start(now + offset);
        osc1.stop(now + offset + 0.4);
        osc2.stop(now + offset + 0.4);
      });
    } else if (preset === 'pixelBeep') {
      [784, 1046.5].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.075);
        g.gain.setValueAtTime(0.0001, now + i * 0.075);
        g.gain.exponentialRampToValueAtTime(0.28, now + i * 0.075 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.075 + 0.18);
        osc.connect(g);
        g.connect(master);
        osc.start(now + i * 0.075);
        osc.stop(now + i * 0.075 + 0.2);
      });
    }
  }

  playPreset(
    preset: AsmrSoundPreset,
    volume = 0.45,
    customAudioDataUrl?: string,
    options?: { fromRemote?: boolean }
  ): void {
    const vol = Math.max(0, Math.min(1, volume));
    if (preset === 'none' || vol <= 0.01) return;

    const fromRemote = options?.fromRemote === true;
    if (!fromRemote) {
      this.onDispatchAsmr?.({ preset, volume: vol, customAudioDataUrl });
      if (!this.shouldPlayLocally()) return;
    }

    void this.playPresetInternal(preset, vol, customAudioDataUrl);
  }

  playEmoteAsmr(emote: EmoteType, config: EmoteCustomConfig | undefined, masterVolume: number): void {
    const preset = config?.asmrPreset ?? DEFAULT_EMOTE_ASMR[emote];
    if (preset === 'none') return;
    this.playPreset(preset, masterVolume, config?.customAsmrDataUrl);
  }

  playCharacterAsmr(config: CharacterAsmrConfig | undefined, characterVoiceEnabled: boolean): void {
    // Strictly mute character's own ASMR whenever the character's voice switch is OFF
    if (!characterVoiceEnabled) return;
    if (!config || !config.enabled || config.preset === 'none') return;
    this.playPreset(config.preset, config.volume ?? 0.45, config.customAudioDataUrl);
  }
}

export const asmrEngine = new AsmrSoundEngine();
