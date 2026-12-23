'use client';

import { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from 'react';
import { THEME } from '@/src/config/theme';

const listeners = new Set();

function notify() {
  for (const listener of listeners) listener();
}

function applyMode(next) {
  const resolved = next === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
  try {
    window.localStorage.setItem(THEME.storageKey, resolved);
  } catch {
    // Ignore storage restrictions
  }
  notify();
}

function subscribe(callback) {
  listeners.add(callback);
  const onStorage = (event) => {
    if (event.key === THEME.storageKey && (event.newValue === 'light' || event.newValue === 'dark')) {
      applyMode(event.newValue);
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener('storage', onStorage);
  };
}

function getSnapshot() {
  const current = document.documentElement.dataset.theme;
  return current === 'light' || current === 'dark' ? current : THEME.defaultMode;
}

function getServerSnapshot() {
  return THEME.defaultMode;
}

const ThemeContext = createContext({
  mode: THEME.defaultMode,
  setMode: () => {},
  toggle: () => {},
});

export function ThemeProvider({ children }) {
  const mode = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const setMode = useCallback((next) => {
    applyMode(next);
  }, []);

  const toggle = useCallback(() => {
    applyMode(mode === 'light' ? 'dark' : 'light');
  }, [mode]);

  const value = useMemo(() => ({ mode, setMode, toggle }), [mode, setMode, toggle]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
