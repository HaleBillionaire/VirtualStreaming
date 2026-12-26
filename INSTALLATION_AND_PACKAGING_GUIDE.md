# Kairo Stage — Local Installation, Verification & Desktop Packaging Guide (`.dmg` & `.exe`)

This standalone guide walks you step by step through installing **Kairo Stage** locally, verifying every component is working correctly, and packaging the app as a **macOS `.dmg`** or **Windows `.exe`** desktop installer.

---

## Part 1: Prerequisites

Before installing the project, install these three tools on your machine:

1. **Git** (optional if you downloaded the project ZIP)
2. **Node.js 20 LTS or newer** (includes `npm`)
3. **FFmpeg** (required **only** for direct RTMP live streaming to YouTube Live, Twitch, Kick, or Custom RTMP from the **Go Live** tab)

### Step 1.1 — Install Node.js 20+
- Download the **LTS** installer from [https://nodejs.org](https://nodejs.org).
- Run the installer using the default options.

### Step 1.2 — Install FFmpeg
- **macOS** (with Homebrew):
  ```bash
  brew install ffmpeg
  ```
- **Windows** (with winget, run in PowerShell):
  ```powershell
  winget install Gyan.FFmpeg
  ```
  Close and reopen PowerShell after installing so `PATH` refreshes.
- **Linux (Ubuntu / Debian)**:
  ```bash
  sudo apt update && sudo apt install -y ffmpeg
  ```

### Verification Check — Confirm Prerequisites
Run these commands in Terminal (macOS/Linux) or PowerShell (Windows):

```bash
node -v
npm -v
ffmpeg -version
```

**Expected result:**
- `node -v` prints `v20.x.x` or higher (e.g. `v22.x.x`).
- `npm -v` prints `10.x.x` or higher.
- `ffmpeg -version` prints `ffmpeg version ...` (not "command not found").

---

## Part 2: Step-by-Step Local Installation

### Step 2.1 — Open the Project Folder
Unzip or clone the project into a folder, then open a terminal **inside** that folder:

```bash
cd /path/to/kairo-stage
```

Verify you are in the right folder by checking for `package.json`:

```bash
ls package.json server.ts
```
*(Windows PowerShell: `dir package.json, server.ts`)*

### Step 2.2 — Install Dependencies
```bash
npm install
```

**Check:** Make sure no red `ERR!` lines appear at the end and the `node_modules` folder exists:
```bash
node -e "console.log('Deps OK:', require('./node_modules/@google/genai/package.json').version)"
```

### Step 2.3 — Configure Environment Variables (`.env`)
Copy `.env.example` to `.env`:

- **macOS / Linux:**
  ```bash
  cp .env.example .env
  ```
- **Windows PowerShell:**
  ```powershell
  Copy-Item .env.example .env
  ```

Open `.env` in any text editor and fill in the keys you need:

```env
# Required for AI character creation AND native gamer TTS voices with regional accents
GEMINI_API_KEY="your-real-gemini-api-key"

# Optional: only needed to poll YouTube Live chat messages automatically
YOUTUBE_API_KEY="your-youtube-data-api-v3-key"

# Optional: local server port (default is 3000)
PORT=3000
```

> **Note:** Twitch chat, local characters, Pre-Pick Live-Motion Store, 3D stage, OBS Browser Source, chat export, and browser fallback speech work even without API keys. Never commit or share your `.env` file publicly.

### Step 2.4 — Type-Check & Build Verification
Run these two checks before launching:

```bash
npm run lint
npm run build
```

**Expected result:**
- `npm run lint` (`tsc --noEmit`) finishes silently with exit code `0`.
- `npm run build` creates the `dist/` folder with `built in ...` and zero errors.

### Step 2.5 — Start the App Locally
- **Development mode:**
  ```bash
  npm run dev
  ```
- **Production mode (recommended after building):**
  ```bash
  npm run build && npm run start
  ```

Open your browser to: **http://localhost:3000**

---

## Part 3: Full Health & Feature Verification Checklist

Run these checks to confirm everything is installed and wired properly:

1. **API Health Check** (while the server is running):
   ```bash
   curl http://localhost:3000/api/health
   ```
   Expected JSON:
   ```json
   { "ok": true, "hasGeminiKey": true, "hasYouTubeKey": true }
   ```
   *(If `hasGeminiKey` is `false`, double-check your `.env` file and restart `npm run dev` / `npm run start`.)*

2. **Direct RTMP Relay (`ffmpeg`) Check**:
   ```bash
   curl http://localhost:3000/api/stream/status
   ```
   Expected JSON:
   ```json
   { "ffmpegAvailable": true, "active": false, ... }
   ```
   If `ffmpegAvailable` is `false`, confirm `ffmpeg` is installed in `/usr/bin/ffmpeg` or `/usr/local/bin/ffmpeg` (on Windows, add FFmpeg's `bin` folder to your system `PATH` and update the check inside `server.ts` if needed).

3. **Browser UI Checks**:
   - **3D Stage:** Characters render smoothly with natural blinking and swaying hair/capes/orbs.
   - **Studio & Store → Voice:** Selecting a language/accent + Gender + Age Group + Gamer Preset and clicking **Read Aloud** plays expressive non-singing speech with live lip-sync.
   - **Live Broadcast → Chat:** Clicking **Readout Chats: ON** reads incoming messages aloud; clicking **.TXT / .CSV / .JSON** downloads the chat log.
   - **Live Broadcast → Go Live:** Selecting **OBS / Streamlabs** copies the transparent URL (`http://localhost:3000/?obs=1&bg=transparent`).
   - **Live Broadcast → Story:** Clicking **Read Out Story** reads sentences in order; **Capture What I Say on Mic** works in Chrome or Edge.
   - **Microphone Permission:** If testing Mic Lip-Sync or Mic Reply, allow microphone access in your browser bar.

---

## Part 4: Packaging as Desktop Installers (`.dmg` for macOS & `.exe` for Windows)

The cleanest way to package Kairo Stage as a standalone desktop app (`.dmg` and `.exe`) is with **Electron + `electron-builder`**, which bundles Chromium, Node, your built `dist/` files, and launches your local server automatically inside the desktop window.

> **Important OS Rule:**
> - Build **macOS `.dmg`** on a **Mac** (macOS Apple Silicon or Intel).
> - Build **Windows `.exe`** on **Windows** (or in CI such as GitHub Actions using `macos-latest` and `windows-latest`).

### Step 4.1 — Install Electron Packaging Tools
From your project root:

```bash
npm install --save-dev electron electron-builder
```

*(Optionally also compile `server.ts` to plain JS with `esbuild` so the packaged app needs zero `tsx` runtime.)*

### Step 4.2 — Bundle `server.ts` to `server.mjs`
Add a server bundle script to `package.json`:

```json
{
  "main": "electron/main.cjs",
  "scripts": {
    "build:server": "esbuild server.ts --bundle --platform=node --format=esm --packages=external --outfile=dist-server/server.mjs",
    "desktop:prepare": "npm run build && npm run build:server",
    "dist:mac": "npm run desktop:prepare && electron-builder --mac dmg",
    "dist:win": "npm run desktop:prepare && electron-builder --win nsis"
  }
}
```

### Step 4.3 — Create `electron/main.cjs`
Create a folder named `electron/` and add `electron/main.cjs`:

```js
const { app, BrowserWindow, shell } = require('electron');
const path = require('path');
const { spawn } = require('child_process');

let serverProc = null;
let mainWindow = null;
const PORT = 3000;

function startLocalServer() {
  const serverEntry = path.join(app.getAppPath(), 'dist-server', 'server.mjs');
  serverProc = spawn(process.execPath, [serverEntry], {
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      NODE_ENV: 'production',
      PORT: String(PORT),
    },
    stdio: 'inherit',
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'Kairo Stage',
    backgroundColor: '#10131a',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Allow microphone permission for lip-sync and mic reply
  mainWindow.webContents.session.setPermissionRequestHandler((_wc, permission, cb) => {
    cb(permission === 'media' || permission === 'clipboard-sanitized-write');
  });

  // Open external links in system browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  // Wait briefly for the local server then load
  setTimeout(() => {
    mainWindow.loadURL(`http://localhost:${PORT}`);
  }, 1200);
}

