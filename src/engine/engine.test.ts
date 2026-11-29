import { describe, expect, it } from 'vitest';
import { ALL_VARIANTS, CARD, expandHand, handTileCount } from './card';
import { evaluateHand, exposuresViable, findMahjong, rankHands } from './matcher';
import { buildTileSet, type Tile } from './tiles';
import * as ai from './ai';
import {
  autoStep,
  charlestonPass,
  charlestonVote,
  currentCharlestonStep,
  HUMAN,
  humanCall,
  humanCallOptions,
  humanDiscard,
  humanJokerSwap,
  humanMahjong,
  humanUndo,
  jokerSwapOptions,
  needsAuto,
  newGame,
  canHumanMahjong,
  type GameState,
} from './game';

let nextId = 1000;
const tiles = (...kinds: string[]): Tile[] => kinds.map((kind) => ({ id: nextId++, kind }));
const rep = (kind: string, n: number) => Array.from({ length: n }, () => kind);

describe('card', () => {
  it('every hand is 14 tiles and expands to at least one variant', () => {
    for (const h of CARD) {
      expect(handTileCount(h), h.id).toBe(14);
      expect(expandHand(h).length, h.id).toBeGreaterThan(0);
    }
  });

  it('evaluates a chosen hand even when exposures rule it out', () => {
    const hand = CARD.find((h) => !h.concealed)!;
    const ok = evaluateHand(hand.id, tiles('B1', 'B2'), []);
    expect(ok!.reachable).toBe(true);
    const blocked = evaluateHand(hand.id, tiles('B1', 'B2'), [{ kind: 'F', size: 5 }]);
    expect(blocked!.reachable).toBe(false);
    expect(blocked!.progress.length).toBeGreaterThan(0);
    expect(evaluateHand('nope', [], [])).toBeNull();
  });

  it('expands suit permutations and number shifts', () => {
    const like = expandHand(CARD.find((h) => h.id === 'l1')!);
    expect(like).toHaveLength(9); // 1s..9s, suits are symmetric
    const run = expandHand(CARD.find((h) => h.id === 'c2')!);
    expect(run).toHaveLength(6 * 6); // 6 suit pairs x shifts 0..5
  });

  it('tile set has 152 tiles', () => {
    expect(buildTileSet()).toHaveLength(152);
  });
});

describe('matcher', () => {
  it('recognises a natural mahjong and one using jokers in pungs/kongs', () => {
    // 222a 4444a 666a 8888a in bams
    const natural = tiles(...rep('B2', 3), ...rep('B4', 4), ...rep('B6', 3), ...rep('B8', 4));
    expect(findMahjong(natural, [])?.hand.id).toBe('e1');
    const withJokers = tiles(...rep('B2', 2), 'J', ...rep('B4', 3), 'J', ...rep('B6', 3), ...rep('B8', 4));
    expect(findMahjong(withJokers, [])?.hand.id).toBe('e1');
  });

  it('does not allow jokers in pairs or singles', () => {
    // FF 2222a 44a 66a 8888a with a joker in the 44 pair
    const bad = tiles('F', 'F', ...rep('C2', 4), 'C4', 'J', 'C6', 'C6', ...rep('C8', 4));
    expect(findMahjong(bad, [])).toBeNull();
    const good = tiles('F', 'F', ...rep('C2', 3), 'J', 'C4', 'C4', 'C6', 'C6', ...rep('C8', 4));
    expect(findMahjong(good, [])?.hand.id).toBe('e2');
  });

  it('accounts for exposures and rejects concealed hands with exposures', () => {
    const concealed = tiles('F', 'F', ...rep('C2', 4), 'C4', 'C4', 'C6', 'C6');
    expect(findMahjong(concealed, [{ kind: 'C8', size: 4 }])?.hand.id).toBe('e2');
    expect(exposuresViable([{ kind: 'C8', size: 4 }])).toBe(true);
    expect(exposuresViable([{ kind: 'N', size: 5 }])).toBe(false);
    const sp = rankHands(tiles('N', 'N'), [{ kind: 'B1', size: 3 }]).map((r) => r.variant.hand.id);
    expect(sp.some((id) => id.startsWith('s'))).toBe(false);
  });

  it('ranks the closest hand first', () => {
    const hand = tiles(...rep('B2', 3), ...rep('B4', 4), ...rep('B6', 3), ...rep('B8', 2), 'N');
    const [top] = rankHands(hand, []);
    expect(top.variant.hand.id).toBe('e1');
    expect(top.distance).toBe(2);
  });

  it('has many variants', () => {
    expect(ALL_VARIANTS.length).toBeGreaterThan(100);
  });
});

