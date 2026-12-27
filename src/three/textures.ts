import * as THREE from 'three';
import type { EmoteType, EyeStyle } from '../types/vtuber';

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createEyeTexture(colorHex: string, style: EyeStyle, maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Warm sclera
  ctx.fillStyle = '#faf8f5';
  ctx.fillRect(0, 0, size, size);

  // Subtle top eyelid shadow on sclera
  const scleraShadow = ctx.createLinearGradient(0, 0, 0, size * 0.45);
  scleraShadow.addColorStop(0, 'rgba(30, 35, 52, 0.22)');
  scleraShadow.addColorStop(1, 'rgba(30, 35, 52, 0)');
  ctx.fillStyle = scleraShadow;
  ctx.fillRect(0, 0, size, size * 0.45);

  const cx = size * 0.5;
  const cy = size * 0.52;
  const rx = style === 'sharp' ? 62 : style === 'gentle' ? 66 : 70;
  const ry = style === 'sharp' ? 66 : style === 'gentle' ? 70 : 78;

  // Base iris
  const baseColor = new THREE.Color(colorHex);
  const darkColor = baseColor.clone().multiplyScalar(0.32);
  const brightColor = baseColor.clone().lerp(new THREE.Color('#ffffff'), 0.42);

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.clip();

  const irisGrad = ctx.createLinearGradient(0, cy - ry, 0, cy + ry);
  irisGrad.addColorStop(0, `#${darkColor.getHexString()}`);
  irisGrad.addColorStop(0.45, `#${baseColor.getHexString()}`);
  irisGrad.addColorStop(0.88, `#${brightColor.getHexString()}`);
  irisGrad.addColorStop(1, `#${baseColor.getHexString()}`);
  ctx.fillStyle = irisGrad;
  ctx.fillRect(cx - rx, cy - ry, rx * 2, ry * 2);

  // Subtle radial iris lines
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 20, cy + Math.sin(a) * 22);
    ctx.lineTo(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry);
    ctx.stroke();
  }

  // Pupil
  ctx.fillStyle = '#0c1018';
  if (style === 'starry') {
    drawStar(ctx, cx, cy - 2, 4, 30, 13);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.ellipse(cx, cy - 2, style === 'sharp' ? 20 : 28, style === 'sharp' ? 30 : 32, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Bottom crescent glow
  ctx.beginPath();
  ctx.ellipse(cx, cy + ry * 0.56, rx * 0.62, ry * 0.28, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
  ctx.fill();

  ctx.restore();

  // Crisp iris outer rim
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.strokeStyle = `#${darkColor.getHexString()}`;
  ctx.lineWidth = 6;
  ctx.stroke();

  // Catchlights
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(cx - 22, cy - 28, 17, 20, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx + 26, cy + 20, 9, 0, Math.PI * 2);
  ctx.fill();

  if (style === 'starry') {
    ctx.fillStyle = '#fef9c3';
    drawStar(ctx, cx + 22, cy - 24, 4, 14, 5);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spikes: number,
  outerR: number,
  innerR: number
) {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerR);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
    rot += step;
  }
  ctx.closePath();
}

export function createStudioFloorTexture(
  variant: 'studio' | 'rooftop' | 'courtyard',
  maxAniso: number
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  if (variant === 'studio') {
    ctx.fillStyle = '#1d2028';
    ctx.fillRect(0, 0, size, size);
    // Warm herringbone-like slate plank lines
    const plankH = 64;
    for (let y = 0; y < size; y += plankH) {
      for (let x = 0; x < size; x += 128) {
        const shade = ((x / 128 + y / plankH) % 3) * 4;
        ctx.fillStyle = `rgb(${29 + shade}, ${32 + shade}, ${40 + shade})`;
        ctx.fillRect(x + 1, y + 1, 126, plankH - 2);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(0, y, size, 1.5);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.03)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 40; i++) {
      const y = (i / 40) * size;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
  } else if (variant === 'rooftop') {
    ctx.fillStyle = '#202430';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 2;
    const step = 64;
    for (let i = 0; i <= size; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#d8d3c8';
    ctx.fillRect(0, 0, size, size);
    const tile = 64;
    for (let y = 0; y < size; y += tile) {
      for (let x = 0; x < size; x += tile) {
        const alt = ((x / tile + y / tile) % 2) * 8;
        ctx.fillStyle = `rgb(${214 - alt}, ${209 - alt}, ${198 - alt})`;
        ctx.fillRect(x + 1, y + 1, tile - 2, tile - 2);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.anisotropy = maxAniso;
  return tex;
}

export function createRugTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, size / 2);
  grad.addColorStop(0, '#363b4a');
  grad.addColorStop(0.75, '#292d38');
  grad.addColorStop(0.88, '#c27829');
  grad.addColorStop(0.92, '#292d38');
  grad.addColorStop(1, '#1f232c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Glowing concentric arcane magic circle texture for overhead runeHalo and floor aura.
 */
export function createRuneCircleTexture(colorHex: string): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  ctx.clearRect(0, 0, size, size);
  const base = new THREE.Color(colorHex);
  const bright = base.clone().lerp(new THREE.Color('#ffffff'), 0.45);
  const gold = new THREE.Color('#fbbf24');

  // Soft radiant halo wash
  const glow = ctx.createRadialGradient(c, c, 40, c, c, c - 8);
  glow.addColorStop(0, `rgba(${Math.round(base.r * 255)},${Math.round(base.g * 255)},${Math.round(base.b * 255)},0.25)`);
  glow.addColorStop(0.68, `rgba(${Math.round(base.r * 255)},${Math.round(base.g * 255)},${Math.round(base.b * 255)},0.06)`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  // Outer double circle
  ctx.strokeStyle = `#${bright.getHexString()}`;
  ctx.lineWidth = 6;
  ctx.shadowColor = `#${base.getHexString()}`;
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.arc(c, c, c - 26, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = `#${gold.getHexString()}`;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(c, c, c - 48, 0, Math.PI * 2);
  ctx.stroke();

  // Inner circle
  ctx.strokeStyle = `#${bright.getHexString()}`;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(c, c, c - 108, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp arcane glyph ticks between outer and inner ring
  ctx.strokeStyle = `#${gold.getHexString()}`;
  ctx.lineWidth = 3;
  const glyphCount = 24;
  for (let i = 0; i < glyphCount; i++) {
    const a = (i / glyphCount) * Math.PI * 2;
    const r0 = c - 98;
    const r1 = c - 58;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0);
    ctx.lineTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1);
    ctx.stroke();
    if (i % 3 === 0) {
      // Cardinal rune diamond
      const rm = (r0 + r1) / 2;
      const dx = c + Math.cos(a) * rm;
      const dy = c + Math.sin(a) * rm;
      ctx.fillStyle = `#${bright.getHexString()}`;
      ctx.beginPath();
      ctx.arc(dx, dy, 8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Geometric 6-point hexagram inside
  ctx.strokeStyle = `#${bright.getHexString()}`;
  ctx.lineWidth = 3;
  const hexR = c - 116;
  for (let t = 0; t < 2; t++) {
    ctx.beginPath();
    for (let i = 0; i <= 3; i++) {
      const a = (i / 3) * Math.PI * 2 + (t * Math.PI) / 3;
      const x = c + Math.cos(a) * hexR;
      const y = c + Math.sin(a) * hexR;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Starry galaxy constellation cape texture inspired by arcane mage cloaks.
 */
export function createStarCapeTexture(baseHex: string, accentHex: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#1e1136');
  grad.addColorStop(0.55, baseHex);
  grad.addColorStop(1, '#122238');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Constellation lines
  const stars = [
    [36, 48], [88, 66], [122, 40], [174, 72], [218, 52],
    [48, 134], [96, 152], [148, 118], [198, 148],
    [62, 206], [134, 198], [188, 218], [226, 186],
  ];
  ctx.strokeStyle = 'rgba(94, 234, 212, 0.45)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < stars.length - 1; i++) {
    if (i === 4 || i === 8) continue;
    ctx.beginPath();
    ctx.moveTo(stars[i][0], stars[i][1]);
    ctx.lineTo(stars[i + 1][0], stars[i + 1][1]);
    ctx.stroke();
  }

  // Glowing stars
  for (const [x, y] of stars) {
    ctx.fillStyle = accentHex;
    ctx.shadowColor = accentHex;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(x, y, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;

  // Fine stardust sparkles
  for (let i = 0; i < 65; i++) {
    const sx = (i * 73) % size;
    const sy = (i * 139) % size;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.85)' : 'rgba(167,243,208,0.65)';
    ctx.fillRect(sx, sy, 2, 2);
  }

  // Ornate gold bottom hem
  ctx.fillStyle = '#d97706';
  ctx.fillRect(0, size - 14, size, 14);
  ctx.fillStyle = '#fde68a';
  ctx.fillRect(0, size - 16, size, 3);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Glowing runic fur/skin texture for arcane creatures like the Emerald Cat Mage.
 */
export function createRuneFurTexture(baseHex: string, runeHex: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle organic fur/skin shading strokes
  ctx.strokeStyle = 'rgba(0,0,0,0.08)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 36; i++) {
    const x = (i * 29) % size;
    const y = (i * 47) % size;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 8, y + 14);
    ctx.stroke();
  }

  // Glowing arcane swirl runes
  ctx.strokeStyle = runeHex;
  ctx.shadowColor = runeHex;
  ctx.shadowBlur = 10;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  const motifs = [
    [54, 66, 22], [188, 72, 24], [128, 138, 28], [62, 198, 20], [192, 196, 22],
  ];
  for (const [cx, cy, r] of motifs) {
    ctx.beginPath();
    for (let a = 0; a < Math.PI * 3.1; a += 0.25) {
      const sr = (a / (Math.PI * 3.1)) * r;
      const x = cx + Math.cos(a) * sr;
      const y = cy + Math.sin(a) * sr;
      if (a === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Glowing crystal floating emote sprite texture for Like, Subscribe, Follow, Cheer, and Heart bursts!
 */
export function createEmoteTexture(
  emote: EmoteType,
  custom?: import('../types/vtuber').EmoteCustomConfig
): THREE.CanvasTexture {
  const size = 192;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  const palette: Record<EmoteType, { fill: string; edge: string; glow: string; symbol: string; label: string }> = {
    like: { fill: '#0284c7', edge: '#bae6fd', glow: '#38bdf8', symbol: '👍', label: 'LIKE' },
    subscribe: { fill: '#dc2626', edge: '#fecaca', glow: '#f87171', symbol: '🔔', label: 'SUB' },
    follow: { fill: '#7c3aed', edge: '#e9d5ff', glow: '#c084fc', symbol: '➕', label: 'FOLLOW' },
    cheer: { fill: '#d97706', edge: '#fef08a', glow: '#facc15', symbol: '✨', label: 'CHEER' },
    heart: { fill: '#db2777', edge: '#fbcfe8', glow: '#f472b6', symbol: '❤️', label: 'LOVE' },
  };
  const pal = palette[emote];
  const labelText = (custom?.label?.trim() || pal.label).slice(0, 12).toUpperCase();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const drawDefault = () => {
    ctx.clearRect(0, 0, size, size);

    // Outer crystal diamond aura
    ctx.save();
    ctx.shadowColor = pal.glow;
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.moveTo(c, 18);
    ctx.lineTo(size - 24, c);
    ctx.lineTo(c, size - 18);
    ctx.lineTo(24, c);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, 18, 0, size - 18);
    grad.addColorStop(0, pal.edge);
    grad.addColorStop(0.45, pal.fill);
    grad.addColorStop(1, '#0f172a');
    ctx.fillStyle = grad;
    ctx.globalAlpha = 0.92;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = pal.edge;
    ctx.stroke();
    ctx.restore();

    // Crisp emoji icon + short label
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(pal.symbol, c, c - 10);

    ctx.font = 'bold 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = pal.edge;
    ctx.fillText(labelText, c, c + 44, 120);
    tex.needsUpdate = true;
  };

  const drawCustomImage = (img: HTMLImageElement) => {
    ctx.clearRect(0, 0, size, size);
    const hasLabel = labelText.length > 0;
    const box = hasLabel ? 124 : 150;
    const cy = hasLabel ? 76 : c;

    ctx.save();
    ctx.shadowColor = pal.glow;
    ctx.shadowBlur = 18;
    drawRoundedRect(ctx, c - box / 2, cy - box / 2, box, box, 26);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawRoundedRect(ctx, c - box / 2, cy - box / 2, box, box, 26);
    ctx.clip();
    const scale = Math.min(box / img.width, box / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    ctx.drawImage(img, c - dw / 2, cy - dh / 2, dw, dh);
    ctx.restore();

    ctx.save();
    drawRoundedRect(ctx, c - box / 2, cy - box / 2, box, box, 26);
    ctx.lineWidth = 4;
    ctx.strokeStyle = pal.edge;
    ctx.stroke();
    ctx.restore();

    if (hasLabel) {
      ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
      const tw = ctx.measureText(labelText).width;
      const pw = Math.min(size - 16, Math.max(84, tw + 26));
      const ph = 34;
      const px = c - pw / 2;
      const py = 144;
      ctx.save();
      drawRoundedRect(ctx, px, py, pw, ph, 17);
      ctx.fillStyle = 'rgba(10, 14, 24, 0.86)';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = pal.edge;
      ctx.stroke();
      ctx.restore();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(labelText, c, py + ph / 2 + 1, pw - 18);
    }
    tex.needsUpdate = true;
  };

  drawDefault();

  if (
    custom?.customImageDataUrl &&
    custom.customImageDataUrl.length <= 280_000 &&
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=]+$/.test(custom.customImageDataUrl)
  ) {
    const img = new Image();
    img.onload = () => drawCustomImage(img);
    img.src = custom.customImageDataUrl;
  }

  return tex;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

const PLATFORM_BADGE_META: Record<
  import('../types/vtuber').StreamPlatform,
  { color: string; accent: string; label: string }
> = {
  youtube: { color: '#ff0000', accent: '#fca5a5', label: 'YouTube' },
  twitch: { color: '#9146ff', accent: '#d8b4fe', label: 'Twitch' },
  kick: { color: '#53fc18', accent: '#bbf7d0', label: 'Kick' },
  facebook: { color: '#1877f2', accent: '#93c5fd', label: 'Facebook' },
  instagram: { color: '#e1306c', accent: '#f9a8d4', label: 'Instagram' },
  live: { color: '#f59e0b', accent: '#fde68a', label: 'LIVE' },
};

function drawPlatformLogo(
  ctx: CanvasRenderingContext2D,
  platform: import('../types/vtuber').StreamPlatform,
  cx: number,
  cy: number,
  r: number
) {
  ctx.save();
  if (platform === 'youtube') {
    // Classic rounded red rectangle with crisp white play triangle
    drawRoundedRect(ctx, cx - r * 1.15, cy - r * 0.78, r * 2.3, r * 1.56, r * 0.42);
    ctx.fillStyle = '#ff0000';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.28, cy - r * 0.42);
    ctx.lineTo(cx + r * 0.46, cy);
    ctx.lineTo(cx - r * 0.28, cy + r * 0.42);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  } else if (platform === 'twitch') {
    drawRoundedRect(ctx, cx - r * 0.9, cy - r * 0.9, r * 1.8, r * 1.55, r * 0.3);
    ctx.fillStyle = '#9146ff';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.stroke();
    // Inner speech tail + twin eyes
    ctx.fillStyle = '#ffffff';
    drawRoundedRect(ctx, cx - r * 0.56, cy - r * 0.62, r * 1.12, r * 0.92, r * 0.14);
    ctx.fill();
    ctx.fillStyle = '#9146ff';
    ctx.fillRect(cx - r * 0.24, cy - r * 0.36, r * 0.17, r * 0.36);
    ctx.fillRect(cx + r * 0.12, cy - r * 0.36, r * 0.17, r * 0.36);
  } else if (platform === 'kick') {
    drawRoundedRect(ctx, cx - r * 0.92, cy - r * 0.92, r * 1.84, r * 1.84, r * 0.34);
    ctx.fillStyle = '#0b0e0f';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#53fc18';
    ctx.stroke();
    ctx.fillStyle = '#53fc18';
    ctx.font = `900 ${Math.round(r * 1.25)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('K', cx, cy + 3);
  } else if (platform === 'facebook') {
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.95, 0, Math.PI * 2);
    ctx.fillStyle = '#1877f2';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(r * 1.35)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('f', cx + 2, cy + 5);
  } else if (platform === 'instagram') {
    const grad = ctx.createLinearGradient(cx - r, cy + r, cx + r, cy - r);
    grad.addColorStop(0, '#feda75');
    grad.addColorStop(0.35, '#fa7e1e');
    grad.addColorStop(0.65, '#d62976');
    grad.addColorStop(1, '#4f5bd5');
    drawRoundedRect(ctx, cx - r * 0.92, cy - r * 0.92, r * 1.84, r * 1.84, r * 0.48);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.44, 0, Math.PI * 2);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + r * 0.48, cy - r * 0.46, r * 0.12, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  } else {
    drawRoundedRect(ctx, cx - r * 1.05, cy - r * 0.68, r * 2.1, r * 1.36, r * 0.4);
    ctx.fillStyle = '#ef4444';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#fef08a';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(r * 0.62)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('LIVE', cx, cy + 2);
  }
  ctx.restore();
}

/**
 * Floating swaying channel badge texture: platform logo (or user-uploaded custom logo) on top + readable handle pill below.
 */
export function createChannelBadgeTexture(
  platform: import('../types/vtuber').StreamPlatform,
  handle: string,
  customLogoDataUrl?: string
): THREE.CanvasTexture {
  const width = 512;
  const height = 272;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const meta = PLATFORM_BADGE_META[platform] ?? PLATFORM_BADGE_META.live;
  const cleanHandle = (handle.trim() || meta.label).slice(0, 24);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const paintBadge = (customImg?: HTMLImageElement) => {
    ctx.clearRect(0, 0, width, height);

    // Soft radial glow behind the logo
    const glow = ctx.createRadialGradient(width / 2, 96, 12, width / 2, 96, 110);
    glow.addColorStop(0, `${meta.color}55`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    if (customImg && customImg.width > 0 && customImg.height > 0) {
      const box = 112;
      const cx = width / 2;
      const cy = 92;
      ctx.save();
      drawRoundedRect(ctx, cx - box / 2, cy - box / 2, box, box, 26);
      ctx.clip();
      const scale = Math.min(box / customImg.width, box / customImg.height);
      const dw = customImg.width * scale;
      const dh = customImg.height * scale;
      ctx.drawImage(customImg, cx - dw / 2, cy - dh / 2, dw, dh);
      ctx.restore();
      ctx.save();
      drawRoundedRect(ctx, cx - box / 2, cy - box / 2, box, box, 26);
      ctx.lineWidth = 4;
      ctx.strokeStyle = meta.accent;
      ctx.stroke();
      ctx.restore();
    } else {
      drawPlatformLogo(ctx, platform, width / 2, 92, 54);
    }

    // Readable handle plate directly below logo
    ctx.font = '800 40px "Plus Jakarta Sans", sans-serif';
    const textWidth = ctx.measureText(cleanHandle).width;
    const pillW = Math.min(width - 28, Math.max(180, textWidth + 56));
    const pillH = 66;
    const pillX = (width - pillW) / 2;
    const pillY = 176;

    ctx.save();
    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 33);
    ctx.fillStyle = 'rgba(10, 14, 24, 0.82)';
    ctx.shadowColor = meta.color;
    ctx.shadowBlur = 14;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = meta.accent;
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(cleanHandle, width / 2, pillY + pillH / 2 + 1, pillW - 36);
    tex.needsUpdate = true;
  };

  paintBadge();

  if (
    customLogoDataUrl &&
    /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=]+$/.test(customLogoDataUrl)
  ) {
    const img = new Image();
    img.onload = () => paintBadge(img);
    img.src = customLogoDataUrl;
  }

  return tex;
}

/**
 * Translucent glass callout bubble that floats upward like emotes (for live chats & welcome notes).
 */
export function createCalloutTexture(
  author: string,
  text: string,
  kind: import('../types/vtuber').CalloutKind,
  platform?: import('../types/vtuber').StreamPlatform
): THREE.CanvasTexture {
  const width = 560;
  const height = 172;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, width, height);

  const borderColors: Record<import('../types/vtuber').CalloutKind, string> = {
    chat: '#38bdf8',
    welcome: '#facc15',
    like: '#38bdf8',
    subscribe: '#f87171',
    follow: '#c084fc',
    cheer: '#facc15',
    heart: '#f472b6',
    reply: '#34d399',
  };
  const platColor = platform ? PLATFORM_BADGE_META[platform]?.color : undefined;
  const edge = kind === 'chat' && platColor ? platColor : borderColors[kind] ?? '#38bdf8';

  // Translucent dark frosted pill so it floats cleanly over transparent OBS scenes
  const padX = 16;
  const padY = 18;
  const boxW = width - padX * 2;
  const boxH = height - padY * 2;

  ctx.save();
  drawRoundedRect(ctx, padX, padY, boxW, boxH, 32);
  ctx.fillStyle = 'rgba(11, 16, 28, 0.62)';
  ctx.shadowColor = edge;
  ctx.shadowBlur = 16;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 3;
  ctx.strokeStyle = edge;
  ctx.stroke();
  ctx.restore();

  // Accent side bar
  ctx.save();
  drawRoundedRect(ctx, padX + 12, padY + 20, 8, boxH - 40, 4);
  ctx.fillStyle = edge;
  ctx.fill();
  ctx.restore();

  // Tag icon / header line
  const icon =
    kind === 'subscribe'
      ? '🔔 '
      : kind === 'like'
        ? '👍 '
        : kind === 'follow'
          ? '➕ '
          : kind === 'cheer'
            ? '✨ '
            : kind === 'heart'
              ? '❤️ '
              : kind === 'welcome'
                ? '🎉 '
                : kind === 'reply'
                  ? '💬 '
                  : '';

  const safeAuthor = (author.trim() || 'Viewer').slice(0, 26);
  const tagText = platform ? `${icon}${safeAuthor} · ${PLATFORM_BADGE_META[platform].label}` : `${icon}${safeAuthor}`;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = '800 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = edge === '#53fc18' ? '#86efac' : '#fde68a';
  ctx.fillText(tagText, padX + 34, padY + 18, boxW - 56);

  // Wrap message text up to 2 crisp lines
  ctx.font = '600 27px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#f8fafc';
  const words = text.trim().replace(/\s+/g, ' ').split(' ');
  const lines: string[] = [];
  let current = '';
  const maxLineW = boxW - 58;
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (ctx.measureText(candidate).width <= maxLineW) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w;
      if (lines.length === 1) break;
    }
  }
  if (current && lines.length < 2) {
    lines.push(current);
  }
  if (lines.length === 2 && words.join(' ').length > lines.join(' ').length) {
    lines[1] = `${lines[1].slice(0, 32).trimEnd()}…`;
  }

  lines.forEach((line, idx) => {
    ctx.fillText(line, padX + 34, padY + 56 + idx * 34, maxLineW);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

