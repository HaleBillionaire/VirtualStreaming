interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isMicSpeechRecognitionSupported(): boolean {
  return getRecognitionCtor() !== null;
}

/**
 * Captures spoken microphone words via the browser SpeechRecognition API
 * so the character can immediately repeat/reply in their own voice.
 */
export class MicSpeechCapture {
  private recognition: SpeechRecognitionLike | null = null;
  private running = false;

  start(
    lang: string,
    onTranscript: (text: string, isFinal: boolean) => void,
    onStateChange: (active: boolean, error?: string) => void
  ): boolean {
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      onStateChange(
        false,
        'Speech-to-text is not supported in this browser. Use Chrome/Edge or type your reply below.'
      );
      return false;
    }
    this.stop();

    const rec = new Ctor();
    rec.lang = lang || 'en-US';
    rec.continuous = true;
    rec.interimResults = true;

    rec.onresult = (ev) => {
      let interim = '';
      let finalText = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        const phrase = res[0]?.transcript ?? '';
        if (res.isFinal) finalText += phrase;
        else interim += phrase;
      }
      if (finalText.trim()) onTranscript(finalText.trim(), true);
      else if (interim.trim()) onTranscript(interim.trim(), false);
    };

    rec.onerror = (ev) => {
      const code = ev.error || 'unknown';
      if (code === 'no-speech') return;
      this.running = false;
      onStateChange(false, `Mic recognition error: ${code}`);
    };

    rec.onend = () => {
      if (this.running) {
        try {
          rec.start();
          return;
        } catch {
          this.running = false;
        }
      }
      onStateChange(false);
    };

    this.recognition = rec;
    this.running = true;
    try {
      rec.start();
      onStateChange(true);
      return true;
    } catch {
      this.running = false;
      onStateChange(false, 'Could not start microphone speech capture.');
      return false;
    }
  }

  stop() {
    this.running = false;
    if (this.recognition) {
      try {
        this.recognition.onend = null;
        this.recognition.stop();
      } catch {
        // ignore
      }
      this.recognition = null;
    }
  }
}
