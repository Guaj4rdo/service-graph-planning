import { create } from 'zustand';
import { type ThemeId, applyTheme, getTheme, getPenColors, getDefaultColor } from '@/lib/palette';
import config from '@/lib/palette.json';

const STORAGE_KEY = 'noted:theme';

function loadSavedTheme(): ThemeId {
  if (typeof window === 'undefined') return config.defaultTheme as ThemeId;
  return (localStorage.getItem(STORAGE_KEY) as ThemeId) || (config.defaultTheme as ThemeId);
}

interface ThemeState {
  themeId: ThemeId;
  setTheme: (id: ThemeId) => void;
  /** Call once on app mount to apply the saved theme */
  init: () => void;
}

export const useThemeStore = create<ThemeState>((set) => ({
  themeId: config.defaultTheme as ThemeId,

  setTheme: (id) => {
    applyTheme(id);
    localStorage.setItem(STORAGE_KEY, id);

    // Also update tool store's default color to match new theme
    const theme = getTheme(id);
    const { useToolStore } = require('@/store/toolStore');
    const penCols = getPenColors(theme);
    const currentColor = useToolStore.getState().color;
    // If current color isn't in new palette, reset to default
    if (!penCols.some((c: { value: string }) => c.value === currentColor)) {
      useToolStore.getState().setColor(getDefaultColor(theme));
    }

    set({ themeId: id });
  },

  init: () => {
    const saved = loadSavedTheme();
    applyTheme(saved);
    set({ themeId: saved });
  },
}));
