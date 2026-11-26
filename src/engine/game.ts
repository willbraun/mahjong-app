import { CARD } from './card';
import { exposuresViable, findMahjong, type ExposureShape } from './matcher';
import { nextRandom, shuffle, type RngState } from './rng';
import { buildTileSet, JOKER, kindName, sortTiles, type Kind, type Tile } from './tiles';
import * as ai from './ai';

export interface Exposure {
  kind: Kind;
  tiles: Tile[];
}

export interface Player {
  name: string;
  isHuman: boolean;
  hand: Tile[];
  exposures: Exposure[];
  dead: boolean;
  deadReason?: string;
}

export type Direction = 'right' | 'across' | 'left';

export interface CharlestonStep {
  dir: Direction;
  blind: boolean;
}

export const FIRST_CHARLESTON: CharlestonStep[] = [
  { dir: 'right', blind: false },
  { dir: 'across', blind: false },
  { dir: 'left', blind: true },
];
export const SECOND_CHARLESTON: CharlestonStep[] = [
  { dir: 'left', blind: false },
  { dir: 'across', blind: false },
  { dir: 'right', blind: true },
];

export interface CharlestonState {
  stage: 'first' | 'vote' | 'second' | 'courtesy';
  index: number;
}

export type Claim = { type: 'mahjong' } | { type: 'expose'; size: number };
export type Decision = Claim | 'pass';

export interface Pending {
  tile: Tile;
  from: number;
  decisions: (Decision | null)[];
}

export interface GameResult {
  kind: 'mahjong' | 'wall';
  winner?: number;
  handId?: string;
  variantKey?: string;
  selfPick?: boolean;
  from?: number;
  jokerless?: boolean;
  value?: number;
  payouts: number[];
}

export interface LogEntry {
  id: number;
  text: string;
}

export interface GameState {
  version: 1;
  seed: number;
  gameNo: number;
  rng: RngState;
  dealer: number;
  wall: Tile[];
  players: Player[];
  discards: { tile: Tile; seat: number }[];
  phase: 'charleston' | 'play' | 'over';
  charleston: CharlestonState | null;
  turn: number;
  turnPhase: 'draw' | 'discard' | 'calling';
  pending: Pending | null;
  lastDrawnId: number | null;
  drewThisTurn: boolean;
  result: GameResult | null;
  log: LogEntry[];
  logSeq: number;
  scores: number[];
  undo: GameState | null;
}

export const HUMAN = 0;
export const BOT_NAMES = ['You', 'Rose', 'Lily', 'Iris'];
const DIR_OFFSET: Record<Direction, number> = { right: 1, across: 2, left: 3 };
const WIND_NAMES = ['East', 'South', 'West', 'North'];

export function possessive(name: string): string {
  return name === BOT_NAMES[HUMAN] ? 'your' : `${name}'s`;
}

export function seatWind(state: Pick<GameState, 'dealer'>, seat: number): string {
  return WIND_NAMES[(seat - state.dealer + 4) % 4];
}

function log(s: GameState, text: string) {
  s.logSeq += 1;
  s.log.push({ id: s.logSeq, text });
  if (s.log.length > 150) s.log.splice(0, s.log.length - 150);
}

export function exposureShapes(p: Player): ExposureShape[] {
  return p.exposures.map((e) => ({ kind: e.kind, size: e.tiles.length }));
}

export function newGame(seed: number, prev?: Pick<GameState, 'dealer' | 'gameNo' | 'scores'>): GameState {
  const rng: RngState = { s: seed | 0 };
  const dealer = prev ? (prev.dealer + 1) % 4 : HUMAN;
  const wall = shuffle(rng, buildTileSet());
  const players: Player[] = BOT_NAMES.map((name, i) => ({
    name,
    isHuman: i === HUMAN,
    hand: [],
    exposures: [],
    dead: false,
  }));
  for (let round = 0; round < 13; round++) for (let i = 0; i < 4; i++) players[(dealer + i) % 4].hand.push(wall.pop()!);
  players[dealer].hand.push(wall.pop()!);
  for (const p of players) p.hand = sortTiles(p.hand);
  const s: GameState = {
    version: 1,
    seed,
    gameNo: (prev?.gameNo ?? 0) + 1,
    rng,
    dealer,
    wall,
    players,
    discards: [],
    phase: 'charleston',
    charleston: { stage: 'first', index: 0 },
    turn: dealer,
    turnPhase: 'discard',
    pending: null,
    lastDrawnId: null,
    drewThisTurn: false,
    result: null,
    log: [],
    logSeq: 0,
    scores: prev?.scores ? [...prev.scores] : [0, 0, 0, 0],
    undo: null,
  };
  log(s, `Game ${s.gameNo}: ${players[dealer].name} ${dealer === HUMAN ? 'are' : 'is'} East (dealer). Charleston begins.`);
  return s;
}

