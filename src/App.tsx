import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Sliders,
  Users,
  Palette,
  Volume2,
  MessageSquare,
  Download,
  Radio,
  Eye,
  EyeOff,
} from 'lucide-react';
import type {
  CameraPreset,
  CharacterAppearance,
  ChatMessage,
  DockTab,
  ExpressionAction,
  FaceTrackingFrame,
  MoodState,
  StageTheme,
  VoiceConfig,
  VTuberCharacter,
} from './types/vtuber';
import {
  DEFAULT_CHARACTERS,
  DEFAULT_HOTKEYS,
  STAGE_CYCLE_ORDER,
  buildCharacterLocallyFromPrompt,
} from './data/presets';
import { StageViewport, type StageViewportHandle } from './three/StageViewport';
import { DockDrawer } from './components/DockDrawer';
import { BroadcastPanel } from './components/BroadcastPanel';
import { HelpModal } from './components/HelpModal';
import { WebcamFaceTracker } from './utils/webcamTracker';
import { AudioLipSyncAnalyzer } from './utils/audioLipSync';
import { TwitchChatClient } from './utils/twitchClient';
import { CharacterSpeechEngine } from './utils/speechEngine';

const STORAGE_KEY_CHARS = 'kairo_stage_characters_v1';
const STORAGE_KEY_THEME = 'kairo_stage_theme_v1';

function loadInitialCharacters(): VTuberCharacter[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CHARS);
    if (!raw) return DEFAULT_CHARACTERS;
    const parsed = JSON.parse(raw) as VTuberCharacter[];
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    // ignore invalid storage
  }
  return DEFAULT_CHARACTERS;
}

function getObsParams(): { isObsMode: boolean; initialBg: StageTheme | null } {
  if (typeof window === 'undefined') return { isObsMode: false, initialBg: null };
  const params = new URLSearchParams(window.location.search);
  const isObsMode = params.get('obs') === '1' || params.get('obs') === 'true';
  const bg = params.get('bg') as StageTheme | null;
  const valid: StageTheme[] = ['studio', 'rooftop', 'courtyard', 'green', 'blue', 'transparent'];
  return {
    isObsMode,
    initialBg: bg && valid.includes(bg) ? bg : isObsMode ? 'transparent' : null,
  };
}

