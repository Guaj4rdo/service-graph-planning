'use client';

import { useRef, useEffect, useCallback, useState, forwardRef, useImperativeHandle } from 'react';
import getStroke from 'perfect-freehand';
import type { StrokeData, TextElement, ShapeElement, ImageElement, ShapeType, DrawingTool, EraserMode } from '@/types/drawing';

function getOutlinePath(points: number[][]): Path2D {
  const path = new Path2D();
  if (points.length < 2) return path;

  path.moveTo(points[0][0], points[0][1]);

  for (let i = 1; i < points.length - 1; i++) {
    const xc = (points[i][0] + points[i + 1][0]) / 2;
    const yc = (points[i][1] + points[i + 1][1]) / 2;
    path.quadraticCurveTo(points[i][0], points[i][1], xc, yc);
  }

  const last = points[points.length - 1];
  path.lineTo(last[0], last[1]);
  path.closePath();
  return path;
}

function renderStroke(ctx: CanvasRenderingContext2D, stroke: StrokeData, offsetX = 0, offsetY = 0) {
  if (stroke.points.length < 2) return;

  ctx.save();

  if (offsetX !== 0 || offsetY !== 0) {
    ctx.translate(offsetX, offsetY);
  }

  if (stroke.isEraser) {
    ctx.globalCompositeOperation = 'destination-out';
  }

  if (stroke.style === 'solid' && !stroke.isEraser) {
    const outlinePoints = getStroke(stroke.points, {
      size: stroke.size,
      thinning: 0.5,
      smoothing: 0.5,
      streamline: 0.5,
    });
    const path = getOutlinePath(outlinePoints);
    ctx.fillStyle = stroke.color;
    ctx.fill(path);
  } else if (stroke.isEraser) {
    const outlinePoints = getStroke(stroke.points, {
      size: stroke.size * 3,
      thinning: 0,
      smoothing: 0.5,
      streamline: 0.5,
    });
    const path = getOutlinePath(outlinePoints);
    ctx.fillStyle = '#000';
    ctx.fill(path);
  } else {
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.size / 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (stroke.style === 'dashed') {
      ctx.setLineDash([stroke.size * 2, stroke.size]);
    } else if (stroke.style === 'dotted') {
      ctx.setLineDash([2, stroke.size * 1.5]);
    }

    ctx.beginPath();
    ctx.moveTo(stroke.points[0][0], stroke.points[0][1]);
    for (let i = 1; i < stroke.points.length; i++) {
      const prev = stroke.points[i - 1];
      const curr = stroke.points[i];
      const mx = (prev[0] + curr[0]) / 2;
      const my = (prev[1] + curr[1]) / 2;
      ctx.quadraticCurveTo(prev[0], prev[1], mx, my);
    }
    const last = stroke.points[stroke.points.length - 1];
    ctx.lineTo(last[0], last[1]);
    ctx.stroke();
  }

  ctx.restore();
}

// --- Markdown inline parser ---
interface MdSpan {
  text: string;
  bold: boolean;
  italic: boolean;
  strike: boolean;
  code: boolean;
}

interface MdLine {
  spans: MdSpan[];
  heading: number; // 0 = normal, 1-3 = h1-h3
  bullet: boolean;
  ordered: number; // 0 = not ordered, else the number
  indent: number;
}

function parseMdInline(raw: string): MdSpan[] {
  const spans: MdSpan[] = [];
  // Regex matches: `code`, **bold**, *italic*, ~~strike~~, or plain text
  const re = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|~~[^~]+~~|[^`*~]+|[`*~])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    let t = m[0];
    const span: MdSpan = { text: t, bold: false, italic: false, strike: false, code: false };
    if (t.startsWith('`') && t.endsWith('`') && t.length > 1) {
      span.text = t.slice(1, -1);
      span.code = true;
    } else if (t.startsWith('**') && t.endsWith('**') && t.length > 3) {
      span.text = t.slice(2, -2);
      span.bold = true;
    } else if (t.startsWith('*') && t.endsWith('*') && t.length > 1) {
      span.text = t.slice(1, -1);
      span.italic = true;
    } else if (t.startsWith('~~') && t.endsWith('~~') && t.length > 3) {
      span.text = t.slice(2, -2);
      span.strike = true;
    }
    if (span.text) spans.push(span);
  }
  return spans;
}

function parseMdLines(content: string): MdLine[] {
  return content.split('\n').map((raw) => {
    let heading = 0;
    let bullet = false;
    let ordered = 0;
    let indent = 0;
    let line = raw;

    // Headings
    const hm = line.match(/^(#{1,3})\s+(.*)/);
    if (hm) {
      heading = hm[1].length;
      line = hm[2];
    }
    // Unordered list
    else if (/^\s*[-*+]\s+/.test(line)) {
      const lm = line.match(/^(\s*)[-*+]\s+(.*)/);
      if (lm) {
        indent = lm[1].length;
        bullet = true;
        line = lm[2];
      }
    }
    // Ordered list
    else if (/^\s*\d+\.\s+/.test(line)) {
      const om = line.match(/^(\s*)(\d+)\.\s+(.*)/);
      if (om) {
        indent = om[1].length;
        ordered = parseInt(om[2], 10);
        line = om[3];
      }
    }

    return { spans: parseMdInline(line), heading, bullet, ordered, indent };
  });
}

function getSpanFont(span: MdSpan, baseSize: number, heading: number): string {
  let size = baseSize;
  if (heading === 1) size = baseSize * 1.6;
  else if (heading === 2) size = baseSize * 1.3;
  else if (heading === 3) size = baseSize * 1.1;

  const weight = (span.bold || heading > 0) ? 'bold ' : '';
  const style = span.italic ? 'italic ' : '';
  const family = span.code ? 'monospace' : 'sans-serif';
  return `${style}${weight}${size}px ${family}`;
}

function getLineHeight(baseSize: number, heading: number): number {
  let size = baseSize;
  if (heading === 1) size = baseSize * 1.6;
  else if (heading === 2) size = baseSize * 1.3;
  else if (heading === 3) size = baseSize * 1.1;
  return size * 1.3;
}

function renderMdLine(
  ctx: CanvasRenderingContext2D,
  mdLine: MdLine,
  x: number, y: number,
  baseSize: number, color: string,
): number {
  const lh = getLineHeight(baseSize, mdLine.heading);
  let cx = x;

  // Bullet / ordered prefix
  if (mdLine.bullet || mdLine.ordered > 0) {
    const indentPx = mdLine.indent * baseSize * 0.5;
    cx += indentPx;
    ctx.font = `${baseSize}px sans-serif`;
    ctx.fillStyle = color;
    const prefix = mdLine.bullet ? '•  ' : `${mdLine.ordered}.  `;
    ctx.fillText(prefix, cx, y);
    cx += ctx.measureText(prefix).width;
  }

  for (const span of mdLine.spans) {
    ctx.font = getSpanFont(span, baseSize, mdLine.heading);
    ctx.fillStyle = color;

    if (span.code) {
      // Code background
      const m = ctx.measureText(span.text);
      ctx.fillStyle = 'rgba(0,0,0,0.06)';
      ctx.fillRect(cx - 2, y - 1, m.width + 4, lh);
      ctx.fillStyle = color;
    }

    ctx.fillText(span.text, cx, y);

    if (span.strike) {
      const m = ctx.measureText(span.text);
      const strikeY = y + lh * 0.4;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, strikeY);
      ctx.lineTo(cx + m.width, strikeY);
      ctx.stroke();
    }

    cx += ctx.measureText(span.text).width;
  }

  // Heading underline for h1
  if (mdLine.heading === 1) {
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.2;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y + lh + 2);
    ctx.lineTo(cx, y + lh + 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    return lh + 6;
  }

  return lh;
}

function renderText(ctx: CanvasRenderingContext2D, text: TextElement) {
  ctx.save();
  ctx.textBaseline = 'top';
  const mdLines = parseMdLines(text.content);
  let cy = text.y;
  for (const mdLine of mdLines) {
    const lh = renderMdLine(ctx, mdLine, text.x, cy, text.fontSize, text.color);
    cy += lh;
  }
  ctx.restore();
}

function getTextBounds(ctx: CanvasRenderingContext2D, text: TextElement): { minX: number; minY: number; maxX: number; maxY: number } {
  ctx.save();
  const mdLines = parseMdLines(text.content);
  let maxW = 0;
  let totalH = 0;
  for (const mdLine of mdLines) {
    let lineW = 0;
    if (mdLine.bullet || mdLine.ordered > 0) {
      ctx.font = `${text.fontSize}px sans-serif`;
      const prefix = mdLine.bullet ? '•  ' : `${mdLine.ordered}.  `;
      lineW += ctx.measureText(prefix).width + mdLine.indent * text.fontSize * 0.5;
    }
    for (const span of mdLine.spans) {
      ctx.font = getSpanFont(span, text.fontSize, mdLine.heading);
      lineW += ctx.measureText(span.text).width;
    }
    if (lineW > maxW) maxW = lineW;
    totalH += getLineHeight(text.fontSize, mdLine.heading);
    if (mdLine.heading === 1) totalH += 6;
  }
  ctx.restore();
  return { minX: text.x, minY: text.y, maxX: text.x + maxW, maxY: text.y + totalH };
}

// Get bounding box of a stroke
function getStrokeBounds(stroke: StrokeData): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of stroke.points) {
    if (p[0] < minX) minX = p[0];
    if (p[1] < minY) minY = p[1];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] > maxY) maxY = p[1];
  }
  const pad = stroke.size;
  return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
}

// Check if a stroke's bounding box intersects a rectangle
function strokeIntersectsRect(
  stroke: StrokeData,
  rx: number, ry: number, rw: number, rh: number,
): boolean {
  const bounds = getStrokeBounds(stroke);
  const rRight = rx + rw;
  const rBottom = ry + rh;
  return bounds.minX < rRight && bounds.maxX > rx && bounds.minY < rBottom && bounds.maxY > ry;
}

