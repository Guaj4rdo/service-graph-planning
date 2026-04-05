import { create } from 'zustand';
import type { DrawingTool, EraserMode, ShapeType } from '@/types/drawing';
import { defaultColor } from '@/lib/palette';

interface ToolState {
  tool: DrawingTool;
  color: string;
  size: number;
  textSize: number;
  style: 'solid' | 'dashed' | 'dotted';
  eraserMode: EraserMode;
  shapeType: ShapeType;
  shapeSize: number;
  setTool: (tool: DrawingTool) => void;
  setColor: (color: string) => void;
  setSize: (size: number) => void;
  setTextSize: (size: number) => void;
  setStyle: (style: 'solid' | 'dashed' | 'dotted') => void;
  setEraserMode: (mode: EraserMode) => void;
  setShapeType: (type: ShapeType) => void;
  setShapeSize: (size: number) => void;
}

export const useToolStore = create<ToolState>((set) => ({
  tool: 'pen',
  color: defaultColor,
  size: 8,
  textSize: 24,
  style: 'solid',
  eraserMode: 'pixel',
  shapeType: 'rect',
  shapeSize: 2,
  setTool: (tool) => set({ tool }),
  setColor: (color) => set({ color }),
  setSize: (size) => set({ size }),
  setTextSize: (textSize) => set({ textSize }),
  setStyle: (style) => set({ style }),
  setEraserMode: (mode) => set({ eraserMode: mode }),
  setShapeType: (shapeType) => set({ shapeType }),
  setShapeSize: (shapeSize) => set({ shapeSize }),
}));
