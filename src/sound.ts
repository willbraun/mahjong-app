/** Tiny synthesized sound effects via Web Audio (no audio assets needed). */
let ctx: AudioContext | null = null;
let enabled = true;

export function setSoundEnabled(on: boolean) {
  enabled = on;
}

function audio(): AudioContext | null {
  if (!enabled || typeof window === 'undefined' || !('AudioContext' in window)) return null;
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.15) {
  const a = audio();
  if (!a) return;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  const t = a.currentTime + start;
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t);
  osc.stop(t + dur);
}

function clack() {
  const a = audio();
  if (!a) return;
  const len = Math.floor(a.sampleRate * 0.05);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
  const src = a.createBufferSource();
  const filter = a.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 2200;
  const g = a.createGain();
  g.gain.value = 0.6;
  src.buffer = buf;
  src.connect(filter).connect(g).connect(a.destination);
  src.start();
}

export const sfx = {
  discard: clack,
  draw: () => tone(520, 0, 0.08, 'triangle', 0.08),
  select: () => tone(880, 0, 0.04, 'triangle', 0.05),
  call: () => {
    tone(660, 0, 0.12, 'square', 0.06);
    tone(880, 0.1, 0.15, 'square', 0.06);
  },
  pass: () => [440, 550, 660].forEach((f, i) => tone(f, i * 0.06, 0.1, 'triangle', 0.07)),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.35, 'triangle', 0.12)),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, i * 0.15, 0.3, 'sine', 0.1)),
  dead: () => tone(160, 0, 0.4, 'sawtooth', 0.06),
};