// ---------- Charleston ----------

export function currentCharlestonStep(s: GameState): CharlestonStep | null {
  const c = s.charleston;
  if (!c) return null;
  if (c.stage === 'first') return FIRST_CHARLESTON[c.index];
  if (c.stage === 'second') return SECOND_CHARLESTON[c.index];
  return null;
}

function removeTiles(p: Player, ids: number[]): Tile[] {
  const out: Tile[] = [];
  for (const id of ids) {
    const idx = p.hand.findIndex((t) => t.id === id);
    if (idx < 0) throw new Error(`Tile ${id} not in ${p.name}'s hand`);
    out.push(p.hand.splice(idx, 1)[0]);
  }
  return out;
}

function validatePassIds(s: GameState, ids: number[], max: number, min: number) {
  const hand = s.players[HUMAN].hand;
  if (ids.length > max || ids.length < min) throw new Error(`Select ${min === max ? max : `${min}-${max}`} tiles`);
  if (new Set(ids).size !== ids.length) throw new Error('Duplicate tiles');
  for (const id of ids) {
    const t = hand.find((x) => x.id === id);
    if (!t) throw new Error('Tile not in hand');
    if (t.kind === JOKER) throw new Error('Jokers may not be passed');
  }
}

function doPass(s: GameState, step: CharlestonStep, humanIds: number[]) {
  const off = DIR_OFFSET[step.dir];
  const outgoing: Tile[][] = s.players.map((p, i) =>
    i === HUMAN ? removeTiles(p, humanIds) : removeTiles(p, ai.choosePass(p, 3).map((t) => t.id)),
  );
  // Blind pass: the human forwards unseen tiles from the incoming pass to make up 3.
  const blindCount = 3 - humanIds.length;
  if (blindCount > 0) {
    const fromSeat = (HUMAN - off + 4) % 4;
    const forwarded = outgoing[fromSeat].splice(0, blindCount);
    outgoing[HUMAN].push(...forwarded);
  }
  outgoing.forEach((tiles, i) => {
    const to = (i + off) % 4;
    s.players[to].hand = sortTiles([...s.players[to].hand, ...tiles]);
  });
  log(s, `Passed ${step.dir}${blindCount > 0 ? ` (blind ${blindCount})` : ''}.`);
}

function startPlay(s: GameState) {
  s.phase = 'play';
  s.charleston = null;
  s.turn = s.dealer;
  s.turnPhase = 'discard';
  s.drewThisTurn = true;
  log(s, `Charleston complete. ${s.players[s.dealer].name} ${s.dealer === HUMAN ? 'discard' : 'discards'} first.`);
}

export function charlestonPass(state: GameState, tileIds: number[]): GameState {
  const s = structuredClone(state);
  const c = s.charleston;
  if (s.phase !== 'charleston' || !c) throw new Error('Not in Charleston');
  if (c.stage === 'courtesy') {
    validatePassIds(s, tileIds, 3, 0);
    const across = (HUMAN + 2) % 4;
    const botOffer = Math.floor(nextRandom(s.rng) * 4);
    const n = Math.min(tileIds.length, botOffer);
    const mine = removeTiles(s.players[HUMAN], tileIds.slice(0, n));
    const theirs = removeTiles(s.players[across], ai.choosePass(s.players[across], n).map((t) => t.id));
    s.players[HUMAN].hand = sortTiles([...s.players[HUMAN].hand, ...theirs]);
    s.players[across].hand = sortTiles([...s.players[across].hand, ...mine]);
    const m = Math.min(Math.floor(nextRandom(s.rng) * 4), Math.floor(nextRandom(s.rng) * 4));
    const [a, b] = [1, 3].map((i) => removeTiles(s.players[i], ai.choosePass(s.players[i], m).map((t) => t.id)));
    s.players[1].hand = sortTiles([...s.players[1].hand, ...b]);
    s.players[3].hand = sortTiles([...s.players[3].hand, ...a]);
    log(s, `Courtesy pass: you offered ${tileIds.length}, ${s.players[across].name} offered ${botOffer}; exchanged ${n}.`);
    startPlay(s);
    return s;
  }
  const step = currentCharlestonStep(s);
  if (!step) throw new Error('No pass expected now');
  validatePassIds(s, tileIds, 3, step.blind ? 0 : 3);
  doPass(s, step, tileIds);
  c.index += 1;
  if (c.index >= 3) {
    if (c.stage === 'first') {
      c.stage = 'vote';
    } else {
      c.stage = 'courtesy';
    }
    c.index = 0;
  }
  return s;
}

