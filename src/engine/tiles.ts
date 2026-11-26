export type Suit = 'B' | 'C' | 'D';
export const SUITS: Suit[] = ['B', 'C', 'D'];

/**
 * Tile kinds:
 *  - Suited: "B1".."B9" (bams), "C1".."C9" (craks), "D1".."D9" (dots)
 *  - Winds: "N", "E", "W", "S"
 *  - Dragons: "GD" (green, bams), "RD" (red, craks), "WD" (white/soap, dots)
 *  - "F" flower, "J" joker
 */
export type Kind = string;

export interface Tile {
  id: number;
  kind: Kind;
}

export const WINDS: Kind[] = ['N', 'E', 'W', 'S'];
export const DRAGONS: Kind[] = ['GD', 'RD', 'WD'];
export const JOKER: Kind = 'J';
export const FLOWER: Kind = 'F';

export const DRAGON_OF_SUIT: Record<Suit, Kind> = { B: 'GD', C: 'RD', D: 'WD' };

export function suitedKind(suit: Suit, n: number): Kind {
  return `${suit}${n}`;
}

export function isSuited(kind: Kind): boolean {
  return kind.length === 2 && (kind[0] === 'B' || kind[0] === 'C' || kind[0] === 'D') && /\d/.test(kind[1]);
}

export function buildTileSet(): Tile[] {
  const kinds: Kind[] = [];
  for (const s of SUITS) for (let n = 1; n <= 9; n++) for (let i = 0; i < 4; i++) kinds.push(suitedKind(s, n));
  for (const w of WINDS) for (let i = 0; i < 4; i++) kinds.push(w);
  for (const d of DRAGONS) for (let i = 0; i < 4; i++) kinds.push(d);
  for (let i = 0; i < 8; i++) kinds.push(FLOWER);
  for (let i = 0; i < 8; i++) kinds.push(JOKER);
  return kinds.map((kind, id) => ({ id, kind }));
}

const KIND_ORDER: Kind[] = (() => {
  const order: Kind[] = [];
  for (const s of SUITS) for (let n = 1; n <= 9; n++) order.push(suitedKind(s, n));
  order.push(...WINDS, ...DRAGONS, FLOWER, JOKER);
  return order;
})();
const KIND_RANK = new Map(KIND_ORDER.map((k, i) => [k, i]));

export function kindRank(kind: Kind): number {
  return KIND_RANK.get(kind) ?? 999;
}

export function sortTiles(tiles: Tile[]): Tile[] {
  return [...tiles].sort((a, b) => kindRank(a.kind) - kindRank(b.kind) || a.id - b.id);
}

const SUIT_NAMES: Record<Suit, string> = { B: 'Bam', C: 'Crak', D: 'Dot' };
const HONOR_NAMES: Record<string, string> = {
  N: 'North',
  E: 'East',
  W: 'West',
  S: 'South',
  GD: 'Green Dragon',
  RD: 'Red Dragon',
  WD: 'Soap (White Dragon)',
  F: 'Flower',
  J: 'Joker',
};

export function kindName(kind: Kind): string {
  if (isSuited(kind)) return `${kind[1]} ${SUIT_NAMES[kind[0] as Suit]}`;
  return HONOR_NAMES[kind] ?? kind;
}

export function countKinds(tiles: Tile[]): Map<Kind, number> {
  const m = new Map<Kind, number>();
  for (const t of tiles) m.set(t.kind, (m.get(t.kind) ?? 0) + 1);
  return m;
}
