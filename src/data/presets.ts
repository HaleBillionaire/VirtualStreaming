import type {
  BackAccessory,
  BodyBuild,
  CharacterAppearance,
  EyeStyle,
  HairStyle,
  HandProp,
  HeadAccessory,
  HotkeyBinding,
  OutfitStyle,
  StageTheme,
  VTuberCharacter,
} from '../types/vtuber';

export const DEFAULT_CHARACTERS: VTuberCharacter[] = [
  {
    id: 'char-sora',
    name: 'Sora',
    role: 'Evening Stream Host',
    bio: 'Warm, quick-witted co-host who keeps chat moving with expressive reactions.',
    onStage: true,
    position: { x: -1.15, z: 0 },
    facingYaw: 0.18,
    appearance: {
      skinTone: '#f2ccb0',
      eyeColor: '#2563eb',
      eyeStyle: 'round',
      build: 'standard',
      heightScale: 1.0,
      hairStyle: 'twinTails',
      hairColor: '#1e293b',
      hairHighlight: '#38bdf8',
      outfit: 'streetJacket',
      outfitPrimary: '#243047',
      outfitSecondary: '#f59e0b',
      bottomColor: '#161b26',
      shoeColor: '#e2e8f0',
      headAccessory: 'headphones',
      accessoryColor: '#f59e0b',
      backAccessory: 'floatingOrb',
      handProp: 'microphone',
      blush: 0.35,
      browThickness: 1.0,
    },
    mood: { happiness: 42, anger: 0, sadness: 0, surprise: 0 },
    voice: { voiceURI: '', pitch: 1.15, rate: 1.02, volume: 0.9 },
    greeting: 'Welcome back everyone! Kairo Stage is live and ready.',
  },
  {
    id: 'char-ren',
    name: 'Ren',
    role: 'Tech & Music Co-Host',
    bio: 'Laid-back audio tinkerer with deadpan humor and crisp synth style.',
    onStage: true,
    position: { x: 1.15, z: 0.15 },
    facingYaw: -0.22,
    appearance: {
      skinTone: '#e8b896',
      eyeColor: '#10b981',
      eyeStyle: 'sharp',
      build: 'tall',
      heightScale: 1.06,
      hairStyle: 'spiky',
      hairColor: '#3f2e3e',
      hairHighlight: '#f97316',
      outfit: 'hoodie',
      outfitPrimary: '#2f3542',
      outfitSecondary: '#10b981',
      bottomColor: '#1b1f29',
      shoeColor: '#cbd5e1',
      headAccessory: 'visor',
      accessoryColor: '#10b981',
      backAccessory: 'backpack',
      handProp: 'gamepad',
      blush: 0.15,
      browThickness: 1.25,
    },
    mood: { happiness: 22, anger: 0, sadness: 0, surprise: 0 },
    voice: { voiceURI: '', pitch: 0.85, rate: 0.98, volume: 0.9 },
    greeting: 'Audio levels look clean. Drop a message in chat and let us react!',
  },
  {
    id: 'char-mika',
    name: 'Mika',
    role: 'Cozy Storyteller',
    bio: 'Soft-spoken lore reader who brings calm energy to late-night streams.',
    onStage: false,
    position: { x: 0, z: -0.6 },
    facingYaw: 0,
    appearance: {
      skinTone: '#f6d8c3',
      eyeColor: '#d97706',
      eyeStyle: 'gentle',
      build: 'slim',
      heightScale: 0.96,
      hairStyle: 'longWave',
      hairColor: '#6d4c41',
      hairHighlight: '#f59e0b',
      outfit: 'sweater',
      outfitPrimary: '#b45309',
      outfitSecondary: '#fef3c7',
      bottomColor: '#292524',
      shoeColor: '#78350f',
      headAccessory: 'glasses',
      accessoryColor: '#d6d3d1',
      backAccessory: 'cape',
      handProp: 'mug',
      blush: 0.45,
      browThickness: 0.9,
    },
    mood: { happiness: 55, anger: 0, sadness: 0, surprise: 0 },
    voice: { voiceURI: '', pitch: 1.05, rate: 0.92, volume: 0.9 },
    greeting: 'Grab something warm and settle in for tonight’s reading.',
  },
];

