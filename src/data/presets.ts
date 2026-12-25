import type {
  AnimalKind,
  BackAccessory,
  BangStyle,
  BodyBuild,
  BodyProportions,
  CharacterAppearance,
  CharacterSpecies,
  EyeStyle,
  FruitKind,
  HairStyle,
  HandProp,
  HeadAccessory,
  HotkeyBinding,
  OutfitStyle,
  SleeveStyle,
  StageTheme,
  LiveBroadcastTarget,
  SpeechPriorityMode,
  StreamPlatform,
  VoiceAccent,
  VoiceAgeGroup,
  VoiceGender,
  VoiceModulation,
  VoiceModPreset,
  VTuberCharacter,
} from '../types/vtuber';

export const VOICE_GENDERS: { value: VoiceGender; label: string }[] = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
  { value: 'neutral', label: 'Neutral' },
];

export const VOICE_AGE_GROUPS: { value: VoiceAgeGroup; label: string; hint: string }[] = [
  { value: 'child', label: 'Kid', hint: 'Young bright tone' },
  { value: 'teen', label: 'Teen', hint: 'Youthful energetic' },
  { value: 'youngAdult', label: 'Young Adult', hint: 'Streamer default' },
  { value: 'adult', label: 'Adult', hint: 'Warm grounded' },
  { value: 'senior', label: 'Senior', hint: 'Mature wise elder' },
];

export const STREAM_PLATFORMS: { value: StreamPlatform; label: string }[] = [
  { value: 'youtube', label: 'YouTube' },
  { value: 'twitch', label: 'Twitch' },
  { value: 'kick', label: 'Kick' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'live', label: 'Live Stream' },
];

export const PRIORITY_MODES: { value: SpeechPriorityMode; label: string; shortLabel: string; hint: string }[] = [
  { value: 'engage', label: 'Likes & Subs First', shortLabel: 'Subs/Likes', hint: 'Jump welcomes ahead of stories & chat' },
  { value: 'mic', label: 'Mic Reply First', shortLabel: 'Mic Reply', hint: 'Speak what you say on mic immediately' },
  { value: 'story', label: 'Story First', shortLabel: 'Story', hint: 'Finish reading stories without interruption' },
  { value: 'chat', label: 'Chat First', shortLabel: 'Chat', hint: 'Prioritize live viewer chat messages' },
];

export const LIVE_BROADCAST_TARGETS: {
  value: LiveBroadcastTarget;
  label: string;
  defaultIngest: string;
  helpHint: string;
}[] = [
  {
    value: 'youtube',
    label: 'YouTube Live',
    defaultIngest: 'rtmp://a.rtmp.youtube.com/live2',
    helpHint: 'YouTube Studio → Go Live → Stream Settings → copy Stream Key.',
  },
  {
    value: 'twitch',
    label: 'Twitch',
    defaultIngest: 'rtmp://live.twitch.tv/app',
    helpHint: 'Twitch Creator Dashboard → Settings → Stream → Primary Stream Key.',
  },
  {
    value: 'kick',
    label: 'Kick',
    defaultIngest: 'rtmps://fa723fc1b171.global-contribute.live-video.net/app',
    helpHint: 'Kick Creator Dashboard → Settings → Stream URL & Stream Key.',
  },
  {
    value: 'obs',
    label: 'OBS / Streamlabs',
    defaultIngest: '',
    helpHint: 'Add as a Browser Source (1920×1080) with zero lag and alpha transparency.',
  },
  {
    value: 'custom',
    label: 'Custom RTMP',
    defaultIngest: '',
    helpHint: 'Works with Restream, Facebook Live, or any public RTMP/RTMPS ingest URL.',
  },
];

export interface VoiceAccentOption {
  value: VoiceAccent;
  label: string;
  group: 'English' | 'Indian Regional' | 'East Asian' | 'European';
  browserLang: string;
  sampleLine: string;
}

