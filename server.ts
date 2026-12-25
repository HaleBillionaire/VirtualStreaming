import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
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

const CHARACTER_JSON_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string', description: 'Short character name (1-2 words).' },
    role: { type: 'string', description: 'Short archetype/persona title (2-4 words).' },
    bio: { type: 'string', description: 'One short sentence describing personality.' },
    skinTone: { type: 'string', description: 'Hex color for skin tone.' },
    eyeColor: { type: 'string', description: 'Hex color for iris.' },
    eyeStyle: { type: 'string', enum: ['round', 'sharp', 'gentle', 'starry'] },
    build: { type: 'string', enum: ['slim', 'standard', 'chibi', 'tall'] },
    heightScale: { type: 'number', description: 'Scale between 0.85 and 1.15.' },
    hairStyle: {
      type: 'string',
      enum: ['bob', 'ponytail', 'spiky', 'twinTails', 'longWave', 'shortCrop', 'curly'],
    },
    hairColor: { type: 'string', description: 'Hex color for main hair.' },
    hairHighlight: { type: 'string', description: 'Hex color for hair tips/highlights.' },
    outfit: {
      type: 'string',
      enum: ['hoodie', 'blazer', 'streetJacket', 'sweater', 'dress', 'cyberVest'],
    },
    outfitPrimary: { type: 'string', description: 'Hex color for main top clothing.' },
    outfitSecondary: { type: 'string', description: 'Hex color for trim/accents.' },
    bottomColor: { type: 'string', description: 'Hex color for pants or skirt.' },
    shoeColor: { type: 'string', description: 'Hex color for shoes.' },
    headAccessory: {
      type: 'string',
      enum: ['none', 'catEars', 'headphones', 'glasses', 'halo', 'horns', 'crown', 'beanie', 'ribbon', 'visor'],
    },
    accessoryColor: { type: 'string', description: 'Hex color for accessories.' },
    backAccessory: {
      type: 'string',
      enum: ['none', 'backpack', 'wings', 'cape', 'floatingOrb'],
    },
    handProp: {
      type: 'string',
      enum: ['none', 'microphone', 'wand', 'gamepad', 'mug'],
    },
    blush: { type: 'number', description: 'Blush intensity from 0 to 1.' },
    browThickness: { type: 'number', description: 'Brow thickness from 0.6 to 1.6.' },
    pitch: { type: 'number', description: 'Suggested voice pitch from 0.65 to 1.45.' },
    rate: { type: 'number', description: 'Suggested speech rate from 0.85 to 1.25.' },
    moodHappiness: { type: 'number', description: 'Initial happiness 0 to 100.' },
    moodAnger: { type: 'number', description: 'Initial anger 0 to 100.' },
    moodSadness: { type: 'number', description: 'Initial sadness 0 to 100.' },
    greeting: { type: 'string', description: 'A short intro line the character says aloud.' },
  },
  required: [
    'name', 'role', 'bio', 'skinTone', 'eyeColor', 'eyeStyle', 'build', 'heightScale',
    'hairStyle', 'hairColor', 'hairHighlight', 'outfit', 'outfitPrimary', 'outfitSecondary',
    'bottomColor', 'shoeColor', 'headAccessory', 'accessoryColor', 'backAccessory', 'handProp',
    'blush', 'browThickness', 'pitch', 'rate', 'moodHappiness', 'moodAnger', 'moodSadness', 'greeting',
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
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      hasGeminiKey: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      hasYouTubeKey: Boolean(process.env.YOUTUBE_API_KEY && process.env.YOUTUBE_API_KEY !== 'MY_YOUTUBE_API_KEY'),
    });
  });

  app.post('/api/generate-character', async (req, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    if (!prompt || prompt.length < 3 || prompt.length > 500) {
      res.status(400).json({ error: 'Please enter a character description between 3 and 500 characters.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets, or use Quick Create below.',
        code: 'MISSING_API_KEY',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: `Create a cohesive 3D VTuber character design matching this prompt: "${prompt}". Pick harmonious, visually appealing hex colors (avoid muddy grays or garish pure neon unless explicitly requested).`,
        system_instruction:
          'You design expressive, stylized 3D VTuber studio characters. Return ONLY JSON conforming to the schema. Ensure skinTone, hairColor, hairHighlight, outfitPrimary, outfitSecondary, bottomColor, shoeColor, eyeColor, and accessoryColor are valid 6-digit hex strings like #2d3748.',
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
        skinTone: sanitizeHex(parsed.skinTone, '#f1c7a6'),
        eyeColor: sanitizeHex(parsed.eyeColor, '#3b82f6'),
        eyeStyle: ['round', 'sharp', 'gentle', 'starry'].includes(parsed.eyeStyle) ? parsed.eyeStyle : 'round',
        build: ['slim', 'standard', 'chibi', 'tall'].includes(parsed.build) ? parsed.build : 'standard',
        heightScale: clamp(parsed.heightScale, 0.85, 1.15, 1.0),
        hairStyle: ['bob', 'ponytail', 'spiky', 'twinTails', 'longWave', 'shortCrop', 'curly'].includes(parsed.hairStyle)
          ? parsed.hairStyle
          : 'bob',
        hairColor: sanitizeHex(parsed.hairColor, '#2e3440'),
        hairHighlight: sanitizeHex(parsed.hairHighlight, '#7aa2f7'),
        outfit: ['hoodie', 'blazer', 'streetJacket', 'sweater', 'dress', 'cyberVest'].includes(parsed.outfit)
          ? parsed.outfit
          : 'streetJacket',
        outfitPrimary: sanitizeHex(parsed.outfitPrimary, '#2b3245'),
        outfitSecondary: sanitizeHex(parsed.outfitSecondary, '#f59e0b'),
        bottomColor: sanitizeHex(parsed.bottomColor, '#1f2430'),
        shoeColor: sanitizeHex(parsed.shoeColor, '#e2e8f0'),
        headAccessory: [
          'none', 'catEars', 'headphones', 'glasses', 'halo', 'horns', 'crown', 'beanie', 'ribbon', 'visor',
        ].includes(parsed.headAccessory)
          ? parsed.headAccessory
          : 'none',
        accessoryColor: sanitizeHex(parsed.accessoryColor, '#f59e0b'),
        backAccessory: ['none', 'backpack', 'wings', 'cape', 'floatingOrb'].includes(parsed.backAccessory)
          ? parsed.backAccessory
          : 'none',
        handProp: ['none', 'microphone', 'wand', 'gamepad', 'mug'].includes(parsed.handProp)
          ? parsed.handProp
          : 'none',
        blush: clamp(parsed.blush, 0, 1, 0.35),
        browThickness: clamp(parsed.browThickness, 0.6, 1.6, 1.0),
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
        error: 'Unable to generate character right now. Check GEMINI_API_KEY in Settings > Secrets or retry.',
      });
    }
  });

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
