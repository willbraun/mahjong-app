import type { GameState } from './engine/game';
import { HUMAN } from './engine/game';
import { CARD } from './engine/card';

const SAVE_KEY = 'mahjong.save.v1';
const STATS_KEY = 'mahjong.stats.v1';
const SETTINGS_KEY = 'mahjong.settings.v1';
const UI_KEY = 'mahjong.ui.v1';

export interface Stats {
  gamesPlayed: number;
  wins: number;
  selfPicks: number;
  wallGames: number;
  totalPoints: number;
  bestHand: { pattern: string; value: number } | null;
  handsWon: Record<string, number>;
  lastRecordedGame: string | null;
}

export interface Settings {
  sound: boolean;
  animations: boolean;
  showSuggestions: boolean;
  botSpeed: 'slow' | 'normal' | 'fast';
}

export const DEFAULT_SETTINGS: Settings = { sound: true, animations: true, showSuggestions: true, botSpeed: 'normal' };

export const EMPTY_STATS: Stats = {
  gamesPlayed: 0,
  wins: 0,
  selfPicks: 0,
  wallGames: 0,
  totalPoints: 0,
  bestHand: null,
  handsWon: {},
  lastRecordedGame: null,
};

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage may be full or unavailable (private mode); the game still works without it.
  }
}

export function loadGame(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as GameState;
    return s.version === 1 ? s : null;
  } catch {
    return null;
  }
}

export const saveGame = (s: GameState) => write(SAVE_KEY, s);
export const clearSave = () => localStorage.removeItem(SAVE_KEY);
export const loadStats = () => read<Stats>(STATS_KEY, EMPTY_STATS);
export const saveStats = (s: Stats) => write(STATS_KEY, s);
export const loadSettings = () => read<Settings>(SETTINGS_KEY, DEFAULT_SETTINGS);
export const saveSettings = (s: Settings) => write(SETTINGS_KEY, s);

/** Per-game UI choices that live outside the engine state, so undo and resume leave them alone. */
export interface UiState {
  gameKey: string;
  handOrder: number[];
  targetHandId: string | null;
}

export const gameKeyOf = (g: GameState) => `${g.seed}-${g.gameNo}`;
export const emptyUi = (gameKey: string): UiState => ({ gameKey, handOrder: [], targetHandId: null });
export function loadUi(game: GameState | null): UiState {
  const key = game ? gameKeyOf(game) : '';
  const saved = read<UiState>(UI_KEY, emptyUi(key));
  return saved.gameKey === key ? saved : emptyUi(key);
}
export const saveUi = (u: UiState) => write(UI_KEY, u);

/** Records a finished game once (keyed by seed + game number so reloads don't double count). */
export function recordResult(stats: Stats, game: GameState, gameKey: string): Stats {
  if (!game.result || stats.lastRecordedGame === gameKey) return stats;
  const r = game.result;
  const next: Stats = { ...stats, handsWon: { ...stats.handsWon }, lastRecordedGame: gameKey };
  next.gamesPlayed += 1;
  next.totalPoints += r.payouts[HUMAN];
  if (r.kind === 'wall') next.wallGames += 1;
  if (r.kind === 'mahjong' && r.winner === HUMAN) {
    next.wins += 1;
    if (r.selfPick) next.selfPicks += 1;
    next.handsWon[r.handId!] = (next.handsWon[r.handId!] ?? 0) + 1;
    const hand = CARD.find((h) => h.id === r.handId);
    if (hand && (!next.bestHand || r.value! > next.bestHand.value)) next.bestHand = { pattern: hand.pattern, value: r.value! };
  }
  return next;
}
