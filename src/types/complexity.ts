export type Complexity = 'XS' | 'S' | 'M' | 'L' | 'XL';

export const COMPLEXITY_OPTIONS: Complexity[] = ['XS', 'S', 'M', 'L', 'XL'];

export const COMPLEXITY_COLORS: Record<Complexity, string> = {
  XS: '#6BCB77',
  S: '#4D96FF',
  M: '#FFD93D',
  L: '#FF914D',
  XL: '#FF6B6B',
};

export const COMPLEXITY_WEIGHT: Record<Complexity, number> = {
  XS: 1,
  S: 2,
  M: 3,
  L: 5,
  XL: 8,
};