export const VOICE_ACCENTS: VoiceAccentOption[] = [
  {
    value: 'en-US',
    label: 'English — American (US)',
    group: 'English',
    browserLang: 'en-US',
    sampleLine: 'Yo chat! No way we just pulled off that clutch! Smash like if you saw that play!',
  },
  {
    value: 'en-GB',
    label: 'English — British (UK)',
    group: 'English',
    browserLang: 'en-GB',
    sampleLine: 'Right then mates, that boss fight was proper mental! Drop a follow and let’s run it back.',
  },
  {
    value: 'en-IN',
    label: 'English — Indian',
    group: 'English',
    browserLang: 'en-IN',
    sampleLine: 'Bro honestly, that last round was insane! Everyone in chat hit subscribe right now.',
  },
  {
    value: 'hi-IN-delhi',
    label: 'Hindi — Delhi Accent',
    group: 'Indian Regional',
    browserLang: 'hi-IN',
    sampleLine: 'अरे भाई क्या ही तगड़ा क्लच मारा है! चैट, जल्दी से लाइक और सब्सक्राइब ठोक दो यार!',
  },
  {
    value: 'hi-IN-maharashtra',
    label: 'Hindi — Maharashtra / Mumbai',
    group: 'Indian Regional',
    browserLang: 'hi-IN',
    sampleLine: 'अरे बाप रे, एकदम झक्कास गेमप्ले था बॉस! फटाफट लाइक मारो और फॉलो करो!',
  },
  {
    value: 'or-IN',
    label: 'Odia — Native (Odisha)',
    group: 'Indian Regional',
    browserLang: 'or-IN',
    sampleLine: 'ନମସ୍କାର ସାଙ୍ଗମାନେ! ଆଜିର ଗେମ୍ ବହୁତ ଜବରଦସ୍ତ ହେଇଛି, ଲାଇକ୍ ଆଉ ସବସ୍କ୍ରାଇବ୍ କରନ୍ତୁ!',
  },
  {
    value: 'bn-IN',
    label: 'Bengali — Native',
    group: 'Indian Regional',
    browserLang: 'bn-IN',
    sampleLine: 'হ্যালো বন্ধুরা! দারুণ খেলা হলো আজকে, সবাই লাইক আর সাবস্ক্রাইব করে দাও!',
  },
  {
    value: 'ta-IN',
    label: 'Tamil — Native',
    group: 'Indian Regional',
    browserLang: 'ta-IN',
    sampleLine: 'வணக்கம் நண்பர்களே! செம மேட்ச் இது, லைக் பண்ணுங்க சப்ஸ்கிரைப் பண்ணுங்க!',
  },
  {
    value: 'ko-KR',
    label: 'Korean — Native',
    group: 'East Asian',
    browserLang: 'ko-KR',
    sampleLine: '와 대박! 방금 그 플레이 진짜 미쳤다! 여러분 좋아요랑 구독 꼭 눌러주세요!',
  },
  {
    value: 'ja-JP',
    label: 'Japanese — Native',
    group: 'East Asian',
    browserLang: 'ja-JP',
    sampleLine: 'うわーマジかよ！今のプレイ最高すぎた！みんな高評価とチャンネル登録よろしくな！',
  },
  {
    value: 'zh-CN',
    label: 'Mandarin Chinese — Native',
    group: 'East Asian',
    browserLang: 'zh-CN',
    sampleLine: '哇塞刚才那波操作太帅了吧！兄弟们点个赞关注一下，我们继续冲！',
  },
  {
    value: 'es-ES',
    label: 'Spanish — Native',
    group: 'European',
    browserLang: 'es-ES',
    sampleLine: '¡Madre mía qué jugada acabamos de meter! ¡Dadle a like y seguidme ahora mismo!',
  },
  {
    value: 'fr-FR',
    label: 'French — Native',
    group: 'European',
    browserLang: 'fr-FR',
    sampleLine: 'Oh là là mais quel move incroyable ! Lâchez un like et abonnez-vous les amis !',
  },
  {
    value: 'de-DE',
    label: 'German — Native',
    group: 'European',
    browserLang: 'de-DE',
    sampleLine: 'Alter, was für ein krasser Spielzug! Lasst ein Like da und abonniert den Kanal!',
  },
];

export const DEFAULT_PROPORTIONS: BodyProportions = {
  headScale: 1.0,
  torsoWidth: 1.0,
  torsoHeight: 1.0,
  shoulderWidth: 1.0,
  armLength: 1.0,
  legLength: 1.0,
  limbThickness: 1.0,
  eyeSize: 1.0,
  eyeSpacing: 1.0,
  browHeight: 0.0,
  hairLength: 1.0,
  hairVolume: 1.0,
  skirtFlare: 1.0,
};

export const VOICE_MOD_PRESETS: Record<
  VoiceModPreset,
  { label: string; description: string; ttsPitch: number; ttsRate: number; mod: VoiceModulation }