export const DEFAULT_HOTKEYS: HotkeyBinding[] = [
  { id: 'mood-neutral', label: 'Neutral Mood', key: '1', category: 'mood' },
  { id: 'mood-happy', label: 'Happy Mood', key: '2', category: 'mood' },
  { id: 'mood-angry', label: 'Angry Mood', key: '3', category: 'mood' },
  { id: 'mood-sad', label: 'Sad Mood', key: '4', category: 'mood' },
  { id: 'mood-surprised', label: 'Surprised Expression', key: '5', category: 'mood' },
  { id: 'mood-smug', label: 'Playful / Focused', key: '6', category: 'mood' },
  { id: 'act-wave', label: 'Wave Hand', key: 'Q', category: 'action' },
  { id: 'act-jump', label: 'Jump', key: 'E', category: 'action' },
  { id: 'act-spin', label: 'Spin Dance', key: 'R', category: 'action' },
  { id: 'act-nod', label: 'Nod Agree', key: 'F', category: 'action' },
  { id: 'act-cheer', label: 'Cheer', key: 'T', category: 'action' },
  { id: 'studio-cycle', label: 'Switch Active Character', key: 'Tab', category: 'studio' },
  { id: 'studio-cam', label: 'Toggle Webcam Tracking', key: 'C', category: 'studio' },
  { id: 'studio-mic', label: 'Toggle Mic Lip-Sync', key: 'V', category: 'studio' },
  { id: 'studio-bg', label: 'Cycle Background', key: 'G', category: 'studio' },
  { id: 'studio-hud', label: 'Hide / Show UI', key: 'H', category: 'studio' },
];

export const SKIN_TONES = ['#fce4d2', '#f2ccb0', '#e8b896', '#d69d72', '#b07850', '#7e4e32'];
export const EYE_COLORS = ['#2563eb', '#10b981', '#d97706', '#dc2626', '#6366f1', '#14b8a6', '#475569'];
export const HAIR_COLORS = ['#1e293b', '#3f2e3e', '#6d4c41', '#b45309', '#e2e8f0', '#991b1b', '#0f766e', '#1d4ed8', '#be185d'];
export const OUTFIT_COLORS = ['#243047', '#2f3542', '#7f1d1d', '#14532d', '#78350f', '#f8fafc', '#18181b', '#1e3a5f', '#4c1d95', '#0f766e'];

export const HAIR_STYLES: { value: HairStyle; label: string }[] = [
  { value: 'bob', label: 'Bob Cut' },
  { value: 'ponytail', label: 'Ponytail' },
  { value: 'twinTails', label: 'Twin Tails' },
  { value: 'spiky', label: 'Spiky' },
  { value: 'longWave', label: 'Long Wave' },
  { value: 'shortCrop', label: 'Short Crop' },
  { value: 'curly', label: 'Curly' },
];

export const OUTFIT_STYLES: { value: OutfitStyle; label: string }[] = [
  { value: 'streetJacket', label: 'Street Jacket' },
  { value: 'hoodie', label: 'Hoodie' },
  { value: 'blazer', label: 'Blazer' },
  { value: 'sweater', label: 'Knit Sweater' },
  { value: 'dress', label: 'Stage Dress' },
  { value: 'cyberVest', label: 'Tactical Vest' },
];

export const HEAD_ACCESSORIES: { value: HeadAccessory; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'headphones', label: 'Headphones' },
  { value: 'catEars', label: 'Cat Ears' },
  { value: 'glasses', label: 'Glasses' },
  { value: 'visor', label: 'Visor' },
  { value: 'beanie', label: 'Beanie' },
  { value: 'halo', label: 'Halo' },
  { value: 'horns', label: 'Horns' },
  { value: 'crown', label: 'Crown' },
  { value: 'ribbon', label: 'Ribbon' },
];

export const BACK_ACCESSORIES: { value: BackAccessory; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'backpack', label: 'Backpack' },
  { value: 'wings', label: 'Wings' },
  { value: 'cape', label: 'Cape' },
  { value: 'floatingOrb', label: 'Drone Orb' },
];

export const HAND_PROPS: { value: HandProp; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'microphone', label: 'Microphone' },
  { value: 'gamepad', label: 'Gamepad' },
  { value: 'wand', label: 'Staff / Wand' },
  { value: 'mug', label: 'Coffee Mug' },
];

