import React, { useState } from 'react';
import {
  Camera,
  CameraOff,
  Mic,
  MicOff,
  Play,
  Square,
  Trash2,
  RefreshCw,
  Volume2,
  Copy,
  Check,
  Video,
  Image as ImageIcon,
  Wand2,
  Cpu,
  Send,
  X,
} from 'lucide-react';
import type {
  CameraPreset,
  CharacterAppearance,
  ChatMessage,
  DockTab,
  ExpressionAction,
  MoodState,
  StageTheme,
  VoiceConfig,
  VTuberCharacter,
} from '../types/vtuber';
import {
  BACK_ACCESSORIES,
  BODY_BUILDS,
  EYE_COLORS,
  EYE_STYLES,
  HAIR_COLORS,
  HAIR_STYLES,
  HAND_PROPS,
  HEAD_ACCESSORIES,
  OUTFIT_COLORS,
  OUTFIT_STYLES,
  SKIN_TONES,
  STAGE_THEMES,
} from '../data/presets';

interface DockDrawerProps {
  activeTab: DockTab;
  onCloseDrawer: () => void;
  characters: VTuberCharacter[];
  activeCharacter: VTuberCharacter;
  onSelectCharacter: (id: string) => void;
  onToggleOnStage: (id: string) => void;
  onDeleteCharacter: (id: string) => void;
  onUpdateMood: (mood: Partial<MoodState>) => void;
  onUpdateAppearance: (patch: Partial<CharacterAppearance>) => void;
  onUpdateProfile: (patch: Partial<Pick<VTuberCharacter, 'name' | 'role' | 'bio'>>) => void;
  onUpdateVoice: (patch: Partial<VoiceConfig>) => void;
  onTriggerAction: (action: ExpressionAction) => void;
  onResetPositions: () => void;
  cameraPreset: CameraPreset;
  onChangeCameraPreset: (p: CameraPreset) => void;
  stageTheme: StageTheme;
  onChangeTheme: (t: StageTheme) => void;
  // Tracking
  webcamOn: boolean;
  webcamError: string | null;
  onToggleWebcam: () => void;
  onCalibrateWebcam: () => void;
  webcamPreviewRef: React.RefObject<HTMLCanvasElement | null>;
  micOn: boolean;
  micError: string | null;
  micSensitivity: number;
  onChangeMicSensitivity: (val: number) => void;
  onToggleMic: () => void;
  // Prompt creation
  onGenerateWithAI: (prompt: string) => Promise<void>;
  onCreateLocally: (prompt: string) => void;
  aiGenerating: boolean;
  aiError: string | null;
  // Speech
  voices: SpeechSynthesisVoice[];
  speakingCharacterId: string | null;
  onSpeakText: (charId: string, text: string) => void;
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
  onAddManualChat: (author: string, text: string) => void;
  onClearChat: () => void;
  // Export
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

function ColorSwatchRow({
  label,
  value,
  swatches,
  onChange,
}: {
  label: string;
  value: string;
  swatches: string[];
  onChange: (hex: string) => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px] text-slate-300">
        <span>{label}</span>
        <span className="font-mono text-[10px] text-slate-400">{value}</span>
      </div>
      <div className="flex items-center gap-1.5 flex-wrap">
        {swatches.map((hex) => (
          <button
            key={hex}
            type="button"
            onClick={() => onChange(hex)}
            className={`w-5 h-5 rounded-full border cursor-pointer transition-transform ${
              value.toLowerCase() === hex.toLowerCase()
                ? 'border-amber-400 scale-110'
                : 'border-white/20 hover:scale-105'
            }`}
            style={{ backgroundColor: hex }}
            aria-label={`${label} ${hex}`}
          />
        ))}
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-5 h-5 rounded cursor-pointer bg-transparent border-0 p-0"
          aria-label={`Custom ${label}`}
        />
      </div>
    </div>
  );
}

