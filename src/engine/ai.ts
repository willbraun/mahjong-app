import type { GameState, Player, Decision } from './game';
import { analyze, distance, findMahjong, type ExposureShape } from './matcher';
import { ALL_VARIANTS } from './card';
import { JOKER, type Tile } from './tiles';

function shapes(p: Player): ExposureShape[] {
  return p.exposures.map((e) => ({ kind: e.kind, size: e.tiles.length }));
}

/** Lower is better: distance to the closest hand, then (negated) how many hands stay within reach. */
function evaluate(tiles: Tile[], exposures: ExposureShape[]): [number, number] {
  const a = analyze(tiles, exposures);
  let best = Infinity;
  const ds: number[] = [];
  for (const v of ALL_VARIANTS) {
    const d = distance(v, a);
    ds.push(d);
    if (d < best) best = d;
  }
  let flex = 0;
  for (const d of ds) if (d <= best + 1) flex++;
  return [best, -flex];
}

function better(x: [number, number], y: [number, number]): boolean {
  return x[0] < y[0] || (x[0] === y[0] && x[1] < y[1]);
}

/** Picks the least useful non-joker tile from `tiles`. */
function worstTile(tiles: Tile[], exposures: ExposureShape[]): Tile {
  const candidates = tiles.filter((t) => t.kind !== JOKER);
  if (candidates.length === 0) return tiles[tiles.length - 1];
  const seenKinds = new Set<string>();
  let bestTile = candidates[0];
  let bestScore: [number, number] | null = null;
  for (const t of candidates) {
    if (seenKinds.has(t.kind)) continue;
    seenKinds.add(t.kind);
    const score = evaluate(
      tiles.filter((x) => x.id !== t.id),
      exposures,
    );
    if (!bestScore || better(score, bestScore)) {
      bestScore = score;
      bestTile = t;
    }
  }
  return bestTile;
}

export function chooseDiscard(p: Player): Tile {
  return worstTile(p.hand, shapes(p));
}

export function choosePass(p: Player, n: number): Tile[] {
  let remaining = [...p.hand];
  const out: Tile[] = [];
  for (let i = 0; i < n; i++) {
    const nonJokers = remaining.filter((t) => t.kind !== JOKER);
    if (nonJokers.length === 0) break;
    const t = worstTile(remaining, shapes(p));
    out.push(t);
    remaining = remaining.filter((x) => x.id !== t.id);
  }
  return out;
}

/** Whether exposing `size` of `tile.kind` (naturals first, then jokers) gets the player closer to a hand. */
export function exposureHelps(p: Player, kind: string, size: number): boolean {
  const exp = shapes(p);
  const nat = p.hand.filter((t) => t.kind === kind).slice(0, size - 1);
  const jk = p.hand.filter((t) => t.kind === JOKER).slice(0, size - 1 - nat.length);
  if (nat.length + jk.length !== size - 1) return false;
  const used = new Set([...nat, ...jk].map((t) => t.id));
  const [before] = evaluate(p.hand, exp);
  const [after] = evaluate(
    p.hand.filter((t) => !used.has(t.id)),
    [...exp, { kind, size }],
  );
  return after < before;
}

export function decideCall(p: Player, tile: Tile): Decision {
  if (p.dead || tile.kind === JOKER) return 'pass';
  const exp = shapes(p);
  if (findMahjong([...p.hand, tile], exp)) return { type: 'mahjong' };
  const naturals = p.hand.filter((t) => t.kind === tile.kind);
  if (naturals.length === 0) return 'pass';
  const jokers = p.hand.filter((t) => t.kind === JOKER);
  const [before] = evaluate(p.hand, exp);
  let best: { size: number; d: number } | null = null;
  for (const size of [3, 4, 5]) {
    const nat = naturals.slice(0, size - 1);
    const jk = jokers.slice(0, size - 1 - nat.length);
    if (nat.length + jk.length !== size - 1) continue;
    const used = new Set([...nat, ...jk].map((t) => t.id));
    const rest = p.hand.filter((t) => !used.has(t.id));
    const [after] = evaluate(rest, [...exp, { kind: tile.kind, size }]);
    if (after < before && after <= 5 && (!best || after < best.d)) best = { size, d: after };
  }
  return best ? { type: 'expose', size: best.size } : 'pass';
}

export function chooseJokerSwaps(s: GameState, seat: number): { owner: number; exposure: number; tileId: number }[] {
  const p = s.players[seat];
  const used = new Set<number>();
  const out: { owner: number; exposure: number; tileId: number }[] = [];
  s.players.forEach((owner, oi) =>
    owner.exposures.forEach((e, ei) => {
      const jokerCount = e.tiles.filter((t) => t.kind === JOKER).length;
      for (let k = 0; k < jokerCount; k++) {
        const natural = p.hand.find((t) => t.kind === e.kind && !used.has(t.id));
        if (!natural) return;
        const joker = e.tiles.find((t) => t.kind === JOKER)!;
        const swapped = [...p.hand.filter((t) => t.id !== natural.id), joker];
        if (better(evaluate(p.hand, shapes(p)), evaluate(swapped, shapes(p)))) return;
        used.add(natural.id);
        out.push({ owner: oi, exposure: ei, tileId: natural.id });
      }
    }),
  );
  return out;
}
