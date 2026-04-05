'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import { useNotesStore } from '@/store/notesStore';
import { useToolStore } from '@/store/toolStore';
import { useFolderStore } from '@/store/folderStore';
import DrawingToolbar from '@/components/DrawingToolbar';
import type { StrokeData, TextElement, ShapeElement, ImageElement, CanvasSnapshot } from '@/types/drawing';
import type { CanvasSize } from '@/types';
import type { DrawingCanvasHandle } from '@/components/DrawingCanvas';

const DrawingCanvas = dynamic(() => import('@/components/DrawingCanvas'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center" style={{ backgroundColor: 'var(--canvas-bg)' }}>
      <span className="text-sm text-muted/60">Cargando canvas...</span>
    </div>
  ),
});

const SWIPE_THRESHOLD = 100;
const MIN_SIZE = 200;
const MAX_SIZE = 4000;

type ResizeEdge = 'left' | 'right' | 'top' | 'bottom' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export default function NotaPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const loadNote = useNotesStore((s) => s.loadNote);
  const currentNote = useNotesStore((s) => s.currentNote);
  const notes = useNotesStore((s) => s.notes);
  const renameNote = useNotesStore((s) => s.renameNote);
  const saveCanvas = useNotesStore((s) => s.saveCanvas);
  const isLoading = useNotesStore((s) => s.isLoading);

  const [editingTitle, setEditingTitle] = useState(false);
  const [titleValue, setTitleValue] = useState('');
  const titleInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<DrawingCanvasHandle>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  // Drawing state (persisted across note navigation)
  const tool = useToolStore((s) => s.tool);
  const setTool = useToolStore((s) => s.setTool);
  const color = useToolStore((s) => s.color);
  const setColor = useToolStore((s) => s.setColor);
  const size = useToolStore((s) => s.size);
  const setSize = useToolStore((s) => s.setSize);
  const style = useToolStore((s) => s.style);
  const setStyle = useToolStore((s) => s.setStyle);
  const eraserMode = useToolStore((s) => s.eraserMode);
  const setEraserMode = useToolStore((s) => s.setEraserMode);
  const textSize = useToolStore((s) => s.textSize);
  const setTextSize = useToolStore((s) => s.setTextSize);
  const shapeType = useToolStore((s) => s.shapeType);
  const setShapeType = useToolStore((s) => s.setShapeType);
  const shapeSize = useToolStore((s) => s.shapeSize);
  const setShapeSize = useToolStore((s) => s.setShapeSize);
  const getCanvasSize = useFolderStore((s) => s.getCanvasSize);
  const setFolderCanvasSize = useFolderStore((s) => s.setCanvasSize);

  // Canvas size derived from current note's folder
  const canvasSize = currentNote ? getCanvasSize(currentNote.folderId) : null;
  const setCanvasSize = useCallback((size: CanvasSize | null) => {
    if (currentNote) setFolderCanvasSize(currentNote.folderId, size);
  }, [currentNote, setFolderCanvasSize]);

  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [isEmpty, setIsEmpty] = useState(true);
  const [resizeEnabled, setResizeEnabled] = useState(false);

  // Resize drag state
  const [resizingWidth, setResizingWidth] = useState<number | null>(null);
  const [resizingHeight, setResizingHeight] = useState<number | null>(null);
  const [isResizing, setIsResizing] = useState(false);
  const resizeRef = useRef<{ edge: ResizeEdge; startX: number; startY: number; startWidth: number; startHeight: number } | null>(null);

  const handleResizeStart = useCallback((e: React.PointerEvent, edge: ResizeEdge) => {
    e.stopPropagation();
    e.preventDefault();
    const card = cardRef.current;
    if (!card) return;
    const rect = card.getBoundingClientRect();
    resizeRef.current = { edge, startX: e.clientX, startY: e.clientY, startWidth: rect.width, startHeight: rect.height };
    setIsResizing(true);
    setResizingWidth(rect.width);
    setResizingHeight(rect.height);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }, []);

  const handleResizeMove = useCallback((e: React.PointerEvent) => {
    if (!resizeRef.current) return;
    const { edge, startX, startY, startWidth, startHeight } = resizeRef.current;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    let newW = startWidth;
    let newH = startHeight;

    // Width changes
    if (edge.includes('right')) newW = startWidth + dx;
    if (edge.includes('left')) newW = startWidth - dx;

    // Height changes
    if (edge.includes('bottom')) newH = startHeight + dy;
    if (edge.includes('top')) newH = startHeight - dy;

    newW = Math.min(MAX_SIZE, Math.max(MIN_SIZE, newW));
    newH = Math.min(MAX_SIZE, Math.max(MIN_SIZE, newH));

    // Only update the dimensions relevant to the edge
    if (edge === 'left' || edge === 'right') {
      setResizingWidth(newW);
    } else if (edge === 'top' || edge === 'bottom') {
      setResizingHeight(newH);
    } else {
      setResizingWidth(newW);
      setResizingHeight(newH);
    }
  }, []);

  const handleResizeEnd = useCallback(() => {
    if (!resizeRef.current) return;
    const w = resizingWidth ? Math.round(resizingWidth) : canvasSize?.width;
    const h = resizingHeight ? Math.round(resizingHeight) : canvasSize?.height;
    resizeRef.current = null;
    setIsResizing(false);
    setResizingWidth(null);
    setResizingHeight(null);
    if (w && h) {
      setCanvasSize({ width: w, height: h });
    }
  }, [resizingWidth, resizingHeight, canvasSize, setCanvasSize]);

  // Swipe/drag state (vertical — up for next, down for prev)
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isAnimatingOut, setIsAnimatingOut] = useState(false);
  const dragStartRef = useRef<{ y: number } | null>(null);

  // Debounced save
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Track texts alongside strokes for snapshot saving
  const textsRef = useRef<TextElement[]>([]);
  const strokesRef = useRef<StrokeData[]>([]);
  const shapesRef = useRef<ShapeElement[]>([]);
  const imagesRef = useRef<ImageElement[]>([]);

  const scheduleSave = useCallback(() => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      const snapshot: CanvasSnapshot = {
        strokes: strokesRef.current,
        texts: textsRef.current.length > 0 ? textsRef.current : undefined,
        shapes: shapesRef.current.length > 0 ? shapesRef.current : undefined,
        images: imagesRef.current.length > 0 ? imagesRef.current : undefined,
        version: 2,
      };
      saveCanvas(id, snapshot as unknown as Record<string, unknown>);
    }, 1500);
  }, [id, saveCanvas]);

  const handleStrokesChange = useCallback((strokes: StrokeData[]) => {
    strokesRef.current = strokes;
    queueMicrotask(() => setIsEmpty(strokes.length === 0 && textsRef.current.length === 0 && shapesRef.current.length === 0 && imagesRef.current.length === 0));
    scheduleSave();
  }, [scheduleSave]);

  const handleTextsChange = useCallback((texts: TextElement[]) => {
    textsRef.current = texts;
    queueMicrotask(() => setIsEmpty(strokesRef.current.length === 0 && texts.length === 0 && shapesRef.current.length === 0 && imagesRef.current.length === 0));
    scheduleSave();
  }, [scheduleSave]);

  const handleShapesChange = useCallback((shapes: ShapeElement[]) => {
    shapesRef.current = shapes;
    queueMicrotask(() => setIsEmpty(strokesRef.current.length === 0 && textsRef.current.length === 0 && shapes.length === 0 && imagesRef.current.length === 0));
    scheduleSave();
  }, [scheduleSave]);

  const handleImagesChange = useCallback((images: ImageElement[]) => {
    imagesRef.current = images;
    queueMicrotask(() => setIsEmpty(strokesRef.current.length === 0 && textsRef.current.length === 0 && shapesRef.current.length === 0 && images.length === 0));
    scheduleSave();
  }, [scheduleSave]);

  useEffect(() => {
    if (id) loadNote(id);
  }, [id, loadNote]);

  useEffect(() => {
    if (editingTitle && titleInputRef.current) {
      titleInputRef.current.focus();
      titleInputRef.current.select();
    }
  }, [editingTitle]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const currentIndex = notes.findIndex((n) => n.id === id);
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex < notes.length - 1;

  // Navigate: card flies out vertically, then route changes
  const navigateTo = useCallback((noteId: string, direction: 'up' | 'down') => {
    setIsAnimatingOut(true);
    setDragY(direction === 'up' ? -window.innerHeight : window.innerHeight);
    setTimeout(() => {
      router.push(`/nota/${noteId}`);
      setDragY(0);
      setIsAnimatingOut(false);
    }, 350);
  }, [router]);

  // Drag handlers — vertical drag in both directions
  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if (isAnimatingOut || isResizing) return;
    // Only hand tool can swipe between notes
    if (tool !== 'hand') return;

    dragStartRef.current = { y: e.clientY };
    setIsDragging(true);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }, [isAnimatingOut, isResizing, tool]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!dragStartRef.current || isAnimatingOut) return;
    const deltaY = e.clientY - dragStartRef.current.y;
    if (deltaY < 0 && !hasNext) {
      setDragY(deltaY * 0.2);
    } else if (deltaY > 0 && !hasPrev) {
      setDragY(deltaY * 0.2);
    } else {
      setDragY(deltaY);
    }
  }, [isAnimatingOut, hasNext, hasPrev]);

  const handlePointerUp = useCallback(() => {
    if (!dragStartRef.current) return;
    const delta = dragY;
    dragStartRef.current = null;
    setIsDragging(false);

    if (delta < -SWIPE_THRESHOLD && hasNext) {
      navigateTo(notes[currentIndex + 1].id, 'up');
    } else if (delta > SWIPE_THRESHOLD && hasPrev) {
      navigateTo(notes[currentIndex - 1].id, 'down');
    } else {
      setDragY(0);
    }
  }, [dragY, hasNext, hasPrev, notes, currentIndex, navigateTo]);

  const handleRenameSubmit = async () => {
    if (titleValue.trim() && titleValue.trim() !== currentNote?.nombre) {
      await renameNote(id, titleValue.trim());
    }
    setEditingTitle(false);
  };

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleDateString('es-ES', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  const getInitialStrokes = (): StrokeData[] => {
    if (!currentNote?.canvas_snapshot) return [];
    const snap = currentNote.canvas_snapshot as unknown as CanvasSnapshot;
    if (snap.version === 2 && Array.isArray(snap.strokes)) {
      return snap.strokes;
    }
    return [];
  };

  const getInitialTexts = (): TextElement[] => {
    if (!currentNote?.canvas_snapshot) return [];
    const snap = currentNote.canvas_snapshot as unknown as CanvasSnapshot;
    if (snap.version === 2 && Array.isArray(snap.texts)) {
      return snap.texts;
    }
    return [];
  };

  const getInitialShapes = (): ShapeElement[] => {
    if (!currentNote?.canvas_snapshot) return [];
    const snap = currentNote.canvas_snapshot as unknown as CanvasSnapshot;
    if (snap.version === 2 && Array.isArray(snap.shapes)) {
      return snap.shapes;
    }
    return [];
  };

  const getInitialImages = (): ImageElement[] => {
    if (!currentNote?.canvas_snapshot) return [];
    const snap = currentNote.canvas_snapshot as unknown as CanvasSnapshot;
    if (snap.version === 2 && Array.isArray(snap.images)) {
      return snap.images;
    }
    return [];
  };

  // Sync isEmpty when note loads
  useEffect(() => {
    setIsEmpty(getInitialStrokes().length === 0 && getInitialTexts().length === 0 && getInitialShapes().length === 0 && getInitialImages().length === 0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentNote?.id]);

  const handleUndo = () => canvasRef.current?.undo();
  const handleRedo = () => canvasRef.current?.redo();

  useEffect(() => {
    const interval = setInterval(() => {
      if (canvasRef.current) {
        setCanUndo(canvasRef.current.canUndo);
        setCanRedo(canvasRef.current.canRedo);
      }
    }, 200);
    return () => clearInterval(interval);
  }, []);

  // Guard: wait until currentNote matches the route id
  const noteReady = !isLoading && currentNote && currentNote.id === id;

  if (!noteReady) {
    return (
      <div className="flex h-full items-center justify-center">
        <span className="text-sm text-muted/60">
          {isLoading ? 'Cargando nota...' : !currentNote ? 'Nota no encontrada' : 'Cargando nota...'}
        </span>
      </div>
    );
  }

  // Card swap: current card slides away, peek card slides in from behind
  const dragProgress = Math.min(Math.abs(dragY) / 400, 1);
  const cardOpacity = 1 - dragProgress * 0.3;
  const cardTransform = `translateY(${dragY}px)`;
  const cardTransition = isDragging ? 'none' : 'transform 0.35s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.35s ease';

  // Determine which peek card to show
  const peekDirection = dragY < 0 ? 'next' : dragY > 0 ? 'prev' : null;
  const peekNote = peekDirection === 'next' && hasNext
    ? notes[currentIndex + 1]
    : peekDirection === 'prev' && hasPrev
      ? notes[currentIndex - 1]
      : null;

  // Peek card: starts slightly offset, slides to center as drag progresses
  const peekEntryY = dragY < 0 ? 30 * (1 - dragProgress) : -30 * (1 - dragProgress);
  const peekOpacity = Math.min(dragProgress * 2.5, 1);

  // Active card dimensions: resizing takes priority, then canvasSize, then default 1600x600
  const activeWidth = resizingWidth ?? canvasSize?.width ?? 1600;
  const activeHeight = resizingHeight ?? canvasSize?.height ?? 600;
  const hasFixedSize = activeWidth !== null || activeHeight !== null;

  return (
    <div className="flex h-full flex-col">
      {/* Main area */}
      <div className={`relative flex flex-1 items-center justify-center px-8 py-4 min-h-0 ${hasFixedSize ? 'overflow-auto' : 'overflow-hidden'}`}>

        {/* Peek card — slides in from behind as you drag */}
        {peekNote && (
          <div
            className="absolute inset-x-8 top-4 bottom-4 flex items-center justify-center pointer-events-none z-[1]"
            style={{
              opacity: peekOpacity,
              transform: `translateY(${peekEntryY}px)`,
              transition: isDragging ? 'none' : 'all 0.35s cubic-bezier(0.4, 0, 0.2, 1)',
            }}
          >
            <div
              className={`relative flex flex-col ${hasFixedSize ? 'flex-shrink-0' : 'flex-1 max-w-7xl h-full'}`}
              style={{
                width: canvasSize?.width ?? 1600,
                height: canvasSize?.height ?? 600,
                maxWidth: '100%',
                maxHeight: '100%',
              }}
            >
              <div className="absolute inset-0 translate-x-[10px] -translate-y-[8px]" style={{ filter: 'drop-shadow(0 4px 8px rgba(0,0,0,0.15))' }}>
                <div className="w-48 h-10 bg-shadow-color rounded-t-[1.2rem]" />
                <div className="bg-shadow-color rounded-[1.5rem] h-[calc(100%-1.2rem)] -mt-[4px]" />
              </div>
              <div className="relative flex flex-col h-full z-[1]">
                <div className="self-start">
                  <div
                      className="bg-card-bg rounded-t-[1.2rem] px-6 py-2.5 text-sm font-bold text-primary uppercase tracking-wide min-w-[180px] border-b-2"
                    style={{ borderBottomStyle: 'dashed', borderBottomColor: 'var(--muted)' }}
                  >
                    {peekNote.nombre}
                  </div>
                </div>
                <div className="flex flex-col flex-1 min-h-0 bg-card-bg rounded-[1.5rem] rounded-tl-none -mt-[2px] overflow-hidden">
                  <div className="flex-1 flex items-center justify-center">
                    <span className="text-sm text-muted/40">{peekNote.nombre}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Note card (current) */}
        <div
          ref={cardRef}
          className={`relative flex flex-col select-none z-[3] ${hasFixedSize ? 'flex-shrink-0' : 'flex-1 max-w-7xl h-full'}`}
          style={{
            transform: cardTransform,
            transition: isResizing ? 'none' : cardTransition,
            opacity: cardOpacity,
            cursor: isDragging ? 'grabbing' : undefined,
            ...(activeWidth ? { width: activeWidth, maxWidth: '100%' } : {}),
            ...(activeHeight ? { height: activeHeight, maxHeight: '100%' } : { height: '100%' }),
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          {/* Back layer */}
          <div className="absolute inset-0 translate-x-[10px] -translate-y-[8px]" style={{ filter: 'drop-shadow(0 4px 8px rgba(0,0,0,0.15))' }}>
            <div className="w-48 h-10 bg-shadow-color rounded-t-[1.2rem]" />
            <div className="bg-shadow-color rounded-[1.5rem] h-[calc(100%-1.2rem)] -mt-[4px]" />
          </div>

          {/* Front layer */}
          <div className="relative flex flex-col h-full z-[1]">
            {/* Title tab */}
            <div className="relative self-start z-10">
              {editingTitle ? (
                <input
                  ref={titleInputRef}
                  type="text"
                  value={titleValue}
                  onChange={(e) => setTitleValue(e.target.value)}
                  onBlur={handleRenameSubmit}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleRenameSubmit();
                    if (e.key === 'Escape') setEditingTitle(false);
                  }}
                  className="rounded-t-[1.2rem] px-6 py-2.5 text-sm font-bold text-muted uppercase tracking-wide outline-none min-w-[180px] border-b-2"
                  style={{ backgroundColor: 'var(--canvas-bg)', borderBottomStyle: 'dashed', borderBottomColor: 'var(--muted)' }}
                />
              ) : (
                <button
                  onClick={() => {
                    setEditingTitle(true);
                    setTitleValue(currentNote.nombre);
                  }}
                  className="rounded-t-[1.2rem] px-6 py-2.5 text-sm font-bold text-muted uppercase tracking-wide cursor-pointer min-w-[180px] text-left border-b-2"
                  style={{ backgroundColor: 'var(--canvas-bg)', borderBottomStyle: 'dashed', borderBottomColor: 'var(--muted)' }}
                >
                  {currentNote.nombre}
                </button>
              )}
            </div>

            {/* Card body */}
            <div className="relative flex flex-col flex-1 min-h-0 rounded-[1.5rem] rounded-tl-none -mt-[2px] overflow-visible" style={{ backgroundColor: 'var(--canvas-bg)' }}>
              <div className="relative flex-1 m-2 mt-1 overflow-hidden min-h-0 rounded-lg">
                <DrawingCanvas
                  ref={canvasRef}
                  key={id}
                  initialStrokes={getInitialStrokes()}
                  initialTexts={getInitialTexts()}
                  initialShapes={getInitialShapes()}
                  initialImages={getInitialImages()}
                  onStrokesChange={handleStrokesChange}
                  onTextsChange={handleTextsChange}
                  onShapesChange={handleShapesChange}
                  onImagesChange={handleImagesChange}
                  tool={tool}
                  color={color}
                  size={size}
                  textSize={textSize}
                  style={style}
                  eraserMode={eraserMode}
                  shapeType={shapeType}
                  shapeSize={shapeSize}
                  onToolChange={setTool}
                />
                {isEmpty && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src="/empty.svg"
                      alt="Nota vacía"
                      className="w-2/3 max-w-md opacity-60"
                    />
                  </div>
                )}

                {/* Resize handles — around the canvas, only when enabled */}
                {resizeEnabled && (<>
                {/* Left */}
                <div
                  className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize z-[10] group"
                  onPointerDown={(e) => handleResizeStart(e, 'left')}
                  onPointerMove={isResizing ? handleResizeMove : undefined}
                  onPointerUp={isResizing ? handleResizeEnd : undefined}
                  onPointerCancel={isResizing ? handleResizeEnd : undefined}
                >
                  <div className={`absolute inset-y-0 left-0 w-1 rounded-full transition-colors ${isResizing ? 'bg-accent/40' : 'bg-accent/20 group-hover:bg-accent/40'}`} />
                </div>
                {/* Right */}
                <div
                  className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize z-[10] group"
                  onPointerDown={(e) => handleResizeStart(e, 'right')}
                  onPointerMove={isResizing ? handleResizeMove : undefined}
                  onPointerUp={isResizing ? handleResizeEnd : undefined}
                  onPointerCancel={isResizing ? handleResizeEnd : undefined}
                >
                  <div className={`absolute inset-y-0 right-0 w-1 rounded-full transition-colors ${isResizing ? 'bg-accent/40' : 'bg-accent/20 group-hover:bg-accent/40'}`} />
                </div>
                {/* Top */}
                <div
                  className="absolute top-0 left-0 right-0 h-2 cursor-ns-resize z-[10] group"
                  onPointerDown={(e) => handleResizeStart(e, 'top')}
                  onPointerMove={isResizing ? handleResizeMove : undefined}
                  onPointerUp={isResizing ? handleResizeEnd : undefined}
                  onPointerCancel={isResizing ? handleResizeEnd : undefined}
                >
                  <div className={`absolute inset-x-0 top-0 h-1 rounded-full transition-colors ${isResizing ? 'bg-accent/40' : 'bg-accent/20 group-hover:bg-accent/40'}`} />
                </div>
                {/* Bottom */}
                <div
                  className="absolute bottom-0 left-0 right-0 h-2 cursor-ns-resize z-[10] group"
                  onPointerDown={(e) => handleResizeStart(e, 'bottom')}
                  onPointerMove={isResizing ? handleResizeMove : undefined}
                  onPointerUp={isResizing ? handleResizeEnd : undefined}
                  onPointerCancel={isResizing ? handleResizeEnd : undefined}
                >
                  <div className={`absolute inset-x-0 bottom-0 h-1 rounded-full transition-colors ${isResizing ? 'bg-accent/40' : 'bg-accent/20 group-hover:bg-accent/40'}`} />
                </div>
                {/* Corner: top-left */}
                <div
                  className="absolute top-0 left-0 w-3 h-3 cursor-nwse-resize z-[11]"
                  onPointerDown={(e) => handleResizeStart(e, 'top-left')}
                  onPointerMove={isResizing ? handleResizeMove : undefined}
                  onPointerUp={isResizing ? handleResizeEnd : undefined}
                  onPointerCancel={isResizing ? handleResizeEnd : undefined}
                />
                {/* Corner: top-right */}
                <div
                  className="absolute top-0 right-0 w-3 h-3 cursor-nesw-resize z-[11]"
                  onPointerDown={(e) => handleResizeStart(e, 'top-right')}
                  onPointerMove={isResizing ? handleResizeMove : undefined}
                  onPointerUp={isResizing ? handleResizeEnd : undefined}
                  onPointerCancel={isResizing ? handleResizeEnd : undefined}
                />
                {/* Corner: bottom-left */}
                <div
                  className="absolute bottom-0 left-0 w-3 h-3 cursor-nesw-resize z-[11]"
                  onPointerDown={(e) => handleResizeStart(e, 'bottom-left')}
                  onPointerMove={isResizing ? handleResizeMove : undefined}
                  onPointerUp={isResizing ? handleResizeEnd : undefined}
                  onPointerCancel={isResizing ? handleResizeEnd : undefined}
                />
                {/* Corner: bottom-right */}
                <div
                  className="absolute bottom-0 right-0 w-3 h-3 cursor-nwse-resize z-[11]"
                  onPointerDown={(e) => handleResizeStart(e, 'bottom-right')}
                  onPointerMove={isResizing ? handleResizeMove : undefined}
                  onPointerUp={isResizing ? handleResizeEnd : undefined}
                  onPointerCancel={isResizing ? handleResizeEnd : undefined}
                />
                </>)}
                {/* Date inside canvas area */}
                <div className="absolute bottom-1 right-2 pointer-events-none z-10">
                  <span className="text-xs font-medium text-muted/40">
                    {formatDate(currentNote.updated_at)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom bar */}
      <div className="bg-toolbar-bg border-t-2 px-4 py-2 flex justify-center flex-shrink-0 overflow-visible relative z-20" style={{ borderColor: 'var(--toolbar-border)' }}>
        <DrawingToolbar
          tool={tool}
          color={color}
          size={size}
          style={style}
          eraserMode={eraserMode}
          canvasSize={canvasSize}
          onToolChange={setTool}
          onColorChange={setColor}
          onSizeChange={setSize}
          onStyleChange={setStyle}
          onEraserModeChange={setEraserMode}
          onCanvasSizeChange={setCanvasSize}
          textSize={textSize}
          onTextSizeChange={setTextSize}
          shapeType={shapeType}
          onShapeTypeChange={setShapeType}
          shapeSize={shapeSize}
          onShapeSizeChange={setShapeSize}
          resizeEnabled={resizeEnabled}
          isResizing={isResizing}
          onResizeToggle={() => setResizeEnabled((v) => !v)}
          onUndo={handleUndo}
          onRedo={handleRedo}
          canUndo={canUndo}
          canRedo={canRedo}
        />
      </div>
    </div>
  );
}