export function DockDrawer(props: DockDrawerProps) {
  const { activeTab, activeCharacter } = props;
  const [promptInput, setPromptInput] = useState('');
  const [paragraph, setParagraph] = useState(
    'Hello everyone! Thanks for tuning in to the live stream today. Let me know in chat which character style or stage lighting you want to see next.'
  );
  const [manualAuthor, setManualAuthor] = useState('Viewer');
  const [manualText, setManualText] = useState('');
  const [copiedObs, setCopiedObs] = useState(false);

  const handleCopyObs = () => {
    navigator.clipboard?.writeText(props.obsUrl).catch(() => undefined);
    setCopiedObs(true);
    window.setTimeout(() => setCopiedObs(false), 1800);
  };

  return (
    <div className="w-[min(940px,95vw)] max-h-[38vh] overflow-y-auto studio-scroll rounded-xl bg-[#11151e]/88 border border-white/12 p-4 text-slate-100 shadow-2xl">
      <div className="flex items-center justify-between mb-3 pb-2 border-b border-white/10">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
          <span className="text-white font-semibold capitalize">{activeTab}</span>
          <span aria-hidden="true">·</span>
          <span>Active: {activeCharacter.name}</span>
        </div>
        <button
          onClick={props.onCloseDrawer}
          className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
          aria-label="Collapse panel"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* LIVE TAB */}
      {activeTab === 'live' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Mood Sliders (Held Continuously) */}
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-white">Held Mood Sliders</div>
            {[
              { label: 'Happiness', key: 'happiness' as const },
              { label: 'Anger', key: 'anger' as const },
              { label: 'Sadness', key: 'sadness' as const },
              { label: 'Surprise', key: 'surprise' as const },
            ].map(({ label, key }) => (
              <label key={key} className="block space-y-1">
                <div className="flex justify-between text-[11px] text-slate-300">
                  <span>{label}</span>
                  <span className="font-mono tabular-nums text-white">{activeCharacter.mood[key]}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={activeCharacter.mood[key]}
                  onChange={(e) => props.onUpdateMood({ [key]: Number(e.target.value) })}
                  className="studio-slider"
                />
              </label>
            ))}
            <div className="flex flex-wrap gap-1 pt-1">
              {[
                { label: 'Neutral', mood: { happiness: 0, anger: 0, sadness: 0, surprise: 0 } },
                { label: 'Happy', mood: { happiness: 90, anger: 0, sadness: 0, surprise: 0 } },
                { label: 'Angry', mood: { happiness: 0, anger: 88, sadness: 0, surprise: 0 } },
                { label: 'Sad', mood: { happiness: 0, anger: 0, sadness: 85, surprise: 0 } },
              ].map((p) => (
                <button
                  key={p.label}
                  onClick={() => props.onUpdateMood(p.mood)}
                  className="px-2.5 py-1 rounded-md bg-white/8 hover:bg-white/16 text-[11px] text-slate-200 cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Actions & Camera */}
          <div className="space-y-3">
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-white">Character Animations</div>
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'wave' as const, label: 'Wave (Q)' },
                  { id: 'jump' as const, label: 'Jump (E)' },
                  { id: 'spin' as const, label: 'Spin (R)' },
                  { id: 'nod' as const, label: 'Nod (F)' },
                  { id: 'cheer' as const, label: 'Cheer (T)' },
                  { id: 'none' as const, label: 'Idle' },
                ].map((a) => (
                  <button
                    key={a.id}
                    onClick={() => props.onTriggerAction(a.id)}
                    className="px-2 py-1.5 rounded-md bg-white/8 hover:bg-white/16 text-[11px] text-slate-200 whitespace-nowrap cursor-pointer"
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">Camera Angle</span>
                <button
                  onClick={props.onResetPositions}
                  className="flex items-center gap-1 text-[11px] text-amber-400 hover:text-amber-300 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> Reset Stage
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {(['front', 'closeup', 'wide', 'side'] as CameraPreset[]).map((preset) => (
                  <button
                    key={preset}
                    onClick={() => props.onChangeCameraPreset(preset)}
                    className={`py-1.5 rounded-md text-[11px] capitalize cursor-pointer ${
                      props.cameraPreset === preset
                        ? 'bg-amber-500 text-slate-950 font-medium'
                        : 'bg-white/8 text-slate-300 hover:bg-white/16'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-400">
                Use WASD / Arrow keys to walk, Space to jump, or click stage balls to toss them.
              </p>
            </div>
          </div>

          {/* Webcam & Mic Inputs */}
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-white">Webcam & Audio Inputs</div>
            <div className="flex items-center gap-2">
              <button
                onClick={props.onToggleWebcam}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-medium cursor-pointer ${
                  props.webcamOn
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-white/10 hover:bg-white/18 text-white'
                }`}
              >
                {props.webcamOn ? <Camera className="w-3.5 h-3.5" /> : <CameraOff className="w-3.5 h-3.5" />}
                {props.webcamOn ? 'Stop Cam' : 'Start Cam'}
              </button>
              {props.webcamOn && (
                <button
                  onClick={props.onCalibrateWebcam}
                  className="px-2.5 py-2 rounded-md bg-white/10 hover:bg-white/18 text-xs text-white whitespace-nowrap cursor-pointer"
                >
                  Calibrate
                </button>
              )}
            </div>
            {props.webcamError && <p className="text-[11px] text-rose-400">{props.webcamError}</p>}
            {props.webcamOn && (
              <canvas
                ref={props.webcamPreviewRef}
                width={144}
                height={96}
                className="w-36 h-24 rounded-md border border-white/15 bg-black/50 object-cover"
              />
            )}

            <div className="pt-1 space-y-1.5">
              <button
                onClick={props.onToggleMic}
                className={`w-full flex items-center justify-center gap-1.5 py-2 rounded-md text-xs font-medium cursor-pointer ${
                  props.micOn
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-white/10 hover:bg-white/18 text-white'
                }`}
              >
                {props.micOn ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                {props.micOn ? 'Mic Lip-Sync Active' : 'Enable Mic Lip-Sync'}
              </button>
              {props.micError && <p className="text-[11px] text-rose-400">{props.micError}</p>}
              {props.micOn && (
                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px] text-slate-300">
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
            </div>
          </div>
        </div>
      )}

      {/* CHARACTERS TAB */}
      {activeTab === 'characters' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-white">Create Character from Prompt</div>
            <textarea
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              rows={3}
              placeholder="e.g. Cheerful silver-haired fox streamer wearing a dark navy hoodie, amber headphones, glowing floating orb, holding a microphone"
              className="w-full rounded-lg bg-black/45 border border-white/15 px-3 py-2 text-xs text-white placeholder-slate-400 outline-none focus:border-amber-400 resize-none"
            />
            <div className="flex items-center gap-2 flex-wrap">
              <button
                disabled={props.aiGenerating || promptInput.trim().length < 3}
                onClick={() => props.onGenerateWithAI(promptInput)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-semibold cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
                {props.aiGenerating ? 'Generating...' : 'Generate with AI'}
              </button>
              <button
                disabled={promptInput.trim().length < 2}
                onClick={() => {
                  props.onCreateLocally(promptInput);
                  setPromptInput('');
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/10 hover:bg-white/18 disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
              >
                <Cpu className="w-3.5 h-3.5" />
                Local Quick Build
              </button>
            </div>
            {props.aiError && <p className="text-[11px] text-rose-400">{props.aiError}</p>}
            <p className="text-[11px] text-slate-400">
              AI generation uses your server-configured API key. Local Quick Build works offline right on your machine.
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">Stage Roster</span>
              <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                {props.characters.filter((c) => c.onStage).length} on stage
              </span>
            </div>
            <div className="space-y-1.5 max-h-44 overflow-y-auto studio-scroll pr-1">
              {props.characters.map((c) => {
                const isActive = c.id === activeCharacter.id;
                return (
                  <div
                    key={c.id}
                    className={`flex items-center justify-between gap-2 p-2 rounded-lg border transition-colors ${
                      isActive
                        ? 'bg-amber-500/12 border-amber-400/50'
                        : 'bg-white/5 border-white/8 hover:bg-white/8'
                    }`}
                  >
                    <button
                      onClick={() => props.onSelectCharacter(c.id)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span
                        className="w-6 h-6 rounded-full shrink-0 border border-white/20"
                        style={{ backgroundColor: c.appearance.hairColor }}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-white truncate">{c.name}</div>
                        <div className="text-[10px] text-slate-400 truncate">{c.role}</div>
                      </div>
                    </button>
                    <button
                      onClick={() => props.onToggleOnStage(c.id)}
                      className={`px-2 py-1 rounded text-[10px] font-medium whitespace-nowrap cursor-pointer ${
                        c.onStage
                          ? 'bg-emerald-600/80 text-white'
                          : 'bg-white/10 text-slate-300 hover:bg-white/20'
                      }`}
                    >
                      {c.onStage ? 'On Stage' : 'Add'}
                    </button>
                    {props.characters.length > 1 && (
                      <button
                        onClick={() => props.onDeleteCharacter(c.id)}
                        className="p-1 rounded text-slate-400 hover:text-rose-400 hover:bg-white/10 cursor-pointer"
                        aria-label={`Delete ${c.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* CUSTOMIZE TAB */}
      {activeTab === 'customize' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* Identity & Face */}
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-white">Profile & Face</div>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-[11px] text-slate-300">
                <span>Name</span>
                <input
                  value={activeCharacter.name}
                  onChange={(e) => props.onUpdateProfile({ name: e.target.value })}
                  className="w-full rounded bg-black/45 border border-white/15 px-2 py-1 text-xs text-white outline-none focus:border-amber-400"
                />
              </label>
              <label className="space-y-1 text-[11px] text-slate-300">
                <span>Build</span>
                <select
                  value={activeCharacter.appearance.build}
                  onChange={(e) => props.onUpdateAppearance({ build: e.target.value as CharacterAppearance['build'] })}
                  className="w-full rounded bg-black/45 border border-white/15 px-2 py-1 text-xs text-white outline-none"
                >
                  {BODY_BUILDS.map((b) => (
                    <option key={b.value} value={b.value}>{b.label}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block space-y-1">
              <div className="flex justify-between text-[11px] text-slate-300">
                <span>Height Scale</span>
                <span className="font-mono tabular-nums">{activeCharacter.appearance.heightScale.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.8}
                max={1.2}
                step={0.01}
                value={activeCharacter.appearance.heightScale}
                onChange={(e) => props.onUpdateAppearance({ heightScale: Number(e.target.value) })}
                className="studio-slider"
              />
            </label>
            <ColorSwatchRow
              label="Skin Tone"
              value={activeCharacter.appearance.skinTone}
              swatches={SKIN_TONES}
              onChange={(skinTone) => props.onUpdateAppearance({ skinTone })}
            />
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-[11px] text-slate-300">
                <span>Eye Style</span>
                <select
                  value={activeCharacter.appearance.eyeStyle}
                  onChange={(e) => props.onUpdateAppearance({ eyeStyle: e.target.value as CharacterAppearance['eyeStyle'] })}
                  className="w-full rounded bg-black/45 border border-white/15 px-2 py-1 text-xs text-white outline-none"
                >
                  {EYE_STYLES.map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-[11px] text-slate-300">
                <span>Blush</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={activeCharacter.appearance.blush}
                  onChange={(e) => props.onUpdateAppearance({ blush: Number(e.target.value) })}
                  className="studio-slider mt-2"
                />
              </label>
            </div>
            <ColorSwatchRow
              label="Eye Color"
              value={activeCharacter.appearance.eyeColor}
              swatches={EYE_COLORS}
              onChange={(eyeColor) => props.onUpdateAppearance({ eyeColor })}
            />
          </div>

          {/* Hair & Outfit */}
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-white">Hair & Clothing</div>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-[11px] text-slate-300">
                <span>Hair Style</span>
                <select
                  value={activeCharacter.appearance.hairStyle}
                  onChange={(e) => props.onUpdateAppearance({ hairStyle: e.target.value as CharacterAppearance['hairStyle'] })}
                  className="w-full rounded bg-black/45 border border-white/15 px-2 py-1 text-xs text-white outline-none"
                >
                  {HAIR_STYLES.map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 text-[11px] text-slate-300">
                <span>Outfit</span>
                <select
                  value={activeCharacter.appearance.outfit}
                  onChange={(e) => props.onUpdateAppearance({ outfit: e.target.value as CharacterAppearance['outfit'] })}
                  className="w-full rounded bg-black/45 border border-white/15 px-2 py-1 text-xs text-white outline-none"
                >
                  {OUTFIT_STYLES.map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
              </label>
            </div>
            <ColorSwatchRow
              label="Hair Color"
              value={activeCharacter.appearance.hairColor}
              swatches={HAIR_COLORS}
              onChange={(hairColor) => props.onUpdateAppearance({ hairColor })}
            />
            <ColorSwatchRow
              label="Hair Highlight"
              value={activeCharacter.appearance.hairHighlight}
              swatches={EYE_COLORS}
              onChange={(hairHighlight) => props.onUpdateAppearance({ hairHighlight })}
            />
            <ColorSwatchRow
              label="Outfit Primary"
              value={activeCharacter.appearance.outfitPrimary}
              swatches={OUTFIT_COLORS}
              onChange={(outfitPrimary) => props.onUpdateAppearance({ outfitPrimary })}
            />
            <ColorSwatchRow
              label="Outfit Accent"
              value={activeCharacter.appearance.outfitSecondary}
              swatches={EYE_COLORS}
              onChange={(outfitSecondary) => props.onUpdateAppearance({ outfitSecondary })}
            />
          </div>

          {/* Accessories & Props */}
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-white">Accessories & Props</div>
            <label className="block space-y-1 text-[11px] text-slate-300">
              <span>Head Accessory</span>
              <select
                value={activeCharacter.appearance.headAccessory}
                onChange={(e) =>
                  props.onUpdateAppearance({ headAccessory: e.target.value as CharacterAppearance['headAccessory'] })
                }
                className="w-full rounded bg-black/45 border border-white/15 px-2 py-1.5 text-xs text-white outline-none"
              >
                {HEAD_ACCESSORIES.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-[11px] text-slate-300">
              <span>Back Accessory</span>
              <select
                value={activeCharacter.appearance.backAccessory}
                onChange={(e) =>
                  props.onUpdateAppearance({ backAccessory: e.target.value as CharacterAppearance['backAccessory'] })
                }
                className="w-full rounded bg-black/45 border border-white/15 px-2 py-1.5 text-xs text-white outline-none"
              >
                {BACK_ACCESSORIES.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-[11px] text-slate-300">
              <span>Hand Prop</span>
              <select
                value={activeCharacter.appearance.handProp}
                onChange={(e) => props.onUpdateAppearance({ handProp: e.target.value as CharacterAppearance['handProp'] })}
                className="w-full rounded bg-black/45 border border-white/15 px-2 py-1.5 text-xs text-white outline-none"
              >
                {HAND_PROPS.map((s) => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
            </label>
            <ColorSwatchRow
              label="Accessory Color"
              value={activeCharacter.appearance.accessoryColor}
              swatches={['#f59e0b', '#38bdf8', '#10b981', '#e11d48', '#a855f7', '#e2e8f0', '#18181b']}
              onChange={(accessoryColor) => props.onUpdateAppearance({ accessoryColor })}
            />
          </div>
        </div>
      )}

      {/* VOICE TAB */}
      {activeTab === 'voice' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-white">Voice Settings for {activeCharacter.name}</div>
            <label className="block space-y-1 text-[11px] text-slate-300">
              <span>System Voice</span>
              <select
                value={activeCharacter.voice.voiceURI}
                onChange={(e) => props.onUpdateVoice({ voiceURI: e.target.value })}
                className="w-full rounded bg-black/45 border border-white/15 px-2.5 py-1.5 text-xs text-white outline-none"
              >
                <option value="">Default Browser Voice</option>
                {props.voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between text-[11px] text-slate-300">
                <span>Pitch</span>
                <span className="font-mono tabular-nums">{activeCharacter.voice.pitch.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.4}
                max={1.9}
                step={0.05}
                value={activeCharacter.voice.pitch}
                onChange={(e) => props.onUpdateVoice({ pitch: Number(e.target.value) })}
                className="studio-slider"
              />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between text-[11px] text-slate-300">
                <span>Speed (Rate)</span>
                <span className="font-mono tabular-nums">{activeCharacter.voice.rate.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min={0.6}
                max={1.8}
                step={0.05}
                value={activeCharacter.voice.rate}
                onChange={(e) => props.onUpdateVoice({ rate: Number(e.target.value) })}
                className="studio-slider"
              />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between text-[11px] text-slate-300">
                <span>Volume</span>
                <span className="font-mono tabular-nums">{Math.round(activeCharacter.voice.volume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={activeCharacter.voice.volume}
                onChange={(e) => props.onUpdateVoice({ volume: Number(e.target.value) })}
                className="studio-slider"
              />
            </label>
            <button
              onClick={() => props.onSpeakText(activeCharacter.id, activeCharacter.greeting)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/10 hover:bg-white/18 text-xs text-white cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" /> Test Character Voice
            </button>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-white">Read Paragraph Aloud</div>
            <textarea
              value={paragraph}
              onChange={(e) => setParagraph(e.target.value)}
              rows={5}
              placeholder="Paste any script, story, or announcement to read aloud in character voice..."
              className="w-full rounded-lg bg-black/45 border border-white/15 px-3 py-2 text-xs text-white placeholder-slate-400 outline-none focus:border-amber-400 resize-none"
            />
            <div className="flex items-center gap-2">
              <button
                onClick={() => props.onSpeakText(activeCharacter.id, paragraph)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                Read Aloud as {activeCharacter.name}
              </button>
              {props.speakingCharacterId && (
                <button
                  onClick={props.onStopSpeech}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-md bg-rose-600/90 hover:bg-rose-500 text-white text-xs font-medium cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" /> Stop
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* CHAT TAB */}
      {activeTab === 'chat' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-3">
            {/* Twitch IRC */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">Twitch Live Chat</span>
                <span className="text-[11px] text-slate-400">{props.twitchNote || props.twitchStatus}</span>
              </div>
              <div className="flex gap-2">
                <input
                  value={props.twitchChannel}
                  onChange={(e) => props.onChangeTwitchChannel(e.target.value)}
                  placeholder="Channel name (e.g. gamesdonequick)"
                  className="flex-1 rounded-md bg-black/45 border border-white/15 px-2.5 py-1.5 text-xs text-white placeholder-slate-400 outline-none focus:border-amber-400"
                />
                <button
                  onClick={props.onToggleTwitch}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                    props.twitchStatus === 'connected'
                      ? 'bg-rose-600 text-white'
                      : 'bg-amber-500 text-slate-950'
                  }`}
                >
                  {props.twitchStatus === 'connected' ? 'Disconnect' : 'Connect'}
                </button>
              </div>
            </div>

            {/* YouTube Live */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">YouTube Live Chat</span>
                {props.youtubeStatusNote && (
                  <span className="text-[11px] text-slate-400 truncate max-w-[180px]">
                    {props.youtubeStatusNote}
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  value={props.youtubeInput}
                  onChange={(e) => props.onChangeYoutubeInput(e.target.value)}
                  placeholder="Live video URL or 11-char ID"
                  className="flex-1 rounded-md bg-black/45 border border-white/15 px-2.5 py-1.5 text-xs text-white placeholder-slate-400 outline-none focus:border-amber-400"
                />
                <button
                  onClick={props.onToggleYouTube}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                    props.youtubeConnected
                      ? 'bg-rose-600 text-white'
                      : 'bg-white/12 hover:bg-white/20 text-white'
                  }`}
                >
                  {props.youtubeConnected ? 'Stop' : 'Poll Chat'}
                </button>
              </div>
            </div>

            {/* Options */}
            <div className="flex items-center gap-4 text-xs text-slate-300 pt-1">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={props.autoReadChat}
                  onChange={props.onToggleAutoReadChat}
                  className="accent-amber-500"
                />
                Auto-read incoming
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={props.readAuthorName}
                  onChange={props.onToggleReadAuthorName}
                  className="accent-amber-500"
                />
                Speak username
              </label>
            </div>

            {/* Manual Message Entry */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!manualText.trim()) return;
                props.onAddManualChat(manualAuthor.trim() || 'Viewer', manualText.trim());
                setManualText('');
              }}
              className="flex gap-1.5 pt-1"
            >
              <input
                value={manualAuthor}
                onChange={(e) => setManualAuthor(e.target.value)}
                placeholder="Name"
                className="w-24 rounded-md bg-black/45 border border-white/15 px-2 py-1.5 text-xs text-white outline-none"
              />
              <input
                value={manualText}
                onChange={(e) => setManualText(e.target.value)}
                placeholder="Queue a chat message to read aloud..."
                className="flex-1 rounded-md bg-black/45 border border-white/15 px-2.5 py-1.5 text-xs text-white placeholder-slate-400 outline-none focus:border-amber-400"
              />
              <button
                type="submit"
                className="px-2.5 py-1.5 rounded-md bg-white/12 hover:bg-white/20 text-white cursor-pointer"
                aria-label="Send message to chat feed"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">Live Message Feed</span>
              <button
                onClick={props.onClearChat}
                className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
              >
                Clear
              </button>
            </div>
            <div className="h-44 overflow-y-auto studio-scroll space-y-1.5 pr-1 rounded-lg bg-black/30 border border-white/8 p-2">
              {props.chatMessages.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400 text-center px-4">
                  Connect a Twitch channel, poll YouTube Live, or send a message to read aloud.
                </div>
              ) : (
                props.chatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className="flex items-start justify-between gap-2 px-2 py-1.5 rounded bg-white/5 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="text-[10px] font-mono text-amber-400 mr-1.5 uppercase">
                        {msg.platform}
                      </span>
                      <span className="font-semibold text-white mr-1.5">{msg.author}:</span>
                      <span className="text-slate-200 break-words">{msg.text}</span>
                    </div>
                    <button
                      onClick={() =>
                        props.onSpeakText(
                          activeCharacter.id,
                          props.readAuthorName ? `${msg.author} says: ${msg.text}` : msg.text
                        )
                      }
                      className="p-1 rounded hover:bg-white/15 text-slate-300 hover:text-white shrink-0 cursor-pointer"
                      aria-label={`Read message from ${msg.author}`}
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* EXPORT & OBS TAB */}
      {activeTab === 'export' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-3">
            <div className="text-xs font-semibold text-white">Stage Background & Keying</div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {STAGE_THEMES.map((t) => (
                <button
                  key={t.value}
                  onClick={() => props.onChangeTheme(t.value)}
                  className={`p-2 rounded-lg text-left border transition-colors cursor-pointer ${
                    props.stageTheme === t.value
                      ? 'bg-amber-500/18 border-amber-400 text-white'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <div className="text-xs font-medium">{t.label}</div>
                </button>
              ))}
            </div>
            <div className="space-y-1">
              <div className="text-[11px] font-medium text-slate-300">OBS Transparent Browser Source URL</div>
              <div className="flex items-center gap-2 p-2 rounded-lg bg-black/45 border border-white/10">
                <code className="flex-1 text-[11px] font-mono text-amber-300 truncate">{props.obsUrl}</code>
                <button
                  onClick={handleCopyObs}
                  className="flex items-center gap-1 px-2 py-1 rounded bg-white/12 hover:bg-white/20 text-[11px] text-white whitespace-nowrap cursor-pointer"
                >
                  {copiedObs ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  {copiedObs ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="text-xs font-semibold text-white">Video Recording & Snapshot Export</div>
            <div className="flex items-center gap-4 text-xs text-slate-300">
              <label className="flex items-center gap-2">
                <span>FPS</span>
                <select
                  value={props.recordFps}
                  onChange={(e) => props.onChangeRecordFps(Number(e.target.value))}
                  className="rounded bg-black/45 border border-white/15 px-2 py-1 text-xs text-white outline-none"
                >
                  <option value={30}>30</option>
                  <option value={60}>60</option>
                </select>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={props.includeMicInRecording}
                  onChange={props.onToggleIncludeMic}
                  className="accent-amber-500"
                />
                Include microphone audio
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={props.onToggleRecord}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold cursor-pointer ${
                  props.isRecording
                    ? 'bg-rose-600 hover:bg-rose-500 text-white'
                    : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                {props.isRecording
                  ? `Stop & Save (${props.recordSeconds}s)`
                  : 'Record Video (.webm)'}
              </button>
              <button
                onClick={props.onSnapshot}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-white/12 hover:bg-white/20 text-white text-xs font-medium cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                Save PNG Snapshot
              </button>
            </div>
            <p className="text-[11px] text-slate-400">
              Snapshots preserve transparent alpha when using the Transparent Alpha background, ready for thumbnails or overlays.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