// Get combined bounding box of multiple strokes
function getMultiStrokeBounds(strokes: StrokeData[], indices: Set<number>): { minX: number; minY: number; maxX: number; maxY: number } | null {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  let found = false;
  for (const i of indices) {
    if (i >= strokes.length) continue;
    const b = getStrokeBounds(strokes[i]);
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
    found = true;
  }
  return found ? { minX, minY, maxX, maxY } : null;
}

// Check if a point is near any point of a stroke (within stroke's size)
function findStrokeAtPoint(strokes: StrokeData[], px: number, py: number): number {
  // Iterate backwards so we hit top-most strokes first
  for (let i = strokes.length - 1; i >= 0; i--) {
    const stroke = strokes[i];
    if (stroke.isEraser) continue;
    const threshold = Math.max(stroke.size * 1.5, 12);
    for (const p of stroke.points) {
      const dx = p[0] - px;
      const dy = p[1] - py;
      if (dx * dx + dy * dy <= threshold * threshold) {
        return i;
      }
    }
  }
  return -1;
}

// Check if a text element's bounding box intersects a rectangle
function textIntersectsRect(
  ctx: CanvasRenderingContext2D,
  text: TextElement,
  rx: number, ry: number, rw: number, rh: number,
): boolean {
  const bounds = getTextBounds(ctx, text);
  const rRight = rx + rw;
  const rBottom = ry + rh;
  return bounds.minX < rRight && bounds.maxX > rx && bounds.minY < rBottom && bounds.maxY > ry;
}

// Find text at a given point
function findTextAtPoint(ctx: CanvasRenderingContext2D, texts: TextElement[], px: number, py: number): string | null {
  for (let i = texts.length - 1; i >= 0; i--) {
    const bounds = getTextBounds(ctx, texts[i]);
    if (px >= bounds.minX && px <= bounds.maxX && py >= bounds.minY && py <= bounds.maxY) {
      return texts[i].id;
    }
  }
  return null;
}

// --- Shape rendering (outline only, no fill) ---
function renderShape(ctx: CanvasRenderingContext2D, shape: ShapeElement, offsetX = 0, offsetY = 0) {
  ctx.save();
  ctx.strokeStyle = shape.color;
  ctx.lineWidth = shape.size;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (shape.style === 'dashed') {
    ctx.setLineDash([shape.size * 2, shape.size]);
  } else if (shape.style === 'dotted') {
    ctx.setLineDash([2, shape.size * 1.5]);
  }

  const x = shape.x + offsetX;
  const y = shape.y + offsetY;
  const w = shape.width;
  const h = shape.height;

  switch (shape.type) {
    case 'rect':
      ctx.strokeRect(x, y, w, h);
      break;
    case 'ellipse':
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y + h / 2, Math.abs(w / 2), Math.abs(h / 2), 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case 'triangle':
      ctx.beginPath();
      ctx.moveTo(x + w / 2, y);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      ctx.stroke();
      break;
    case 'diamond':
      ctx.beginPath();
      ctx.moveTo(x + w / 2, y);
      ctx.lineTo(x + w, y + h / 2);
      ctx.lineTo(x + w / 2, y + h);
      ctx.lineTo(x, y + h / 2);
      ctx.closePath();
      ctx.stroke();
      break;
    case 'line':
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y + h);
      ctx.stroke();
      break;
  }

  ctx.restore();
}

function getShapeBounds(shape: ShapeElement): { minX: number; minY: number; maxX: number; maxY: number } {
  const pad = shape.size;
  const x1 = Math.min(shape.x, shape.x + shape.width);
  const y1 = Math.min(shape.y, shape.y + shape.height);
  const x2 = Math.max(shape.x, shape.x + shape.width);
  const y2 = Math.max(shape.y, shape.y + shape.height);
  return { minX: x1 - pad, minY: y1 - pad, maxX: x2 + pad, maxY: y2 + pad };
}

function shapeIntersectsRect(shape: ShapeElement, rx: number, ry: number, rw: number, rh: number): boolean {
  const bounds = getShapeBounds(shape);
  return bounds.minX < rx + rw && bounds.maxX > rx && bounds.minY < ry + rh && bounds.maxY > ry;
}

function findShapeAtPoint(shapes: ShapeElement[], px: number, py: number): number {
  for (let i = shapes.length - 1; i >= 0; i--) {
    const b = getShapeBounds(shapes[i]);
    if (px >= b.minX && px <= b.maxX && py >= b.minY && py <= b.maxY) {
      return i;
    }
  }
  return -1;
}

// --- Image helpers ---
const imageCache = new Map<string, HTMLImageElement>();

function loadImage(src: string): HTMLImageElement | null {
  if (imageCache.has(src)) return imageCache.get(src)!;
  const img = new Image();
  img.src = src;
  img.onload = () => imageCache.set(src, img);
  if (img.complete) {
    imageCache.set(src, img);
    return img;
  }
  return null;
}

function renderImage(ctx: CanvasRenderingContext2D, image: ImageElement, offsetX = 0, offsetY = 0) {
  const img = loadImage(image.src);
  if (!img) return;
  ctx.drawImage(img, image.x + offsetX, image.y + offsetY, image.width, image.height);
}

function getImageBounds(image: ImageElement): { minX: number; minY: number; maxX: number; maxY: number } {
  return { minX: image.x, minY: image.y, maxX: image.x + image.width, maxY: image.y + image.height };
}

function imageIntersectsRect(image: ImageElement, rx: number, ry: number, rw: number, rh: number): boolean {
  const b = getImageBounds(image);
  return b.minX < rx + rw && b.maxX > rx && b.minY < ry + rh && b.maxY > ry;
}

function findImageAtPoint(images: ImageElement[], px: number, py: number): number {
  for (let i = images.length - 1; i >= 0; i--) {
    const b = getImageBounds(images[i]);
    if (px >= b.minX && px <= b.maxX && py >= b.minY && py <= b.maxY) return i;
  }
  return -1;
}

interface SelectionRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

type SelectPhase = 'marquee' | 'dragging' | 'resizing' | 'rotating' | null;

type ResizeHandle = 'nw' | 'ne' | 'sw' | 'se' | 'n' | 's' | 'e' | 'w';

interface SelectionBounds {
  minX: number; minY: number; maxX: number; maxY: number;
}

const HANDLE_SIZE = 7;
const ROTATION_HANDLE_DIST = 24;

function getHandleRects(b: SelectionBounds, off: { x: number; y: number }): Record<ResizeHandle, { x: number; y: number; w: number; h: number }> {
  const hs = HANDLE_SIZE;
  const mx = (b.minX + b.maxX) / 2 + off.x;
  const my = (b.minY + b.maxY) / 2 + off.y;
  const x1 = b.minX + off.x, y1 = b.minY + off.y;
  const x2 = b.maxX + off.x, y2 = b.maxY + off.y;
  return {
    nw: { x: x1 - hs / 2, y: y1 - hs / 2, w: hs, h: hs },
    ne: { x: x2 - hs / 2, y: y1 - hs / 2, w: hs, h: hs },
    sw: { x: x1 - hs / 2, y: y2 - hs / 2, w: hs, h: hs },
    se: { x: x2 - hs / 2, y: y2 - hs / 2, w: hs, h: hs },
    n:  { x: mx - hs / 2, y: y1 - hs / 2, w: hs, h: hs },
    s:  { x: mx - hs / 2, y: y2 - hs / 2, w: hs, h: hs },
    w:  { x: x1 - hs / 2, y: my - hs / 2, w: hs, h: hs },
    e:  { x: x2 - hs / 2, y: my - hs / 2, w: hs, h: hs },
  };
}

function getRotationHandlePos(b: SelectionBounds, off: { x: number; y: number }): { x: number; y: number } {
  return { x: (b.minX + b.maxX) / 2 + off.x, y: b.minY + off.y - ROTATION_HANDLE_DIST };
}

function hitTestHandle(px: number, py: number, b: SelectionBounds, off: { x: number; y: number }): ResizeHandle | 'rotate' | null {
  // Rotation handle first
  const rh = getRotationHandlePos(b, off);
  if (Math.hypot(px - rh.x, py - rh.y) < HANDLE_SIZE + 2) return 'rotate';
  // Resize handles
  const handles = getHandleRects(b, off);
  for (const [key, r] of Object.entries(handles)) {
    if (px >= r.x - 2 && px <= r.x + r.w + 2 && py >= r.y - 2 && py <= r.y + r.h + 2) {
      return key as ResizeHandle;
    }
  }
  return null;
}

function getResizeCursor(handle: ResizeHandle | 'rotate'): string {
  const map: Record<string, string> = {
    nw: 'nwse-resize', se: 'nwse-resize',
    ne: 'nesw-resize', sw: 'nesw-resize',
    n: 'ns-resize', s: 'ns-resize',
    e: 'ew-resize', w: 'ew-resize',
    rotate: 'grab',
  };
  return map[handle] || 'default';
}

