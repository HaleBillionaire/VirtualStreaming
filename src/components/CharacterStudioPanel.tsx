import React, { useRef, useState } from 'react';
import {
  Wand2,
  Cpu,
  Upload,
  Trash2,
  Mic,
  Square,
  Volume2,
  VolumeX,
  Play,
  Check,
  Sparkles,
  User,
  Scissors,
  SlidersHorizontal,
  ShoppingBag,
  Plus,
  Eye,
  EyeOff,
  Keyboard,
  Download,
  Server,
  Globe,
} from 'lucide-react';
import { FloatingPanel } from './FloatingPanel';
import type {
  AsmrSoundPreset,
  BadgePlacement,
  BodyProportions,
  CharacterAppearance,
  CharacterAsmrConfig,
  CharacterChannelBinding,
  StreamPlatform,
  StudioTab,
  VoiceAccent,
  VoiceConfig,
  VoiceModPreset,
  VoicePresetCategory,
  VTuberCharacter,
} from '../types/vtuber';
import {
  ASMR_SOUND_PRESETS,
  asmrEngine,
  readAudioFileAsDataUrl,
} from '../utils/asmrEngine';
import { formatHotkeyFromEvent, getCharacterToggleHotkey } from '../utils/hotkeys';
import {
  ANIMAL_KINDS,
  BACK_ACCESSORIES,
  BANG_STYLES,
  BODY_BUILDS,
  DEFAULT_PROPORTIONS,
  EYE_COLORS,
  EYE_STYLES,
  FRUIT_KINDS,
  HAIR_COLORS,
  HAIR_STYLES,
  HAND_PROPS,
  HEAD_ACCESSORIES,
  OUTFIT_COLORS,
  OUTFIT_STYLES,
  SKIN_TONES,
  SLEEVE_STYLES,
  SPECIES_OPTIONS,
  STREAM_PLATFORMS,
  VOICE_ACCENTS,
  VOICE_AGE_GROUPS,
  VOICE_GENDERS,
  VOICE_MOD_PRESETS,
} from '../data/presets';
import {
  STORE_CHARACTER_KITS,
  STORE_ITEMS,
  type StoreCategory,
  type StoreCharacterKit,
} from '../data/storeCatalog';
import {
  LOCAL_TTS_ENGINES,
  type LocalTtsConfig,
  type LocalTtsEngine,
} from '../utils/localTtsConfig';

export interface UploadedMediaPayload {
  kind: 'image' | 'video';
  mimeType: string;
  data: string; // base64
  previewUrl: string;
  name: string;
}

interface CharacterStudioPanelProps {
  open: boolean;
  tab: StudioTab;
  onChangeTab: (t: StudioTab) => void;
  onClose: () => void;
  characters: VTuberCharacter[];
  activeCharacter: VTuberCharacter;
  onSelectCharacter: (id: string) => void;
  onToggleOnStage: (id: string) => void;
  onToggleCharacterVoice: (id: string) => void;
  onUpdateCharacterHotkey: (id: string, hotkey: string) => void;
  onRebindingChange?: (rebinding: boolean) => void;
  onDeleteCharacter: (id: string) => void;
  onUpdateProfile: (patch: Partial<Pick<VTuberCharacter, 'name' | 'role' | 'bio'>>) => void;
  onUpdateAppearance: (patch: Partial<CharacterAppearance>) => void;
  onUpdateProportions: (patch: Partial<BodyProportions>) => void;
  onUpdateVoice: (patch: Partial<VoiceConfig>) => void;
  onUpdateAsmr: (patch: Partial<CharacterAsmrConfig>) => void;
  onUpdateChannel: (patch: Partial<CharacterChannelBinding>) => void;
  onSaveVoiceProfile: () => void;
  onSpawnFromKit: (kit: StoreCharacterKit) => void;
  onGenerateWithAI: (prompt: string, media?: UploadedMediaPayload | null) => Promise<void>;
  onCreateLocally: (prompt: string) => void;
  aiGenerating: boolean;
  aiError: string | null;
  // Voice studio
  speakingCharacterId: string | null;
  onSpeakText: (charId: string, text: string) => void;
  onStopSpeech: () => void;
  onUploadVoiceFile: (file: File) => Promise<void>;
  onStartRecordSample: () => Promise<void>;
  onStopRecordSample: () => Promise<void>;
  isRecordingSample: boolean;
  onPlayVoiceSample: () => void;
  voiceSavedFlash: boolean;
  voiceStatusNote: string | null;
  onSaveLineWav: (text: string) => Promise<void>;
  savingWav: boolean;
  localTtsConfig: LocalTtsConfig;
  onUpdateLocalTts: (patch: Partial<LocalTtsConfig>) => void;
  onTestLocalTts: () => Promise<{ ok: boolean; message: string }>;
}

function SliderRow({
  label,
  value,
  min,
  max,
  step = 0.01,
  unit = '',
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (val: number) => void;
}) {
  return (
    <label className="block space-y-1">
      <div className="flex justify-between text-[11px] text-slate-300">
        <span>{label}</span>
        <span className="font-mono tabular-nums text-white">
          {Number.isInteger(step) ? value : value.toFixed(2)}
          {unit}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="studio-slider"
      />
    </label>
  );
}

