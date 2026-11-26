import { parsePattern, type HandDef } from '../engine/card';

export function Pattern({ hand }: { hand: HandDef }) {
  return (
    <span className="pattern">
      {parsePattern(hand.pattern).map((tok, i) => (
        <span key={i} className={`tok ${tok.suitVar ? `sv-${tok.suitVar}` : 'sv-none'}`}>
          {tok.text}
        </span>
      ))}
    </span>
  );
}

export function HandMeta({ hand }: { hand: HandDef }) {
  return (
    <span className="hand-meta">
      <span className={`xc ${hand.concealed ? 'c' : 'x'}`} title={hand.concealed ? 'Concealed: no exposures (except calling for Mahjong)' : 'Exposed allowed'}>
        {hand.concealed ? 'C' : 'X'}
      </span>
      <span className="value">{hand.value}</span>
    </span>
  );
}
