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
export function createEmoteTexture(emote: EmoteType): THREE.CanvasTexture {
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
  ctx.fillText(pal.label, c, c + 44);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