export function charlestonVote(state: GameState, wantsSecond: boolean): GameState {
  const s = structuredClone(state);
  const c = s.charleston;
  if (!c || c.stage !== 'vote') throw new Error('No vote now');
  const stoppers = [1, 2, 3].filter(() => nextRandom(s.rng) < 0.25).map((i) => s.players[i].name);
  if (wantsSecond && stoppers.length === 0) {
    c.stage = 'second';
    log(s, 'Everyone agreed to a second Charleston.');
  } else {
    c.stage = 'courtesy';
    log(s, wantsSecond ? `${stoppers.join(' and ')} stopped the Charleston.` : 'You stopped the Charleston.');
  }
  c.index = 0;
  return s;
}

// ---------- Play ----------

export function humanCallOptions(s: GameState): { mahjong: boolean; exposures: { size: number; jokers: number; deadly: boolean }[] } {
  const none = { mahjong: false, exposures: [] };
  const p = s.players[HUMAN];
  const pend = s.pending;
  if (!pend || pend.from === HUMAN || p.dead || pend.tile.kind === JOKER) return none;
  const shapes = exposureShapes(p);
  const mahjong = !!findMahjong([...p.hand, pend.tile], shapes);
  const naturals = p.hand.filter((t) => t.kind === pend.tile.kind).length;
  const jokers = p.hand.filter((t) => t.kind === JOKER).length;
  const exposures: { size: number; jokers: number; deadly: boolean }[] = [];
  if (naturals >= 1) {
    for (const size of [3, 4, 5]) {
      if (naturals + jokers < size - 1) continue;
      // Only offer calls that use a natural pair or actually help, so stray jokers don't prompt on every discard.
      if (naturals < 2 && !ai.exposureHelps(p, pend.tile.kind, size)) continue;
      const usedJokers = Math.max(0, size - 1 - naturals);
      const deadly = !exposuresViable([...shapes, { kind: pend.tile.kind, size }]);
      exposures.push({ size, jokers: usedJokers, deadly });
    }
  }
  return { mahjong, exposures };
}

function startCalling(s: GameState, from: number, tile: Tile) {
  if (from !== HUMAN) s.undo = null;
  s.pending = {
    tile,
    from,
    decisions: s.players.map((p, i) => (i === from || p.dead || tile.kind === JOKER ? 'pass' : null)),
  };
  if (s.pending.decisions[HUMAN] === null) {
    const opts = humanCallOptions(s);
    if (!opts.mahjong && opts.exposures.length === 0) s.pending.decisions[HUMAN] = 'pass';
  }
  s.turnPhase = 'calling';
  s.lastDrawnId = null;
  log(s, `${s.players[from].name} discarded ${kindName(tile.kind)}.`);
}

function discardTile(s: GameState, seat: number, tileId: number) {
  const [tile] = removeTiles(s.players[seat], [tileId]);
  startCalling(s, seat, tile);
}

function finishMahjong(s: GameState, winner: number, selfPick: boolean, from?: number) {
  const p = s.players[winner];
  const v = findMahjong(p.hand, exposureShapes(p));
  if (!v) throw new Error('Not a valid Mahjong');
  const allTiles = [...p.hand, ...p.exposures.flatMap((e) => e.tiles)];
  const jokerless = !allTiles.some((t) => t.kind === JOKER) && v.hand.category !== 'Singles & Pairs';
  const value = v.hand.value * (jokerless ? 2 : 1);
  const payouts = [0, 0, 0, 0];
  for (let i = 0; i < 4; i++) {
    if (i === winner) continue;
    const pay = selfPick || i === from ? value * 2 : value;
    payouts[i] -= pay;
    payouts[winner] += pay;
  }
  s.phase = 'over';
  s.pending = null;
  s.result = { kind: 'mahjong', winner, handId: v.hand.id, variantKey: v.key, selfPick, from, jokerless, value, payouts };
  s.scores = s.scores.map((sc, i) => sc + payouts[i]);
  s.undo = null;
  log(
    s,
    `🀄 ${p.name} ${winner === HUMAN ? 'win' : 'wins'} with "${v.hand.pattern}"${selfPick ? ' (self-picked)' : ` on ${possessive(s.players[from!].name)} discard`}${jokerless ? ', jokerless!' : ''}`,
  );
}

