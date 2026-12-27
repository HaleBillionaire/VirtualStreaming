import type { VoiceModulation } from '../types/vtuber';

function makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
  const k = amount * 60;
  const samples = 256;
  const buf = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buf);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = k === 0 ? x : ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

/**
 * Web Audio DSP Voice Modulator supporting Robotic ring modulation, Alien LFO wobble,
 * Anime brightness EQ, Monster overdrive, Echo/Reverb delay, and saved audio samples per character.
 */
export class VoiceModulatorEngine {
  private ctx: AudioContext | null = null;
  private liveNodes: {
    source?: MediaStreamAudioSourceNode;
    osc?: OscillatorNode;
    lfo?: OscillatorNode;
    gain?: GainNode;
    stream?: MediaStream;
  } | null = null;
  private sampleBuffers = new Map<string, AudioBuffer>();
  private mediaRecorder: MediaRecorder | null = null;
  private recordingChunks: Blob[] = [];
  private activePlaybackSource: AudioBufferSourceNode | null = null;

  private ensureCtx(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  private buildEffectChain(
    ctx: BaseAudioContext,
    input: AudioNode,
    mod: VoiceModulation,
    volume: number
  ): { output: AudioNode; cleanup: () => void } {
    const cleanups: Array<() => void> = [];

    // 1. Tone / Brightness filter
    const eq = ctx.createBiquadFilter();
    eq.type = mod.brightness >= 0.5 ? 'highshelf' : 'lowshelf';
    eq.frequency.value = mod.brightness >= 0.5 ? 2400 : 420;
    eq.gain.value = (mod.brightness - 0.5) * 20;
    input.connect(eq);

    // 2. Drive / Grit waveshaper
    let current: AudioNode = eq;
    if (mod.drive > 0.04) {
      const shaper = ctx.createWaveShaper();
      shaper.curve = makeDistortionCurve(mod.drive);
      shaper.oversample = '2x';
      current.connect(shaper);
      current = shaper;
    }

    // 3. Robotic Ring Modulator (carrier oscillator multiplying vocal amplitude)
    if (mod.robotMix > 0.04) {
      const dryGain = ctx.createGain();
      dryGain.gain.value = 1 - mod.robotMix * 0.72;
      const wetGain = ctx.createGain();
      wetGain.gain.value = mod.robotMix;

      const ringNode = ctx.createGain();
      ringNode.gain.value = 0;

      const carrier = ctx.createOscillator();
      carrier.type = 'sawtooth';
      carrier.frequency.value = 62 + mod.pitchShift * 3;
      carrier.connect(ringNode.gain);
      carrier.start();
      cleanups.push(() => {
        try {
          carrier.stop();
        } catch {
          // ignore
        }
      });

      const merger = ctx.createGain();
      current.connect(dryGain);
      dryGain.connect(merger);
      current.connect(ringNode);
      ringNode.connect(wetGain);
      wetGain.connect(merger);
      current = merger;
    }

    // 4. Alien Frequency Wobble LFO modulating resonant bandpass
    if (mod.alienWobble > 0.04) {
      const alienFilter = ctx.createBiquadFilter();
      alienFilter.type = 'bandpass';
      alienFilter.frequency.value = 920;
      alienFilter.Q.value = 2.5 + mod.alienWobble * 4;

      const lfo = ctx.createOscillator();
      lfo.frequency.value = 5.5 + mod.alienWobble * 9;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 320 + mod.alienWobble * 680;
      lfo.connect(lfoGain);
      lfoGain.connect(alienFilter.frequency);
      lfo.start();
      cleanups.push(() => {
        try {
          lfo.stop();
        } catch {
          // ignore
        }
      });

      const alienMix = ctx.createGain();
      const dryG = ctx.createGain();
      dryG.gain.value = 1 - mod.alienWobble * 0.55;
      const wetG = ctx.createGain();
      wetG.gain.value = mod.alienWobble;

      current.connect(dryG);
      dryG.connect(alienMix);
      current.connect(alienFilter);
      alienFilter.connect(wetG);
      wetG.connect(alienMix);
      current = alienMix;
    }

    // 5. Echo / Spirit Delay feedback loop
    const masterOut = ctx.createGain();
    masterOut.gain.value = volume;
    current.connect(masterOut);

    if (mod.echoMix > 0.04) {
      const delay = ctx.createDelay(1.0);
      delay.delayTime.value = 0.21;
      const fb = ctx.createGain();
      fb.gain.value = Math.min(0.68, mod.echoMix * 0.72);
      const wetDelay = ctx.createGain();
      wetDelay.gain.value = mod.echoMix * 0.65;

      current.connect(delay);
      delay.connect(fb);
      fb.connect(delay);
      delay.connect(wetDelay);
      wetDelay.connect(masterOut);
    }

    return {
      output: masterOut,
      cleanup: () => {
        for (const fn of cleanups) fn();
      },
    };
  }

  async saveUploadedSample(charId: string, file: File): Promise<string> {
    const ctx = this.ensureCtx();
    const arrayBuf = await file.arrayBuffer();
    const audioBuf = await ctx.decodeAudioData(arrayBuf);
    this.sampleBuffers.set(charId, audioBuf);
    return file.name;
  }

  hasSample(charId: string): boolean {
    return this.sampleBuffers.has(charId);
  }

  playSampleModulated(
    charId: string,
    mod: VoiceModulation,
    volume: number,
    onSpeaking?: (active: boolean) => void,
    playLocally = true
  ): boolean {
    const buf = this.sampleBuffers.get(charId);
    if (!buf) return false;
    this.stopSample();

    const ctx = this.ensureCtx();
    const source = ctx.createBufferSource();
    source.buffer = buf;
    // True pitch shift playback rate from semitones (-12 to +12)
    source.playbackRate.value = Math.pow(2, mod.pitchShift / 12);

    const chain = this.buildEffectChain(ctx, source, mod, playLocally ? volume : 0);
    chain.output.connect(ctx.destination);

    this.activePlaybackSource = source;
    onSpeaking?.(true);
    source.onended = () => {
      chain.cleanup();
      if (this.activePlaybackSource === source) {
        this.activePlaybackSource = null;
      }
      onSpeaking?.(false);
    };
    source.start();
    return true;
  }

  async renderSampleToWavBase64(charId: string, mod: VoiceModulation): Promise<string | null> {
    const buf = this.sampleBuffers.get(charId);
    if (!buf) return null;
    try {
      const rate = Math.pow(2, mod.pitchShift / 12);
      const duration = Math.min(12, Math.max(0.25, buf.duration / Math.max(0.25, rate)));
      const sampleRate = 24000;
      const frameCount = Math.ceil(duration * sampleRate);
      const offline = new OfflineAudioContext(1, frameCount, sampleRate);
      const source = offline.createBufferSource();
      source.buffer = buf;
      source.playbackRate.value = rate;
      const chain = this.buildEffectChain(offline, source, mod, 0.9);
      chain.output.connect(offline.destination);
      source.start(0);
      const rendered = await offline.startRendering();
      chain.cleanup();

      const ch = rendered.getChannelData(0);
      const wavLen = 44 + ch.length * 2;
      const ab = new ArrayBuffer(wavLen);
      const view = new DataView(ab);
      const writeStr = (off: number, s: string) => {
        for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
      };
      writeStr(0, 'RIFF');
      view.setUint32(4, wavLen - 8, true);
      writeStr(8, 'WAVE');
      writeStr(12, 'fmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, 1, true);
      view.setUint32(24, sampleRate, true);
      view.setUint32(28, sampleRate * 2, true);
      view.setUint16(32, 2, true);
      view.setUint16(34, 16, true);
      writeStr(36, 'data');
      view.setUint32(40, ch.length * 2, true);
      let offset = 44;
      for (let i = 0; i < ch.length; i++) {
        const s = Math.max(-1, Math.min(1, ch[i]));
        view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
        offset += 2;
      }
      const bytes = new Uint8Array(ab);
      const chunk = 0x8000;
      let binary = '';
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
      }
      return window.btoa(binary);
    } catch {
      return null;
    }
  }

  stopSample() {
    if (this.activePlaybackSource) {
      try {
        this.activePlaybackSource.stop();
      } catch {
        // ignore
      }
      this.activePlaybackSource = null;
    }
  }

  async startRecordingSample(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone recording is not available.');
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const rec = new MediaRecorder(stream);
    this.recordingChunks = [];
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) this.recordingChunks.push(e.data);
    };
    this.mediaRecorder = rec;
    rec.start();
  }

  async stopRecordingSample(charId: string): Promise<string> {
    const rec = this.mediaRecorder;
    if (!rec) throw new Error('No active recording.');
    return new Promise((resolve, reject) => {
      rec.onstop = async () => {
        try {
          rec.stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(this.recordingChunks, { type: rec.mimeType || 'audio/webm' });
          const ctx = this.ensureCtx();
          const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
          this.sampleBuffers.set(charId, buf);
          this.mediaRecorder = null;
          resolve(`Recorded clip (${Math.max(1, Math.round(buf.duration))}s)`);
        } catch (err) {
          this.mediaRecorder = null;
          reject(err);
        }
      };
      rec.stop();
    });
  }

  /**
   * Plays a crisp synthesized modulated preview tone so users hear the Robotic/Alien/Anime/Monster DSP immediately!
   */
  playPresetDemo(mod: VoiceModulation, volume: number) {
    const ctx = this.ensureCtx();
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    const baseFreq = 220 * Math.pow(2, mod.pitchShift / 12);
    osc.frequency.setValueAtTime(baseFreq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.45, ctx.currentTime + 0.16);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.92, ctx.currentTime + 0.42);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, ctx.currentTime);
    env.gain.linearRampToValueAtTime(0.28, ctx.currentTime + 0.04);
    env.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.52);

    osc.connect(env);
    const chain = this.buildEffectChain(ctx, env, mod, volume);
    chain.output.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.58);
    osc.onended = () => chain.cleanup();
  }

  async startLiveMicMonitor(mod: VoiceModulation, volume: number): Promise<void> {
    this.stopLiveMicMonitor();
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const ctx = this.ensureCtx();
    const source = ctx.createMediaStreamSource(stream);
    const chain = this.buildEffectChain(ctx, source, mod, volume * 0.7);
    chain.output.connect(ctx.destination);
    this.liveNodes = { source, stream };
  }

  stopLiveMicMonitor() {
    if (this.liveNodes?.stream) {
      this.liveNodes.stream.getTracks().forEach((t) => t.stop());
    }
    this.liveNodes = null;
  }
}
