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
export type OutfitStyle =
  | 'hoodie'
  | 'blazer'
  | 'streetJacket'
  | 'sweater'
  | 'dress'
  | 'cyberVest';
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
  | 'visor';
export type BackAccessory = 'none' | 'backpack' | 'wings' | 'cape' | 'floatingOrb';
export type HandProp = 'none' | 'microphone' | 'wand' | 'gamepad' | 'mug';

export type ExpressionAction =
  | 'none'
  | 'wave'
  | 'jump'
  | 'spin'
  | 'nod'
  | 'cheer';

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
  surprise: number; // 0-100 temporary or preset
}

export interface VoiceConfig {
  voiceURI: string;
  pitch: number; // 0.3 - 2.0
  rate: number; // 0.5 - 2.0
  volume: number; // 0.0 - 1.0
}

export interface CharacterAppearance {
  skinTone: string;
  eyeColor: string;
  eyeStyle: EyeStyle;
  build: BodyBuild;
  heightScale: number;
  hairStyle: HairStyle;
  hairColor: string;
  hairHighlight: string;
  outfit: OutfitStyle;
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
}

export interface VTuberCharacter {
  id: string;
  name: string;
  role: string;
  bio: string;
  onStage: boolean;
  position: { x: number; z: number };
  facingYaw: number;
  appearance: CharacterAppearance;
  mood: MoodState;
  voice: VoiceConfig;
  greeting: string;
}

export interface FaceTrackingFrame {
  active: boolean;
  headYaw: number; // -1 to 1
  headPitch: number; // -1 to 1
  headRoll: number; // -1 to 1
  leftBlink: number; // 0 open, 1 closed
  rightBlink: number; // 0 open, 1 closed
  browRaise: number; // -1 furrow, 1 raised
  mouthOpen: number; // 0 closed, 1 open
  micLevel: number; // 0 to 1
}

export interface ChatMessage {
  id: string;
  platform: 'twitch' | 'youtube' | 'local';
  author: string;
  text: string;
  timestamp: number;
  readAloud?: boolean;
}

export interface HotkeyBinding {
  id: string;
  label: string;
  key: string;
  category: 'mood' | 'action' | 'studio';
}

export type DockTab =
  | 'live'
  | 'characters'
  | 'customize'
  | 'voice'
  | 'chat'
  | 'export';

export type CameraPreset = 'front' | 'closeup' | 'wide' | 'side';
