import React, { useState } from 'react';
import { X, Copy, Check, Keyboard, Radio, Terminal, BookOpen } from 'lucide-react';
import type { HotkeyBinding } from '../types/vtuber';

interface HelpModalProps {
  open: boolean;
  onClose: () => void;
  hotkeys: HotkeyBinding[];
  obsUrl: string;
}

type HelpTab = 'guide' | 'obs' | 'install' | 'hotkeys';

export function HelpModal({ open, onClose, hotkeys, obsUrl }: HelpModalProps) {
  const [tab, setTab] = useState<HelpTab>('guide');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!open) return null;

  const copyText = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => undefined);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[84vh] flex flex-col rounded-xl bg-[#141821] border border-white/10 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <h2 id="help-modal-title" className="text-lg font-semibold text-white">
            Studio Guide & Local Setup
          </h2>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close help guide"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1 px-6 pt-3 pb-2 border-b border-white/10 overflow-x-auto">
          {[
            { id: 'guide' as const, label: 'Quick Start', icon: BookOpen },
            { id: 'obs' as const, label: 'OBS & Live Stream', icon: Radio },
            { id: 'install' as const, label: 'Install Locally', icon: Terminal },
            { id: 'hotkeys' as const, label: 'Hotkeys', icon: Keyboard },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                tab === id
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white hover:bg-white/8'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="p-6 overflow-y-auto studio-scroll text-sm leading-relaxed text-slate-200 space-y-5">
          {tab === 'guide' && (
            <>
              <section className="space-y-2">
                <h3 className="text-base font-semibold text-white">01. Create & Stage Multiple Characters</h3>
                <p className="text-slate-300">
                  Open the <strong className="text-white">Characters</strong> tab to generate avatars from a text prompt
                  or add a quick local build offline. Toggle multiple characters <strong className="text-white">On Stage</strong> to
                  have them interact side by side—non-speaking avatars turn automatically toward whoever is talking.
                </p>
              </section>
              <section className="space-y-2">
                <h3 className="text-base font-semibold text-white">02. Playable 3D Physics Stage</h3>
                <p className="text-slate-300">
                  Click any avatar on stage to select it, then use <strong className="text-white">W A S D</strong> or arrow keys
                  to walk and <strong className="text-white">Space</strong> to jump. Characters bump gently off each other
                  and can kick the stage props—you can also click any ball or block to toss it into the air. Drag the background
                  to orbit the camera and scroll to zoom.
                </p>
              </section>
              <section className="space-y-2">
                <h3 className="text-base font-semibold text-white">03. Real-Time Webcam Tracking & Held Moods</h3>
                <p className="text-slate-300">
                  Turn on <strong className="text-white">Webcam</strong> and click <strong className="text-white">Calibrate Neutral</strong> while
                  looking straight at the camera. Head motion, eyebrow raises, blinks, and mouth opening map onto the active
                  avatar locally at ~30 fps. Happiness, Anger, and Sadness sliders <strong className="text-white">hold continuously</strong> until
                  you adjust them or press a mood hotkey.
                </p>
              </section>
              <section className="space-y-2">
                <h3 className="text-base font-semibold text-white">04. Voices & Live Chat Read-Aloud</h3>
                <p className="text-slate-300">
                  Each character stores its own system voice, pitch, speed, and volume. Use the <strong className="text-white">Voice</strong> tab
                  to read full paragraphs aloud, or open <strong className="text-white">Chat</strong> to connect anonymously to any public Twitch
                  channel, poll YouTube Live chat, or queue messages manually.
                </p>
              </section>
            </>
          )}

          {tab === 'obs' && (
            <>
              <section className="space-y-2">
                <h3 className="text-base font-semibold text-white">Transparent OBS Browser Source (Recommended)</h3>
                <p className="text-slate-300">
                  Add a new <strong className="text-white">Browser</strong> source in OBS Studio, paste the clean feed URL below,
                  and set Width to <span className="font-mono text-white">1920</span>, Height to <span className="font-mono text-white">1080</span>,
                  and FPS to <span className="font-mono text-white">30</span> or <span className="font-mono text-white">60</span>.
                  The HUD hides automatically and the background stays transparent with zero chroma spill.
                </p>
                <div className="flex items-center gap-2 p-2.5 rounded-lg bg-black/40 border border-white/10">
                  <code className="flex-1 text-xs font-mono text-amber-300 truncate">{obsUrl}</code>
                  <button
                    onClick={() => copyText('obs-url', obsUrl)}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-xs text-white whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedId === 'obs-url' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedId === 'obs-url' ? 'Copied' : 'Copy URL'}
                  </button>
                </div>
              </section>
              <section className="space-y-2">
                <h3 className="text-base font-semibold text-white">Chroma Key (Green / Blue Screen)</h3>
                <p className="text-slate-300">
                  Prefer Window Capture or Virtual Camera? Switch the background to <strong className="text-white">Chroma Green</strong> (or
                  <strong className="text-white"> Chroma Blue</strong> for green-haired avatars), press <span className="font-mono text-white">H</span> to
                  hide controls, and apply OBS Studio’s <strong className="text-white">Chroma Key</strong> filter.
                </p>
              </section>
              <section className="space-y-2">
                <h3 className="text-base font-semibold text-white">YouTube Live & Stream Broadcasts</h3>
                <p className="text-slate-300">
                  Stream from OBS directly to YouTube Live or Twitch. Toggle the <strong className="text-white">Broadcast Panel</strong> button
                  in the top bar for a compact transparent control overlay to switch moods, mute the mic, trigger reactions, and record clips live.
                </p>
              </section>
            </>
          )}

          {tab === 'install' && (
            <>
              <p className="text-slate-300">
                Kairo Stage runs locally in your browser with <strong className="text-white">Node.js 20+</strong>. All character presets,
                moods, voices, and hotkeys are saved in your browser’s local storage.
              </p>
              <div className="space-y-3">
                {[
                  {
                    id: 'cmd-install',
                    title: '1. Install dependencies',
                    cmd: 'npm install',
                  },
                  {
                    id: 'cmd-dev',
                    title: '2. Start the local studio server',
                    cmd: 'npm run dev',
                  },
                  {
                    id: 'cmd-build',
                    title: '3. Build for production',
                    cmd: 'npm run build && npm run start',
                  },
                ].map((step) => (
                  <div key={step.id} className="space-y-1">
                    <div className="text-xs font-medium text-slate-300">{step.title}</div>
                    <div className="flex items-center gap-2 p-2.5 rounded-lg bg-black/45 border border-white/10">
                      <code className="flex-1 text-xs font-mono text-slate-100">{step.cmd}</code>
                      <button
                        onClick={() => copyText(step.id, step.cmd)}
                        className="p-1.5 rounded hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
                        aria-label={`Copy ${step.title}`}
                      >
                        {copiedId === step.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              <section className="space-y-1.5 pt-2">
                <h3 className="text-sm font-semibold text-white">Optional Environment Variables (.env)</h3>
                <p className="text-xs text-slate-300">
                  Copy <span className="font-mono text-white">.env.example</span> to <span className="font-mono text-white">.env</span> if you want
                  AI prompt-to-character generation (<span className="font-mono text-white">GEMINI_API_KEY</span>) or live YouTube chat polling
                  (<span className="font-mono text-white">YOUTUBE_API_KEY</span>). Twitch chat, webcam tracking, voices, physics, and local
                  character creation work immediately without any keys.
                </p>
              </section>
            </>
          )}

          {tab === 'hotkeys' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {hotkeys.map((hk) => (
                <div
                  key={hk.id}
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-white/5 border border-white/8"
                >
                  <span className="text-xs text-slate-200">{hk.label}</span>
                  <kbd className="px-2 py-0.5 rounded bg-black/50 border border-white/15 font-mono text-[11px] text-amber-300">
                    {hk.key}
                  </kbd>
                </div>
              ))}
              <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-white/5 border border-white/8">
                <span className="text-xs text-slate-200">Move Active Character</span>
                <kbd className="px-2 py-0.5 rounded bg-black/50 border border-white/15 font-mono text-[11px] text-amber-300">
                  WASD / Arrows
                </kbd>
              </div>
              <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-white/5 border border-white/8">
                <span className="text-xs text-slate-200">Jump</span>
                <kbd className="px-2 py-0.5 rounded bg-black/50 border border-white/15 font-mono text-[11px] text-amber-300">
                  Space
                </kbd>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