> = {
  hypeGamer: {
    label: 'Hype Gamer',
    description: 'High-energy live reactions',
    ttsPitch: 1.02,
    ttsRate: 1.06,
    mod: { preset: 'hypeGamer', pitchShift: 0.5, robotMix: 0, alienWobble: 0, echoMix: 0.05, brightness: 0.65, drive: 0.05 },
  },
  chillStreamer: {
    label: 'Chill Streamer',
    description: 'Relaxed friendly co-host',
    ttsPitch: 0.98,
    ttsRate: 0.98,
    mod: { preset: 'chillStreamer', pitchShift: -0.5, robotMix: 0, alienWobble: 0, echoMix: 0.06, brightness: 0.48, drive: 0 },
  },
  proEsports: {
    label: 'Pro Esports',
    description: 'Sharp confident callouts',
    ttsPitch: 0.96,
    ttsRate: 1.04,
    mod: { preset: 'proEsports', pitchShift: -1, robotMix: 0, alienWobble: 0, echoMix: 0.04, brightness: 0.58, drive: 0.08 },
  },
  funnyTroll: {
    label: 'Funny / Sarcastic',
    description: 'Cheeky teasing banter',
    ttsPitch: 1.01,
    ttsRate: 1.02,
    mod: { preset: 'funnyTroll', pitchShift: 0, robotMix: 0, alienWobble: 0, echoMix: 0.04, brightness: 0.62, drive: 0 },
  },
  shockedReact: {
    label: 'Shocked React',
    description: 'Big clutch surprise energy',
    ttsPitch: 1.05,
    ttsRate: 1.08,
    mod: { preset: 'shockedReact', pitchShift: 1, robotMix: 0, alienWobble: 0, echoMix: 0.06, brightness: 0.72, drive: 0.04 },
  },
  arcaneMage: {
    label: 'Arcane Mage',
    description: 'Deep dramatic spellcaster',
    ttsPitch: 0.92,
    ttsRate: 0.96,
    mod: { preset: 'arcaneMage', pitchShift: -2, robotMix: 0, alienWobble: 0.06, echoMix: 0.28, brightness: 0.45, drive: 0.05 },
  },
  cozyStory: {
    label: 'Cozy Storyteller',
    description: 'Warm late-night storytelling',
    ttsPitch: 1.0,
    ttsRate: 0.95,
    mod: { preset: 'cozyStory', pitchShift: 0, robotMix: 0, alienWobble: 0, echoMix: 0.1, brightness: 0.44, drive: 0 },
  },
  narratorEpic: {
    label: 'Epic Narrator',
    description: 'Cinematic lore voice',
    ttsPitch: 0.88,
    ttsRate: 0.93,
    mod: { preset: 'narratorEpic', pitchShift: -3, robotMix: 0, alienWobble: 0, echoMix: 0.16, brightness: 0.42, drive: 0.1 },
  },
  natural: {
    label: 'Natural Host',
    description: 'Clean everyday speech',
    ttsPitch: 1.0,
    ttsRate: 1.0,
    mod: { preset: 'natural', pitchShift: 0, robotMix: 0, alienWobble: 0, echoMix: 0.04, brightness: 0.5, drive: 0 },
  },
  anime: {
    label: 'Anime Hero',
    description: 'Expressive acting, no singing',
    ttsPitch: 1.06,
    ttsRate: 1.03,
    mod: { preset: 'anime', pitchShift: 1.5, robotMix: 0, alienWobble: 0, echoMix: 0.06, brightness: 0.72, drive: 0 },
  },
  robotic: {
    label: 'Sci-Fi Robot',
    description: 'Crisp synthetic AI tone',
    ttsPitch: 0.95,
    ttsRate: 0.99,
    mod: { preset: 'robotic', pitchShift: -1, robotMix: 0.75, alienWobble: 0.08, echoMix: 0.18, brightness: 0.65, drive: 0.25 },
  },
  alien: {
    label: 'Alien Mystic',
    description: 'Curious cosmic voice',
    ttsPitch: 1.04,
    ttsRate: 0.96,
    mod: { preset: 'alien', pitchShift: 1.5, robotMix: 0.25, alienWobble: 0.7, echoMix: 0.35, brightness: 0.68, drive: 0.08 },
  },
  monster: {
    label: 'Boss Monster',
    description: 'Deep gritty villain voice',
    ttsPitch: 0.84,
    ttsRate: 0.92,
    mod: { preset: 'monster', pitchShift: -5, robotMix: 0.15, alienWobble: 0.12, echoMix: 0.28, brightness: 0.25, drive: 0.45 },
  },
  chipmunk: {
    label: 'Mascot Sidekick',
    description: 'Playful fast cheekiness',
    ttsPitch: 1.08,
    ttsRate: 1.1,
    mod: { preset: 'chipmunk', pitchShift: 4, robotMix: 0, alienWobble: 0, echoMix: 0.05, brightness: 0.82, drive: 0 },
  },
  echoSpirit: {
    label: 'Spirit Guide',
    description: 'Calm ethereal presence',
    ttsPitch: 0.98,
    ttsRate: 0.94,
    mod: { preset: 'echoSpirit', pitchShift: 0.5, robotMix: 0, alienWobble: 0.18, echoMix: 0.62, brightness: 0.58, drive: 0 },
  },
  radio: {
    label: 'Squad Comms',
    description: 'Crisp tactical radio',
    ttsPitch: 0.98,
    ttsRate: 1.05,
    mod: { preset: 'radio', pitchShift: 0, robotMix: 0.1, alienWobble: 0, echoMix: 0.06, brightness: 0.72, drive: 0.38 },
  },
};

