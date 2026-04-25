import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { MousePointer2, StickyNote, Square, Circle, ArrowRight, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';

type CanvasTool = 'select' | 'note' | 'rect' | 'ellipse' | 'arrow';

type CanvasItem =
  | { id: string; type: 'note'; x: number; y: number; w: number; h: number; text: string }
  | { id: string; type: 'rect' | 'ellipse'; x: number; y: number; w: number; h: number }
  | { id: string; type: 'arrow'; x1: number; y1: number; x2: number; y2: number };

interface CanvasSnapshot {
  version: 1;
  items: CanvasItem[];
}

interface Props {
  value: any;
  onChange: (snapshot: CanvasSnapshot) => void;
}

const isCanvasSnapshot = (value: any): value is CanvasSnapshot =>
  value && value.version === 1 && Array.isArray(value.items);

const createId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);

const normalizeBox = (x: number, y: number, w: number, h: number) => ({
  x: w < 0 ? x + w : x,
  y: h < 0 ? y + h : y,
  w: Math.abs(w),
  h: Math.abs(h),
});

const tools: Array<{ id: CanvasTool; icon: React.ComponentType<{ className?: string }>; label: string }> = [
  { id: 'select', icon: MousePointer2, label: 'Select' },
  { id: 'note', icon: StickyNote, label: 'Note' },
  { id: 'rect', icon: Square, label: 'Rectangle' },
  { id: 'ellipse', icon: Circle, label: 'Ellipse' },
  { id: 'arrow', icon: ArrowRight, label: 'Arrow' },
];

/**
 * Stable custom visual canvas.
 *
 * This intentionally avoids tldraw after repeated full-page blackouts. It uses
 * plain React + SVG/HTML so it cannot crash the app through a third-party
 * canvas lifecycle, while still saving as the existing canvas file type.
 */
