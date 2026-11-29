import { useMemo } from 'react';
import { evaluateHand, handById } from '../engine/matcher';
import type { Player } from '../engine/game';
import { exposureShapes } from '../engine/game';
import { TileView } from './Tile';
import { HandMeta, Pattern } from './Pattern';

/** The hand the player chose to go for. It stays visible even when exposures or dead hands rule it out. */
export function TargetHand({ player, handId, onClear }: { player: Player; handId: string; onClear: () => void }) {
  const hand = handById(handId);
  const evaluation = useMemo(() => evaluateHand(handId, player.hand, exposureShapes(player)), [player, handId]);
  if (!hand || !evaluation) return null;
  const { distance, progress, reachable } = evaluation;
  const blocked = player.dead || !reachable;
  return (
    <section className="panel" aria-label="The hand you are playing for">
      <div className="target-head">
        <h2>Playing for</h2>
        <button className="btn subtle small" onClick={onClear}>
          Unpin
        </button>
      </div>
      {blocked && (
        <p className="target-note">
          {player.dead ? 'Your hand is dead.' : 'No longer reachable: your exposures don’t fit this hand.'}
        </p>
      )}
      <div className="suggestions">
        <div>
          <div className="sugg-head">
            <span className="sugg-cat">{hand.category}</span>
            <HandMeta hand={hand} />
            {!blocked && <span className={`away ${distance === 0 ? 'zero' : ''}`}>{distance === 0 ? 'Mahjong!' : `${distance} away`}</span>}
          </div>
          <Pattern hand={hand} />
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
        </div>
      </div>
    </section>
  );
}