export const DEFAULT_CHARACTERS: VTuberCharacter[] = [
  {
    id: 'char-sora',
    name: 'Sora',
    role: 'Evening Stream Host',
    bio: 'Warm, quick-witted co-host who keeps chat moving with expressive reactions.',
    onStage: true,
    position: { x: -1.15, z: 0 },
    facingYaw: 0.16,
    appearance: {
      species: 'human',
      animalKind: 'fox',
      fruitKind: 'strawberry',
      skinTone: '#f2ccb0',
      eyeColor: '#2563eb',
      eyeStyle: 'round',
      build: 'standard',
      heightScale: 1.0,
      hairStyle: 'twinTails',
      bangStyle: 'swept',
      hairColor: '#1e293b',
      hairHighlight: '#38bdf8',
      outfit: 'idolSkirt',
      sleeveStyle: 'short',
      outfitPrimary: '#243047',
      outfitSecondary: '#f59e0b',
      bottomColor: '#161b26',
      shoeColor: '#e2e8f0',
      headAccessory: 'headphones',
      accessoryColor: '#f59e0b',
      backAccessory: 'floatingOrb',
      handProp: 'microphone',
      blush: 0.38,
      browThickness: 1.0,
      proportions: { ...DEFAULT_PROPORTIONS },
    },
    mood: { happiness: 42, anger: 0, sadness: 0, surprise: 0 },
    voice: {
      accent: 'en-US',
      gender: 'female',
      ageGroup: 'youngAdult',
      voiceURI: '',
      pitch: 1.02,
      rate: 1.05,
      volume: 0.9,
      modulation: { ...VOICE_MOD_PRESETS.hypeGamer.mod },
    },
    greeting: 'Welcome back everyone! Kairo Stage is live and ready.',
  },
  {
    id: 'char-verdant',
    name: 'Verdant',
    role: 'Emerald Cat Mage',
    bio: 'Arcane rune cat conjurer with a starry constellation cloak, orbiting elemental orbs, and rotating magic circle.',
    onStage: true,
    position: { x: 1.05, z: 0.08 },
    facingYaw: -0.18,
    appearance: {
      species: 'animal',
      animalKind: 'cat',
      fruitKind: 'avocado',
      skinTone: '#39a845',
      eyeColor: '#22c55e',
      eyeStyle: 'sharp',
      build: 'standard',
      heightScale: 1.02,
      hairStyle: 'shortCrop',
      bangStyle: 'spiky',
      hairColor: '#237a35',
      hairHighlight: '#86efac',
      outfit: 'arcaneMage',
      sleeveStyle: 'full',
      outfitPrimary: '#3b1c69',
      outfitSecondary: '#eab308',
      bottomColor: '#1e1b4b',
      shoeColor: '#78350f',
      headAccessory: 'runeHalo',
      accessoryColor: '#34d399',
      backAccessory: 'starCape',
      handProp: 'arcaneOrb',
      blush: 0.16,
      browThickness: 1.15,
      runeMarkings: true,
      runeColor: '#6ee7b7',
      proportions: { ...DEFAULT_PROPORTIONS, headScale: 1.06, shoulderWidth: 1.14 },
    },
    mood: { happiness: 36, anger: 0, sadness: 0, surprise: 0 },
    voice: {
      accent: 'en-GB',
      gender: 'male',
      ageGroup: 'adult',
      voiceURI: '',
      pitch: 0.92,
      rate: 0.96,
      volume: 0.95,
      modulation: { ...VOICE_MOD_PRESETS.arcaneMage.mod },
    },
    greeting: 'Greetings, travelers! Tap like and subscribe to power up the arcane circle.',
  },
  {
    id: 'char-kitsune',
    name: 'Kitsune',
    role: 'Fox Spirit VTuber',
    bio: 'Playful fox streamer with twitchy ears, fluffy tail, and bright reactions.',
    onStage: false,
    position: { x: -2.05, z: -0.35 },
    facingYaw: 0.25,
    appearance: {
      species: 'animal',
      animalKind: 'fox',
      fruitKind: 'strawberry',
      skinTone: '#ea7e30',
      eyeColor: '#f59e0b',
      eyeStyle: 'sharp',
      build: 'standard',
      heightScale: 0.98,
      hairStyle: 'shortCrop',
      bangStyle: 'spiky',
      hairColor: '#f8fafc',
      hairHighlight: '#ea580c',
      outfit: 'kimono',
      sleeveStyle: 'full',
      outfitPrimary: '#7f1d1d',
      outfitSecondary: '#f59e0b',
      bottomColor: '#1c1917',
      shoeColor: '#f8fafc',
      headAccessory: 'none',
      accessoryColor: '#f59e0b',
      backAccessory: 'none',
      handProp: 'wand',
      blush: 0.3,
      browThickness: 1.1,
      proportions: { ...DEFAULT_PROPORTIONS, headScale: 1.06, eyeSize: 1.08 },
    },
    mood: { happiness: 50, anger: 0, sadness: 0, surprise: 0 },
    voice: {
      accent: 'ja-JP',
      gender: 'female',
      ageGroup: 'teen',
      voiceURI: '',
      pitch: 1.01,
      rate: 1.02,
      volume: 0.9,
      modulation: { ...VOICE_MOD_PRESETS.funnyTroll.mod },
    },
    greeting: 'Yip! Kitsune is on stage and ready to react to chat!',
  },
  {
    id: 'char-berry',
    name: 'Berry',
    role: 'Strawberry Mascot',
    bio: 'Sweet bouncy fruit avatar that steals the show in comedy streams.',
    onStage: false,
    position: { x: 0, z: -0.5 },
    facingYaw: 0,
    appearance: {
      species: 'fruit',
      animalKind: 'cat',
      fruitKind: 'strawberry',
      skinTone: '#e11d48',
      eyeColor: '#1e293b',
      eyeStyle: 'starry',
      build: 'chibi',
      heightScale: 0.94,
      hairStyle: 'shortCrop',
      bangStyle: 'straight',
      hairColor: '#15803d',
      hairHighlight: '#4ade80',
      outfit: 'hoodie',
      sleeveStyle: 'full',
      outfitPrimary: '#be123c',
      outfitSecondary: '#fde047',
      bottomColor: '#15803d',
      shoeColor: '#fef08a',
      headAccessory: 'none',
      accessoryColor: '#fde047',
      backAccessory: 'none',
      handProp: 'microphone',
      blush: 0.65,
      browThickness: 1.0,
      proportions: { ...DEFAULT_PROPORTIONS, headScale: 1.25, legLength: 0.85 },
    },
    mood: { happiness: 72, anger: 0, sadness: 0, surprise: 0 },
    voice: {
      accent: 'en-US',
      gender: 'female',
      ageGroup: 'child',
      voiceURI: '',
      pitch: 1.05,
      rate: 1.06,
      volume: 0.9,
      modulation: { ...VOICE_MOD_PRESETS.shockedReact.mod },
    },
    greeting: 'Fresh off the vine! Berry is here to cheer everyone up!',
  },
  {
    id: 'char-avo',
    name: 'Avo',
    role: 'Chill Avocado',
    bio: 'Calm late-night avocado co-host with groovy synth voice.',
    onStage: false,
    position: { x: -2.0, z: -0.4 },
    facingYaw: 0.25,
    appearance: {
      species: 'fruit',
      animalKind: 'frog',
      fruitKind: 'avocado',
      skinTone: '#65a30d',
      eyeColor: '#451a03',
      eyeStyle: 'gentle',
      build: 'chibi',
      heightScale: 0.96,
      hairStyle: 'shortCrop',
      bangStyle: 'parted',
      hairColor: '#365314',
      hairHighlight: '#a3e635',
      outfit: 'sweater',
      sleeveStyle: 'full',
      outfitPrimary: '#365314',
      outfitSecondary: '#d9f99d',
      bottomColor: '#451a03',
      shoeColor: '#78350f',
      headAccessory: 'glasses',
      accessoryColor: '#d9f99d',
      backAccessory: 'none',
      handProp: 'mug',
      blush: 0.35,
      browThickness: 0.95,
      proportions: { ...DEFAULT_PROPORTIONS, headScale: 1.2, torsoWidth: 1.12 },
    },
    mood: { happiness: 30, anger: 0, sadness: 0, surprise: 0 },
    voice: {
      accent: 'hi-IN-delhi',
      gender: 'male',
      ageGroup: 'youngAdult',
      voiceURI: '',
      pitch: 0.98,
      rate: 0.98,
      volume: 0.9,
      modulation: { ...VOICE_MOD_PRESETS.chillStreamer.mod },
    },
    greeting: 'Stay ripe and take it easy tonight, chat.',
  },
  {
    id: 'char-mochi',
    name: 'Mochi',
    role: 'Bunny DJ',
    bio: 'Upbeat rabbit co-host with tall springy ears and robotic vocoder drops.',
    onStage: false,
    position: { x: 2.0, z: -0.4 },
    facingYaw: -0.25,
    appearance: {
      species: 'animal',
      animalKind: 'bunny',
      fruitKind: 'peach',
      skinTone: '#f8fafc',
      eyeColor: '#db2777',
      eyeStyle: 'round',
      build: 'slim',
      heightScale: 1.0,
      hairStyle: 'bob',
      bangStyle: 'straight',
      hairColor: '#fce7f3',
      hairHighlight: '#ec4899',
      outfit: 'cyberVest',
      sleeveStyle: 'short',
      outfitPrimary: '#1e293b',
      outfitSecondary: '#ec4899',
      bottomColor: '#0f172a',
      shoeColor: '#ec4899',
      headAccessory: 'headphones',
      accessoryColor: '#ec4899',
      backAccessory: 'floatingOrb',
      handProp: 'gamepad',
      blush: 0.52,
      browThickness: 0.9,
      proportions: { ...DEFAULT_PROPORTIONS, headScale: 1.08 },
    },
    mood: { happiness: 60, anger: 0, sadness: 0, surprise: 0 },
    voice: {
      accent: 'ko-KR',
      gender: 'female',
      ageGroup: 'youngAdult',
      voiceURI: '',
      pitch: 0.96,
      rate: 1.04,
      volume: 0.9,
      modulation: { ...VOICE_MOD_PRESETS.proEsports.mod },
    },
    greeting: 'Beat check complete! Mochi is tuned in.',
  },
];

