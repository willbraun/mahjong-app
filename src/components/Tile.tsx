import type { Kind } from '../engine/tiles';
import { kindName } from '../engine/tiles';

const SUIT_GLYPH: Record<string, string> = { B: '竹', C: '萬', D: '◎' };
const HONOR: Record<string, { big: string; small: string; cls: string }> = {
  N: { big: 'N', small: '北', cls: 'wind' },
  E: { big: 'E', small: '東', cls: 'wind' },
  W: { big: 'W', small: '西', cls: 'wind' },
  S: { big: 'S', small: '南', cls: 'wind' },
  RD: { big: '中', small: 'Red', cls: 'dragon-red' },
  GD: { big: '發', small: 'Green', cls: 'dragon-green' },
  WD: { big: '0', small: 'Soap', cls: 'dragon-white' },
  F: { big: '✿', small: 'Flower', cls: 'flower' },
  J: { big: 'J', small: 'JOKER', cls: 'joker' },
};

interface TileProps {
  kind?: Kind;
  faceDown?: boolean;
  size?: 'sm' | 'md' | 'lg';
  selected?: boolean;
  dim?: boolean;
  highlight?: boolean;
  isNew?: boolean;
  onClick?: () => void;
  onDoubleClick?: () => void;
  title?: string;
}

export function TileView({ kind, faceDown, size = 'md', selected, dim, highlight, isNew, onClick, onDoubleClick, title }: TileProps) {
  const classes = ['tile', `tile-${size}`];
  if (selected) classes.push('selected');
  if (dim) classes.push('dim');
  if (highlight) classes.push('highlight');
  if (isNew) classes.push('new');
  if (onClick) classes.push('clickable');
  if (faceDown || !kind) {
    return <div className={[...classes, 'back'].join(' ')} aria-label="hidden tile" />;
  }
  let face;
  if (/^[BCD]\d$/.test(kind)) {
    classes.push(`suit-${kind[0]}`);
    face = (
      <>
        <span className="big">{kind[1]}</span>
        <span className="small">{SUIT_GLYPH[kind[0]]}</span>
      </>
    );
  } else {
    const h = HONOR[kind];
    classes.push(h.cls);
    face = (
      <>
        <span className="big">{h.big}</span>
        <span className="small">{h.small}</span>
      </>
    );
  }
  const label = title ?? kindName(kind);
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className={classes.join(' ')} onClick={onClick} onDoubleClick={onDoubleClick} title={label} aria-label={label} aria-pressed={onClick ? !!selected : undefined}>
      {face}
    </Tag>
  );
}
