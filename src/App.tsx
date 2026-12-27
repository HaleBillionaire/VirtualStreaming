import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  HelpCircle,
  Radio,
  Eye,
  EyeOff,
  ShoppingBag,
} from 'lucide-react';
import type {
  BadgePlacement,
  BodyProportions,
  CalloutKind,
  CameraPreset,
  CharacterAppearance,
  CharacterAsmrConfig,
  CharacterChannelBinding,
  ChatMessage,
  EmoteCustomConfig,
  EmoteCustomizationMap,
  EmoteType,
  ExpressionAction,
  LiveBroadcastTarget,
  MoodState,
  SpeechPriorityMode,
  SpeechSource,
  StageTheme,
  StreamPlatform,
  StreamTab,
  StudioTab,
  VoiceAgeGroup,
  VoiceConfig,
  VoiceGender,
  VoiceModPreset,
  VoiceSpeedMode,
  VTuberCharacter,
} from './types/vtuber';
import {
  DEFAULT_CHARACTERS,
  DEFAULT_HOTKEYS,
  DEFAULT_PROPORTIONS,
  STAGE_CYCLE_ORDER,
  VOICE_ACCENTS,
  VOICE_MOD_PRESETS,
  buildCharacterLocallyFromPrompt,
} from './data/presets';
import { createCharacterFromKit, type StoreCharacterKit } from './data/storeCatalog';
import { StageViewport, type StageViewportHandle } from './three/StageViewport';
import {
  CharacterStudioPanel,
  type UploadedMediaPayload,
} from './components/CharacterStudioPanel';
import { LiveStreamPanel, type LiveStreamSessionState } from './components/LiveStreamPanel';
import { HelpModal } from './components/HelpModal';
import { AudioLipSyncAnalyzer } from './utils/audioLipSync';
import { TwitchChatClient } from './utils/twitchClient';
import { CharacterSpeechEngine } from './utils/speechEngine';
import {
  loadLocalTtsConfig,
  saveLocalTtsConfig,
  type LocalTtsConfig,
} from './utils/localTtsConfig';
import { VoiceModulatorEngine } from './utils/voiceModulator';
import { MicSpeechCapture } from './utils/micSpeechReply';
import { getCharacterToggleHotkey, matchesHotkey } from './utils/hotkeys';
import {
  ASMR_SOUND_PRESETS,
  asmrEngine,
  getDefaultCharacterAsmr,
  isSafeAudioDataUrl,
  isSafeImageDataUrl,
} from './utils/asmrEngine';

const STORAGE_KEY_CHARS = 'kairo_stage_characters_v3';
const STORAGE_KEY_THEME = 'kairo_stage_theme_v1';
const STORAGE_KEY_CALLOUTS = 'kairo_stage_callouts_v1';
const STORAGE_KEY_EMOTES = 'kairo_stage_emotes_v1';
const STORAGE_KEY_EMOTE_ASMR = 'kairo_stage_emote_asmr_v1';

const VALID_ASMR_PRESETS = new Set(ASMR_SOUND_PRESETS.map((p) => p.value));
const VALID_EMOTES: EmoteType[] = ['like', 'subscribe', 'follow', 'cheer', 'heart'];

function sanitizeEmoteConfigs(raw: unknown): EmoteCustomizationMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const src = raw as Record<string, unknown>;
  const out: EmoteCustomizationMap = {};
  for (const emote of VALID_EMOTES) {
    const entry = src[emote];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const e = entry as Partial<EmoteCustomConfig>;
    const clean: EmoteCustomConfig = {};
    if (isSafeImageDataUrl(e.customImageDataUrl)) clean.customImageDataUrl = e.customImageDataUrl;
    if (typeof e.label === 'string' && e.label.trim()) clean.label = e.label.trim().slice(0, 12);
    if (typeof e.viewerMessage === 'string' && e.viewerMessage.trim()) {
      clean.viewerMessage = e.viewerMessage.trim().slice(0, 90);
    }
    if (typeof e.spokenLine === 'string' && e.spokenLine.trim()) {
      clean.spokenLine = e.spokenLine.trim().slice(0, 140);
    }
    if (e.asmrPreset && VALID_ASMR_PRESETS.has(e.asmrPreset)) clean.asmrPreset = e.asmrPreset;
    if (isSafeAudioDataUrl(e.customAsmrDataUrl)) clean.customAsmrDataUrl = e.customAsmrDataUrl;
    if (typeof e.customAsmrName === 'string' && e.customAsmrName.trim()) {
      clean.customAsmrName = e.customAsmrName.trim().slice(0, 32);
    }
    if (Object.keys(clean).length > 0) out[emote] = clean;
  }
  return out;
}

function loadInitialEmoteConfigs(): EmoteCustomizationMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_EMOTES);
    if (raw) return sanitizeEmoteConfigs(JSON.parse(raw));
  } catch {
    // ignore
  }
  return {};
}

function loadInitialEmoteAsmrPrefs(): { enabled: boolean; volume: number } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_EMOTE_ASMR);
    if (raw) {
      const parsed = JSON.parse(raw) as { enabled?: boolean; volume?: number };
      return {
        enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
        volume:
          typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
            ? Math.max(0, Math.min(1, parsed.volume))
            : 0.55,
      };
    }
  } catch {
    // ignore
  }
  return { enabled: true, volume: 0.55 };
}

function normalizeCharacter(raw: Partial<VTuberCharacter>, idx: number): VTuberCharacter {
  const fallback = DEFAULT_CHARACTERS[idx % DEFAULT_CHARACTERS.length];
  const rawApp = (raw.appearance ?? {}) as Partial<CharacterAppearance>;
  const rawVoice = (raw.voice ?? {}) as Partial<VoiceConfig>;
  const presetKey: VoiceModPreset =
    rawVoice.modulation?.preset && rawVoice.modulation.preset in VOICE_MOD_PRESETS
      ? rawVoice.modulation.preset
      : 'natural';
  return {
    ...fallback,
    ...raw,
    id: raw.id || `char-${Date.now()}-${idx}`,
    position: raw.position ?? fallback.position,
    mood: {
      happiness: raw.mood?.happiness ?? 0,
      anger: raw.mood?.anger ?? 0,
      sadness: raw.mood?.sadness ?? 0,
      surprise: raw.mood?.surprise ?? 0,
    },
    appearance: {
      ...fallback.appearance,
      ...rawApp,
      species: rawApp.species ?? 'human',
      animalKind: rawApp.animalKind ?? 'fox',
      fruitKind: rawApp.fruitKind ?? 'strawberry',
      bangStyle: rawApp.bangStyle ?? 'swept',
      sleeveStyle: rawApp.sleeveStyle ?? 'full',
      runeMarkings: rawApp.runeMarkings ?? false,
      runeColor: rawApp.runeColor ?? '#6ee7b7',
      proportions: {
        ...DEFAULT_PROPORTIONS,
        ...(rawApp.proportions ?? {}),
      },
    },
    voice: {
      enabled: rawVoice.enabled ?? true,
      accent:
        rawVoice.accent && VOICE_ACCENTS.some((a) => a.value === rawVoice.accent)
          ? rawVoice.accent
          : 'en-US',
      gender: (['female', 'male', 'neutral'] as VoiceGender[]).includes(rawVoice.gender as VoiceGender)
        ? (rawVoice.gender as VoiceGender)
        : fallback.voice.gender ?? 'neutral',
      ageGroup: (['child', 'teen', 'youngAdult', 'adult', 'senior'] as VoiceAgeGroup[]).includes(
        rawVoice.ageGroup as VoiceAgeGroup
      )
        ? (rawVoice.ageGroup as VoiceAgeGroup)
        : fallback.voice.ageGroup ?? 'youngAdult',
      speedMode: (['fast', 'instant', 'studio'] as VoiceSpeedMode[]).includes(
        rawVoice.speedMode as VoiceSpeedMode
      )
        ? (rawVoice.speedMode as VoiceSpeedMode)
        : 'fast',
      voiceURI: rawVoice.voiceURI ?? '',
      pitch: rawVoice.pitch ?? 1.0,
      rate: rawVoice.rate ?? 1.0,
      volume: rawVoice.volume ?? 0.9,
      sampleName: rawVoice.sampleName,
      modulation: {
        ...VOICE_MOD_PRESETS[presetKey].mod,
        ...(rawVoice.modulation ?? {}),
      },
    },
    channel: {
      mode: raw.channel?.mode === 'dedicated' ? 'dedicated' : 'global',
      platform: (['youtube', 'twitch', 'kick', 'facebook', 'instagram', 'live'] as StreamPlatform[]).includes(
        raw.channel?.platform as StreamPlatform
      )
        ? (raw.channel?.platform as StreamPlatform)
        : 'youtube',
      handle: typeof raw.channel?.handle === 'string' ? raw.channel.handle.slice(0, 28) : '',
      placement: (['above', 'topLeft', 'topRight', 'sideLeft', 'side', 'feet'] as BadgePlacement[]).includes(
        raw.channel?.placement as BadgePlacement
      )
        ? (raw.channel?.placement as BadgePlacement)
        : 'above',
      customLogoDataUrl:
        typeof raw.channel?.customLogoDataUrl === 'string' &&
        raw.channel.customLogoDataUrl.length <= 250_000 &&
        /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=]+$/.test(raw.channel.customLogoDataUrl)
          ? raw.channel.customLogoDataUrl
          : undefined,
    },
    asmr: (() => {
      const def = getDefaultCharacterAsmr(raw.id || fallback.id, idx);
      const r = raw.asmr;
      if (!r || typeof r !== 'object') return def;
      return {
        enabled: typeof r.enabled === 'boolean' ? r.enabled : def.enabled,
        preset: r.preset && VALID_ASMR_PRESETS.has(r.preset) ? r.preset : def.preset,
        volume:
          typeof r.volume === 'number' && Number.isFinite(r.volume)
            ? Math.max(0, Math.min(1, r.volume))
            : def.volume,
        customAudioDataUrl: isSafeAudioDataUrl(r.customAudioDataUrl)
          ? r.customAudioDataUrl
          : undefined,
        customAudioName:
          typeof r.customAudioName === 'string' ? r.customAudioName.slice(0, 32) : undefined,
      };
    })(),
    toggleHotkey: typeof raw.toggleHotkey === 'string' ? raw.toggleHotkey : undefined,
  };
}

