import { useEffect, type ReactNode } from 'react';
import { CARD, CATEGORIES } from '../engine/card';
import { HUMAN, possessive, type GameState } from '../engine/game';
import { ALL_VARIANTS } from '../engine/card';
import { sortTiles } from '../engine/tiles';
import type { Settings, Stats } from '../storage';
import { HandMeta, Pattern } from './Pattern';
import { TileView } from './Tile';

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function CardView({ targetHandId, onSelect }: { targetHandId?: string | null; onSelect?: (id: string | null) => void }) {
  return (
    <div className="card-view">
      <p className="muted">
        An original practice card in the NMJL style. Colors mark suits: <span className="sv-a">blue</span>, <span className="sv-b">red</span> and{' '}
        <span className="sv-c">green</span> must each be a <em>different</em> suit (any suits you like). <b>0</b> = Soap (white dragon), <b>D</b> = the
        dragon matching that suit (Green–Bam, Red–Crak, Soap–Dot), <b>F</b> = Flower, <b>N E W S</b> = winds. <b>X</b> = may be exposed,{' '}
        <b>C</b> = concealed.
        {onSelect && ' Press “Play this hand” to keep a hand in view for the whole game.'}
      </p>
      {CATEGORIES.map((cat) => (
        <section key={cat}>
          <h3>{cat}</h3>
          <ul className="card-list">
            {CARD.filter((h) => h.category === cat).map((h) => (
              <li key={h.id} className={targetHandId === h.id ? 'playing' : undefined}>
                <Pattern hand={h} />
                {h.note && <span className="note">{h.note}</span>}
                {onSelect && (
                  <button className="btn small play-btn" onClick={() => onSelect(targetHandId === h.id ? null : h.id)}>
                    {targetHandId === h.id ? 'Stop playing this hand' : 'Play this hand'}
                  </button>
                )}
                <HandMeta hand={h} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function RulesView() {
  return (
    <div className="rules">
      <h3>Goal</h3>
      <p>
        Be the first to make one of the 14-tile hands on the card. You play against three computer players: Rose (your right), Lily (across) and Iris (your
        left). Open the <b>Card</b> to see every hand.
      </p>
      <h3>The tiles (152)</h3>
      <ul>
        <li>
          Three suits numbered 1–9: <b>Bams</b> (竹, green), <b>Craks</b> (萬, red) and <b>Dots</b> (◎, blue).
        </li>
        <li>
          Winds <b>N E W S</b>, three dragons (Red 中, Green 發 and Soap, shown as <b>0</b>), 8 <b>Flowers</b> and 8 <b>Jokers</b>.
        </li>
      </ul>
      <h3>1. The Charleston</h3>
      <p>Before play begins, everyone trades tiles to improve their hands. Tap 3 tiles, then press Pass.</p>
      <ul>
        <li>
          <b>First Charleston</b> (required): pass right → across → left.
        </li>
        <li>
          <b>Second Charleston</b> (optional, anyone may stop it): pass left → across → right.
        </li>
        <li>
          <b>Blind pass</b>: on the last pass of each Charleston you may pass fewer than 3 of your own tiles. The rest are passed along unseen from the tiles you
          receive.
        </li>
        <li>
          <b>Courtesy pass</b>: offer 0–3 tiles to the player across. The smaller of the two offers is exchanged.
        </li>
        <li>Jokers can never be passed.</li>
      </ul>
      <h3>2. Play</h3>
      <ul>
        <li>East (the dealer) starts with 14 tiles and discards first. Play moves to the right: you → Rose → Lily → Iris.</li>
        <li>On your turn you draw a tile automatically, then tap a tile and press <b>Discard</b> (or double-click it).</li>
        <li>
          <b>Calling</b>: when someone discards, you can take it to expose a <b>pung</b> (3), <b>kong</b> (4) or <b>quint</b> (5) using matching tiles or jokers from
          your hand. You then discard, and play continues to your right. Singles and pairs can only be called to win. You decide for yourself: every discard gets a
          <b> Call</b> prompt with a <b>Pass</b> button, whether or not the tile helps your hand.
        </li>
        <li>If more than one player wants a discard, a call for Mahjong wins. Otherwise the player next in turn order gets it.</li>
        <li>Concealed (C) hands can't have exposures, but you can still call the final tile for Mahjong.</li>
      </ul>
      <h3>Jokers</h3>
      <ul>
        <li>A joker can stand in for any tile in a pung, kong or quint. It can't be used in a single or a pair.</li>
        <li>
          <b>Joker exchange</b>: on your turn, if any exposure on the table (yours or an opponent's) holds a joker standing in for a tile you have, you can swap
          your tile for that joker.
        </li>
        <li>A discarded joker can't be called.</li>
      </ul>
      <h3>Dead hands</h3>
      <p>
        If your exposures can't be part of any hand on the card, your hand is <b>dead</b>. You keep drawing and discarding but can't win. The call prompt warns
        you before you make an exposure like that.
      </p>
      <h3>Winning &amp; scoring</h3>
      <ul>
        <li>
          Press <b>Mahjong!</b> when your hand matches a card hand exactly. Each hand is worth the value shown on the card.
        </li>
        <li>
          Winning on a discard: the player who threw the tile pays <b>double</b>, everyone else pays the hand value.
        </li>
        <li>
          Self-pick (winning on a tile you drew): everyone pays <b>double</b>.
        </li>
        <li>Jokerless hands are worth double (except Singles &amp; Pairs, which never use jokers).</li>
        <li>If the wall runs out first, it's a <b>wall game</b> and nobody pays.</li>
      </ul>
      <h3>Helpers</h3>
      <ul>
        <li>
          <b>Suggestions</b> show the closest hands on the card and the tiles you still need (faded tiles are missing).
        </li>
        <li>
          <b>Play this hand</b>: open the <b>Card</b> and press it beside a hand to keep that hand, with your progress, in the sidebar for the whole game, even
          if your exposures rule it out.
        </li>
        <li>
          <b>Rearranging</b>: drag your tiles (mouse or touch) to put them in any order, or press <b>Sort tiles</b>. With a tile focused, Alt + ← / → moves it.
        </li>
        <li>
          <b>Undo</b> takes back your last discard if nobody has claimed it and the next player hasn't discarded yet.
        </li>
        <li>Your game saves automatically. Close the tab and resume any time.</li>
      </ul>
    </div>
  );
}

export function StatsView({ stats, onReset }: { stats: Stats; onReset: () => void }) {
  const rate = stats.gamesPlayed ? Math.round((stats.wins / stats.gamesPlayed) * 100) : 0;
  const fav = Object.entries(stats.handsWon).sort((a, b) => b[1] - a[1])[0];
  const favHand = fav && CARD.find((h) => h.id === fav[0]);
  return (
    <div className="stats">
      <dl>
        <dt>Hands played</dt>
        <dd>{stats.gamesPlayed}</dd>
        <dt>Wins</dt>
        <dd>
          {stats.wins} ({rate}%)
        </dd>
        <dt>Self-picked wins</dt>
        <dd>{stats.selfPicks}</dd>
        <dt>Wall games</dt>
        <dd>{stats.wallGames}</dd>
        <dt>Net points</dt>
        <dd className={stats.totalPoints >= 0 ? 'pos' : 'neg'}>{stats.totalPoints}</dd>
        <dt>Best hand</dt>
        <dd>{stats.bestHand ? `${stats.bestHand.pattern} (${stats.bestHand.value})` : '—'}</dd>
        <dt>Favorite winning hand</dt>
        <dd>{favHand ? `${favHand.pattern} ×${fav[1]}` : '—'}</dd>
      </dl>
      <button className="btn subtle" onClick={() => confirm('Reset all stats?') && onReset()}>
        Reset stats
      </button>
    </div>
  );
}

export function SettingsView({ settings, onChange }: { settings: Settings; onChange: (s: Settings) => void }) {
  const toggle = (key: 'sound' | 'animations' | 'showSuggestions', label: string) => (
    <label className="setting">
      <input type="checkbox" checked={settings[key]} onChange={(e) => onChange({ ...settings, [key]: e.target.checked })} />
      {label}
    </label>
  );
  return (
    <div className="settings">
      {toggle('sound', 'Sound effects')}
      {toggle('animations', 'Animations')}
      {toggle('showSuggestions', 'Show hand suggestions')}
      <label className="setting">
        Computer speed
        <select value={settings.botSpeed} onChange={(e) => onChange({ ...settings, botSpeed: e.target.value as Settings['botSpeed'] })}>
          <option value="slow">Slow</option>
          <option value="normal">Normal</option>
          <option value="fast">Fast</option>
        </select>
      </label>
    </div>
  );
}

export function ResultView({ game, onNext }: { game: GameState; onNext: () => void }) {
  const r = game.result!;
  const winner = r.winner !== undefined ? game.players[r.winner] : null;
  const variant = r.variantKey ? ALL_VARIANTS.find((v) => v.key === r.variantKey) : undefined;
  return (
    <div className="result">
      {r.kind === 'wall' ? (
        <p className="result-title">Wall game. No one went Mahjong.</p>
      ) : (
        <>
          <p className="result-title">
            {r.winner === HUMAN ? '🎉 You won!' : `${winner!.name} won.`} {r.selfPick ? 'Self-picked.' : `Called from ${possessive(game.players[r.from!].name)} discard.`}
            {r.jokerless && ' Jokerless, so double!'}
          </p>
          {variant && (
            <div className="result-hand">
              <div>
                <Pattern hand={variant.hand} /> <HandMeta hand={variant.hand} />
              </div>
              <div className="sugg-tiles">
                {winner!.exposures.map((e, i) => (
                  <span key={`e${i}`} className="sugg-group exposed">
                    {e.tiles.map((t) => (
                      <TileView key={t.id} kind={t.kind} size="sm" />
                    ))}
                  </span>
                ))}
                <span className="sugg-group">
                  {sortTiles(winner!.hand).map((t) => (
                    <TileView key={t.id} kind={t.kind} size="sm" />
                  ))}
                </span>
              </div>
            </div>
          )}
        </>
      )}
      <table className="payouts">
        <thead>
          <tr>
            <th>Player</th>
            <th>This hand</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {game.players.map((p, i) => (
            <tr key={i}>
              <td>
                {p.name}
                {p.dead && ' ☠️'}
              </td>
              <td className={r.payouts[i] > 0 ? 'pos' : r.payouts[i] < 0 ? 'neg' : ''}>{r.payouts[i] > 0 ? `+${r.payouts[i]}` : r.payouts[i]}</td>
              <td>{game.scores[i]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <button className="btn primary" onClick={onNext} autoFocus>
        Deal next hand
      </button>
    </div>
  );
}