export const EYE_STYLES: { value: EyeStyle; label: string }[] = [
  { value: 'round', label: 'Round' },
  { value: 'sharp', label: 'Sharp' },
  { value: 'gentle', label: 'Gentle' },
  { value: 'starry', label: 'Starry' },
];

export const BODY_BUILDS: { value: BodyBuild; label: string }[] = [
  { value: 'slim', label: 'Slim' },
  { value: 'standard', label: 'Standard' },
  { value: 'chibi', label: 'Chibi' },
  { value: 'tall', label: 'Tall' },
];

export const STAGE_THEMES: { value: StageTheme; label: string; description: string }[] = [
  { value: 'studio', label: 'Broadcast Studio', description: 'Warm cyclorama stage with softboxes' },
  { value: 'rooftop', label: 'Twilight Rooftop', description: 'Open night horizon with cool rim lights' },
  { value: 'courtyard', label: 'Daylight Plaza', description: 'Bright natural sky and soft sun' },
  { value: 'green', label: 'Chroma Green', description: '#00B140 key background for OBS' },
  { value: 'blue', label: 'Chroma Blue', description: '#0047BB key background for OBS' },
  { value: 'transparent', label: 'Transparent Alpha', description: 'Zero-background OBS Browser Source' },
];

export const STAGE_CYCLE_ORDER: StageTheme[] = [
  'studio',
  'rooftop',
  'courtyard',
  'green',
  'blue',
  'transparent',
];

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Explicit local prompt-to-character builder (used only when the user clicks "Local Quick Build"
 * offline without invoking the Gemini server route).
 */
