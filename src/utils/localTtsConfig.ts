export type LocalTtsEngine = 'kokoro' | 'qwen3' | 'cosyvoice2' | 'svara' | 'openai';

export interface LocalTtsConfig {
  enabled: boolean;
  engine: LocalTtsEngine;
  serverUrl: string;
  model: string;
  voiceName: string;
}

export const LOCAL_TTS_STORAGE_KEY = 'kairo_stage_local_tts_v1';

export interface LocalTtsPresetMeta {
  id: LocalTtsEngine;
  label: string;
  defaultUrl: string;
  defaultModel: string;
  defaultVoice: string;
  hint: string;
}

export const LOCAL_TTS_ENGINES: LocalTtsPresetMeta[] = [
  {
    id: 'kokoro',
    label: 'Kokoro-82M (Fast CPU / GPU)',
    defaultUrl: 'http://127.0.0.1:8880',
    defaultModel: 'kokoro',
    defaultVoice: 'af_heart',
    hint: 'Works on laptop CPU via Kokoro-FastAPI (50+ preset voices).',
  },
  {
    id: 'qwen3',
    label: 'Qwen3-TTS (0.6B / 1.7B)',
    defaultUrl: 'http://127.0.0.1:8000',
    defaultModel: 'qwen3-tts',
    defaultVoice: '',
    hint: 'Prompt-based emotions, age & gender. Best for English, JP, KR & global.',
  },
  {
    id: 'cosyvoice2',
    label: 'CosyVoice 2 (0.5B)',
    defaultUrl: 'http://127.0.0.1:8000',
    defaultModel: 'cosyvoice2',
    defaultVoice: '',
    hint: 'Lightweight expressive voice with [laughter]/[breath] & cloning.',
  },
  {
    id: 'svara',
    label: 'Svara-TTS (Indian Languages)',
    defaultUrl: 'http://127.0.0.1:8000',
    defaultModel: 'svara-tts-v1',
    defaultVoice: '',
    hint: '19+ Indian languages with natural regional warmth & emotion.',
  },
  {
    id: 'openai',
    label: 'Custom OpenAI-Compatible TTS',
    defaultUrl: 'http://127.0.0.1:8000',
    defaultModel: 'tts-1',
    defaultVoice: 'alloy',
    hint: 'Any local server exposing POST /v1/audio/speech.',
  },
];

export const DEFAULT_LOCAL_TTS_CONFIG: LocalTtsConfig = {
  enabled: false,
  engine: 'kokoro',
  serverUrl: 'http://127.0.0.1:8880',
  model: 'kokoro',
  voiceName: 'af_heart',
};

/**
 * Validates and normalizes a user-supplied local/custom TTS server URL.
 * Allows only http:// or https:// and strips trailing slashes.
 */
export function normalizeLocalTtsUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!parsed.hostname) return null;
    const cleanPath = parsed.pathname.replace(/\/+$/, '');
    return `${parsed.origin}${cleanPath}`;
  } catch {
    return null;
  }
}

export function loadLocalTtsConfig(): LocalTtsConfig {
  if (typeof window === 'undefined') return { ...DEFAULT_LOCAL_TTS_CONFIG };
  try {
    const raw = window.localStorage.getItem(LOCAL_TTS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LOCAL_TTS_CONFIG };
    const parsed = JSON.parse(raw) as Partial<LocalTtsConfig>;
    const validEngine = LOCAL_TTS_ENGINES.some((e) => e.id === parsed.engine)
      ? (parsed.engine as LocalTtsEngine)
      : 'kokoro';
    const meta = LOCAL_TTS_ENGINES.find((e) => e.id === validEngine)!;
    return {
      enabled: Boolean(parsed.enabled),
      engine: validEngine,
      serverUrl: typeof parsed.serverUrl === 'string' && parsed.serverUrl.trim()
        ? parsed.serverUrl.trim()
        : meta.defaultUrl,
      model: typeof parsed.model === 'string' && parsed.model.trim()
        ? parsed.model.trim()
        : meta.defaultModel,
      voiceName: typeof parsed.voiceName === 'string' ? parsed.voiceName.trim() : meta.defaultVoice,
    };
  } catch {
    return { ...DEFAULT_LOCAL_TTS_CONFIG };
  }
}

export function saveLocalTtsConfig(config: LocalTtsConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_TTS_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Picks a sensible default Kokoro voice matching gender & accent when user leaves voice blank.
 */
export function resolveLocalVoiceName(
  config: LocalTtsConfig,
  accent: string,
  gender: 'female' | 'male' | 'neutral'
): string {
  const custom = config.voiceName.trim();
  if (custom) return custom;

  if (config.engine === 'kokoro') {
    if (accent === 'en-GB') return gender === 'male' ? 'bm_george' : 'bf_emma';
    if (accent === 'en-IN') return gender === 'male' ? 'hm_omega' : 'hf_alpha';
    if (accent === 'ja-JP') return gender === 'male' ? 'jm_kumo' : 'jf_alpha';
    if (accent === 'zh-CN' || accent === 'zh-TW') return gender === 'male' ? 'zm_yunxi' : 'zf_xiaobei';
    if (accent.startsWith('hi-')) return gender === 'male' ? 'hm_omega' : 'hf_alpha';
    if (accent === 'es-ES') return gender === 'male' ? 'em_alex' : 'ef_dora';
    if (accent === 'fr-FR') return 'ff_siwis';
    if (accent === 'pt-BR') return gender === 'male' ? 'pm_alex' : 'pf_dora';
    return gender === 'male' ? 'am_michael' : 'af_heart';
  }

  return `${accent}-${gender}`;
}