function resolveCalls(s: GameState) {
  const pend = s.pending!;
  const order = [1, 2, 3].map((o) => (pend.from + o) % 4);
  const claims = order
    .map((seat) => ({ seat, d: pend.decisions[seat] }))
    .filter((c): c is { seat: number; d: Claim } => !!c.d && c.d !== 'pass');
  const mj = claims.find((c) => c.d.type === 'mahjong');
  const winner = mj ?? claims[0];
  if (!winner) {
    s.discards.push({ tile: pend.tile, seat: pend.from });
    s.pending = null;
    s.turn = (pend.from + 1) % 4;
    s.turnPhase = 'draw';
    return;
  }
  if (pend.from === HUMAN) s.undo = null;
  const p = s.players[winner.seat];
  const name = p.name;
  if (winner.d.type === 'mahjong') {
    p.hand.push(pend.tile);
    log(s, `${name} called ${kindName(pend.tile.kind)} for Mahjong!`);
    finishMahjong(s, winner.seat, false, pend.from);
    return;
  }
  const size = winner.d.size;
  const naturals = p.hand.filter((t) => t.kind === pend.tile.kind).slice(0, size - 1);
  const jokers = p.hand.filter((t) => t.kind === JOKER).slice(0, size - 1 - naturals.length);
  const used = [...naturals, ...jokers];
  if (used.length !== size - 1) throw new Error('Not enough tiles to call');
  removeTiles(p, used.map((t) => t.id));
  p.exposures.push({ kind: pend.tile.kind, tiles: [pend.tile, ...used] });
  const label = size === 3 ? 'pung' : size === 4 ? 'kong' : 'quint';
  log(s, `${name} called ${kindName(pend.tile.kind)} and exposed a ${label}.`);
  s.pending = null;
  s.turn = winner.seat;
  s.turnPhase = 'discard';
  s.drewThisTurn = false;
  if (!exposuresViable(exposureShapes(p))) {
    p.dead = true;
    p.deadReason = 'Exposures do not match any hand on the card.';
    log(s, `☠️ ${name}'s hand is dead — exposures don't match any hand on the card.`);
  }
}

/** Whether the engine is waiting on an automatic (bot/timer) step rather than human input. */
export function needsAuto(s: GameState): boolean {
  if (s.phase !== 'play') return false;
  if (s.turnPhase === 'draw') return true;
  if (s.turnPhase === 'discard') return s.turn !== HUMAN || s.players[HUMAN].dead;
  if (s.turnPhase === 'calling') return s.pending!.decisions[HUMAN] !== null;
  return false;
}

export function autoStep(state: GameState): GameState {
  const s = structuredClone(state);
  if (!needsAuto(s)) return state;
  const p = s.players[s.turn];
  if (s.turnPhase === 'draw') {
    const tile = s.wall.pop();
    if (!tile) {
      s.phase = 'over';
      s.result = { kind: 'wall', payouts: [0, 0, 0, 0] };
      s.undo = null;
      log(s, 'The wall is empty — wall game. No one wins.');
      return s;
    }
    if (s.turn === HUMAN) s.undo = null;
    p.hand = sortTiles([...p.hand, tile]);
    s.lastDrawnId = tile.id;
    s.drewThisTurn = true;
    s.turnPhase = 'discard';
    return s;
  }
  if (s.turnPhase === 'discard') {
    if (p.dead) {
      const tile = p.hand.find((t) => t.id === s.lastDrawnId) ?? p.hand[p.hand.length - 1];
      discardTile(s, s.turn, tile.id);
      return s;
    }
    for (const swap of ai.chooseJokerSwaps(s, s.turn)) applyJokerSwap(s, s.turn, swap.owner, swap.exposure, swap.tileId);
    if (findMahjong(p.hand, exposureShapes(p))) {
      finishMahjong(s, s.turn, s.drewThisTurn);
      return s;
    }
    discardTile(s, s.turn, ai.chooseDiscard(p).id);
    return s;
  }
  // calling
  const pend = s.pending!;
  pend.decisions = pend.decisions.map((d, i) => d ?? ai.decideCall(s.players[i], pend.tile));
  resolveCalls(s);
  return s;
}