export function buildCharacterLocallyFromPrompt(prompt: string): VTuberCharacter {
  const lower = prompt.toLowerCase();
  const h = hashString(prompt + Date.now().toString().slice(-3));

  const pickColor = (map: Record<string, string>, fallback: string) => {
    for (const [kw, hex] of Object.entries(map)) {
      if (lower.includes(kw)) return hex;
    }
    return fallback;
  };

  const colorMap: Record<string, string> = {
    crimson: '#991b1b',
    red: '#dc2626',
    blue: '#2563eb',
    navy: '#1e3a5f',
    cobalt: '#1d4ed8',
    green: '#15803d',
    emerald: '#059669',
    mint: '#14b8a6',
    gold: '#d97706',
    amber: '#f59e0b',
    yellow: '#eab308',
    orange: '#ea580c',
    purple: '#6d28d9',
    violet: '#7c3aed',
    pink: '#db2777',
    rose: '#e11d48',
    white: '#e2e8f0',
    silver: '#cbd5e1',
    black: '#18181b',
    brown: '#6d4c41',
    teal: '#0f766e',
  };

  const hairStyle: HairStyle = lower.includes('twin')
    ? 'twinTails'
    : lower.includes('pony')
      ? 'ponytail'
      : lower.includes('spiky') || lower.includes('spike')
        ? 'spiky'
        : lower.includes('long') || lower.includes('wave')
          ? 'longWave'
          : lower.includes('curly') || lower.includes('afro')
            ? 'curly'
            : lower.includes('short') || lower.includes('crop')
              ? 'shortCrop'
              : HAIR_STYLES[h % HAIR_STYLES.length].value;

  const outfit: OutfitStyle = lower.includes('hoodie')
    ? 'hoodie'
    : lower.includes('blazer') || lower.includes('suit') || lower.includes('formal')
      ? 'blazer'
      : lower.includes('sweater') || lower.includes('knit') || lower.includes('cozy')
        ? 'sweater'
        : lower.includes('dress') || lower.includes('gown')
          ? 'dress'
          : lower.includes('vest') || lower.includes('tactical') || lower.includes('cyber')
            ? 'cyberVest'
            : OUTFIT_STYLES[h % OUTFIT_STYLES.length].value;

  const headAccessory: HeadAccessory = lower.includes('cat') || lower.includes('neko') || lower.includes('fox')
    ? 'catEars'
    : lower.includes('headphone') || lower.includes('dj')
      ? 'headphones'
      : lower.includes('glass') || lower.includes('nerd') || lower.includes('professor')
        ? 'glasses'
        : lower.includes('halo') || lower.includes('angel')
          ? 'halo'
          : lower.includes('horn') || lower.includes('demon') || lower.includes('dragon')
            ? 'horns'
            : lower.includes('crown') || lower.includes('royal') || lower.includes('king') || lower.includes('queen')
              ? 'crown'
              : lower.includes('beanie') || lower.includes('hat')
                ? 'beanie'
                : lower.includes('visor') || lower.includes('cyber') || lower.includes('sci-fi')
                  ? 'visor'
                  : lower.includes('ribbon') || lower.includes('bow')
                    ? 'ribbon'
                    : HEAD_ACCESSORIES[h % HEAD_ACCESSORIES.length].value;

  const backAccessory: BackAccessory = lower.includes('wing') || lower.includes('angel') || lower.includes('fairy')
    ? 'wings'
    : lower.includes('cape') || lower.includes('wizard') || lower.includes('hero')
      ? 'cape'
      : lower.includes('backpack') || lower.includes('school') || lower.includes('travel')
        ? 'backpack'
        : lower.includes('drone') || lower.includes('orb') || lower.includes('bot')
          ? 'floatingOrb'
          : 'none';

  const handProp: HandProp = lower.includes('mic') || lower.includes('singer') || lower.includes('host')
    ? 'microphone'
    : lower.includes('wand') || lower.includes('mage') || lower.includes('magic')
      ? 'wand'
      : lower.includes('game') || lower.includes('controller')
        ? 'gamepad'
        : lower.includes('mug') || lower.includes('coffee') || lower.includes('tea')
          ? 'mug'
          : 'none';

  const build: BodyBuild = lower.includes('chibi') || lower.includes('tiny') || lower.includes('cute')
    ? 'chibi'
    : lower.includes('tall')
      ? 'tall'
      : lower.includes('slim')
        ? 'slim'
        : 'standard';

  const names = ['Kira', 'Taro', 'Nora', 'Zane', 'Hana', 'Theo', 'Yuki', 'Jules', 'Milo', 'Aoi'];
  const name = names[h % names.length];

  const hairColor = pickColor(colorMap, HAIR_COLORS[h % HAIR_COLORS.length]);
  const outfitPrimary = pickColor(
    {
      hoodie: '#2f3542',
      blazer: '#1e293b',
      dress: '#7f1d1d',
      ...colorMap,
    },
    OUTFIT_COLORS[(h >> 2) % OUTFIT_COLORS.length]
  );

  const appearance: CharacterAppearance = {
    skinTone: SKIN_TONES[h % SKIN_TONES.length],
    eyeColor: EYE_COLORS[(h >> 3) % EYE_COLORS.length],
    eyeStyle: lower.includes('fierce') || lower.includes('sharp') ? 'sharp' : lower.includes('star') ? 'starry' : 'round',
    build,
    heightScale: build === 'chibi' ? 0.88 : build === 'tall' ? 1.09 : 1.0,
    hairStyle,
    hairColor,
    hairHighlight: EYE_COLORS[(h >> 1) % EYE_COLORS.length],
    outfit,
    outfitPrimary,
    outfitSecondary: lower.includes('gold') ? '#f59e0b' : '#f97316',
    bottomColor: '#1f2430',
    shoeColor: '#e2e8f0',
    headAccessory,
    accessoryColor: '#f59e0b',
    backAccessory,
    handProp,
    blush: lower.includes('shy') || lower.includes('cute') ? 0.6 : 0.25,
    browThickness: lower.includes('bold') || lower.includes('angry') ? 1.35 : 1.0,
  };

  return {
    id: `char-${Date.now()}-${h % 999}`,
    name,
    role: 'Custom Avatar',
    bio: prompt.slice(0, 120),
    onStage: true,
    position: { x: ((h % 3) - 1) * 1.15, z: -0.2 },
    facingYaw: 0,
    appearance,
    mood: {
      happiness: lower.includes('happy') || lower.includes('cheerful') ? 80 : 30,
      anger: lower.includes('angry') || lower.includes('grumpy') ? 75 : 0,
      sadness: lower.includes('sad') || lower.includes('melancholy') ? 75 : 0,
      surprise: 0,
    },
    voice: {
      voiceURI: '',
      pitch: build === 'chibi' ? 1.35 : build === 'tall' ? 0.88 : 1.05,
      rate: 1.0,
      volume: 0.9,
    },
    greeting: `Hey everyone, I am ${name}! Ready to jump into the stream.`,
  };
}
