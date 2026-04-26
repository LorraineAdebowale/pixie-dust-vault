import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { MousePointer2, StickyNote, Square, Circle, ArrowRight, Trash2, Type, Palette, Hand, GripHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';

type CanvasTool = 'pan' | 'select' | 'note' | 'rect' | 'ellipse' | 'arrow' | 'text';

type ResizeHandle = 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w';
type ArrowEndpoint = 'start' | 'end';

const NOTE_COLORS = [
  { name: 'yellow', bg: 'hsl(48 96% 76% / 0.95)', border: 'hsl(45 90% 55%)' },
  { name: 'pink', bg: 'hsl(340 82% 82% / 0.95)', border: 'hsl(340 75% 60%)' },
  { name: 'blue', bg: 'hsl(210 90% 80% / 0.95)', border: 'hsl(210 80% 55%)' },
  { name: 'green', bg: 'hsl(140 60% 75% / 0.95)', border: 'hsl(140 55% 45%)' },
  { name: 'purple', bg: 'hsl(270 70% 82% / 0.95)', border: 'hsl(270 60% 60%)' },
  { name: 'default', bg: 'hsl(var(--card) / 0.95)', border: 'hsl(var(--border))' },
];

type CanvasItem =
  | { id: string; type: 'note'; x: number; y: number; w: number; h: number; text: string; color?: string }
  | { id: string; type: 'text'; x: number; y: number; w: number; h: number; text: string; fontSize?: number; fontFamily?: TextFont; color?: string }
  | { id: string; type: 'rect' | 'ellipse'; x: number; y: number; w: number; h: number; color?: string }
  | { id: string; type: 'arrow'; x1: number; y1: number; x2: number; y2: number };

type TextFont = 'sans' | 'serif' | 'mono';

const TEXT_FONTS: Array<{ id: TextFont; label: string; value: string }> = [
  { id: 'sans', label: 'Sans', value: 'ui-sans-serif, system-ui, sans-serif' },
  { id: 'serif', label: 'Serif', value: 'ui-serif, Georgia, serif' },
  { id: 'mono', label: 'Mono', value: 'ui-monospace, SFMono-Regular, monospace' },
];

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
  { id: 'pan', icon: Hand, label: 'Pan / scroll canvas' },
  { id: 'select', icon: MousePointer2, label: 'Select & move items' },
  { id: 'note', icon: StickyNote, label: 'Sticky note' },
  { id: 'text', icon: Type, label: 'Free text' },
  { id: 'rect', icon: Square, label: 'Rectangle' },
  { id: 'ellipse', icon: Circle, label: 'Ellipse' },
  { id: 'arrow', icon: ArrowRight, label: 'Arrow' },
];

const MIN_SIZE = 40;

