export type CharacterSpecies = 'human' | 'animal' | 'fruit';
export type AnimalKind = 'fox' | 'cat' | 'bunny' | 'bear' | 'frog' | 'shiba';
export type FruitKind = 'strawberry' | 'pineapple' | 'avocado' | 'orange' | 'peach' | 'watermelon';

export type EyeStyle = 'round' | 'sharp' | 'gentle' | 'starry';
export type BodyBuild = 'slim' | 'standard' | 'chibi' | 'tall';
export type HairStyle =
  | 'bob'
  | 'ponytail'
  | 'spiky'
  | 'twinTails'
  | 'longWave'
  | 'shortCrop'
  | 'curly';
export type BangStyle = 'straight' | 'swept' | 'parted' | 'spiky';
export type OutfitStyle =
  | 'hoodie'
  | 'blazer'
  | 'streetJacket'
  | 'sweater'
  | 'dress'
  | 'cyberVest'
  | 'kimono'
  | 'idolSkirt'
  | 'arcaneMage';
export type SleeveStyle = 'full' | 'short' | 'sleeveless';

export type HeadAccessory =
  | 'none'
  | 'catEars'
  | 'headphones'
  | 'glasses'
  | 'halo'
  | 'horns'
  | 'crown'
  | 'beanie'
  | 'ribbon'
  | 'visor'
  | 'runeHalo';
export type BackAccessory =
  | 'none'
  | 'backpack'
  | 'wings'
  | 'cape'
  | 'floatingOrb'
  | 'starCape'
  | 'orbitOrbs';
export type HandProp =
  | 'none'
  | 'microphone'
  | 'wand'
  | 'gamepad'
  | 'mug'
  | 'arcaneOrb';

export type ExpressionAction =
  | 'none'
  | 'wave'
  | 'waveLeft'
  | 'raiseRight'
  | 'raiseLeft'
  | 'peace'
  | 'jump'
  | 'spin'
  | 'nod'
  | 'cheer'
  | 'bow';

export type EmoteType = 'like' | 'subscribe' | 'follow' | 'cheer' | 'heart';

export type AsmrSoundPreset =
  | 'none'
  | 'softChime'
  | 'whisperBrush'
  | 'woodenTap'
  | 'crinkleSpark'
  | 'crystalPurr'
  | 'bubblePop'
  | 'catBell'
  | 'pixelBeep'
  | 'custom';

export interface CharacterAsmrConfig {
  enabled: boolean;
  preset: AsmrSoundPreset;
  volume: number; // 0 to 1
  customAudioDataUrl?: string;
  customAudioName?: string;
}

export interface EmoteCustomConfig {
  customImageDataUrl?: string;
  label?: string;
  viewerMessage?: string; // supports {name} and {platform}
  spokenLine?: string;    // optional spoken text when character voice is ON
  asmrPreset?: AsmrSoundPreset;
  customAsmrDataUrl?: string;
  customAsmrName?: string;
}

export type EmoteCustomizationMap = Partial<Record<EmoteType, EmoteCustomConfig>>;

export type VoiceAccent =
  | 'en-US'
  | 'en-GB'
  | 'en-IN'
  | 'en-ME'
  | 'en-NO'
  | 'en-AF'
  | 'ko-KR'
  | 'ja-JP'
  | 'zh-CN'
  | 'zh-TW'
  | 'vi-VN'
  | 'fil-PH'
  | 'hi-IN-delhi'
  | 'hi-IN-maharashtra'
  | 'or-IN'
  | 'bn-IN'
  | 'ta-IN'
  | 'te-IN'
  | 'mr-IN'
  | 'pa-IN'
  | 'as-IN'
  | 'mni-IN'
  | 'kn-IN'
  | 'ml-IN'
  | 'bho-IN'
  | 'sa-IN'
  | 'ar-SA'
  | 'pt-BR'
  | 'ru-RU'
  | 'es-ES'
  | 'fr-FR'
  | 'de-DE';

export type VoicePresetCategory = 'justChatting' | 'gaming' | 'character';

export type VoiceModPreset =
  | 'noob'
  | 'playful'
  | 'romantic'
  | 'veryRomantic'
  | 'cunning'
  | 'stunning'
  | 'authoritative'
  | 'hypeGamer'
  | 'chillStreamer'
  | 'proEsports'
  | 'funnyTroll'
  | 'shockedReact'
  | 'arcaneMage'
  | 'cozyStory'
  | 'narratorEpic'
  | 'natural'
  | 'anime'
  | 'robotic'
  | 'alien'
  | 'monster'
  | 'chipmunk'
  | 'echoSpirit'
  | 'radio';

export interface VoiceModulation {
  preset: VoiceModPreset;
  pitchShift: number; // -12 to +12 semitones
  robotMix: number; // 0 to 1
  alienWobble: number; // 0 to 1
  echoMix: number; // 0 to 1
  brightness: number; // 0 to 1 (0.5 neutral)
  drive: number; // 0 to 1
}