export default function App() {
  const obsParams = useMemo(() => getObsParams(), []);

  const [characters, setCharacters] = useState<VTuberCharacter[]>(loadInitialCharacters);
  const [activeCharacterId, setActiveCharacterId] = useState<string>(() => {
    const list = loadInitialCharacters();
    return list.find((c) => c.onStage)?.id ?? list[0].id;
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
  const [activeDockTab, setActiveDockTab] = useState<DockTab | null>(null);
  const [broadcastPanelOpen, setBroadcastPanelOpen] = useState<boolean>(false);
  const [helpOpen, setHelpOpen] = useState<boolean>(false);

  // Tracking & Audio refs (kept outside React render churn for zero lag)
  const trackingRef = useRef<FaceTrackingFrame>({
    active: false,
    headYaw: 0,
    headPitch: 0,
    headRoll: 0,
    leftBlink: 0,
    rightBlink: 0,
    browRaise: 0,
    mouthOpen: 0,
    micLevel: 0,
  });
  const speechPulseRef = useRef<number>(0);

  const stageRef = useRef<StageViewportHandle | null>(null);
  const webcamPreviewRef = useRef<HTMLCanvasElement | null>(null);
  const trackerRef = useRef<WebcamFaceTracker | null>(null);
  const audioRef = useRef<AudioLipSyncAnalyzer | null>(null);
  const twitchRef = useRef<TwitchChatClient | null>(null);
  const speechRef = useRef<CharacterSpeechEngine | null>(null);

  const [webcamOn, setWebcamOn] = useState(false);
  const [webcamError, setWebcamError] = useState<string | null>(null);
  const [micOn, setMicOn] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [micSensitivity, setMicSensitivity] = useState(1.6);

  // Prompt AI creation
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Voices & Speech
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speakingCharacterId, setSpeakingCharacterId] = useState<string | null>(null);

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

  const autoReadRef = useRef(autoReadChat);
  const readAuthorRef = useRef(readAuthorName);
  const activeCharIdRef = useRef(activeCharacterId);
  const charactersRef = useRef(characters);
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
    if (typeof window === 'undefined') return 'http://localhost:3000/?obs=1&bg=transparent';
    return `${window.location.origin}/?obs=1&bg=transparent`;
  }, []);

  // Persist characters & theme locally
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_CHARS, JSON.stringify(characters));
    } catch {
      // ignore storage quota errors
    }
  }, [characters]);

  useEffect(() => {
    if (obsParams.isObsMode) return;
    try {
      localStorage.setItem(STORAGE_KEY_THEME, stageTheme);
    } catch {
      // ignore
    }
  }, [stageTheme, obsParams.isObsMode]);

  // Load browser voices
  useEffect(() => {
    const loadVoices = () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        setVoices(window.speechSynthesis.getVoices());
      }
    };
    loadVoices();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
      return () => {
        window.speechSynthesis.onvoiceschanged = null;
      };
    }
  }, []);

  // Initialize Speech engine
  useEffect(() => {
    const engine = new CharacterSpeechEngine(
      (charId) => setSpeakingCharacterId(charId),
      (val) => {
        speechPulseRef.current = val;
      }
    );
    speechRef.current = engine;
    return () => engine.stop();
  }, []);

  const speakText = useCallback((charId: string, text: string) => {
    const char = charactersRef.current.find((c) => c.id === charId);
    if (!char || !speechRef.current) return;
    speechRef.current.speak(char.id, text, char.voice);
  }, []);

  const pushChatMessage = useCallback(
    (msg: ChatMessage) => {
      setChatMessages((prev) => [msg, ...prev].slice(0, 60));
      if (autoReadRef.current) {
        const spoken = readAuthorRef.current ? `${msg.author} says: ${msg.text}` : msg.text;
        speakText(activeCharIdRef.current, spoken);
      }
    },
    [speakText]
  );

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

  // Sync webcam preview canvas reference when drawer renders it
  useEffect(() => {
    if (trackerRef.current) {
      trackerRef.current.setPreviewCanvas(webcamPreviewRef.current);
    }
  }, [webcamOn, activeDockTab]);

  // Cleanup tracking & audio & recording on unmount
  useEffect(() => {
    return () => {
      trackerRef.current?.stop();
      audioRef.current?.stop();
      if (youtubeTimerRef.current !== null) window.clearTimeout(youtubeTimerRef.current);
      if (recordIntervalRef.current !== null) window.clearInterval(recordIntervalRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
    };
  }, []);

  const toggleWebcam = useCallback(async () => {
    setWebcamError(null);
    if (!trackerRef.current) {
      trackerRef.current = new WebcamFaceTracker((patch) => {
        Object.assign(trackingRef.current, patch);
      });
    }
    if (webcamOn) {
      trackerRef.current.stop();
      setWebcamOn(false);
      return;
    }
    try {
      await trackerRef.current.start();
      trackerRef.current.setPreviewCanvas(webcamPreviewRef.current);
      setWebcamOn(true);
    } catch (err) {
      setWebcamError(err instanceof Error ? err.message : 'Unable to access webcam.');
      setWebcamOn(false);
    }
  }, [webcamOn]);

  const toggleMic = useCallback(async () => {
    setMicError(null);
    if (!audioRef.current) {
      audioRef.current = new AudioLipSyncAnalyzer((level) => {
        trackingRef.current.micLevel = level;
      });
    }
    if (micOn) {
      audioRef.current.stop();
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

  const triggerAction = useCallback((action: ExpressionAction) => {
    stageRef.current?.triggerAction(activeCharIdRef.current, action);
  }, []);

  const cycleActiveCharacter = useCallback(() => {
    const onStage = charactersRef.current.filter((c) => c.onStage);
    const pool = onStage.length > 0 ? onStage : charactersRef.current;
    const idx = pool.findIndex((c) => c.id === activeCharIdRef.current);
    const next = pool[(idx + 1) % pool.length];
    if (next) setActiveCharacterId(next.id);
  }, []);

  const cycleTheme = useCallback(() => {
    setStageTheme((curr) => {
      const idx = STAGE_CYCLE_ORDER.indexOf(curr);
      return STAGE_CYCLE_ORDER[(idx + 1) % STAGE_CYCLE_ORDER.length];
    });
  }, []);

  // Global Hotkeys
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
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

      const k = e.key.toUpperCase();
      switch (k) {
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
        case 'C':
          void toggleWebcam();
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
    toggleMic,
    toggleWebcam,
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

  const handleGenerateWithAI = async (prompt: string) => {
    setAiGenerating(true);
    setAiError(null);
    try {
      const res = await fetch('/api/generate-character', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.error || 'Could not generate character.');
        return;
      }
      const c = data.character;
      const built: VTuberCharacter = {
        id: `char-${Date.now()}`,
        name: c.name,
        role: c.role,
        bio: c.bio,
        onStage: true,
        position: { x: 0, z: -0.2 },
        facingYaw: 0,
        appearance: {
          skinTone: c.skinTone,
          eyeColor: c.eyeColor,
          eyeStyle: c.eyeStyle,
          build: c.build,
          heightScale: c.heightScale,
          hairStyle: c.hairStyle,
          hairColor: c.hairColor,
          hairHighlight: c.hairHighlight,
          outfit: c.outfit,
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
        },
        mood: {
          happiness: c.moodHappiness,
          anger: c.moodAnger,
          sadness: c.moodSadness,
          surprise: 0,
        },
        voice: {
          voiceURI: '',
          pitch: c.pitch,
          rate: c.rate,
          volume: 0.9,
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

  const dockTabs: { id: DockTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'live', label: 'Live', icon: Sliders },
    { id: 'characters', label: 'Characters', icon: Users },
    { id: 'customize', label: 'Customize', icon: Palette },
    { id: 'voice', label: 'Voice', icon: Volume2 },
    { id: 'chat', label: 'Chat', icon: MessageSquare },
    { id: 'export', label: 'Export', icon: Download },
  ];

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
          onSelectCharacter={(id) => setActiveCharacterId(id)}
          stageTheme={stageTheme}
          cameraPreset={cameraPreset}
          trackingRef={trackingRef}
          speakingCharacterId={speakingCharacterId}
          speechPulseRef={speechPulseRef}
          controlsEnabled={!hudHidden}
        />
      </div>

      {/* Clean Minimal Top Bar (3-zone contract) */}
      {!hudHidden && (
        <header className="fixed top-0 inset-x-0 z-30 h-14 px-5 flex items-center justify-between gap-8 bg-gradient-to-b from-black/65 to-transparent pointer-events-none">
          <div className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0 pointer-events-auto">
            Kairo Stage
          </div>

          <nav className="hidden sm:flex items-center gap-6 text-xs font-medium text-slate-200 pointer-events-auto">
            <button
              onClick={() => setBroadcastPanelOpen((v) => !v)}
              className={`flex items-center gap-1.5 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                broadcastPanelOpen ? 'text-amber-400' : ''
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              Broadcast Panel
            </button>
            <button
              onClick={() => setHelpOpen(true)}
              className="flex items-center gap-1.5 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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

      {/* Transparent Broadcast Control Panel Overlay */}
      {!hudHidden && broadcastPanelOpen && (
        <BroadcastPanel
          character={activeCharacter}
          webcamOn={webcamOn}
          micOn={micOn}
          isRecording={isRecording}
          stageTheme={stageTheme}
          onToggleWebcam={() => void toggleWebcam()}
          onToggleMic={() => void toggleMic()}
          onToggleRecord={handleToggleRecord}
          onChangeTheme={setStageTheme}
          onUpdateMood={updateActiveCharacterMood}
          onTriggerAction={triggerAction}
          onStopSpeech={() => speechRef.current?.stop()}
          onClose={() => setBroadcastPanelOpen(false)}
        />
      )}

      {/* Unified Collapsible Bottom Control Dock (Zero Viewport Occlusion) */}
      {!hudHidden && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-2 max-w-[96vw]">
          {activeDockTab && (
            <DockDrawer
              activeTab={activeDockTab}
              onCloseDrawer={() => setActiveDockTab(null)}
              characters={characters}
              activeCharacter={activeCharacter}
              onSelectCharacter={setActiveCharacterId}
              onToggleOnStage={(id) =>
                setCharacters((prev) => {
                  const target = prev.find((c) => c.id === id);
                  if (!target) return prev;
                  const onStageCount = prev.filter((c) => c.onStage).length;
                  if (target.onStage && onStageCount <= 1) return prev;
                  return prev.map((c) => (c.id === id ? { ...c, onStage: !c.onStage } : c));
                })
              }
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
              onUpdateMood={updateActiveCharacterMood}
              onUpdateAppearance={updateActiveAppearance}
              onUpdateProfile={updateActiveProfile}
              onUpdateVoice={updateActiveVoice}
              onTriggerAction={triggerAction}
              onResetPositions={() => stageRef.current?.resetPositions()}
              cameraPreset={cameraPreset}
              onChangeCameraPreset={setCameraPreset}
              stageTheme={stageTheme}
              onChangeTheme={setStageTheme}
              webcamOn={webcamOn}
              webcamError={webcamError}
              onToggleWebcam={() => void toggleWebcam()}
              onCalibrateWebcam={() => trackerRef.current?.calibrateNeutral()}
              webcamPreviewRef={webcamPreviewRef}
              micOn={micOn}
              micError={micError}
              micSensitivity={micSensitivity}
              onChangeMicSensitivity={setMicSensitivity}
              onToggleMic={() => void toggleMic()}
              onGenerateWithAI={handleGenerateWithAI}
              onCreateLocally={handleCreateLocally}
              aiGenerating={aiGenerating}
              aiError={aiError}
              voices={voices}
              speakingCharacterId={speakingCharacterId}
              onSpeakText={speakText}
              onStopSpeech={() => speechRef.current?.stop()}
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
              onAddManualChat={(author, text) =>
                pushChatMessage({
                  id: `local-${Date.now()}`,
                  platform: 'local',
                  author,
                  text,
                  timestamp: Date.now(),
                })
              }
              onClearChat={() => setChatMessages([])}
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

          {/* Compact Dock Tab Strip */}
          <div className="flex items-center gap-1 p-1.5 rounded-xl bg-[#10141e]/88 border border-white/14 shadow-2xl overflow-x-auto max-w-[94vw]">
            {dockTabs.map(({ id, label, icon: Icon }) => {
              const active = activeDockTab === id;
              return (
                <button
                  key={id}
                  onClick={() => setActiveDockTab((curr) => (curr === id ? null : id))}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              );
            })}
            <button
              onClick={() => setActiveDockTab((curr) => (curr ? null : 'live'))}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
              aria-label={activeDockTab ? 'Collapse dock drawer' : 'Expand dock drawer'}
            >
              {activeDockTab ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
            </button>
          </div>
        </div>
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
