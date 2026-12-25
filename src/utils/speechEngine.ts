import type { VoiceConfig } from '../types/vtuber';

/**
 * Local Web Speech API engine with per-character pitch/rate/volume and mouth lip-sync pulses.
 */
export class CharacterSpeechEngine {
  private synth: SpeechSynthesis | null =
    typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
  private pulseTimer: number | null = null;
  private onSpeakingChange: (characterId: string | null) => void;
  private onPulse: (value: number) => void;
  private activeCharId: string | null = null;

  constructor(
    onSpeakingChange: (characterId: string | null) => void,
    onPulse: (value: number) => void
  ) {
    this.onSpeakingChange = onSpeakingChange;
    this.onPulse = onPulse;
  }

  getVoices(): SpeechSynthesisVoice[] {
    if (!this.synth) return [];
    return this.synth.getVoices();
  }

  speak(characterId: string, text: string, voiceConfig: VoiceConfig, onEnd?: () => void) {
    const clean = text.trim();
    if (!clean) {
      onEnd?.();
      return;
    }

    this.stop();
    this.activeCharId = characterId;
    this.onSpeakingChange(characterId);

    // Start rhythmic syllable lip-sync pulse
    let phase = 0;
    this.pulseTimer = window.setInterval(() => {
      phase += 0.52;
      const val = Math.max(0.15, Math.min(0.95, 0.48 + Math.sin(phase) * 0.34 + Math.cos(phase * 2.1) * 0.16));
      this.onPulse(val);
    }, 55);

    if (!this.synth) {
      // Simulate timed mouth pulse if browser lacks SpeechSynthesis
      window.setTimeout(() => {
        this.finish(onEnd);
      }, Math.min(6000, Math.max(1200, clean.length * 60)));
      return;
    }

    const utt = new SpeechSynthesisUtterance(clean);
    utt.pitch = voiceConfig.pitch;
    utt.rate = voiceConfig.rate;
    utt.volume = voiceConfig.volume;

    if (voiceConfig.voiceURI) {
      const match = this.synth.getVoices().find((v) => v.voiceURI === voiceConfig.voiceURI);
      if (match) utt.voice = match;
    }

    utt.onboundary = () => {
      // Brief crisp accent pop on word boundary
      this.onPulse(0.92);
    };

    utt.onend = () => this.finish(onEnd);
    utt.onerror = () => this.finish(onEnd);

    try {
      this.synth.speak(utt);
    } catch {
      this.finish(onEnd);
    }
  }

  private finish(onEnd?: () => void) {
    if (this.pulseTimer !== null) {
      window.clearInterval(this.pulseTimer);
      this.pulseTimer = null;
    }
    this.activeCharId = null;
    this.onPulse(0);
    this.onSpeakingChange(null);
    onEnd?.();
  }

  stop() {
    if (this.pulseTimer !== null) {
      window.clearInterval(this.pulseTimer);
      this.pulseTimer = null;
    }
    if (this.synth) {
      try {
        this.synth.cancel();
      } catch {
        // ignore cancel errors
      }
    }
    if (this.activeCharId !== null) {
      this.activeCharId = null;
      this.onPulse(0);
      this.onSpeakingChange(null);
    }
  }
}
