import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { fileURLToPath } from 'url';
import { spawn, type ChildProcessWithoutNullStreams } from 'child_process';
import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Dedicated v1beta client for gemini-3.8-flash-lite-tts & gemini-3.8-flash-tts (SDK 3.0+ defaults to v1).
const rawGeminiKey = process.env.GEMINI_API_KEY;
const audioAi: GoogleGenAI | null =
  rawGeminiKey && rawGeminiKey !== 'MY_GEMINI_API_KEY'
    ? new GoogleGenAI({
        apiKey: rawGeminiKey,
        apiVersion: 'v1beta',
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      })
    : null;

const ALLOWED_VOICE_PRESETS = [
  'noob',
  'playful',
  'romantic',
  'veryRomantic',
  'cunning',
  'stunning',
  'authoritative',
  'hypeGamer',
  'chillStreamer',
  'proEsports',
  'funnyTroll',
  'shockedReact',
  'arcaneMage',
  'cozyStory',
  'narratorEpic',
  'natural',
  'anime',
  'robotic',
  'alien',
  'monster',
  'chipmunk',
  'echoSpirit',
  'radio',
] as const;

const TTS_ACCENT_PROFILES: Record<string, { lang: string; instruction: string }> = {
  'en-US': {
    lang: 'en-US',
    instruction:
      'Speak with a natural native American English accent, casual US gamer cadence, clear diction, and authentic everyday rhythm.',
  },
  'en-GB': {
    lang: 'en-GB',
    instruction:
      'Speak with an authentic native British UK English accent, natural London/Southern English streamer cadence, crisp consonants, and lively banter.',
  },
  'en-IN': {
    lang: 'en-IN',
    instruction:
      'Speak with an authentic native Indian English accent, natural urban Indian gamer rhythm and warm conversational phrasing.',
  },
  'ko-KR': {
    lang: 'ko-KR',
    instruction:
      'Speak like an authentic native Korean speaker with natural Seoul Korean accent, real Korean intonation, rhythm, and expressive streamer energy. If reading English words, pronounce them naturally with an authentic native Korean accent.',
  },
  'ja-JP': {
    lang: 'ja-JP',
    instruction:
      'Speak like an authentic native Japanese speaker with natural Tokyo Japanese accent, conversational pitch accent, and lively gaming streamer reactions—never singing or flat anime chanting. If reading English words, pronounce them naturally with a genuine Japanese accent.',
  },
  'hi-IN-delhi': {
    lang: 'hi-IN',
    instruction:
      'Speak like a real native Hindi speaker from Delhi (NCR) with an unmistakable casual Delhi accent, punchy energetic North Indian cadence, sharp conversational stress, and natural gamer banter (works seamlessly for Hindi, Hinglish, or English text).',
  },
  'hi-IN-maharashtra': {
    lang: 'hi-IN',
    instruction:
      'Speak like a real native Hindi speaker from Maharashtra / Mumbai with an authentic Marathi-influenced Mumbai Hindi accent, relaxed punchy rhythm, expressive friendly intonation, and natural local streamer vibe (works seamlessly for Hindi, Hinglish, or English text).',
  },
  'or-IN': {
    lang: 'or-IN',
    instruction:
      'Speak like an authentic native Odia speaker from Odisha with natural Odia melody, warm conversational cadence, and genuine native pronunciation (if given English or Romanized Odia, carry natural Odisha speaker intonation).',
  },
  'bn-IN': {
    lang: 'bn-IN',
    instruction:
      'Speak like an authentic native Bengali speaker with warm natural Bengali intonation and expressive conversational rhythm.',
  },
  'ta-IN': {
    lang: 'ta-IN',
    instruction:
      'Speak like an authentic native Tamil speaker with crisp natural Tamil rhythm and lively everyday gamer expression.',
  },
  'es-ES': {
    lang: 'es-ES',
    instruction:
      'Speak like an authentic native Spanish speaker with natural expressive cadence, lively conversational warmth, and authentic accent.',
  },
  'fr-FR': {
    lang: 'fr-FR',
    instruction:
      'Speak like an authentic native French speaker with relaxed Parisian conversational rhythm and genuine French accent.',
  },
  'de-DE': {
    lang: 'de-DE',
    instruction:
      'Speak like an authentic native German speaker with crisp natural German cadence and engaging gamer delivery.',
  },
  'zh-CN': {
    lang: 'zh-CN',
    instruction:
      'Speak like an authentic native Mandarin Chinese speaker with natural tones, conversational flow, and expressive streamer warmth.',
  },
  'en-ME': {
    lang: 'en-AE',
    instruction:
      'Speak English with an authentic, warm Middle Eastern / Gulf English accent, lively friendly cadence, and natural gamer energy.',
  },
  'en-NO': {
    lang: 'en-NO',
    instruction:
      'Speak English with a subtle, authentic Norwegian Nordic accent, relaxed Scandinavian intonation, and natural everyday streamer rhythm.',
  },
  'en-AF': {
    lang: 'en-NG',
    instruction:
      'Speak English with an authentic, expressive African accent (natural West/Pan-African cadence), upbeat warmth, rhythmic stress, and lively gaming charisma.',
  },
  'zh-TW': {
    lang: 'zh-TW',
    instruction:
      'Speak like an authentic native Taiwanese Mandarin speaker with soft, natural Taiwan intonation, warm everyday phrasing, and lively streamer energy.',
  },
  'vi-VN': {
    lang: 'vi-VN',
    instruction:
      'Speak like an authentic native Vietnamese speaker with accurate tones, punchy conversational rhythm, and natural gaming stream excitement.',
  },
  'fil-PH': {
    lang: 'fil-PH',
    instruction:
      'Speak like an authentic native Filipino speaker from the Philippines (Tagalog / Taglish gamer style) with warm expressive intonation and natural humor.',
  },
  'te-IN': {
    lang: 'te-IN',
    instruction:
      'Speak like an authentic native Telugu speaker from Andhra/Telangana with natural energetic Telugu cadence and expressive everyday gaming emotion.',
  },
  'mr-IN': {
    lang: 'mr-IN',
    instruction:
      'Speak like an authentic native Marathi speaker from Maharashtra with punchy natural Marathi intonation and lively local streamer rhythm.',
  },
  'pa-IN': {
    lang: 'pa-IN',
    instruction:
      'Speak like an authentic native Punjabi speaker with bold, joyful, punchy Punjabi rhythm and high-spirited everyday gamer energy.',
  },
  'as-IN': {
    lang: 'as-IN',
    instruction:
      'Speak like an authentic native Assamese speaker from Assam with soft, warm Assamese pronunciation and natural conversational flow.',
  },
  'mni-IN': {
    lang: 'mni-IN',
    instruction:
      'Speak like an authentic native Manipuri (Meitei) speaker from Manipur with natural Northeast Indian tonal cadence, gentle warmth, and clear articulation.',
  },
  'kn-IN': {
    lang: 'kn-IN',
    instruction:
      'Speak like an authentic native Kannada speaker from Karnataka with crisp natural Kannada rhythm and friendly gamer expression.',
  },
  'ml-IN': {
    lang: 'ml-IN',
    instruction:
      'Speak like an authentic native Malayalam speaker from Kerala with natural lively Malayalam cadence and warm conversational humor.',
  },
  'bho-IN': {
    lang: 'hi-IN',
    instruction:
      'Speak like an authentic native Bhojpuri speaker from Bihar / Eastern UP with bold, playful Bhojpuri accent, earthy rhythm, and high-energy friendly banter.',
  },
  'sa-IN': {
    lang: 'sa-IN',
    instruction:
      'Speak in clear, dignified classical Sanskrit pronunciation with crisp natural syllable stress and expressive spoken delivery—strictly spoken, NOT chanting or singing.',
  },
  'ar-SA': {
    lang: 'ar-SA',
    instruction:
      'Speak like an authentic native Arabic speaker with rich expressive conversational intonation and lively modern gamer warmth.',
  },
  'pt-BR': {
    lang: 'pt-BR',
    instruction:
      'Speak like an authentic native Portuguese speaker with lively, expressive Brazilian/Portuguese cadence and warm streamer excitement.',
  },
  'ru-RU': {
    lang: 'ru-RU',
    instruction:
      'Speak like an authentic native Russian speaker with crisp natural Russian intonation, grounded charisma, and expressive gaming energy.',
  },
};