export const DEFAULT_HOTKEYS: HotkeyBinding[] = [
  { id: 'mood-neutral', label: 'Neutral Mood', key: '1', category: 'mood' },
  { id: 'mood-happy', label: 'Happy Mood', key: '2', category: 'mood' },
  { id: 'mood-angry', label: 'Angry Mood', key: '3', category: 'mood' },
  { id: 'mood-sad', label: 'Sad Mood', key: '4', category: 'mood' },
  { id: 'mood-surprised', label: 'Surprised Expression', key: '5', category: 'mood' },
  { id: 'mood-smug', label: 'Playful / Focused', key: '6', category: 'mood' },
  { id: 'act-wave', label: 'Wave Right Hand', key: 'Q', category: 'action' },
  { id: 'act-wave-left', label: 'Wave Left Hand', key: 'Z', category: 'action' },
  { id: 'act-peace', label: 'Raise / Peace Pose', key: 'X', category: 'action' },
  { id: 'act-bow', label: 'Polite Bow', key: 'B', category: 'action' },
  { id: 'act-jump', label: 'Jump', key: 'E', category: 'action' },
  { id: 'act-spin', label: 'Spin Dance', key: 'R', category: 'action' },
  { id: 'act-nod', label: 'Nod Agree', key: 'F', category: 'action' },
  { id: 'act-cheer', label: 'Cheer Both Hands', key: 'T', category: 'action' },
  { id: 'eng-like', label: 'Ask Like + 👍 Emote Flow', key: 'L', category: 'engage' },
  { id: 'eng-sub', label: 'Ask Subscribe + 🔔 Emote Flow', key: 'U', category: 'engage' },
  { id: 'eng-follow', label: 'Ask Follow + ➕ Emote Flow', key: 'O', category: 'engage' },
  { id: 'eng-cheer', label: 'Cheer + ✨ Emote Burst', key: 'K', category: 'engage' },
  { id: 'studio-cycle', label: 'Switch Active Character', key: 'Tab', category: 'studio' },
  { id: 'studio-mic', label: 'Toggle Mic Lip-Sync', key: 'V', category: 'studio' },
  { id: 'studio-bg', label: 'Cycle Background', key: 'G', category: 'studio' },
  { id: 'studio-hud', label: 'Hide / Show UI', key: 'H', category: 'studio' },
];