export const NoteCanvas = ({ value, onChange }: Props) => {
  const initialItems = useMemo<CanvasItem[]>(() => (isCanvasSnapshot(value) ? value.items : []), []);
  const [items, setItems] = useState<CanvasItem[]>(initialItems);
  const [tool, setTool] = useState<CanvasTool>('select');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<CanvasItem | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    id?: string;
    startX: number;
    startY: number;
    item?: CanvasItem;
    draftType?: CanvasTool;
  } | null>(null);
  const saveTimer = useRef<number | null>(null);
  const mountedRef = useRef(false);

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      onChange({ version: 1, items });
    }, 700);
    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current);
    };
  }, [items, onChange]);

  const pointFromEvent = (event: React.PointerEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    return {
      x: event.clientX - (rect?.left ?? 0),
      y: event.clientY - (rect?.top ?? 0),
    };
  };

  const addNote = (x: number, y: number) => {
    const note: CanvasItem = {
      id: createId(),
      type: 'note',
      x: Math.max(8, x - 80),
      y: Math.max(8, y - 44),
      w: 180,
      h: 110,
      text: 'New idea',
    };
    setItems((prev) => [...prev, note]);
    setSelectedId(note.id);
    setTool('select');
  };

  const handleCanvasPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    const point = pointFromEvent(event);
    setSelectedId(null);

    if (tool === 'note') {
      addNote(point.x, point.y);
      return;
    }

    if (tool === 'rect' || tool === 'ellipse') {
      const shape: CanvasItem = { id: createId(), type: tool, x: point.x, y: point.y, w: 1, h: 1 };
      dragRef.current = { startX: point.x, startY: point.y, draftType: tool };
      setDraft(shape);
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }

    if (tool === 'arrow') {
      const arrow: CanvasItem = { id: createId(), type: 'arrow', x1: point.x, y1: point.y, x2: point.x, y2: point.y };
      dragRef.current = { startX: point.x, startY: point.y, draftType: tool };
      setDraft(arrow);
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  };

  const handleItemPointerDown = (event: React.PointerEvent, item: CanvasItem) => {
    if (tool !== 'select') return;
    event.stopPropagation();
    const point = pointFromEvent(event);
    setSelectedId(item.id);
    dragRef.current = { id: item.id, startX: point.x, startY: point.y, item };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const point = pointFromEvent(event);
    const dx = point.x - drag.startX;
    const dy = point.y - drag.startY;

    if (drag.draftType && draft) {
      if (draft.type === 'arrow') {
        setDraft({ ...draft, x2: point.x, y2: point.y });
      } else {
        setDraft({ ...draft, ...normalizeBox(drag.startX, drag.startY, dx, dy) });
      }
      return;
    }

    if (drag.id && drag.item) {
      setItems((prev) =>
        prev.map((item) => {
          if (item.id !== drag.id) return item;
          if (item.type === 'arrow' && drag.item?.type === 'arrow') {
            return {
              ...item,
              x1: drag.item.x1 + dx,
              y1: drag.item.y1 + dy,
              x2: drag.item.x2 + dx,
              y2: drag.item.y2 + dy,
            };
          }
          if (item.type !== 'arrow' && drag.item?.type !== 'arrow') {
            return { ...item, x: drag.item.x + dx, y: drag.item.y + dy };
          }
          return item;
        })
      );
    }
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (draft) {
      const shouldCommit =
        draft.type === 'arrow'
          ? Math.hypot(draft.x2 - draft.x1, draft.y2 - draft.y1) > 8
          : draft.w > 8 && draft.h > 8;
      if (shouldCommit) {
        setItems((prev) => [...prev, draft]);
        setSelectedId(draft.id);
      }
      setDraft(null);
      setTool('select');
    }
    dragRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Pointer may have been captured by an item rather than the canvas.
    }
  };

  const updateNoteText = (id: string, text: string) => {
    setItems((prev) => prev.map((item) => (item.id === id && item.type === 'note' ? { ...item, text } : item)));
  };

  const deleteSelected = () => {
    if (!selectedId) return;
    setItems((prev) => prev.filter((item) => item.id !== selectedId));
    setSelectedId(null);
  };

  const renderShape = (item: CanvasItem, isDraft = false) => {
    const selected = selectedId === item.id && !isDraft;
    const className = cn(
      'cursor-move stroke-primary fill-primary/10 transition-colors',
      selected && 'stroke-accent fill-accent/15'
    );

    if (item.type === 'rect') {
      return (
        <rect
          key={item.id}
          x={item.x}
          y={item.y}
          width={item.w}
          height={item.h}
          rx={6}
          className={className}
          strokeWidth={selected ? 2.5 : 1.8}
          onPointerDown={(event) => handleItemPointerDown(event, item)}
        />
      );
    }

    if (item.type === 'ellipse') {
      return (
        <ellipse
          key={item.id}
          cx={item.x + item.w / 2}
          cy={item.y + item.h / 2}
          rx={item.w / 2}
          ry={item.h / 2}
          className={className}
          strokeWidth={selected ? 2.5 : 1.8}
          onPointerDown={(event) => handleItemPointerDown(event, item)}
        />
      );
    }

    if (item.type === 'arrow') {
      return (
        <line
          key={item.id}
          x1={item.x1}
          y1={item.y1}
          x2={item.x2}
          y2={item.y2}
          className={cn('cursor-move stroke-primary', selected && 'stroke-accent')}
          strokeWidth={selected ? 3 : 2}
          markerEnd="url(#canvas-arrowhead)"
          onPointerDown={(event) => handleItemPointerDown(event, item)}
        />
      );
    }

    return null;
  };

  return (
    <div className="absolute inset-0 h-full min-h-[480px] w-full overflow-hidden bg-background">
      <div className="absolute left-3 top-3 z-20 flex items-center gap-1 rounded-md border border-border/70 bg-card/95 p-1 shadow-lg backdrop-blur">
        {tools.map(({ id, icon: Icon, label }) => (
          <Button
            key={id}
            type="button"
            size="sm"
            variant={tool === id ? 'default' : 'ghost'}
            className="h-8 w-8 p-0"
            title={label}
            onClick={() => setTool(id)}
          >
            <Icon className="h-4 w-4" />
          </Button>
        ))}
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-8 w-8 p-0"
          title="Delete selected"
          onClick={deleteSelected}
          disabled={!selectedId}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      <div
        ref={canvasRef}
        className={cn(
          'relative h-full min-h-[480px] w-full touch-none overflow-hidden bg-background',
          tool === 'select' ? 'cursor-default' : 'cursor-crosshair'
        )}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,hsl(var(--border))_1px,transparent_0)] [background-size:24px_24px] opacity-40" />

        <svg className="pointer-events-none absolute inset-0 h-full w-full">
          <defs>
            <marker id="canvas-arrowhead" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto" markerUnits="strokeWidth">
              <path d="M0,0 L0,6 L9,3 z" className="fill-primary" />
            </marker>
          </defs>
          <g className="pointer-events-auto">
            {items.filter((item) => item.type !== 'note').map((item) => renderShape(item))}
            {draft && draft.type !== 'note' && renderShape(draft, true)}
          </g>
        </svg>

        {items.map((item) => {
          if (item.type !== 'note') return null;
          const selected = selectedId === item.id;
          return (
            <div
              key={item.id}
              className={cn(
                'absolute z-10 cursor-move rounded-md border bg-card/95 shadow-lg transition-colors',
                selected ? 'border-accent ring-2 ring-accent/30' : 'border-border/70'
              )}
              style={{ left: item.x, top: item.y, width: item.w, height: item.h }}
              onPointerDown={(event) => handleItemPointerDown(event, item)}
            >
              <div
                className="absolute inset-x-0 top-0 h-6 cursor-move rounded-t-md border-b border-border/50 bg-muted/40"
                onPointerDown={(event) => handleItemPointerDown(event, item)}
              />
              <textarea
                value={item.text}
                onChange={(event) => updateNoteText(item.id, event.target.value)}
                className="h-full w-full resize-none rounded-md border-0 bg-transparent px-3 pb-3 pt-8 text-sm leading-snug text-foreground outline-none placeholder:text-muted-foreground"
                placeholder="Idea…"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
};
