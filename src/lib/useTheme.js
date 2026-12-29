'use client';

import { useSyncExternalStore } from 'react';
import { THEME_KEY } from './theme.js';

const listeners = new Set();
const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const read = () => (document.documentElement.classList.contains('dark') ? 'dark' : 'light');

function setTheme(theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage can be blocked. The theme then lasts until the page is reloaded.
  }
  listeners.forEach((listener) => listener());
}

export function useTheme() {
  return { theme: useSyncExternalStore(subscribe, read, () => 'light'), setTheme };
}