export const SPECIES_OPTIONS: { value: CharacterSpecies; label: string }[] = [
  { value: 'human', label: 'Human' },
  { value: 'animal', label: 'Animal' },
  { value: 'fruit', label: 'Fruit' },
];

export const ANIMAL_KINDS: { value: AnimalKind; label: string; color: string }[] = [
  { value: 'fox', label: 'Fox', color: '#ea7e30' },
  { value: 'cat', label: 'Cat', color: '#94a3b8' },
  { value: 'bunny', label: 'Bunny', color: '#f8fafc' },
  { value: 'bear', label: 'Bear', color: '#8d5524' },
  { value: 'frog', label: 'Frog', color: '#4d9b3b' },
  { value: 'shiba', label: 'Shiba', color: '#d49a55' },
];

export const FRUIT_KINDS: { value: FruitKind; label: string; color: string }[] = [
  { value: 'strawberry', label: 'Strawberry', color: '#e11d48' },
  { value: 'pineapple', label: 'Pineapple', color: '#eab308' },
  { value: 'avocado', label: 'Avocado', color: '#65a30d' },
  { value: 'orange', label: 'Orange', color: '#f97316' },
  { value: 'peach', label: 'Peach', color: '#fb923c' },
  { value: 'watermelon', label: 'Watermelon', color: '#ef4444' },
];

export const SKIN_TONES = ['#fce4d2', '#f2ccb0', '#e8b896', '#d69d72', '#b07850', '#7e4e32', '#ea7e30', '#4d9b3b', '#e11d48', '#f8fafc'];
export const EYE_COLORS = ['#2563eb', '#10b981', '#d97706', '#dc2626', '#6366f1', '#14b8a6', '#ec4899', '#475569'];
export const HAIR_COLORS = ['#1e293b', '#3f2e3e', '#6d4c41', '#b45309', '#e2e8f0', '#991b1b', '#0f766e', '#1d4ed8', '#be185d', '#15803d'];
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

