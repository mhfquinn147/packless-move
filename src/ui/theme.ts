import { useColorScheme } from 'react-native';

export const brand = {
  graphite: '#202624',
  lime: '#A3E635',
  warmWhite: '#F7F8F4',
  muted: '#77817B',
};

export interface Theme {
  dark: boolean;
  bg: string;
  surface: string;
  text: string;
  quiet: string;
  line: string;
  accent: string;
  onAccent: string;
  warn: string;
}

const light: Theme = {
  dark: false,
  bg: brand.warmWhite,
  surface: '#FFFFFF',
  text: brand.graphite,
  quiet: '#5C655F', // darker than brand muted so small text passes contrast on warm white
  line: '#DADDD6',
  accent: brand.graphite,
  onAccent: brand.lime,
  warn: '#9A3412',
};

const dark: Theme = {
  dark: true,
  bg: brand.graphite,
  surface: '#2B3230',
  text: brand.warmWhite,
  quiet: '#A9B1AC',
  line: '#3A423F',
  accent: brand.lime,
  onAccent: brand.graphite,
  warn: '#FDBA74',
};

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}

/** Colours that stay the same in light and dark, for the bold header band and stop types. */
export const fixed = {
  heroBg: brand.graphite,
  heroText: brand.warmWhite,
  heroQuiet: '#B9C1BC',
  heroAccent: brand.lime,
  drop: '#A3E635', // lime, on graphite
  collection: '#FBBF24', // amber, on graphite
  packless: '#7DD3FC', // sky, on graphite
};

export const space = { xs: 4, s: 8, m: 16, l: 24, xl: 32 };
export const font = { title: 28, heading: 20, body: 17, small: 15 };
