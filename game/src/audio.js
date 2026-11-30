// Emberfall Vale — all sound is synthesized with WebAudio, no audio files.
// Every effect is a tiny oscillator/noise burst so the game stays offline
// and under the dossier caps. Audio starts only after a user gesture.
let ctx = null;
let master = null;
let ambientNodes = null;
let muted = false;

function ensureContext() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  return ctx;
}

export function unlockAudio() {
  const c = ensureContext();
  if (c && c.state === 'suspended') c.resume();
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export function isMuted() { return muted; }

function tone(freq, dur, type, vol, slideTo) {
  if (muted) return;
  const c = ensureContext();
  if (!c) return;
  const t = c.currentTime;
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
  gain.gain.setValueAtTime(vol || 0.2, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noiseBurst(dur, vol, filterFreq) {
  if (muted) return;
  const c = ensureContext();
  if (!c) return;
  const t = c.currentTime;
  const len = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, len, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = c.createBufferSource();
  src.buffer = buf;
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq || 1200;
  const gain = c.createGain();
  gain.gain.setValueAtTime(vol || 0.25, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  src.start(t);
}

export const sfx = {
  chop() { noiseBurst(0.09, 0.35, 900); tone(140, 0.08, 'triangle', 0.25, 70); },
  mine() { tone(520, 0.06, 'square', 0.12, 300); noiseBurst(0.05, 0.2, 2400); },
  pickup() { tone(660, 0.09, 'sine', 0.22, 990); },
  eat() { tone(300, 0.1, 'triangle', 0.22, 180); setTimeout(() => tone(260, 0.1, 'triangle', 0.18, 160), 110); },
  hurt() { tone(180, 0.25, 'sawtooth', 0.28, 60); noiseBurst(0.15, 0.25, 500); },
  wolfBite() { tone(90, 0.3, 'sawtooth', 0.3, 45); },
  wolfDie() { tone(220, 0.4, 'sawtooth', 0.22, 50); },
  growl() { tone(70, 0.7, 'sawtooth', 0.16, 55); },
  craft() { tone(440, 0.08, 'triangle', 0.2); setTimeout(() => tone(587, 0.1, 'triangle', 0.2), 90); setTimeout(() => tone(880, 0.14, 'triangle', 0.2), 180); },
  build() { noiseBurst(0.18, 0.3, 700); tone(196, 0.16, 'triangle', 0.22, 130); },
  fire() { noiseBurst(0.5, 0.14, 600); tone(90, 0.4, 'sine', 0.1, 60); },
  cook() { noiseBurst(0.25, 0.2, 1600); tone(520, 0.12, 'sine', 0.15, 700); },
  denied() { tone(160, 0.15, 'square', 0.14, 110); },
  sleep() { tone(392, 0.5, 'sine', 0.15, 330); setTimeout(() => tone(330, 0.6, 'sine', 0.14, 262), 300); },
  win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.22), i * 160)); },
  lose() { [330, 262, 196, 131].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'sawtooth', 0.16), i * 200)); },
  click() { tone(800, 0.05, 'sine', 0.12); },
  wolfSpawn() { tone(65, 0.9, 'sawtooth', 0.14, 48); },
};

// A soft day/night drone: warm pad by day, low crickets pulse by night.
// Started once, retuned when the time of day changes.
export function setAmbient(isNight, raining) {
  if (muted) return;
  const c = ensureContext();
  if (!c) return;
  if (!ambientNodes) {
    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 110;
    const osc2 = c.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 165;
    const g = c.createGain();
    g.gain.value = 0.0;
    osc.connect(g); osc2.connect(g); g.connect(master);
    osc.start(); osc2.start();
    ambientNodes = { osc, osc2, g };
  }
  const target = raining ? 0.02 : isNight ? 0.035 : 0.05;
  ambientNodes.g.gain.linearRampToValueAtTime(target, c.currentTime + 2);
  ambientNodes.osc.frequency.linearRampToValueAtTime(isNight ? 82 : 110, c.currentTime + 2);
  ambientNodes.osc2.frequency.linearRampToValueAtTime(isNight ? 123 : 165, c.currentTime + 2);
}
