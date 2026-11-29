import { ALL_VARIANTS, CARD, type Group, type HandDef, type Variant } from './card';
import { countKinds, JOKER, type Kind, type Tile } from './tiles';

export interface ExposureShape {
  kind: Kind;
  size: number;
}

/** Remaining groups of a variant after reserving one group for each exposure, or null if exposures don't fit. */
function remainingGroups(v: Variant, exposures: ExposureShape[]): Group[] | null {
  if (exposures.length === 0) return v.groups;
  if (v.hand.concealed) return null;
  const used = new Array(v.groups.length).fill(false);
  for (const e of exposures) {
    const idx = v.groups.findIndex((g, i) => !used[i] && g.kind === e.kind && g.count === e.size);
    if (idx < 0) return null;
    used[idx] = true;
  }
  return v.groups.filter((_, i) => !used[i]);
}

/**
 * Number of additional tiles needed to complete `v` given the concealed tiles (`counts` of naturals plus
 * `jokers`) and the player's exposures. Returns Infinity if the exposures make the variant impossible.
 */
export function variantDistance(v: Variant, counts: Map<Kind, number>, jokers: number, exposures: ExposureShape[]): number {
  let need = v.need;
  if (exposures.length > 0) {
    const groups = remainingGroups(v, exposures);
    if (!groups) return Infinity;
    need = new Map();
    for (const g of groups) {
      const n = need.get(g.kind) ?? { strict: 0, jokerable: 0 };
      if (g.count >= 3) n.jokerable += g.count;
      else n.strict += g.count;
      need.set(g.kind, n);
    }
  }
  let missingStrict = 0;
  let missingJokerable = 0;
  for (const [kind, n] of need) {
    const have = counts.get(kind) ?? 0;
    missingStrict += Math.max(0, n.strict - have);
    const leftover = Math.max(0, have - n.strict);
    missingJokerable += Math.max(0, n.jokerable - leftover);
  }
  return missingStrict + missingJokerable - Math.min(jokers, missingJokerable);
}

export interface HandAnalysis {
  counts: Map<Kind, number>;
  jokers: number;
  exposures: ExposureShape[];
}

export function analyze(concealed: Tile[], exposures: ExposureShape[]): HandAnalysis {
  const counts = countKinds(concealed);
  const jokers = counts.get(JOKER) ?? 0;
  counts.delete(JOKER);
  return { counts, jokers, exposures };
}

export function distance(v: Variant, a: HandAnalysis): number {
  return variantDistance(v, a.counts, a.jokers, a.exposures);
}

export interface Ranked {
  variant: Variant;
  distance: number;
}

/** Best variant for each card hand, sorted by distance then value. Impossible hands are dropped. */
export function rankHands(concealed: Tile[], exposures: ExposureShape[], variants: Variant[] = ALL_VARIANTS): Ranked[] {
  const a = analyze(concealed, exposures);
  const best = new Map<string, Ranked>();
  for (const v of variants) {
    const d = distance(v, a);
    if (!Number.isFinite(d)) continue;
    const cur = best.get(v.hand.id);
    if (!cur || d < cur.distance) best.set(v.hand.id, { variant: v, distance: d });
  }
  return [...best.values()].sort((x, y) => x.distance - y.distance || y.variant.hand.value - x.variant.hand.value);
}

export function minDistance(a: HandAnalysis, variants: Variant[] = ALL_VARIANTS): number {
  let best = Infinity;
  for (const v of variants) {
    const d = distance(v, a);
    if (d < best) best = d;
    if (best === 0) break;
  }
  return best;
}

/** Returns the winning variant (highest value) if concealed + exposures form a complete card hand. */
export function findMahjong(concealed: Tile[], exposures: ExposureShape[]): Variant | null {
  const total = concealed.length + exposures.reduce((n, e) => n + e.size, 0);
  if (total !== 14) return null;
  const a = analyze(concealed, exposures);
  let win: Variant | null = null;
  for (const v of ALL_VARIANTS) {
    if (distance(v, a) === 0 && (!win || v.hand.value > win.hand.value)) win = v;
  }
  return win;
}

/** Whether exposures still fit at least one hand on the card. */
export function exposuresViable(exposures: ExposureShape[]): boolean {
  if (exposures.length === 0) return true;
  return ALL_VARIANTS.some((v) => remainingGroups(v, exposures) !== null);
}

export interface GroupProgress {
  kind: Kind;
  count: number;
  naturals: number;
  jokers: number;
  exposed: boolean;
}

/** Per-group breakdown of how the player's tiles fill a variant (for display). */
export function explainVariant(v: Variant, concealed: Tile[], exposures: ExposureShape[]): GroupProgress[] {
  const a = analyze(concealed, exposures);
  const counts = new Map(a.counts);
  let jokers = a.jokers;
  const usedExposure = new Array(exposures.length).fill(false);
  const out: GroupProgress[] = v.groups.map((g) => {
    const ei = exposures.findIndex((e, i) => !usedExposure[i] && e.kind === g.kind && e.size === g.count);
    if (ei >= 0 && !v.hand.concealed) {
      usedExposure[ei] = true;
      return { ...g, naturals: g.count, jokers: 0, exposed: true };
    }
    return { ...g, naturals: 0, jokers: 0, exposed: false };
  });
  // Strict groups (singles/pairs) take naturals first, then jokerable groups.
  for (const strictPass of [true, false]) {
    for (const p of out) {
      if (p.exposed || (p.count >= 3) === strictPass) continue;
      const have = counts.get(p.kind) ?? 0;
      const take = Math.min(have, p.count);
      p.naturals = take;
      counts.set(p.kind, have - take);
    }
  }
  for (const p of out) {
    if (p.exposed || p.count < 3) continue;
    const take = Math.min(jokers, p.count - p.naturals);
    p.jokers = take;
    jokers -= take;
  }
  return out;
}

export function handById(id: string): HandDef | undefined {
  return CARD.find((h) => h.id === id);
}

export interface TargetEvaluation {
  variant: Variant;
  distance: number;
  progress: GroupProgress[];
  /** False when the player's exposures can no longer fit this hand. */
  reachable: boolean;
}

/** Progress toward one specific card hand: its closest variant, or (if exposures rule it out) the closest ignoring exposures. */
export function evaluateHand(handId: string, concealed: Tile[], exposures: ExposureShape[]): TargetEvaluation | null {
  const variants = ALL_VARIANTS.filter((v) => v.hand.id === handId);
  if (variants.length === 0) return null;
  const a = analyze(concealed, exposures);
  let best: { variant: Variant; distance: number } | null = null;
  for (const v of variants) {
    const d = distance(v, a);
    if (Number.isFinite(d) && (!best || d < best.distance)) best = { variant: v, distance: d };
  }
  if (best) return { ...best, progress: explainVariant(best.variant, concealed, exposures), reachable: true };
  const free = analyze(concealed, []);
  for (const v of variants) {
    const d = distance(v, free);
    if (!best || d < best.distance) best = { variant: v, distance: d };
  }
  return { ...best!, progress: explainVariant(best!.variant, concealed, []), reachable: false };
}
