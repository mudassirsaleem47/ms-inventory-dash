// Small interface sounds made with the Web Audio API: no audio files to load.
// Every click on a button, link or tab plays a soft tap; some actions have their own sound.
// Turn them off in Settings → Appearance (saved in localStorage as "sounds").

const KEY = 'sounds';
let ctx = null;
let enabled = (() => {
  try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; }
})();
const listeners = new Set();

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// One short enveloped oscillator note
function note({ freq, to, dur = 0.05, type = 'sine', gain = 0.035, delay = 0 }) {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + delay;
  const osc = c.createOscillator();
  const amp = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + 0.004);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(c.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

const SOUNDS = {
  tap: () => note({ freq: 1100, to: 700, dur: 0.035, type: 'triangle', gain: 0.03 }),
  on: () => { note({ freq: 660, dur: 0.05, gain: 0.03 }); note({ freq: 990, dur: 0.07, gain: 0.03, delay: 0.05 }); },
  off: () => { note({ freq: 990, dur: 0.05, gain: 0.025 }); note({ freq: 660, dur: 0.07, gain: 0.025, delay: 0.05 }); },
  open: () => note({ freq: 520, to: 880, dur: 0.12, gain: 0.03 }),
  close: () => note({ freq: 880, to: 480, dur: 0.1, gain: 0.025 }),
  success: () => { note({ freq: 660, dur: 0.08, gain: 0.03 }); note({ freq: 880, dur: 0.08, gain: 0.03, delay: 0.07 }); note({ freq: 1320, dur: 0.14, gain: 0.025, delay: 0.14 }); },
  error: () => note({ freq: 220, to: 160, dur: 0.16, type: 'triangle', gain: 0.04 }),
};

export function play(name = 'tap') {
  if (!enabled) return;
  try { SOUNDS[name]?.(); } catch { /* audio not available */ }
}

export const soundsOn = () => enabled;

export function setSoundsOn(v) {
  enabled = v;
  try { localStorage.setItem(KEY, v ? 'on' : 'off'); } catch { /* storage may be blocked */ }
  listeners.forEach((fn) => fn(v));
  if (v) play('on');
}

export function onSoundsChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// A soft tap for every pointer press on something clickable.
// Add data-sound="none" to an element that plays its own sound, or data-sound="open" etc. to pick one.
export function installClickSounds() {
  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const el = e.target.closest?.('button, a[href], [role="tab"], [role="option"], summary, label, select');
    if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
    const name = el.closest('[data-sound]')?.dataset.sound || 'tap';
    if (name !== 'none') play(name);
  }, { capture: true });
}