export interface DrawingCanvasHandle {
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

interface DrawingCanvasProps {
  initialStrokes: StrokeData[];
  initialTexts: TextElement[];
  initialShapes: ShapeElement[];
  initialImages: ImageElement[];
  onStrokesChange: (strokes: StrokeData[]) => void;
  onTextsChange: (texts: TextElement[]) => void;
  onShapesChange: (shapes: ShapeElement[]) => void;
  onImagesChange: (images: ImageElement[]) => void;
  tool: DrawingTool;
  color: string;
  size: number;
  textSize: number;
  style: 'solid' | 'dashed' | 'dotted';
  eraserMode: EraserMode;
  shapeType: ShapeType;
  shapeSize: number;
  onToolChange: (tool: DrawingTool) => void;
}

const DrawingCanvas = forwardRef<DrawingCanvasHandle, DrawingCanvasProps>(
  function DrawingCanvas({ initialStrokes, initialTexts, initialShapes, initialImages, onStrokesChange, onTextsChange, onShapesChange, onImagesChange, tool, color, size, textSize, style, eraserMode, shapeType, shapeSize, onToolChange }, ref) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const [strokes, setStrokes] = useState<StrokeData[]>(initialStrokes);
    const [undoneStrokes, setUndoneStrokes] = useState<StrokeData[]>([]);
    const [texts, setTexts] = useState<TextElement[]>(initialTexts);
    const [shapes, setShapes] = useState<ShapeElement[]>(initialShapes);
    const shapesRef = useRef(shapes);
    const currentShapeRef = useRef<ShapeElement | null>(null);
    const [selectedShapeIds, setSelectedShapeIds] = useState<Set<string>>(new Set());
    const selectedShapeIdsRef = useRef(selectedShapeIds);
    const [images, setImages] = useState<ImageElement[]>(initialImages);
    const imagesRef = useRef(images);
    const [selectedImageIds, setSelectedImageIds] = useState<Set<string>>(new Set());
    const selectedImageIdsRef = useRef(selectedImageIds);
    const lastMousePosRef = useRef<{ x: number; y: number }>({ x: 50, y: 50 });
    const [editingText, setEditingText] = useState<{ x: number; y: number; id?: string } | null>(null);
    const [textInputValue, setTextInputValue] = useState('');
    const textInputRef = useRef<HTMLTextAreaElement>(null);
    const currentStrokeRef = useRef<StrokeData | null>(null);
    const isDrawingRef = useRef(false);
    const rafRef = useRef<number>(0);
    const strokesRef = useRef(strokes);
    const textsRef = useRef(texts);

    // Selection state
    const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
    const [selectedTextIds, setSelectedTextIds] = useState<Set<string>>(new Set());
    const selectPhaseRef = useRef<SelectPhase>(null);
    const marqueeRef = useRef<SelectionRect | null>(null);
    const marqueeStartRef = useRef<{ x: number; y: number } | null>(null);
    const dragStartRef = useRef<{ x: number; y: number } | null>(null);
    const dragOffsetRef = useRef({ x: 0, y: 0 });
    const selectedIndicesRef = useRef(selectedIndices);
    const selectedTextIdsRef = useRef(selectedTextIds);
    const dashOffsetRef = useRef(0);
    const marchingAntsRafRef = useRef<number>(0);

    // Clipboard for copy/cut/paste
    const clipboardRef = useRef<{ strokes: StrokeData[]; texts: TextElement[]; shapes: ShapeElement[]; images: ImageElement[] }>({ strokes: [], texts: [], shapes: [], images: [] });

    // Undo/redo history for bulk operations (paste, cut, delete-selection)
    const undoStackRef = useRef<{ strokes: StrokeData[]; texts: TextElement[]; shapes: ShapeElement[]; images: ImageElement[] }[]>([]);
    const redoStackRef = useRef<{ strokes: StrokeData[]; texts: TextElement[]; shapes: ShapeElement[]; images: ImageElement[] }[]>([]);

    const pushUndo = useCallback(() => {
      undoStackRef.current.push({ strokes: [...strokesRef.current], texts: [...textsRef.current], shapes: [...shapesRef.current], images: [...imagesRef.current] });
      redoStackRef.current = [];
    }, []);

    // Debounced undo for arrow key moves — only push once per move sequence
    const arrowUndoPushedRef = useRef(false);
    const arrowUndoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Resize & rotation state
    const resizeHandleRef = useRef<ResizeHandle | null>(null);
    const initialBoundsRef = useRef<SelectionBounds | null>(null);
    const rotationAngleRef = useRef(0);
    const scaleRef = useRef({ sx: 1, sy: 1 });

    strokesRef.current = strokes;
    textsRef.current = texts;
    shapesRef.current = shapes;
    imagesRef.current = images;
    selectedIndicesRef.current = selectedIndices;
    selectedTextIdsRef.current = selectedTextIds;
    selectedShapeIdsRef.current = selectedShapeIds;
    selectedImageIdsRef.current = selectedImageIds;

    // Compute combined selection bounds (strokes + texts)
    const getSelectionBounds = useCallback((): SelectionBounds | null => {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      const selSet = selectedIndicesRef.current;
      const selTexts = selectedTextIdsRef.current;
      const selShapes = selectedShapeIdsRef.current;
      const selImages = selectedImageIdsRef.current;
      if (selSet.size === 0 && selTexts.size === 0 && selShapes.size === 0 && selImages.size === 0) return null;
      if (selSet.size > 0) {
        const sb = getMultiStrokeBounds(strokesRef.current, selSet);
        if (sb) { minX = sb.minX; minY = sb.minY; maxX = sb.maxX; maxY = sb.maxY; }
      }
      if (selTexts.size > 0) {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (ctx) {
          for (const t of textsRef.current) {
            if (!selTexts.has(t.id)) continue;
            const tb = getTextBounds(ctx, t);
            if (tb.minX < minX) minX = tb.minX;
            if (tb.minY < minY) minY = tb.minY;
            if (tb.maxX > maxX) maxX = tb.maxX;
            if (tb.maxY > maxY) maxY = tb.maxY;
          }
        }
      }
      if (selShapes.size > 0) {
        for (const s of shapesRef.current) {
          if (!selShapes.has(s.id)) continue;
          const sb = getShapeBounds(s);
          if (sb.minX < minX) minX = sb.minX;
          if (sb.minY < minY) minY = sb.minY;
          if (sb.maxX > maxX) maxX = sb.maxX;
          if (sb.maxY > maxY) maxY = sb.maxY;
        }
      }
      if (selImages.size > 0) {
        for (const img of imagesRef.current) {
          if (!selImages.has(img.id)) continue;
          const ib = getImageBounds(img);
          if (ib.minX < minX) minX = ib.minX;
          if (ib.minY < minY) minY = ib.minY;
          if (ib.maxX > maxX) maxX = ib.maxX;
          if (ib.maxY > maxY) maxY = ib.maxY;
        }
      }
      return minX < Infinity ? { minX, minY, maxX, maxY } : null;
    }, []);

    // Expose undo/redo to parent
    useImperativeHandle(ref, () => ({
      undo: () => {
        setStrokes((prev) => {
          if (prev.length === 0) return prev;
          const last = prev[prev.length - 1];
          setUndoneStrokes((u) => [...u, last]);
          const next = prev.slice(0, -1);
          onStrokesChange(next);
          return next;
        });
        setSelectedIndices(new Set());
        setSelectedTextIds(new Set());
      },
      redo: () => {
        setUndoneStrokes((prev) => {
          if (prev.length === 0) return prev;
          const last = prev[prev.length - 1];
          setStrokes((s) => {
            const next = [...s, last];
            onStrokesChange(next);
            return next;
          });
          return prev.slice(0, -1);
        });
      },
      get canUndo() { return strokes.length > 0; },
      get canRedo() { return undoneStrokes.length > 0; },
    }), [strokes.length, undoneStrokes.length, onStrokesChange]);

    // Deselect when switching away from select tool
    useEffect(() => {
      if (tool !== 'select') {
        setSelectedIndices(new Set());
        setSelectedTextIds(new Set());
        setSelectedShapeIds(new Set());
        setSelectedImageIds(new Set());
        selectPhaseRef.current = null;
        marqueeRef.current = null;
        dragOffsetRef.current = { x: 0, y: 0 };
      }
    }, [tool]);

    // Render loop (declared before updateCanvasSize since it depends on render)
    const render = useCallback(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;

      ctx.save();
      ctx.clearRect(0, 0, w, h);

      const bgColor = getComputedStyle(canvas).getPropertyValue('--canvas-bg').trim() || '#F6FFEC';

      // Render committed strokes first on transparent canvas
      // (eraser strokes use destination-out, only erasing other strokes)
      const currentStrokes = strokesRef.current;
      const selSet = selectedIndicesRef.current;
      const selOff = dragOffsetRef.current;
      const angle = rotationAngleRef.current;
      const sx = scaleRef.current.sx;
      const sy = scaleRef.current.sy;
      const hasTransform = angle !== 0 || sx !== 1 || sy !== 1;

      // Compute selection center for transform pivot
      let pivotX = 0, pivotY = 0;
      if ((selSet.size > 0 || selectedTextIdsRef.current.size > 0 || selectedShapeIdsRef.current.size > 0 || selectedImageIdsRef.current.size > 0) && hasTransform) {
        const ib = initialBoundsRef.current;
        if (ib) {
          pivotX = (ib.minX + ib.maxX) / 2;
          pivotY = (ib.minY + ib.maxY) / 2;
        }
      }

      const selTextIds = selectedTextIdsRef.current;
      const selShapeIds = selectedShapeIdsRef.current;
      const selImageIds = selectedImageIdsRef.current;

      // Render committed strokes (including eraser strokes — only affects other strokes)
      for (let i = 0; i < currentStrokes.length; i++) {
        if (selSet.has(i)) {
          if (hasTransform) {
            ctx.save();
            ctx.translate(pivotX + selOff.x, pivotY + selOff.y);
            if (angle !== 0) ctx.rotate(angle);
            ctx.scale(sx, sy);
            ctx.translate(-pivotX, -pivotY);
            renderStroke(ctx, currentStrokes[i]);
            ctx.restore();
          } else {
            renderStroke(ctx, currentStrokes[i], selOff.x, selOff.y);
          }
        } else {
          renderStroke(ctx, currentStrokes[i]);
        }
      }

      // Render current (in-progress) stroke WITH committed strokes (so eraser preview is consistent)
      if (currentStrokeRef.current) {
        renderStroke(ctx, currentStrokeRef.current);
      }

      // Fill background BEHIND strokes (destination-over draws behind existing content)
      // This way eraser holes stay transparent through strokes but background fills everywhere else
      ctx.save();
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();

      // Render image elements
      for (const img of imagesRef.current) {
        if (selImageIds.has(img.id)) {
          if (hasTransform) {
            ctx.save();
            ctx.translate(pivotX + selOff.x, pivotY + selOff.y);
            if (angle !== 0) ctx.rotate(angle);
            ctx.scale(sx, sy);
            ctx.translate(-pivotX, -pivotY);
            renderImage(ctx, img);
            ctx.restore();
          } else {
            renderImage(ctx, img, selOff.x, selOff.y);
          }
        } else {
          renderImage(ctx, img);
        }
      }

      // Render shape elements
      for (const s of shapesRef.current) {
        if (selShapeIds.has(s.id)) {
          if (hasTransform) {
            ctx.save();
            ctx.translate(pivotX + selOff.x, pivotY + selOff.y);
            if (angle !== 0) ctx.rotate(angle);
            ctx.scale(sx, sy);
            ctx.translate(-pivotX, -pivotY);
            renderShape(ctx, s);
            ctx.restore();
          } else {
            renderShape(ctx, s, selOff.x, selOff.y);
          }
        } else {
          renderShape(ctx, s);
        }
      }

      // Render text elements
      for (const t of textsRef.current) {
        if (selTextIds.has(t.id)) {
          if (hasTransform) {
            ctx.save();
            ctx.translate(pivotX + selOff.x, pivotY + selOff.y);
            if (angle !== 0) ctx.rotate(angle);
            ctx.scale(sx, sy);
            ctx.translate(-pivotX, -pivotY);
            renderText(ctx, t);
            ctx.restore();
          } else {
            renderText(ctx, { ...t, x: t.x + selOff.x, y: t.y + selOff.y });
          }
        } else {
          renderText(ctx, t);
        }
      }

      // Draw selection bounding box, resize handles, and rotation handle
      const dashOff = dashOffsetRef.current;
      const hasSelection = selSet.size > 0 || selTextIds.size > 0 || selShapeIds.size > 0 || selImageIds.size > 0;
      if (hasSelection) {
        // Combine stroke bounds + text bounds + shape bounds
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        const strokeBounds = getMultiStrokeBounds(currentStrokes, selSet);
        if (strokeBounds) {
          minX = strokeBounds.minX; minY = strokeBounds.minY;
          maxX = strokeBounds.maxX; maxY = strokeBounds.maxY;
        }
        for (const t of textsRef.current) {
          if (!selTextIds.has(t.id)) continue;
          const tb = getTextBounds(ctx, t);
          if (tb.minX < minX) minX = tb.minX;
          if (tb.minY < minY) minY = tb.minY;
          if (tb.maxX > maxX) maxX = tb.maxX;
          if (tb.maxY > maxY) maxY = tb.maxY;
        }
        for (const s of shapesRef.current) {
          if (!selShapeIds.has(s.id)) continue;
          const sb = getShapeBounds(s);
          if (sb.minX < minX) minX = sb.minX;
          if (sb.minY < minY) minY = sb.minY;
          if (sb.maxX > maxX) maxX = sb.maxX;
          if (sb.maxY > maxY) maxY = sb.maxY;
        }
        for (const img of imagesRef.current) {
          if (!selImageIds.has(img.id)) continue;
          const ib = getImageBounds(img);
          if (ib.minX < minX) minX = ib.minX;
          if (ib.minY < minY) minY = ib.minY;
          if (ib.maxX > maxX) maxX = ib.maxX;
          if (ib.maxY > maxY) maxY = ib.maxY;
        }
        if (minX < Infinity) {
          const selColor = getComputedStyle(canvas).getPropertyValue('--selection').trim() || '#525FB8';
          const b: SelectionBounds = { minX, minY, maxX, maxY };

          // Apply rotation transform around center if rotating
          const angle = rotationAngleRef.current;
          const sx = scaleRef.current.sx;
          const sy = scaleRef.current.sy;
          const cx = (b.minX + b.maxX) / 2 + selOff.x;
          const cy = (b.minY + b.maxY) / 2 + selOff.y;
          const bw = (b.maxX - b.minX) * sx;
          const bh = (b.maxY - b.minY) * sy;

          ctx.save();
          ctx.translate(cx, cy);
          if (angle !== 0) ctx.rotate(angle);

          // Dashed bounding rect
          ctx.strokeStyle = selColor;
          ctx.lineWidth = 1.5;
          ctx.setLineDash([6, 4]);
          ctx.lineDashOffset = -dashOff;
          ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);

          // Resize handles (small squares)
          ctx.setLineDash([]);
          ctx.fillStyle = '#fff';
          ctx.strokeStyle = selColor;
          ctx.lineWidth = 1.5;
          const hs = HANDLE_SIZE;
          const corners = [
            [-bw / 2, -bh / 2], [bw / 2, -bh / 2],
            [-bw / 2, bh / 2], [bw / 2, bh / 2],
            [0, -bh / 2], [0, bh / 2],
            [-bw / 2, 0], [bw / 2, 0],
          ];
          for (const [hx, hy] of corners) {
            ctx.fillRect(hx - hs / 2, hy - hs / 2, hs, hs);
            ctx.strokeRect(hx - hs / 2, hy - hs / 2, hs, hs);
          }

          // Rotation handle (line + circle above top center)
          ctx.beginPath();
          ctx.strokeStyle = selColor;
          ctx.lineWidth = 1;
          ctx.setLineDash([]);
          ctx.moveTo(0, -bh / 2);
          ctx.lineTo(0, -bh / 2 - ROTATION_HANDLE_DIST);
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(0, -bh / 2 - ROTATION_HANDLE_DIST, 5, 0, Math.PI * 2);
          ctx.fillStyle = '#fff';
          ctx.fill();
          ctx.strokeStyle = selColor;
          ctx.lineWidth = 1.5;
          ctx.stroke();

          // Rotation icon (small arrow in circle)
          ctx.beginPath();
          ctx.arc(0, -bh / 2 - ROTATION_HANDLE_DIST, 3, -Math.PI * 0.7, Math.PI * 0.3);
          ctx.strokeStyle = selColor;
          ctx.lineWidth = 1;
          ctx.stroke();

          ctx.restore();
        }
      }

      // Draw marquee selection rectangle (marching ants)
      const mq = marqueeRef.current;
      if (mq) {
        ctx.save();
        const selColor = getComputedStyle(canvas).getPropertyValue('--selection').trim() || '#525FB8';
        ctx.fillStyle = selColor + '14'; // ~8% opacity
        ctx.fillRect(mq.x, mq.y, mq.w, mq.h);
        ctx.strokeStyle = getComputedStyle(canvas).getPropertyValue('--selection').trim() || '#525FB8';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.lineDashOffset = -dashOff;
        ctx.strokeRect(mq.x, mq.y, mq.w, mq.h);
        ctx.restore();
      }

      // Render current (in-progress) shape
      if (currentShapeRef.current) {
        renderShape(ctx, currentShapeRef.current);
      }

      ctx.restore();
    }, []);

    // Canvas sizing — setting width/height clears the canvas, so we must redraw after
    const updateCanvasSize = useCallback(() => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;

      const rect = container.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;

      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;

      const ctx = canvas.getContext('2d');
      if (ctx) ctx.scale(dpr, dpr);

      // Redraw after resize since canvas was cleared
      render();
    }, [render]);

    useEffect(() => {
      updateCanvasSize();
      const observer = new ResizeObserver(updateCanvasSize);
      if (containerRef.current) observer.observe(containerRef.current);
      return () => observer.disconnect();
    }, [updateCanvasSize]);

    // Preload images and re-render when loaded
    useEffect(() => {
      let pending = 0;
      for (const img of images) {
        if (imageCache.has(img.src)) continue;
        pending++;
        const el = new Image();
        el.onload = () => {
          imageCache.set(img.src, el);
          pending--;
          if (pending === 0) render();
        };
        el.src = img.src;
      }
    }, [images, render]);

    useEffect(() => {
      render();
    }, [strokes, texts, shapes, images, selectedIndices, selectedTextIds, selectedShapeIds, selectedImageIds, render]);

    // Marching ants animation loop
    useEffect(() => {
      const hasSelection = selectedIndices.size > 0 || selectedTextIds.size > 0 || selectedShapeIds.size > 0 || selectedImageIds.size > 0;
      const hasMarquee = selectPhaseRef.current === 'marquee';

      if (!hasSelection && !hasMarquee) {
        cancelAnimationFrame(marchingAntsRafRef.current);
        dashOffsetRef.current = 0;
        return;
      }

      let lastTime = 0;
      const animate = (time: number) => {
        if (lastTime === 0) lastTime = time;
        const delta = time - lastTime;
        // Move ~30px per second
        dashOffsetRef.current = (dashOffsetRef.current + delta * 0.03) % 20;
        lastTime = time;
        render();
        marchingAntsRafRef.current = requestAnimationFrame(animate);
      };

      marchingAntsRafRef.current = requestAnimationFrame(animate);
      return () => cancelAnimationFrame(marchingAntsRafRef.current);
    }, [selectedIndices, selectedTextIds, selectedShapeIds, selectedImageIds, render]);

    // Pointer handlers
    const getCanvasPoint = (e: React.PointerEvent): [number, number] => {
      const canvas = canvasRef.current;
      if (!canvas) return [0, 0];
      const rect = canvas.getBoundingClientRect();
      return [e.clientX - rect.left, e.clientY - rect.top];
    };

    const getCanvasPointWithPressure = (e: React.PointerEvent): number[] => {
      const canvas = canvasRef.current;
      if (!canvas) return [0, 0, 0.5];
      const rect = canvas.getBoundingClientRect();
      return [e.clientX - rect.left, e.clientY - rect.top, e.pressure || 0.5];
    };

    // Check if a point is inside the current selection bounding box
    const isPointInSelection = (px: number, py: number): boolean => {
      const hasStrokeSel = selectedIndicesRef.current.size > 0;
      const hasTextSel = selectedTextIdsRef.current.size > 0;
      const hasShapeSel = selectedShapeIdsRef.current.size > 0;
      const hasImageSel = selectedImageIdsRef.current.size > 0;
      if (!hasStrokeSel && !hasTextSel && !hasShapeSel && !hasImageSel) return false;

      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      if (hasStrokeSel) {
        const sb = getMultiStrokeBounds(strokesRef.current, selectedIndicesRef.current);
        if (sb) { minX = sb.minX; minY = sb.minY; maxX = sb.maxX; maxY = sb.maxY; }
      }
      if (hasTextSel) {
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (ctx) {
          for (const t of textsRef.current) {
            if (!selectedTextIdsRef.current.has(t.id)) continue;
            const tb = getTextBounds(ctx, t);
            if (tb.minX < minX) minX = tb.minX;
            if (tb.minY < minY) minY = tb.minY;
            if (tb.maxX > maxX) maxX = tb.maxX;
            if (tb.maxY > maxY) maxY = tb.maxY;
          }
        }
      }
      if (hasShapeSel) {
        for (const s of shapesRef.current) {
          if (!selectedShapeIdsRef.current.has(s.id)) continue;
          const sb = getShapeBounds(s);
          if (sb.minX < minX) minX = sb.minX;
          if (sb.minY < minY) minY = sb.minY;
          if (sb.maxX > maxX) maxX = sb.maxX;
          if (sb.maxY > maxY) maxY = sb.maxY;
        }
      }
      if (hasImageSel) {
        for (const img of imagesRef.current) {
          if (!selectedImageIdsRef.current.has(img.id)) continue;
          const ib = getImageBounds(img);
          if (ib.minX < minX) minX = ib.minX;
          if (ib.minY < minY) minY = ib.minY;
          if (ib.maxX > maxX) maxX = ib.maxX;
          if (ib.maxY > maxY) maxY = ib.maxY;
        }
      }
      if (minX === Infinity) return false;
      return px >= minX && px <= maxX && py >= minY && py <= maxY;
    };

    const handlePointerDown = (e: React.PointerEvent) => {
      if (e.button !== 0) return;

      // Hand tool: let events bubble up for card drag
      if (tool === 'hand') return;

      // Select tool
      if (tool === 'select') {
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);

        const [px, py] = getCanvasPoint(e);
        const bounds = getSelectionBounds();

        // Check if clicking on a resize/rotation handle
        if (bounds) {
          const hit = hitTestHandle(px, py, bounds, { x: 0, y: 0 });
          if (hit === 'rotate') {
            selectPhaseRef.current = 'rotating';
            initialBoundsRef.current = bounds;
            dragStartRef.current = { x: px, y: py };
            rotationAngleRef.current = 0;
            scaleRef.current = { sx: 1, sy: 1 };
            dragOffsetRef.current = { x: 0, y: 0 };
            return;
          }
          if (hit) {
            selectPhaseRef.current = 'resizing';
            resizeHandleRef.current = hit;
            initialBoundsRef.current = bounds;
            dragStartRef.current = { x: px, y: py };
            scaleRef.current = { sx: 1, sy: 1 };
            rotationAngleRef.current = 0;
            dragOffsetRef.current = { x: 0, y: 0 };
            return;
          }
        }

        // If clicking inside existing selection, start dragging
        if ((selectedIndicesRef.current.size > 0 || selectedTextIdsRef.current.size > 0 || selectedShapeIdsRef.current.size > 0 || selectedImageIdsRef.current.size > 0) && isPointInSelection(px, py)) {
          selectPhaseRef.current = 'dragging';
          dragStartRef.current = { x: px, y: py };
          dragOffsetRef.current = { x: 0, y: 0 };
          rotationAngleRef.current = 0;
          scaleRef.current = { sx: 1, sy: 1 };
          return;
        }

        // Otherwise start marquee selection
        setSelectedIndices(new Set());
        setSelectedTextIds(new Set());
        selectPhaseRef.current = 'marquee';
        marqueeStartRef.current = { x: px, y: py };
        marqueeRef.current = { x: px, y: py, w: 0, h: 0 };
        dragOffsetRef.current = { x: 0, y: 0 };
        rotationAngleRef.current = 0;
        scaleRef.current = { sx: 1, sy: 1 };
        render();
        return;
      }

      // Text tool: place text at click position
      if (tool === 'text') {
        e.stopPropagation();
        e.preventDefault();
        const [px, py] = getCanvasPoint(e);

        // If already editing, commit current text first
        if (editingText) {
          commitText();
        }

        // Check if clicking on existing text to edit it
        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            for (const t of textsRef.current) {
              const bounds = getTextBounds(ctx, t);
              if (px >= bounds.minX && px <= bounds.maxX && py >= bounds.minY && py <= bounds.maxY) {
                setEditingText({ x: t.x, y: t.y, id: t.id });
                setTextInputValue(t.content);
                return;
              }
            }
          }
        }

        // New text
        setEditingText({ x: px, y: py });
        setTextInputValue('');
        return;
      }

      // Shape tool: start drawing shape
      if (tool === 'shape') {
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        isDrawingRef.current = true;
        const [px, py] = getCanvasPoint(e);
        currentShapeRef.current = {
          id: `shape_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          type: shapeType,
          x: px,
          y: py,
          width: 0,
          height: 0,
          color,
          size: shapeSize,
          style,
        };
        render();
        return;
      }

      // Stroke eraser: remove entire stroke/shape/image on click
      if (tool === 'eraser' && eraserMode === 'stroke') {
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        isDrawingRef.current = true;

        const [px, py] = getCanvasPoint(e);
        const hitIdx = findStrokeAtPoint(strokesRef.current, px, py);
        if (hitIdx >= 0) {
          setStrokes((prev) => {
            const removed = prev[hitIdx];
            setUndoneStrokes((u) => [...u, removed]);
            const next = prev.filter((_, i) => i !== hitIdx);
            onStrokesChange(next);
            return next;
          });
        }
        const hitShape = findShapeAtPoint(shapesRef.current, px, py);
        if (hitShape >= 0) {
          pushUndo();
          const next = shapesRef.current.filter((_, i) => i !== hitShape);
          setShapes(next);
          onShapesChange(next);
        }
        const hitImage = findImageAtPoint(imagesRef.current, px, py);
        if (hitImage >= 0) {
          pushUndo();
          const next = imagesRef.current.filter((_, i) => i !== hitImage);
          setImages(next);
          onImagesChange(next);
        }
        render();
        return;
      }

      e.currentTarget.setPointerCapture(e.pointerId);
      isDrawingRef.current = true;

      const point = getCanvasPointWithPressure(e);
      currentStrokeRef.current = {
        points: [point],
        color,
        size,
        style,
        isEraser: tool === 'eraser',
      };

      render();
    };

    const handlePointerMove = (e: React.PointerEvent) => {
      // Track mouse position for paste
      const [mx, my] = getCanvasPoint(e);
      lastMousePosRef.current = { x: mx, y: my };

      // Stroke eraser: erase strokes/shapes/images while dragging
      if (tool === 'eraser' && eraserMode === 'stroke' && isDrawingRef.current) {
        const [px, py] = getCanvasPoint(e);
        const hitIdx = findStrokeAtPoint(strokesRef.current, px, py);
        if (hitIdx >= 0) {
          setStrokes((prev) => {
            const removed = prev[hitIdx];
            setUndoneStrokes((u) => [...u, removed]);
            const next = prev.filter((_, i) => i !== hitIdx);
            onStrokesChange(next);
            return next;
          });
          render();
        }
        const hitShape = findShapeAtPoint(shapesRef.current, px, py);
        if (hitShape >= 0) {
          pushUndo();
          const next = shapesRef.current.filter((_, i) => i !== hitShape);
          setShapes(next);
          onShapesChange(next);
          render();
        }
        const hitImage = findImageAtPoint(imagesRef.current, px, py);
        if (hitImage >= 0) {
          pushUndo();
          const next = imagesRef.current.filter((_, i) => i !== hitImage);
          setImages(next);
          onImagesChange(next);
          render();
        }
        return;
      }

      // Select tool: marquee drawing
      if (tool === 'select' && selectPhaseRef.current === 'marquee' && marqueeStartRef.current) {
        const [px, py] = getCanvasPoint(e);
        const sx = marqueeStartRef.current.x;
        const sy = marqueeStartRef.current.y;
        marqueeRef.current = {
          x: Math.min(sx, px),
          y: Math.min(sy, py),
          w: Math.abs(px - sx),
          h: Math.abs(py - sy),
        };

        cancelAnimationFrame(rafRef.current);
        rafRef.current = requestAnimationFrame(render);
        return;
      }

      // Select tool: dragging selected strokes
      if (tool === 'select' && selectPhaseRef.current === 'dragging' && dragStartRef.current) {
        const [px, py] = getCanvasPoint(e);
        dragOffsetRef.current = {
          x: px - dragStartRef.current.x,
          y: py - dragStartRef.current.y,
        };

        cancelAnimationFrame(rafRef.current);
        rafRef.current = requestAnimationFrame(render);
        return;
      }

      // Select tool: resizing
      if (tool === 'select' && selectPhaseRef.current === 'resizing' && dragStartRef.current && initialBoundsRef.current) {
        const [px, py] = getCanvasPoint(e);
        const b = initialBoundsRef.current;
        const handle = resizeHandleRef.current!;
        const bw = b.maxX - b.minX;
        const bh = b.maxY - b.minY;
        const dx = px - dragStartRef.current.x;
        const dy = py - dragStartRef.current.y;

        let sx = 1, sy = 1;
        if (handle === 'e' || handle === 'ne' || handle === 'se') sx = bw > 0 ? (bw + dx) / bw : 1;
        if (handle === 'w' || handle === 'nw' || handle === 'sw') sx = bw > 0 ? (bw - dx) / bw : 1;
        if (handle === 's' || handle === 'se' || handle === 'sw') sy = bh > 0 ? (bh + dy) / bh : 1;
        if (handle === 'n' || handle === 'ne' || handle === 'nw') sy = bh > 0 ? (bh - dy) / bh : 1;

        // Minimum scale
        sx = Math.max(0.1, sx);
        sy = Math.max(0.1, sy);

        scaleRef.current = { sx, sy };

        cancelAnimationFrame(rafRef.current);
        rafRef.current = requestAnimationFrame(render);
        return;
      }

      // Select tool: rotating
      if (tool === 'select' && selectPhaseRef.current === 'rotating' && initialBoundsRef.current) {
        const [px, py] = getCanvasPoint(e);
        const b = initialBoundsRef.current;
        const cx = (b.minX + b.maxX) / 2;
        const cy = (b.minY + b.maxY) / 2;
        const angle = Math.atan2(px - cx, -(py - cy));
        rotationAngleRef.current = angle;

        cancelAnimationFrame(rafRef.current);
        rafRef.current = requestAnimationFrame(render);
        return;
      }

      // Shape tool: update shape dimensions
      if (tool === 'shape' && isDrawingRef.current && currentShapeRef.current) {
        const [px, py] = getCanvasPoint(e);
        currentShapeRef.current.width = px - currentShapeRef.current.x;
        currentShapeRef.current.height = py - currentShapeRef.current.y;
        cancelAnimationFrame(rafRef.current);
        rafRef.current = requestAnimationFrame(render);
        return;
      }

      if (!isDrawingRef.current || !currentStrokeRef.current) return;

      const point = getCanvasPointWithPressure(e);
      currentStrokeRef.current.points.push(point);

      cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(render);
    };

    const handlePointerUp = () => {
      // Select tool: finish marquee
      if (tool === 'select' && selectPhaseRef.current === 'marquee') {
        const mq = marqueeRef.current;
        if (mq && (mq.w > 3 || mq.h > 3)) {
          // Find all strokes that intersect the marquee
          const newSelected = new Set<number>();
          for (let i = 0; i < strokesRef.current.length; i++) {
            if (strokesRef.current[i].isEraser) continue;
            if (strokeIntersectsRect(strokesRef.current[i], mq.x, mq.y, mq.w, mq.h)) {
              newSelected.add(i);
            }
          }
          setSelectedIndices(newSelected);
          // Find all texts that intersect the marquee
          const canvas = canvasRef.current;
          const ctx = canvas?.getContext('2d');
          const newSelectedTexts = new Set<string>();
          if (ctx) {
            for (const t of textsRef.current) {
              if (textIntersectsRect(ctx, t, mq.x, mq.y, mq.w, mq.h)) {
                newSelectedTexts.add(t.id);
              }
            }
          }
          setSelectedTextIds(newSelectedTexts);
          // Find all shapes that intersect the marquee
          const newSelectedShapes = new Set<string>();
          for (const s of shapesRef.current) {
            if (shapeIntersectsRect(s, mq.x, mq.y, mq.w, mq.h)) {
              newSelectedShapes.add(s.id);
            }
          }
          setSelectedShapeIds(newSelectedShapes);
          // Find all images that intersect the marquee
          const newSelectedImages = new Set<string>();
          for (const img of imagesRef.current) {
            if (imageIntersectsRect(img, mq.x, mq.y, mq.w, mq.h)) {
              newSelectedImages.add(img.id);
            }
          }
          setSelectedImageIds(newSelectedImages);
        } else {
          // Small click — try to select single element under cursor
          const canvas = canvasRef.current;
          const ctx = canvas?.getContext('2d');
          if (ctx && mq) {
            const clickX = mq.x + mq.w / 2;
            const clickY = mq.y + mq.h / 2;
            const clearSel = () => { setSelectedIndices(new Set()); setSelectedTextIds(new Set()); setSelectedShapeIds(new Set()); setSelectedImageIds(new Set()); };
            const hitImage = findImageAtPoint(imagesRef.current, clickX, clickY);
            if (hitImage >= 0) {
              clearSel();
              setSelectedImageIds(new Set([imagesRef.current[hitImage].id]));
            } else {
              const hitTextId = findTextAtPoint(ctx, textsRef.current, clickX, clickY);
              if (hitTextId) {
                clearSel();
                setSelectedTextIds(new Set([hitTextId]));
              } else {
                const hitShape = findShapeAtPoint(shapesRef.current, clickX, clickY);
                if (hitShape >= 0) {
                  clearSel();
                  setSelectedShapeIds(new Set([shapesRef.current[hitShape].id]));
                } else {
                  const hitStroke = findStrokeAtPoint(strokesRef.current, clickX, clickY);
                  if (hitStroke >= 0) {
                    clearSel();
                    setSelectedIndices(new Set([hitStroke]));
                  } else {
                    clearSel();
                  }
                }
              }
            }
          } else {
            setSelectedIndices(new Set());
            setSelectedTextIds(new Set());
            setSelectedShapeIds(new Set());
            setSelectedImageIds(new Set());
          }
        }
        marqueeRef.current = null;
        marqueeStartRef.current = null;
        selectPhaseRef.current = null;
        render();
        return;
      }

      // Select tool: finish dragging
      if (tool === 'select' && selectPhaseRef.current === 'dragging') {
        const { x: ox, y: oy } = dragOffsetRef.current;

        if (Math.abs(ox) > 1 || Math.abs(oy) > 1) {
          const selSet = selectedIndicesRef.current;
          if (selSet.size > 0) {
            setStrokes((prev) => {
              const next = prev.map((s, i) => {
                if (!selSet.has(i)) return s;
                return { ...s, points: s.points.map((p) => [p[0] + ox, p[1] + oy, p[2]]) };
              });
              onStrokesChange(next);
              return next;
            });
          }
          const selTexts = selectedTextIdsRef.current;
          if (selTexts.size > 0) {
            const next = textsRef.current.map((t) => {
              if (!selTexts.has(t.id)) return t;
              return { ...t, x: t.x + ox, y: t.y + oy };
            });
            setTexts(next);
            onTextsChange(next);
          }
          const selShapes = selectedShapeIdsRef.current;
          if (selShapes.size > 0) {
            const next = shapesRef.current.map((s) => {
              if (!selShapes.has(s.id)) return s;
              return { ...s, x: s.x + ox, y: s.y + oy };
            });
            setShapes(next);
            onShapesChange(next);
          }
          const selImages = selectedImageIdsRef.current;
          if (selImages.size > 0) {
            const next = imagesRef.current.map((img) => {
              if (!selImages.has(img.id)) return img;
              return { ...img, x: img.x + ox, y: img.y + oy };
            });
            setImages(next);
            onImagesChange(next);
          }
          setUndoneStrokes([]);
        }

        dragStartRef.current = null;
        dragOffsetRef.current = { x: 0, y: 0 };
        selectPhaseRef.current = null;
        render();
        return;
      }

      // Select tool: finish resizing — apply scale to points
      if (tool === 'select' && selectPhaseRef.current === 'resizing' && initialBoundsRef.current) {
        const { sx, sy } = scaleRef.current;
        if (Math.abs(sx - 1) > 0.01 || Math.abs(sy - 1) > 0.01) {
          const b = initialBoundsRef.current;
          const pivotX = (b.minX + b.maxX) / 2;
          const pivotY = (b.minY + b.maxY) / 2;

          const selSet = selectedIndicesRef.current;
          if (selSet.size > 0) {
            setStrokes((prev) => {
              const next = prev.map((s, i) => {
                if (!selSet.has(i)) return s;
                return {
                  ...s,
                  points: s.points.map((p) => [
                    pivotX + (p[0] - pivotX) * sx,
                    pivotY + (p[1] - pivotY) * sy,
                    p[2],
                  ]),
                  size: s.size * Math.max(sx, sy),
                };
              });
              onStrokesChange(next);
              return next;
            });
          }
          const selTexts = selectedTextIdsRef.current;
          if (selTexts.size > 0) {
            const next = textsRef.current.map((t) => {
              if (!selTexts.has(t.id)) return t;
              return {
                ...t,
                x: pivotX + (t.x - pivotX) * sx,
                y: pivotY + (t.y - pivotY) * sy,
                fontSize: t.fontSize * Math.max(sx, sy),
              };
            });
            setTexts(next);
            onTextsChange(next);
          }
          const selShapes = selectedShapeIdsRef.current;
          if (selShapes.size > 0) {
            const next = shapesRef.current.map((s) => {
              if (!selShapes.has(s.id)) return s;
              return {
                ...s,
                x: pivotX + (s.x - pivotX) * sx,
                y: pivotY + (s.y - pivotY) * sy,
                width: s.width * sx,
                height: s.height * sy,
              };
            });
            setShapes(next);
            onShapesChange(next);
          }
          const selImages = selectedImageIdsRef.current;
          if (selImages.size > 0) {
            const next = imagesRef.current.map((img) => {
              if (!selImages.has(img.id)) return img;
              return {
                ...img,
                x: pivotX + (img.x - pivotX) * sx,
                y: pivotY + (img.y - pivotY) * sy,
                width: img.width * sx,
                height: img.height * sy,
              };
            });
            setImages(next);
            onImagesChange(next);
          }
          setUndoneStrokes([]);
        }

        scaleRef.current = { sx: 1, sy: 1 };
        resizeHandleRef.current = null;
        initialBoundsRef.current = null;
        dragStartRef.current = null;
        selectPhaseRef.current = null;
        render();
        return;
      }

      // Select tool: finish rotating — apply rotation to points
      if (tool === 'select' && selectPhaseRef.current === 'rotating' && initialBoundsRef.current) {
        const angle = rotationAngleRef.current;
        if (Math.abs(angle) > 0.01) {
          const b = initialBoundsRef.current;
          const pivotX = (b.minX + b.maxX) / 2;
          const pivotY = (b.minY + b.maxY) / 2;
          const cos = Math.cos(angle);
          const sin = Math.sin(angle);

          const selSet = selectedIndicesRef.current;
          if (selSet.size > 0) {
            setStrokes((prev) => {
              const next = prev.map((s, i) => {
                if (!selSet.has(i)) return s;
                return {
                  ...s,
                  points: s.points.map((p) => {
                    const rx = p[0] - pivotX;
                    const ry = p[1] - pivotY;
                    return [
                      pivotX + rx * cos - ry * sin,
                      pivotY + rx * sin + ry * cos,
                      p[2],
                    ];
                  }),
                };
              });
              onStrokesChange(next);
              return next;
            });
          }
          const selTexts = selectedTextIdsRef.current;
          if (selTexts.size > 0) {
            const next = textsRef.current.map((t) => {
              if (!selTexts.has(t.id)) return t;
              const rx = t.x - pivotX;
              const ry = t.y - pivotY;
              return {
                ...t,
                x: pivotX + rx * cos - ry * sin,
                y: pivotY + rx * sin + ry * cos,
              };
            });
            setTexts(next);
            onTextsChange(next);
          }
          const selShapes = selectedShapeIdsRef.current;
          if (selShapes.size > 0) {
            const next = shapesRef.current.map((s) => {
              if (!selShapes.has(s.id)) return s;
              const rx = s.x - pivotX;
              const ry = s.y - pivotY;
              return {
                ...s,
                x: pivotX + rx * cos - ry * sin,
                y: pivotY + rx * sin + ry * cos,
              };
            });
            setShapes(next);
            onShapesChange(next);
          }
          const selImages = selectedImageIdsRef.current;
          if (selImages.size > 0) {
            const next = imagesRef.current.map((img) => {
              if (!selImages.has(img.id)) return img;
              const rx = img.x - pivotX;
              const ry = img.y - pivotY;
              return {
                ...img,
                x: pivotX + rx * cos - ry * sin,
                y: pivotY + rx * sin + ry * cos,
              };
            });
            setImages(next);
            onImagesChange(next);
          }
          setUndoneStrokes([]);
        }

        rotationAngleRef.current = 0;
        initialBoundsRef.current = null;
        dragStartRef.current = null;
        selectPhaseRef.current = null;
        render();
        return;
      }

      if (!isDrawingRef.current) return;
      isDrawingRef.current = false;

      // Shape tool: commit shape
      if (tool === 'shape' && currentShapeRef.current) {
        const s = currentShapeRef.current;
        if (Math.abs(s.width) > 3 || Math.abs(s.height) > 3) {
          pushUndo();
          const newShapes = [...shapesRef.current, s];
          setShapes(newShapes);
          onShapesChange(newShapes);
        }
        currentShapeRef.current = null;
        render();
        return;
      }

      // Stroke eraser doesn't create a currentStroke, just reset
      if (!currentStrokeRef.current) return;

      if (currentStrokeRef.current.points.length >= 2) {
        const newStrokes = [...strokesRef.current, currentStrokeRef.current];
        setStrokes(newStrokes);
        setUndoneStrokes([]);
        onStrokesChange(newStrokes);
      }

      currentStrokeRef.current = null;
      render();
    };

    // Keyboard shortcuts
    useEffect(() => {
      const handleKeyDown = (e: KeyboardEvent) => {
        // Delete selected strokes, texts, and shapes
        if (tool === 'select' && (selectedIndices.size > 0 || selectedTextIds.size > 0 || selectedShapeIds.size > 0 || selectedImageIds.size > 0) && (e.key === 'Delete' || e.key === 'Backspace')) {
          e.preventDefault();
          pushUndo();
          if (selectedIndices.size > 0) {
            const toDelete = selectedIndices;
            setStrokes((prev) => {
              const deleted = prev.filter((_, i) => toDelete.has(i));
              setUndoneStrokes((u) => [...u, ...deleted]);
              const next = prev.filter((_, i) => !toDelete.has(i));
              onStrokesChange(next);
              return next;
            });
          }
          if (selectedTextIds.size > 0) {
            const toDeleteTexts = selectedTextIds;
            const next = textsRef.current.filter((t) => !toDeleteTexts.has(t.id));
            setTexts(next);
            onTextsChange(next);
          }
          if (selectedShapeIds.size > 0) {
            const toDeleteShapes = selectedShapeIds;
            const next = shapesRef.current.filter((s) => !toDeleteShapes.has(s.id));
            setShapes(next);
            onShapesChange(next);
          }
          if (selectedImageIds.size > 0) {
            const toDeleteImages = selectedImageIds;
            const next = imagesRef.current.filter((img) => !toDeleteImages.has(img.id));
            setImages(next);
            onImagesChange(next);
          }
          setSelectedIndices(new Set());
          setSelectedTextIds(new Set());
          setSelectedShapeIds(new Set());
          setSelectedImageIds(new Set());
          return;
        }

        // Arrow keys: move selection
        if (tool === 'select' && (selectedIndices.size > 0 || selectedTextIds.size > 0 || selectedShapeIds.size > 0 || selectedImageIds.size > 0) &&
            (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
          e.preventDefault();

          // Push undo only on first arrow press of a sequence
          if (!arrowUndoPushedRef.current) {
            pushUndo();
            arrowUndoPushedRef.current = true;
          }
          // Reset after 500ms of no arrow presses
          if (arrowUndoTimerRef.current) clearTimeout(arrowUndoTimerRef.current);
          arrowUndoTimerRef.current = setTimeout(() => { arrowUndoPushedRef.current = false; }, 500);

          const step = e.shiftKey ? 10 : 1;
          const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
          const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;

          if (selectedIndices.size > 0) {
            const sel = selectedIndices;
            setStrokes((prev) => {
              const next = prev.map((s, i) => {
                if (!sel.has(i)) return s;
                return { ...s, points: s.points.map((p) => [p[0] + dx, p[1] + dy, p[2]]) };
              });
              onStrokesChange(next);
              return next;
            });
          }
          if (selectedTextIds.size > 0) {
            const sel = selectedTextIds;
            const next = textsRef.current.map((t) => {
              if (!sel.has(t.id)) return t;
              return { ...t, x: t.x + dx, y: t.y + dy };
            });
            setTexts(next);
            onTextsChange(next);
          }
          if (selectedShapeIds.size > 0) {
            const sel = selectedShapeIds;
            const next = shapesRef.current.map((s) => {
              if (!sel.has(s.id)) return s;
              return { ...s, x: s.x + dx, y: s.y + dy };
            });
            setShapes(next);
            onShapesChange(next);
          }
          if (selectedImageIds.size > 0) {
            const sel = selectedImageIds;
            const next = imagesRef.current.map((img) => {
              if (!sel.has(img.id)) return img;
              return { ...img, x: img.x + dx, y: img.y + dy };
            });
            setImages(next);
            onImagesChange(next);
          }
          return;
        }

        if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
          e.preventDefault();
          if (e.shiftKey) {
            // Redo: check snapshot stack first
            if (redoStackRef.current.length > 0) {
              undoStackRef.current.push({ strokes: [...strokesRef.current], texts: [...textsRef.current], shapes: [...shapesRef.current], images: [...imagesRef.current] });
              const snap = redoStackRef.current.pop()!;
              setStrokes(snap.strokes);
              onStrokesChange(snap.strokes);
              setTexts(snap.texts);
              onTextsChange(snap.texts);
              setShapes(snap.shapes);
              onShapesChange(snap.shapes);
              setImages(snap.images);
              onImagesChange(snap.images);
            } else {
              setUndoneStrokes((prev) => {
                if (prev.length === 0) return prev;
                const last = prev[prev.length - 1];
                setStrokes((s) => {
                  const next = [...s, last];
                  onStrokesChange(next);
                  return next;
                });
                return prev.slice(0, -1);
              });
            }
          } else {
            // Undo: check snapshot stack first
            if (undoStackRef.current.length > 0) {
              redoStackRef.current.push({ strokes: [...strokesRef.current], texts: [...textsRef.current], shapes: [...shapesRef.current], images: [...imagesRef.current] });
              const snap = undoStackRef.current.pop()!;
              setStrokes(snap.strokes);
              onStrokesChange(snap.strokes);
              setTexts(snap.texts);
              onTextsChange(snap.texts);
              setShapes(snap.shapes);
              onShapesChange(snap.shapes);
              setImages(snap.images);
              onImagesChange(snap.images);
            } else {
              setStrokes((prev) => {
                if (prev.length === 0) return prev;
                const last = prev[prev.length - 1];
                setUndoneStrokes((u) => [...u, last]);
                const next = prev.slice(0, -1);
                onStrokesChange(next);
                return next;
              });
            }
          }
          setSelectedIndices(new Set());
          setSelectedTextIds(new Set());
          setSelectedShapeIds(new Set());
          setSelectedImageIds(new Set());
          return;
        }

        // Copy (Ctrl+C)
        if ((e.ctrlKey || e.metaKey) && e.key === 'c' && tool === 'select' &&
            (selectedIndices.size > 0 || selectedTextIds.size > 0 || selectedShapeIds.size > 0 || selectedImageIds.size > 0)) {
          e.preventDefault();
          const copiedStrokes = strokesRef.current.filter((_, i) => selectedIndices.has(i));
          const copiedTexts = textsRef.current.filter((t) => selectedTextIds.has(t.id));
          const copiedShapes = shapesRef.current.filter((s) => selectedShapeIds.has(s.id));
          const copiedImages = imagesRef.current.filter((img) => selectedImageIds.has(img.id));
          clipboardRef.current = { strokes: copiedStrokes, texts: copiedTexts, shapes: copiedShapes, images: copiedImages };
          return;
        }

        // Cut (Ctrl+X)
        if ((e.ctrlKey || e.metaKey) && e.key === 'x' && tool === 'select' &&
            (selectedIndices.size > 0 || selectedTextIds.size > 0 || selectedShapeIds.size > 0 || selectedImageIds.size > 0)) {
          e.preventDefault();
          pushUndo();
          // Copy first
          const copiedStrokes = strokesRef.current.filter((_, i) => selectedIndices.has(i));
          const copiedTexts = textsRef.current.filter((t) => selectedTextIds.has(t.id));
          const copiedShapes = shapesRef.current.filter((s) => selectedShapeIds.has(s.id));
          const copiedImages = imagesRef.current.filter((img) => selectedImageIds.has(img.id));
          clipboardRef.current = { strokes: copiedStrokes, texts: copiedTexts, shapes: copiedShapes, images: copiedImages };
          // Then delete
          if (selectedIndices.size > 0) {
            const toDelete = selectedIndices;
            setStrokes((prev) => {
              const deleted = prev.filter((_, i) => toDelete.has(i));
              setUndoneStrokes((u) => [...u, ...deleted]);
              const next = prev.filter((_, i) => !toDelete.has(i));
              onStrokesChange(next);
              return next;
            });
          }
          if (selectedTextIds.size > 0) {
            const toDeleteTexts = selectedTextIds;
            const nextTexts = textsRef.current.filter((t) => !toDeleteTexts.has(t.id));
            setTexts(nextTexts);
            onTextsChange(nextTexts);
          }
          if (selectedShapeIds.size > 0) {
            const toDeleteShapes = selectedShapeIds;
            const nextShapes = shapesRef.current.filter((s) => !toDeleteShapes.has(s.id));
            setShapes(nextShapes);
            onShapesChange(nextShapes);
          }
          if (selectedImageIds.size > 0) {
            const toDeleteImages = selectedImageIds;
            const nextImages = imagesRef.current.filter((img) => !toDeleteImages.has(img.id));
            setImages(nextImages);
            onImagesChange(nextImages);
          }
          setSelectedIndices(new Set());
          setSelectedTextIds(new Set());
          setSelectedShapeIds(new Set());
          setSelectedImageIds(new Set());
          return;
        }

        // Paste (Ctrl+V) — internal clipboard elements only
        if ((e.ctrlKey || e.metaKey) && e.key === 'v' && tool === 'select') {
          const clip = clipboardRef.current;
          if (clip.strokes.length === 0 && clip.texts.length === 0 && clip.shapes.length === 0 && clip.images.length === 0) return;
          e.preventDefault();
          pushUndo();
          const PASTE_OFFSET = 20;
          if (clip.strokes.length > 0) {
            const pastedStrokes = clip.strokes.map((s) => ({
              ...s,
              points: s.points.map((p) => [p[0] + PASTE_OFFSET, p[1] + PASTE_OFFSET, p[2]]),
            }));
            setStrokes((prev) => {
              const newIndices = new Set(pastedStrokes.map((_, i) => prev.length + i));
              const next = [...prev, ...pastedStrokes];
              onStrokesChange(next);
              setSelectedIndices(newIndices);
              return next;
            });
          }
          if (clip.texts.length > 0) {
            const pastedTexts = clip.texts.map((t) => ({
              ...t,
              id: `txt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              x: t.x + PASTE_OFFSET,
              y: t.y + PASTE_OFFSET,
            }));
            const nextTexts = [...textsRef.current, ...pastedTexts];
            setTexts(nextTexts);
            onTextsChange(nextTexts);
            setSelectedTextIds(new Set(pastedTexts.map((t) => t.id)));
          }
          if (clip.shapes.length > 0) {
            const pastedShapes = clip.shapes.map((s) => ({
              ...s,
              id: `shape_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              x: s.x + PASTE_OFFSET,
              y: s.y + PASTE_OFFSET,
            }));
            const nextShapes = [...shapesRef.current, ...pastedShapes];
            setShapes(nextShapes);
            onShapesChange(nextShapes);
            setSelectedShapeIds(new Set(pastedShapes.map((s) => s.id)));
          }
          if (clip.images.length > 0) {
            const pastedImages = clip.images.map((img) => ({
              ...img,
              id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              x: img.x + PASTE_OFFSET,
              y: img.y + PASTE_OFFSET,
            }));
            const nextImages = [...imagesRef.current, ...pastedImages];
            setImages(nextImages);
            onImagesChange(nextImages);
            setSelectedImageIds(new Set(pastedImages.map((img) => img.id)));
          }
          clipboardRef.current = {
            strokes: clip.strokes.map((s) => ({
              ...s,
              points: s.points.map((p) => [p[0] + PASTE_OFFSET, p[1] + PASTE_OFFSET, p[2]]),
            })),
            texts: clip.texts.map((t) => ({ ...t, x: t.x + PASTE_OFFSET, y: t.y + PASTE_OFFSET })),
            shapes: clip.shapes.map((s) => ({ ...s, x: s.x + PASTE_OFFSET, y: s.y + PASTE_OFFSET })),
            images: clip.images.map((img) => ({ ...img, x: img.x + PASTE_OFFSET, y: img.y + PASTE_OFFSET })),
          };
          return;
        }
      };

      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }, [onStrokesChange, onTextsChange, onShapesChange, onImagesChange, tool, selectedIndices, selectedTextIds, selectedShapeIds, selectedImageIds, pushUndo]);

    // Paste event listener — handles images from system clipboard
    useEffect(() => {
      const handlePaste = (e: ClipboardEvent) => {
        if (!e.clipboardData) return;
        // Skip if keydown handler already processed this as internal paste
        if (e.defaultPrevented) return;
        const items = e.clipboardData.items;
        for (let i = 0; i < items.length; i++) {
          if (items[i].type.startsWith('image/')) {
            e.preventDefault();
            const blob = items[i].getAsFile();
            if (!blob) return;
            const reader = new FileReader();
            reader.onload = () => {
              const dataUrl = reader.result as string;
              const img = new Image();
              img.onload = () => {
                pushUndo();
                const maxW = 400;
                const scale = img.width > maxW ? maxW / img.width : 1;
                const pos = lastMousePosRef.current;
                const newImg: ImageElement = {
                  id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                  x: pos.x - (img.width * scale) / 2,
                  y: pos.y - (img.height * scale) / 2,
                  width: img.width * scale,
                  height: img.height * scale,
                  src: dataUrl,
                };
                imageCache.set(dataUrl, img);
                const next = [...imagesRef.current, newImg];
                setImages(next);
                onImagesChange(next);
                setSelectedIndices(new Set());
                setSelectedTextIds(new Set());
                setSelectedShapeIds(new Set());
                setSelectedImageIds(new Set([newImg.id]));
                onToolChange('select');
              };
              img.src = dataUrl;
            };
            reader.readAsDataURL(blob);
            return;
          }
        }
      };

      window.addEventListener('paste', handlePaste);
      return () => window.removeEventListener('paste', handlePaste);
    }, [onImagesChange, pushUndo]);

    const committingRef = useRef(false);

    const commitText = useCallback(() => {
      if (!editingText || committingRef.current) return;
      committingRef.current = true;
      const value = textInputValue.trim();
      if (value) {
        if (editingText.id) {
          const next = textsRef.current.map((t) =>
            t.id === editingText.id ? { ...t, content: value, color, fontSize: textSize } : t
          );
          setTexts(next);
          onTextsChange(next);
        } else {
          const newText: TextElement = {
            id: `text_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            x: editingText.x,
            y: editingText.y,
            content: value,
            color,
            fontSize: textSize,
          };
          const next = [...textsRef.current, newText];
          setTexts(next);
          onTextsChange(next);
        }
      } else if (editingText.id) {
        const next = textsRef.current.filter((t) => t.id !== editingText.id);
        setTexts(next);
        onTextsChange(next);
      }
      setEditingText(null);
      setTextInputValue('');
    }, [editingText, textInputValue, color, textSize, onTextsChange]);

    // Focus text input when editing starts
    useEffect(() => {
      if (editingText) {
        committingRef.current = false;
        // Use rAF to ensure DOM is ready and no competing focus events
        requestAnimationFrame(() => {
          if (textInputRef.current) textInputRef.current.focus();
        });
      }
    }, [editingText]);

    // Dismiss text editor when switching tools
    useEffect(() => {
      if (tool !== 'text' && editingText) {
        commitText();
      }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tool]);

    const [hoverCursor, setHoverCursor] = useState<string | null>(null);

    // Update cursor when hovering over handles
    const handleMouseMove = useCallback((e: React.PointerEvent) => {
      if (tool !== 'select' || selectPhaseRef.current) { setHoverCursor(null); return; }
      const bounds = getSelectionBounds();
      if (!bounds) { setHoverCursor(null); return; }
      const [px, py] = (() => {
        const canvas = canvasRef.current;
        if (!canvas) return [0, 0];
        const rect = canvas.getBoundingClientRect();
        return [e.clientX - rect.left, e.clientY - rect.top];
      })();
      const hit = hitTestHandle(px, py, bounds, { x: 0, y: 0 });
      setHoverCursor(hit ? getResizeCursor(hit) : null);
    }, [tool, getSelectionBounds]);

    const cursorStyle = hoverCursor
      || (tool === 'hand' ? 'grab'
      : tool === 'select' ? 'crosshair'
      : tool === 'text' ? 'text'
      : tool === 'shape' ? 'crosshair'
      : 'crosshair');

    return (
      <div ref={containerRef} className="relative h-full w-full overflow-hidden">
        <canvas
          ref={canvasRef}
          className="block h-full w-full touch-none"
          style={{ cursor: cursorStyle, backgroundColor: 'var(--canvas-bg)' }}
          onPointerDown={handlePointerDown}
          onPointerMove={(e) => { handlePointerMove(e); handleMouseMove(e); }}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          onDoubleClick={(e) => {
            const canvas = canvasRef.current;
            if (!canvas) return;
            const rect = canvas.getBoundingClientRect();
            const px = e.clientX - rect.left;
            const py = e.clientY - rect.top;
            const ctx = canvas.getContext('2d');
            if (!ctx) return;
            const hitId = findTextAtPoint(ctx, textsRef.current, px, py);
            if (hitId) {
              const t = textsRef.current.find((tx) => tx.id === hitId);
              if (t) {
                setSelectedIndices(new Set());
                setSelectedTextIds(new Set());
                setEditingText({ x: t.x, y: t.y, id: t.id });
                setTextInputValue(t.content);
              }
            }
          }}
        />
        {editingText && (() => {
          const fs = editingText.id
            ? textsRef.current.find((t) => t.id === editingText.id)?.fontSize ?? textSize
            : textSize;
          const lh = fs * 1.2;
          const lines = textInputValue.split('\n');
          const longestLine = lines.reduce((a, b) => a.length > b.length ? a : b, '');
          const charW = fs * 0.6;
          const containerW = containerRef.current?.getBoundingClientRect().width ?? 600;
          const maxW = containerW - editingText.x - 16;
          const w = Math.min(maxW, Math.max(40, (longestLine.length + 1) * charW));
          const h = Math.max(lh, lines.length * lh);
          return (
            <textarea
              ref={textInputRef}
              autoFocus
              value={textInputValue}
              onChange={(e) => setTextInputValue(e.target.value)}
              onBlur={() => {
                setTimeout(() => commitText(), 50);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Escape') {
                  e.preventDefault();
                  commitText();
                }
              }}
              className="absolute outline-none resize-none z-50 border border-accent/40 rounded"
              style={{
                left: editingText.x,
                top: editingText.y,
                color,
                backgroundColor: 'rgba(255,255,255,0.85)',
                fontSize: fs,
                fontFamily: 'sans-serif',
                lineHeight: `${lh}px`,
                width: w + 8,
                height: h + 4,
                padding: '1px 3px',
                caretColor: color,
                boxSizing: 'content-box',
                overflow: 'hidden',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
              }}
            />
          );
        })()}
      </div>
    );
  }
);

export default DrawingCanvas;