const TTS_PRESET_PROFILES: Record<string, { voice: string; style: string }> = {
  noob: {
    voice: 'Puck',
    style:
      'Clumsy, lovable beginner host chatting nervously on stream. Slightly hesitant pauses, genuine confusion, endearing humor. Pure spoken speech, never singing.',
  },
  playful: {
    voice: 'Kore',
    style:
      'Breezy, teasing, witty Just Chatting host laughing easily and keeping banter light and charming. Natural conversational speech, never singing.',
  },
  romantic: {
    voice: 'Zephyr',
    style:
      'Warm, affectionate, gentle late-night Just Chatting voice. Soft intimate cadence, heartfelt warmth, relaxed breathy pauses. Spoken dialogue only.',
  },
  veryRomantic: {
    voice: 'Zephyr',
    style:
      'Deeply tender, velvety, intensely romantic late-night voice. Slow unhurried delivery, soft emotional pauses, genuine warmth and closeness. Purely spoken, never singing.',
  },
  cunning: {
    voice: 'Charon',
    style:
      'Slick, clever, mischievous strategist with a knowing smile in the voice. Controlled measured pace, sharp sly emphasis, subtle intrigue. Spoken only.',
  },
  stunning: {
    voice: 'Kore',
    style:
      'Poised, magnetic, effortlessly captivating Just Chatting host. Smooth confident cadence, polished charisma, warm commanding allure. Spoken dialogue only.',
  },
  authoritative: {
    voice: 'Fenrir',
    style:
      'Commanding, grounded, decisive leader speaking with firm clarity and unshakable presence. Deliberate pauses, strong resonance, natural authority.',
  },
  hypeGamer: {
    voice: 'Puck',
    style:
      'High-energy live gaming streamer reacting on Twitch or YouTube. Punchy natural conversational timing, genuine excitement, quick shifts in energy, talking directly to chat like a friend. Strictly spoken dialogue—never sing, never chant, never sound like a formal announcer.',
  },
  chillStreamer: {
    voice: 'Zephyr',
    style:
      'Relaxed, charismatic late-night gamer co-host chatting casually with friends on stream. Warm natural tone, slight amusement, grounded conversational pacing. Never sing or sound robotic.',
  },
  proEsports: {
    voice: 'Fenrir',
    style:
      'Focused competitive esports player giving sharp, confident callouts and quick reactions. Crisp, determined, natural spoken cadence with controlled hype. Never sing or drag syllables.',
  },
  funnyTroll: {
    voice: 'Puck',
    style:
      'Witty, playful, slightly sarcastic gamer friend cracking jokes and teasing chat. Dry humor, cheeky emphasis, natural comedic timing. Spoken dialogue only, never sing-songy.',
  },
  shockedReact: {
    voice: 'Puck',
    style:
      'Expressive gamer caught off-guard reacting to a crazy clutch moment. Genuinely surprised, dynamic volume swings, breathless excitement, raw spoken reaction—never singing.',
  },
  arcaneMage: {
    voice: 'Charon',
    style:
      'Charismatic fantasy RPG mage-gamer narrating with dramatic gravitas and grounded confidence. Deep, textured, intriguing spoken voice—not chanting or singing.',
  },
  cozyStory: {
    voice: 'Kore',
    style:
      'Warm, empathetic cozy streamer sharing a story with friends. Gentle natural pacing, clear emotion, comforting everyday speaking tone—never singing.',
  },
  narratorEpic: {
    voice: 'Charon',
    style:
      'Gripping game trailer and lore narrator with rich low resonance and cinematic pauses. Natural spoken authority, never monotone or singing.',
  },
  natural: {
    voice: 'Kore',
    style:
      'Everyday natural conversational host speaking directly to a viewer. Balanced, relaxed, clear, emotionally present—never flat, robotic, or singing.',
  },
  anime: {
    voice: 'Kore',
    style:
      'Expressive, lively anime dub voice actor delivering natural spoken dialogue with bright emotion and clear beats. Keep it authentic spoken acting—NOT sing-songy and NOT overly squeaky.',
  },
  robotic: {
    voice: 'Fenrir',
    style:
      'Crisp sci-fi AI companion speaking with clean precision, subtle metallic coolness, and sharp rhythmic pauses while remaining easily intelligible.',
  },
  alien: {
    voice: 'Zephyr',
    style:
      'Intriguing otherworldly extraterrestrial traveler speaking thoughtfully with curious rising inflections, eerie calm, and crisp articulation.',
  },
  monster: {
    voice: 'Charon',
    style:
      'Deep, rumbling boss monster speaking with heavy gravelly authority and menacing amusement. Natural dramatic delivery, never singing.',
  },
  chipmunk: {
    voice: 'Puck',
    style:
      'Playful, quick-talking energetic mascot sidekick speaking briskly with cheeky humor and crisp spoken clarity—never singing.',
  },
  echoSpirit: {
    voice: 'Zephyr',
    style:
      'Calm mystical spirit guide speaking softly with ethereal poise and grounded emotion. Smooth spoken dialogue, never chanting or singing.',
  },
  radio: {
    voice: 'Fenrir',
    style:
      'Tactical squad leader speaking clearly over comms with brisk, punchy military-gamer urgency and zero fluff.',
  },
};

