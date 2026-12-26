# Local Open-Source TTS Setup & Connection Guide

Connect **Kairo Stage** directly to your own machine so your characters speak with **zero daily API limits**.

In the app: open **Character Studio → Voice → Local Open-Source TTS**, toggle **Use Local**, pick your engine, enter the URL below, and click **Test Local Server**.

> **Important Browser Note:** Your browser connects directly to `http://127.0.0.1:PORT`. Make sure your local TTS server enables **CORS** (`allow_origins=["*"]`). In Chrome/Edge, `http://127.0.0.1` works from both a local app copy and HTTPS previews; if your browser blocks localhost requests from an HTTPS preview, run Kairo Stage locally (`npm run dev` on `http://localhost:3000`).

---

## 1. Where to Download Each Model

| Model | Code Repo (GitHub) | Official Weights (Hugging Face) | Best For |
| :--- | :--- | :--- | :--- |
| **Kokoro-82M** | https://github.com/hexgrad/kokoro | `hexgrad/Kokoro-82M` (https://huggingface.co/hexgrad/Kokoro-82M) | Fastest CPU/laptop TTS, 50+ preset voices |
| **Qwen3-TTS** | https://github.com/QwenLM/Qwen3-TTS | `Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice` or `1.7B-VoiceDesign` (https://huggingface.co/collections/Qwen/qwen3-tts) | Prompt-based age, gender, emotion & global accents |
| **CosyVoice 2 (0.5B)** | https://github.com/FunAudioLLM/CosyVoice | `FunAudioLLM/CosyVoice2-0.5B` (https://huggingface.co/FunAudioLLM/CosyVoice2-0.5B) | Expressive `[laughter]`/`[breath]` cues & cloning |
| **Svara-TTS** | https://github.com/Kenpath/svara-tts-inference | `kenpath/svara-tts-v1` (https://huggingface.co/kenpath/svara-tts-v1) | 19+ Indian languages with warm regional cadence |

---

## 2. Easiest Setup First: Kokoro-82M (CPU or GPU, 2 Minutes)

The fastest way to run **Kokoro-82M** locally with an OpenAI-compatible `/v1/audio/speech` API and CORS already built in is **Kokoro-FastAPI**:

### Option A — Docker (CPU)
```bash
docker run -p 8880:8880 ghcr.io/remsky/kokoro-fastapi-cpu:latest
```

### Option B — Docker (NVIDIA GPU)
```bash
docker run --gpus all -p 8880:8880 ghcr.io/remsky/kokoro-fastapi-gpu:latest
```

### Connect in Kairo Stage
- **Engine:** `Kokoro-82M (Fast CPU / GPU)`
- **Server URL:** `http://127.0.0.1:8880`
- **Model ID:** `kokoro`
- **Voice ID:** Leave blank for auto-matching by gender/accent, or enter e.g. `af_heart`, `am_michael`, `bf_emma`, `bm_george`, `hf_alpha`, `hm_omega`, `jf_alpha`.
- Click **Test Local Server** → you should see `Connected (... ms)`.

---

## 3. Running Qwen3-TTS, CosyVoice 2, or Svara-TTS

Install the model repo in a Python 3.10–3.12 virtual environment with PyTorch (CUDA for NVIDIA GPU, or MPS on Apple Silicon Mac):

### Step A — Create a clean virtual environment
```bash
python -m venv tts-env
# Windows:
tts-env\Scripts\activate
# macOS / Linux:
source tts-env/bin/activate

pip install --upgrade pip fastapi uvicorn pydantic soundfile numpy
```

### Step B — Install your chosen model repo

**1. Qwen3-TTS (0.6B or 1.7B)**
```bash
git clone https://github.com/QwenLM/Qwen3-TTS.git
cd Qwen3-TTS
pip install -e .
```
Download weights automatically on first load or via Hugging Face CLI:
```bash
pip install huggingface_hub
huggingface-cli download Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign
# Or smaller/faster 0.6B:
huggingface-cli download Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice
```
- **GPU note:** ~6–8 GB VRAM for `0.6B`, ~16–24 GB VRAM for `1.7B`.

