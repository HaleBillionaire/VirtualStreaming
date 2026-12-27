import React, { useState } from 'react';
import {
  Mic,
  MicOff,
  Video,
  Image as ImageIcon,
  Volume2,
  VolumeX,
  Send,
  Copy,
  Check,
  RefreshCw,
  Radio,
  MessageSquare,
  Download,
  Sparkles,
  ThumbsUp,
  Bell,
  UserPlus,
  Heart,
  BookOpen,
  Reply,
  Eye,
  EyeOff,
  Square,
  SkipForward,
  Trash2,
  Upload,
  Play,
  RotateCcw,
} from 'lucide-react';
import { FloatingPanel } from './FloatingPanel';
import type {
  AsmrSoundPreset,
  CameraPreset,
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
  VTuberCharacter,
} from '../types/vtuber';
import {
  ASMR_SOUND_PRESETS,
  DEFAULT_EMOTE_ASMR,
  DEFAULT_EMOTE_LABELS,
  DEFAULT_EMOTE_VIEWER_TEXT,
  asmrEngine,
  readAudioFileAsDataUrl,
  readImageAsResizedPng,
} from '../utils/asmrEngine';
import {
  PRIORITY_MODES,
  STAGE_THEMES,
  STREAM_PLATFORMS,
} from '../data/presets';
import { exportChatMessages } from '../utils/chatExport';
import { getCharacterToggleHotkey } from '../utils/hotkeys';

export interface LiveStreamSessionState {
  status: 'offline' | 'connecting' | 'live' | 'error';
  target: LiveBroadcastTarget;
  seconds: number;
  bytesSent: number;
  error: string | null;
  ffmpegAvailable: boolean | null;
}

interface LiveStreamPanelProps {
  open: boolean;
  tab: StreamTab;
  onChangeTab: (t: StreamTab) => void;
  onClose: () => void;
  character: VTuberCharacter;
  characters: VTuberCharacter[];
  onToggleCharacterOnStage: (id: string) => void;
  onToggleCharacterVoice: (id: string) => void;
  onShowAllCharacters: () => void;
  cameraPreset: CameraPreset;
  onChangeCameraPreset: (p: CameraPreset) => void;
  onResetPositions: () => void;
  onUpdateMood: (mood: Partial<MoodState>) => void;
  onTriggerAction: (action: ExpressionAction) => void;
  // Engagement & Welcome
  onTriggerCta: (emote: EmoteType, viewerName?: string, platform?: StreamPlatform) => void;
  selectedPlatform: StreamPlatform;
  onSelectPlatform: (p: StreamPlatform) => void;
  welcomeEnabled: boolean;
  onToggleWelcomeEnabled: () => void;
  calloutsEnabled: boolean;
  onToggleCalloutsEnabled: () => void;
  emoteConfigs: EmoteCustomizationMap;
  onUpdateEmoteConfig: (emote: EmoteType, patch: Partial<EmoteCustomConfig> | null) => void;
  emoteAsmrEnabled: boolean;
  onToggleEmoteAsmrEnabled: () => void;
  emoteAsmrVolume: number;
  onChangeEmoteAsmrVolume: (val: number) => void;
  // Priority Queue
  priorityMode: SpeechPriorityMode;
  onChangePriorityMode: (mode: SpeechPriorityMode) => void;
  queueCount: number;
  currentSpeechSource: SpeechSource | null;
  onSkipSpeech: () => void;
  onClearSpeechQueue: () => void;
  // Story & Mic Reply
  onReadStory: (storyText: string) => void;
  micReplyActive: boolean;
  micReplyTranscript: string;
  micReplyError: string | null;
  micReplyAutoSpeak: boolean;
  onToggleMicReplyAutoSpeak: () => void;
  onToggleMicReply: () => void;
  onSpeakMicTranscript: (text: string) => void;
  onReplyInCharacter: (text: string, targetAuthor: string | null, postToChat: boolean) => void;
  // Direct Broadcast (Go Live)
  liveSession: LiveStreamSessionState;
  onStartLiveBroadcast: (opts: {
    target: LiveBroadcastTarget;
    ingestUrl: string;
    streamKey: string;
    fps: number;
    bitrateKbps: number;
    includeMic: boolean;
  }) => Promise<void>;
  onStopLiveBroadcast: () => Promise<void>;
  // Audio
  micOn: boolean;
  micError: string | null;
  micSensitivity: number;
  onChangeMicSensitivity: (val: number) => void;
  onToggleMic: () => void;
  onStopSpeech: () => void;
  // Chat
  chatMessages: ChatMessage[];
  twitchChannel: string;
  onChangeTwitchChannel: (val: string) => void;
  twitchStatus: 'disconnected' | 'connecting' | 'connected' | 'error';
  twitchNote: string;
  onToggleTwitch: () => void;
  youtubeInput: string;
  onChangeYoutubeInput: (val: string) => void;
  youtubeConnected: boolean;
  youtubeStatusNote: string;
  onToggleYouTube: () => void;
  autoReadChat: boolean;
  onToggleAutoReadChat: () => void;
  readAuthorName: boolean;
  onToggleReadAuthorName: () => void;
  onAddManualChat: (author: string, text: string, platform?: ChatMessage['platform']) => void;
  onSpeakText: (charId: string, text: string, source?: SpeechSource) => void;
  onClearChat: () => void;
  // Export & OBS
  stageTheme: StageTheme;
  onChangeTheme: (t: StageTheme) => void;
  isRecording: boolean;
  recordSeconds: number;
  recordFps: number;
  onChangeRecordFps: (fps: number) => void;
  includeMicInRecording: boolean;
  onToggleIncludeMic: () => void;
  onToggleRecord: () => void;
  onSnapshot: () => void;
  obsUrl: string;
}

const SAMPLE_STORY =
  'Late at night, the squad crept into the glowing ruin. One wrong step and the guardian woke up with a deafening roar! Everyone screamed on comms, dodged the shockwave by a pixel, and landed the final hit right before the timer hit zero. Chat went absolutely wild!';

