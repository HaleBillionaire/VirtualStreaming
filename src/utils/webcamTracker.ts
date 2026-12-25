import type { FaceTrackingFrame } from '../types/vtuber';

interface CalibrationBaseline {
  cx: number;
  cy: number;
  eyeDark: number;
  browLum: number;
  mouthDark: number;
}

/**
 * Lightweight 100% local real-time webcam face motion tracker.
 * Runs directly on a 64x48 offscreen canvas with zero external model/CDN downloads.
 */
export class WebcamFaceTracker {
  private stream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private rafId = 0;
  private running = false;
  private baseline: CalibrationBaseline | null = null;
  private lastSampleTime = 0;
  private lastStats: CalibrationBaseline = {
    cx: 0.5,
    cy: 0.45,
    eyeDark: 0.25,
    browLum: 0.5,
    mouthDark: 0.2,
  };
  private onFrame: (frame: Partial<FaceTrackingFrame>) => void;
  private onPreviewCanvas?: HTMLCanvasElement | null;

  constructor(onFrame: (frame: Partial<FaceTrackingFrame>) => void) {
    this.onFrame = onFrame;
    this.canvas = document.createElement('canvas');
    this.canvas.width = 64;
    this.canvas.height = 48;
    const ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Could not initialize 2D tracking context.');
    this.ctx = ctx;
  }

  setPreviewCanvas(el: HTMLCanvasElement | null) {
    this.onPreviewCanvas = el;
  }

  getVideoElement(): HTMLVideoElement | null {
    return this.video;
  }

  isActive(): boolean {
    return this.running;
  }

  async start(): Promise<void> {
    if (this.running) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Webcam access is not available in this browser.');
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 320 }, height: { ideal: 240 }, facingMode: 'user' },
      audio: false,
    });
    const video = document.createElement('video');
    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;
    await video.play();

    this.stream = stream;
    this.video = video;
    this.running = true;
    this.baseline = null;
    this.loop();
  }

  calibrateNeutral() {
    this.baseline = { ...this.lastStats };
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
      this.video = null;
    }
    this.onFrame({
      active: false,
      headYaw: 0,
      headPitch: 0,
      headRoll: 0,
      leftBlink: 0,
      rightBlink: 0,
      browRaise: 0,
      mouthOpen: 0,
    });
  }

  private loop = () => {
    if (!this.running || !this.video) return;
    this.rafId = requestAnimationFrame(this.loop);

    const now = performance.now();
    if (now - this.lastSampleTime < 32) return; // ~30fps cap for zero UI lag
    this.lastSampleTime = now;

    if (this.video.readyState < 2) return;

    const w = this.canvas.width;
    const h = this.canvas.height;
    // Mirror horizontally for natural webcam feedback
    this.ctx.save();
    this.ctx.scale(-1, 1);
    this.ctx.drawImage(this.video, -w, 0, w, h);
    this.ctx.restore();

    // Optional mini preview draw
    if (this.onPreviewCanvas) {
      const pctx = this.onPreviewCanvas.getContext('2d');
      if (pctx) {
        pctx.save();
        pctx.scale(-1, 1);
        pctx.drawImage(
          this.video,
          -this.onPreviewCanvas.width,
          0,
          this.onPreviewCanvas.width,
          this.onPreviewCanvas.height
        );
        pctx.restore();
      }
    }

    const data = this.ctx.getImageData(0, 0, w, h).data;

    // 1. Estimate face centroid via simple warm skin/foreground weighting
    let sumX = 0;
    let sumY = 0;
    let sumW = 0;
    for (let y = 4; y < h - 4; y++) {
      for (let x = 8; x < w - 8; x++) {
        const i = (y * w + x) * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        // Favor warm mid-tone regions near the center
        const isSkinish = r > 70 && g > 38 && r > b && Math.abs(r - g) < 85 && lum > 55 && lum < 235;
        const centerWeight = 1.0 - Math.hypot((x / w - 0.5) * 1.4, (y / h - 0.48) * 1.4);
        if (centerWeight <= 0) continue;
        const weight = (isSkinish ? 2.4 : 0.25) * centerWeight;
        sumX += (x / w) * weight;
        sumY += (y / h) * weight;
        sumW += weight;
      }
    }

    const cx = sumW > 0 ? sumX / sumW : 0.5;
    const cy = sumW > 0 ? sumY / sumW : 0.46;

    // 2. Sample face-relative luminance bands around centroid
    const sampleBox = (rx0: number, rx1: number, ry0: number, ry1: number) => {
      const x0 = Math.max(0, Math.min(w - 1, Math.round((cx + rx0) * w)));
      const x1 = Math.max(0, Math.min(w - 1, Math.round((cx + rx1) * w)));
      const y0 = Math.max(0, Math.min(h - 1, Math.round((cy + ry0) * h)));
      const y1 = Math.max(0, Math.min(h - 1, Math.round((cy + ry1) * h)));
      let totalLum = 0;
      let darkCount = 0;
      let count = 0;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const i = (y * w + x) * 4;
          const lum = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255;
          totalLum += lum;
          if (lum < 0.32) darkCount++;
          count++;
        }
      }
      return count > 0 ? { lum: totalLum / count, darkRatio: darkCount / count } : { lum: 0.5, darkRatio: 0.2 };
    };

    const browBand = sampleBox(-0.14, 0.14, -0.18, -0.09);
    const eyeBand = sampleBox(-0.16, 0.16, -0.08, 0.02);
    const mouthBand = sampleBox(-0.10, 0.10, 0.10, 0.22);

    this.lastStats = {
      cx,
      cy,
      eyeDark: eyeBand.darkRatio,
      browLum: browBand.lum,
      mouthDark: mouthBand.darkRatio,
    };

    if (!this.baseline) {
      this.baseline = { ...this.lastStats };
    }

    const base = this.baseline;
    const headYaw = Math.max(-1, Math.min(1, (cx - base.cx) * 6.5));
    const headPitch = Math.max(-1, Math.min(1, (cy - base.cy) * 5.2));
    const headRoll = Math.max(-1, Math.min(1, (cx - base.cx) * 2.2));

    // When eyes close, dark eyebrow/lash line compresses or shifts relative to baseline
    const eyeDelta = Math.abs(eyeBand.darkRatio - base.eyeDark);
    const blinkVal = eyeDelta > 0.11 ? Math.min(1, (eyeDelta - 0.08) * 5.0) : 0;

    // Brow raise increases contrast/luminance shift in upper forehead band
    const browDelta = (browBand.lum - base.browLum) * 4.5;
    const browRaise = Math.max(-1, Math.min(1, browDelta));

    // Mouth open adds dark oral cavity pixels inside lower-face region
    const mouthDelta = mouthBand.darkRatio - base.mouthDark;
    const mouthOpen = mouthDelta > 0.03 ? Math.min(1, (mouthDelta - 0.02) * 4.8) : 0;

    this.onFrame({
      active: true,
      headYaw,
      headPitch,
      headRoll,
      leftBlink: blinkVal,
      rightBlink: blinkVal,
      browRaise,
      mouthOpen,
    });
  };
}
