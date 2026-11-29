import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  autoStep,
  canHumanMahjong,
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
  seatWind,
  type Exposure,
  type GameState,
} from './engine/game';
import { JOKER, kindName } from './engine/tiles';
import { TileView } from './components/Tile';
import { Suggestions } from './components/Suggestions';
import { TargetHand } from './components/TargetHand';
import { HandRow } from './components/HandRow';
import { CardView, Modal, ResultView, RulesView, SettingsView, StatsView } from './components/Modals';
import {
  clearSave,
  EMPTY_STATS,
  emptyUi,
  gameKeyOf,
  loadGame,
  loadSettings,
  loadStats,
  loadUi,
  recordResult,
  saveGame,
  saveSettings,
  saveStats,
  saveUi,
  type Settings,
  type UiState,
} from './storage';
import { setSoundEnabled, sfx } from './sound';

type ModalName = 'card' | 'rules' | 'stats' | 'settings' | 'result' | null;
const SPEED: Record<Settings['botSpeed'], number> = { slow: 1.7, normal: 1, fast: 0.35 };
const randomSeed = () => Math.floor(Math.random() * 2 ** 31);

function ExposureRow({ exposures, highlightKinds }: { exposures: Exposure[]; highlightKinds?: Set<string> }) {
  if (exposures.length === 0) return null;
  return (
    <div className="exposures">
      {exposures.map((e, i) => (
        <div key={i} className={`exposure ${highlightKinds?.has(e.kind) ? 'swappable' : ''}`} title={`Exposed ${kindName(e.kind)}`}>
          {e.tiles.map((t) => (
            <TileView key={t.id} kind={t.kind} size="sm" />
          ))}
        </div>
      ))}
    </div>
  );
}

function Opponent({ game, seat, reveal, swapKinds }: { game: GameState; seat: number; reveal: boolean; swapKinds: Set<string> }) {
  const p = game.players[seat];
  const active = game.phase === 'play' && game.turn === seat;
  const pos = ['', 'right', 'top', 'left'][seat];
  return (
    <section className={`opponent ${pos} ${active ? 'active' : ''} ${p.dead ? 'dead' : ''}`} aria-label={p.name}>
      <div className="player-tag">
        <span className="name">{p.name}</span>
        <span className="wind">{seatWind(game, seat)}</span>
        <span className="score">{game.scores[seat]}</span>
        {p.dead && <span className="badge dead-badge">Dead hand</span>}
        {active && game.turnPhase !== 'calling' && <span className="thinking">…</span>}
      </div>
      <div className="opp-hand">
        {p.hand.map((t) => (reveal ? <TileView key={t.id} kind={t.kind} size="sm" /> : <TileView key={t.id} faceDown size="sm" />))}
      </div>
      <ExposureRow exposures={p.exposures} highlightKinds={swapKinds} />
    </section>
  );
}

function Welcome({ hasSave, onResume, onNew, onRules }: { hasSave: boolean; onResume: () => void; onNew: () => void; onRules: () => void }) {
  return (
    <div className="welcome">
      <h1>🀄 American Mahjong</h1>
      <p>Play a full game against three computer opponents: the Charleston, calling tiles, jokers, and a card of hands to aim for.</p>
      <div className="welcome-buttons">
        {hasSave && (
          <button className="btn primary" onClick={onResume}>
            Resume game
          </button>
        )}
        <button className={`btn ${hasSave ? '' : 'primary'}`} onClick={onNew}>
          New game
        </button>
        <button className="btn" onClick={onRules}>
          How to play
        </button>
      </div>
    </div>
  );
}

function LogList({ game }: { game: GameState }) {
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight });
  }, [game.logSeq]);
  return (
    <ol className="log" ref={ref}>
      {game.log.map((l) => (
        <li key={l.id}>{l.text}</li>
      ))}
    </ol>
  );
}