export const BANG_STYLES: { value: BangStyle; label: string }[] = [
  { value: 'swept', label: 'Swept' },
  { value: 'straight', label: 'Straight' },
  { value: 'parted', label: 'Parted' },
  { value: 'spiky', label: 'Spiky' },
];

export const OUTFIT_STYLES: { value: OutfitStyle; label: string }[] = [
  { value: 'arcaneMage', label: 'Arcane Mage Armor' },
  { value: 'streetJacket', label: 'Street Jacket' },
  { value: 'hoodie', label: 'Hoodie' },
  { value: 'blazer', label: 'Blazer' },
  { value: 'sweater', label: 'Knit Sweater' },
  { value: 'dress', label: 'Stage Dress' },
  { value: 'idolSkirt', label: 'Idol Skirt' },
  { value: 'kimono', label: 'Kimono' },
  { value: 'cyberVest', label: 'Tactical Vest' },
];

export const SLEEVE_STYLES: { value: SleeveStyle; label: string }[] = [
  { value: 'full', label: 'Full' },
  { value: 'short', label: 'Short' },
  { value: 'sleeveless', label: 'Sleeveless' },
];

export const HEAD_ACCESSORIES: { value: HeadAccessory; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'runeHalo', label: 'Arcane Rune Halo' },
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
  { value: 'starCape', label: 'Starry Galaxy Cape' },
  { value: 'orbitOrbs', label: '3 Orbiting Orbs' },
  { value: 'wings', label: 'Wings' },
  { value: 'cape', label: 'Cape' },
  { value: 'floatingOrb', label: 'Drone Orb' },
  { value: 'backpack', label: 'Backpack' },
];

export const HAND_PROPS: { value: HandProp; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'arcaneOrb', label: 'Arcane Spell Orb' },
  { value: 'wand', label: 'Staff / Wand' },
  { value: 'microphone', label: 'Microphone' },
  { value: 'gamepad', label: 'Gamepad' },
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
 * Local deterministic prompt-to-character builder supporting human, animal, and fruit species.
 */
