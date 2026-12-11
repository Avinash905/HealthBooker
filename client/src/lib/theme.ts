import { useSyncExternalStore } from 'react';

export type ThemeChoice = 'light' | 'dark' | 'system';
const KEY = 'hb-theme';
const listeners = new Set<() => void>();
const media = () => window.matchMedia?.('(prefers-color-scheme: dark)');

function saved(): ThemeChoice {
  try {
    const value = localStorage.getItem(KEY);
    return value === 'light' || value === 'dark' ? value : 'system';
  } catch {
    return 'system';
  }
}

function apply(choice: ThemeChoice) {
  const dark = choice === 'dark' || (choice === 'system' && Boolean(media()?.matches));
  document.documentElement.classList.toggle('dark', dark);
  listeners.forEach((listener) => listener());
}

export function setTheme(choice: ThemeChoice) {
  try {
    if (choice === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    /* storage can be blocked */
  }
  apply(choice);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const follow = () => saved() === 'system' && apply('system');
  media()?.addEventListener('change', follow);
  return () => {
    listeners.delete(listener);
    media()?.removeEventListener('change', follow);
  };
}

export function useTheme() {
  const isDark = useSyncExternalStore(subscribe, () => document.documentElement.classList.contains('dark'));
  const choice = useSyncExternalStore(subscribe, saved);
  return { isDark, choice, setTheme };
}