export default function App() {
  const [game, setGame] = useState<GameState | null>(() => loadGame());
  const [started, setStarted] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [modal, setModal] = useState<ModalName>(null);
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [stats, setStats] = useState(loadStats);
  const [toast, setToast] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [ui, setUi] = useState<UiState>(() => loadUi(game));
  const prev = useRef<GameState | null>(null);

  useEffect(() => setSoundEnabled(settings.sound), [settings.sound]);
  useEffect(() => saveSettings(settings), [settings]);
  useEffect(() => {
    if (game) saveGame(game);
  }, [game]);
  useEffect(() => {
    if (ui.gameKey) saveUi(ui);
  }, [ui]);

  // Hand order and the chosen target hand belong to one game; a new game starts fresh.
  const gameKey = game ? gameKeyOf(game) : '';
  const gameUi = ui.gameKey === gameKey ? ui : emptyUi(gameKey);
  const updateUi = useCallback((patch: Partial<UiState>) => setUi((u) => ({ ...(u.gameKey === gameKey ? u : emptyUi(gameKey)), ...patch })), [gameKey]);
  const myHand = game?.players[HUMAN].hand;
  const orderedHand = useMemo(() => {
    const hand = myHand ?? [];
    if (gameUi.handOrder.length === 0) return hand;
    const rank = new Map(gameUi.handOrder.map((id, i) => [id, i]));
    const known = hand.filter((t) => rank.has(t.id)).sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
    return [...known, ...hand.filter((t) => !rank.has(t.id))];
  }, [myHand, gameUi.handOrder]);
  // Keep newly received tiles where they landed instead of letting them re-sort among later arrivals.
  useEffect(() => {
    const ids = orderedHand.map((t) => t.id);
    const order = gameUi.handOrder;
    if (order.length > 0 && (ids.length !== order.length || ids.some((id, i) => id !== order[i]))) updateUi({ handOrder: ids });
  }, [orderedHand, gameUi.handOrder, updateUi]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const act = useCallback((fn: (g: GameState) => GameState) => {
    setGame((g) => {
      if (!g) return g;
      try {
        return fn(g);
      } catch (e) {
        setTimeout(() => setToast((e as Error).message));
        return g;
      }
    });
  }, []);

  // Drive bots and automatic steps with a short delay so play is followable. Paused while a dialog is open or the player pressed Pause.
  useEffect(() => {
    if (!game || !started || modal || paused || !needsAuto(game)) return;
    let ms = game.turnPhase === 'draw' ? 350 : game.turnPhase === 'calling' ? (game.pending?.from === HUMAN ? 1200 : 700) : 750;
    if (game.players[HUMAN].dead) ms *= 0.4;
    const t = setTimeout(() => setGame((g) => (g && needsAuto(g) ? autoStep(g) : g)), ms * SPEED[settings.botSpeed]);
    return () => clearTimeout(t);
  }, [game, started, modal, paused, settings.botSpeed]);

  // Pausing is only for watching the other players, so it ends when play comes around to the human.
  const humansTurn = !!game && game.phase === 'play' && game.turn === HUMAN && game.turnPhase !== 'calling';
  useEffect(() => {
    if (humansTurn) setPaused(false);
  }, [humansTurn]);

  // Sounds and the result dialog are driven by state transitions.
  useEffect(() => {
    const p = prev.current;
    prev.current = game;
    if (!game || !p || p.seed !== game.seed) return;
    if (game.pending && game.pending.tile.id !== p.pending?.tile.id) sfx.discard();
    if (game.turn === HUMAN && game.lastDrawnId !== null && game.lastDrawnId !== p.lastDrawnId) sfx.draw();
    const exp = (s: GameState) => s.players.reduce((n, pl) => n + pl.exposures.length, 0);
    if (exp(game) > exp(p)) sfx.call();
    if (game.players.some((pl, i) => pl.dead && !p.players[i].dead)) sfx.dead();
    if (game.charleston && p.charleston && (game.charleston.stage !== p.charleston.stage || game.charleston.index !== p.charleston.index)) sfx.pass();
    if (game.phase === 'over' && p.phase !== 'over') {
      if (game.result?.winner === HUMAN) sfx.win();
      else sfx.lose();
      setModal('result');
    }
  }, [game]);

  useEffect(() => {
    if (game?.phase !== 'over') return;
    setStats((st) => {
      const next = recordResult(st, game, `${game.seed}-${game.gameNo}`);
      if (next !== st) saveStats(next);
      return next;
    });
  }, [game]);

  const contextKey = game ? `${game.seed}|${game.phase}|${game.turnPhase}|${game.turn}|${game.charleston?.stage}|${game.charleston?.index}` : '';
  useEffect(() => setSelected([]), [contextKey]);

  const swapOptions = useMemo(() => (game ? jokerSwapOptions(game, HUMAN) : []), [game]);
  const swapKinds = useMemo(() => new Set(swapOptions.map((o) => o.kind)), [swapOptions]);

  const startNew = (keepSession: boolean) => {
    const g = keepSession && game ? newGame(randomSeed(), game) : newGame(randomSeed());
    prev.current = g;
    setGame(g);
    setStarted(true);
    setPaused(false);
    setModal(null);
  };

  if (!game || !started) {
    return (
      <div className={`app ${settings.animations ? '' : 'no-anim'}`}>
        <Welcome
          hasSave={!!game && game.phase !== 'over'}
          onResume={() => {
            prev.current = game;
            setStarted(true);
          }}
          onNew={() => startNew(!!game && game.phase === 'over')}
          onRules={() => setModal('rules')}
        />
        {modal === 'rules' && (
          <Modal title="How to play" onClose={() => setModal(null)} wide>
            <RulesView />
          </Modal>
        )}
      </div>
    );
  }

  const me = game.players[HUMAN];
  const step = currentCharlestonStep(game);
  const stage = game.charleston?.stage;
  const myDiscardTurn = game.phase === 'play' && game.turn === HUMAN && game.turnPhase === 'discard' && !me.dead;
  const callPrompt = game.phase === 'play' && game.turnPhase === 'calling' && game.pending?.decisions[HUMAN] === null;
  const callOpts = callPrompt ? humanCallOptions(game) : null;
  const canMahjong = canHumanMahjong(game);
  const selecting = game.phase === 'charleston' && (stage === 'first' || stage === 'second' || stage === 'courtesy');
  const across = game.players[2].name;
  const reveal = game.phase === 'over';

  const onTileClick = (id: number) => {
    const tile = me.hand.find((t) => t.id === id)!;
    if (selecting) {
      if (tile.kind === JOKER) return setToast('Jokers can’t be passed.');
      setSelected((sel) => (sel.includes(id) ? sel.filter((x) => x !== id) : sel.length >= 3 ? sel : [...sel, id]));
      sfx.select();
    } else if (myDiscardTurn) {
      setSelected((sel) => (sel[0] === id ? [] : [id]));
      sfx.select();
    }
  };

  const discard = (id: number) => act((g) => humanDiscard(g, id));

  let status: string;
  if (game.phase === 'over') status = game.result?.kind === 'wall' ? 'Wall game.' : `${game.players[game.result!.winner!].name} went Mahjong!`;
  else if (game.phase === 'charleston') {
    if (stage === 'vote') status = 'First Charleston complete. Do a second one?';
    else if (stage === 'courtesy') status = `Courtesy pass with ${across}: choose 0–3 tiles to offer.`;
    else status = `${stage === 'first' ? 'First' : 'Second'} Charleston, pass ${step!.dir}: choose 3 tiles${step!.blind ? ' (or fewer to blind pass)' : ''}.`;
  } else if (me.dead) status = 'Your hand is dead. You’ll draw and discard automatically.';
  else if (callPrompt) status = `${game.players[game.pending!.from].name} discarded ${kindName(game.pending!.tile.kind)}. Call it?`;
  else if (myDiscardTurn) status = canMahjong ? 'You have Mahjong! Declare it or discard.' : 'Your turn: choose a tile to discard.';
  else if (game.turnPhase === 'calling') status = `${game.players[game.pending!.from].name} discarded ${kindName(game.pending!.tile.kind)}.`;
  else status = `${game.players[game.turn].name}’s turn…`;
  if (paused && game.phase === 'play' && needsAuto(game)) status += ' (paused)';

  return (
    <div className={`app ${settings.animations ? '' : 'no-anim'}`}>
      <header className="topbar">
        <h1>🀄 American Mahjong</h1>
        <nav>
          <button className="btn" onClick={() => setModal('card')}>
            Card
          </button>
          <button className="btn" onClick={() => setModal('rules')}>
            Rules
          </button>
          <button className="btn" onClick={() => setModal('stats')}>
            Stats
          </button>
          <button className="btn" onClick={() => setModal('settings')}>
            Settings
          </button>
          <button
            className="btn"
            onClick={() => {
              if (game.phase === 'over' || confirm('Start a new game? Session scores will reset.')) startNew(false);
            }}
          >
            New game
          </button>
        </nav>
      </header>

      <div className="layout">
        <main className="table">
          <Opponent game={game} seat={2} reveal={reveal} swapKinds={swapKinds} />
          <Opponent game={game} seat={3} reveal={reveal} swapKinds={swapKinds} />
          <section className="center" aria-label="Discards">
            <div className="center-info">
              <span>Game {game.gameNo}</span>
              <span>Wall: {game.wall.length}</span>
              {game.phase === 'charleston' && <span className="badge">Charleston</span>}
            </div>
            {game.pending && (
              <div className="pending">
                <span className="muted small">{game.players[game.pending.from].name} discards</span>
                <TileView key={game.pending.tile.id} kind={game.pending.tile.kind} size="lg" isNew highlight />
              </div>
            )}
            <div className="discards">
              {game.discards.map((d, i) => (
                <TileView
                  key={d.tile.id}
                  kind={d.tile.kind}
                  size="sm"
                  highlight={i === game.discards.length - 1 && !game.pending}
                  title={`${kindName(d.tile.kind)} (by ${game.players[d.seat].name})`}
                />
              ))}
            </div>
          </section>
          <Opponent game={game} seat={1} reveal={reveal} swapKinds={swapKinds} />

          <section className={`me ${game.turn === HUMAN && game.phase === 'play' ? 'active' : ''} ${me.dead ? 'dead' : ''}`} aria-label="Your hand">
            <div className="player-tag">
              <span className="name">You</span>
              <span className="wind">{seatWind(game, HUMAN)}</span>
              <span className="score">{game.scores[HUMAN]}</span>
              {me.dead && <span className="badge dead-badge">Dead hand: {me.deadReason}</span>}
            </div>
            <ExposureRow exposures={me.exposures} highlightKinds={swapKinds} />
            <HandRow
              tiles={orderedHand}
              onReorder={(ids) => updateUi({ handOrder: ids })}
              renderTile={(t) => (
                <TileView
                  kind={t.kind}
                  size="lg"
                  selected={selected.includes(t.id)}
                  isNew={t.id === game.lastDrawnId}
                  highlight={t.id === game.lastDrawnId}
                  onClick={selecting || myDiscardTurn ? () => onTileClick(t.id) : undefined}
                  onDoubleClick={myDiscardTurn ? () => discard(t.id) : undefined}
                />
              )}
            />
            <div className="status" role="status" aria-live="polite">
              {status}
            </div>
            <div className="actions">
              {selecting && stage !== 'courtesy' && step && (
                <button className="btn primary" disabled={!step.blind && selected.length !== 3} onClick={() => act((g) => charlestonPass(g, selected))}>
                  {step.blind && selected.length < 3 ? `Pass ${step.dir} (${3 - selected.length} blind)` : `Pass ${step.dir} →`}
                </button>
              )}
              {stage === 'courtesy' && (
                <button className="btn primary" onClick={() => act((g) => charlestonPass(g, selected))}>
                  Offer {selected.length} to {across}
                </button>
              )}
              {stage === 'vote' && (
                <>
                  <button className="btn primary" onClick={() => act((g) => charlestonVote(g, true))}>
                    Second Charleston
                  </button>
                  <button className="btn" onClick={() => act((g) => charlestonVote(g, false))}>
                    Stop the Charleston
                  </button>
                </>
              )}
              {callPrompt && callOpts && (
                <>
                  {callOpts.mahjong && (
                    <button className="btn win" onClick={() => act((g) => humanCall(g, { type: 'mahjong' }))}>
                      Mahjong!
                    </button>
                  )}
                  {!callOpts.mahjong && callOpts.exposures.length === 0 && (
                    <button className="btn" onClick={() => setToast('You can’t call this tile: you don’t hold a matching tile to expose.')}>
                      Call
                    </button>
                  )}
                  {callOpts.exposures.map((o) => (
                    <button
                      key={o.size}
                      className={`btn ${o.deadly ? 'danger' : 'primary'}`}
                      title={o.deadly ? 'This exposure does not fit any hand on the card. Your hand would be dead.' : undefined}
                      onClick={() =>
                        (!o.deadly || confirm('This exposure doesn’t match any hand on the card, so your hand will be dead. Call anyway?')) &&
                        act((g) => humanCall(g, { type: 'expose', size: o.size }))
                      }
                    >
                      {o.size === 3 ? 'Pung' : o.size === 4 ? 'Kong' : 'Quint'}
                      {o.jokers > 0 ? ` (+${o.jokers} joker${o.jokers > 1 ? 's' : ''})` : ''}
                      {o.deadly ? ' ⚠️' : ''}
                    </button>
                  ))}
                  <button className="btn" onClick={() => act((g) => humanCall(g, 'pass'))}>
                    Pass
                  </button>
                </>
              )}
              {game.phase === 'play' && (
                <button className={`btn ${paused ? 'primary' : ''}`} disabled={humansTurn} onClick={() => setPaused((p) => !p)} title="Stop the bots so you can look over the discards">
                  {paused ? '▶ Resume' : '⏸ Pause'}
                </button>
              )}
              {myDiscardTurn && (
                <>
                  {canMahjong && (
                    <button className="btn win" onClick={() => act(humanMahjong)}>
                      Mahjong!
                    </button>
                  )}
                  <button className="btn primary" disabled={selected.length !== 1} onClick={() => discard(selected[0])}>
                    Discard
                  </button>
                  {swapOptions.map((o) => (
                    <button
                      key={`${o.owner}-${o.exposure}`}
                      className="btn"
                      onClick={() => act((g) => humanJokerSwap(g, o.owner, o.exposure, o.tileId))}
                      title={`Give your ${kindName(o.kind)} to take the joker from ${o.owner === HUMAN ? 'your' : `${game.players[o.owner].name}'s`} exposure`}
                    >
                      Swap {kindName(o.kind)} for joker{o.owner !== HUMAN ? ` (${game.players[o.owner].name})` : ''}
                    </button>
                  ))}
                </>
              )}
              <button className="btn subtle" disabled={gameUi.handOrder.length === 0} onClick={() => updateUi({ handOrder: [] })} title="Sort your tiles by suit and number">
                Sort tiles
              </button>
              {game.undo && (
                <button className="btn subtle" onClick={() => act(humanUndo)}>
                  ↶ Undo discard
                </button>
              )}
              {game.phase === 'over' && (
                <>
                  <button className="btn primary" onClick={() => startNew(true)}>
                    Deal next hand
                  </button>
                  <button className="btn" onClick={() => setModal('result')}>
                    Show results
                  </button>
                </>
              )}
            </div>
          </section>
        </main>

        <aside className="sidebar">
          {gameUi.targetHandId && <TargetHand player={me} handId={gameUi.targetHandId} onClear={() => updateUi({ targetHandId: null })} />}
          {settings.showSuggestions && (
            <section className="panel">
              <h2>Closest hands</h2>
              <Suggestions player={me} />
            </section>
          )}
          <section className="panel log-panel">
            <h2>Game log</h2>
            <LogList game={game} />
          </section>
        </aside>
      </div>

      {toast && (
        <div className="toast" role="alert">
          {toast}
        </div>
      )}

      {modal === 'card' && (
        <Modal title="The Card" onClose={() => setModal(null)} wide>
          <CardView
            targetHandId={gameUi.targetHandId}
            onSelect={(id) => {
              updateUi({ targetHandId: id });
              if (id) setModal(null);
            }}
          />
        </Modal>
      )}
      {modal === 'rules' && (
        <Modal title="How to play" onClose={() => setModal(null)} wide>
          <RulesView />
        </Modal>
      )}
      {modal === 'stats' && (
        <Modal title="Your stats" onClose={() => setModal(null)}>
          <StatsView
            stats={stats}
            onReset={() => {
              setStats(EMPTY_STATS);
              saveStats(EMPTY_STATS);
            }}
          />
        </Modal>
      )}
      {modal === 'settings' && (
        <Modal title="Settings" onClose={() => setModal(null)}>
          <SettingsView settings={settings} onChange={setSettings} />
          <button
            className="btn subtle"
            onClick={() => {
              if (confirm('Delete the saved game?')) {
                clearSave();
                setGame(null);
                setStarted(false);
                setModal(null);
              }
            }}
          >
            Delete saved game
          </button>
        </Modal>
      )}
      {modal === 'result' && game.result && (
        <Modal title={game.result.winner === HUMAN ? 'Mahjong!' : 'Hand over'} onClose={() => setModal(null)}>
          <ResultView game={game} onNext={() => startNew(true)} />
        </Modal>
      )}
    </div>
  );
}