const CHARACTER_JSON_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    role: { type: 'string' },
    bio: { type: 'string' },
    species: { type: 'string', enum: ['human', 'animal', 'fruit'] },
    animalKind: { type: 'string', enum: ['fox', 'cat', 'bunny', 'bear', 'frog', 'shiba'] },
    fruitKind: { type: 'string', enum: ['strawberry', 'pineapple', 'avocado', 'orange', 'peach', 'watermelon'] },
    skinTone: { type: 'string' },
    eyeColor: { type: 'string' },
    eyeStyle: { type: 'string', enum: ['round', 'sharp', 'gentle', 'starry'] },
    build: { type: 'string', enum: ['slim', 'standard', 'chibi', 'tall'] },
    heightScale: { type: 'number' },
    hairStyle: {
      type: 'string',
      enum: ['bob', 'ponytail', 'spiky', 'twinTails', 'longWave', 'shortCrop', 'curly'],
    },
    bangStyle: { type: 'string', enum: ['straight', 'swept', 'parted', 'spiky'] },
    hairColor: { type: 'string' },
    hairHighlight: { type: 'string' },
    outfit: {
      type: 'string',
      enum: ['hoodie', 'blazer', 'streetJacket', 'sweater', 'dress', 'cyberVest', 'kimono', 'idolSkirt', 'arcaneMage'],
    },
    sleeveStyle: { type: 'string', enum: ['full', 'short', 'sleeveless'] },
    outfitPrimary: { type: 'string' },
    outfitSecondary: { type: 'string' },
    bottomColor: { type: 'string' },
    shoeColor: { type: 'string' },
    headAccessory: {
      type: 'string',
      enum: ['none', 'catEars', 'headphones', 'glasses', 'halo', 'horns', 'crown', 'beanie', 'ribbon', 'visor', 'runeHalo'],
    },
    accessoryColor: { type: 'string' },
    backAccessory: {
      type: 'string',
      enum: ['none', 'backpack', 'wings', 'cape', 'floatingOrb', 'starCape', 'orbitOrbs'],
    },
    handProp: {
      type: 'string',
      enum: ['none', 'microphone', 'wand', 'gamepad', 'mug', 'arcaneOrb'],
    },
    blush: { type: 'number' },
    browThickness: { type: 'number' },
    voicePreset: {
      type: 'string',
      enum: [...ALLOWED_VOICE_PRESETS],
    },
    pitch: { type: 'number' },
    rate: { type: 'number' },
    moodHappiness: { type: 'number' },
    moodAnger: { type: 'number' },
    moodSadness: { type: 'number' },
    greeting: { type: 'string' },
  },
  required: [
    'name', 'role', 'bio', 'species', 'animalKind', 'fruitKind', 'skinTone', 'eyeColor', 'eyeStyle',
    'build', 'heightScale', 'hairStyle', 'bangStyle', 'hairColor', 'hairHighlight', 'outfit',
    'sleeveStyle', 'outfitPrimary', 'outfitSecondary', 'bottomColor', 'shoeColor', 'headAccessory',
    'accessoryColor', 'backAccessory', 'handProp', 'blush', 'browThickness', 'voicePreset',
    'pitch', 'rate', 'moodHappiness', 'moodAnger', 'moodSadness', 'greeting',
  ],
};

function sanitizeHex(val: unknown, fallback: string): string {
  if (typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim())) {
    return val.trim();
  }
  return fallback;
}

function clamp(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const ALLOWED_VIDEO_MIMES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);

