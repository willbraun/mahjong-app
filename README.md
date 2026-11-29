# American Mahjong (single player)

A browser game of American Mahjong against three computer opponents, built with React, TypeScript and Vite.

## Features

- Full 152-tile set with jokers and flowers, and East (the dealer) starts with 14 tiles.
- The full Charleston: the first pass, an optional second pass with a stop vote, blind passes, and the courtesy pass.
- Calling discards for pung, kong, quint or Mahjong, with priority rules. You can call any discard you hold a matching tile for, not only the ones the computer would.
- Joker exchange from any exposure, dead hand detection, and wall games.
- Scoring and payouts: the discarder pays double, self-picks pay double, and jokerless hands score double.
- An original, NMJL-style practice card. It is not the official NMJL card, which is copyrighted.
- Helpers:
  - The closest hands on the card, with the tiles you still need.
  - Pick a hand from the card with "Play this hand" and keep it in the sidebar all game.
  - Rearrange your tiles by dragging them (mouse or touch), with a Sort button.
  - Undo for your last discard.
  - A rules and tutorial page.
  - Stats.
  - Automatic save and resume using localStorage.
  - Sound effects and animations you can turn off.

## Scripts

```sh
npm install
npm run dev     # start the dev server
npm test        # engine unit tests (Vitest)
npm run build   # type-check and build for production
npm run lint    # oxlint
```

## Structure

- `src/engine/`: the game engine, with no React dependencies.
  - `tiles.ts`: the tile set.
  - `card.ts`: the card format and hand data.
  - `matcher.ts`: works out how close a hand is to each card hand, and validates Mahjong.
  - `game.ts`: the game state machine.
  - `ai.ts`: the easy computer opponent.
- `src/components/`: tiles, the draggable hand row, card patterns, suggestions, the pinned target hand and dialogs.
- `src/App.tsx`: the table UI and bot pacing. `src/storage.ts` handles saves, stats and settings. `src/sound.ts` makes the sound effects with Web Audio.

### Card format

Hands are written like `FF 1111a 2222b 3333c`. Suit letters `a`, `b` and `c` stand for different suits. `0` is Soap, `D` is the dragon matching the token's suit, `F` is a flower, and `N E W S` are the winds. A `shift` option lets numbers slide, for runs or "any like number" hands. To change the card, edit `CARD` in `src/engine/card.ts`. The tests check that every hand has 14 tiles.