function SwatchRow({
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
      <div className="flex items-center gap-1 flex-wrap">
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

export function CharacterStudioPanel(props: CharacterStudioPanelProps) {
  const { open, tab, activeCharacter } = props;
  const propsRef = { ...DEFAULT_PROPORTIONS, ...(activeCharacter.appearance.proportions ?? {}) };

  const [promptInput, setPromptInput] = useState('');
  const [storeCategory, setStoreCategory] = useState<StoreCategory>('kits');
  const [media, setMedia] = useState<UploadedMediaPayload | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [paragraph, setParagraph] = useState(
    VOICE_ACCENTS.find((item) => item.value === (activeCharacter.voice.accent ?? 'en-US'))?.sampleLine ??
      'Yo chat! No way we just pulled off that clutch! Smash like if you saw that play!'
  );
  const [bindingCharId, setBindingCharId] = useState<string | null>(null);
  const [presetCategory, setPresetCategory] = useState<'all' | VoicePresetCategory>('justChatting');
  const [localTtsTesting, setLocalTtsTesting] = useState(false);
  const [localTtsResult, setLocalTtsResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [asmrError, setAsmrError] = useState<string | null>(null);
  const asmrFileInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const voiceFileRef = useRef<HTMLInputElement | null>(null);
  const logoFileRef = useRef<HTMLInputElement | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);

  const handleCustomLogoSelect = (file: File) => {
    setLogoError(null);
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
      setLogoError('Use a PNG, JPG, WebP, or GIF image.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setLogoError('Keep logo image under 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 192;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const pngDataUrl = canvas.toDataURL('image/png');
        props.onUpdateChannel({ customLogoDataUrl: pngDataUrl });
      };
      img.onerror = () => setLogoError('Could not read image.');
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  React.useEffect(() => {
    props.onRebindingChange?.(bindingCharId !== null);
    if (!bindingCharId) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setBindingCharId(null);
        return;
      }
      const next = formatHotkeyFromEvent(e);
      if (next) {
        props.onUpdateCharacterHotkey(bindingCharId, next);
        setBindingCharId(null);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [bindingCharId, props.onUpdateCharacterHotkey, props.onRebindingChange]);

  if (!open) return null;

  const handleMediaFile = (file: File) => {
    setMediaError(null);
    const isImage = ['image/png', 'image/jpeg', 'image/webp'].includes(file.type);
    const isVideo = ['video/mp4', 'video/webm', 'video/quicktime'].includes(file.type);
    if (!isImage && !isVideo) {
      setMediaError('Please select a PNG, JPEG, WebP image or MP4/WebM video.');
      return;
    }
    const maxBytes = isVideo ? 8 * 1024 * 1024 : 6 * 1024 * 1024;
    if (file.size > maxBytes) {
      setMediaError(`File too large. Keep ${isVideo ? 'videos under 8 MB' : 'images under 6 MB'}.`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const base64 = dataUrl.split(',')[1] ?? '';
      setMedia({
        kind: isVideo ? 'video' : 'image',
        mimeType: file.type,
        data: base64,
        previewUrl: dataUrl,
        name: file.name,
      });
    };
    reader.readAsDataURL(file);
  };

  const tabs: { id: StudioTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'store', label: 'Store', icon: ShoppingBag },
    { id: 'create', label: 'Create', icon: Sparkles },
    { id: 'body', label: 'Body', icon: User },
    { id: 'hairDress', label: 'Hair/Dress', icon: Scissors },
    { id: 'voice', label: 'Voice', icon: SlidersHorizontal },
  ];

  const a = activeCharacter.appearance;

  const storeCategories: { id: StoreCategory; label: string }[] = [
    { id: 'kits', label: 'Full Kits' },
    { id: 'outfits', label: 'Armor/Dress' },
    { id: 'back', label: 'Capes/Orbs' },
    { id: 'head', label: 'Halos/Head' },
    { id: 'hair', label: 'Hair' },
    { id: 'props', label: 'Props' },
  ];

  return (
    <FloatingPanel
      storageKey="kairo_panel_studio_v1"
      title="Character Studio"
      subtitle={`Editing: ${activeCharacter.name}`}
      ariaLabel="Character Studio panel"
      defaultSide="left"
      width={372}
      onClose={props.onClose}
    >
      {/* Tabs */}
      <div className="grid grid-cols-5 gap-1 p-2 border-b border-white/10 bg-black/20">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => props.onChangeTab(id)}
            className={`flex flex-col items-center gap-0.5 py-1.5 px-1 rounded-md text-[10px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
              tab === id ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-white/10'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto studio-scroll p-4 space-y-4">
        {/* PRE-PICK LIVE MOTION STORE TAB */}
        {tab === 'store' && (
          <div className="space-y-3">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-white">Pre-Pick Live Motion Store</div>
              <p className="text-[11px] text-slate-400 leading-snug">
                Every outfit, hair style, cape, halo, and orb moves live once equipped. Apply to{' '}
                <span className="text-amber-300 font-medium">{activeCharacter.name}</span> or add as a new avatar.
              </p>
            </div>

            <div className="flex flex-wrap gap-1">
              {storeCategories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setStoreCategory(cat.id)}
                  className={`px-2 py-1 rounded text-[10px] font-medium cursor-pointer transition-colors ${
                    storeCategory === cat.id
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-white/8 text-slate-300 hover:bg-white/15'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {storeCategory === 'kits' ? (
              <div className="space-y-2.5">
                {STORE_CHARACTER_KITS.map((kit) => (
                  <div
                    key={kit.id}
                    className="rounded-xl border border-white/12 bg-white/[0.04] overflow-hidden"
                  >
                    {kit.previewImage && (
                      <img
                        src={kit.previewImage}
                        alt={kit.name}
                        className="w-full h-32 object-cover object-top border-b border-white/10"
                      />
                    )}
                    <div className="p-2.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">{kit.name}</div>
                          <div className="text-[10px] text-amber-300 truncate">{kit.motionNote}</div>
                        </div>
                        <div className="flex gap-1 shrink-0 pt-0.5">
                          {kit.swatches.map((hex) => (
                            <span
                              key={hex}
                              className="w-3.5 h-3.5 rounded-full border border-white/25"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                      </div>
                      <p className="text-[10px] text-slate-300 leading-snug">{kit.tagline}</p>
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => {
                            props.onUpdateAppearance({
                              ...kit.appearance,
                              proportions: { ...kit.appearance.proportions },
                            });
                            props.onUpdateVoice({
                              pitch: VOICE_MOD_PRESETS[kit.voicePreset].ttsPitch,
                              rate: VOICE_MOD_PRESETS[kit.voicePreset].ttsRate,
                              modulation: { ...VOICE_MOD_PRESETS[kit.voicePreset].mod },
                            });
                          }}
                          className="flex-1 py-1.5 rounded-md bg-white/12 hover:bg-white/20 text-[11px] font-medium text-white cursor-pointer"
                        >
                          Equip on {activeCharacter.name}
                        </button>
                        <button
                          onClick={() => props.onSpawnFromKit(kit)}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-semibold cursor-pointer"
                        >
                          <Plus className="w-3 h-3" /> Add New
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {STORE_ITEMS.filter((item) => item.category === storeCategory).map((item) => {
                  const isEquipped =
                    (item.patch.outfit && a.outfit === item.patch.outfit) ||
                    (item.patch.backAccessory && a.backAccessory === item.patch.backAccessory) ||
                    (item.patch.headAccessory && a.headAccessory === item.patch.headAccessory) ||
                    (item.patch.hairStyle && a.hairStyle === item.patch.hairStyle) ||
                    (item.patch.handProp && a.handProp === item.patch.handProp);
                  return (
                    <button
                      key={item.id}
                      onClick={() => props.onUpdateAppearance(item.patch)}
                      className={`p-2.5 rounded-lg text-left border cursor-pointer transition-colors space-y-1 ${
                        isEquipped
                          ? 'bg-amber-500/20 border-amber-400 text-white'
                          : 'bg-white/[0.04] border-white/10 hover:bg-white/10 text-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: item.accent }}
                        />
                        <span className="text-[11px] font-semibold truncate">{item.name}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">{item.motionTag}</div>
                      <div className="text-[10px] font-medium text-amber-300">
                        {isEquipped ? 'Equipped · Live' : 'Tap to Equip'}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* CREATE TAB (Prompt + Image/Video Upload + Roster) */}
        {tab === 'create' && (
          <>
            <div className="space-y-2">
              <div className="text-xs font-semibold text-white">Prompt + Reference Media</div>
              <textarea
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                rows={3}
                placeholder="Describe a human, animal (fox/bunny/cat/frog), or fruit (strawberry/avocado/pineapple) character, outfit, and voice vibe..."
                className="w-full rounded-lg bg-black/45 border border-white/15 px-3 py-2 text-xs text-white placeholder-slate-400 outline-none focus:border-amber-400 resize-none"
              />

              {/* Image or Video Upload Dropzone */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleMediaFile(file);
                  e.target.value = '';
                }}
              />

              {media ? (
                <div className="relative rounded-lg overflow-hidden border border-white/15 bg-black/50">
                  {media.kind === 'image' ? (
                    <img
                      src={media.previewUrl}
                      alt="Character reference preview"
                      className="w-full h-32 object-cover"
                    />
                  ) : (
                    <video
                      src={media.previewUrl}
                      controls
                      muted
                      className="w-full h-32 object-cover"
                    />
                  )}
                  <div className="flex items-center justify-between px-2.5 py-1.5 bg-black/75 text-[11px]">
                    <span className="truncate text-slate-200">{media.name}</span>
                    <button
                      onClick={() => setMedia(null)}
                      className="text-rose-400 hover:text-rose-300 ml-2 shrink-0 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border border-dashed border-white/25 hover:border-amber-400 bg-white/5 hover:bg-white/8 text-xs text-slate-200 cursor-pointer transition-colors"
                >
                  <Upload className="w-3.5 h-3.5 text-amber-400" />
                  Add Reference Image or Video
                </button>
              )}
              {mediaError && <p className="text-[11px] text-rose-400">{mediaError}</p>}

              <div className="flex gap-2">
                <button
                  disabled={props.aiGenerating || (!media && promptInput.trim().length < 3)}
                  onClick={() => props.onGenerateWithAI(promptInput, media)}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-md bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-semibold cursor-pointer"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  {props.aiGenerating ? 'Creating...' : 'Create with AI'}
                </button>
                <button
                  disabled={promptInput.trim().length < 2}
                  onClick={() => {
                    props.onCreateLocally(promptInput);
                    setPromptInput('');
                  }}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-md bg-white/10 hover:bg-white/18 disabled:opacity-50 text-white text-xs font-medium cursor-pointer"
                >
                  <Cpu className="w-3.5 h-3.5" />
                  Local
                </button>
              </div>
              {props.aiError && <p className="text-[11px] text-rose-400">{props.aiError}</p>}
            </div>

            {/* Stage Roster */}
            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">Characters (Human, Animal, Fruit)</span>
                <span className="text-[10px] font-mono tabular-nums text-slate-400">
                  {props.characters.filter((c) => c.onStage).length} live
                </span>
              </div>
              <div className="space-y-1.5">
                {props.characters.map((c, idx) => {
                  const isActive = c.id === activeCharacter.id;
                  const hk = getCharacterToggleHotkey(c, idx);
                  const isRebinding = bindingCharId === c.id;
                  return (
                    <div
                      key={c.id}
                      className={`flex items-center justify-between gap-1.5 p-2 rounded-lg border ${
                        isActive
                          ? 'bg-amber-500/14 border-amber-400/55'
                          : 'bg-white/5 border-white/8 hover:bg-white/10'
                      }`}
                    >
                      <button
                        onClick={() => props.onSelectCharacter(c.id)}
                        className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <span
                          className={`w-6 h-6 rounded-full shrink-0 border border-white/25 ${
                            c.onStage ? '' : 'opacity-40'
                          }`}
                          style={{ backgroundColor: c.appearance.skinTone }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-white truncate">{c.name}</div>
                          <div className="text-[10px] text-slate-400 truncate capitalize">
                            {c.appearance.species === 'animal'
                              ? c.appearance.animalKind
                              : c.appearance.species === 'fruit'
                                ? c.appearance.fruitKind
                                : 'Human'}{' '}
                            · {c.voice.modulation?.preset ?? 'natural'}
                            {c.channel?.mode === 'dedicated'
                              ? ` · ${c.channel.handle.trim() || c.channel.platform}`
                              : ''}
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setBindingCharId(isRebinding ? null : c.id)}
                        title="Click and press any key to set appear/disappear hotkey (Esc cancels)"
                        className={`flex items-center gap-0.5 px-1.5 py-1 rounded text-[10px] font-mono whitespace-nowrap border cursor-pointer ${
                          isRebinding
                            ? 'bg-amber-500 border-amber-300 text-slate-950 font-semibold animate-pulse'
                            : 'bg-black/45 border-white/15 text-amber-300 hover:bg-white/10'
                        }`}
                      >
                        <Keyboard className="w-2.5 h-2.5" />
                        {isRebinding ? 'Press…' : hk || 'Key'}
                      </button>
                      <button
                        type="button"
                        onClick={() => props.onToggleCharacterVoice(c.id)}
                        title={
                          c.voice.enabled === false
                            ? `Turn voice ON for ${c.name}`
                            : `Turn voice OFF for ${c.name} (skips all TTS requests)`
                        }
                        aria-label={
                          c.voice.enabled === false
                            ? `Turn voice ON for ${c.name}`
                            : `Turn voice OFF for ${c.name}`
                        }
                        className={`p-1 rounded border cursor-pointer transition-colors ${
                          c.voice.enabled === false
                            ? 'bg-rose-500/20 border-rose-400/40 text-rose-300 hover:bg-rose-500/30'
                            : 'bg-white/[0.06] border-white/15 text-emerald-300 hover:bg-white/12'
                        }`}
                      >
                        {c.voice.enabled === false ? (
                          <VolumeX className="w-3 h-3" />
                        ) : (
                          <Volume2 className="w-3 h-3" />
                        )}
                      </button>
                      <button
                        onClick={() => props.onToggleOnStage(c.id)}
                        title={c.onStage ? 'Hide character (Disappear)' : 'Show character (Appear)'}
                        className={`flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium whitespace-nowrap cursor-pointer ${
                          c.onStage
                            ? 'bg-emerald-600/85 text-white'
                            : 'bg-white/10 text-slate-300 hover:bg-white/20'
                        }`}
                      >
                        {c.onStage ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                        {c.onStage ? 'Shown' : 'Hidden'}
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
          </>
        )}

        {/* BODY & FACE TAB (VRoid-style granular sliders) */}
        {tab === 'body' && (
          <div className="space-y-3.5">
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
                <span>Base Build</span>
                <select
                  value={a.build}
                  onChange={(e) => props.onUpdateAppearance({ build: e.target.value as CharacterAppearance['build'] })}
                  className="w-full rounded bg-black/45 border border-white/15 px-2 py-1 text-xs text-white outline-none"
                >
                  {BODY_BUILDS.map((b) => (
                    <option key={b.value} value={b.value}>{b.label}</option>
                  ))}
                </select>
              </label>
            </div>

            {/* Dedicated / Global Channel Badge (swaying logo + readable handle) */}
            <div className="space-y-2 p-2.5 rounded-lg bg-black/35 border border-white/10">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  <Globe className="w-3.5 h-3.5 text-amber-400" />
                  <span>Channel Assignment</span>
                </div>
                <div className="flex rounded-md overflow-hidden border border-white/15">
                  {(['global', 'dedicated'] as const).map((mode) => {
                    const active = (activeCharacter.channel?.mode ?? 'global') === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => props.onUpdateChannel({ mode })}
                        className={`px-2 py-1 text-[10px] font-semibold capitalize cursor-pointer transition-colors ${
                          active
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-white/[0.04] text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {mode}
                      </button>
                    );
                  })}
                </div>
              </div>
              <p className="text-[10px] text-slate-400 leading-snug">
                {(activeCharacter.channel?.mode ?? 'global') === 'dedicated'
                  ? 'Shows a live swaying platform logo + handle and automatically receives that platform’s chats & welcomes.'
                  : 'Global character — responds across all channels with no floating channel logo.'}
              </p>

              {(activeCharacter.channel?.mode ?? 'global') === 'dedicated' && (
                <div className="space-y-2 pt-1">
                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="space-y-1 text-[10px] text-slate-300">
                      <span>Platform</span>
                      <select
                        value={activeCharacter.channel?.platform ?? 'youtube'}
                        onChange={(e) =>
                          props.onUpdateChannel({ platform: e.target.value as StreamPlatform })
                        }
                        className="w-full rounded bg-black/55 border border-white/15 px-2 py-1 text-[11px] text-white outline-none focus:border-amber-400"
                      >
                        {STREAM_PLATFORMS.map((p) => (
                          <option key={p.value} value={p.value}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1 text-[10px] text-slate-300">
                      <span>Badge Position</span>
                      <select
                        value={activeCharacter.channel?.placement ?? 'above'}
                        onChange={(e) =>
                          props.onUpdateChannel({ placement: e.target.value as BadgePlacement })
                        }
                        className="w-full rounded bg-black/55 border border-white/15 px-2 py-1 text-[11px] text-white outline-none focus:border-amber-400"
                      >
                        <option value="above">Over Head</option>
                        <option value="topLeft">Top Left</option>
                        <option value="topRight">Top Right</option>
                        <option value="sideLeft">Left Shoulder</option>
                        <option value="side">Right Shoulder</option>
                        <option value="feet">Below Feet</option>
                      </select>
                    </label>
                  </div>
                  <label className="block space-y-1 text-[10px] text-slate-300">
                    <span>Channel Handle (shown below logo)</span>
                    <input
                      type="text"
                      maxLength={24}
                      value={activeCharacter.channel?.handle ?? ''}
                      onChange={(e) => props.onUpdateChannel({ handle: e.target.value })}
                      placeholder="@MyChannelName"
                      className="w-full rounded bg-black/55 border border-white/15 px-2 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-amber-400"
                    />
                  </label>
                  <div className="space-y-1">
                    <span className="text-[10px] text-slate-300">Custom Logo (optional — keeps default if empty)</span>
                    <input
                      ref={logoFileRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleCustomLogoSelect(file);
                        e.target.value = '';
                      }}
                    />
                    <div className="flex items-center gap-1.5">
                      {activeCharacter.channel?.customLogoDataUrl && (
                        <img
                          src={activeCharacter.channel.customLogoDataUrl}
                          alt="Custom badge logo"
                          className="w-7 h-7 rounded object-cover border border-white/20 shrink-0 bg-black/40"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => logoFileRef.current?.click()}
                        className="flex-1 flex items-center justify-center gap-1 py-1.5 px-2 rounded bg-white/10 hover:bg-white/18 text-[10px] font-medium text-white cursor-pointer"
                      >
                        <Upload className="w-3 h-3" />
                        {activeCharacter.channel?.customLogoDataUrl ? 'Replace Logo' : 'Upload Custom Logo'}
                      </button>
                      {activeCharacter.channel?.customLogoDataUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            props.onUpdateChannel({ customLogoDataUrl: undefined });
                            setLogoError(null);
                          }}
                          className="py-1.5 px-2 rounded bg-white/8 hover:bg-rose-600/70 text-[10px] text-slate-200 hover:text-white cursor-pointer"
                        >
                          Default
                        </button>
                      )}
                    </div>
                    {logoError && <p className="text-[10px] text-rose-400">{logoError}</p>}
                  </div>
                </div>
              )}
            </div>

            {/* Species Selector: Human / Animal / Fruit */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-white">Character Species</div>
              <div className="grid grid-cols-3 gap-1">
                {SPECIES_OPTIONS.map((sp) => (
                  <button
                    key={sp.value}
                    onClick={() => props.onUpdateAppearance({ species: sp.value })}
                    className={`py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                      a.species === sp.value
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-white/8 text-slate-300 hover:bg-white/15'
                    }`}
                  >
                    {sp.label}
                  </button>
                ))}
              </div>
              {a.species === 'animal' && (
                <div className="grid grid-cols-3 gap-1">
                  {ANIMAL_KINDS.map((k) => (
                    <button
                      key={k.value}
                      onClick={() => props.onUpdateAppearance({ animalKind: k.value, skinTone: k.color })}
                      className={`py-1 rounded text-[11px] cursor-pointer ${
                        a.animalKind === k.value
                          ? 'bg-white/25 text-white font-semibold'
                          : 'bg-white/5 text-slate-300 hover:bg-white/12'
                      }`}
                    >
                      {k.label}
                    </button>
                  ))}
                </div>
              )}
              {a.species === 'fruit' && (
                <div className="grid grid-cols-3 gap-1">
                  {FRUIT_KINDS.map((k) => (
                    <button
                      key={k.value}
                      onClick={() => props.onUpdateAppearance({ fruitKind: k.value, skinTone: k.color })}
                      className={`py-1 rounded text-[11px] cursor-pointer ${
                        a.fruitKind === k.value
                          ? 'bg-white/25 text-white font-semibold'
                          : 'bg-white/5 text-slate-300 hover:bg-white/12'
                      }`}
                    >
                      {k.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <SwatchRow
              label={a.species === 'fruit' ? 'Fruit Color' : a.species === 'animal' ? 'Fur Tone' : 'Skin Tone'}
              value={a.skinTone}
              swatches={SKIN_TONES}
              onChange={(skinTone) => props.onUpdateAppearance({ skinTone })}
            />

            <div className="p-2.5 rounded-lg bg-white/[0.04] border border-white/10 space-y-2">
              <label className="flex items-center justify-between text-[11px] text-slate-200 cursor-pointer">
                <span className="font-medium">Glowing Arcane Rune Markings</span>
                <input
                  type="checkbox"
                  checked={Boolean(a.runeMarkings)}
                  onChange={(e) =>
                    props.onUpdateAppearance({
                      runeMarkings: e.target.checked,
                      runeColor: a.runeColor || '#6ee7b7',
                    })
                  }
                  className="accent-amber-500"
                />
              </label>
              {a.runeMarkings && (
                <SwatchRow
                  label="Rune Glow Color"
                  value={a.runeColor || '#6ee7b7'}
                  swatches={['#6ee7b7', '#38bdf8', '#c084fc', '#fde047', '#f472b6', '#fb923c']}
                  onChange={(runeColor) => props.onUpdateAppearance({ runeColor })}
                />
              )}
            </div>

            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">Body Part Sliders</span>
                <button
                  onClick={() => props.onUpdateProportions(DEFAULT_PROPORTIONS)}
                  className="text-[10px] text-amber-400 hover:text-amber-300 cursor-pointer"
                >
                  Reset
                </button>
              </div>
              <SliderRow label="Overall Height" value={a.heightScale} min={0.8} max={1.25} onChange={(heightScale) => props.onUpdateAppearance({ heightScale })} />
              <SliderRow label="Head Size" value={propsRef.headScale} min={0.75} max={1.4} onChange={(headScale) => props.onUpdateProportions({ headScale })} />
              <SliderRow label="Torso Width" value={propsRef.torsoWidth} min={0.75} max={1.35} onChange={(torsoWidth) => props.onUpdateProportions({ torsoWidth })} />
              <SliderRow label="Torso Height" value={propsRef.torsoHeight} min={0.75} max={1.35} onChange={(torsoHeight) => props.onUpdateProportions({ torsoHeight })} />
              <SliderRow label="Shoulder Width" value={propsRef.shoulderWidth} min={0.8} max={1.35} onChange={(shoulderWidth) => props.onUpdateProportions({ shoulderWidth })} />
              <SliderRow label="Arm Length" value={propsRef.armLength} min={0.75} max={1.35} onChange={(armLength) => props.onUpdateProportions({ armLength })} />
              <SliderRow label="Leg Length" value={propsRef.legLength} min={0.7} max={1.4} onChange={(legLength) => props.onUpdateProportions({ legLength })} />
              <SliderRow label="Limb Thickness" value={propsRef.limbThickness} min={0.75} max={1.35} onChange={(limbThickness) => props.onUpdateProportions({ limbThickness })} />
            </div>

            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="text-xs font-semibold text-white">Face & Eyes</div>
              <label className="block space-y-1 text-[11px] text-slate-300">
                <span>Eye Style</span>
                <select
                  value={a.eyeStyle}
                  onChange={(e) => props.onUpdateAppearance({ eyeStyle: e.target.value as CharacterAppearance['eyeStyle'] })}
                  className="w-full rounded bg-black/45 border border-white/15 px-2 py-1 text-xs text-white outline-none"
                >
                  {EYE_STYLES.map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
              </label>
              <SwatchRow label="Eye Color" value={a.eyeColor} swatches={EYE_COLORS} onChange={(eyeColor) => props.onUpdateAppearance({ eyeColor })} />
              <SliderRow label="Eye Size" value={propsRef.eyeSize} min={0.75} max={1.35} onChange={(eyeSize) => props.onUpdateProportions({ eyeSize })} />
              <SliderRow label="Eye Spacing" value={propsRef.eyeSpacing} min={0.8} max={1.25} onChange={(eyeSpacing) => props.onUpdateProportions({ eyeSpacing })} />
              <SliderRow label="Brow Height" value={propsRef.browHeight} min={-0.04} max={0.05} step={0.005} onChange={(browHeight) => props.onUpdateProportions({ browHeight })} />
              <SliderRow label="Brow Thickness" value={a.browThickness} min={0.6} max={1.6} onChange={(browThickness) => props.onUpdateAppearance({ browThickness })} />
              <SliderRow label="Blush" value={a.blush} min={0} max={1} onChange={(blush) => props.onUpdateAppearance({ blush })} />
            </div>
          </div>
        )}

        {/* HAIR & DRESS TAB (VRoid-style Wardrobe & Hair) */}
        {tab === 'hairDress' && (
          <div className="space-y-3.5">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-white">Hair Designer</div>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1 text-[11px] text-slate-300">
                  <span>Hair Style</span>
                  <select
                    value={a.hairStyle}
                    onChange={(e) => props.onUpdateAppearance({ hairStyle: e.target.value as CharacterAppearance['hairStyle'] })}
                    className="w-full rounded bg-black/45 border border-white/15 px-2 py-1 text-xs text-white outline-none"
                  >
                    {HAIR_STYLES.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-[11px] text-slate-300">
                  <span>Front Bangs</span>
                  <select
                    value={a.bangStyle ?? 'swept'}
                    onChange={(e) => props.onUpdateAppearance({ bangStyle: e.target.value as CharacterAppearance['bangStyle'] })}
                    className="w-full rounded bg-black/45 border border-white/15 px-2 py-1 text-xs text-white outline-none"
                  >
                    {BANG_STYLES.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>
                </label>
              </div>
              <SliderRow label="Hair Length" value={propsRef.hairLength} min={0.65} max={1.45} onChange={(hairLength) => props.onUpdateProportions({ hairLength })} />
              <SliderRow label="Hair Volume" value={propsRef.hairVolume} min={0.75} max={1.35} onChange={(hairVolume) => props.onUpdateProportions({ hairVolume })} />
              <SwatchRow label="Hair Color" value={a.hairColor} swatches={HAIR_COLORS} onChange={(hairColor) => props.onUpdateAppearance({ hairColor })} />
              <SwatchRow label="Highlight Color" value={a.hairHighlight} swatches={EYE_COLORS} onChange={(hairHighlight) => props.onUpdateAppearance({ hairHighlight })} />
            </div>

            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="text-xs font-semibold text-white">Dresses & Outfits</div>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1 text-[11px] text-slate-300">
                  <span>Outfit</span>
                  <select
                    value={a.outfit}
                    onChange={(e) => props.onUpdateAppearance({ outfit: e.target.value as CharacterAppearance['outfit'] })}
                    className="w-full rounded bg-black/45 border border-white/15 px-2 py-1 text-xs text-white outline-none"
                  >
                    {OUTFIT_STYLES.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-[11px] text-slate-300">
                  <span>Sleeves</span>
                  <select
                    value={a.sleeveStyle ?? 'full'}
                    onChange={(e) => props.onUpdateAppearance({ sleeveStyle: e.target.value as CharacterAppearance['sleeveStyle'] })}
                    className="w-full rounded bg-black/45 border border-white/15 px-2 py-1 text-xs text-white outline-none"
                  >
                    {SLEEVE_STYLES.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>
                </label>
              </div>
              <SliderRow label="Skirt / Dress Flare" value={propsRef.skirtFlare} min={0.7} max={1.45} onChange={(skirtFlare) => props.onUpdateProportions({ skirtFlare })} />
              <SwatchRow label="Primary Color" value={a.outfitPrimary} swatches={OUTFIT_COLORS} onChange={(outfitPrimary) => props.onUpdateAppearance({ outfitPrimary })} />
              <SwatchRow label="Trim / Accent" value={a.outfitSecondary} swatches={EYE_COLORS} onChange={(outfitSecondary) => props.onUpdateAppearance({ outfitSecondary })} />
              <SwatchRow label="Skirt / Pants" value={a.bottomColor} swatches={OUTFIT_COLORS} onChange={(bottomColor) => props.onUpdateAppearance({ bottomColor })} />
              <SwatchRow label="Shoes" value={a.shoeColor} swatches={['#e2e8f0', '#18181b', '#78350f', '#ec4899', '#2563eb', '#f59e0b']} onChange={(shoeColor) => props.onUpdateAppearance({ shoeColor })} />
            </div>

            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="text-xs font-semibold text-white">Accessories & Props</div>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1 text-[11px] text-slate-300">
                  <span>Headpiece</span>
                  <select
                    value={a.headAccessory}
                    onChange={(e) => props.onUpdateAppearance({ headAccessory: e.target.value as CharacterAppearance['headAccessory'] })}
                    className="w-full rounded bg-black/45 border border-white/15 px-2 py-1 text-xs text-white outline-none"
                  >
                    {HEAD_ACCESSORIES.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-[11px] text-slate-300">
                  <span>Back</span>
                  <select
                    value={a.backAccessory}
                    onChange={(e) => props.onUpdateAppearance({ backAccessory: e.target.value as CharacterAppearance['backAccessory'] })}
                    className="w-full rounded bg-black/45 border border-white/15 px-2 py-1 text-xs text-white outline-none"
                  >
                    {BACK_ACCESSORIES.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="block space-y-1 text-[11px] text-slate-300">
                <span>Hand Prop</span>
                <select
                  value={a.handProp}
                  onChange={(e) => props.onUpdateAppearance({ handProp: e.target.value as CharacterAppearance['handProp'] })}
                  className="w-full rounded bg-black/45 border border-white/15 px-2 py-1 text-xs text-white outline-none"
                >
                  {HAND_PROPS.map((s) => (
                    <option key={s.value} value={s.value}>{s.label}</option>
                  ))}
                </select>
              </label>
              <SwatchRow label="Accessory Color" value={a.accessoryColor} swatches={['#f59e0b', '#38bdf8', '#10b981', '#ec4899', '#a855f7', '#e2e8f0']} onChange={(accessoryColor) => props.onUpdateAppearance({ accessoryColor })} />
            </div>
          </div>
        )}

        {/* VOICE STUDIO TAB (Clean 11:37 Single-Engine Native Voices) */}
        {tab === 'voice' && (
          <div className="space-y-4">
            {/* Per-Character Voice ON / OFF Switch */}
            <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-black/40 border border-white/10">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">
                  {activeCharacter.name} Voice
                </div>
                <div className="text-[10px] text-slate-400 leading-snug">
                  {activeCharacter.voice.enabled === false
                    ? 'OFF — no prompts are sent to TTS; gestures & moods still run.'
                    : 'ON — speaks with selected voice, accent, and emotions.'}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={activeCharacter.voice.enabled !== false}
                aria-label={`Toggle voice for ${activeCharacter.name}`}
                onClick={() => props.onToggleCharacterVoice(activeCharacter.id)}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-semibold border shrink-0 cursor-pointer transition-colors ${
                  activeCharacter.voice.enabled === false
                    ? 'bg-rose-500/20 border-rose-400/50 text-rose-200 hover:bg-rose-500/30'
                    : 'bg-emerald-500/25 border-emerald-400/60 text-emerald-100 hover:bg-emerald-500/35'
                }`}
              >
                {activeCharacter.voice.enabled === false ? (
                  <>
                    <VolumeX className="w-3.5 h-3.5" /> OFF
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5" /> ON
                  </>
                )}
              </button>
            </div>

            {/* Per-Character Hookable ASMR Sound */}
            {(() => {
              const asmrCfg: CharacterAsmrConfig = activeCharacter.asmr ?? {
                enabled: true,
                preset: 'softChime',
                volume: 0.45,
              };
              const voiceMuted = activeCharacter.voice.enabled === false;
              return (
                <div className="space-y-2 p-2.5 rounded-lg bg-black/35 border border-white/10">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-white truncate">
                        Character ASMR Sound
                      </div>
                      <div className="text-[10px] text-slate-400 leading-snug">
                        {voiceMuted
                          ? 'Muted with Voice OFF (emote ASMR still plays).'
                          : 'Plays softly when this character speaks or reacts.'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => props.onUpdateAsmr({ enabled: !asmrCfg.enabled })}
                      className={`px-2 py-1 rounded text-[10px] font-semibold border shrink-0 cursor-pointer ${
                        asmrCfg.enabled && !voiceMuted
                          ? 'bg-sky-500/25 border-sky-400/50 text-sky-200'
                          : 'bg-white/[0.06] border-white/15 text-slate-400'
                      }`}
                    >
                      {voiceMuted ? 'Muted' : asmrCfg.enabled ? 'ON' : 'OFF'}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <select
                      value={asmrCfg.preset}
                      onChange={(e) => {
                        const preset = e.target.value as AsmrSoundPreset;
                        props.onUpdateAsmr({ preset, enabled: preset !== 'none' });
                        if (preset !== 'none' && (preset !== 'custom' || asmrCfg.customAudioDataUrl)) {
                          asmrEngine.playPreset(preset, asmrCfg.volume, asmrCfg.customAudioDataUrl);
                        }
                      }}
                      className="flex-1 min-w-0 rounded bg-black/50 border border-white/15 px-2 py-1.5 text-[11px] text-white outline-none focus:border-amber-400"
                    >
                      {ASMR_SOUND_PRESETS.map((p) => (
                        <option key={p.value} value={p.value}>
                          {p.label} — {p.hint}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        asmrEngine.playPreset(
                          asmrCfg.preset === 'none' ? 'softChime' : asmrCfg.preset,
                          asmrCfg.volume,
                          asmrCfg.customAudioDataUrl
                        )
                      }
                      className="px-2 py-1.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-medium text-white shrink-0 cursor-pointer"
                      title="Preview ASMR sound"
                    >
                      <Play className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2 text-[10px] text-slate-300">
                    <span>Level</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={asmrCfg.volume}
                      onChange={(e) => props.onUpdateAsmr({ volume: Number(e.target.value) })}
                      className="studio-slider flex-1"
                    />
                    <span className="font-mono tabular-nums text-white w-8 text-right">
                      {Math.round(asmrCfg.volume * 100)}%
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      ref={asmrFileInputRef}
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        setAsmrError(null);
                        void readAudioFileAsDataUrl(file)
                          .then((dataUrl) => {
                            props.onUpdateAsmr({
                              enabled: true,
                              preset: 'custom',
                              customAudioDataUrl: dataUrl,
                              customAudioName: file.name.slice(0, 32),
                            });
                            asmrEngine.playPreset('custom', asmrCfg.volume, dataUrl);
                          })
                          .catch((err: unknown) => {
                            setAsmrError(err instanceof Error ? err.message : 'Upload failed.');
                          });
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => asmrFileInputRef.current?.click()}
                      className="flex items-center gap-1 px-2 py-1 rounded bg-white/10 hover:bg-white/18 text-[10px] text-slate-200 cursor-pointer"
                    >
                      <Upload className="w-3 h-3" />
                      {asmrCfg.customAudioName ? `Clip: ${asmrCfg.customAudioName}` : 'Upload Custom ASMR'}
                    </button>
                    {asmrCfg.customAudioDataUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          props.onUpdateAsmr({
                            preset: 'softChime',
                            customAudioDataUrl: undefined,
                            customAudioName: undefined,
                          })
                        }
                        className="text-[10px] text-slate-400 hover:text-rose-300 cursor-pointer ml-auto"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                  {asmrError && <p className="text-[10px] text-rose-400">{asmrError}</p>}
                </div>
              );
            })()}

            {/* Native Language & Regional Accent */}
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-white">Language & Native Accent</div>
              <select
                value={activeCharacter.voice.accent ?? 'en-US'}
                onChange={(e) => {
                  const nextAccent = e.target.value as VoiceAccent;
                  props.onUpdateVoice({ accent: nextAccent });
                  const match = VOICE_ACCENTS.find((item) => item.value === nextAccent);
                  if (match) setParagraph(match.sampleLine);
                }}
                className="w-full rounded-lg bg-black/50 border border-white/15 px-2.5 py-2 text-xs text-white outline-none focus:border-amber-400"
              >
                {(
                  [
                    'English',
                    'Indian Regional',
                    'East & SE Asian',
                    'Middle East & Africa',
                    'European & Americas',
                  ] as const
                ).map((group) => (
                  <optgroup key={group} label={group}>
                    {VOICE_ACCENTS.filter((item) => item.group === group).map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <p className="text-[10px] text-slate-400 leading-snug">
                Reads with authentic native cadence and held mood emotions—never sing-songy.
              </p>
            </div>

            {/* Voice Gender & Age Group */}
            <div className="space-y-2.5 pt-2 border-t border-white/10">
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-white">Voice Gender</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {VOICE_GENDERS.map((g) => {
                    const active = (activeCharacter.voice.gender ?? 'neutral') === g.value;
                    return (
                      <button
                        key={g.value}
                        type="button"
                        onClick={() => props.onUpdateVoice({ gender: g.value })}
                        className={`py-1.5 rounded-md text-[11px] font-medium border cursor-pointer transition-colors ${
                          active
                            ? 'bg-amber-500 border-amber-400 text-slate-950 font-semibold'
                            : 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {g.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-white">Age Group</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {VOICE_AGE_GROUPS.map((age) => {
                    const active = (activeCharacter.voice.ageGroup ?? 'youngAdult') === age.value;
                    return (
                      <button
                        key={age.value}
                        type="button"
                        onClick={() => props.onUpdateVoice({ ageGroup: age.value })}
                        title={age.hint}
                        className={`py-1.5 px-1 rounded-md text-[11px] font-medium border cursor-pointer transition-colors ${
                          active
                            ? 'bg-amber-500 border-amber-400 text-slate-950 font-semibold'
                            : 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        {age.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Voice & Emotion Presets (Categorized: Just Chatting / Gaming / Character) */}
            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">Voice & Emotion Presets</span>
                <span className="text-[10px] text-slate-400">Works offline & AI</span>
              </div>
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    { id: 'justChatting', label: 'Chatting' },
                    { id: 'gaming', label: 'Gaming' },
                    { id: 'character', label: 'Character' },
                    { id: 'all', label: 'All' },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setPresetCategory(cat.id)}
                    className={`py-1 px-1 rounded text-[10px] font-medium border cursor-pointer transition-colors ${
                      presetCategory === cat.id
                        ? 'bg-amber-500/90 border-amber-400 text-slate-950 font-semibold'
                        : 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(VOICE_MOD_PRESETS) as VoiceModPreset[])
                  .filter((key) =>
                    presetCategory === 'all' ? true : VOICE_MOD_PRESETS[key].category === presetCategory
                  )
                  .map((key) => {
                    const p = VOICE_MOD_PRESETS[key];
                    const active = (activeCharacter.voice.modulation?.preset ?? 'natural') === key;
                    return (
                      <button
                        key={key}
                        onClick={() => {
                          props.onUpdateVoice({
                            pitch: p.ttsPitch,
                            rate: p.ttsRate,
                            modulation: { ...p.mod },
                          });
                        }}
                        className={`p-2 rounded-lg text-left border cursor-pointer transition-colors ${
                          active
                            ? 'bg-amber-500/20 border-amber-400 text-white'
                            : 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/10'
                        }`}
                      >
                        <div className="text-[11px] font-semibold truncate">{p.label}</div>
                        <div className="text-[10px] text-slate-400 truncate">{p.description}</div>
                      </button>
                    );
                  })}
              </div>
            </div>

            {/* Volume + Save + Read Aloud Test */}
            <div className="space-y-2.5 pt-2 border-t border-white/10">
              <SliderRow
                label="Voice Volume"
                value={activeCharacter.voice.volume}
                min={0}
                max={1}
                step={0.05}
                onChange={(volume) => props.onUpdateVoice({ volume })}
              />

              <button
                onClick={props.onSaveVoiceProfile}
                className="w-full flex items-center justify-center gap-1.5 py-2 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                {props.voiceSavedFlash ? `Saved for ${activeCharacter.name}` : `Save Voice for ${activeCharacter.name}`}
              </button>

              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-[11px] text-slate-300">
                  <span className="font-medium text-white">Test Gamer Read-Aloud</span>
                  <button
                    type="button"
                    onClick={() => {
                      const match = VOICE_ACCENTS.find(
                        (item) => item.value === (activeCharacter.voice.accent ?? 'en-US')
                      );
                      if (match) setParagraph(match.sampleLine);
                    }}
                    className="text-[10px] text-amber-400 hover:text-amber-300 cursor-pointer"
                  >
                    Load accent line
                  </button>
                </div>
                <textarea
                  value={paragraph}
                  onChange={(e) => setParagraph(e.target.value)}
                  rows={3}
                  placeholder="Type anything in English, Hindi, Odia, Korean, Japanese, etc..."
                  className="w-full rounded-lg bg-black/45 border border-white/15 px-2.5 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-amber-400 resize-none"
                />
                <div className="flex gap-1.5">
                  <button
                    onClick={() => props.onSpeakText(activeCharacter.id, paragraph)}
                    className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-md bg-white/12 hover:bg-white/20 text-xs font-medium text-white cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" /> Read Aloud
                  </button>
                  <button
                    type="button"
                    disabled={props.savingWav}
                    onClick={() => void props.onSaveLineWav(paragraph)}
                    title="Download this line as a .WAV file"
                    aria-label="Download line as WAV"
                    className="px-3 py-2 rounded-md bg-white/10 hover:bg-white/20 disabled:opacity-50 text-xs text-slate-100 cursor-pointer flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  {props.speakingCharacterId && (
                    <button
                      onClick={props.onStopSpeech}
                      className="px-3.5 py-2 rounded-md bg-rose-600 hover:bg-rose-500 text-xs font-medium text-white cursor-pointer"
                    >
                      Stop
                    </button>
                  )}
                </div>
                {props.voiceStatusNote && (
                  <p className="text-[11px] text-amber-300 flex items-start gap-1.5 leading-snug">
                    <Volume2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    <span>{props.voiceStatusNote}</span>
                  </p>
                )}
              </div>
            </div>

            {/* Local Open-Source TTS Server (Zero API Quota) */}
            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                  <Server className="w-3.5 h-3.5 text-amber-400" />
                  <span>Local Open-Source TTS</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextEnabled = !props.localTtsConfig.enabled;
                    props.onUpdateLocalTts({ enabled: nextEnabled });
                    setLocalTtsResult(null);
                  }}
                  className={`px-2.5 py-1 rounded text-[10px] font-semibold border cursor-pointer transition-colors ${
                    props.localTtsConfig.enabled
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                      : 'bg-white/[0.05] border-white/15 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {props.localTtsConfig.enabled ? 'Connected' : 'Use Local'}
                </button>
              </div>
              <p className="text-[10px] text-slate-400 leading-snug">
                Run Kokoro-82M, Qwen3-TTS, CosyVoice 2, or Svara-TTS on your own PC with zero daily limits.
              </p>

              {props.localTtsConfig.enabled && (
                <div className="space-y-2 rounded-lg bg-black/35 border border-white/10 p-2.5">
                  <label className="block space-y-1 text-[10px] text-slate-300">
                    <span>Engine</span>
                    <select
                      value={props.localTtsConfig.engine}
                      onChange={(e) => {
                        const nextEngine = e.target.value as LocalTtsEngine;
                        const meta = LOCAL_TTS_ENGINES.find((item) => item.id === nextEngine);
                        props.onUpdateLocalTts({
                          engine: nextEngine,
                          serverUrl: meta?.defaultUrl ?? props.localTtsConfig.serverUrl,
                          model: meta?.defaultModel ?? props.localTtsConfig.model,
                          voiceName: meta?.defaultVoice ?? '',
                        });
                        setLocalTtsResult(null);
                      }}
                      className="w-full rounded bg-black/55 border border-white/15 px-2 py-1.5 text-[11px] text-white outline-none focus:border-amber-400"
                    >
                      {LOCAL_TTS_ENGINES.map((eng) => (
                        <option key={eng.id} value={eng.id}>
                          {eng.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="text-[10px] text-slate-400 leading-snug">
                    {LOCAL_TTS_ENGINES.find((eng) => eng.id === props.localTtsConfig.engine)?.hint}
                  </p>

                  <label className="block space-y-1 text-[10px] text-slate-300">
                    <span>Server URL</span>
                    <input
                      type="url"
                      value={props.localTtsConfig.serverUrl}
                      onChange={(e) => {
                        props.onUpdateLocalTts({ serverUrl: e.target.value });
                        setLocalTtsResult(null);
                      }}
                      placeholder="http://127.0.0.1:8880"
                      className="w-full rounded bg-black/55 border border-white/15 px-2 py-1.5 text-[11px] text-white placeholder-slate-500 outline-none focus:border-amber-400"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="block space-y-1 text-[10px] text-slate-300">
                      <span>Voice ID (optional)</span>
                      <input
                        type="text"
                        value={props.localTtsConfig.voiceName}
                        onChange={(e) => props.onUpdateLocalTts({ voiceName: e.target.value })}
                        placeholder={props.localTtsConfig.engine === 'kokoro' ? 'af_heart' : 'auto'}
                        className="w-full rounded bg-black/55 border border-white/15 px-2 py-1.5 text-[11px] text-white placeholder-slate-500 outline-none focus:border-amber-400"
                      />
                    </label>
                    <label className="block space-y-1 text-[10px] text-slate-300">
                      <span>Model ID</span>
                      <input
                        type="text"
                        value={props.localTtsConfig.model}
                        onChange={(e) => props.onUpdateLocalTts({ model: e.target.value })}
                        placeholder="kokoro"
                        className="w-full rounded bg-black/55 border border-white/15 px-2 py-1.5 text-[11px] text-white placeholder-slate-500 outline-none focus:border-amber-400"
                      />
                    </label>
                  </div>

                  <button
                    type="button"
                    disabled={localTtsTesting}
                    onClick={async () => {
                      setLocalTtsTesting(true);
                      setLocalTtsResult(null);
                      const res = await props.onTestLocalTts();
                      setLocalTtsResult(res);
                      setLocalTtsTesting(false);
                    }}
                    className="w-full py-1.5 rounded bg-white/12 hover:bg-white/20 disabled:opacity-50 text-[11px] font-medium text-white cursor-pointer"
                  >
                    {localTtsTesting ? 'Testing connection…' : 'Test Local Server'}
                  </button>

                  {localTtsResult && (
                    <p
                      className={`text-[10px] leading-snug ${
                        localTtsResult.ok ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      {localTtsResult.message}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Compact optional custom soundbite upload/record */}
            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="text-[11px] font-medium text-slate-300">Optional Voice Clip</div>
              <input
                ref={voiceFileRef}
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void props.onUploadVoiceFile(file);
                  e.target.value = '';
                }}
              />
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => voiceFileRef.current?.click()}
                  className="flex items-center justify-center gap-1.5 py-1.5 rounded-md bg-white/8 hover:bg-white/15 text-[11px] text-slate-200 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" /> Upload Clip
                </button>
                <button
                  onClick={() =>
                    props.isRecordingSample
                      ? void props.onStopRecordSample()
                      : void props.onStartRecordSample()
                  }
                  className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md text-[11px] font-medium cursor-pointer ${
                    props.isRecordingSample
                      ? 'bg-rose-600 text-white'
                      : 'bg-white/8 hover:bg-white/15 text-slate-200'
                  }`}
                >
                  {props.isRecordingSample ? <Square className="w-3 h-3" /> : <Mic className="w-3.5 h-3.5" />}
                  {props.isRecordingSample ? 'Stop Clip' : 'Record Clip'}
                </button>
              </div>
              {activeCharacter.voice.sampleName && (
                <div className="flex items-center justify-between gap-2 p-2 rounded-md bg-black/40 border border-white/10 text-[11px]">
                  <span className="truncate text-slate-200">{activeCharacter.voice.sampleName}</span>
                  <button
                    onClick={props.onPlayVoiceSample}
                    className="flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500 text-slate-950 font-medium shrink-0 cursor-pointer"
                  >
                    <Play className="w-3 h-3" /> Play
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </FloatingPanel>
  );
}
