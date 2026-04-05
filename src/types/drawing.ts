export interface StrokeData {
  points: number[][]; // [x, y, pressure]
  color: string;
  size: number;
  style: 'solid' | 'dashed' | 'dotted';
  isEraser: boolean;
}

export interface TextElement {
  id: string;
  x: number;
  y: number;
  content: string;
  color: string;
  fontSize: number;
}

export type DrawingTool = 'select' | 'hand' | 'pen' | 'eraser' | 'text' | 'shape';
export type EraserMode = 'pixel' | 'stroke';
export type ShapeType = 'rect' | 'ellipse' | 'triangle' | 'diamond' | 'line';

export interface ShapeElement {
  id: string;
  type: ShapeType;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  size: number; // stroke width
  style: 'solid' | 'dashed' | 'dotted';
}

export interface ImageElement {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  src: string; // base64 data URL
}

export interface DrawingState {
  tool: DrawingTool;
  color: string;
  size: number;
  style: 'solid' | 'dashed' | 'dotted';
}

export interface CanvasSnapshot {
  strokes: StrokeData[];
  texts?: TextElement[];
  shapes?: ShapeElement[];
  images?: ImageElement[];
  version: 2;
}