function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const u = new URL(trimmed);
    const host = u.hostname.toLowerCase();
    if (host === 'youtu.be') {
      const seg = u.pathname.slice(1).split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(seg) ? seg : null;
    }
    if (host.endsWith('youtube.com')) {
      const v = u.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = u.pathname.split('/').filter(Boolean);
      if (parts.length >= 2 && (parts[0] === 'live' || parts[0] === 'embed')) {
        return /^[a-zA-Z0-9_-]{11}$/.test(parts[1]) ? parts[1] : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      hasYouTubeKey: Boolean(process.env.YOUTUBE_API_KEY && process.env.YOUTUBE_API_KEY !== 'MY_YOUTUBE_API_KEY'),
    });
  });

  app.post('/api/generate-character', async (req, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const media = req.body?.media as
      | { kind?: string; mimeType?: string; data?: string }
      | undefined;

    const hasMedia = Boolean(media && typeof media.data === 'string' && media.data.length > 0);
    if (!hasMedia && (prompt.length < 3 || prompt.length > 600)) {
      res.status(400).json({ error: 'Enter a description (3–600 chars) or upload an image/video reference.' });
      return;
    }
    if (prompt.length > 600) {
      res.status(400).json({ error: 'Prompt must be 600 characters or fewer.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets, or use Local Quick Build.',
        code: 'MISSING_API_KEY',
      });
      return;
    }

    try {
      const textInstruction = hasMedia
        ? `Analyze the attached reference ${media?.kind === 'video' ? 'video' : 'image'} and user note "${prompt || 'Match the appearance, colors, outfit, species, and vibe'}". Design a cohesive 3D VTuber character matching it. Choose species = human, animal (fox/cat/bunny/bear/frog/shiba), or fruit (strawberry/pineapple/avocado/orange/peach/watermelon) if it depicts an animal or fruit character.`
        : `Create a cohesive 3D VTuber character design matching this prompt: "${prompt}". Pick harmonious hex colors and the best species (human, animal, or fruit) plus matching voicePreset.`;

      let interactionInput:
        | string
        | Array<
            | { type: 'image'; mime_type: string; data: string }
            | { type: 'video'; mime_type: string; data: string }
            | { type: 'text'; text: string }
          > = textInstruction;

      if (hasMedia && media && typeof media.data === 'string') {
        const mime = typeof media.mimeType === 'string' ? media.mimeType : '';
        const cleanedData = media.data.replace(/^data:[^;]+;base64,/, '');
        if (cleanedData.length > 14_000_000) {
          res.status(413).json({ error: 'Uploaded media is too large. Please keep images under 6 MB and clips under 8 MB.' });
          return;
        }
        if (media.kind === 'video' && ALLOWED_VIDEO_MIMES.has(mime)) {
          interactionInput = [
            { type: 'video', mime_type: mime, data: cleanedData },
            { type: 'text', text: textInstruction },
          ];
        } else if (ALLOWED_IMAGE_MIMES.has(mime)) {
          interactionInput = [
            { type: 'image', mime_type: mime, data: cleanedData },
            { type: 'text', text: textInstruction },
          ];
        } else {
          res.status(400).json({ error: 'Unsupported media format. Upload PNG, JPEG, WebP, MP4, or WebM.' });
          return;
        }
      }

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: interactionInput,
        system_instruction:
          'You design expressive, stylized 3D VTuber studio characters (human, animal, or fruit mascots). Return ONLY JSON conforming to the schema with valid 6-digit hex color strings.',
        store: false,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: CHARACTER_JSON_SCHEMA,
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'The model returned an empty character design. Please try again.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      const character = {
        name: typeof parsed.name === 'string' ? parsed.name.slice(0, 32) : 'Vesper',
        role: typeof parsed.role === 'string' ? parsed.role.slice(0, 48) : 'Stage Host',
        bio: typeof parsed.bio === 'string' ? parsed.bio.slice(0, 140) : '',
        species: ['human', 'animal', 'fruit'].includes(parsed.species) ? parsed.species : 'human',
        animalKind: ['fox', 'cat', 'bunny', 'bear', 'frog', 'shiba'].includes(parsed.animalKind) ? parsed.animalKind : 'fox',
        fruitKind: ['strawberry', 'pineapple', 'avocado', 'orange', 'peach', 'watermelon'].includes(parsed.fruitKind) ? parsed.fruitKind : 'strawberry',
        skinTone: sanitizeHex(parsed.skinTone, '#f1c7a6'),
        eyeColor: sanitizeHex(parsed.eyeColor, '#3b82f6'),
        eyeStyle: ['round', 'sharp', 'gentle', 'starry'].includes(parsed.eyeStyle) ? parsed.eyeStyle : 'round',
        build: ['slim', 'standard', 'chibi', 'tall'].includes(parsed.build) ? parsed.build : 'standard',
        heightScale: clamp(parsed.heightScale, 0.82, 1.18, 1.0),
        hairStyle: ['bob', 'ponytail', 'spiky', 'twinTails', 'longWave', 'shortCrop', 'curly'].includes(parsed.hairStyle)
          ? parsed.hairStyle
          : 'bob',
        bangStyle: ['straight', 'swept', 'parted', 'spiky'].includes(parsed.bangStyle) ? parsed.bangStyle : 'swept',
        hairColor: sanitizeHex(parsed.hairColor, '#2e3440'),
        hairHighlight: sanitizeHex(parsed.hairHighlight, '#7aa2f7'),
        outfit: ['hoodie', 'blazer', 'streetJacket', 'sweater', 'dress', 'cyberVest', 'kimono', 'idolSkirt', 'arcaneMage'].includes(parsed.outfit)
          ? parsed.outfit
          : 'streetJacket',
        sleeveStyle: ['full', 'short', 'sleeveless'].includes(parsed.sleeveStyle) ? parsed.sleeveStyle : 'full',
        outfitPrimary: sanitizeHex(parsed.outfitPrimary, '#2b3245'),
        outfitSecondary: sanitizeHex(parsed.outfitSecondary, '#f59e0b'),
        bottomColor: sanitizeHex(parsed.bottomColor, '#1f2430'),
        shoeColor: sanitizeHex(parsed.shoeColor, '#e2e8f0'),
        headAccessory: [
          'none', 'catEars', 'headphones', 'glasses', 'halo', 'horns', 'crown', 'beanie', 'ribbon', 'visor', 'runeHalo',
        ].includes(parsed.headAccessory)
          ? parsed.headAccessory
          : 'none',
        accessoryColor: sanitizeHex(parsed.accessoryColor, '#f59e0b'),
        backAccessory: ['none', 'backpack', 'wings', 'cape', 'floatingOrb', 'starCape', 'orbitOrbs'].includes(parsed.backAccessory)
          ? parsed.backAccessory
          : 'none',
        handProp: ['none', 'microphone', 'wand', 'gamepad', 'mug', 'arcaneOrb'].includes(parsed.handProp)
          ? parsed.handProp
          : 'none',
        blush: clamp(parsed.blush, 0, 1, 0.35),
        browThickness: clamp(parsed.browThickness, 0.6, 1.6, 1.0),
        voicePreset: (ALLOWED_VOICE_PRESETS as readonly string[]).includes(parsed.voicePreset)
          ? parsed.voicePreset
          : 'hypeGamer',
        pitch: clamp(parsed.pitch, 0.5, 1.8, 1.0),
        rate: clamp(parsed.rate, 0.7, 1.4, 1.0),
        moodHappiness: clamp(parsed.moodHappiness, 0, 100, 35),
        moodAnger: clamp(parsed.moodAnger, 0, 100, 0),
        moodSadness: clamp(parsed.moodSadness, 0, 100, 0),
        greeting: typeof parsed.greeting === 'string' ? parsed.greeting.slice(0, 160) : 'Ready to go live!',
      };

      res.json({ character });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Character generation failed.';
      console.error('Error in /api/generate-character:', msg);
      res.status(502).json({
        error: 'Unable to generate character from input. Check GEMINI_API_KEY in Settings > Secrets or retry with a smaller file.',
      });
    }
  });

  const MAX_TTS_CACHE_ITEMS = 48;
  const MAX_TTS_CACHE_BYTES = 3 * 1024 * 1024;
  const ttsWavCache = new Map<string, { audioBase64: string; model: string; bytes: number }>();
  const modelCooldownUntil = new Map<string, number>();

  function parseRetryMs(message: string): number {
    const match = message.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/i);
    if (!match) return 10 * 60 * 1000;
    const h = Number(match[1] || 0);
    const m = Number(match[2] || 0);
    const s = Number(match[3] || 0);
    const totalMs = (h * 3600 + m * 60 + s) * 1000;
    if (totalMs <= 0) return 10 * 60 * 1000;
    return Math.min(totalMs, 60 * 60 * 1000);
  }

  function isRateLimitError(err: unknown): { limited: boolean; msg: string; retryText: string } {
    const msg = err instanceof Error ? err.message : String(err ?? '');
    const status = (err as { status?: number })?.status;
    const limited = status === 429 || /\b429\b|rate limit|RESOURCE_EXHAUSTED/i.test(msg);
    const retryMatch = msg.match(/retry in\s+([0-9hms]+)/i);
    return { limited, msg, retryText: retryMatch ? retryMatch[1] : '' };
  }

  function storeTtsWavCache(key: string, audioBase64: string, model: string) {
    const approxBytes = Math.floor(audioBase64.length * 0.75);
    if (approxBytes === 0 || approxBytes > MAX_TTS_CACHE_BYTES) return;
    if (ttsWavCache.size >= MAX_TTS_CACHE_ITEMS) {
      const oldest = ttsWavCache.keys().next().value;
      if (oldest !== undefined) ttsWavCache.delete(oldest);
    }
    ttsWavCache.set(key, { audioBase64, model, bytes: approxBytes });
  }

  app.post('/api/tts', async (req, res) => {
    if (!audioAi) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server for native AI voices.',
        code: 'MISSING_API_KEY',
      });
      return;
    }

    const body = req.body as Record<string, unknown> | undefined;
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    if (text.length < 1 || text.length > 800) {
      res.status(400).json({ error: 'Text must be between 1 and 800 characters.' });
      return;
    }

    const accentKey =
      typeof body?.accent === 'string' && body.accent in TTS_ACCENT_PROFILES
        ? body.accent
        : 'en-US';
    const presetKey =
      typeof body?.preset === 'string' && body.preset in TTS_PRESET_PROFILES
        ? body.preset
        : 'hypeGamer';
    const genderKey = ['female', 'male', 'neutral'].includes(String(body?.gender))
      ? (body?.gender as 'female' | 'male' | 'neutral')
      : 'neutral';
    const ageKey = ['child', 'teen', 'youngAdult', 'adult', 'senior'].includes(String(body?.ageGroup))
      ? (body?.ageGroup as 'child' | 'teen' | 'youngAdult' | 'adult' | 'senior')
      : 'youngAdult';

    const rawMood = body?.mood as
      | { happiness?: unknown; anger?: unknown; sadness?: unknown; surprise?: unknown }
      | undefined;
    const happiness = clamp(rawMood?.happiness, 0, 100, 0);
    const anger = clamp(rawMood?.anger, 0, 100, 0);
    const sadness = clamp(rawMood?.sadness, 0, 100, 0);
    const surprise = clamp(rawMood?.surprise, 0, 100, 0);

    const moodHints: string[] = [];
    if (happiness >= 60) moodHints.push('genuinely hyped, smiling, upbeat');
    if (anger >= 55) moodHints.push('passionate, fired up, annoyed competitive energy');
    if (sadness >= 55) moodHints.push('disappointed, heavy-hearted, deflated sighing tone');
    if (surprise >= 55) moodHints.push('stunned, shocked, wide-eyed surprise');
    const moodBucket =
      [
        happiness >= 60 ? 'H' : '',
        anger >= 55 ? 'A' : '',
        sadness >= 55 ? 'S' : '',
        surprise >= 55 ? 'U' : '',
      ].join('') || 'N';
    const moodClause =
      moodHints.length > 0
        ? `Current emotional state: ${moodHints.join(', ')}.`
        : 'Current emotional state: naturally expressive and engaged.';

    const accent = TTS_ACCENT_PROFILES[accentKey];
    const preset = TTS_PRESET_PROFILES[presetKey];

    const ageDescriptions: Record<typeof ageKey, string> = {
      child: 'a young kid (around 8–11 years old) with a naturally bright, youthful speaking voice',
      teen: 'a teenager (around 14–17 years old) with lively youthful energy',
      youngAdult: 'a young adult streamer (around 18–29 years old) with punchy everyday charisma',
      adult: 'a mature adult (around 30–50 years old) with a grounded, confident tone',
      senior: 'an older senior/elder (60+ years old) with warm, seasoned wisdom and slightly textured tone',
    };
    const genderLabel =
      genderKey === 'female'
        ? 'female'
        : genderKey === 'male'
          ? 'male'
          : 'androgynous gender-neutral';

    let selectedVoice = preset.voice;
    if (genderKey === 'female') {
      selectedVoice = [
        'romantic',
        'veryRomantic',
        'arcaneMage',
        'cozyStory',
        'echoSpirit',
        'chillStreamer',
        'alien',
      ].includes(presetKey)
        ? 'Zephyr'
        : 'Kore';
    } else if (genderKey === 'male') {
      selectedVoice = ['arcaneMage', 'narratorEpic', 'monster', 'cunning', 'veryRomantic'].includes(presetKey)
        ? 'Charon'
        : ['proEsports', 'radio', 'robotic', 'authoritative'].includes(presetKey)
          ? 'Fenrir'
          : 'Puck';
    }

    // Restored exact 11:37 rich style prompt to lock native accent, gender, age, persona & prevent singing.
    const stylePrompt = [
      `Speaker profile: ${genderLabel} voice sounding like ${ageDescriptions[ageKey]}.`,
      preset.style,
      accent.instruction,
      moodClause,
      'IMPORTANT: Read aloud purely as natural spoken speech like a real person talking live on a gaming or Just Chatting stream. Do NOT sing, do NOT add musical pitch contours, do NOT stretch vowels into melodies.',
    ].join(' ');

    const cacheKey = `v2|${presetKey}|${accentKey}|${genderKey}|${ageKey}|${moodBucket}|${text}`;
    const cached = ttsWavCache.get(cacheKey);
    if (cached) {
      res.json({
        mimeType: 'audio/wav',
        audioBase64: cached.audioBase64,
        accent: accentKey,
        preset: presetKey,
        gender: genderKey,
        ageGroup: ageKey,
        model: cached.model,
        cached: true,
      });
      return;
    }

    const formatRetryDuration = (ms: number): string => {
      const totalSec = Math.max(1, Math.ceil(ms / 1000));
      const h = Math.floor(totalSec / 3600);
      const m = Math.floor((totalSec % 3600) / 60);
      const s = totalSec % 60;
      if (h > 0) return m > 0 ? `${h}h${m}m` : `${h}h`;
      if (m > 0) return s > 0 ? `${m}m${s}s` : `${m}m`;
      return `${s}s`;
    };

    // Try the exact 11:37 flagship model first; only fall back to lite if flagship hits 429.
    const now = Date.now();
    const candidates = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'];
    let lastRateLimitRetry = '';
    let lastRateLimitRetryMs = 0;
    let minRemainingCooldownMs = Infinity;
    let allRateLimited = true;
    let lastErrMsg = '';

    for (const model of candidates) {
      const blockedUntil = modelCooldownUntil.get(model) ?? 0;
      if (now < blockedUntil) {
        minRemainingCooldownMs = Math.min(minRemainingCooldownMs, blockedUntil - now);
        continue;
      }
      allRateLimited = false;
      try {
        const interaction = await audioAi.interactions.create({
          model,
          input: [
            {
              type: 'text',
              text,
              annotations: [
                {
                  type: 'speech_metadata',
                  style: stylePrompt,
                },
              ],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [
              {
                language: accent.lang,
                voice: selectedVoice,
              },
            ],
          },
          store: false,
        });

        const audio = interaction.output_audio;
        if (!audio?.data) {
          lastErrMsg = 'The TTS model returned no audio data.';
          continue;
        }

        storeTtsWavCache(cacheKey, audio.data, model);
        res.json({
          mimeType: 'audio/wav',
          audioBase64: audio.data,
          accent: accentKey,
          preset: presetKey,
          gender: genderKey,
          ageGroup: ageKey,
          model,
        });
        return;
      } catch (err: unknown) {
        const info = isRateLimitError(err);
        lastErrMsg = info.msg;
        if (info.limited) {
          const retryMs = parseRetryMs(info.msg);
          modelCooldownUntil.set(model, Date.now() + retryMs);
          minRemainingCooldownMs = Math.min(minRemainingCooldownMs, retryMs);
          lastRateLimitRetryMs = Math.max(lastRateLimitRetryMs, retryMs);
          if (info.retryText) lastRateLimitRetry = info.retryText;
          console.warn(`Rate limit in /api/tts (${model}):`, info.msg);
          allRateLimited = true;
          continue;
        }
        console.error(`Error in /api/tts (${model}):`, info.msg);
        break;
      }
    }

    if (allRateLimited) {
      const effectiveRetryMs = Number.isFinite(minRemainingCooldownMs)
        ? Math.max(1000, Math.round(minRemainingCooldownMs))
        : lastRateLimitRetryMs;
      const effectiveRetryText =
        lastRateLimitRetry || (effectiveRetryMs > 0 ? formatRetryDuration(effectiveRetryMs) : '');
      res.status(429).json({
        code: 'RATE_LIMIT',
        retryAfter: effectiveRetryText || undefined,
        retryAfterMs: effectiveRetryMs > 0 ? effectiveRetryMs : undefined,
        error: `Daily Free Tier limit reached (10 requests/day) for Gemini native voices${effectiveRetryText ? `. Resets in ${effectiveRetryText}` : ''}. Upgrade your key in Settings > Secrets for unlimited native accents, gender, age & emotions.`,
      });
      return;
    }

    res.status(502).json({
      error: lastErrMsg || 'Native AI voice generation failed. Using temporary browser voice.',
    });
  });

  // --- Broadcast-compatible fallback TTS (returns MP3/WAV so Web Audio + OBS Browser Source capture it) ---
  const MAX_FALLBACK_TTS_CACHE = 64;
  const fallbackTtsCache = new Map<string, { audioBase64: string; mimeType: string }>();

  function splitTtsChunks(text: string, maxLen = 175): string[] {
    const clean = text.replace(/\s+/g, ' ').trim();
    if (clean.length <= maxLen) return [clean];
    const chunks: string[] = [];
    let remaining = clean;
    while (remaining.length > maxLen) {
      let cut = remaining.lastIndexOf('. ', maxLen);
      if (cut < maxLen * 0.4) cut = remaining.lastIndexOf('! ', maxLen);
      if (cut < maxLen * 0.4) cut = remaining.lastIndexOf('? ', maxLen);
      if (cut < maxLen * 0.4) cut = remaining.lastIndexOf(', ', maxLen);
      if (cut < maxLen * 0.4) cut = remaining.lastIndexOf(' ', maxLen);
      if (cut <= 0) cut = maxLen;
      chunks.push(remaining.slice(0, cut + 1).trim());
      remaining = remaining.slice(cut + 1).trim();
    }
    if (remaining) chunks.push(remaining);
    return chunks.slice(0, 6);
  }

  function mapFallbackLang(raw: string): string {
    const clean = raw.trim();
    if (!/^[a-zA-Z]{2,3}(?:-[a-zA-Z]{2,4})?$/.test(clean)) return 'en';
    const lower = clean.toLowerCase();
    if (lower === 'en-gb') return 'en-GB';
    if (lower === 'en-in') return 'en-IN';
    if (lower === 'zh-tw') return 'zh-TW';
    if (lower === 'zh-cn') return 'zh-CN';
    if (lower === 'fil-ph' || lower === 'fil') return 'tl';
    const prefix = lower.split('-')[0];
    return prefix || 'en';
  }

  async function fetchGoogleTranslateTtsChunk(chunk: string, lang: string): Promise<Buffer | null> {
    const u = new URL('https://translate.google.com/translate_tts');
    u.searchParams.set('ie', 'UTF-8');
    u.searchParams.set('client', 'tw-ob');
    u.searchParams.set('tl', lang);
    u.searchParams.set('q', chunk);
    const resp = await fetch(u.toString(), {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Referer: 'https://translate.google.com/',
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) return null;
    const arr = await resp.arrayBuffer();
    if (arr.byteLength < 128) return null;
    return Buffer.from(arr);
  }

  function runBinaryForAudio(cmd: string, args: string[], outPath?: string): Promise<Buffer | null> {
    return new Promise((resolve) => {
      const stdoutChunks: Buffer[] = [];
      let settled = false;
      const done = (buf: Buffer | null) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (outPath) {
          fs.promises.unlink(outPath).catch(() => {});
        }
        resolve(buf);
      };
      let proc: ChildProcessWithoutNullStreams;
      try {
        proc = spawn(cmd, args, { shell: false });
      } catch {
        done(null);
        return;
      }
      const timer = setTimeout(() => {
        try {
          proc.kill('SIGKILL');
        } catch {
          // ignore
        }
        done(null);
      }, 6000);
      if (!outPath) {
        proc.stdout.on('data', (d: Buffer) => stdoutChunks.push(d));
      }
      proc.on('error', () => done(null));
      proc.on('close', async (code) => {
        if (code !== 0) {
          done(null);
          return;
        }
        if (outPath) {
          try {
            const fileBuf = await fs.promises.readFile(outPath);
            done(fileBuf.byteLength > 128 ? fileBuf : null);
          } catch {
            done(null);
          }
        } else {
          const joined = Buffer.concat(stdoutChunks);
          done(joined.byteLength > 128 ? joined : null);
        }
      });
    });
  }

  async function synthesizeOfflineOsTts(text: string): Promise<{ buf: Buffer; mimeType: string } | null> {
    const tmpFile = path.join(os.tmpdir(), `kairo-fb-${crypto.randomUUID()}.wav`);
    if (process.platform === 'darwin') {
      const buf = await runBinaryForAudio('say', ['-o', tmpFile, '--data-format=LEI16@22050', text], tmpFile);
      if (buf) return { buf, mimeType: 'audio/wav' };
    } else if (process.platform === 'win32') {
      const psScript = [
        'Add-Type -AssemblyName System.Speech;',
        '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer;',
        '$s.SetOutputToWaveFile($env:KAIRO_TTS_OUT);',
        '$s.Speak($env:KAIRO_TTS_TEXT);',
        '$s.Dispose();',
      ].join(' ');
      const buf = await new Promise<Buffer | null>((resolve) => {
        let settled = false;
        const done = (b: Buffer | null) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          fs.promises.unlink(tmpFile).catch(() => {});
          resolve(b);
        };
        let proc: ChildProcessWithoutNullStreams;
        try {
          proc = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
            shell: false,
            env: { ...process.env, KAIRO_TTS_OUT: tmpFile, KAIRO_TTS_TEXT: text },
          });
        } catch {
          done(null);
          return;
        }
        const timer = setTimeout(() => {
          try { proc.kill('SIGKILL'); } catch { /* ignore */ }
          done(null);
        }, 7000);
        proc.on('error', () => done(null));
        proc.on('close', async (code) => {
          if (code !== 0) {
            done(null);
            return;
          }
          try {
            const fileBuf = await fs.promises.readFile(tmpFile);
            done(fileBuf.byteLength > 128 ? fileBuf : null);
          } catch {
            done(null);
          }
        });
      });
      if (buf) return { buf, mimeType: 'audio/wav' };
    } else {
      const espeakNg = await runBinaryForAudio('espeak-ng', ['--stdout', text]);
      if (espeakNg) return { buf: espeakNg, mimeType: 'audio/wav' };
      const espeak = await runBinaryForAudio('espeak', ['--stdout', text]);
      if (espeak) return { buf: espeak, mimeType: 'audio/wav' };
    }
    return null;
  }

  app.post('/api/tts-fallback', async (req, res) => {
    const body = req.body as Record<string, unknown> | undefined;
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    if (text.length < 1 || text.length > 800) {
      res.status(400).json({ error: 'Text must be between 1 and 800 characters.' });
      return;
    }
    const rawLang = typeof body?.lang === 'string' ? body.lang : 'en';
    const lang = mapFallbackLang(rawLang);
    const cacheKey = `${lang}|${text}`;
    const cached = fallbackTtsCache.get(cacheKey);
    if (cached) {
      res.json({ audioBase64: cached.audioBase64, mimeType: cached.mimeType, cached: true });
      return;
    }

    try {
      const chunks = splitTtsChunks(text);
      const buffers: Buffer[] = [];
      let activeLang = lang;
      for (const chunk of chunks) {
        let part = await fetchGoogleTranslateTtsChunk(chunk, activeLang).catch(() => null);
        if (!part && activeLang !== 'en') {
          activeLang = activeLang.includes('-') ? activeLang.split('-')[0] : 'en';
          part = await fetchGoogleTranslateTtsChunk(chunk, activeLang).catch(() => null);
        }
        if (!part) {
          buffers.length = 0;
          break;
        }
        buffers.push(part);
      }

      let audioBuf: Buffer | null = null;
      let mimeType = 'audio/mpeg';
      if (buffers.length > 0) {
        audioBuf = Buffer.concat(buffers);
        mimeType = 'audio/mpeg';
      } else {
        const offline = await synthesizeOfflineOsTts(text);
        if (offline) {
          audioBuf = offline.buf;
          mimeType = offline.mimeType;
        }
      }

      if (!audioBuf || audioBuf.byteLength < 128) {
        res.status(502).json({ error: 'Fallback audio synthesis unavailable.' });
        return;
      }

      const audioBase64 = audioBuf.toString('base64');
      if (fallbackTtsCache.size >= MAX_FALLBACK_TTS_CACHE) {
        const oldest = fallbackTtsCache.keys().next().value;
        if (oldest !== undefined) fallbackTtsCache.delete(oldest);
      }
      fallbackTtsCache.set(cacheKey, { audioBase64, mimeType });
      res.json({ audioBase64, mimeType });
    } catch {
      res.status(502).json({ error: 'Fallback audio synthesis failed.' });
    }
  });

  // --- Direct RTMP/RTMPS live stream relay (YouTube, Twitch, Kick, Custom RTMP) ---
  interface StreamSession {
    id: string;
    platform: string;
    proc: ChildProcessWithoutNullStreams;
    startedAt: number;
    streamKey: string;
    bytesSent: number;
    lastError: string | null;
    idleTimer: NodeJS.Timeout | null;
  }

  let activeStream: StreamSession | null = null;
  const ffmpegAvailable = fs.existsSync('/usr/bin/ffmpeg') || fs.existsSync('/usr/local/bin/ffmpeg');

  function isBlockedHost(hostname: string): boolean {
    const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (!h || h === 'localhost' || h === '0.0.0.0' || h === '::1' || h.endsWith('.local')) return true;
    if (h.startsWith('::ffff:') || h.startsWith('fe80:') || h.startsWith('fc') || h.startsWith('fd')) return true;
    if (/^(0x[0-9a-f]+|\d+)$/i.test(h)) return true;
    if (/^127\./.test(h)) return true;
    if (/^10\./.test(h)) return true;
    if (/^192\.168\./.test(h)) return true;
    if (/^169\.254\./.test(h)) return true;
    const m = /^172\.(\d+)\./.exec(h);
    if (m && Number(m[1]) >= 16 && Number(m[1]) <= 31) return true;
    return false;
  }

  function validateRtmpTarget(ingestUrl: string, streamKey: string): string | null {
    const cleanUrl = ingestUrl.trim();
    const cleanKey = streamKey.trim();
    if (!cleanKey || cleanKey.length > 260 || /[\r\n\0\s]/.test(cleanKey)) {
      return null;
    }
    if (/[\r\n\0\s]/.test(cleanUrl)) {
      return null;
    }
    try {
      const parsed = new URL(cleanUrl);
      if (parsed.protocol !== 'rtmp:' && parsed.protocol !== 'rtmps:') {
        return null;
      }
      if (isBlockedHost(parsed.hostname)) {
        return null;
      }
      const trimmedBase = cleanUrl.replace(/\/+$/, '');
      return `${trimmedBase}/${cleanKey}`;
    } catch {
      return null;
    }
  }

  function stopActiveStream() {
    if (!activeStream) return;
    const sess = activeStream;
    activeStream = null;
    if (sess.idleTimer) clearTimeout(sess.idleTimer);
    try {
      sess.proc.stdin.end();
    } catch {
      // ignore
    }
    try {
      sess.proc.kill('SIGTERM');
    } catch {
      // ignore
    }
  }

  function redactKey(text: string, key: string): string {
    if (!key) return text;
    return text.split(key).join('***REDACTED***');
  }

  app.get('/api/stream/status', (_req, res) => {
    res.json({
      ffmpegAvailable,
      active: Boolean(activeStream),
      platform: activeStream?.platform ?? null,
      startedAt: activeStream?.startedAt ?? null,
      bytesSent: activeStream?.bytesSent ?? 0,
      lastError: activeStream?.lastError ?? null,
    });
  });

  app.post('/api/stream/start', (req, res) => {
    if (!ffmpegAvailable) {
      res.status(503).json({
        error: 'ffmpeg is not installed on this server. Use the OBS Browser Source URL or install ffmpeg locally to push RTMP directly.',
      });
      return;
    }

    const platform = typeof req.body?.platform === 'string' ? req.body.platform.slice(0, 24) : 'custom';
    const ingestUrl = typeof req.body?.ingestUrl === 'string' ? req.body.ingestUrl : '';
    const streamKey = typeof req.body?.streamKey === 'string' ? req.body.streamKey : '';
    const hasAudio = Boolean(req.body?.hasAudio);
    const fps = clamp(req.body?.fps, 24, 60, 30);
    const videoBitrateKbps = clamp(req.body?.bitrateKbps, 1200, 6000, 2500);

    const fullTarget = validateRtmpTarget(ingestUrl, streamKey);
    if (!fullTarget) {
      res.status(400).json({
        error: 'Enter a valid public RTMP/RTMPS ingest URL and a valid stream key (no spaces).',
      });
      return;
    }

    // Stop any previous session cleanly
    stopActiveStream();

    const args: string[] = [
      '-loglevel', 'warning',
      '-fflags', '+genpts',
      '-f', 'webm',
      '-i', 'pipe:0',
    ];
    if (!hasAudio) {
      // Inject silent stereo AAC track so YouTube/Twitch/Kick always accept the feed
      args.push('-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100', '-shortest');
    }
    args.push(
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-tune', 'zerolatency',
      '-pix_fmt', 'yuv420p',
      '-r', String(fps),
      '-g', String(fps * 2),
      '-b:v', `${videoBitrateKbps}k`,
      '-maxrate', `${videoBitrateKbps}k`,
      '-bufsize', `${videoBitrateKbps * 2}k`,
      '-c:a', 'aac',
      '-b:a', '128k',
      '-ar', '44100',
      '-ac', '2',
      '-f', 'flv',
      fullTarget
    );

    try {
      const proc = spawn('ffmpeg', args, { shell: false });
      const sessionId = crypto.randomUUID();
      const session: StreamSession = {
        id: sessionId,
        platform,
        proc,
        startedAt: Date.now(),
        streamKey: streamKey.trim(),
        bytesSent: 0,
        lastError: null,
        idleTimer: null,
      };

      const resetIdle = () => {
        if (session.idleTimer) clearTimeout(session.idleTimer);
        session.idleTimer = setTimeout(() => {
          if (activeStream?.id === sessionId) {
            stopActiveStream();
          }
        }, 45_000);
      };
      resetIdle();

      proc.stderr.on('data', (buf: Buffer) => {
        const line = redactKey(buf.toString('utf8').trim(), session.streamKey).slice(0, 260);
        if (line) {
          session.lastError = line;
        }
      });

      proc.on('error', (err) => {
        session.lastError = redactKey(err.message, session.streamKey).slice(0, 200);
        if (activeStream?.id === sessionId) activeStream = null;
      });

      proc.on('close', () => {
        if (session.idleTimer) clearTimeout(session.idleTimer);
        if (activeStream?.id === sessionId) activeStream = null;
      });

      activeStream = session;
      res.json({ ok: true, sessionId, platform, startedAt: session.startedAt });
    } catch {
      res.status(500).json({ error: 'Could not launch ffmpeg stream relay.' });
    }
  });

  app.post(
    '/api/stream/chunk',
    express.raw({ type: 'application/octet-stream', limit: '5mb' }),
    (req, res) => {
      const sessionId = typeof req.query.sessionId === 'string' ? req.query.sessionId : '';
      if (!activeStream || activeStream.id !== sessionId) {
        res.status(409).json({
          error: activeStream?.lastError || 'Live stream relay is not active.',
          active: false,
        });
        return;
      }
      const chunk = req.body as Buffer;
      if (!Buffer.isBuffer(chunk) || chunk.length === 0) {
        res.status(400).json({ error: 'Empty video chunk.' });
        return;
      }

      if (activeStream.idleTimer) clearTimeout(activeStream.idleTimer);
      const currentSess = activeStream;
      currentSess.idleTimer = setTimeout(() => {
        if (activeStream?.id === currentSess.id) stopActiveStream();
      }, 45_000);

      try {
        if (currentSess.proc.stdin.writable) {
          currentSess.proc.stdin.write(chunk);
          currentSess.bytesSent += chunk.length;
        }
        res.json({ ok: true, bytesSent: currentSess.bytesSent });
      } catch {
        stopActiveStream();
        res.status(502).json({ error: 'Failed writing media chunk to live stream relay.', active: false });
      }
    }
  );

  app.post('/api/stream/stop', (req, res) => {
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : '';
    if (activeStream && (!sessionId || activeStream.id === sessionId)) {
      stopActiveStream();
    }
    res.json({ ok: true });
  });

  process.on('exit', () => stopActiveStream());

  app.post('/api/youtube-chat', async (req, res) => {
    const apiKey = process.env.YOUTUBE_API_KEY;
    if (!apiKey || apiKey === 'MY_YOUTUBE_API_KEY') {
      res.status(503).json({
        error: 'YOUTUBE_API_KEY is not configured on the server. Add it to your local .env file or Settings > Secrets to pull live YouTube chat automatically.',
        code: 'MISSING_YOUTUBE_KEY',
      });
      return;
    }

    const input = typeof req.body?.videoInput === 'string' ? req.body.videoInput : '';
    const existingChatId = typeof req.body?.liveChatId === 'string' ? req.body.liveChatId.trim() : '';
    const pageToken = typeof req.body?.pageToken === 'string' ? req.body.pageToken.trim() : '';

    try {
      let liveChatId = existingChatId;

      if (!liveChatId) {
        const videoId = extractYouTubeVideoId(input);
        if (!videoId) {
          res.status(400).json({ error: 'Enter a valid YouTube Live URL or 11-character video ID.' });
          return;
        }
        const vidUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
        vidUrl.searchParams.set('part', 'liveStreamingDetails');
        vidUrl.searchParams.set('id', videoId);
        vidUrl.searchParams.set('key', apiKey);

        const vidResp = await fetch(vidUrl.toString());
        if (!vidResp.ok) {
          res.status(502).json({ error: 'YouTube API rejected the video lookup. Check your YOUTUBE_API_KEY and quota.' });
          return;
        }
        const vidData = (await vidResp.json()) as {
          items?: Array<{ liveStreamingDetails?: { activeLiveChatId?: string } }>;
        };
        liveChatId = vidData.items?.[0]?.liveStreamingDetails?.activeLiveChatId ?? '';
        if (!liveChatId) {
          res.status(404).json({ error: 'No active live chat found for that YouTube video.' });
          return;
        }
      }

      if (!/^[a-zA-Z0-9._-]{8,180}$/.test(liveChatId)) {
        res.status(400).json({ error: 'Invalid live chat ID format.' });
        return;
      }

      const chatUrl = new URL('https://www.googleapis.com/youtube/v3/liveChat/messages');
      chatUrl.searchParams.set('liveChatId', liveChatId);
      chatUrl.searchParams.set('part', 'snippet,authorDetails');
      chatUrl.searchParams.set('maxResults', '25');
      chatUrl.searchParams.set('key', apiKey);
      if (pageToken && /^[a-zA-Z0-9._=-]{1,200}$/.test(pageToken)) {
        chatUrl.searchParams.set('pageToken', pageToken);
      }

      const chatResp = await fetch(chatUrl.toString());
      if (!chatResp.ok) {
        res.status(502).json({ error: 'Failed to poll YouTube Live chat messages.' });
        return;
      }
      const chatData = (await chatResp.json()) as {
        nextPageToken?: string;
        pollingIntervalMillis?: number;
        items?: Array<{
          id?: string;
          snippet?: { displayMessage?: string; publishedAt?: string };
          authorDetails?: { displayName?: string };
        }>;
      };

      const messages = (chatData.items ?? []).map((item) => ({
        id: item.id ?? String(Date.now() + Math.random()),
        author: (item.authorDetails?.displayName ?? 'Viewer').slice(0, 40),
        text: (item.snippet?.displayMessage ?? '').slice(0, 280),
        timestamp: item.snippet?.publishedAt ? Date.parse(item.snippet.publishedAt) : Date.now(),
      })).filter((m) => m.text.length > 0);

      res.json({
        liveChatId,
        nextPageToken: chatData.nextPageToken ?? '',
        pollingIntervalMillis: Math.max(3000, Number(chatData.pollingIntervalMillis) || 5000),
        messages,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'YouTube chat request failed.';
      console.error('Error in /api/youtube-chat:', msg);
      res.status(502).json({ error: 'Could not reach YouTube Live chat service.' });
    }
  });

  // --- Real-time OBS Browser Source Live Sync Hub (SSE) ---
  // OBS Studio runs an isolated CEF browser with its own localStorage/memory,
  // so pushing state & events through Express keeps ?obs=1 100% live in sync.
  const obsClients = new Set<express.Response>();
  let obsLatestState: Record<string, unknown> | null = null;

  const broadcastObsPayload = (event: { type: string; payload: unknown }) => {
    const serialized = `data: ${JSON.stringify(event)}\n\n`;
    for (const client of obsClients) {
      if (client.writableEnded) {
        obsClients.delete(client);
        continue;
      }
      try {
        client.write(serialized);
      } catch {
        obsClients.delete(client);
      }
    }
  };

  app.get('/api/obs-sync/events', (_req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    obsClients.add(res);
    // Push the latest live stage snapshot immediately on connect.
    if (obsLatestState) {
      res.write(`data: ${JSON.stringify({ type: 'state', payload: obsLatestState })}\n\n`);
    } else {
      res.write(`data: ${JSON.stringify({ type: 'hello', payload: { clients: obsClients.size } })}\n\n`);
    }

    const heartbeat = setInterval(() => {
      if (res.writableEnded) {
        clearInterval(heartbeat);
        obsClients.delete(res);
        return;
      }
      res.write(': ping\n\n');
    }, 15000);

    res.on('close', () => {
      clearInterval(heartbeat);
      obsClients.delete(res);
    });
  });

  app.post('/api/obs-sync/state', (req, res) => {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      res.status(400).json({ error: 'Invalid state snapshot payload.' });
      return;
    }
    obsLatestState = body as Record<string, unknown>;
    broadcastObsPayload({ type: 'state', payload: obsLatestState });
    res.json({ ok: true, clients: obsClients.size });
  });

  const ALLOWED_OBS_EVENTS = new Set([
    'action',
    'emote',
    'callout',
    'resetPositions',
    'transforms',
    'speaking',
    'audioAsmr',
    'audioSpeech',
    'audioFallbackSpeech',
    'audioStop',
  ]);

  app.post('/api/obs-sync/event', (req, res) => {
    const body = req.body as { type?: unknown; payload?: unknown } | undefined;
    const type = typeof body?.type === 'string' ? body.type : '';
    if (!ALLOWED_OBS_EVENTS.has(type)) {
      res.status(400).json({ error: 'Invalid OBS sync event type.' });
      return;
    }
    if (type === 'transforms' && obsLatestState && body?.payload && typeof body.payload === 'object') {
      obsLatestState = { ...obsLatestState, transforms: body.payload };
    }
    broadcastObsPayload({ type, payload: body?.payload ?? null });
    res.json({ ok: true, clients: obsClients.size });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kairo Stage running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
