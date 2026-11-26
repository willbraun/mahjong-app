import { DRAGON_OF_SUIT, SUITS, suitedKind, type Kind, type Suit } from './tiles';

/**
 * Card pattern DSL (NMJL-style):
 *  - Tokens are separated by spaces. A token may end with a suit variable `a`, `b` or `c`.
 *    Different suit variables in one hand always mean different suits.
 *  - Runs of the same character inside a token form one group (e.g. "2222a" is a kong of 2s).
 *  - Characters: 1-9 numbers (need a suit), 0 = Soap (white dragon), D = dragon matching the
 *    token's suit, F = flower, N/E/W/S = winds.
 *  - `shift` lets numbers slide (e.g. consecutive runs or "any like number"), `step` sets the increment.
 */
export type SuitVar = 'a' | 'b' | 'c';

export interface HandDef {
  id: string;
  category: string;
  pattern: string;
  value: number;
  concealed: boolean;
  shift?: number;
  step?: number;
  note?: string;
}

export interface PatternToken {
  text: string;
  suitVar?: SuitVar;
}

export interface PatternGroup {
  char: string;
  count: number;
  suitVar?: SuitVar;
}

export interface Group {
  kind: Kind;
  count: number;
}

export interface Variant {
  hand: HandDef;
  groups: Group[];
  /** Per-kind requirement: tiles that may not be jokers (singles/pairs) and tiles that may be jokers. */
  need: Map<Kind, { strict: number; jokerable: number }>;
  key: string;
}

export const CATEGORIES = [
  '2026',
  '2468',
  'Like Numbers',
  'Addition',
  'Quints',
  'Consecutive Run',
  '13579',
  'Winds & Dragons',
  '369',
  'Singles & Pairs',
] as const;