function playHumanTurnSimply(s: GameState): GameState {
  if (s.phase === 'charleston') {
    if (s.charleston!.stage === 'vote') return charlestonVote(s, true);
    const pass = ai.choosePass(s.players[HUMAN], 3).map((t) => t.id);
    if (s.charleston!.stage === 'courtesy') return charlestonPass(s, pass.slice(0, 2));
    if (currentCharlestonStep(s)?.blind) return charlestonPass(s, pass.slice(0, 1));
    return charlestonPass(s, pass);
  }
  if (s.turnPhase === 'calling') return humanCall(s, humanCallOptions(s).mahjong ? { type: 'mahjong' } : 'pass');
  if (canHumanMahjong(s)) return humanMahjong(s);
  return humanDiscard(s, ai.chooseDiscard(s.players[HUMAN]).id);
}

function totalTiles(s: GameState): number {
  return (
    s.wall.length +
    s.discards.length +
    (s.pending ? 1 : 0) +
    s.players.reduce((n, p) => n + p.hand.length + p.exposures.reduce((m, e) => m + e.tiles.length, 0), 0)
  );
}

describe('game', () => {
  it('deals 14 to East and 13 to others', () => {
    const s = newGame(1);
    expect(s.players.map((p) => p.hand.length)).toEqual([14, 13, 13, 13]);
    expect(totalTiles(s)).toBe(152);
  });

  it('refuses to pass jokers', () => {
    let s = newGame(3);
    const j = { id: 9999, kind: 'J' };
    s = { ...s, players: s.players.map((p, i) => (i === 0 ? { ...p, hand: [...p.hand.slice(0, 13), j] } : p)) };
    expect(() => charlestonPass(s, [9999, s.players[0].hand[0].id, s.players[0].hand[1].id])).toThrow(/Jokers/);
  });

  it('plays complete games to the end without losing tiles', () => {
    let wins = 0;
    let walls = 0;
    for (let seed = 1; seed <= 25; seed++) {
      let s = newGame(seed);
      for (let steps = 0; steps < 2000 && s.phase !== 'over'; steps++) {
        s = needsAuto(s) ? autoStep(s) : playHumanTurnSimply(s);
        expect(totalTiles(s)).toBe(152);
        if (s.phase === 'play' && s.turnPhase !== 'calling') {
          for (const [i, p] of s.players.entries()) {
            const n = p.hand.length + p.exposures.reduce((m, e) => m + e.tiles.length, 0);
            expect(n).toBe(i === s.turn && s.turnPhase === 'discard' ? 14 : 13);
          }
        }
      }
      expect(s.phase).toBe('over');
      if (s.result!.kind === 'mahjong') wins++;
      else walls++;
      expect(s.result!.payouts.reduce((a, b) => a + b, 0)).toBe(0);
    }
    expect(wins + walls).toBe(25);
    expect(wins).toBeGreaterThan(0);
  });

  it('scores self-pick double from everyone and discarder double otherwise', () => {
    let s = newGame(5);
    // Fast-forward through the Charleston.
    while (s.phase === 'charleston') s = playHumanTurnSimply(s);
    const hand = tiles(...rep('B2', 3), ...rep('B4', 4), ...rep('B6', 3), ...rep('B8', 3), 'J');
    s.players[HUMAN].hand = hand;
    s.turn = HUMAN;
    s.turnPhase = 'discard';
    s.drewThisTurn = true;
    const won = humanMahjong(s);
    expect(won.result!.payouts).toEqual([150, -50, -50, -50]);

    // Same hand but jokerless, won off seat 2's discard.
    const t = { id: 5555, kind: 'B8' };
    const s2 = structuredClone(s);
    s2.players[HUMAN].hand = tiles(...rep('B2', 3), ...rep('B4', 4), ...rep('B6', 3), ...rep('B8', 3));
    s2.turn = 2;
    s2.turnPhase = 'calling';
    s2.pending = { tile: t, from: 2, decisions: [null, 'pass', 'pass', 'pass'] };
    const called = autoStep(humanCall(s2, { type: 'mahjong' }));
    expect(called.result!.jokerless).toBe(true);
    expect(called.result!.payouts).toEqual([200, -50, -100, -50]);
  });

  it('kills a hand whose exposure fits nothing, and supports joker swaps and undo', () => {
    let s = newGame(7);
    while (s.phase === 'charleston') s = playHumanTurnSimply(s);
    s = structuredClone(s);
    // Human holds 4 Norths and a joker; seat 1 discards a North -> quint of Norths is not on the card.
    s.players[HUMAN].hand = tiles(...rep('N', 4), 'J', ...rep('B1', 3), ...rep('C5', 3), 'D9', 'D8');
    s.turn = 1;
    s.turnPhase = 'calling';
    s.pending = { tile: { id: 7777, kind: 'N' }, from: 1, decisions: [null, 'pass', 'pass', 'pass'] };
    const quint = humanCallOptions(s).exposures.find((o) => o.size === 5)!;
    expect(quint.deadly).toBe(true);
    s = autoStep(humanCall(s, { type: 'expose', size: 5 }));
    expect(s.players[HUMAN].dead).toBe(true);
    expect(needsAuto(s)).toBe(true); // dead hands auto-discard

    // Joker swap: give seat 2 an exposure with a joker, human holds the natural tile.
    let g = newGame(8);
    while (g.phase === 'charleston') g = playHumanTurnSimply(g);
    g = structuredClone(g);
    g.players[2].exposures = [{ kind: 'D3', tiles: tiles('D3', 'D3', 'J') }];
    g.players[HUMAN].hand = [...tiles('D3'), ...g.players[HUMAN].hand.slice(1)];
    g.turn = HUMAN;
    g.turnPhase = 'discard';
    const opt = jokerSwapOptions(g, HUMAN)[0];
    const swapped = humanJokerSwap(g, opt.owner, opt.exposure, opt.tileId);
    expect(swapped.players[2].exposures[0].tiles.map((t) => t.kind)).toEqual(['D3', 'D3', 'D3']);
    expect(swapped.players[HUMAN].hand.some((t) => t.kind === 'J')).toBe(true);

    const discarded = humanDiscard(swapped, swapped.players[HUMAN].hand[0].id);
    expect(discarded.undo).not.toBeNull();
    const undone = humanUndo(discarded);
    expect(undone.players[HUMAN].hand).toHaveLength(14);
    expect(undone.turnPhase).toBe('discard');
  });

  it('lets the human call any discard they hold a matching tile for, even when the AI would pass', () => {
    let s = newGame(11);
    while (s.phase === 'charleston') s = playHumanTurnSimply(s);
    s = structuredClone(s);
    s.players[HUMAN].hand = tiles('B1', 'J', 'C2', 'C4', 'C6', 'C8', 'D1', 'D3', 'D5', 'D7', 'D9', 'E', 'W');
    s.turn = 1;
    s.turnPhase = 'calling';
    s.pending = { tile: { id: 8888, kind: 'B1' }, from: 1, decisions: [null, 'pass', 'pass', 'pass'] };
    const sizes = humanCallOptions(s).exposures.map((o) => o.size);
    expect(sizes).toEqual([3]);
    expect(humanCallOptions(s).exposures[0].jokers).toBe(1);

    // No matching tile: nothing to call, and a joker discard is never callable.
    s.pending = { tile: { id: 8889, kind: 'S' }, from: 1, decisions: [null, 'pass', 'pass', 'pass'] };
    expect(humanCallOptions(s).exposures).toEqual([]);
    s.pending = { tile: { id: 8890, kind: 'J' }, from: 1, decisions: [null, 'pass', 'pass', 'pass'] };
    expect(humanCallOptions(s).exposures).toEqual([]);

    // A single natural with no jokers cannot call.
    s.players[HUMAN].hand = s.players[HUMAN].hand.filter((t) => t.kind !== 'J');
    s.pending = { tile: { id: 8891, kind: 'B1' }, from: 1, decisions: [null, 'pass', 'pass', 'pass'] };
    expect(humanCallOptions(s).exposures).toEqual([]);
  });

  it('waits for the human to decide on every non-joker discard, even with nothing to call', () => {
    let s = newGame(11);
    while (s.phase === 'charleston') s = playHumanTurnSimply(s);
    s = structuredClone(s);
    s.players[HUMAN].hand = tiles('C2', 'C4', 'C6', 'C8', 'D1', 'D3', 'D5', 'D7', 'D9', 'E', 'W', 'N', 'S');
    s.turn = 1;
    s.turnPhase = 'discard';
    s.players[1].hand = tiles('B1', 'C2', 'C4', 'C6', 'C8', 'D1', 'D3', 'D5', 'D7', 'D9', 'E', 'W', 'N', 'S');
    s.players[1].exposures = [];
    const after = autoStep(s);
    expect(after.turnPhase).toBe('calling');
    expect(after.pending!.decisions[HUMAN]).toBeNull();
    expect(needsAuto(after)).toBe(false);
  });
});
