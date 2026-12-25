import React from 'react';
import {
  Camera,
  CameraOff,
  Mic,
  MicOff,
  Square,
  Circle,
  Volume2,
  X,
  Smile,
  Angry,
  Frown,
  Zap,
  Hand,
  ArrowUp,
  RotateCw,
  Sparkles,
} from 'lucide-react';
import type { ExpressionAction, MoodState, StageTheme, VTuberCharacter } from '../types/vtuber';
import { STAGE_THEMES } from '../data/presets';

interface BroadcastPanelProps {
  character: VTuberCharacter;
  webcamOn: boolean;
  micOn: boolean;
  isRecording: boolean;
  stageTheme: StageTheme;
  onToggleWebcam: () => void;
  onToggleMic: () => void;
  onToggleRecord: () => void;
  onChangeTheme: (theme: StageTheme) => void;
  onUpdateMood: (mood: Partial<MoodState>) => void;
  onTriggerAction: (action: ExpressionAction) => void;
  onStopSpeech: () => void;
  onClose: () => void;
}

/**
 * Compact transparent broadcast overlay for quick live expression switching and audio control.
 * Uses rgba translucency without backdrop-filter to avoid stalls over active WebGL canvas.
 */
export function BroadcastPanel({
  character,
  webcamOn,
  micOn,
  isRecording,
  stageTheme,
  onToggleWebcam,
  onToggleMic,
  onToggleRecord,
  onChangeTheme,
  onUpdateMood,
  onTriggerAction,
  onStopSpeech,
  onClose,
}: BroadcastPanelProps) {
  return (
    <aside
      aria-label="Transparent broadcast control panel"
      className="fixed top-16 right-4 z-30 w-64 rounded-xl bg-[#0e1118]/72 border border-white/15 p-3.5 text-slate-100 shadow-xl space-y-3"
    >
      <div className="flex items-center justify-between">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-white truncate">Broadcast Control</div>
          <div className="text-[11px] text-slate-300 truncate">{character.name}</div>
        </div>
        <button
          onClick={onClose}
          className="p-1 rounded hover:bg-white/15 text-slate-300 hover:text-white cursor-pointer"
          aria-label="Close broadcast panel"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Input & Recording Quick Row */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          onClick={onToggleWebcam}
          className={`flex flex-col items-center gap-1 py-2 rounded-lg text-[10px] font-medium border transition-colors cursor-pointer ${
            webcamOn
              ? 'bg-amber-500/90 text-slate-950 border-amber-400'
              : 'bg-white/8 text-slate-200 border-white/10 hover:bg-white/15'
          }`}
        >
          {webcamOn ? <Camera className="w-3.5 h-3.5" /> : <CameraOff className="w-3.5 h-3.5" />}
          Cam
        </button>
        <button
          onClick={onToggleMic}
          className={`flex flex-col items-center gap-1 py-2 rounded-lg text-[10px] font-medium border transition-colors cursor-pointer ${
            micOn
              ? 'bg-amber-500/90 text-slate-950 border-amber-400'
              : 'bg-white/8 text-slate-200 border-white/10 hover:bg-white/15'
          }`}
        >
          {micOn ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
          Mic
        </button>
        <button
          onClick={onToggleRecord}
          className={`flex flex-col items-center gap-1 py-2 rounded-lg text-[10px] font-medium border transition-colors cursor-pointer ${
            isRecording
              ? 'bg-rose-600 text-white border-rose-400'
              : 'bg-white/8 text-slate-200 border-white/10 hover:bg-white/15'
          }`}
        >
          {isRecording ? <Square className="w-3.5 h-3.5" /> : <Circle className="w-3.5 h-3.5" />}
          {isRecording ? 'Stop' : 'Rec'}
        </button>
      </div>

      {/* Expression Presets */}
      <div className="grid grid-cols-4 gap-1">
        {[
          { label: 'Happy', icon: Smile, mood: { happiness: 90, anger: 0, sadness: 0, surprise: 0 } },
          { label: 'Angry', icon: Angry, mood: { happiness: 0, anger: 90, sadness: 0, surprise: 0 } },
          { label: 'Sad', icon: Frown, mood: { happiness: 0, anger: 0, sadness: 90, surprise: 0 } },
          { label: 'Shock', icon: Zap, mood: { happiness: 0, anger: 0, sadness: 0, surprise: 95 } },
        ].map(({ label, icon: Icon, mood }) => (
          <button
            key={label}
            onClick={() => onUpdateMood(mood)}
            className="flex flex-col items-center gap-0.5 py-1.5 rounded-md bg-white/8 hover:bg-white/18 text-[10px] text-slate-200 cursor-pointer"
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Held Mood Sliders */}
      <div className="space-y-2 pt-0.5">
        {[
          { label: 'Happiness', key: 'happiness' as const },
          { label: 'Anger', key: 'anger' as const },
          { label: 'Sadness', key: 'sadness' as const },
        ].map(({ label, key }) => (
          <label key={key} className="block space-y-1">
            <div className="flex justify-between text-[11px] text-slate-300">
              <span>{label}</span>
              <span className="font-mono tabular-nums text-white">{character.mood[key]}</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={character.mood[key]}
              onChange={(e) => onUpdateMood({ [key]: Number(e.target.value) })}
              className="studio-slider"
            />
          </label>
        ))}
      </div>

      {/* Action Triggers */}
      <div className="grid grid-cols-4 gap-1">
        {[
          { action: 'wave' as const, label: 'Wave', icon: Hand },
          { action: 'jump' as const, label: 'Jump', icon: ArrowUp },
          { action: 'spin' as const, label: 'Spin', icon: RotateCw },
          { action: 'cheer' as const, label: 'Cheer', icon: Sparkles },
        ].map(({ action, label, icon: Icon }) => (
          <button
            key={action}
            onClick={() => onTriggerAction(action)}
            className="flex flex-col items-center gap-0.5 py-1.5 rounded-md bg-white/8 hover:bg-white/18 text-[10px] text-slate-200 cursor-pointer"
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Background Quick Switch + Mute TTS */}
      <div className="flex items-center gap-1.5 pt-1 border-t border-white/10">
        <select
          aria-label="Broadcast background"
          value={stageTheme}
          onChange={(e) => onChangeTheme(e.target.value as StageTheme)}
          className="flex-1 bg-black/50 border border-white/15 rounded-md px-2 py-1 text-[11px] text-slate-100 outline-none"
        >
          {STAGE_THEMES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
        <button
          onClick={onStopSpeech}
          className="p-1.5 rounded-md bg-white/8 hover:bg-white/18 text-slate-200 cursor-pointer"
          title="Stop speech playback"
          aria-label="Stop speech playback"
        >
          <Volume2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </aside>
  );
}