export type VoiceGender = 'female' | 'male' | 'neutral';

export type VoiceAgeGroup = 'child' | 'teen' | 'youngAdult' | 'adult' | 'senior';

export type StreamPlatform = 'youtube' | 'twitch' | 'kick' | 'facebook' | 'instagram' | 'live';

export type ChannelScope = 'global' | 'dedicated';

export type BadgePlacement = 'above' | 'topLeft' | 'topRight' | 'sideLeft' | 'side' | 'feet';

export interface CharacterChannelBinding {
  mode: ChannelScope;
  platform: StreamPlatform;
  handle: string;
  placement: BadgePlacement;
  customLogoDataUrl?: string;
}

export type CalloutKind =
  | 'chat'
  | 'welcome'
  | 'like'
  | 'subscribe'
  | 'follow'
  | 'cheer'
  | 'heart'
  | 'reply';

export type LiveBroadcastTarget = 'youtube' | 'twitch' | 'kick' | 'obs' | 'custom';

export type SpeechPriorityMode = 'engage' | 'mic' | 'story' | 'chat';

export type SpeechSource = 'engage' | 'mic' | 'story' | 'chat' | 'reply' | 'manual';

export type AudioOutputTarget = 'local' | 'obs' | 'both';

export type VoiceSpeedMode = 'fast' | 'instant' | 'studio';

export interface VoiceConfig {
  enabled?: boolean; // default true; when false, no prompt is ever sent to TTS
  accent: VoiceAccent;
  gender: VoiceGender;
  ageGroup: VoiceAgeGroup;
  speedMode?: VoiceSpeedMode;
  voiceURI: string;
  pitch: number; // 0.3 - 2.0 (fallback SpeechSynthesis only)
  rate: number; // 0.5 - 2.0 (fallback SpeechSynthesis only)
  volume: number; // 0.0 - 1.0
  modulation: VoiceModulation;
  sampleName?: string;
}

export type StageTheme =
  | 'studio'
  | 'rooftop'
  | 'courtyard'
  | 'green'
  | 'blue'
  | 'transparent';

export interface MoodState {
  happiness: number; // 0-100 held continuously
  anger: number; // 0-100 held continuously
  sadness: number; // 0-100 held continuously
  surprise: number; // 0-100 held continuously
}

export interface BodyProportions {
  headScale: number; // 0.75 - 1.4
  torsoWidth: number; // 0.75 - 1.35
  torsoHeight: number; // 0.75 - 1.35
  shoulderWidth: number; // 0.8 - 1.35
  armLength: number; // 0.75 - 1.35
  legLength: number; // 0.7 - 1.4
  limbThickness: number; // 0.75 - 1.35
  eyeSize: number; // 0.75 - 1.35
  eyeSpacing: number; // 0.8 - 1.25
  browHeight: number; // -0.04 to +0.05
  hairLength: number; // 0.65 - 1.45
  hairVolume: number; // 0.75 - 1.35
  skirtFlare: number; // 0.7 - 1.45
}

export interface CharacterAppearance {
  species: CharacterSpecies;
  animalKind: AnimalKind;
  fruitKind: FruitKind;
  skinTone: string;
  eyeColor: string;
  eyeStyle: EyeStyle;
  build: BodyBuild;
  heightScale: number;
  hairStyle: HairStyle;
  bangStyle: BangStyle;
  hairColor: string;
  hairHighlight: string;
  outfit: OutfitStyle;
  sleeveStyle: SleeveStyle;
  outfitPrimary: string;
  outfitSecondary: string;
  bottomColor: string;
  shoeColor: string;
  headAccessory: HeadAccessory;
  accessoryColor: string;
  backAccessory: BackAccessory;
  handProp: HandProp;
  blush: number;
  browThickness: number;
  runeMarkings?: boolean;
  runeColor?: string;
  proportions: BodyProportions;
}

export interface VTuberCharacter {
  id: string;
  name: string;
  role: string;
  bio: string;
  onStage: boolean;
  toggleHotkey?: string;
  position: { x: number; z: number };
  facingYaw: number;
  appearance: CharacterAppearance;
  mood: MoodState;
  voice: VoiceConfig;
  asmr?: CharacterAsmrConfig;
  channel?: CharacterChannelBinding;
  greeting: string;
}

export interface ChatMessage {
  id: string;
  platform: 'twitch' | 'youtube' | 'kick' | 'local';
  author: string;
  text: string;
  timestamp: number;
  readAloud?: boolean;
  isReply?: boolean;
}

export interface HotkeyBinding {
  id: string;
  label: string;
  key: string;
  category: 'mood' | 'action' | 'engage' | 'studio';
}

export type StudioTab = 'store' | 'create' | 'body' | 'hairDress' | 'voice';
export type StreamTab = 'controls' | 'engage' | 'speak' | 'chat' | 'export';

export type CameraPreset = 'front' | 'closeup' | 'wide' | 'side';