export function buildCharacterLocallyFromPrompt(prompt: string): VTuberCharacter {
  const lower = prompt.toLowerCase();
  const h = hashString(prompt + Date.now().toString().slice(-3));

  const animalMatch = ANIMAL_KINDS.find((k) => lower.includes(k.value) || (k.value === 'bunny' && lower.includes('rabbit')) || (k.value === 'shiba' && lower.includes('dog')));
  const fruitMatch = FRUIT_KINDS.find((k) => lower.includes(k.value) || (k.value === 'orange' && lower.includes('citrus')));

  const species: CharacterSpecies = animalMatch
    ? 'animal'
    : fruitMatch
      ? 'fruit'
      : lower.includes('animal') || lower.includes('furry')
        ? 'animal'
        : lower.includes('fruit')
          ? 'fruit'
          : 'human';

  const animalKind: AnimalKind = animalMatch?.value ?? ANIMAL_KINDS[h % ANIMAL_KINDS.length].value;
  const fruitKind: FruitKind = fruitMatch?.value ?? FRUIT_KINDS[h % FRUIT_KINDS.length].value;

  const colorMap: Record<string, string> = {
    crimson: '#991b1b', red: '#dc2626', blue: '#2563eb', navy: '#1e3a5f',
    green: '#15803d', emerald: '#059669', gold: '#d97706', amber: '#f59e0b',
    yellow: '#eab308', orange: '#ea580c', purple: '#6d28d9', violet: '#7c3aed',
    pink: '#db2777', white: '#f1f5f9', silver: '#cbd5e1', black: '#18181b', brown: '#6d4c41',
  };
  const pickColor = (fallback: string) => {
    for (const [kw, hex] of Object.entries(colorMap)) {
      if (lower.includes(kw)) return hex;
    }
    return fallback;
  };

  const voicePreset: VoiceModPreset =
    lower.includes('robot') || lower.includes('cyborg') || lower.includes('mech')
      ? 'robotic'
      : lower.includes('alien') || lower.includes('space')
        ? 'alien'
        : lower.includes('monster') || lower.includes('demon') || lower.includes('dragon')
          ? 'monster'
          : lower.includes('chipmunk') || lower.includes('squeak') || species === 'fruit'
            ? 'chipmunk'
            : lower.includes('anime') || lower.includes('cute')
              ? 'anime'
              : 'natural';

  const vp = VOICE_MOD_PRESETS[voicePreset];

  const hairStyle: HairStyle = lower.includes('twin')
    ? 'twinTails'
    : lower.includes('pony')
      ? 'ponytail'
      : lower.includes('spiky')
        ? 'spiky'
        : lower.includes('long')
          ? 'longWave'
          : lower.includes('curly')
            ? 'curly'
            : lower.includes('short')
              ? 'shortCrop'
              : 'bob';

  const outfit: OutfitStyle = lower.includes('kimono')
    ? 'kimono'
    : lower.includes('idol') || lower.includes('skirt')
      ? 'idolSkirt'
      : lower.includes('dress')
        ? 'dress'
        : lower.includes('hoodie')
          ? 'hoodie'
          : lower.includes('blazer') || lower.includes('suit')
            ? 'blazer'
            : lower.includes('sweater')
              ? 'sweater'
              : lower.includes('cyber') || lower.includes('vest')
                ? 'cyberVest'
                : 'streetJacket';

  const skinTone =
    species === 'animal'
      ? (ANIMAL_KINDS.find((a) => a.value === animalKind)?.color ?? '#ea7e30')
      : species === 'fruit'
        ? (FRUIT_KINDS.find((f) => f.value === fruitKind)?.color ?? '#e11d48')
        : SKIN_TONES[h % 6];

  const names =
    species === 'animal'
      ? ['Kitsune', 'Mochi', 'Koda', 'Pip', 'Yuzu', 'Boba']
      : species === 'fruit'
        ? ['Berry', 'Avo', 'Pippa', 'Tangy', 'Melon', 'Peachy']
        : ['Kira', 'Taro', 'Nora', 'Zane', 'Hana', 'Theo', 'Yuki', 'Milo'];
  const name = names[h % names.length];

  const appearance: CharacterAppearance = {
    species,
    animalKind,
    fruitKind,
    skinTone,
    eyeColor: EYE_COLORS[(h >> 3) % EYE_COLORS.length],
    eyeStyle: species === 'fruit' ? 'starry' : lower.includes('sharp') ? 'sharp' : 'round',
    build: species === 'fruit' ? 'chibi' : lower.includes('chibi') ? 'chibi' : lower.includes('tall') ? 'tall' : 'standard',
    heightScale: species === 'fruit' ? 0.94 : 1.0,
    hairStyle,
    bangStyle: 'swept',
    hairColor: pickColor(HAIR_COLORS[h % HAIR_COLORS.length]),
    hairHighlight: EYE_COLORS[(h >> 1) % EYE_COLORS.length],
    outfit,
    sleeveStyle: lower.includes('sleeveless') ? 'sleeveless' : lower.includes('short sleeve') ? 'short' : 'full',
    outfitPrimary: pickColor(OUTFIT_COLORS[(h >> 2) % OUTFIT_COLORS.length]),
    outfitSecondary: '#f59e0b',
    bottomColor: '#1f2430',
    shoeColor: '#e2e8f0',
    headAccessory: lower.includes('headphone')
      ? 'headphones'
      : lower.includes('glass')
        ? 'glasses'
        : lower.includes('crown')
          ? 'crown'
          : lower.includes('visor')
            ? 'visor'
            : lower.includes('halo')
              ? 'halo'
              : lower.includes('horn')
                ? 'horns'
                : 'none',
    accessoryColor: '#f59e0b',
    backAccessory: lower.includes('wing')
      ? 'wings'
      : lower.includes('cape')
        ? 'cape'
        : lower.includes('backpack')
          ? 'backpack'
          : lower.includes('orb')
            ? 'floatingOrb'
            : 'none',
    handProp: lower.includes('mic')
      ? 'microphone'
      : lower.includes('wand')
        ? 'wand'
        : lower.includes('game')
          ? 'gamepad'
          : lower.includes('mug')
            ? 'mug'
            : 'none',
    blush: 0.4,
    browThickness: 1.0,
    proportions: { ...DEFAULT_PROPORTIONS, headScale: species === 'fruit' ? 1.24 : 1.0 },
  };

  return {
    id: `char-${Date.now()}-${h % 999}`,
    name,
    role: species === 'animal' ? `${animalKind} Avatar` : species === 'fruit' ? `${fruitKind} Mascot` : 'Custom Avatar',
    bio: prompt.slice(0, 120),
    onStage: true,
    position: { x: ((h % 3) - 1) * 1.15, z: -0.2 },
    facingYaw: 0,
    appearance,
    mood: {
      happiness: lower.includes('happy') ? 82 : 38,
      anger: lower.includes('angry') ? 78 : 0,
      sadness: lower.includes('sad') ? 78 : 0,
      surprise: 0,
    },
    voice: {
      accent: 'en-US',
      gender: 'neutral',
      ageGroup: 'youngAdult',
      voiceURI: '',
      pitch: vp.ttsPitch,
      rate: vp.ttsRate,
      volume: 0.9,
      modulation: { ...vp.mod },
    },
    greeting: `Hey chat! ${name} is ready on stage.`,
  };
}
