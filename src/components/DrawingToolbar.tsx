'use client';

import React, { useRef, useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import type { DrawingTool, EraserMode, ShapeType } from '@/types/drawing';
import type { CanvasSize } from '@/types';

interface DrawingToolbarProps {
  tool: DrawingTool;
  color: string;
  size: number;
  style: 'solid' | 'dashed' | 'dotted';
  eraserMode: EraserMode;
  canvasSize: CanvasSize | null;
  textSize: number;
  onToolChange: (tool: DrawingTool) => void;
  onColorChange: (color: string) => void;
  onSizeChange: (size: number) => void;
  onStyleChange: (style: 'solid' | 'dashed' | 'dotted') => void;
  onEraserModeChange: (mode: EraserMode) => void;
  onCanvasSizeChange: (size: CanvasSize | null) => void;
  shapeType: ShapeType;
  shapeSize: number;
  onShapeTypeChange: (type: ShapeType) => void;
  onShapeSizeChange: (size: number) => void;
  onTextSizeChange: (size: number) => void;
  resizeEnabled: boolean;
  isResizing: boolean;
  onResizeToggle: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

import { getTheme, getPenColors, type ThemeId } from '@/lib/palette';
import { useThemeStore } from '@/store/themeStore';

const SIZES = [
  { value: 4, label: 'Fino' },
  { value: 8, label: 'Normal' },
  { value: 14, label: 'Grueso' },
  { value: 22, label: 'Muy grueso' },
];

const STYLES: { value: 'solid' | 'dashed' | 'dotted'; label: string }[] = [
  { value: 'solid', label: 'Solido' },
  { value: 'dashed', label: 'Discontinuo' },
  { value: 'dotted', label: 'Punteado' },
];

const SHAPES: { value: ShapeType; label: string; icon: React.ReactNode }[] = [
  {
    value: 'rect', label: 'Rectangulo',
    icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2" /></svg>,
  },
  {
    value: 'ellipse', label: 'Elipse',
    icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><ellipse cx="12" cy="12" rx="10" ry="8" /></svg>,
  },
  {
    value: 'triangle', label: 'Triangulo',
    icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><polygon points="12,3 22,21 2,21" /></svg>,
  },
  {
    value: 'diamond', label: 'Rombo',
    icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><polygon points="12,2 22,12 12,22 2,12" /></svg>,
  },
  {
    value: 'line', label: 'Linea',
    icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="4" y1="20" x2="20" y2="4" /></svg>,
  },
];

const SCROLL_AMOUNT = 120;

export default function DrawingToolbar({
  tool,
  color,
  size,
  style,
  eraserMode,
  onToolChange,
  onColorChange,
  onSizeChange,
  onStyleChange,
  onEraserModeChange,
  onCanvasSizeChange,
  textSize,
  onTextSizeChange,
  shapeType,
  shapeSize,
  onShapeTypeChange,
  onShapeSizeChange,
  resizeEnabled,
  isResizing,
  onResizeToggle,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  canvasSize,
}: DrawingToolbarProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const sizeInputRef = useRef<HTMLInputElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const themeId = useThemeStore((s) => s.themeId);
  const COLORS = getPenColors(getTheme(themeId));

  const [canScrollRight, setCanScrollRight] = useState(false);
  const [editingSize, setEditingSize] = useState(false);
  const [sizeInputValue, setSizeInputValue] = useState(String(size));
  const [showCanvasSize, setShowCanvasSize] = useState(false);
  const [editingTextSize, setEditingTextSize] = useState(false);
  const [textSizeInputValue, setTextSizeInputValue] = useState(String(textSize));
  const textSizeInputRef = useRef<HTMLInputElement>(null);
  const [canvasW, setCanvasW] = useState(String(canvasSize?.width ?? ''));
  const [canvasH, setCanvasH] = useState(String(canvasSize?.height ?? ''));
  const colorPickerRef = useRef<HTMLInputElement>(null);
  const [editingShapeSize, setEditingShapeSize] = useState(false);
  const [shapeSizeInputValue, setShapeSizeInputValue] = useState(String(shapeSize));
  const shapeSizeInputRef = useRef<HTMLInputElement>(null);
  const [showShapes, setShowShapes] = useState(false);
  const shapesBtnRef = useRef<HTMLButtonElement>(null);
  const shapesDropdownRef = useRef<HTMLDivElement>(null);
  const [shapesDropdownPos, setShapesDropdownPos] = useState<{ left: number; top: number } | null>(null);

  const commitCanvasSize = () => {
    const w = Math.round(Number(canvasW));
    const h = Math.round(Number(canvasH));
    if (w >= 100 && h >= 100) {
      onCanvasSizeChange({ width: w, height: h });
    }
    setShowCanvasSize(false);
  };

  const commitTextSizeEdit = () => {
    const val = Math.min(200, Math.max(8, Math.round(Number(textSizeInputValue) || textSize)));
    onTextSizeChange(val);
    setEditingTextSize(false);
  };

  const commitShapeSizeEdit = () => {
    const val = Math.min(100, Math.max(1, Math.round(Number(shapeSizeInputValue) || shapeSize)));
    onShapeSizeChange(val);
    setEditingShapeSize(false);
  };

  const commitSizeEdit = () => {
    const val = Math.min(100, Math.max(1, Math.round(Number(sizeInputValue) || size)));
    onSizeChange(val);
    setEditingSize(false);
  };

  useEffect(() => {
    if (editingShapeSize && shapeSizeInputRef.current) {
      shapeSizeInputRef.current.focus();
      shapeSizeInputRef.current.select();
    }
  }, [editingShapeSize]);

  useEffect(() => {
    if (editingSize && sizeInputRef.current) {
      sizeInputRef.current.focus();
      sizeInputRef.current.select();
    }
  }, [editingSize]);

  useEffect(() => {
    if (editingTextSize && textSizeInputRef.current) {
      textSizeInputRef.current.focus();
      textSizeInputRef.current.select();
    }
  }, [editingTextSize]);

  // Compute dropdown position when opening
  useEffect(() => {
    if (!showShapes || !shapesBtnRef.current) {
      setShapesDropdownPos(null);
      return;
    }
    const rect = shapesBtnRef.current.getBoundingClientRect();
    setShapesDropdownPos({
      left: rect.left + rect.width / 2,
      top: rect.top,
    });
  }, [showShapes]);

  // Close shapes dropdown on outside click
  useEffect(() => {
    if (!showShapes) return;
    const handleClick = (e: MouseEvent) => {
      const target = e.target as Node;
      const inDropdown = shapesDropdownRef.current?.contains(target);
      const inBtn = shapesBtnRef.current?.contains(target);
      if (!inDropdown && !inBtn) {
        setShowShapes(false);
      }
    };
    document.addEventListener('pointerdown', handleClick);
    return () => document.removeEventListener('pointerdown', handleClick);
  }, [showShapes]);

  const checkOverflow = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 1);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
  }, []);

  useEffect(() => {
    checkOverflow();
    const el = scrollRef.current;
    if (!el) return;
    el.addEventListener('scroll', checkOverflow, { passive: true });
    const ro = new ResizeObserver(checkOverflow);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', checkOverflow);
      ro.disconnect();
    };
  }, [checkOverflow]);

  const scroll = (direction: 'left' | 'right') => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollBy({
      left: direction === 'left' ? -SCROLL_AMOUNT : SCROLL_AMOUNT,
      behavior: 'smooth',
    });
  };

  return (
    <div className="relative flex items-center max-w-full">
      {/* Left arrow */}
      {canScrollLeft && (
        <button
          onClick={() => scroll('left')}
          className="flex-shrink-0 p-1 rounded-full bg-canvas-bg/80 text-muted/60 hover:text-muted hover:bg-canvas-bg transition-colors shadow-sm z-10 mr-1"
          title="Anterior"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
      )}

      {/* Scrollable toolbar */}
      <div
        ref={scrollRef}
        className="flex items-center gap-3 bg-canvas-bg rounded-full px-6 py-2 shadow-md overflow-x-auto scrollbar-hide"
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
      >
        {/* Tools */}
        <div className="flex items-center gap-1 flex-shrink-0">
          {/* Select */}
          <button
            onClick={() => onToolChange('select')}
            className={`p-1.5 rounded-full transition-colors ${
              tool === 'select'
                ? 'bg-muted/20 text-muted'
                : 'text-muted/60 hover:text-muted hover:bg-muted/10'
            }`}
            title="Seleccionar"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 3l7.07 16.97 2.51-7.39 7.39-2.51L3 3z" />
              <path d="M13 13l6 6" />
            </svg>
          </button>

          {/* Hand */}
          <button
            onClick={() => onToolChange('hand')}
            className={`p-1.5 rounded-full transition-colors ${
              tool === 'hand'
                ? 'bg-muted/20 text-muted'
                : 'text-muted/60 hover:text-muted hover:bg-muted/10'
            }`}
            title="Mover"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v0" />
              <path d="M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2" />
              <path d="M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8" />
              <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
            </svg>
          </button>

          {/* Separator */}
          <div className="w-px h-5 bg-muted/20 mx-1" />

          {/* Pen */}
          <button
            onClick={() => onToolChange('pen')}
            className={`p-1.5 rounded-full transition-colors ${
              tool === 'pen'
                ? 'bg-muted/20 text-muted'
                : 'text-muted/60 hover:text-muted hover:bg-muted/10'
            }`}
            title="Lapiz"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
              <path d="m15 5 4 4" />
            </svg>
          </button>

          {/* Text */}
          <button
            onClick={() => onToolChange('text')}
            className={`p-1.5 rounded-full transition-colors ${
              tool === 'text'
                ? 'bg-muted/20 text-muted'
                : 'text-muted/60 hover:text-muted hover:bg-muted/10'
            }`}
            title="Texto"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="4 7 4 4 20 4 20 7" />
              <line x1="9" y1="20" x2="15" y2="20" />
              <line x1="12" y1="4" x2="12" y2="20" />
            </svg>
          </button>

          {/* Text size — visible when text tool is selected */}
          {tool === 'text' && (
            editingTextSize ? (
              <input
                ref={textSizeInputRef}
                type="number"
                min={8}
                max={200}
                value={textSizeInputValue}
                onChange={(e) => setTextSizeInputValue(e.target.value)}
                onBlur={commitTextSizeEdit}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitTextSizeEdit();
                  if (e.key === 'Escape') setEditingTextSize(false);
                }}
                className="w-10 h-6 text-center text-xs font-mono bg-muted/10 text-muted rounded-full outline-none border border-muted/20 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
            ) : (
              <button
                onClick={() => {
                  setTextSizeInputValue(String(textSize));
                  setEditingTextSize(true);
                }}
                className="flex items-center justify-center h-6 px-1.5 rounded-full text-[11px] font-mono text-muted/60 hover:bg-muted/10 transition-colors border border-dashed border-muted/20"
                title="Tamaño de texto"
              >
                {textSize}px
              </button>
            )
          )}

          {/* Shape tool with dropdown (left click) / cycle (right click) */}
          <div className="relative">
            <button
              ref={shapesBtnRef}
              onClick={() => {
                if (tool === 'shape') {
                  setShowShapes((v) => !v);
                } else {
                  onToolChange('shape');
                  setShowShapes(false);
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                const idx = SHAPES.findIndex((s) => s.value === shapeType);
                const next = SHAPES[(idx + 1) % SHAPES.length];
                onShapeTypeChange(next.value);
                onToolChange('shape');
              }}
              className={`p-1.5 rounded-full transition-colors ${
                tool === 'shape'
                  ? 'bg-muted/20 text-muted'
                  : 'text-muted/60 hover:text-muted hover:bg-muted/10'
              }`}
              title={`Formas: ${SHAPES.find((s) => s.value === shapeType)?.label ?? 'Rectangulo'} (click derecho para alternar)`}
            >
              <span className="[&>svg]:w-5 [&>svg]:h-5">
                {SHAPES.find((s) => s.value === shapeType)?.icon}
              </span>
            </button>
            {showShapes && shapesDropdownPos && createPortal(
              <div
                ref={shapesDropdownRef}
                className="fixed bg-canvas-bg rounded-xl shadow-lg border border-muted/10 p-1.5 z-[9999] flex flex-col gap-0.5 min-w-[120px]"
                style={{
                  left: shapesDropdownPos.left,
                  top: shapesDropdownPos.top - 8,
                  transform: 'translate(-50%, -100%)',
                }}
              >
                {SHAPES.map((s) => (
                  <button
                    key={s.value}
                    onClick={() => {
                      onShapeTypeChange(s.value);
                      onToolChange('shape');
                      setShowShapes(false);
                    }}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors whitespace-nowrap ${
                      shapeType === s.value && tool === 'shape'
                        ? 'bg-muted/20 text-muted font-semibold'
                        : 'text-muted/60 hover:bg-muted/10 hover:text-muted'
                    }`}
                  >
                    {s.icon}
                    {s.label}
                  </button>
                ))}
              </div>,
              document.body
            )}
          </div>

          {/* Shape stroke size — visible when shape tool is selected */}
          {tool === 'shape' && (
            editingShapeSize ? (
              <input
                ref={shapeSizeInputRef}
                type="number"
                min={1}
                max={100}
                value={shapeSizeInputValue}
                onChange={(e) => setShapeSizeInputValue(e.target.value)}
                onBlur={commitShapeSizeEdit}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitShapeSizeEdit();
                  if (e.key === 'Escape') setEditingShapeSize(false);
                }}
                className="w-10 h-6 text-center text-xs font-mono bg-muted/10 text-muted rounded-full outline-none border border-muted/20 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
            ) : (
              <button
                onClick={() => {
                  setShapeSizeInputValue(String(shapeSize));
                  setEditingShapeSize(true);
                }}
                className="flex items-center justify-center h-6 px-1.5 rounded-full text-[11px] font-mono text-muted/60 hover:bg-muted/10 transition-colors border border-dashed border-muted/20"
                title="Grosor de trazo"
              >
                {shapeSize}px
              </button>
            )
          )}

          {/* Eraser — click izquierdo activa, click derecho alterna pixel/stroke */}
          <button
            onClick={() => {
              if (tool === 'eraser') {
                onEraserModeChange(eraserMode === 'pixel' ? 'stroke' : 'pixel');
              } else {
                onToolChange('eraser');
              }
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              onEraserModeChange(eraserMode === 'pixel' ? 'stroke' : 'pixel');
              onToolChange('eraser');
            }}
            className={`p-1.5 rounded-full transition-colors ${
              tool === 'eraser'
                ? 'bg-muted/20 text-muted'
                : 'text-muted/60 hover:text-muted hover:bg-muted/10'
            }`}
            title={`Borrador: ${eraserMode === 'pixel' ? 'pixel' : 'trazo completo'} (click derecho para alternar)`}
          >
            {eraserMode === 'pixel' ? (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21" />
                <path d="M22 21H7" />
                <path d="m5 11 9 9" />
              </svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21" />
                <path d="M22 21H7" />
                <path d="m5 11 9 9" />
                <line x1="4" y1="4" x2="20" y2="20" stroke="currentColor" strokeWidth="2.5" />
              </svg>
            )}
          </button>

          {/* Separator */}
          <div className="w-px h-5 bg-muted/20 mx-1" />

          {/* Undo */}
          <button
            onClick={onUndo}
            disabled={!canUndo}
            className={`p-1.5 rounded-full transition-colors ${
              canUndo
                ? 'text-muted/60 hover:text-muted hover:bg-muted/10'
                : 'text-muted/20 cursor-default'
            }`}
            title="Deshacer (Ctrl+Z)"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 7v6h6" />
              <path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
            </svg>
          </button>

          {/* Redo */}
          <button
            onClick={onRedo}
            disabled={!canRedo}
            className={`p-1.5 rounded-full transition-colors ${
              canRedo
                ? 'text-muted/60 hover:text-muted hover:bg-muted/10'
                : 'text-muted/20 cursor-default'
            }`}
            title="Rehacer (Ctrl+Shift+Z)"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 7v6h-6" />
              <path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3L21 13" />
            </svg>
          </button>
        </div>

        {/* Separator */}
        <div className="w-px h-5 bg-muted/20 flex-shrink-0" />

        {/* Colors */}
        <div className="flex flex-col items-center gap-0.5 flex-shrink-0">
          <div className="flex items-center gap-1.5">
            {COLORS.map((c) => (
              <button
                key={c.value}
                onClick={() => { onColorChange(c.value); onToolChange('pen'); }}
                className={`w-5 h-5 rounded-full border-2 transition-transform ${
                  color === c.value ? 'border-muted scale-125' : 'border-transparent hover:scale-110'
                }`}
                style={{ backgroundColor: c.value }}
                title={c.label}
              />
            ))}
            {/* Color picker */}
            <div className="relative w-5 h-5">
              <input
                ref={colorPickerRef}
                type="color"
                value={color}
                onChange={(e) => { onColorChange(e.target.value); onToolChange('pen'); }}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
              <div
                className={`w-5 h-5 rounded-full border-2 border-dashed pointer-events-none ${
                  COLORS.some((c) => c.value === color)
                    ? 'border-muted/30 bg-transparent'
                    : 'border-muted scale-125'
                } transition-transform flex items-center justify-center`}
                style={{ backgroundColor: COLORS.some((c) => c.value === color) ? 'transparent' : color }}
              >
                {COLORS.some((c) => c.value === color) && (
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="text-muted/50">
                    <circle cx="12" cy="12" r="4" fill="currentColor" />
                  </svg>
                )}
              </div>
            </div>
          </div>
          <span className="text-[10px] text-muted/40 tracking-wide">stroke</span>
        </div>

        {/* Separator */}
        <div className="w-px h-5 bg-muted/20 flex-shrink-0" />

        {/* Stroke width */}
        <div className="flex flex-col items-center gap-0.5 flex-shrink-0">
          <div className="flex items-center gap-1">
            {SIZES.map((s) => (
              <button
                key={s.value}
                onClick={() => onSizeChange(s.value)}
                className={`flex items-center justify-center w-6 h-6 rounded-full transition-colors ${
                  size === s.value
                    ? 'bg-muted/20'
                    : 'hover:bg-muted/10'
                }`}
                title={s.label}
              >
                <div
                  className="rounded-full bg-muted"
                  style={{
                    width: `${Math.min(s.value * 0.8, 16)}px`,
                    height: `${Math.min(s.value * 0.8, 16)}px`,
                  }}
                />
              </button>
            ))}
            {/* Custom size button/input */}
            {editingSize ? (
              <input
                ref={sizeInputRef}
                type="number"
                min={1}
                max={100}
                value={sizeInputValue}
                onChange={(e) => setSizeInputValue(e.target.value)}
                onBlur={commitSizeEdit}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitSizeEdit();
                  if (e.key === 'Escape') setEditingSize(false);
                }}
                className="w-9 h-6 text-center text-xs font-mono bg-muted/10 text-muted rounded-full outline-none border border-muted/20 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
            ) : (
              <button
                onClick={() => {
                  setSizeInputValue(String(size));
                  setEditingSize(true);
                }}
                className="flex items-center justify-center w-9 h-6 rounded-full text-xs font-mono text-muted/60 hover:bg-muted/10 transition-colors border border-dashed border-muted/20"
                title="Tamaño personalizado"
              >
                {size}
              </button>
            )}
          </div>
          <span className="text-[10px] text-muted/40 tracking-wide">stroke width</span>
        </div>

        {/* Separator */}
        <div className="w-px h-5 bg-muted/20 flex-shrink-0" />

        {/* Stroke style */}
        <div className="flex flex-col items-center gap-0.5 flex-shrink-0">
          <div className="flex items-center gap-1">
            {STYLES.map((s) => (
              <button
                key={s.value}
                onClick={() => onStyleChange(s.value)}
                className={`flex items-center justify-center w-8 h-6 rounded-full transition-colors ${
                  style === s.value
                    ? 'bg-muted/20'
                    : 'hover:bg-muted/10'
                }`}
                title={s.label}
              >
                <svg width="24" height="4" viewBox="0 0 24 4">
                  <line
                    x1="0" y1="2" x2="24" y2="2"
                    stroke="currentColor"
                    strokeWidth="2"
                    className="text-muted"
                    strokeDasharray={
                      s.value === 'dashed' ? '6,4' :
                      s.value === 'dotted' ? '2,4' :
                      'none'
                    }
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            ))}
          </div>
          <span className="text-[10px] text-muted/40 tracking-wide">stroke style</span>
        </div>

      </div>

      {/* Right arrow */}
      {canScrollRight && (
        <button
          onClick={() => scroll('right')}
          className="flex-shrink-0 p-1 rounded-full bg-canvas-bg/80 text-muted/60 hover:text-muted hover:bg-canvas-bg transition-colors shadow-sm z-10 ml-1"
          title="Siguiente"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      )}

      {/* Canvas size — outside scrollable area so dropdown isn't clipped */}
      <div className="relative flex-shrink-0 ml-2">
        <button
          onClick={() => {
            onResizeToggle();
            setCanvasW(String(canvasSize?.width ?? ''));
            setCanvasH(String(canvasSize?.height ?? ''));
            setShowCanvasSize((v) => !v);
          }}
          className={`p-1.5 rounded-full transition-colors ${
            resizeEnabled
              ? 'bg-toolbar-text-muted/20 text-toolbar-text'
              : 'text-toolbar-text-muted/60 hover:text-toolbar-text hover:bg-toolbar-text-muted/10'
          }`}
          title="Tamaño del lienzo"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 3l-6.5 6.5" />
            <path d="M21 8V3h-5" />
            <path d="M3 21l6.5-6.5" />
            <path d="M3 16v5h5" />
          </svg>
        </button>

        {showCanvasSize && !isResizing && (
          <div className="absolute bottom-full mb-2 right-0 bg-canvas-bg rounded-xl shadow-lg border border-muted/10 p-3 z-50 min-w-[200px]">
            <button
              onClick={() => {
                onCanvasSizeChange(null);
                setShowCanvasSize(false);
              }}
              className={`w-full px-2 py-1 text-[11px] rounded-full transition-colors mb-2 ${
                canvasSize === null
                  ? 'bg-muted/20 text-muted font-semibold'
                  : 'text-muted/60 hover:bg-muted/10'
              }`}
            >
              Auto
            </button>
            <div className="flex items-center gap-1 mb-1">
              <label className="text-[10px] text-muted/50 w-7">W</label>
              <input
                type="number"
                min={100}
                max={4000}
                placeholder="ancho"
                value={canvasW}
                onChange={(e) => setCanvasW(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') commitCanvasSize(); if (e.key === 'Escape') setShowCanvasSize(false); }}
                className="flex-1 px-2 py-1 text-xs font-mono bg-muted/5 text-muted rounded outline-none border border-muted/15 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
            </div>
            <div className="flex items-center gap-1 mb-2">
              <label className="text-[10px] text-muted/50 w-7">H</label>
              <input
                type="number"
                min={100}
                max={4000}
                placeholder="alto"
                value={canvasH}
                onChange={(e) => setCanvasH(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') commitCanvasSize(); if (e.key === 'Escape') setShowCanvasSize(false); }}
                className="flex-1 px-2 py-1 text-xs font-mono bg-muted/5 text-muted rounded outline-none border border-muted/15 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
            </div>
            <button
              onClick={commitCanvasSize}
              className="w-full py-1 text-xs rounded-full bg-muted/10 text-muted hover:bg-muted/20 transition-colors"
            >
              Aplicar
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