export function LiveStreamPanel(props: LiveStreamPanelProps) {
  const { open, tab, character } = props;

  // Engage state
  const [supporterName, setSupporterName] = useState('');
  const supporterPlatform = props.selectedPlatform;
  const setSupporterPlatform = props.onSelectPlatform;
  const [recentShoutouts, setRecentShoutouts] = useState<
    Array<{ id: string; name: string; emote: EmoteType; platform: StreamPlatform }>
  >([]);
  const [designEmote, setDesignEmote] = useState<EmoteType>('like');
  const [emoteUploadError, setEmoteUploadError] = useState<string | null>(null);

  // Story & Reply state
  const [storyText, setStoryText] = useState(SAMPLE_STORY);
  const [replyTarget, setReplyTarget] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  // Chat state
  const [manualAuthor, setManualAuthor] = useState('Viewer');
  const [manualText, setManualText] = useState('');
  const [manualPlatform, setManualPlatform] = useState<ChatMessage['platform']>('local');
  const [copiedObs, setCopiedObs] = useState(false);
  const [urlChecking, setUrlChecking] = useState(false);
  const [urlCheckResult, setUrlCheckResult] = useState<{ ok: boolean; msg: string } | null>(null);

  if (!open) return null;

  const tabs: { id: StreamTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'controls', label: 'Live', icon: Radio },
    { id: 'engage', label: 'Welcome', icon: Sparkles },
    { id: 'speak', label: 'Story', icon: BookOpen },
    { id: 'chat', label: 'Chat', icon: MessageSquare },
    { id: 'export', label: 'Export', icon: Download },
  ];

  const handleCopyObs = () => {
    navigator.clipboard?.writeText(props.obsUrl).catch(() => undefined);
    setCopiedObs(true);
    window.setTimeout(() => setCopiedObs(false), 1800);
  };

  const handleVerifyObsUrl = async () => {
    setUrlChecking(true);
    setUrlCheckResult(null);
    try {
      const pageRes = await fetch(props.obsUrl, { method: 'GET' });
      if (!pageRes.ok) {
        setUrlCheckResult({ ok: false, msg: `URL returned HTTP ${pageRes.status}.` });
        return;
      }
      const sseCheck = new AbortController();
      const t = window.setTimeout(() => sseCheck.abort(), 2500);
      try {
        const syncRes = await fetch('/api/obs-sync/events', {
          method: 'GET',
          signal: sseCheck.signal,
        });
        window.clearTimeout(t);
        const contentType = syncRes.headers.get('content-type') || '';
        if (syncRes.ok && contentType.includes('text/event-stream')) {
          sseCheck.abort();
          setUrlCheckResult({
            ok: true,
            msg: `Live URL OK (${props.stageTheme}) — real-time OBS sync active.`,
          });
        } else {
          setUrlCheckResult({
            ok: false,
            msg: 'Page loaded, but live sync stream did not respond as SSE.',
          });
        }
      } catch (err) {
        window.clearTimeout(t);
        if (err instanceof Error && err.name === 'AbortError') {
          setUrlCheckResult({
            ok: true,
            msg: `Live URL OK (${props.stageTheme}) — ready to paste in OBS.`,
          });
        } else {
          setUrlCheckResult({ ok: false, msg: 'Live sync check failed.' });
        }
      }
    } catch {
      setUrlCheckResult({ ok: false, msg: 'Could not reach the streaming URL.' });
    } finally {
      setUrlChecking(false);
    }
  };

  const triggerShoutout = (emote: EmoteType, nameOverride?: string, platformOverride?: StreamPlatform) => {
    const cleanName = (nameOverride ?? supporterName).trim();
    const plat = platformOverride ?? supporterPlatform;
    props.onTriggerCta(emote, cleanName || undefined, plat);
    if (cleanName) {
      setRecentShoutouts((prev) =>
        [{ id: `${Date.now()}-${Math.random()}`, name: cleanName, emote, platform: plat }, ...prev].slice(0, 8)
      );
      if (!nameOverride) setSupporterName('');
    }
  };

  const platformLabel = (p: StreamPlatform) =>
    STREAM_PLATFORMS.find((item) => item.value === p)?.label ?? p;

  const exportChannelName = props.twitchChannel.trim() || 'kairo-stage';

  return (
    <FloatingPanel
      storageKey="kairo_panel_stream_v1"
      title="Live Stream"
      subtitle={`${character.name} · Stage & Stream Deck`}
      ariaLabel="Live Stream Control Panel"
      defaultSide="right"
      width={372}
      onClose={props.onClose}
    >
      {/* 5 Clean Tabs */}
      <div className="grid grid-cols-5 gap-0.5 p-1.5 border-b border-white/10 bg-black/25">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => props.onChangeTab(id)}
            className={`flex flex-col items-center gap-0.5 py-1.5 px-0.5 rounded-md text-[10px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
              tab === id ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-300 hover:bg-white/10'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Compact Active Speech / Priority Strip when speaking or queued */}
      {(props.currentSpeechSource || props.queueCount > 0) && (
        <div className="flex items-center justify-between gap-2 px-3.5 py-1.5 bg-amber-500/15 border-b border-amber-400/25 text-[11px]">
          <span className="text-amber-200 truncate">
            Speaking: <strong className="uppercase">{props.currentSpeechSource ?? 'queue'}</strong>
            {props.queueCount > 0 ? ` · +${props.queueCount} queued` : ''}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            {props.queueCount > 0 && (
              <button
                onClick={props.onSkipSpeech}
                className="p-1 rounded bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                title="Skip current line"
              >
                <SkipForward className="w-3 h-3" />
              </button>
            )}
            <button
              onClick={props.onStopSpeech}
              className="p-1 rounded bg-rose-600/90 hover:bg-rose-500 text-white cursor-pointer"
              title="Stop speaking"
            >
              <Square className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto studio-scroll p-3.5 space-y-3.5">
        {/* 1. LIVE TAB */}
        {tab === 'controls' && (
          <>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={props.onToggleMic}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-[11px] font-medium cursor-pointer ${
                  props.micOn ? 'bg-amber-500 text-slate-950' : 'bg-white/10 text-slate-100 hover:bg-white/18'
                }`}
              >
                {props.micOn ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                {props.micOn ? 'Mic Live' : 'Mic Lip-Sync'}
              </button>
              <button
                onClick={props.onToggleAutoReadChat}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-[11px] font-medium cursor-pointer ${
                  props.autoReadChat ? 'bg-emerald-500 text-slate-950 font-semibold' : 'bg-white/10 text-slate-100 hover:bg-white/18'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5" />
                {props.autoReadChat ? 'Read Chat: ON' : 'Read Chat: OFF'}
              </button>
            </div>
            {props.micError && <p className="text-[11px] text-rose-400">{props.micError}</p>}
            {props.micOn && (
              <label className="block space-y-0.5">
                <div className="flex justify-between text-[10px] text-slate-300">
                  <span>Mic Sensitivity</span>
                  <span className="font-mono tabular-nums">{props.micSensitivity.toFixed(1)}x</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={3.5}
                  step={0.1}
                  value={props.micSensitivity}
                  onChange={(e) => props.onChangeMicSensitivity(Number(e.target.value))}
                  className="studio-slider"
                />
              </label>
            )}

            {/* Speech Priority Mode Button Bar */}
            <div className="space-y-1.5 pt-2 border-t border-white/10">
              <div className="text-[11px] font-semibold text-white">Voice Readout Priority</div>
              <div className="grid grid-cols-4 gap-1">
                {PRIORITY_MODES.map((m) => (
                  <button
                    key={m.value}
                    onClick={() => props.onChangePriorityMode(m.value)}
                    title={m.hint}
                    className={`py-1.5 px-1 rounded text-[10px] font-medium cursor-pointer transition-colors ${
                      props.priorityMode === m.value
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'bg-white/8 text-slate-300 hover:bg-white/16'
                    }`}
                  >
                    {m.shortLabel}
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-slate-400">
                {PRIORITY_MODES.find((m) => m.value === props.priorityMode)?.hint}
              </p>
            </div>

            {/* Quick Engagement Emote Row */}
            <div className="grid grid-cols-4 gap-1 pt-2 border-t border-white/10">
              <button
                onClick={() => props.onTriggerCta('like', undefined, supporterPlatform)}
                className="flex flex-col items-center py-1.5 rounded bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/30 text-[10px] text-sky-200 cursor-pointer"
              >
                <ThumbsUp className="w-3.5 h-3.5 mb-0.5" /> Like (L)
              </button>
              <button
                onClick={() => props.onTriggerCta('subscribe', undefined, supporterPlatform)}
                className="flex flex-col items-center py-1.5 rounded bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/30 text-[10px] text-rose-200 cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5 mb-0.5" /> Sub (U)
              </button>
              <button
                onClick={() => props.onTriggerCta('follow', undefined, supporterPlatform)}
                className="flex flex-col items-center py-1.5 rounded bg-violet-500/20 hover:bg-violet-500/35 border border-violet-400/30 text-[10px] text-violet-200 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5 mb-0.5" /> Follow (O)
              </button>
              <button
                onClick={() => props.onTriggerCta('cheer', undefined, supporterPlatform)}
                className="flex flex-col items-center py-1.5 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/30 text-[10px] text-amber-200 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 mb-0.5" /> Cheer (K)
              </button>
            </div>

            {/* Held Mood Sliders */}
            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="text-[11px] font-semibold text-white">Held Mood Sliders (Keys 1–6)</div>
              {[
                { label: 'Happiness', key: 'happiness' as const },
                { label: 'Anger', key: 'anger' as const },
                { label: 'Sadness', key: 'sadness' as const },
                { label: 'Surprise', key: 'surprise' as const },
              ].map(({ label, key }) => (
                <label key={key} className="block space-y-1">
                  <div className="flex justify-between text-[11px] text-slate-300">
                    <span>{label}</span>
                    <span className="font-mono tabular-nums text-white">{character.mood[key]}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={character.mood[key]}
                    onChange={(e) => props.onUpdateMood({ [key]: Number(e.target.value) })}
                    className="studio-slider"
                  />
                </label>
              ))}
              <div className="grid grid-cols-3 gap-1">
                {[
                  { label: '1 Neutral', m: { happiness: 0, anger: 0, sadness: 0, surprise: 0 } },
                  { label: '2 Happy', m: { happiness: 92, anger: 0, sadness: 0, surprise: 0 } },
                  { label: '3 Angry', m: { happiness: 0, anger: 90, sadness: 0, surprise: 0 } },
                  { label: '4 Sad', m: { happiness: 0, anger: 0, sadness: 88, surprise: 0 } },
                  { label: '5 Shock', m: { happiness: 10, anger: 0, sadness: 0, surprise: 95 } },
                  { label: '6 Smug', m: { happiness: 58, anger: 22, sadness: 0, surprise: 0 } },
                ].map((p) => (
                  <button
                    key={p.label}
                    onClick={() => props.onUpdateMood(p.m)}
                    className="py-1 rounded bg-white/8 hover:bg-white/18 text-[10px] text-slate-200 cursor-pointer"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Appear / Disappear Characters (Hotkeys) */}
            <div className="space-y-1.5 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-white">
                  Appear / Hide Characters (C = Active)
                </span>
                <button
                  type="button"
                  onClick={props.onShowAllCharacters}
                  className="text-[10px] text-amber-400 hover:text-amber-300 cursor-pointer"
                >
                  Show All (Shift+A)
                </button>
              </div>
              <div className="grid grid-cols-1 gap-1">
                {props.characters.map((c, idx) => {
                  const hk = getCharacterToggleHotkey(c, idx);
                  const voiceOn = c.voice.enabled !== false;
                  return (
                    <div key={c.id} className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => props.onToggleCharacterOnStage(c.id)}
                        className={`flex-1 min-w-0 flex items-center justify-between gap-1.5 px-2 py-1.5 rounded text-[10px] border cursor-pointer transition-colors ${
                          c.onStage
                            ? 'bg-emerald-600/25 border-emerald-400/45 text-emerald-100 hover:bg-emerald-600/35'
                            : 'bg-white/[0.04] border-white/10 text-slate-400 hover:bg-white/10'
                        }`}
                      >
                        <span className="flex items-center gap-1 min-w-0 truncate">
                          {c.onStage ? (
                            <Eye className="w-3 h-3 shrink-0 text-emerald-300" />
                          ) : (
                            <EyeOff className="w-3 h-3 shrink-0 text-slate-500" />
                          )}
                          <span className="truncate font-medium">{c.name}</span>
                        </span>
                        {hk && (
                          <kbd className="px-1 py-0.5 rounded bg-black/45 border border-white/15 font-mono text-[9px] text-amber-300 shrink-0">
                            {hk}
                          </kbd>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => props.onToggleCharacterVoice(c.id)}
                        title={
                          voiceOn
                            ? `Voice ON for ${c.name} — click to mute (skips TTS)`
                            : `Voice OFF for ${c.name} — click to unmute`
                        }
                        aria-label={voiceOn ? `Turn voice OFF for ${c.name}` : `Turn voice ON for ${c.name}`}
                        className={`flex items-center gap-1 px-2 py-1.5 rounded text-[10px] font-medium border shrink-0 cursor-pointer transition-colors ${
                          voiceOn
                            ? 'bg-white/[0.06] border-white/15 text-emerald-300 hover:bg-white/12'
                            : 'bg-rose-500/20 border-rose-400/40 text-rose-300 hover:bg-rose-500/30'
                        }`}
                      >
                        {voiceOn ? (
                          <Volume2 className="w-3 h-3" />
                        ) : (
                          <VolumeX className="w-3 h-3" />
                        )}
                        {voiceOn ? 'On' : 'Off'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Gestures */}
            <div className="space-y-1.5 pt-2 border-t border-white/10">
              <div className="text-[11px] font-semibold text-white">Hand & Body Gestures</div>
              <div className="grid grid-cols-2 gap-1">
                {[
                  { action: 'wave' as const, label: 'Wave Right (Q)' },
                  { action: 'waveLeft' as const, label: 'Wave Left (Z)' },
                  { action: 'peace' as const, label: 'Peace Pose (X)' },
                  { action: 'bow' as const, label: 'Polite Bow (B)' },
                  { action: 'cheer' as const, label: 'Cheer (T)' },
                  { action: 'nod' as const, label: 'Nod (F)' },
                  { action: 'jump' as const, label: 'Jump (E)' },
                  { action: 'spin' as const, label: 'Spin (R)' },
                ].map((g) => (
                  <button
                    key={g.action}
                    onClick={() => props.onTriggerAction(g.action)}
                    className="py-1.5 px-2 rounded bg-white/8 hover:bg-white/18 text-[10px] text-slate-100 whitespace-nowrap cursor-pointer"
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Camera Views */}
            <div className="space-y-1.5 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-white">Camera Preset</span>
                <button
                  onClick={props.onResetPositions}
                  className="flex items-center gap-1 text-[10px] text-amber-400 hover:text-amber-300 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> Reset
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {(['front', 'closeup', 'wide', 'side'] as CameraPreset[]).map((p) => (
                  <button
                    key={p}
                    onClick={() => props.onChangeCameraPreset(p)}
                    className={`py-1 rounded text-[10px] capitalize cursor-pointer ${
                      props.cameraPreset === p
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'bg-white/8 text-slate-200 hover:bg-white/15'
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {/* 2. WELCOME / ENGAGE TAB (Like / Sub / Follow + Platform Name!) */}
        {tab === 'engage' && (
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-white">Welcome Likes & Subscribers</div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={props.onToggleCalloutsEnabled}
                  title="Show transparent chat & welcome notes floating up like emotes (also in OBS)"
                  className={`px-2 py-1 rounded-md text-[10px] font-semibold cursor-pointer ${
                    props.calloutsEnabled ? 'bg-sky-500 text-slate-950' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  Callouts: {props.calloutsEnabled ? 'ON' : 'OFF'}
                </button>
                <button
                  onClick={props.onToggleWelcomeEnabled}
                  className={`px-2 py-1 rounded-md text-[10px] font-semibold cursor-pointer ${
                    props.welcomeEnabled ? 'bg-emerald-500 text-slate-950' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  Welcome: {props.welcomeEnabled ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
            <p className="text-[11px] text-slate-400 leading-snug">
              Enter the viewer’s name and platform—{character.name} welcomes them aloud with the platform name and flows glowing 3D emotes!
            </p>

            <input
              value={supporterName}
              onChange={(e) => setSupporterName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && supporterName.trim()) {
                  e.preventDefault();
                  triggerShoutout('subscribe');
                }
              }}
              placeholder="Viewer name (e.g. Alex)"
              className="w-full rounded-lg bg-black/45 border border-white/15 px-3 py-2 text-xs text-white placeholder-slate-400 outline-none focus:border-amber-400"
            />

            <div className="space-y-1">
              <div className="text-[10px] text-slate-300">Platform Name</div>
              <div className="grid grid-cols-3 gap-1">
                {STREAM_PLATFORMS.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => setSupporterPlatform(p.value)}
                    className={`py-1.5 rounded text-[10px] font-medium cursor-pointer ${
                      supporterPlatform === p.value
                        ? 'bg-amber-500 text-slate-950 font-semibold'
                        : 'bg-white/8 text-slate-300 hover:bg-white/15'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              {supporterPlatform === 'live' && (
                <p className="text-[10px] text-amber-200/80">
                  Live Stream applies to any selected character ({character.name}).
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => triggerShoutout('like')}
                className="flex items-center justify-center gap-1.5 py-2 rounded-lg bg-sky-500/25 hover:bg-sky-500/40 border border-sky-400/40 text-xs font-medium text-sky-100 cursor-pointer"
              >
                <ThumbsUp className="w-3.5 h-3.5" /> Welcome Like
              </button>
              <button
                onClick={() => triggerShoutout('subscribe')}
                className="flex items-center justify-center gap-1.5 py-2 rounded-lg bg-rose-500/25 hover:bg-rose-500/40 border border-rose-400/40 text-xs font-medium text-rose-100 cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5" /> Welcome Sub
              </button>
              <button
                onClick={() => triggerShoutout('follow')}
                className="flex items-center justify-center gap-1.5 py-2 rounded-lg bg-violet-500/25 hover:bg-violet-500/40 border border-violet-400/40 text-xs font-medium text-violet-100 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" /> Welcome Follow
              </button>
              <button
                onClick={() => triggerShoutout('cheer')}
                className="flex items-center justify-center gap-1.5 py-2 rounded-lg bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/40 text-xs font-medium text-amber-100 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" /> Cheer Burst
              </button>
            </div>

            <button
              onClick={() => triggerShoutout('heart')}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-pink-500/20 hover:bg-pink-500/35 border border-pink-400/35 text-xs font-medium text-pink-100 cursor-pointer"
            >
              <Heart className="w-3.5 h-3.5" /> Send Heart Shower
            </button>

            {recentShoutouts.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-white/10">
                <div className="text-[11px] font-semibold text-white">Recent Welcomes</div>
                <div className="space-y-1">
                  {recentShoutouts.map((s) => (
                    <div key={s.id} className="flex items-center justify-between px-2.5 py-1.5 rounded bg-white/5 text-[11px]">
                      <span className="text-slate-100 truncate">
                        {s.name}{' '}
                        <span className="text-amber-300 capitalize">({s.emote})</span>{' '}
                        <span className="text-slate-400 text-[10px]">on {platformLabel(s.platform)}</span>
                      </span>
                      <button
                        onClick={() => props.onTriggerCta(s.emote, s.name, s.platform)}
                        className="text-[10px] text-amber-300 hover:text-amber-200 ml-2 shrink-0 cursor-pointer"
                      >
                        Replay
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Emote ASMR Master Controls (always plays even when character voice is muted) */}
            <div className="space-y-2 pt-2.5 border-t border-white/10">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-white">Emote ASMR Sounds</div>
                  <div className="text-[10px] text-slate-400 leading-snug">
                    Always plays on Like / Sub / Follow / Cheer / Heart—even if character voice is muted.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={props.onToggleEmoteAsmrEnabled}
                  className={`px-2 py-1 rounded text-[10px] font-semibold shrink-0 cursor-pointer ${
                    props.emoteAsmrEnabled ? 'bg-sky-500 text-slate-950' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  {props.emoteAsmrEnabled ? 'ON' : 'OFF'}
                </button>
              </div>
              <div className="flex items-center gap-2 text-[10px] text-slate-300">
                <span>Volume</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={props.emoteAsmrVolume}
                  onChange={(e) => props.onChangeEmoteAsmrVolume(Number(e.target.value))}
                  className="studio-slider flex-1"
                />
                <span className="font-mono tabular-nums text-white w-8 text-right">
                  {Math.round(props.emoteAsmrVolume * 100)}%
                </span>
              </div>
            </div>

            {/* Custom Emote Design Studio (keeps defaults intact) */}
            {(() => {
              const emoteList: { id: EmoteType; label: string }[] = [
                { id: 'like', label: 'Like' },
                { id: 'subscribe', label: 'Sub' },
                { id: 'follow', label: 'Follow' },
                { id: 'cheer', label: 'Cheer' },
                { id: 'heart', label: 'Heart' },
              ];
              const cfg = props.emoteConfigs[designEmote] ?? {};
              const activeAsmr = cfg.asmrPreset ?? DEFAULT_EMOTE_ASMR[designEmote];

              return (
                <div className="space-y-2.5 p-2.5 rounded-xl bg-black/35 border border-white/10">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-white">
                      Emote Design & Custom Text
                    </span>
                    <button
                      type="button"
                      onClick={() => props.onUpdateEmoteConfig(designEmote, null)}
                      className="flex items-center gap-1 text-[10px] text-slate-400 hover:text-amber-300 cursor-pointer"
                      title="Reset this emote back to default design"
                    >
                      <RotateCcw className="w-3 h-3" /> Default
                    </button>
                  </div>

                  <div className="grid grid-cols-5 gap-1">
                    {emoteList.map((e) => (
                      <button
                        key={e.id}
                        type="button"
                        onClick={() => {
                          setDesignEmote(e.id);
                          setEmoteUploadError(null);
                        }}
                        className={`py-1 rounded text-[10px] font-medium cursor-pointer ${
                          designEmote === e.id
                            ? 'bg-amber-500 text-slate-950 font-semibold'
                            : 'bg-white/8 text-slate-300 hover:bg-white/16'
                        }`}
                      >
                        {e.label}
                      </button>
                    ))}
                  </div>

                  {/* Custom Image Upload + Preview */}
                  <div className="flex items-center gap-2">
                    <div className="w-11 h-11 rounded-lg bg-white/5 border border-white/15 flex items-center justify-center overflow-hidden shrink-0">
                      {cfg.customImageDataUrl ? (
                        <img
                          src={cfg.customImageDataUrl}
                          alt={`Custom ${designEmote} emote`}
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <span className="text-[9px] text-slate-400 text-center leading-tight px-1">
                          Default
                        </span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-white/12 hover:bg-white/22 text-[10px] font-medium text-white cursor-pointer">
                        <Upload className="w-3 h-3" />
                        Upload Custom Emote Image
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file) return;
                            setEmoteUploadError(null);
                            void readImageAsResizedPng(file, 192)
                              .then((dataUrl) => {
                                props.onUpdateEmoteConfig(designEmote, {
                                  customImageDataUrl: dataUrl,
                                });
                              })
                              .catch((err: unknown) => {
                                setEmoteUploadError(
                                  err instanceof Error ? err.message : 'Image upload failed.'
                                );
                              });
                          }}
                        />
                      </label>
                      {cfg.customImageDataUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            props.onUpdateEmoteConfig(designEmote, {
                              customImageDataUrl: undefined,
                            })
                          }
                          className="block text-[10px] text-slate-400 hover:text-rose-300 cursor-pointer"
                        >
                          Remove image (keep default)
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Short Label + Custom Viewer Text */}
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <label className="text-[10px] text-slate-300 shrink-0 w-16">Badge Text</label>
                      <input
                        value={cfg.label ?? ''}
                        maxLength={12}
                        onChange={(e) =>
                          props.onUpdateEmoteConfig(designEmote, { label: e.target.value })
                        }
                        placeholder={DEFAULT_EMOTE_LABELS[designEmote]}
                        className="flex-1 rounded bg-black/50 border border-white/15 px-2 py-1 text-[11px] text-white outline-none focus:border-amber-400"
                      />
                    </div>
                    <div className="space-y-0.5">
                      <label className="text-[10px] text-slate-300">
                        Viewer Callout Writing{' '}
                        <span className="text-slate-500">({`{name}`}, {`{platform}`})</span>
                      </label>
                      <input
                        value={cfg.viewerMessage ?? ''}
                        maxLength={90}
                        onChange={(e) =>
                          props.onUpdateEmoteConfig(designEmote, { viewerMessage: e.target.value })
                        }
                        placeholder={DEFAULT_EMOTE_VIEWER_TEXT[designEmote]}
                        className="w-full rounded bg-black/50 border border-white/15 px-2 py-1.5 text-[11px] text-white outline-none focus:border-amber-400"
                      />
                    </div>
                    <div className="space-y-0.5">
                      <label className="text-[10px] text-slate-300">
                        Spoken Shoutout (when Voice is ON)
                      </label>
                      <input
                        value={cfg.spokenLine ?? ''}
                        maxLength={140}
                        onChange={(e) =>
                          props.onUpdateEmoteConfig(designEmote, { spokenLine: e.target.value })
                        }
                        placeholder="Leave blank for default shoutout"
                        className="w-full rounded bg-black/50 border border-white/15 px-2 py-1.5 text-[11px] text-white outline-none focus:border-amber-400"
                      />
                    </div>
                  </div>

                  {/* Per-Emote ASMR Sound */}
                  <div className="space-y-1.5 pt-1.5 border-t border-white/10">
                    <div className="text-[10px] font-medium text-slate-200">
                      ASMR Sound for <span className="capitalize text-amber-300">{designEmote}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={activeAsmr}
                        onChange={(e) => {
                          const preset = e.target.value as AsmrSoundPreset;
                          props.onUpdateEmoteConfig(designEmote, { asmrPreset: preset });
                          if (preset !== 'none' && (preset !== 'custom' || cfg.customAsmrDataUrl)) {
                            asmrEngine.playPreset(preset, props.emoteAsmrVolume, cfg.customAsmrDataUrl);
                          }
                        }}
                        className="flex-1 min-w-0 rounded bg-black/50 border border-white/15 px-2 py-1 text-[10px] text-white outline-none focus:border-amber-400"
                      >
                        {ASMR_SOUND_PRESETS.map((p) => (
                          <option key={p.value} value={p.value}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          asmrEngine.playPreset(activeAsmr, props.emoteAsmrVolume, cfg.customAsmrDataUrl)
                        }
                        className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                        title="Preview emote ASMR sound"
                      >
                        <Play className="w-3 h-3" />
                      </button>
                      <label
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-[10px] text-slate-200 cursor-pointer shrink-0"
                        title="Upload custom short ASMR audio clip"
                      >
                        <Upload className="w-3 h-3" />
                        <input
                          type="file"
                          accept="audio/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file) return;
                            setEmoteUploadError(null);
                            void readAudioFileAsDataUrl(file)
                              .then((dataUrl) => {
                                props.onUpdateEmoteConfig(designEmote, {
                                  asmrPreset: 'custom',
                                  customAsmrDataUrl: dataUrl,
                                  customAsmrName: file.name.slice(0, 32),
                                });
                                asmrEngine.playPreset('custom', props.emoteAsmrVolume, dataUrl);
                              })
                              .catch((err: unknown) => {
                                setEmoteUploadError(
                                  err instanceof Error ? err.message : 'Audio upload failed.'
                                );
                              });
                          }}
                        />
                      </label>
                    </div>
                    {cfg.customAsmrName && (
                      <div className="text-[9px] text-emerald-300 truncate">
                        Uploaded audio: {cfg.customAsmrName}
                      </div>
                    )}
                    {emoteUploadError && (
                      <p className="text-[10px] text-rose-400">{emoteUploadError}</p>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* 4. STORY / MIC REPLY / CHAT REPLY TAB */}
        {tab === 'speak' && (
          <div className="space-y-3.5">
            {/* Priority Mode Selector */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">Priority Queue Mode</span>
                {props.queueCount > 0 && (
                  <button
                    onClick={props.onClearSpeechQueue}
                    className="flex items-center gap-1 text-[10px] text-slate-400 hover:text-rose-300 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" /> Clear ({props.queueCount})
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {PRIORITY_MODES.map((m) => (
                  <button
                    key={m.value}
                    onClick={() => props.onChangePriorityMode(m.value)}
                    className={`py-1.5 px-2 rounded-md text-[11px] font-medium border text-left cursor-pointer ${
                      props.priorityMode === m.value
                        ? 'bg-amber-500/20 border-amber-400 text-white'
                        : 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <div className="font-semibold text-[11px]">{m.label}</div>
                    <div className="text-[9px] text-slate-400 truncate">{m.hint}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Read Out Story */}
            <div className="space-y-1.5 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">Read Out Story</span>
                <button
                  onClick={() => setStoryText(SAMPLE_STORY)}
                  className="text-[10px] text-amber-400 hover:text-amber-300 cursor-pointer"
                >
                  Load sample
                </button>
              </div>
              <textarea
                value={storyText}
                onChange={(e) => setStoryText(e.target.value)}
                rows={4}
                placeholder="Paste a story or script here—reads sentence-by-sentence in character voice..."
                className="w-full rounded-lg bg-black/45 border border-white/15 px-2.5 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-amber-400 resize-none"
              />
              <button
                disabled={!storyText.trim()}
                onClick={() => props.onReadStory(storyText)}
                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-xs font-semibold text-slate-950 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" /> Read Out Story as {character.name}
              </button>
            </div>

            {/* What I Said on Mic -> Character Voice */}
            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">Mic → Character Voice</span>
                <label className="flex items-center gap-1 text-[10px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={props.micReplyAutoSpeak}
                    onChange={props.onToggleMicReplyAutoSpeak}
                    className="accent-amber-500"
                  />
                  Auto-say
                </label>
              </div>
              <button
                onClick={props.onToggleMicReply}
                className={`w-full flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  props.micReplyActive
                    ? 'bg-rose-600 hover:bg-rose-500 text-white'
                    : 'bg-white/12 hover:bg-white/20 text-white'
                }`}
              >
                {props.micReplyActive ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                {props.micReplyActive ? 'Listening… Stop Mic Capture' : 'Capture What I Say on Mic'}
              </button>
              {props.micReplyTranscript && (
                <div className="p-2 rounded-lg bg-black/40 border border-white/10 space-y-1.5">
                  <p className="text-[11px] text-slate-200 italic">“{props.micReplyTranscript}”</p>
                  <button
                    onClick={() => props.onSpeakMicTranscript(props.micReplyTranscript)}
                    className="w-full py-1 rounded bg-amber-500/85 hover:bg-amber-400 text-[11px] font-semibold text-slate-950 cursor-pointer"
                  >
                    Speak in {character.name}’s Voice
                  </button>
                </div>
              )}
              {props.micReplyError && <p className="text-[11px] text-rose-400">{props.micReplyError}</p>}
            </div>

            {/* Write Reply in Character Voice / Chat */}
            <div className="space-y-1.5 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">Reply in Character Voice</span>
                {replyTarget && (
                  <button
                    onClick={() => setReplyTarget(null)}
                    className="text-[10px] text-amber-300 hover:text-amber-200 cursor-pointer"
                  >
                    Replying to {replyTarget} ×
                  </button>
                )}
              </div>
              <textarea
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                rows={2}
                placeholder="Write a reply for your character to speak or post to chat..."
                className="w-full rounded-lg bg-black/45 border border-white/15 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-amber-400 resize-none"
              />
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  disabled={!replyText.trim()}
                  onClick={() => {
                    props.onReplyInCharacter(replyText.trim(), replyTarget, false);
                    setReplyText('');
                  }}
                  className="py-1.5 rounded bg-white/12 hover:bg-white/22 disabled:opacity-50 text-[11px] font-medium text-white cursor-pointer"
                >
                  Say in Voice
                </button>
                <button
                  disabled={!replyText.trim()}
                  onClick={() => {
                    props.onReplyInCharacter(replyText.trim(), replyTarget, true);
                    setReplyText('');
                  }}
                  className="py-1.5 rounded bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-[11px] font-semibold text-slate-950 cursor-pointer"
                >
                  Say & Post Chat
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 5. CHAT TAB (Readout Toggle + YT/Twitch/Kick + Export Chat + Per-Message Welcome/Reply) */}
        {tab === 'chat' && (
          <div className="space-y-3">
            {/* Big Clear Readout Chats ON/OFF Button */}
            <div className="flex items-center gap-2">
              <button
                onClick={props.onToggleAutoReadChat}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  props.autoReadChat
                    ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                    : 'bg-white/10 hover:bg-white/18 text-white'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5" />
                Readout Chats: {props.autoReadChat ? 'ON' : 'OFF'}
              </button>
              <label className="flex items-center gap-1 text-[11px] text-slate-300 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={props.readAuthorName}
                  onChange={props.onToggleReadAuthorName}
                  className="accent-amber-500"
                />
                Say name
              </label>
            </div>
            <button
              type="button"
              onClick={props.onToggleCalloutsEnabled}
              className={`w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                props.calloutsEnabled
                  ? 'bg-sky-500/20 border-sky-400/50 text-sky-200 hover:bg-sky-500/30'
                  : 'bg-white/[0.04] border-white/15 text-slate-400 hover:bg-white/10'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Flowing Transparent Callouts (App & OBS): {props.calloutsEnabled ? 'ON' : 'OFF'}
            </button>

            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px]">
                <span className="font-semibold text-white">Twitch Chat</span>
                <span className="text-slate-400 truncate max-w-[160px]">{props.twitchNote || props.twitchStatus}</span>
              </div>
              <div className="flex gap-1.5">
                <input
                  value={props.twitchChannel}
                  onChange={(e) => props.onChangeTwitchChannel(e.target.value)}
                  placeholder="Channel name"
                  className="flex-1 rounded bg-black/45 border border-white/15 px-2 py-1 text-xs text-white outline-none"
                />
                <button
                  onClick={props.onToggleTwitch}
                  className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                    props.twitchStatus === 'connected' ? 'bg-rose-600 text-white' : 'bg-amber-500 text-slate-950'
                  }`}
                >
                  {props.twitchStatus === 'connected' ? 'Stop' : 'Join'}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px]">
                <span className="font-semibold text-white">YouTube Live</span>
                {props.youtubeStatusNote && (
                  <span className="text-slate-400 truncate max-w-[160px]">{props.youtubeStatusNote}</span>
                )}
              </div>
              <div className="flex gap-1.5">
                <input
                  value={props.youtubeInput}
                  onChange={(e) => props.onChangeYoutubeInput(e.target.value)}
                  placeholder="Live URL or ID"
                  className="flex-1 rounded bg-black/45 border border-white/15 px-2 py-1 text-xs text-white outline-none"
                />
                <button
                  onClick={props.onToggleYouTube}
                  className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                    props.youtubeConnected ? 'bg-rose-600 text-white' : 'bg-white/12 text-white'
                  }`}
                >
                  {props.youtubeConnected ? 'Stop' : 'Poll'}
                </button>
              </div>
            </div>

            {/* Export Chat Buttons */}
            <div className="flex items-center gap-1.5 pt-1 border-t border-white/10">
              <span className="text-[11px] text-slate-300 font-medium mr-auto">Export Chat</span>
              {(['txt', 'csv', 'json'] as const).map((fmt) => (
                <button
                  key={fmt}
                  disabled={props.chatMessages.length === 0}
                  onClick={() => exportChatMessages(props.chatMessages, fmt, exportChannelName)}
                  className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 disabled:opacity-40 text-[10px] font-mono uppercase text-white cursor-pointer"
                >
                  .{fmt}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!manualText.trim()) return;
                props.onAddManualChat(manualAuthor.trim() || 'Viewer', manualText.trim(), manualPlatform);
                setManualText('');
              }}
              className="space-y-1"
            >
              <div className="flex gap-1">
                <select
                  value={manualPlatform}
                  onChange={(e) => setManualPlatform(e.target.value as ChatMessage['platform'])}
                  className="rounded bg-black/45 border border-white/15 px-1 py-1 text-[10px] text-white outline-none"
                >
                  <option value="local">Local</option>
                  <option value="youtube">YT</option>
                  <option value="twitch">Twitch</option>
                  <option value="kick">Kick</option>
                </select>
                <input
                  value={manualAuthor}
                  onChange={(e) => setManualAuthor(e.target.value)}
                  className="w-20 rounded bg-black/45 border border-white/15 px-1.5 py-1 text-[11px] text-white outline-none"
                />
                <input
                  value={manualText}
                  onChange={(e) => setManualText(e.target.value)}
                  placeholder="Write chat message..."
                  className="flex-1 rounded bg-black/45 border border-white/15 px-2 py-1 text-xs text-white outline-none"
                />
                <button type="submit" className="p-1.5 rounded bg-amber-500 text-slate-950 cursor-pointer" aria-label="Send message">
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-300">Feed ({props.chatMessages.length})</span>
                <button onClick={props.onClearChat} className="text-slate-400 hover:text-white cursor-pointer">Clear</button>
              </div>
              <div className="h-48 overflow-y-auto studio-scroll space-y-1.5 rounded-lg bg-black/30 border border-white/8 p-2">
                {props.chatMessages.length === 0 ? (
                  <p className="text-[11px] text-slate-400 text-center py-6">No messages yet.</p>
                ) : (
                  props.chatMessages.map((m) => {
                    const plat: StreamPlatform =
                      m.platform === 'youtube'
                        ? 'youtube'
                        : m.platform === 'twitch'
                          ? 'twitch'
                          : m.platform === 'kick'
                            ? 'kick'
                            : 'live';
                    return (
                      <div key={m.id} className="flex items-start justify-between gap-1.5 p-1.5 rounded bg-white/5 text-[11px]">
                        <div className="min-w-0">
                          <span className="font-mono text-[9px] text-amber-400 uppercase mr-1">{m.platform}</span>
                          <span className={`font-semibold mr-1 ${m.isReply ? 'text-emerald-300' : 'text-white'}`}>
                            {m.author}:
                          </span>
                          <span className="text-slate-200 break-words">{m.text}</span>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            onClick={() => triggerShoutout('like', m.author, plat)}
                            className="p-1 rounded hover:bg-sky-500/30 text-sky-300 cursor-pointer"
                            title={`Welcome like from ${m.author} on ${platformLabel(plat)}`}
                          >
                            <ThumbsUp className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => triggerShoutout('subscribe', m.author, plat)}
                            className="p-1 rounded hover:bg-rose-500/30 text-rose-300 cursor-pointer"
                            title={`Welcome subscribe from ${m.author} on ${platformLabel(plat)}`}
                          >
                            <Bell className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => {
                              setReplyTarget(m.author);
                              props.onChangeTab('speak');
                            }}
                            className="p-1 rounded hover:bg-amber-500/30 text-amber-300 cursor-pointer"
                            title={`Reply to ${m.author} in character voice`}
                          >
                            <Reply className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() =>
                              props.onSpeakText(
                                character.id,
                                props.readAuthorName ? `${m.author} says: ${m.text}` : m.text,
                                'chat'
                              )
                            }
                            className="p-1 rounded hover:bg-white/15 text-slate-300 cursor-pointer"
                            aria-label={`Read ${m.author}`}
                          >
                            <Volume2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {/* 6. EXPORT & RECORD TAB */}
        {tab === 'export' && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-white">Stage Background</div>
              <div className="grid grid-cols-2 gap-1.5">
                {STAGE_THEMES.map((t) => (
                  <button
                    key={t.value}
                    onClick={() => props.onChangeTheme(t.value)}
                    className={`p-2 rounded-lg text-left border text-[11px] cursor-pointer ${
                      props.stageTheme === t.value
                        ? 'bg-amber-500/20 border-amber-400 text-white font-medium'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-white">
                  Live Streaming Studio URL (Follows Background)
                </span>
                <button
                  type="button"
                  disabled={urlChecking}
                  onClick={() => void handleVerifyObsUrl()}
                  className="text-[10px] font-medium text-amber-400 hover:text-amber-300 disabled:opacity-50 cursor-pointer"
                >
                  {urlChecking ? 'Checking…' : 'Check URL'}
                </button>
              </div>
              <div className="flex items-center gap-1.5 p-2 rounded bg-black/45 border border-white/10">
                <code className="flex-1 text-[10px] font-mono text-amber-300 truncate">{props.obsUrl}</code>
                <button
                  onClick={handleCopyObs}
                  className="p-1 rounded bg-white/12 hover:bg-white/22 text-white cursor-pointer"
                  aria-label="Copy Streaming Studio URL"
                >
                  {copiedObs ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
              <p className="text-[10px] text-slate-400 leading-snug">
                One permanent URL for OBS / Streamlabs Browser Source (1920×1080). Changing Stage Background above updates OBS live—no need to change the URL. All app audio transmits to OBS automatically.
              </p>
              {urlCheckResult && (
                <p
                  className={`text-[10px] leading-snug ${
                    urlCheckResult.ok ? 'text-emerald-300' : 'text-amber-300'
                  }`}
                >
                  {urlCheckResult.msg}
                </p>
              )}
            </div>

            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="text-[11px] font-semibold text-white">Record & Snapshot</div>
              <div className="flex items-center justify-between text-[11px] text-slate-300">
                <label className="flex items-center gap-1.5">
                  <span>FPS</span>
                  <select
                    value={props.recordFps}
                    onChange={(e) => props.onChangeRecordFps(Number(e.target.value))}
                    className="rounded bg-black/45 border border-white/15 px-1.5 py-0.5 text-xs text-white"
                  >
                    <option value={30}>30</option>
                    <option value={60}>60</option>
                  </select>
                </label>
                <label className="flex items-center gap-1 cursor-pointer">
                  <input type="checkbox" checked={props.includeMicInRecording} onChange={props.onToggleIncludeMic} className="accent-amber-500" />
                  Include Mic
                </label>
              </div>
              <button
                onClick={props.onToggleRecord}
                className={`w-full flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-semibold cursor-pointer ${
                  props.isRecording ? 'bg-rose-600 text-white' : 'bg-amber-500 text-slate-950'
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                {props.isRecording ? `Stop & Save (${props.recordSeconds}s)` : 'Record Video (.webm)'}
              </button>
              <button
                onClick={props.onSnapshot}
                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-md bg-white/12 hover:bg-white/20 text-xs text-white cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                Save PNG Snapshot
              </button>
            </div>
          </div>
        )}
      </div>
    </FloatingPanel>
  );
}
