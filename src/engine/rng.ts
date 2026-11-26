/** Deterministic mulberry32 RNG whose state lives in serializable game state. */
export interface RngState {
  s: number;
}

export function nextRandom(rng: RngState): number {
  rng.s = (rng.s + 0x6d2b79f5) | 0;
  let t = rng.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randomInt(rng: RngState, maxExclusive: number): number {
  return Math.floor(nextRandom(rng) * maxExclusive);
}

export function shuffle<T>(rng: RngState, arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(rng, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