function loadInitialCharacters(): VTuberCharacter[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CHARS);
    if (!raw) return DEFAULT_CHARACTERS;
    const parsed = JSON.parse(raw) as Partial<VTuberCharacter>[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map((c, i) => normalizeCharacter(c, i));
    }
  } catch {
    // ignore invalid storage
  }
  return DEFAULT_CHARACTERS;
}

function getObsParams(): { isObsMode: boolean; explicitBg: boolean; initialBg: StageTheme | null } {
  if (typeof window === 'undefined') return { isObsMode: false, explicitBg: false, initialBg: null };
  const params = new URLSearchParams(window.location.search);
  const isObsMode = params.get('obs') === '1' || params.get('obs') === 'true';
  const bg = params.get('bg') as StageTheme | null;
  const valid: StageTheme[] = ['studio', 'rooftop', 'courtyard', 'green', 'blue', 'transparent'];
  const explicitBg = Boolean(bg && valid.includes(bg));
  return {
    isObsMode,
    explicitBg,
    initialBg: explicitBg ? bg : isObsMode ? 'transparent' : null,
  };
}

export default function App() {
  const obsParams = useMemo(() => getObsParams(), []);

  const [characters, setCharacters] = useState<VTuberCharacter[]>(loadInitialCharacters);
  const [activeCharacterId, setActiveCharacterId] = useState<string>(() => {
    const list = loadInitialCharacters();
    return list.find((c) => c.id === 'char-verdant')?.id ?? list.find((c) => c.onStage)?.id ?? list[0].id;
  });
  const [selectedPlatform, setSelectedPlatform] = useState<StreamPlatform>(() => {
    const list = loadInitialCharacters();
    const initial =
      list.find((c) => c.id === 'char-verdant') ?? list.find((c) => c.onStage) ?? list[0];
    if (initial?.channel?.mode === 'dedicated' && initial.channel.platform !== 'live') {
      return initial.channel.platform;
    }
    return 'youtube';
  });

  const [stageTheme, setStageTheme] = useState<StageTheme>(() => {
    if (obsParams.initialBg) return obsParams.initialBg;
    try {
      const saved = localStorage.getItem(STORAGE_KEY_THEME) as StageTheme | null;
      if (saved && STAGE_CYCLE_ORDER.includes(saved)) return saved;
    } catch {
      // ignore
    }
    return 'studio';
  });

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('front');
  const [hudHidden, setHudHidden] = useState<boolean>(obsParams.isObsMode);

  // Two distinct studio panels (closed by default so the center stage starts unobstructed)
  const [studioOpen, setStudioOpen] = useState<boolean>(false);
  const [studioTab, setStudioTab] = useState<StudioTab>('store');
  const [streamOpen, setStreamOpen] = useState<boolean>(false);
  const [streamTab, setStreamTab] = useState<StreamTab>('controls');
  const [helpOpen, setHelpOpen] = useState<boolean>(false);

  // Audio lip-sync refs (kept outside React render churn for zero lag)
  const micLevelRef = useRef<number>(0);
  const speechPulseRef = useRef<number>(0);
  const samplePulseTimerRef = useRef<number | null>(null);

  const stageRef = useRef<StageViewportHandle | null>(null);
  const audioRef = useRef<AudioLipSyncAnalyzer | null>(null);
  const twitchRef = useRef<TwitchChatClient | null>(null);
  const speechRef = useRef<CharacterSpeechEngine | null>(null);
  const modulatorRef = useRef<VoiceModulatorEngine | null>(null);

  const [micOn, setMicOn] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [micSensitivity, setMicSensitivity] = useState(1.6);

  // Prompt AI creation
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Voices & Custom Samples
  const [speakingCharacterId, setSpeakingCharacterId] = useState<string | null>(null);
  const speakingCharIdRef = useRef<string | null>(null);
  const [isRecordingSample, setIsRecordingSample] = useState(false);
  const [voiceSavedFlash, setVoiceSavedFlash] = useState(false);
  const [voiceStatusNote, setVoiceStatusNote] = useState<string | null>(null);
  const [savingWav, setSavingWav] = useState(false);
  const [localTtsConfig, setLocalTtsConfig] = useState<LocalTtsConfig>(() => loadLocalTtsConfig());
  const [emoteConfigs, setEmoteConfigs] = useState<EmoteCustomizationMap>(loadInitialEmoteConfigs);
  const [emoteAsmrEnabled, setEmoteAsmrEnabled] = useState<boolean>(
    () => loadInitialEmoteAsmrPrefs().enabled
  );
  const [emoteAsmrVolume, setEmoteAsmrVolume] = useState<number>(
    () => loadInitialEmoteAsmrPrefs().volume
  );
  const emoteConfigsRef = useRef(emoteConfigs);
  emoteConfigsRef.current = emoteConfigs;
  const emoteAsmrEnabledRef = useRef(emoteAsmrEnabled);
  emoteAsmrEnabledRef.current = emoteAsmrEnabled;
  const emoteAsmrVolumeRef = useRef(emoteAsmrVolume);
  emoteAsmrVolumeRef.current = emoteAsmrVolume;

  // Live Chat (Twitch + YouTube + Local)
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [twitchChannel, setTwitchChannel] = useState('');
  const [twitchStatus, setTwitchStatus] = useState<'disconnected' | 'connecting' | 'connected' | 'error'>('disconnected');
  const [twitchNote, setTwitchNote] = useState('');
  const [youtubeInput, setYoutubeInput] = useState('');
  const [youtubeConnected, setYoutubeConnected] = useState(false);
  const [youtubeStatusNote, setYoutubeStatusNote] = useState('');
  const youtubeTimerRef = useRef<number | null>(null);
  const youtubeMetaRef = useRef<{ liveChatId: string; nextPageToken: string; seenIds: Set<string> }>({
    liveChatId: '',
    nextPageToken: '',
    seenIds: new Set(),
  });
  const [autoReadChat, setAutoReadChat] = useState(false);
  const [readAuthorName, setReadAuthorName] = useState(true);
  const [welcomeEnabled, setWelcomeEnabled] = useState(true);
  const [calloutsEnabled, setCalloutsEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = localStorage.getItem(STORAGE_KEY_CALLOUTS);
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const calloutsEnabledRef = useRef(calloutsEnabled);
  calloutsEnabledRef.current = calloutsEnabled;

  // Priority Speech Queue (Subs/Likes, Mic Reply, Story, Chat)
  const [priorityMode, setPriorityMode] = useState<SpeechPriorityMode>('engage');
  const [queueCount, setQueueCount] = useState(0);
  const [currentSpeechSource, setCurrentSpeechSource] = useState<SpeechSource | null>(null);
  const speechQueueRef = useRef<Array<{ id: number; charId: string; text: string; source: SpeechSource }>>([]);
  const currentSourceRef = useRef<SpeechSource | null>(null);
  const nextQueueIdRef = useRef(1);
  const priorityModeRef = useRef<SpeechPriorityMode>(priorityMode);
  const welcomeEnabledRef = useRef(welcomeEnabled);
  priorityModeRef.current = priorityMode;
  welcomeEnabledRef.current = welcomeEnabled;

  // Mic-to-Character Reply (SpeechRecognition)
  const micCaptureRef = useRef<MicSpeechCapture | null>(null);
  const [micReplyActive, setMicReplyActive] = useState(false);
  const [micReplyTranscript, setMicReplyTranscript] = useState('');
  const [micReplyError, setMicReplyError] = useState<string | null>(null);
  const [micReplyAutoSpeak, setMicReplyAutoSpeak] = useState(true);
  const micReplyAutoSpeakRef = useRef(micReplyAutoSpeak);
  micReplyAutoSpeakRef.current = micReplyAutoSpeak;

  // Direct RTMP Broadcast state (stream key never stored in App state or localStorage!)
  const [liveSession, setLiveSession] = useState<LiveStreamSessionState>({
    status: 'offline',
    target: 'youtube',
    seconds: 0,
    bytesSent: 0,
    error: null,
    ffmpegAvailable: null,
  });
  const liveSessionIdRef = useRef<string | null>(null);
  const liveRecorderRef = useRef<MediaRecorder | null>(null);
  const liveMicStreamRef = useRef<MediaStream | null>(null);
  const liveTimerRef = useRef<number | null>(null);

  const autoReadRef = useRef(autoReadChat);
  const readAuthorRef = useRef(readAuthorName);
  const activeCharIdRef = useRef(activeCharacterId);
  const charactersRef = useRef(characters);
  const rebindingHotkeyRef = useRef(false);
  autoReadRef.current = autoReadChat;
  readAuthorRef.current = readAuthorName;
  activeCharIdRef.current = activeCharacterId;
  charactersRef.current = characters;

  // Video recording
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [recordFps, setRecordFps] = useState(30);
  const [includeMicInRecording, setIncludeMicInRecording] = useState(true);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordIntervalRef = useRef<number | null>(null);

  const activeCharacter = useMemo(
    () => characters.find((c) => c.id === activeCharacterId) ?? characters[0],
    [characters, activeCharacterId]
  );

  const obsUrl = useMemo(() => {
    if (typeof window === 'undefined') return 'http://localhost:3000/?obs=1';
    return `${window.location.origin}/?obs=1`;
  }, []);

  // Ensure <html> stays strictly alpha-zero transparent in OBS transparent mode
  useEffect(() => {
    const isTransparentObs = obsParams.isObsMode && stageTheme === 'transparent';
    document.documentElement.classList.toggle('obs-transparent-mode', isTransparentObs);
    return () => {
      document.documentElement.classList.remove('obs-transparent-mode');
    };
  }, [obsParams.isObsMode, stageTheme]);

  // Persist characters, theme & callouts locally (never overwrite from OBS mirror!)
  useEffect(() => {
    if (obsParams.isObsMode) return;
    try {
      localStorage.setItem(STORAGE_KEY_CHARS, JSON.stringify(characters));
    } catch {
      // ignore storage quota errors
    }
  }, [characters, obsParams.isObsMode]);

  useEffect(() => {
    if (obsParams.isObsMode) return;
    try {
      localStorage.setItem(STORAGE_KEY_THEME, stageTheme);
    } catch {
      // ignore
    }
  }, [stageTheme, obsParams.isObsMode]);

  useEffect(() => {
    if (obsParams.isObsMode) return;
    try {
      localStorage.setItem(STORAGE_KEY_CALLOUTS, calloutsEnabled ? '1' : '0');
    } catch {
      // ignore
    }
  }, [calloutsEnabled, obsParams.isObsMode]);

  useEffect(() => {
    if (obsParams.isObsMode) return;
    try {
      localStorage.setItem(STORAGE_KEY_EMOTES, JSON.stringify(emoteConfigs));
    } catch {
      // ignore storage quota errors
    }
  }, [emoteConfigs, obsParams.isObsMode]);

  useEffect(() => {
    if (obsParams.isObsMode) return;
    try {
      localStorage.setItem(
        STORAGE_KEY_EMOTE_ASMR,
        JSON.stringify({ enabled: emoteAsmrEnabled, volume: emoteAsmrVolume })
      );
    } catch {
      // ignore
    }
  }, [emoteAsmrEnabled, emoteAsmrVolume, obsParams.isObsMode]);

  const emitObsEvent = useCallback(
    (type: string, payload: unknown) => {
      if (obsParams.isObsMode) return;
      void fetch('/api/obs-sync/event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, payload }),
      }).catch(() => undefined);
    },
    [obsParams.isObsMode]
  );

  // Control window -> Server SSE Hub: push live state snapshot so OBS Browser Source stays 100% live!
  useEffect(() => {
    if (obsParams.isObsMode) return;
    const timer = window.setTimeout(() => {
      const transforms = stageRef.current?.getTransforms() ?? {};
      void fetch('/api/obs-sync/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          characters,
          activeCharacterId,
          cameraPreset,
          stageTheme,
          calloutsEnabled,
          emoteConfigs,
          transforms,
        }),
      }).catch(() => undefined);
    }, 60);
    return () => window.clearTimeout(timer);
  }, [characters, activeCharacterId, cameraPreset, stageTheme, calloutsEnabled, emoteConfigs, obsParams.isObsMode]);

  // Control window -> OBS live WASD movement & lip-sync pulse streaming (only sends when changed!)
  useEffect(() => {
    if (obsParams.isObsMode) return;
    let lastTransformsJson = '';
    let lastSpeakingJson = '';
    const timer = window.setInterval(() => {
      const transforms = stageRef.current?.getTransforms();
      if (transforms) {
        const json = JSON.stringify(transforms);
        if (json !== lastTransformsJson) {
          lastTransformsJson = json;
          emitObsEvent('transforms', transforms);
        }
      }
      const spId = speakingCharIdRef.current;
      const pulse = spId ? Number(speechPulseRef.current.toFixed(2)) : 0;
      const spJson = JSON.stringify({ charId: spId, pulse });
      if (spJson !== lastSpeakingJson) {
        lastSpeakingJson = spJson;
        emitObsEvent('speaking', { charId: spId, pulse });
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [obsParams.isObsMode, emitObsEvent]);

  // OBS Browser Source (?obs=1) -> Real-time read-only SSE mirror from control window!
  useEffect(() => {
    if (!obsParams.isObsMode) return;
    const source = new EventSource('/api/obs-sync/events');
    source.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data) as {
          type?: string;
          payload?: Record<string, unknown> | null;
        };
        if (msg.type === 'state' && msg.payload) {
          const p = msg.payload as {
            characters?: Partial<VTuberCharacter>[];
            activeCharacterId?: string;
            cameraPreset?: CameraPreset;
            stageTheme?: StageTheme;
            calloutsEnabled?: boolean;
            emoteConfigs?: EmoteCustomizationMap;
            transforms?: Record<string, { x: number; y: number; z: number; yaw: number }>;
          };
          if (Array.isArray(p.characters) && p.characters.length > 0) {
            setCharacters(p.characters.map((c, i) => normalizeCharacter(c, i)));
          }
          if (typeof p.activeCharacterId === 'string') {
            setActiveCharacterId(p.activeCharacterId);
          }
          if (p.cameraPreset) {
            setCameraPreset(p.cameraPreset);
          }
          if (!obsParams.explicitBg && p.stageTheme && STAGE_CYCLE_ORDER.includes(p.stageTheme)) {
            setStageTheme(p.stageTheme);
          }
          if (typeof p.calloutsEnabled === 'boolean') {
            setCalloutsEnabled(p.calloutsEnabled);
          }
          if (p.emoteConfigs) {
            setEmoteConfigs(sanitizeEmoteConfigs(p.emoteConfigs));
          }
          if (p.transforms) {
            stageRef.current?.applyRemoteTransforms(p.transforms);
          }
        } else if (msg.type === 'transforms' && msg.payload) {
          stageRef.current?.applyRemoteTransforms(
            msg.payload as Record<string, { x: number; y: number; z: number; yaw: number }>
          );
        } else if (msg.type === 'action' && msg.payload) {
          const { charId, action } = msg.payload as { charId?: string; action?: ExpressionAction };
          if (charId && action) stageRef.current?.triggerAction(charId, action);
        } else if (msg.type === 'emote' && msg.payload) {
          const { charId, emote, count } = msg.payload as {
            charId?: string;
            emote?: EmoteType;
            count?: number;
          };
          if (charId && emote) stageRef.current?.spawnEmotes(charId, emote, count ?? 9);
        } else if (msg.type === 'callout' && msg.payload) {
          const { charId, author, text, kind, platform } = msg.payload as {
            charId?: string;
            author?: string;
            text?: string;
            kind?: CalloutKind;
            platform?: StreamPlatform;
          };
          if (charId && text && kind) {
            stageRef.current?.spawnCallout(charId, author ?? 'Viewer', text, kind, platform);
          }
        } else if (msg.type === 'resetPositions') {
          stageRef.current?.resetPositions();
        } else if (msg.type === 'speaking' && msg.payload) {
          const { charId, pulse } = msg.payload as { charId?: string | null; pulse?: number };
          speakingCharIdRef.current = charId ?? null;
          setSpeakingCharacterId(charId ?? null);
          speechPulseRef.current = typeof pulse === 'number' ? pulse : 0;
        } else if (msg.type === 'audioAsmr' && msg.payload) {
          const p = msg.payload as {
            kind?: 'emote' | 'character';
            emote?: EmoteType;
            preset?: CharacterAsmrConfig['preset'];
            volume?: number;
            customAudioDataUrl?: string;
            voiceEnabled?: boolean;
          };
          const vol = typeof p.volume === 'number' ? Math.max(0, Math.min(1, p.volume)) : 0.45;
          if (p.kind === 'emote' && p.emote) {
            const cfg = emoteConfigsRef.current[p.emote];
            asmrEngine.playPreset(
              p.preset ?? cfg?.asmrPreset ?? 'softChime',
              vol,
              p.customAudioDataUrl ?? cfg?.customAsmrDataUrl,
              { fromRemote: true }
            );
          } else if (p.preset && p.preset !== 'none' && p.voiceEnabled !== false) {
            asmrEngine.playPreset(p.preset, vol, p.customAudioDataUrl, { fromRemote: true });
          }
        } else if (msg.type === 'audioSpeech' && msg.payload) {
          const { charId, audioBase64, volume } = msg.payload as {
            charId?: string;
            audioBase64?: string;
            volume?: number;
          };
          if (charId && typeof audioBase64 === 'string' && audioBase64.length > 0) {
            void speechRef.current?.playRemoteWavBase64(charId, audioBase64, volume ?? 0.9);
          }
        } else if (msg.type === 'audioFallbackSpeech' && msg.payload) {
          const { charId, text, lang, gender, volume } = msg.payload as {
            charId?: string;
            text?: string;
            lang?: string;
            gender?: VoiceGender;
            volume?: number;
          };
          if (charId && typeof text === 'string' && text.trim()) {
            speechRef.current?.playRemoteFallbackSpeech(
              charId,
              text,
              lang ?? 'en-US',
              gender ?? 'neutral',
              volume ?? 0.9
            );
          }
        } else if (msg.type === 'audioStop') {
          speechRef.current?.stop();
        }
      } catch {
        // ignore malformed SSE chunk
      }
    };
    const unlockObsAudio = () => {
      asmrEngine.unlock();
      speechRef.current?.unlockAudio();
    };
    window.addEventListener('pointerdown', unlockObsAudio, { passive: true });
    window.addEventListener('keydown', unlockObsAudio, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockObsAudio);
      window.removeEventListener('keydown', unlockObsAudio);
      source.close();
    };
  }, [obsParams.isObsMode, obsParams.explicitBg]);

  // Initialize Speech & Voice Modulator engines
  useEffect(() => {
    modulatorRef.current = new VoiceModulatorEngine();
    micCaptureRef.current = new MicSpeechCapture();
    const engine = new CharacterSpeechEngine(
      (charId) => {
        speakingCharIdRef.current = charId;
        setSpeakingCharacterId(charId);
      },
      (val) => {
        speechPulseRef.current = val;
      },
      (status) => {
        if (status.note) setVoiceStatusNote(status.note);
        else if (status.kind === 'idle') {
          setVoiceStatusNote((prev) =>
            prev?.startsWith('Generating') || prev?.startsWith('Speaking') ? null : prev
          );
        }
      }
    );
    if (!obsParams.isObsMode) {
      // Always play locally AND always mirror every sound the browser generates straight to OBS
      engine.setAudioSyncHooks({
        shouldPlayLocally: () => true,
        onDispatchAudio: (payload) => {
          emitObsEvent('audioSpeech', payload);
        },
        onDispatchFallback: (payload) => {
          emitObsEvent('audioFallbackSpeech', payload);
        },
        onStopAudio: () => {
          emitObsEvent('audioStop', null);
        },
      });
      asmrEngine.setAudioSyncHooks({
        shouldPlayLocally: () => true,
        onDispatchAsmr: (payload) => {
          emitObsEvent('audioAsmr', {
            kind: 'character',
            preset: payload.preset,
            volume: payload.volume,
            customAudioDataUrl: payload.customAudioDataUrl,
            voiceEnabled: true,
          });
        },
      });
    }
    speechRef.current = engine;
    return () => {
      engine.stop();
      micCaptureRef.current?.stop();
      modulatorRef.current?.stopSample();
      modulatorRef.current?.stopLiveMicMonitor();
      if (samplePulseTimerRef.current !== null) {
        window.clearInterval(samplePulseTimerRef.current);
      }
    };
  }, [emitObsEvent, obsParams.isObsMode]);

  const triggerCharacterAsmrRouted = useCallback(
    (char: VTuberCharacter) => {
      if (obsParams.isObsMode) return;
      asmrEngine.playCharacterAsmr(char.asmr, char.voice.enabled !== false);
    },
    [obsParams.isObsMode]
  );

  const triggerEmoteAsmrRouted = useCallback(
    (emote: EmoteType, customEmote: EmoteCustomConfig | undefined) => {
      if (obsParams.isObsMode || !emoteAsmrEnabledRef.current) return;
      asmrEngine.playEmoteAsmr(emote, customEmote, emoteAsmrVolumeRef.current);
    },
    [obsParams.isObsMode]
  );

  const getPriorityRank = useCallback((source: SpeechSource, mode: SpeechPriorityMode): number => {
    if (source === 'manual') return 100;
    if (source === mode) return 95;
    if (source === 'reply') return 85;
    switch (mode) {
      case 'mic':
        return source === 'mic' ? 95 : source === 'engage' ? 75 : source === 'chat' ? 50 : 30;
      case 'story':
        return source === 'story' ? 95 : source === 'mic' ? 70 : source === 'engage' ? 55 : 30;
      case 'chat':
        return source === 'chat' ? 95 : source === 'engage' ? 75 : source === 'mic' ? 65 : 30;
      case 'engage':
      default:
        return source === 'engage' ? 95 : source === 'mic' ? 80 : source === 'chat' ? 55 : 40;
    }
  }, []);

  const startNextQueuedSpeech = useCallback(() => {
    const engine = speechRef.current;
    if (!engine) return;
    if (speechQueueRef.current.length === 0) {
      currentSourceRef.current = null;
      setCurrentSpeechSource(null);
      setQueueCount(0);
      return;
    }
    const next = speechQueueRef.current.shift()!;
    setQueueCount(speechQueueRef.current.length);
    const char = charactersRef.current.find((c) => c.id === next.charId) ?? charactersRef.current[0];
    if (!char || char.voice.enabled === false) {
      startNextQueuedSpeech();
      return;
    }
    currentSourceRef.current = next.source;
    setCurrentSpeechSource(next.source);
    void engine.speak(char.id, next.text, char.voice, char.mood, () => {
      startNextQueuedSpeech();
    });
  }, []);

  const speakText = useCallback(
    (charId: string, text: string, source: SpeechSource = 'manual') => {
      const clean = text.trim();
      if (!clean || !speechRef.current) return;

      const targetChar = charactersRef.current.find((c) => c.id === charId);
      if (!targetChar || targetChar.voice.enabled === false) {
        if (source === 'manual' && targetChar) {
          setVoiceStatusNote(`Voice is OFF for ${targetChar.name} — no prompt sent to TTS.`);
        }
        return;
      }

      const mode = priorityModeRef.current;
      const incomingRank = getPriorityRank(source, mode);
      const currentRank = currentSourceRef.current ? getPriorityRank(currentSourceRef.current, mode) : -1;

      const item = { id: nextQueueIdRef.current++, charId, text: clean, source };

      // Immediate interrupt when idle or incoming item has strictly higher priority (or manual test)
      if (!currentSourceRef.current || source === 'manual' || incomingRank > currentRank) {
        if (source === 'manual') {
          speechQueueRef.current = [];
        } else {
          // Put interrupted lower item back only if it was a story so story resumes
          speechQueueRef.current.unshift(item);
        }
        setQueueCount(speechQueueRef.current.length);
        if (source === 'manual') {
          const char = charactersRef.current.find((c) => c.id === charId);
          if (!char) return;
          currentSourceRef.current = 'manual';
          setCurrentSpeechSource('manual');
          triggerCharacterAsmrRouted(char);
          void speechRef.current.speak(char.id, clean, char.voice, char.mood, () => {
            startNextQueuedSpeech();
          });
          return;
        }
        speechRef.current.stop();
        startNextQueuedSpeech();
        return;
      }

      // Insert into queue sorted by priority rank (FIFO within same rank)
      const q = speechQueueRef.current;
      let insertIdx = q.length;
      for (let i = 0; i < q.length; i++) {
        if (incomingRank > getPriorityRank(q[i].source, mode)) {
          insertIdx = i;
          break;
        }
      }
      q.splice(insertIdx, 0, item);
      // Cap queue size to stay snappy during busy streams
      if (q.length > 30) q.length = 30;
      setQueueCount(q.length);
    },
    [getPriorityRank, startNextQueuedSpeech]
  );

  const handleStopAllSpeech = useCallback(() => {
    speechQueueRef.current = [];
    currentSourceRef.current = null;
    setCurrentSpeechSource(null);
    setQueueCount(0);
    speechRef.current?.stop();
    modulatorRef.current?.stopSample();
  }, []);

  const handleSkipSpeech = useCallback(() => {
    speechRef.current?.stop();
    startNextQueuedSpeech();
  }, [startNextQueuedSpeech]);

  const handleClearSpeechQueue = useCallback(() => {
    speechQueueRef.current = [];
    setQueueCount(0);
  }, []);

  const resolveCharacterForPlatform = useCallback((platform?: StreamPlatform | 'local'): string => {
    // 'live' (Live Stream) is global — whichever character is selected can speak on it.
    if (platform && platform !== 'local' && platform !== 'live') {
      const dedicated = charactersRef.current.find(
        (c) => c.onStage && c.channel?.mode === 'dedicated' && c.channel.platform === platform
      );
      if (dedicated) return dedicated.id;
    }
    return activeCharIdRef.current;
  }, []);

  const handleSelectPlatform = useCallback((platform: StreamPlatform) => {
    setSelectedPlatform(platform);
    // Live Stream is the exception — keep whichever character is currently selected.
    if (platform === 'live') return;
    const list = charactersRef.current;
    const dedicated =
      list.find(
        (c) => c.onStage && c.channel?.mode === 'dedicated' && c.channel.platform === platform
      ) ??
      list.find((c) => c.channel?.mode === 'dedicated' && c.channel.platform === platform);
    if (dedicated) {
      setActiveCharacterId(dedicated.id);
    }
  }, []);

  const emitCallout = useCallback(
    (
      charId: string,
      author: string,
      text: string,
      kind: CalloutKind,
      platform?: StreamPlatform
    ) => {
      if (!calloutsEnabledRef.current) return;
      stageRef.current?.spawnCallout(charId, author, text, kind, platform);
      emitObsEvent('callout', { charId, author, text, kind, platform });
    },
    [emitObsEvent]
  );

  const pushChatMessage = useCallback(
    (msg: ChatMessage) => {
      setChatMessages((prev) => [msg, ...prev].slice(0, 120));
      const targetCharId = resolveCharacterForPlatform(msg.platform);
      const badgePlatform: StreamPlatform | undefined =
        msg.platform === 'local' ? undefined : msg.platform;
      emitCallout(
        targetCharId,
        msg.author,
        msg.text,
        msg.isReply ? 'reply' : 'chat',
        badgePlatform
      );
      if (autoReadRef.current && !msg.isReply) {
        const spoken = readAuthorRef.current ? `${msg.author} says: ${msg.text}` : msg.text;
        speakText(targetCharId, spoken, 'chat');
      }
    },
    [speakText, resolveCharacterForPlatform, emitCallout]
  );

  // Story reader: split paragraph into natural sentences and queue under 'story' priority
  const handleReadStory = useCallback(
    (storyText: string) => {
      const sentences = storyText
        .replace(/\r?\n+/g, ' ')
        .split(/(?<=[.!?।])\s+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
      if (sentences.length === 0) return;
      const charId = activeCharIdRef.current;
      // Clear stale story chunks if starting a fresh story
      speechQueueRef.current = speechQueueRef.current.filter((item) => item.source !== 'story');
      sentences.forEach((sentence) => {
        speakText(charId, sentence, 'story');
      });
    },
    [speakText]
  );

  const handleToggleMicReply = useCallback(() => {
    setMicReplyError(null);
    const capture = micCaptureRef.current;
    if (!capture) return;
    if (micReplyActive) {
      capture.stop();
      setMicReplyActive(false);
      return;
    }
    const activeChar = charactersRef.current.find((c) => c.id === activeCharIdRef.current);
    const langMeta = VOICE_ACCENTS.find((a) => a.value === activeChar?.voice.accent);
    capture.start(
      langMeta?.browserLang ?? 'en-US',
      (transcript, isFinal) => {
        setMicReplyTranscript(transcript);
        if (isFinal && micReplyAutoSpeakRef.current) {
          speakText(activeCharIdRef.current, transcript, 'mic');
        }
      },
      (active, err) => {
        setMicReplyActive(active);
        if (err) setMicReplyError(err);
      }
    );
  }, [micReplyActive, speakText]);

  const handleReplyInCharacter = useCallback(
    (text: string, targetAuthor: string | null, postToChat: boolean) => {
      const char = charactersRef.current.find((c) => c.id === activeCharIdRef.current);
      if (!char) return;
      const spokenLine = targetAuthor ? `${targetAuthor}, ${text}` : text;
      speakText(char.id, spokenLine, 'reply');
      if (postToChat) {
        pushChatMessage({
          id: `reply-${Date.now()}`,
          platform: 'local',
          author: `${char.name}${targetAuthor ? ` → ${targetAuthor}` : ''}`,
          text,
          timestamp: Date.now(),
          isReply: true,
        });
      }
    },
    [pushChatMessage, speakText]
  );

  // Direct RTMP Broadcast start / stop handlers
  const handleStopLiveBroadcast = useCallback(async () => {
    if (liveTimerRef.current !== null) {
      window.clearInterval(liveTimerRef.current);
      liveTimerRef.current = null;
    }
    if (liveRecorderRef.current && liveRecorderRef.current.state !== 'inactive') {
      try {
        liveRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    liveRecorderRef.current = null;
    if (liveMicStreamRef.current) {
      liveMicStreamRef.current.getTracks().forEach((t) => t.stop());
      liveMicStreamRef.current = null;
    }
    const sid = liveSessionIdRef.current;
    liveSessionIdRef.current = null;
    if (sid) {
      try {
        await fetch('/api/stream/stop', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId: sid }),
        });
      } catch {
        // ignore network errors on stop
      }
    }
    setLiveSession((prev) => ({ ...prev, status: 'offline', seconds: 0, bytesSent: 0 }));
  }, []);

  const handleStartLiveBroadcast = useCallback(
    async (opts: {
      target: LiveBroadcastTarget;
      ingestUrl: string;
      streamKey: string;
      fps: number;
      bitrateKbps: number;
      includeMic: boolean;
    }) => {
      const canvas = stageRef.current?.getCanvas();
      if (!canvas || typeof MediaRecorder === 'undefined') {
        setLiveSession((prev) => ({
          ...prev,
          status: 'error',
          error: 'Canvas streaming is not supported in this browser.',
        }));
        return;
      }

      setLiveSession((prev) => ({
        ...prev,
        status: 'connecting',
        target: opts.target,
        error: null,
        seconds: 0,
        bytesSent: 0,
      }));

      let micStream: MediaStream | null = null;
      if (opts.includeMic && navigator.mediaDevices?.getUserMedia) {
        try {
          micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          liveMicStreamRef.current = micStream;
        } catch {
          micStream = null;
        }
      }

      try {
        const res = await fetch('/api/stream/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            platform: opts.target,
            ingestUrl: opts.ingestUrl,
            streamKey: opts.streamKey,
            fps: opts.fps,
            bitrateKbps: opts.bitrateKbps,
            hasAudio: Boolean(micStream),
          }),
        });
        const data = (await res.json()) as { sessionId?: string; error?: string };
        if (!res.ok || !data.sessionId) {
          if (micStream) micStream.getTracks().forEach((t) => t.stop());
          liveMicStreamRef.current = null;
          setLiveSession((prev) => ({
            ...prev,
            status: 'error',
            error: data.error || 'Could not start live stream relay.',
          }));
          return;
        }

        const sessionId = data.sessionId;
        liveSessionIdRef.current = sessionId;

        const stream = canvas.captureStream(opts.fps);
        if (micStream) {
          micStream.getAudioTracks().forEach((track) => stream.addTrack(track));
        }

        const preferred = ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/webm'];
        const mimeType = preferred.find((t) => MediaRecorder.isTypeSupported(t)) ?? '';
        const recorder = new MediaRecorder(stream, {
          ...(mimeType ? { mimeType } : {}),
          videoBitsPerSecond: opts.bitrateKbps * 1000,
        });

        recorder.ondataavailable = (ev) => {
          if (ev.data.size === 0 || liveSessionIdRef.current !== sessionId) return;
          void fetch(`/api/stream/chunk?sessionId=${encodeURIComponent(sessionId)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/octet-stream' },
            body: ev.data,
          })
            .then(async (chunkResp) => {
              if (!chunkResp.ok) {
                const err = (await chunkResp.json().catch(() => ({}))) as { error?: string };
                setLiveSession((prev) => ({
                  ...prev,
                  error: err.error || 'Live stream connection interrupted.',
                }));
                void handleStopLiveBroadcast();
                return;
              }
              const info = (await chunkResp.json()) as { bytesSent?: number };
              if (typeof info.bytesSent === 'number') {
                setLiveSession((prev) => ({ ...prev, bytesSent: info.bytesSent ?? prev.bytesSent }));
              }
            })
            .catch(() => {
              setLiveSession((prev) => ({
                ...prev,
                error: 'Lost connection to local stream relay.',
              }));
              void handleStopLiveBroadcast();
            });
        };

        liveRecorderRef.current = recorder;
        recorder.start(800);

        setLiveSession((prev) => ({ ...prev, status: 'live', error: null, seconds: 0 }));
        liveTimerRef.current = window.setInterval(() => {
          setLiveSession((prev) => ({ ...prev, seconds: prev.seconds + 1 }));
        }, 1000);
      } catch {
        if (micStream) micStream.getTracks().forEach((t) => t.stop());
        liveMicStreamRef.current = null;
        setLiveSession((prev) => ({
          ...prev,
          status: 'error',
          error: 'Could not reach the local server to start streaming.',
        }));
      }
    },
    [handleStopLiveBroadcast]
  );

  // Stop live broadcast on unmount
  useEffect(() => {
    return () => {
      void handleStopLiveBroadcast();
    };
  }, [handleStopLiveBroadcast]);

  // Initialize Twitch IRC client
  useEffect(() => {
    const client = new TwitchChatClient(
      (msg) => pushChatMessage(msg),
      (status, note) => {
        setTwitchStatus(status);
        setTwitchNote(note ?? '');
      }
    );
    twitchRef.current = client;
    return () => client.disconnect();
  }, [pushChatMessage]);

  // Cleanup audio & recording on unmount
  useEffect(() => {
    return () => {
      audioRef.current?.stop();
      if (youtubeTimerRef.current !== null) window.clearTimeout(youtubeTimerRef.current);
      if (recordIntervalRef.current !== null) window.clearInterval(recordIntervalRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
    };
  }, []);

  const toggleMic = useCallback(async () => {
    setMicError(null);
    if (!audioRef.current) {
      audioRef.current = new AudioLipSyncAnalyzer((level) => {
        micLevelRef.current = level;
      });
    }
    if (micOn) {
      audioRef.current.stop();
      micLevelRef.current = 0;
      setMicOn(false);
      return;
    }
    try {
      audioRef.current.setSensitivity(micSensitivity);
      await audioRef.current.start();
      setMicOn(true);
    } catch (err) {
      setMicError(err instanceof Error ? err.message : 'Unable to access microphone.');
      setMicOn(false);
    }
  }, [micOn, micSensitivity]);

  useEffect(() => {
    audioRef.current?.setSensitivity(micSensitivity);
  }, [micSensitivity]);

  const updateActiveCharacterMood = useCallback((patch: Partial<MoodState>) => {
    setCharacters((prev) =>
      prev.map((c) =>
        c.id === activeCharIdRef.current ? { ...c, mood: { ...c.mood, ...patch } } : c
      )
    );
  }, []);

  const updateActiveAppearance = useCallback((patch: Partial<CharacterAppearance>) => {
    setCharacters((prev) =>
      prev.map((c) =>
        c.id === activeCharIdRef.current
          ? { ...c, appearance: { ...c.appearance, ...patch } }
          : c
      )
    );
  }, []);

  const updateActiveProportions = useCallback((patch: Partial<BodyProportions>) => {
    setCharacters((prev) =>
      prev.map((c) =>
        c.id === activeCharIdRef.current
          ? {
              ...c,
              appearance: {
                ...c.appearance,
                proportions: {
                  ...DEFAULT_PROPORTIONS,
                  ...(c.appearance.proportions ?? {}),
                  ...patch,
                },
              },
            }
          : c
      )
    );
  }, []);

  const updateActiveProfile = useCallback(
    (patch: Partial<Pick<VTuberCharacter, 'name' | 'role' | 'bio'>>) => {
      setCharacters((prev) =>
        prev.map((c) => (c.id === activeCharIdRef.current ? { ...c, ...patch } : c))
      );
    },
    []
  );

  const updateActiveVoice = useCallback((patch: Partial<VoiceConfig>) => {
    setCharacters((prev) =>
      prev.map((c) =>
        c.id === activeCharIdRef.current ? { ...c, voice: { ...c.voice, ...patch } } : c
      )
    );
  }, []);

  const updateActiveAsmr = useCallback((patch: Partial<CharacterAsmrConfig>) => {
    setCharacters((prev) =>
      prev.map((c, idx) =>
        c.id === activeCharIdRef.current
          ? {
              ...c,
              asmr: {
                ...(c.asmr ?? getDefaultCharacterAsmr(c.id, idx)),
                ...patch,
              },
            }
          : c
      )
    );
  }, []);

  const updateEmoteConfig = useCallback(
    (emote: EmoteType, patch: Partial<EmoteCustomConfig> | null) => {
      setEmoteConfigs((prev) => {
        if (patch === null) {
          const next = { ...prev };
          delete next[emote];
          return next;
        }
        return {
          ...prev,
          [emote]: {
            ...(prev[emote] ?? {}),
            ...patch,
          },
        };
      });
    },
    []
  );

  const updateActiveChannel = useCallback((patch: Partial<CharacterChannelBinding>) => {
    const current = charactersRef.current.find((c) => c.id === activeCharIdRef.current);
    const nextMode = patch.mode ?? current?.channel?.mode ?? 'global';
    const nextPlatform = patch.platform ?? current?.channel?.platform ?? 'youtube';
    if (nextMode === 'dedicated' && nextPlatform !== 'live') {
      setSelectedPlatform(nextPlatform);
    }
    setCharacters((prev) =>
      prev.map((c) =>
        c.id === activeCharIdRef.current
          ? {
              ...c,
              channel: {
                mode: c.channel?.mode ?? 'global',
                platform: c.channel?.platform ?? 'youtube',
                handle: c.channel?.handle ?? '',
                placement: c.channel?.placement ?? 'above',
                ...patch,
              },
            }
          : c
      )
    );
  }, []);

  const toggleCharacterVoice = useCallback(
    (id: string) => {
      const target = charactersRef.current.find((c) => c.id === id);
      if (!target) return;
      const nextEnabled = target.voice.enabled === false;
      setCharacters((prev) =>
        prev.map((c) =>
          c.id === id ? { ...c, voice: { ...c.voice, enabled: nextEnabled } } : c
        )
      );
      if (!nextEnabled) {
        speechQueueRef.current = speechQueueRef.current.filter((item) => item.charId !== id);
        setQueueCount(speechQueueRef.current.length);
        if (speakingCharIdRef.current === id) {
          speechRef.current?.stop();
          startNextQueuedSpeech();
        }
        if (activeCharIdRef.current === id) {
          setVoiceStatusNote(`Voice OFF for ${target.name} — no prompts will be sent to TTS.`);
        }
      } else if (activeCharIdRef.current === id) {
        setVoiceStatusNote(`Voice ON for ${target.name}.`);
      }
    },
    [startNextQueuedSpeech]
  );

  const handleSaveVoiceProfile = useCallback(() => {
    try {
      localStorage.setItem(STORAGE_KEY_CHARS, JSON.stringify(charactersRef.current));
    } catch {
      // ignore
    }
    setVoiceSavedFlash(true);
    setVoiceStatusNote('Voice accent and preset saved for this character.');
    window.setTimeout(() => setVoiceSavedFlash(false), 1800);
  }, []);

  const handleUploadVoiceFile = useCallback(async (file: File) => {
    if (!modulatorRef.current) return;
    setVoiceStatusNote(null);
    try {
      const name = await modulatorRef.current.saveUploadedSample(activeCharIdRef.current, file);
      updateActiveVoice({ sampleName: name });
      setVoiceStatusNote(`Loaded "${name}" with live modulation.`);
    } catch {
      setVoiceStatusNote('Could not decode audio file. Try MP3, WAV, or WebM.');
    }
  }, [updateActiveVoice]);

  const handleStartRecordSample = useCallback(async () => {
    if (!modulatorRef.current) return;
    setVoiceStatusNote(null);
    try {
      await modulatorRef.current.startRecordingSample();
      setIsRecordingSample(true);
      setVoiceStatusNote('Recording voice sample... click Stop Clip when done.');
    } catch (err) {
      setVoiceStatusNote(err instanceof Error ? err.message : 'Microphone unavailable.');
    }
  }, []);

  const handleStopRecordSample = useCallback(async () => {
    if (!modulatorRef.current) return;
    try {
      const label = await modulatorRef.current.stopRecordingSample(activeCharIdRef.current);
      setIsRecordingSample(false);
      updateActiveVoice({ sampleName: label });
      setVoiceStatusNote(`Saved "${label}" — click Play to hear modulation.`);
    } catch {
      setIsRecordingSample(false);
      setVoiceStatusNote('Failed to process recorded clip.');
    }
  }, [updateActiveVoice]);

  const handlePlayVoiceSample = useCallback(() => {
    const char = charactersRef.current.find((c) => c.id === activeCharIdRef.current);
    if (!char || !modulatorRef.current) return;
    const mod = char.voice.modulation ?? VOICE_MOD_PRESETS.natural.mod;
    const ok = modulatorRef.current.playSampleModulated(
      char.id,
      mod,
      char.voice.volume,
      (active) => {
        if (samplePulseTimerRef.current !== null) {
          window.clearInterval(samplePulseTimerRef.current);
          samplePulseTimerRef.current = null;
        }
        if (active) {
          setSpeakingCharacterId(char.id);
          samplePulseTimerRef.current = window.setInterval(() => {
            speechPulseRef.current = 0.35 + Math.random() * 0.55;
          }, 90);
        } else {
          setSpeakingCharacterId(null);
          speechPulseRef.current = 0;
        }
      },
      true
    );
    if (!ok) {
      setVoiceStatusNote('Re-upload or record a voice clip in this session to preview playback.');
      return;
    }
    if (!obsParams.isObsMode) {
      void modulatorRef.current.renderSampleToWavBase64(char.id, mod).then((b64) => {
        if (b64) {
          emitObsEvent('audioSpeech', {
            charId: char.id,
            audioBase64: b64,
            volume: char.voice.volume,
          });
        }
      });
    }
  }, [emitObsEvent, obsParams.isObsMode]);

  const handleSelectCharacter = useCallback(
    (id: string) => {
      setActiveCharacterId(id);
      const char = charactersRef.current.find((c) => c.id === id);
      if (!char) return;
      // Clicking a dedicated character auto-selects their platform (except 'live', which is for any character)
      if (char.channel?.mode === 'dedicated' && char.channel.platform !== 'live') {
        setSelectedPlatform(char.channel.platform);
      }
      if (obsParams.isObsMode) return;
      stageRef.current?.triggerAction(id, 'wave');
      emitObsEvent('action', { charId: id, action: 'wave' });
      if (char.voice.enabled !== false) {
        // speakText triggers their ASMR once and speaks their name
        speakText(id, char.name, 'manual');
      } else {
        // Character is muted -> still buzz their ASMR sound on click (no TTS prompt sent!)
        asmrEngine.playCharacterAsmr(char.asmr, true);
      }
    },
    [emitObsEvent, obsParams.isObsMode, speakText]
  );

  const triggerAction = useCallback(
    (action: ExpressionAction) => {
      const charId = activeCharIdRef.current;
      const char = charactersRef.current.find((c) => c.id === charId);
      if (char) {
        // Respect voice mute: character's own ASMR is muted when character voice is OFF
        triggerCharacterAsmrRouted(char);
      }
      stageRef.current?.triggerAction(charId, action);
      emitObsEvent('action', { charId, action });
    },
    [emitObsEvent, triggerCharacterAsmrRouted]
  );

  /**
   * Triggers Like / Subscribe / Follow / Cheer / Heart CTA with flowing 3D emotes + callout note + spoken shoutout
   * routed automatically to any character dedicated to that platform!
   */
  const handleTriggerCta = useCallback(
    (emote: EmoteType, viewerName?: string, platform?: StreamPlatform) => {
      const charId = resolveCharacterForPlatform(platform);
      const cleanName = viewerName?.trim();
      const platNames: Record<StreamPlatform, string> = {
        youtube: 'YouTube',
        twitch: 'Twitch',
        kick: 'Kick',
        facebook: 'Facebook',
        instagram: 'Instagram',
        live: 'the stream',
      };
      const platPhrase = platform ? ` on ${platNames[platform] ?? platform}` : '';
      const actionMap: Record<EmoteType, ExpressionAction> = {
        like: 'wave',
        subscribe: 'bow',
        follow: 'peace',
        cheer: 'cheer',
        heart: 'jump',
      };
      const customEmote = emoteConfigsRef.current[emote];
      const count = cleanName ? 12 : 9;
      stageRef.current?.triggerAction(charId, actionMap[emote]);
      stageRef.current?.spawnEmotes(charId, emote, count);
      emitObsEvent('action', { charId, action: actionMap[emote] });
      emitObsEvent('emote', { charId, emote, count });

      // Always play emote ASMR cue (Like/Sub/Follow/Cheer/Heart) EVEN if character voice is OFF/muted!
      triggerEmoteAsmrRouted(emote, customEmote);

      const platLabelText = platform ? platNames[platform] ?? platform : 'live stream';
      const applyTokens = (tpl: string) =>
        tpl
          .replace(/\{name\}/gi, cleanName || 'everyone')
          .replace(/\{platform\}/gi, platLabelText);

      const calloutAuthor = cleanName || 'Welcome Crew';
      const defaultCalloutText = cleanName
        ? emote === 'like'
          ? `Thanks for the like${platPhrase}!`
          : emote === 'subscribe'
            ? `Welcome new subscriber${platPhrase}!`
            : emote === 'follow'
              ? `Thanks for following${platPhrase}!`
              : emote === 'heart'
                ? `Big love${platPhrase}!`
                : `Big cheers${platPhrase}!`
        : emote === 'like'
          ? `Smash that Like button${platPhrase}!`
          : emote === 'subscribe'
            ? `Subscribe & ring the bell${platPhrase}!`
            : emote === 'follow'
              ? `Drop a follow${platPhrase}!`
              : emote === 'heart'
                ? 'Big love to everyone watching live!'
                : 'Woohoo! Let’s celebrate in chat!';
      const calloutText = customEmote?.viewerMessage?.trim()
        ? applyTokens(customEmote.viewerMessage.trim())
        : defaultCalloutText;
      emitCallout(charId, calloutAuthor, calloutText, emote, platform);

      if (!welcomeEnabledRef.current && cleanName) {
        return;
      }

      const defaultLine = cleanName
        ? emote === 'like'
          ? `Yo ${cleanName}! Huge thanks for liking${platPhrase}! Welcome to the squad!`
          : emote === 'subscribe'
            ? `Huge welcome to ${cleanName}! Thank you so much for subscribing${platPhrase}!`
            : emote === 'follow'
              ? `Welcome in, ${cleanName}! Thanks for following${platPhrase}!`
              : emote === 'heart'
                ? `Sending big love right back to you, ${cleanName}${platPhrase}!`
                : `Big cheers for ${cleanName}${platPhrase}! Let’s go chat!`
        : emote === 'like'
          ? `If you are enjoying the show${platPhrase}, smash that like button!`
          : emote === 'subscribe'
            ? `Hit subscribe and ring the bell${platPhrase} so you never miss us live!`
            : emote === 'follow'
              ? `Drop a follow${platPhrase} and join our crew right now!`
              : emote === 'heart'
                ? 'Sending love to everyone watching live!'
                : 'Woohoo! Let’s celebrate together in chat!';
      const line = customEmote?.spokenLine?.trim()
        ? applyTokens(customEmote.spokenLine.trim())
        : defaultLine;

      speakText(charId, line, 'engage');
    },
    [speakText, resolveCharacterForPlatform, emitObsEvent, emitCallout, triggerEmoteAsmrRouted]
  );

  const cycleActiveCharacter = useCallback(() => {
    const onStage = charactersRef.current.filter((c) => c.onStage);
    const pool = onStage.length > 0 ? onStage : charactersRef.current;
    const idx = pool.findIndex((c) => c.id === activeCharIdRef.current);
    const next = pool[(idx + 1) % pool.length];
    if (next) {
      setActiveCharacterId(next.id);
      if (next.channel?.mode === 'dedicated' && next.channel.platform !== 'live') {
        setSelectedPlatform(next.channel.platform);
      }
    }
  }, []);

  const cycleTheme = useCallback(() => {
    setStageTheme((curr) => {
      const idx = STAGE_CYCLE_ORDER.indexOf(curr);
      return STAGE_CYCLE_ORDER[(idx + 1) % STAGE_CYCLE_ORDER.length];
    });
  }, []);

  const toggleCharacterOnStage = useCallback((id: string) => {
    setCharacters((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const nextOnStage = !c.onStage;
        if (nextOnStage) {
          triggerCharacterAsmrRouted(c);
        }
        return { ...c, onStage: nextOnStage };
      })
    );
  }, [triggerCharacterAsmrRouted]);

  const showAllCharacters = useCallback(() => {
    setCharacters((prev) => prev.map((c) => (c.onStage ? c : { ...c, onStage: true })));
  }, []);

  const updateCharacterHotkey = useCallback((id: string, hotkey: string) => {
    setCharacters((prev) =>
      prev.map((c) => (c.id === id ? { ...c, toggleHotkey: hotkey } : c))
    );
  }, []);

  // Global Hotkeys (moods + gestures + appear/disappear + Like/Subscribe/Follow/Cheer + studio controls)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (rebindingHotkeyRef.current) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }

      if (e.key === 'Tab') {
        e.preventDefault();
        cycleActiveCharacter();
        return;
      }

      // Show all hidden characters at once (Shift+A)
      if (e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && e.code === 'KeyA') {
        e.preventDefault();
        showAllCharacters();
        return;
      }

      // Per-character appear/disappear hotkeys (default Shift+1..9 or custom bound key)
      const list = charactersRef.current;
      for (let i = 0; i < list.length; i++) {
        const ch = list[i];
        const binding = getCharacterToggleHotkey(ch, i);
        if (binding && matchesHotkey(e, binding)) {
          e.preventDefault();
          toggleCharacterOnStage(ch.id);
          return;
        }
      }

      // Ignore unmodified single-letter shortcuts if Ctrl/Alt/Meta/Shift is held
      if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) {
        return;
      }

      const k = e.key.toUpperCase();
      switch (k) {
        case 'C':
          toggleCharacterOnStage(activeCharIdRef.current);
          break;
        case '1':
          updateActiveCharacterMood({ happiness: 0, anger: 0, sadness: 0, surprise: 0 });
          break;
        case '2':
          updateActiveCharacterMood({ happiness: 92, anger: 0, sadness: 0, surprise: 0 });
          break;
        case '3':
          updateActiveCharacterMood({ happiness: 0, anger: 90, sadness: 0, surprise: 0 });
          break;
        case '4':
          updateActiveCharacterMood({ happiness: 0, anger: 0, sadness: 88, surprise: 0 });
          break;
        case '5':
          updateActiveCharacterMood({ happiness: 10, anger: 0, sadness: 0, surprise: 95 });
          break;
        case '6':
          updateActiveCharacterMood({ happiness: 58, anger: 22, sadness: 0, surprise: 0 });
          break;
        case 'Q':
          triggerAction('wave');
          break;
        case 'Z':
          triggerAction('waveLeft');
          break;
        case 'X':
          triggerAction('peace');
          break;
        case 'B':
          triggerAction('bow');
          break;
        case 'E':
          triggerAction('jump');
          break;
        case 'R':
          triggerAction('spin');
          break;
        case 'F':
          triggerAction('nod');
          break;
        case 'T':
          triggerAction('cheer');
          break;
        case 'L':
          handleTriggerCta('like', undefined, selectedPlatform);
          break;
        case 'U':
          handleTriggerCta('subscribe', undefined, selectedPlatform);
          break;
        case 'O':
          handleTriggerCta('follow', undefined, selectedPlatform);
          break;
        case 'K':
          handleTriggerCta('cheer', undefined, selectedPlatform);
          break;
        case 'V':
          void toggleMic();
          break;
        case 'G':
          cycleTheme();
          break;
        case 'H':
          setHudHidden((prev) => !prev);
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    cycleActiveCharacter,
    cycleTheme,
    handleTriggerCta,
    selectedPlatform,
    showAllCharacters,
    toggleCharacterOnStage,
    toggleMic,
    triggerAction,
    updateActiveCharacterMood,
  ]);

  // Add character helper
  const addCharacterToRoster = (newChar: VTuberCharacter) => {
    setCharacters((prev) => {
      const onStageCount = prev.filter((c) => c.onStage).length;
      const offsetX = onStageCount === 0 ? 0 : onStageCount % 2 === 1 ? -1.4 : 1.4;
      const charWithPos = {
        ...newChar,
        onStage: true,
        position: { x: offsetX, z: -0.35 * Math.min(onStageCount, 2) },
      };
      return [...prev, charWithPos];
    });
    setActiveCharacterId(newChar.id);
    speakText(newChar.id, newChar.greeting);
  };

  const handleSpawnFromKit = (kit: StoreCharacterKit) => {
    addCharacterToRoster(createCharacterFromKit(kit));
  };

  const handleGenerateWithAI = async (prompt: string, media?: UploadedMediaPayload | null) => {
    setAiGenerating(true);
    setAiError(null);
    try {
      const res = await fetch('/api/generate-character', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          media: media
            ? {
                kind: media.kind,
                mimeType: media.mimeType,
                data: media.data,
              }
            : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.error || 'Could not generate character.');
        return;
      }
      const c = data.character;
      const voicePresetKey: VoiceModPreset =
        c.voicePreset && c.voicePreset in VOICE_MOD_PRESETS ? c.voicePreset : 'natural';
      const voicePreset = VOICE_MOD_PRESETS[voicePresetKey];
      const built: VTuberCharacter = {
        id: `char-${Date.now()}`,
        name: c.name,
        role: c.role,
        bio: c.bio,
        onStage: true,
        position: { x: 0, z: -0.2 },
        facingYaw: 0,
        appearance: {
          species: c.species ?? 'human',
          animalKind: c.animalKind ?? 'fox',
          fruitKind: c.fruitKind ?? 'strawberry',
          skinTone: c.skinTone,
          eyeColor: c.eyeColor,
          eyeStyle: c.eyeStyle,
          build: c.build,
          heightScale: c.heightScale,
          hairStyle: c.hairStyle,
          bangStyle: c.bangStyle ?? 'swept',
          hairColor: c.hairColor,
          hairHighlight: c.hairHighlight,
          outfit: c.outfit,
          sleeveStyle: c.sleeveStyle ?? 'full',
          outfitPrimary: c.outfitPrimary,
          outfitSecondary: c.outfitSecondary,
          bottomColor: c.bottomColor,
          shoeColor: c.shoeColor,
          headAccessory: c.headAccessory,
          accessoryColor: c.accessoryColor,
          backAccessory: c.backAccessory,
          handProp: c.handProp,
          blush: c.blush,
          browThickness: c.browThickness,
          runeMarkings: c.outfit === 'arcaneMage' || c.headAccessory === 'runeHalo',
          runeColor: c.accessoryColor || '#6ee7b7',
          proportions: {
            ...DEFAULT_PROPORTIONS,
            headScale: c.species === 'fruit' ? 1.24 : 1.0,
          },
        },
        mood: {
          happiness: c.moodHappiness,
          anger: c.moodAnger,
          sadness: c.moodSadness,
          surprise: 0,
        },
        voice: {
          accent: 'en-US',
          gender: 'neutral',
          ageGroup: 'youngAdult',
          voiceURI: '',
          pitch: c.pitch ?? voicePreset.ttsPitch,
          rate: c.rate ?? voicePreset.ttsRate,
          volume: 0.9,
          modulation: { ...voicePreset.mod },
        },
        greeting: c.greeting,
      };
      addCharacterToRoster(built);
    } catch {
      setAiError('Network error reaching the local server.');
    } finally {
      setAiGenerating(false);
    }
  };

  const handleCreateLocally = (prompt: string) => {
    setAiError(null);
    const built = buildCharacterLocallyFromPrompt(prompt);
    addCharacterToRoster(built);
  };

  // Twitch & YouTube live chat polling
  const handleToggleTwitch = () => {
    if (twitchStatus === 'connected' || twitchStatus === 'connecting') {
      twitchRef.current?.disconnect();
    } else {
      twitchRef.current?.connect(twitchChannel);
    }
  };

  const stopYouTubePolling = useCallback(() => {
    if (youtubeTimerRef.current !== null) {
      window.clearTimeout(youtubeTimerRef.current);
      youtubeTimerRef.current = null;
    }
    setYoutubeConnected(false);
    youtubeMetaRef.current = { liveChatId: '', nextPageToken: '', seenIds: new Set() };
  }, []);

  const pollYouTubeOnce = useCallback(async () => {
    try {
      const res = await fetch('/api/youtube-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          videoInput: youtubeInput,
          liveChatId: youtubeMetaRef.current.liveChatId || undefined,
          pageToken: youtubeMetaRef.current.nextPageToken || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setYoutubeStatusNote(data.error || 'YouTube chat unavailable.');
        stopYouTubePolling();
        return;
      }
      youtubeMetaRef.current.liveChatId = data.liveChatId;
      youtubeMetaRef.current.nextPageToken = data.nextPageToken;
      setYoutubeStatusNote('Connected');

      for (const m of data.messages ?? []) {
        if (!youtubeMetaRef.current.seenIds.has(m.id)) {
          youtubeMetaRef.current.seenIds.add(m.id);
          pushChatMessage({
            id: m.id,
            platform: 'youtube',
            author: m.author,
            text: m.text,
            timestamp: m.timestamp,
          });
        }
      }

      const waitMs = Math.max(4000, Number(data.pollingIntervalMillis) || 5000);
      youtubeTimerRef.current = window.setTimeout(() => void pollYouTubeOnce(), waitMs);
    } catch {
      setYoutubeStatusNote('Failed to reach server.');
      stopYouTubePolling();
    }
  }, [youtubeInput, pushChatMessage, stopYouTubePolling]);

  const handleToggleYouTube = () => {
    if (youtubeConnected) {
      stopYouTubePolling();
      setYoutubeStatusNote('Stopped');
      return;
    }
    if (!youtubeInput.trim()) {
      setYoutubeStatusNote('Enter a live video URL or ID.');
      return;
    }
    setYoutubeConnected(true);
    setYoutubeStatusNote('Connecting...');
    void pollYouTubeOnce();
  };

  // Video recording & Snapshot export
  const handleToggleRecord = () => {
    if (isRecording && recorderRef.current) {
      recorderRef.current.stop();
      return;
    }
    const canvas = stageRef.current?.getCanvas();
    if (!canvas || typeof MediaRecorder === 'undefined') return;

    const stream = canvas.captureStream(recordFps);
    const micStream = audioRef.current?.getStream();
    if (includeMicInRecording && micStream) {
      micStream.getAudioTracks().forEach((track) => stream.addTrack(track));
    }

    const preferredTypes = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ];
    const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) ?? '';
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    recordChunksRef.current = [];

    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
    };

    recorder.onstop = () => {
      if (recordIntervalRef.current !== null) {
        window.clearInterval(recordIntervalRef.current);
        recordIntervalRef.current = null;
      }
      const blob = new Blob(recordChunksRef.current, { type: mimeType || 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `kairo-stage-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.webm`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      setIsRecording(false);
      setRecordSeconds(0);
    };

    recorderRef.current = recorder;
    recorder.start(250);
    setIsRecording(true);
    setRecordSeconds(0);
    recordIntervalRef.current = window.setInterval(() => {
      setRecordSeconds((s) => s + 1);
    }, 1000);
  };

  const handleSnapshot = () => {
    const dataUrl = stageRef.current?.captureSnapshot();
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `kairo-snapshot-${Date.now()}.png`;
    a.click();
  };

  const backdropClass =
    stageTheme === 'transparent' && !obsParams.isObsMode
      ? 'obs-alpha-backdrop'
      : stageTheme === 'transparent'
        ? 'bg-transparent'
        : 'bg-[#10131a]';

  return (
    <div className={`relative w-screen h-screen overflow-hidden ${backdropClass}`}>
      {/* Full-viewport 3D Stage */}
      <div className="absolute inset-0">
        <StageViewport
          ref={stageRef}
          characters={characters}
          activeCharacterId={activeCharacter.id}
          onSelectCharacter={handleSelectCharacter}
          stageTheme={stageTheme}
          cameraPreset={cameraPreset}
          micLevelRef={micLevelRef}
          speakingCharacterId={speakingCharacterId}
          speechPulseRef={speechPulseRef}
          controlsEnabled={!hudHidden}
          emoteConfigs={emoteConfigs}
        />
      </div>

      {/* Clean Minimal Top Bar (3-zone contract) */}
      {!hudHidden && (
        <header className="fixed top-0 inset-x-0 z-30 h-14 px-5 flex items-center justify-between gap-8 bg-gradient-to-b from-black/65 to-transparent pointer-events-none">
          <div className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0 pointer-events-auto">
            Kairo Stage
          </div>

          <nav className="flex items-center gap-5 text-xs font-medium text-slate-200 pointer-events-auto">
            <button
              onClick={() => setStudioOpen((v) => !v)}
              className={`flex items-center gap-1.5 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                studioOpen ? 'text-amber-400' : ''
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              Studio & Store
            </button>
            <button
              onClick={() => setStreamOpen((v) => !v)}
              className={`flex items-center gap-1.5 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                streamOpen ? 'text-amber-400' : ''
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              Live Stream
            </button>
            <button
              onClick={() => setHelpOpen(true)}
              className="hidden sm:flex items-center gap-1.5 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              Help & Install
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0 pointer-events-auto">
            {isRecording && (
              <span className="text-xs font-mono tabular-nums text-rose-400 mr-1">
                REC {recordSeconds}s
              </span>
            )}
            <button
              onClick={() => setHudHidden(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#141821]/85 hover:bg-[#1e2433] border border-white/15 text-xs font-medium text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <EyeOff className="w-3.5 h-3.5" />
              Clean View
            </button>
          </div>
        </header>
      )}

      {/* Subtle restore button when UI is hidden (never shown in ?obs=1 clean feed) */}
      {hudHidden && !obsParams.isObsMode && (
        <button
          onClick={() => setHudHidden(false)}
          className="fixed bottom-4 right-4 z-40 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#10141d]/75 hover:bg-[#10141d] border border-white/15 text-xs text-slate-200 cursor-pointer"
        >
          <Eye className="w-3.5 h-3.5" />
          Show Controls (H)
        </button>
      )}

      {/* Panel 1: Left-side Pre-Pick Store, Creation, VRoid Customization & Voice Studio */}
      {!hudHidden && (
        <CharacterStudioPanel
          open={studioOpen}
          tab={studioTab}
          onChangeTab={setStudioTab}
          onClose={() => setStudioOpen(false)}
          characters={characters}
          activeCharacter={activeCharacter}
          onSelectCharacter={handleSelectCharacter}
          onToggleOnStage={toggleCharacterOnStage}
          onToggleCharacterVoice={toggleCharacterVoice}
          onUpdateCharacterHotkey={updateCharacterHotkey}
          onRebindingChange={(active) => {
            rebindingHotkeyRef.current = active;
          }}
          onDeleteCharacter={(id) =>
            setCharacters((prev) => {
              if (prev.length <= 1) return prev;
              const next = prev.filter((c) => c.id !== id);
              if (activeCharacterId === id) {
                setActiveCharacterId(next.find((c) => c.onStage)?.id ?? next[0].id);
              }
              return next;
            })
          }
          onUpdateProfile={updateActiveProfile}
          onUpdateAppearance={updateActiveAppearance}
          onUpdateProportions={updateActiveProportions}
          onUpdateVoice={updateActiveVoice}
          onUpdateAsmr={updateActiveAsmr}
          onUpdateChannel={updateActiveChannel}
          onSaveVoiceProfile={handleSaveVoiceProfile}
          onSpawnFromKit={handleSpawnFromKit}
          onGenerateWithAI={handleGenerateWithAI}
          onCreateLocally={handleCreateLocally}
          aiGenerating={aiGenerating}
          aiError={aiError}
          speakingCharacterId={speakingCharacterId}
          onSpeakText={speakText}
          onStopSpeech={handleStopAllSpeech}
          onUploadVoiceFile={handleUploadVoiceFile}
          onStartRecordSample={handleStartRecordSample}
          onStopRecordSample={handleStopRecordSample}
          isRecordingSample={isRecordingSample}
          onPlayVoiceSample={handlePlayVoiceSample}
          voiceSavedFlash={voiceSavedFlash}
          voiceStatusNote={voiceStatusNote}
          savingWav={savingWav}
          onSaveLineWav={async (text) => {
            if (!speechRef.current) return;
            setSavingWav(true);
            setVoiceStatusNote('Saving .WAV file…');
            const res = await speechRef.current.saveLineAsWav(
              activeCharacter.name,
              text,
              activeCharacter.voice,
              activeCharacter.mood
            );
            setSavingWav(false);
            setVoiceStatusNote(res.ok ? 'Downloaded .WAV clip to your machine!' : res.error || 'Could not save WAV.');
          }}
          localTtsConfig={localTtsConfig}
          onUpdateLocalTts={(patch) => {
            setLocalTtsConfig((prev) => {
              const next = { ...prev, ...patch };
              saveLocalTtsConfig(next);
              speechRef.current?.setLocalTtsConfig(next);
              return next;
            });
          }}
          onTestLocalTts={async () => {
            if (!speechRef.current) {
              return { ok: false, message: 'Speech engine is not ready yet.' };
            }
            speechRef.current.setLocalTtsConfig(localTtsConfig);
            return speechRef.current.testLocalTtsConnection(localTtsConfig);
          }}
        />
      )}

      {/* Panel 2: Right-side Translucent Live Stream Control Panel */}
      {!hudHidden && (
        <LiveStreamPanel
          open={streamOpen}
          tab={streamTab}
          onChangeTab={setStreamTab}
          onClose={() => setStreamOpen(false)}
          character={activeCharacter}
          characters={characters}
          onToggleCharacterOnStage={toggleCharacterOnStage}
          onToggleCharacterVoice={toggleCharacterVoice}
          onShowAllCharacters={showAllCharacters}
          cameraPreset={cameraPreset}
          onChangeCameraPreset={setCameraPreset}
          onResetPositions={() => {
            stageRef.current?.resetPositions();
            emitObsEvent('resetPositions', null);
          }}
          onUpdateMood={updateActiveCharacterMood}
          onTriggerAction={triggerAction}
          onTriggerCta={handleTriggerCta}
          selectedPlatform={selectedPlatform}
          onSelectPlatform={handleSelectPlatform}
          welcomeEnabled={welcomeEnabled}
          onToggleWelcomeEnabled={() => setWelcomeEnabled((v) => !v)}
          calloutsEnabled={calloutsEnabled}
          onToggleCalloutsEnabled={() => setCalloutsEnabled((v) => !v)}
          emoteConfigs={emoteConfigs}
          onUpdateEmoteConfig={updateEmoteConfig}
          emoteAsmrEnabled={emoteAsmrEnabled}
          onToggleEmoteAsmrEnabled={() => setEmoteAsmrEnabled((v) => !v)}
          emoteAsmrVolume={emoteAsmrVolume}
          onChangeEmoteAsmrVolume={setEmoteAsmrVolume}
          priorityMode={priorityMode}
          onChangePriorityMode={setPriorityMode}
          queueCount={queueCount}
          currentSpeechSource={currentSpeechSource}
          onSkipSpeech={handleSkipSpeech}
          onClearSpeechQueue={handleClearSpeechQueue}
          onReadStory={handleReadStory}
          micReplyActive={micReplyActive}
          micReplyTranscript={micReplyTranscript}
          micReplyError={micReplyError}
          micReplyAutoSpeak={micReplyAutoSpeak}
          onToggleMicReplyAutoSpeak={() => setMicReplyAutoSpeak((v) => !v)}
          onToggleMicReply={handleToggleMicReply}
          onSpeakMicTranscript={(text) => speakText(activeCharIdRef.current, text, 'mic')}
          onReplyInCharacter={handleReplyInCharacter}
          liveSession={liveSession}
          onStartLiveBroadcast={handleStartLiveBroadcast}
          onStopLiveBroadcast={handleStopLiveBroadcast}
          micOn={micOn}
          micError={micError}
          micSensitivity={micSensitivity}
          onChangeMicSensitivity={setMicSensitivity}
          onToggleMic={() => void toggleMic()}
          onStopSpeech={handleStopAllSpeech}
          chatMessages={chatMessages}
          twitchChannel={twitchChannel}
          onChangeTwitchChannel={setTwitchChannel}
          twitchStatus={twitchStatus}
          twitchNote={twitchNote}
          onToggleTwitch={handleToggleTwitch}
          youtubeInput={youtubeInput}
          onChangeYoutubeInput={setYoutubeInput}
          youtubeConnected={youtubeConnected}
          youtubeStatusNote={youtubeStatusNote}
          onToggleYouTube={handleToggleYouTube}
          autoReadChat={autoReadChat}
          onToggleAutoReadChat={() => setAutoReadChat((v) => !v)}
          readAuthorName={readAuthorName}
          onToggleReadAuthorName={() => setReadAuthorName((v) => !v)}
          onAddManualChat={(author, text, platform = 'local') =>
            pushChatMessage({
              id: `local-${Date.now()}`,
              platform,
              author,
              text,
              timestamp: Date.now(),
            })
          }
          onSpeakText={speakText}
          onClearChat={() => setChatMessages([])}
          stageTheme={stageTheme}
          onChangeTheme={setStageTheme}
          isRecording={isRecording}
          recordSeconds={recordSeconds}
          recordFps={recordFps}
          onChangeRecordFps={setRecordFps}
          includeMicInRecording={includeMicInRecording}
          onToggleIncludeMic={() => setIncludeMicInRecording((v) => !v)}
          onToggleRecord={handleToggleRecord}
          onSnapshot={handleSnapshot}
          obsUrl={obsUrl}
        />
      )}

      {/* Help & Local Install Modal */}
      <HelpModal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        hotkeys={DEFAULT_HOTKEYS}
        obsUrl={obsUrl}
      />
    </div>
  );
}