export function humanDiscard(state: GameState, tileId: number): GameState {
  if (state.phase !== 'play' || state.turn !== HUMAN || state.turnPhase !== 'discard') throw new Error('Not your turn to discard');
  const s = structuredClone(state);
  s.undo = { ...structuredClone(state), undo: null };
  discardTile(s, HUMAN, tileId);
  return s;
}

export function humanCall(state: GameState, decision: Decision): GameState {
  const s = structuredClone(state);
  const pend = s.pending;
  if (!pend || s.turnPhase !== 'calling' || pend.decisions[HUMAN] !== null) throw new Error('No call pending');
  if (decision !== 'pass') {
    const opts = humanCallOptions(s);
    if (decision.type === 'mahjong' && !opts.mahjong) throw new Error('That tile does not complete your hand');
    if (decision.type === 'expose' && !opts.exposures.some((o) => o.size === decision.size)) throw new Error('Cannot call that');
  }
  pend.decisions[HUMAN] = decision;
  return s;
}

export function humanMahjong(state: GameState): GameState {
  const s = structuredClone(state);
  const p = s.players[HUMAN];
  if (s.phase !== 'play' || s.turn !== HUMAN || s.turnPhase !== 'discard' || p.dead) throw new Error('Cannot declare now');
  if (!findMahjong(p.hand, exposureShapes(p))) throw new Error('Not a complete hand');
  finishMahjong(s, HUMAN, s.drewThisTurn);
  return s;
}

export function canHumanMahjong(s: GameState): boolean {
  const p = s.players[HUMAN];
  return s.phase === 'play' && s.turn === HUMAN && s.turnPhase === 'discard' && !p.dead && !!findMahjong(p.hand, exposureShapes(p));
}

export interface JokerSwapOption {
  owner: number;
  exposure: number;
  tileId: number;
  kind: Kind;
}

export function jokerSwapOptions(s: GameState, seat: number): JokerSwapOption[] {
  const p = s.players[seat];
  if (s.phase !== 'play' || s.turn !== seat || s.turnPhase !== 'discard' || p.dead) return [];
  const out: JokerSwapOption[] = [];
  s.players.forEach((owner, oi) =>
    owner.exposures.forEach((e, ei) => {
      if (!e.tiles.some((t) => t.kind === JOKER)) return;
      const natural = p.hand.find((t) => t.kind === e.kind);
      if (natural) out.push({ owner: oi, exposure: ei, tileId: natural.id, kind: e.kind });
    }),
  );
  return out;
}

function applyJokerSwap(s: GameState, seat: number, owner: number, exposureIdx: number, tileId: number) {
  const p = s.players[seat];
  const e = s.players[owner].exposures[exposureIdx];
  const tile = p.hand.find((t) => t.id === tileId);
  const ji = e?.tiles.findIndex((t) => t.kind === JOKER) ?? -1;
  if (!e || !tile || tile.kind !== e.kind || ji < 0) throw new Error('Invalid joker exchange');
  const joker = e.tiles[ji];
  e.tiles[ji] = tile;
  p.hand = sortTiles([...p.hand.filter((t) => t.id !== tileId), joker]);
  log(s, `${p.name} exchanged ${kindName(tile.kind)} for a joker from ${owner === seat ? (seat === HUMAN ? 'your own' : 'their own') : possessive(s.players[owner].name)} exposure.`);
}

export function humanJokerSwap(state: GameState, owner: number, exposure: number, tileId: number): GameState {
  if (!jokerSwapOptions(state, HUMAN).some((o) => o.owner === owner && o.exposure === exposure && o.tileId === tileId)) {
    throw new Error('Invalid joker exchange');
  }
  const s = structuredClone(state);
  applyJokerSwap(s, HUMAN, owner, exposure, tileId);
  return s;
}

export function humanUndo(state: GameState): GameState {
  if (!state.undo) throw new Error('Nothing to undo');
  const s = structuredClone(state.undo);
  log(s, 'You took back your discard.');
  return s;
}

export function handByIdOrThrow(id: string) {
  const h = CARD.find((x) => x.id === id);
  if (!h) throw new Error(`Unknown hand ${id}`);
  return h;
}