export const NoteCanvas = ({ value, onChange }: Props) => {
  const initialItems = useMemo<CanvasItem[]>(() => (isCanvasSnapshot(value) ? value.items : []), []);
  const [items, setItems] = useState<CanvasItem[]>(initialItems);
  const [tool, setTool] = useState<CanvasTool>('select');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<CanvasItem | null>(null);
  const [showColors, setShowColors] = useState(false);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    id?: string;
    startX: number;
    startY: number;
    clientStartX?: number;
    clientStartY?: number;
    moved?: boolean;
    focusTarget?: HTMLTextAreaElement | null;
    item?: CanvasItem;
    draftType?: CanvasTool;
    resize?: ResizeHandle;
    arrowEnd?: ArrowEndpoint;
  } | null>(null);
  const draftRef = useRef<CanvasItem | null>(null);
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

  const selectedItem = items.find((i) => i.id === selectedId) ?? null;

  // Convert a pointer event into surface coordinates. We use the scrollable
  // container's bounding rect and add scrollLeft/Top so coordinates stay
  // correct after the user pans the canvas.
  const pointFromClient = (clientX: number, clientY: number) => {
    const el = canvasRef.current;
    const rect = el?.getBoundingClientRect();
    return {
      x: clientX - (rect?.left ?? 0) + (el?.scrollLeft ?? 0),
      y: clientY - (rect?.top ?? 0) + (el?.scrollTop ?? 0),
    };
  };

  const pointFromEvent = (event: React.PointerEvent) => pointFromClient(event.clientX, event.clientY);

  const beginCanvasInteraction = (
    event: React.PointerEvent,
    drag: Omit<NonNullable<typeof dragRef.current>, 'pointerId'>,
  ) => {
    dragRef.current = { ...drag, pointerId: event.pointerId };
    try {
      canvasRef.current?.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture can fail in a few mobile browser edge cases; dragging
      // still works while the pointer stays over the canvas.
    }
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
      color: 'yellow',
    };
    setItems((prev) => [...prev, note]);
    setSelectedId(note.id);
    setTool('select');
  };

  const addText = (x: number, y: number) => {
    const text: CanvasItem = {
      id: createId(),
      type: 'text',
      x: Math.max(8, x - 60),
      y: Math.max(8, y - 12),
      w: 200,
      h: 40,
      text: 'Text',
      fontSize: 18,
    };
    setItems((prev) => [...prev, text]);
    setSelectedId(text.id);
    setTool('select');
  };

  const handleCanvasPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    // Ignore clicks that originate on an actual item (note/text/shape/handle).
    // Items are tagged with data-canvas-item; everything else (surface, dot
    // grid, the scroll container itself) counts as a background click.
    const targetEl = event.target as HTMLElement;
    if (targetEl.closest('[data-canvas-item]')) return;
    if (tool === 'pan') return; // let the browser handle scrolling
    const point = pointFromEvent(event);
    setSelectedId(null);
    setShowColors(false);

    if (tool === 'note') return addNote(point.x, point.y);
    if (tool === 'text') return addText(point.x, point.y);

    if (tool === 'rect' || tool === 'ellipse') {
      const shape: CanvasItem = { id: createId(), type: tool, x: point.x, y: point.y, w: 1, h: 1 };
      draftRef.current = shape;
      setDraft(shape);
      beginCanvasInteraction(event, { startX: point.x, startY: point.y, draftType: tool });
      return;
    }

    if (tool === 'arrow') {
      const arrow: CanvasItem = { id: createId(), type: 'arrow', x1: point.x, y1: point.y, x2: point.x, y2: point.y };
      draftRef.current = arrow;
      setDraft(arrow);
      beginCanvasInteraction(event, { startX: point.x, startY: point.y, draftType: tool });
    }
  };

  const handleItemPointerDown = (event: React.PointerEvent, item: CanvasItem) => {
    if (tool !== 'select') return;
    event.stopPropagation();
    const point = pointFromEvent(event);
    setSelectedId(item.id);
    beginCanvasInteraction(event, { id: item.id, startX: point.x, startY: point.y, item });
  };

  // Drag-or-edit handler for note/text bodies. Begins a drag on pointerdown but
  // only commits movement after the pointer travels >5px. A short tap focuses
  // the textarea instead so users can still type. Works for mouse + touch.
  const TAP_THRESHOLD = 5;
  const handleBodyPointerDown = (
    event: React.PointerEvent<HTMLDivElement>,
    item: CanvasItem,
  ) => {
    if (tool !== 'select') return;
    // If the textarea is already focused (user is editing), don't start a drag.
    const target = event.target as HTMLElement;
    const usingDragHandle = Boolean(target.closest('[data-drag-handle]'));
    const active = document.activeElement as HTMLElement | null;
    if (!usingDragHandle && active && event.currentTarget.contains(active) && active.tagName === 'TEXTAREA') {
      return;
    }
    event.stopPropagation();
    event.preventDefault();
    const point = pointFromEvent(event);
    const focusTarget = (target.closest('textarea') ?? event.currentTarget.querySelector('textarea')) as HTMLTextAreaElement | null;
    setSelectedId(item.id);
    beginCanvasInteraction(event, {
      id: item.id,
      startX: point.x,
      startY: point.y,
      clientStartX: event.clientX,
      clientStartY: event.clientY,
      moved: false,
      focusTarget,
      item,
    });
  };

  const handleResizeStart = (event: React.PointerEvent, item: CanvasItem, handle: ResizeHandle) => {
    event.stopPropagation();
    event.preventDefault();
    const point = pointFromEvent(event);
    setSelectedId(item.id);
    beginCanvasInteraction(event, { id: item.id, startX: point.x, startY: point.y, item, resize: handle });
  };

  const handleArrowEndpointStart = (event: React.PointerEvent, item: CanvasItem, end: ArrowEndpoint) => {
    event.stopPropagation();
    event.preventDefault();
    const point = pointFromEvent(event);
    setSelectedId(item.id);
    beginCanvasInteraction(event, { id: item.id, startX: point.x, startY: point.y, item, arrowEnd: end });
  };

  const applyResize = (item: CanvasItem, handle: ResizeHandle, dx: number, dy: number): CanvasItem => {
    if (item.type === 'arrow') return item;
    let { x, y, w, h } = item;
    if (handle.includes('e')) w = Math.max(MIN_SIZE, item.w + dx);
    if (handle.includes('s')) h = Math.max(MIN_SIZE, item.h + dy);
    if (handle.includes('w')) {
      const newW = Math.max(MIN_SIZE, item.w - dx);
      x = item.x + (item.w - newW);
      w = newW;
    }
    if (handle.includes('n')) {
      const newH = Math.max(MIN_SIZE, item.h - dy);
      y = item.y + (item.h - newH);
      h = newH;
    }
    return { ...item, x, y, w, h };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    if (event.pointerId !== drag.pointerId) return;
    event.preventDefault();
    const point = pointFromEvent(event);
    const dx = point.x - drag.startX;
    const dy = point.y - drag.startY;

    if (
      drag.clientStartX !== undefined &&
      drag.clientStartY !== undefined &&
      Math.hypot(event.clientX - drag.clientStartX, event.clientY - drag.clientStartY) > TAP_THRESHOLD
    ) {
      drag.moved = true;
    }

    if (drag.draftType && draftRef.current) {
      if (draftRef.current.type === 'arrow') {
        const next = { ...draftRef.current, x2: point.x, y2: point.y };
        draftRef.current = next;
        setDraft(next);
      } else {
        const next = { ...draftRef.current, ...normalizeBox(drag.startX, drag.startY, dx, dy) };
        draftRef.current = next;
        setDraft(next);
      }
      return;
    }

    if (drag.id && drag.item) {
      setItems((prev) =>
        prev.map((item) => {
          if (item.id !== drag.id) return item;
          // Resize
          if (drag.resize && drag.item && drag.item.type !== 'arrow') {
            return applyResize(drag.item, drag.resize, dx, dy);
          }
          // Arrow endpoint drag
          if (drag.arrowEnd && item.type === 'arrow' && drag.item?.type === 'arrow') {
            if (drag.arrowEnd === 'start') {
              return { ...item, x1: drag.item.x1 + dx, y1: drag.item.y1 + dy };
            }
            return { ...item, x2: drag.item.x2 + dx, y2: drag.item.y2 + dy };
          }
          // Move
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
    const drag = dragRef.current;
    if (drag && event.pointerId !== drag.pointerId) return;

    const finalDraft = draftRef.current;
    if (finalDraft) {
      const shouldCommit =
        finalDraft.type === 'arrow'
          ? Math.hypot(finalDraft.x2 - finalDraft.x1, finalDraft.y2 - finalDraft.y1) > 8
          : finalDraft.w > 8 && finalDraft.h > 8;
      if (shouldCommit) {
        setItems((prev) => [...prev, finalDraft]);
        setSelectedId(finalDraft.id);
      }
      draftRef.current = null;
      setDraft(null);
      setTool('select');
    }

    if (drag?.focusTarget && !drag.moved) {
      window.setTimeout(() => {
        drag.focusTarget?.focus();
      }, 0);
    }

    dragRef.current = null;
    try {
      canvasRef.current?.releasePointerCapture(event.pointerId);
    } catch {
      // noop
    }
  };

  const updateText = (id: string, text: string) => {
    setItems((prev) => prev.map((item) => (item.id === id && (item.type === 'note' || item.type === 'text') ? { ...item, text } : item)));
  };

  const updateColor = (id: string, color: string) => {
    setItems((prev) => prev.map((item) => (item.id === id && item.type !== 'arrow' ? { ...item, color } : item)));
  };

  const updateFontSize = (id: string, fontSize: number) => {
    setItems((prev) => prev.map((item) => (item.id === id && item.type === 'text' ? { ...item, fontSize } : item)));
  };

  const updateTextFont = (id: string, fontFamily: TextFont) => {
    setItems((prev) => prev.map((item) => (item.id === id && item.type === 'text' ? { ...item, fontFamily } : item)));
  };

  const deleteSelected = () => {
    if (!selectedId) return;
    setItems((prev) => prev.filter((item) => item.id !== selectedId));
    setSelectedId(null);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!selectedId) return;
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT' || target.isContentEditable)) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteSelected();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedId]);

  const renderResizeHandles = (item: Extract<CanvasItem, { w: number }>) => {
    const handles: Array<{ h: ResizeHandle; style: React.CSSProperties; cursor: string }> = [
      { h: 'nw', style: { left: -4, top: -4 }, cursor: 'nwse-resize' },
      { h: 'ne', style: { right: -4, top: -4 }, cursor: 'nesw-resize' },
      { h: 'sw', style: { left: -4, bottom: -4 }, cursor: 'nesw-resize' },
      { h: 'se', style: { right: -4, bottom: -4 }, cursor: 'nwse-resize' },
      { h: 'n', style: { left: '50%', top: -4, transform: 'translateX(-50%)' }, cursor: 'ns-resize' },
      { h: 's', style: { left: '50%', bottom: -4, transform: 'translateX(-50%)' }, cursor: 'ns-resize' },
      { h: 'e', style: { right: -4, top: '50%', transform: 'translateY(-50%)' }, cursor: 'ew-resize' },
      { h: 'w', style: { left: -4, top: '50%', transform: 'translateY(-50%)' }, cursor: 'ew-resize' },
    ];
    return handles.map(({ h, style, cursor }) => (
      <div
        key={h}
        onPointerDown={(e) => handleResizeStart(e, item, h)}
        className="absolute z-30 h-2.5 w-2.5 rounded-sm border border-background bg-accent shadow"
        style={{ ...style, cursor }}
      />
    ));
  };

  const renderShape = (item: CanvasItem, isDraft = false) => {
    const selected = selectedId === item.id && !isDraft;

    if (item.type === 'rect' || item.type === 'ellipse') {
      const colorMeta = NOTE_COLORS.find((c) => c.name === item.color);
      const fill = colorMeta ? colorMeta.bg : 'hsl(var(--primary) / 0.1)';
      const stroke = colorMeta ? colorMeta.border : 'hsl(var(--primary))';
      const strokeColor = selected ? 'hsl(var(--accent))' : stroke;

      if (item.type === 'rect') {
        return (
          <rect
            key={item.id}
            data-canvas-item
            x={item.x}
            y={item.y}
            width={item.w}
            height={item.h}
            rx={6}
            fill={fill}
            stroke={strokeColor}
            strokeWidth={selected ? 2.5 : 1.8}
            className="cursor-move transition-colors"
            onPointerDown={(event) => handleItemPointerDown(event, item)}
          />
        );
      }
      return (
        <ellipse
          key={item.id}
          data-canvas-item
          cx={item.x + item.w / 2}
          cy={item.y + item.h / 2}
          rx={item.w / 2}
          ry={item.h / 2}
          fill={fill}
          stroke={strokeColor}
          strokeWidth={selected ? 2.5 : 1.8}
          className="cursor-move transition-colors"
          onPointerDown={(event) => handleItemPointerDown(event, item)}
        />
      );
    }

    if (item.type === 'arrow') {
      return (
        <g key={item.id} data-canvas-item>
          <line
            x1={item.x1}
            y1={item.y1}
            x2={item.x2}
            y2={item.y2}
            className={cn('cursor-move stroke-primary', selected && 'stroke-accent')}
            strokeWidth={selected ? 3 : 2}
            markerEnd="url(#canvas-arrowhead)"
            onPointerDown={(event) => handleItemPointerDown(event, item)}
          />
          {selected && !isDraft && (
            <>
              <circle
                cx={item.x1}
                cy={item.y1}
                r={6}
                className="fill-accent stroke-background"
                strokeWidth={1.5}
                style={{ cursor: 'grab' }}
                onPointerDown={(e) => handleArrowEndpointStart(e, item, 'start')}
              />
              <circle
                cx={item.x2}
                cy={item.y2}
                r={6}
                className="fill-accent stroke-background"
                strokeWidth={1.5}
                style={{ cursor: 'grab' }}
                onPointerDown={(e) => handleArrowEndpointStart(e, item, 'end')}
              />
            </>
          )}
        </g>
      );
    }

    return null;
  };

  const canShowColors =
    selectedItem && (selectedItem.type === 'note' || selectedItem.type === 'text' || selectedItem.type === 'rect' || selectedItem.type === 'ellipse');

  // Pan tool = browser scrolls the surface (touch/trackpad/wheel pan), and
  // items become non-interactive so a finger drag anywhere pans the canvas.
  // Select tool = items are draggable; surface scrolling is disabled so the
  // touch gesture moves the item rather than the canvas.
  const allowScroll = tool === 'pan';
  const itemsInteractive = tool !== 'pan';
  const SURFACE_W = 4000;
  const SURFACE_H = 3000;

  return (
    <div className="absolute inset-0 h-full min-h-[480px] w-full overflow-hidden bg-background">
      {/* Toolbar — sits in the canvas viewport (outside the scrolling surface)
          so it stays visible no matter how the user pans. Wraps on narrow
          screens so every tool is reachable on mobile. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex justify-center px-2 pt-2 sm:justify-start sm:px-3 sm:pt-3">
        <div className="pointer-events-auto flex max-w-full flex-wrap items-center gap-1 rounded-md border border-border/70 bg-card/95 p-1 shadow-lg backdrop-blur">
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
        <div className="mx-1 h-5 w-px bg-border" />
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-8 w-8 p-0"
          title="Color"
          onClick={() => setShowColors((s) => !s)}
          disabled={!canShowColors}
        >
          <Palette className="h-4 w-4" />
        </Button>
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
      </div>


      {showColors && canShowColors && (
        <div className="absolute inset-x-0 top-16 z-30 flex justify-center px-2 sm:left-3 sm:right-auto sm:justify-start sm:px-0">
          <div className="flex items-center gap-1 rounded-md border border-border/70 bg-card/95 p-1.5 shadow-lg backdrop-blur">
            {NOTE_COLORS.map((c) => (
              <button
                key={c.name}
                type="button"
                title={c.name}
                onClick={() => selectedId && updateColor(selectedId, c.name)}
                className="h-6 w-6 rounded-full border-2 border-border transition-transform hover:scale-110"
                style={{ background: c.bg }}
              />
            ))}
          </div>
        </div>
      )}

      {selectedItem?.type === 'text' && (
        <div className="absolute inset-x-0 top-16 z-30 flex max-w-full flex-wrap items-center gap-2 rounded-none border-0 bg-transparent px-2 sm:left-3 sm:right-auto sm:inset-x-auto sm:max-w-[calc(100vw-1.5rem)] sm:rounded-md sm:border sm:border-border/70 sm:bg-card/95 sm:px-2 sm:py-1 sm:shadow-lg sm:backdrop-blur">
          <div className="mx-auto flex max-w-full flex-wrap items-center gap-2 rounded-md border border-border/70 bg-card/95 px-2 py-1 shadow-lg backdrop-blur sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none sm:backdrop-blur-0">
          <span className="text-xs text-muted-foreground">Size</span>
          <input
            type="range"
            min={12}
            max={64}
            value={selectedItem.fontSize ?? 18}
            onChange={(e) => updateFontSize(selectedItem.id, Number(e.target.value))}
            className="h-1 w-32 cursor-pointer accent-primary"
          />
          <span className="w-8 text-right text-xs tabular-nums text-foreground">{selectedItem.fontSize ?? 18}</span>
          <div className="h-5 w-px bg-border" />
          {TEXT_FONTS.map((font) => (
            <button
              key={font.id}
              type="button"
              onClick={() => updateTextFont(selectedItem.id, font.id)}
              className={cn(
                'rounded-sm px-2 py-1 text-xs text-foreground transition-colors hover:bg-secondary',
                (selectedItem.fontFamily ?? 'sans') === font.id && 'bg-secondary'
              )}
              style={{ fontFamily: font.value }}
            >
              {font.label}
            </button>
          ))}
        </div>
      )}

      <div
        ref={canvasRef}
        className={cn(
          'relative h-full min-h-[480px] w-full bg-background',
          allowScroll ? 'overflow-auto touch-pan-x touch-pan-y overscroll-contain' : 'overflow-hidden touch-none',
          tool === 'pan' ? 'cursor-grab active:cursor-grabbing' : tool === 'select' ? 'cursor-default' : 'cursor-crosshair'
        )}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <div
          className="relative"
          style={{ width: SURFACE_W, height: SURFACE_H }}
        >
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,hsl(var(--border))_1px,transparent_0)] [background-size:24px_24px] opacity-40" />

        <svg className="pointer-events-none absolute inset-0" width={SURFACE_W} height={SURFACE_H}>
          <defs>
            <marker id="canvas-arrowhead" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto" markerUnits="strokeWidth">
              <path d="M0,0 L0,6 L9,3 z" className="fill-primary" />
            </marker>
          </defs>
          <g className={itemsInteractive ? 'pointer-events-auto' : 'pointer-events-none'}>
            {items.filter((item) => item.type === 'rect' || item.type === 'ellipse' || item.type === 'arrow').map((item) => renderShape(item))}
            {draft && (draft.type === 'rect' || draft.type === 'ellipse' || draft.type === 'arrow') && renderShape(draft, true)}
          </g>
        </svg>

        {/* Resize handles for selected shape (rect/ellipse) */}
        {selectedItem && (selectedItem.type === 'rect' || selectedItem.type === 'ellipse') && (
          <div
            className="pointer-events-none absolute z-20"
            style={{ left: selectedItem.x, top: selectedItem.y, width: selectedItem.w, height: selectedItem.h }}
          >
            <div className="pointer-events-auto absolute inset-0">{renderResizeHandles(selectedItem)}</div>
          </div>
        )}

        {/* Notes */}
        {items.map((item) => {
          if (item.type !== 'note') return null;
          const selected = selectedId === item.id;
          const colorMeta = NOTE_COLORS.find((c) => c.name === item.color) ?? NOTE_COLORS[0];
          const isEditing = selected && document.activeElement?.tagName === 'TEXTAREA';
          return (
            <div
              key={item.id}
              data-canvas-item
              className={cn(
                'absolute z-10 select-none rounded-md border shadow-lg transition-shadow',
                selected ? 'ring-2 ring-accent/50' : '',
                tool === 'select' ? 'cursor-move touch-none' : '',
                tool === 'pan' ? 'pointer-events-none' : ''
              )}
              style={{
                left: item.x,
                top: item.y,
                width: item.w,
                height: item.h,
                background: colorMeta.bg,
                borderColor: selected ? 'hsl(var(--accent))' : colorMeta.border,
              }}
              onPointerDown={(event) => handleBodyPointerDown(event, item)}
            >
              <div
                data-drag-handle
                className="absolute inset-x-0 top-0 z-10 flex h-7 cursor-move items-center justify-center rounded-t-md border-b border-border/40 bg-muted/20"
                title="Move note"
              >
                <GripHorizontal className="h-3.5 w-3.5 text-muted-foreground" />
              </div>
              <textarea
                value={item.text}
                onChange={(event) => updateText(item.id, event.target.value)}
                onFocus={() => setSelectedId(item.id)}
                readOnly={!selected}
                className={cn(
                  'h-full w-full resize-none rounded-md border-0 bg-transparent px-3 pb-3 pt-9 text-sm leading-snug text-foreground outline-none placeholder:text-muted-foreground',
                  selected ? 'cursor-text touch-auto select-text' : 'pointer-events-none'
                )}
                placeholder="Idea…"
              />
              {selected && renderResizeHandles(item)}
            </div>
          );
        })}

        {/* Free text */}
        {items.map((item) => {
          if (item.type !== 'text') return null;
          const selected = selectedId === item.id;
          const colorMeta = NOTE_COLORS.find((c) => c.name === item.color);
          const fontMeta = TEXT_FONTS.find((font) => font.id === item.fontFamily) ?? TEXT_FONTS[0];
          return (
            <div
              key={item.id}
              data-canvas-item
              className={cn(
                'absolute z-10 select-none rounded-sm',
                selected && 'ring-2 ring-accent/50',
                tool === 'select' ? 'cursor-move touch-none' : '',
                tool === 'pan' ? 'pointer-events-none' : ''
              )}
              style={{ left: item.x, top: item.y, width: item.w, height: item.h }}
              onPointerDown={(event) => handleBodyPointerDown(event, item)}
            >
              {selected && (
                <div
                  data-drag-handle
                  className="absolute -top-6 left-0 z-10 flex h-5 cursor-move items-center gap-1 rounded-sm border border-border/70 bg-card/95 px-1.5 text-muted-foreground shadow-sm"
                  title="Move text"
                >
                  <GripHorizontal className="h-3 w-3" />
                </div>
              )}
              <textarea
                value={item.text}
                onChange={(event) => updateText(item.id, event.target.value)}
                onFocus={() => setSelectedId(item.id)}
                readOnly={!selected}
                style={{
                  color: colorMeta ? colorMeta.border : 'hsl(var(--foreground))',
                  fontFamily: fontMeta.value,
                  fontSize: item.fontSize ?? 18,
                  lineHeight: 1.25,
                }}
                className={cn(
                  'h-full w-full resize-none border-0 bg-transparent p-1 font-medium outline-none placeholder:text-muted-foreground',
                  selected ? 'cursor-text touch-auto select-text' : 'pointer-events-none'
                )}
                placeholder="Type…"
              />
              {selected && renderResizeHandles(item)}
            </div>
          );
        })}
        </div>
      </div>
    </div>
  );
};
