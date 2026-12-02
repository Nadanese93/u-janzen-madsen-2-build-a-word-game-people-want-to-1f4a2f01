// sound.js — Word Tactics sounds, synthesised with WebAudio.
// No audio files, no network: every blip is an oscillator started here.
let audio = null;
let muted = false;

export function isMuted() { return muted; }
export function toggleMute() { muted = !muted; return muted; }

function ensureAudio() {
  if (!audio) {
    try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audio = null; }
  }
  if (audio && audio.state === "suspended") audio.resume();
  return audio;
}

/** One short tone: frequency in Hz, length in seconds, kind of wave. */
export function tone(freq, seconds, kind, when, volume) {
  if (muted) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  const start = ctx.currentTime + (when || 0);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = kind || "sine";
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume || 0.12, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + seconds + 0.05);
}

export function soundPlace() { tone(520, 0.08, "triangle", 0, 0.10); }
export function soundValid() { tone(660, 0.10, "triangle", 0, 0.12); tone(880, 0.14, "triangle", 0.09, 0.12); }
export function soundCapture() { tone(523, 0.09, "square", 0, 0.07); tone(659, 0.09, "square", 0.08, 0.07); tone(784, 0.16, "square", 0.16, 0.07); }
export function soundInvalid() { tone(180, 0.16, "sawtooth", 0, 0.08); tone(140, 0.2, "sawtooth", 0.1, 0.08); }
export function soundWin() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, "triangle", i * 0.13, 0.12)); }
export function soundLose() { [392, 330, 262].forEach((f, i) => tone(f, 0.25, "triangle", i * 0.16, 0.10)); }
export function soundClick() { tone(440, 0.05, "sine", 0, 0.06); }
