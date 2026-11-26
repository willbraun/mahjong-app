import { useMemo } from 'react';
import { explainVariant, rankHands } from '../engine/matcher';
import type { Player } from '../engine/game';
import { exposureShapes } from '../engine/game';
import { TileView } from './Tile';
import { HandMeta, Pattern } from './Pattern';

export function Suggestions({ player, extraTile }: { player: Player; extraTile?: { id: number; kind: string } }) {
  const ranked = useMemo(() => {
    const tiles = extraTile ? [...player.hand, extraTile] : player.hand;
    return rankHands(tiles, exposureShapes(player)).slice(0, 5).map((r) => ({
      ...r,
      progress: explainVariant(r.variant, tiles, exposureShapes(player)),
    }));
  }, [player, extraTile]);

  if (player.dead) return <p className="muted">Your hand is dead — no hands are possible.</p>;
  if (ranked.length === 0) return <p className="muted">No hands on the card fit your exposures.</p>;
  return (
    <ol className="suggestions">
      {ranked.map(({ variant, distance, progress }) => (
        <li key={variant.key}>
          <div className="sugg-head">
            <span className="sugg-cat">{variant.hand.category}</span>
            <HandMeta hand={variant.hand} />
            <span className={`away ${distance === 0 ? 'zero' : ''}`}>{distance === 0 ? 'Mahjong!' : `${distance} away`}</span>
          </div>
          <Pattern hand={variant.hand} />
          <div className="sugg-tiles">
            {progress.map((g, gi) => (
              <span key={gi} className={`sugg-group ${g.exposed ? 'exposed' : ''}`}>
                {Array.from({ length: g.count }, (_, i) => {
                  const isJoker = i >= g.naturals && i < g.naturals + g.jokers;
                  const have = i < g.naturals + g.jokers;
                  return <TileView key={i} size="sm" kind={isJoker ? 'J' : g.kind} dim={!have} />;
                })}
              </span>
            ))}
          </div>
        </li>
      ))}
    </ol>
  );
}
