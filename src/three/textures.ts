import * as THREE from 'three';
import type { EyeStyle } from '../types/vtuber';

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