/** An original practice card written in the style of the annual NMJL card. */
export const CARD: HandDef[] = [
  // 2026
  { id: 'y1', category: '2026', pattern: 'FFF 2026a 222b 2222b', value: 25, concealed: false },
  { id: 'y2', category: '2026', pattern: '222a 0000 222b 6666c', value: 25, concealed: false },
  { id: 'y3', category: '2026', pattern: 'FF 2026a 2026b 2026c', value: 30, concealed: true },
  { id: 'y4', category: '2026', pattern: 'NN EEE 2026a WWW SS', value: 30, concealed: false },
  { id: 'y5', category: '2026', pattern: '2222a 0000 2222b 66a', value: 25, concealed: false },
  // 2468
  { id: 'e1', category: '2468', pattern: '222a 4444a 666a 8888a', value: 25, concealed: false },
  { id: 'e2', category: '2468', pattern: 'FF 2222a 44a 66a 8888a', value: 25, concealed: false },
  { id: 'e3', category: '2468', pattern: '22a 44a 666b 888b DDDDc', value: 25, concealed: false },
  { id: 'e4', category: '2468', pattern: 'FFFF 2222a 44b 6666c', value: 25, concealed: false },
  { id: 'e5', category: '2468', pattern: 'FF 222a 44a 666b 88b 22c', value: 30, concealed: false },
  // Like numbers
  { id: 'l1', category: 'Like Numbers', pattern: 'FF 1111a 1111b 1111c', value: 25, concealed: false, shift: 8, note: 'Any like number' },
  { id: 'l2', category: 'Like Numbers', pattern: 'FFFF 1111a 11b 1111c', value: 25, concealed: false, shift: 8, note: 'Any like number' },
  { id: 'l3', category: 'Like Numbers', pattern: '11a DDDa 11b DDDb 1111c', value: 30, concealed: false, shift: 8, note: 'Any like number, matching dragons' },
  // Addition
  { id: 'a1', category: 'Addition', pattern: 'FF 1111a 6666a 7777a', value: 25, concealed: false, note: '1 + 6 = 7' },
  { id: 'a2', category: 'Addition', pattern: 'FF 2222a 5555b 7777c', value: 25, concealed: false, note: '2 + 5 = 7' },
  { id: 'a3', category: 'Addition', pattern: 'FF 4444a 5555b 9999c', value: 25, concealed: false, note: '4 + 5 = 9' },
  // Quints
  { id: 'q1', category: 'Quints', pattern: 'FF 11111a 2222a 333a', value: 40, concealed: false, shift: 6, note: 'Any 3 consecutive numbers' },
  { id: 'q2', category: 'Quints', pattern: 'FFFF 11111a 11111b', value: 40, concealed: false, shift: 8, note: 'Any like number' },
  { id: 'q3', category: 'Quints', pattern: '22222a 0000 66666a', value: 45, concealed: false },
  // Consecutive run
  { id: 'c1', category: 'Consecutive Run', pattern: '11a 222a 3333a 444a 55a', value: 25, concealed: false, shift: 4, note: 'Any 5 consecutive numbers' },
  { id: 'c2', category: 'Consecutive Run', pattern: '111a 2222a 333b 4444b', value: 25, concealed: false, shift: 5, note: 'Any 4 consecutive numbers' },
  { id: 'c3', category: 'Consecutive Run', pattern: 'FF 1111a 2222b 3333c', value: 25, concealed: false, shift: 6, note: 'Any 3 consecutive numbers' },
  { id: 'c4', category: 'Consecutive Run', pattern: '112233a 4444a 5555a', value: 30, concealed: false, shift: 4, note: 'Any 5 consecutive numbers' },
  { id: 'c5', category: 'Consecutive Run', pattern: '11a 22a 333b 444b DDDDc', value: 25, concealed: false, shift: 7, note: 'Any 2 consecutive numbers' },
  // 13579
  { id: 'o1', category: '13579', pattern: '11a 333a 5555a 777a 99a', value: 25, concealed: false },
  { id: 'o2', category: '13579', pattern: '111a 3333a 333b 5555b', value: 25, concealed: false, shift: 4, step: 2, note: '1-3-5, 3-5-7 or 5-7-9' },
  { id: 'o3', category: '13579', pattern: 'FF 1111a 5555b 9999c', value: 25, concealed: false },
  { id: 'o4', category: '13579', pattern: '11a 33a 555a 77b 99b DDDc', value: 30, concealed: false },
  { id: 'o5', category: '13579', pattern: 'FF 1111a 9999a DDDDa', value: 25, concealed: false },
  // Winds & dragons
  { id: 'w1', category: 'Winds & Dragons', pattern: 'NNNN EEE WWW SSSS', value: 25, concealed: false },
  { id: 'w2', category: 'Winds & Dragons', pattern: 'FF NNN EEE WWW SSS', value: 25, concealed: false },
  { id: 'w3', category: 'Winds & Dragons', pattern: 'NN EEE WWW SS DDDDa', value: 30, concealed: false, note: 'Any dragon' },
  { id: 'w4', category: 'Winds & Dragons', pattern: 'FFFF DDDDa DDDb DDDc', value: 25, concealed: false },
  { id: 'w5', category: 'Winds & Dragons', pattern: 'NNNN 1a 11b 111c SSSS', value: 30, concealed: false, shift: 8, note: 'Any like number' },
  { id: 'w6', category: 'Winds & Dragons', pattern: 'FF DDDa DDDb NNN SSS', value: 25, concealed: false },
  // 369
  { id: 't1', category: '369', pattern: '333a 666a 9999a DDDDa', value: 25, concealed: false, note: 'Matching dragon' },
  { id: 't2', category: '369', pattern: 'FF 3333a 6666b 9999c', value: 25, concealed: false },
  { id: 't3', category: '369', pattern: '33a 666a 99a 3333b 666b', value: 30, concealed: false },
  { id: 't4', category: '369', pattern: 'FFFF 333a 666b 9999c', value: 25, concealed: false },
  // Singles & pairs
  { id: 's1', category: 'Singles & Pairs', pattern: 'NN EE WW SS 11a 11b 11c', value: 50, concealed: true, shift: 8, note: 'Any like number' },
  { id: 's2', category: 'Singles & Pairs', pattern: '11a 22a 33a 44a 55a 66a 77a', value: 50, concealed: true, shift: 2, note: 'Any 7 consecutive numbers' },
  { id: 's3', category: 'Singles & Pairs', pattern: 'FF 2468a 2468b 22c 44c', value: 50, concealed: true },
  { id: 's4', category: 'Singles & Pairs', pattern: '11a 33a 55a 77a 99a NN SS', value: 50, concealed: true },
  { id: 's5', category: 'Singles & Pairs', pattern: 'FF 336699a 336699b', value: 50, concealed: true },
];

