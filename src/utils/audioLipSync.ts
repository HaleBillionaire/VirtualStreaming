/**
 * Lightweight Web Audio microphone analyzer for real-time lip-sync and audio mixing into recordings.
 */
export class AudioLipSyncAnalyzer {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private data: Uint8Array<ArrayBuffer> | null = null;
  private rafId = 0;
  private running = false;
  private sensitivity = 1.6;
  private onLevel: (level: number) => void;

  constructor(onLevel: (level: number) => void) {
    this.onLevel = onLevel;
  }

  setSensitivity(val: number) {
    this.sensitivity = val;
  }

  getStream(): MediaStream | null {
    return this.stream;
  }

  isActive(): boolean {
    return this.running;
  }

  async start(): Promise<void> {
    if (this.running) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone access is not available in this browser.');
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    const ctx = new AudioContext();
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.55;
    source.connect(analyser);

    this.stream = stream;
    this.ctx = ctx;
    this.analyser = analyser;
    this.data = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    this.running = true;
    this.loop();
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
    this.analyser = null;
    this.data = null;
    this.onLevel(0);
  }

  private loop = () => {
    if (!this.running || !this.analyser || !this.data) return;
    this.rafId = requestAnimationFrame(this.loop);
    this.analyser.getByteFrequencyData(this.data);
    // Focus on human speech range bins
    let sum = 0;
    const end = Math.min(36, this.data.length);
    for (let i = 2; i < end; i++) {
      sum += this.data[i];
    }
    const avg = sum / Math.max(1, end - 2) / 255;
    const level = Math.min(1, Math.max(0, (avg - 0.04) * this.sensitivity * 2.2));
    this.onLevel(level);
  };
}