app.whenReady().then(() => {
  startLocalServer();
  createWindow();
});

app.on('before-quit', () => {
  if (serverProc) {
    serverProc.kill('SIGTERM');
    serverProc = null;
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
```

### Step 4.4 — Add `electron-builder` Config to `package.json`
Add a `"build"` block to your `package.json`:

```json
"build": {
  "appId": "com.kairostage.app",
  "productName": "Kairo Stage",
  "directories": {
    "output": "release"
  },
  "files": [
    "dist/**/*",
    "dist-server/**/*",
    "electron/**/*",
    "node_modules/**/*",
    "package.json"
  ],
  "mac": {
    "category": "public.app-category.video",
    "target": [
      { "target": "dmg", "arch": ["arm64", "x64"] }
    ],
    "entitlementsInherit": "electron/entitlements.mac.plist"
  },
  "dmg": {
    "title": "Kairo Stage Installer"
  },
  "win": {
    "target": [
      { "target": "nsis", "arch": ["x64"] }
    ]
  },
  "nsis": {
    "oneClick": false,
    "allowToChangeInstallationDirectory": true
  }
}
```

#### Optional macOS Microphone Permission File (`electron/entitlements.mac.plist`)
```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>com.apple.security.device.audio-input</key>
  <true/>
  <key>com.apple.security.network.client</key>
  <true/>
  <key>com.apple.security.network.server</key>
  <true/>
</dict>
</plist>
```

### Step 4.5 — Build the Installers

- **Build macOS `.dmg` (run on a Mac):**
  ```bash
  npm run dist:mac
  ```
  Output file: `release/Kairo Stage-0.0.0-arm64.dmg` (and/or `x64.dmg`).

- **Build Windows `.exe` (run on Windows):**
  ```powershell
  npm run dist:win
  ```
  Output file: `release/Kairo Stage Setup 0.0.0.exe`.

### Step 4.6 — Verify the Packaged Installer
- **macOS:**
  1. Double-click the `.dmg`, drag **Kairo Stage** into **Applications**.
  2. First launch on unsigned builds: right-click → **Open** → **Open** (bypasses Gatekeeper warning for local builds).
  3. Confirm the 3D stage renders and `curl http://localhost:3000/api/health` returns `{ "ok": true }`.
- **Windows:**
  1. Run `Kairo Stage Setup 0.0.0.exe` and finish the wizard.
  2. Launch **Kairo Stage** from the Start Menu. (If SmartScreen warns on unsigned local builds, click **More info → Run anyway**.)
  3. Confirm the 3D stage renders and `Invoke-RestMethod http://localhost:3000/api/health` returns `ok : True`.

### Step 4.7 — Bundling API Keys Safely for Desktop Users
Do **not** hardcode `GEMINI_API_KEY` or `YOUTUBE_API_KEY` inside the `.dmg` / `.exe`. Instead, instruct users to place a `.env` file in their user config folder or run the app pointing to environment variables, OR host the `/api/tts` and `/api/generate-character` backend on your own secure server.

### Step 4.8 — Optional Code Signing (For Public Distribution)
- **macOS:** Requires an **Apple Developer ID** certificate (`APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`) for notarization.
- **Windows:** Requires a Windows code-signing certificate (`CSC_LINK`, `CSC_KEY_PASSWORD`) to remove SmartScreen warnings.

---

## Part 5: Common Troubleshooting

| Symptom | Fix |
| :--- | :--- |
| `node: command not found` | Reinstall Node.js 20 LTS and reopen your terminal. |
| `EADDRINUSE: address already in use :::3000` | Another app is using port 3000. Stop it or run `PORT=3001 npm run start`. |
| Voice sounds like basic browser speech | Confirm `GEMINI_API_KEY` is set in `.env` and restart the server. Check `/api/health`. |
| Direct RTMP stream says `ffmpeg is not installed` | Install `ffmpeg` (`brew install ffmpeg` / `winget install Gyan.FFmpeg`) and restart the server. |
| `electron-builder` fails on macOS building `.exe` | Build `.exe` on Windows or via a GitHub Actions `windows-latest` runner. |
| Blank white screen in packaged app | Make sure `npm run build` ran **before** `electron-builder`, and `dist/` exists inside the project root. |
