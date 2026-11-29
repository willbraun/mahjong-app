import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import type { Tile } from '../engine/tiles';
import { TileView } from './Tile';

const DRAG_THRESHOLD = 8;

interface DragState {
  id: number;
  x: number;
  y: number;
  index: number;
}

interface Props {
  tiles: Tile[];
  onReorder: (ids: number[]) => void;
  renderTile: (tile: Tile) => ReactNode;
}

/**
 * A row of tiles that can be reordered by dragging. Uses Pointer Events so mouse, touch and pen share one code path,
 * and only starts a drag after the pointer moves a few pixels so taps and clicks still reach the tile.
 */
export function HandRow({ tiles, onReorder, renderTile }: Props) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const slots = useRef(new Map<number, HTMLElement>());
  const tilesRef = useRef(tiles);
  const suppressClick = useRef(false);
  const stopDrag = useRef<(() => void) | null>(null);

  useEffect(() => {
    tilesRef.current = tiles;
  }, [tiles]);
  useEffect(() => () => stopDrag.current?.(), []);

  // Nearest other tile decides the slot, which also works when the hand wraps onto several rows.
  const insertionIndex = (id: number, x: number, y: number) => {
    let best = 0;
    let bestDist = Infinity;
    tilesRef.current
      .filter((t) => t.id !== id)
      .forEach((t, i) => {
        const r = slots.current.get(t.id)?.getBoundingClientRect();
        if (!r) return;
        const cx = r.left + r.width / 2;
        const dist = (x - cx) ** 2 + (3 * (y - (r.top + r.height / 2))) ** 2;
        if (dist < bestDist) {
          bestDist = dist;
          best = i + (x >= cx ? 1 : 0);
        }
      });
    return best;
  };

  const reordered = (id: number, index: number) => {
    const ids = tilesRef.current.map((t) => t.id).filter((x) => x !== id);
    ids.splice(index, 0, id);
    return ids;
  };

  const onPointerDown = (e: ReactPointerEvent, id: number) => {
    if (e.button !== 0 || !e.isPrimary) return;
    stopDrag.current?.();
    const { pointerId, clientX: x0, clientY: y0 } = e;
    let active = false;
    let index = 0;

    const stop = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', onKey);
      stopDrag.current = null;
    };
    const finish = (commit: boolean) => {
      stop();
      if (!active) return;
      suppressClick.current = true;
      setTimeout(() => (suppressClick.current = false), 60);
      setDrag(null);
      if (commit) onReorder(reordered(id, index));
    };
    function move(ev: PointerEvent) {
      if (ev.pointerId !== pointerId) return;
      if (!active) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < DRAG_THRESHOLD) return;
        active = true;
      }
      index = insertionIndex(id, ev.clientX, ev.clientY);
      setDrag({ id, x: ev.clientX, y: ev.clientY, index });
    }
    function up(ev: PointerEvent) {
      if (ev.pointerId === pointerId) finish(true);
    }
    function cancel(ev: PointerEvent) {
      if (ev.pointerId === pointerId) finish(false);
    }
    function onKey(ev: globalThis.KeyboardEvent) {
      if (ev.key === 'Escape') finish(false);
    }
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', onKey);
    stopDrag.current = stop;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    const id = Number((e.target as HTMLElement).closest<HTMLElement>('[data-tile-id]')?.dataset.tileId);
    const from = tiles.findIndex((t) => t.id === id);
    const to = from + (e.key === 'ArrowLeft' ? -1 : 1);
    if (from < 0 || to < 0 || to >= tiles.length) return;
    e.preventDefault();
    const ids = tiles.map((t) => t.id);
    ids.splice(from, 1);
    ids.splice(to, 0, id);
    onReorder(ids);
    requestAnimationFrame(() => slots.current.get(id)?.querySelector('button')?.focus());
  };

  const others = drag ? tiles.filter((t) => t.id !== drag.id) : [];
  const dragged = drag ? tiles.find((t) => t.id === drag.id) : undefined;

  return (
    <div
      className="my-hand"
      role="group"
      aria-label="Your tiles"
      onKeyDown={onKeyDown}
      onClickCapture={(e) => {
        if (suppressClick.current) {
          e.stopPropagation();
          e.preventDefault();
        }
      }}
    >
      {tiles.map((t) => {
        const otherIdx = drag ? others.findIndex((o) => o.id === t.id) : -1;
        const cls = ['tile-slot'];
        if (drag?.id === t.id) cls.push('dragging');
        else if (drag && otherIdx === drag.index) cls.push('drop-before');
        else if (drag && otherIdx === others.length - 1 && drag.index >= others.length) cls.push('drop-after');
        return (
          <div
            key={t.id}
            className={cls.join(' ')}
            data-tile-id={t.id}
            ref={(el) => {
              if (el) slots.current.set(t.id, el);
              else slots.current.delete(t.id);
            }}
            onPointerDown={(e) => onPointerDown(e, t.id)}
          >
            {renderTile(t)}
          </div>
        );
      })}
      {drag && dragged && (
        <div className="tile-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden="true">
          <TileView kind={dragged.kind} size="lg" selected />
        </div>
      )}
    </div>
  );
}