**2. CosyVoice 2 (0.5B)**
```bash
git clone --recursive https://github.com/FunAudioLLM/CosyVoice.git
cd CosyVoice
pip install -r requirements.txt
huggingface-cli download FunAudioLLM/CosyVoice2-0.5B --local-dir pretrained_models/CosyVoice2-0.5B
```
- **GPU note:** ~4–8 GB VRAM or M-series Mac (MPS).

**3. Svara-TTS (Indian Languages)**
```bash
git clone https://github.com/Kenpath/svara-tts-inference.git
cd svara-tts-inference
pip install -r requirements.txt
huggingface-cli download kenpath/svara-tts-v1
```
- Follow the repo README for loading its tokenizer/codec checkpoint (`transformers` / `vllm` / `snac`).

---

## 4. Universal Bridge Server (`kairo_local_tts.py`)

Any of Qwen3-TTS, CosyVoice 2, or Svara-TTS connects to Kairo Stage as soon as it exposes these two endpoints with CORS enabled:

- `GET /health` → returns `{ "status": "ok" }`
- `POST /v1/audio/speech` → returns `audio/wav` bytes

Kairo Stage sends this JSON body for `qwen3`, `cosyvoice2`, and `svara`:
```json
{
  "model": "qwen3-tts",
  "input": "Yo chat! No way we just clutched that!",
  "voice": "en-US-male",
  "response_format": "wav",
  "speed": 1.0,
  "instructions": "male youngAdult speaker, style: hypeGamer, accent/language: English (US), emotion: happy and energetic, Read as natural live-stream speech, never singing.",
  "kairo": {
    "accent": "en-US",
    "preset": "hypeGamer",
    "gender": "male",
    "ageGroup": "youngAdult",
    "mood": { "happiness": 80, "anger": 0, "sadness": 0, "surprise": 20 }
  }
}
```

### Minimal FastAPI Template
```python
import io
import numpy as np
import soundfile as sf
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from pydantic import BaseModel

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

class SpeechRequest(BaseModel):
    model: str = "qwen3-tts"
    input: str
    voice: str = ""
    response_format: str = "wav"
    speed: float = 1.0
    instructions: str = ""
    kairo: dict | None = None

@app.get("/health")
def health():
    return {"status": "ok"}

@app.post("/v1/audio/speech")
def synthesize(req: SpeechRequest):
    # Replace this function body with your chosen model's generate() call:
    # - Qwen3-TTS: pass text=req.input, instruct=req.instructions
    # - CosyVoice 2: pass tts_text=req.input, instruct_text=req.instructions
    # - Svara-TTS: pass req.input + req.kairo["accent"] / gender / emotion
    wav_samples, sample_rate = generate_with_your_model(req.input, req.instructions, req.voice)

    buf = io.BytesIO()
    sf.write(buf, np.asarray(wav_samples, dtype=np.float32), sample_rate, format="WAV")
    return Response(content=buf.getvalue(), media_type="audio/wav")

def generate_with_your_model(text: str, instructions: str, voice: str):
    raise NotImplementedError("Plug in Qwen3-TTS, CosyVoice 2, or Svara-TTS inference here.")
```

Run it with:
```bash
uvicorn kairo_local_tts:app --host 127.0.0.1 --port 8000
```

### Connect in Kairo Stage
- **Engine:** `Qwen3-TTS`, `CosyVoice 2`, or `Svara-TTS`
- **Server URL:** `http://127.0.0.1:8000`
- Click **Test Local Server**, then press **Read Aloud**.

---

## 5. Quick Verification Checklist
- Open `http://127.0.0.1:8880/health` (Kokoro) or `http://127.0.0.1:8000/health` (custom) in your browser tab — you should see `{"status":"ok"}`.
- Check that **Kairo Stage → Voice → Local Open-Source TTS** shows **Connected** (green badge) and **Test Local Server** passes.
- If **Test Local Server** fails with CORS or timeout: confirm the port matches, `--host 127.0.0.1` is running, and `CORSMiddleware` with `allow_origins=["*"]` is enabled.
