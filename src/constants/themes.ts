import { ColorThemeConfig, ColorThemeId } from '../types';

export const COLOR_THEMES: Record<ColorThemeId, ColorThemeConfig> = {
  green: {
    id: 'green',
    name: 'GitHub Green',
    accentHex: '#26a641',
    dark: ['#161b22', '#0e4429', '#006d32', '#26a641', '#39d353'],
    light: ['#ebedf0', '#9be9a8', '#40c463', '#30a14e', '#216e39'],
  },
  cyan: {
    id: 'cyan',
    name: 'Cyan Blue',
    accentHex: '#1594d4',
    dark: ['#161b22', '#0c354d', '#0d5c86', '#1594d4', '#38bdf8'],
    light: ['#ebedf0', '#bae6fd', '#7dd3fc', '#0284c7', '#0369a1'],
  },
  purple: {
    id: 'purple',
    name: 'Violet',
    accentHex: '#8957e5',
    dark: ['#161b22', '#2e1b52', '#4c2889', '#7c4dff', '#b388ff'],
    light: ['#ebedf0', '#e9d5ff', '#c084fc', '#9333ea', '#6b21a8'],
  },
  orange: {
    id: 'orange',
    name: 'Amber Orange',
    accentHex: '#d96b16',
    dark: ['#161b22', '#4d2208', '#8a3e0b', '#d96b16', '#fb923c'],
    light: ['#ebedf0', '#fed7aa', '#fdba74', '#ea580c', '#c2410c'],
  },
  rose: {
    id: 'rose',
    name: 'Crimson Rose',
    accentHex: '#d6336c',
    dark: ['#161b22', '#491428', '#851b41', '#d6336c', '#fb7185'],
    light: ['#ebedf0', '#fecdd3', '#fda4af', '#e11d48', '#9f1239'],
  },
};

export const COLOR_THEME_LIST: ColorThemeConfig[] = Object.values(COLOR_THEMES);