export function parsePattern(pattern: string): PatternToken[] {
  return pattern
    .trim()
    .split(/\s+/)
    .map((raw) => {
      const m = /^([0-9FNEWSD]+)([abc])?$/.exec(raw);
      if (!m) throw new Error(`Bad pattern token "${raw}"`);
      return { text: m[1], suitVar: m[2] as SuitVar | undefined };
    });
}

export function patternGroups(tokens: PatternToken[]): PatternGroup[] {
  const groups: PatternGroup[] = [];
  for (const tok of tokens) {
    let i = 0;
    while (i < tok.text.length) {
      let j = i;
      while (j < tok.text.length && tok.text[j] === tok.text[i]) j++;
      groups.push({ char: tok.text[i], count: j - i, suitVar: tok.suitVar });
      i = j;
    }
  }
  return groups;
}

function permutations<T>(items: T[], k: number): T[][] {
  if (k === 0) return [[]];
  const out: T[][] = [];
  items.forEach((item, i) => {
    const rest = items.filter((_, j) => j !== i);
    for (const p of permutations(rest, k - 1)) out.push([item, ...p]);
  });
  return out;
}

export function charToKind(char: string, suit: Suit | undefined, shift: number): Kind {
  if (char >= '1' && char <= '9') {
    if (!suit) throw new Error(`Number ${char} needs a suit`);
    return suitedKind(suit, Number(char) + shift);
  }
  if (char === '0') return 'WD';
  if (char === 'D') {
    if (!suit) throw new Error('Dragon D needs a suit');
    return DRAGON_OF_SUIT[suit];
  }
  return char;
}

export function expandHand(hand: HandDef): Variant[] {
  const groups = patternGroups(parsePattern(hand.pattern));
  const vars = [...new Set(groups.map((g) => g.suitVar).filter((v): v is SuitVar => !!v))].sort();
  const maxDigit = Math.max(0, ...groups.filter((g) => g.char >= '1' && g.char <= '9').map((g) => Number(g.char)));
  const step = hand.step ?? 1;
  const shifts: number[] = [];
  for (let s = 0; s <= (hand.shift ?? 0); s += step) if (maxDigit + s <= 9) shifts.push(s);

  const seen = new Set<string>();
  const variants: Variant[] = [];
  for (const perm of permutations(SUITS, vars.length)) {
    const suitOf = new Map(vars.map((v, i) => [v, perm[i]]));
    for (const shift of shifts) {
      const concrete: Group[] = groups.map((g) => ({
        kind: charToKind(g.char, g.suitVar ? suitOf.get(g.suitVar) : undefined, shift),
        count: g.count,
      }));
      const key = concrete
        .map((g) => `${g.kind}x${g.count}`)
        .sort()
        .join(',');
      if (seen.has(key)) continue;
      seen.add(key);
      const need = new Map<Kind, { strict: number; jokerable: number }>();
      for (const g of concrete) {
        const n = need.get(g.kind) ?? { strict: 0, jokerable: 0 };
        if (g.count >= 3) n.jokerable += g.count;
        else n.strict += g.count;
        need.set(g.kind, n);
      }
      variants.push({ hand, groups: concrete, need, key: `${hand.id}:${key}` });
    }
  }
  return variants;
}

export const ALL_VARIANTS: Variant[] = CARD.flatMap(expandHand);

export function handTileCount(hand: HandDef): number {
  return patternGroups(parsePattern(hand.pattern)).reduce((n, g) => n + g.count, 0);
}
