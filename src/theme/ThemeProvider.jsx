import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { THEME_STORAGE_KEY, normalizeThemePreference, resolveThemeMode } from './theme-state.js';
import '../styles/bricolage-fonts.css';
import '../styles/scrapbook-fonts.css';
import '../styles/tokens.css';
import '../styles/base.css';
import '../styles/layout.css';
import '../styles/components.css';
import '../styles/playful-premium.css';

const ThemeContext = createContext(null);

const EXPLICIT_THEMES = ['light', 'dark', 'playful', 'playful-dark'];

const getSystemDark = () => {
  try {
    return Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  } catch {
    return false;
  }
};

const browserPreference = () => {
  try {
    const raw = window.localStorage?.getItem(THEME_STORAGE_KEY);
    if (!raw) return 'light';
    if (raw === 'system') return 'system';
    return EXPLICIT_THEMES.includes(raw) ? raw : 'light';
  } catch {
    return 'light';
  }
};

export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme must be used inside ThemeProvider.');
  return value;
}

export default function ThemeProvider({ children }) {
  const [preference, setPreferenceState] = useState(browserPreference);
  const [systemDark, setSystemDark] = useState(getSystemDark);
  const mode = resolveThemeMode(preference, systemDark);

  const setPreference = useCallback((value) => {
    const next = normalizeThemePreference(value);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      /* Storage unavailable; keep in-memory preference. */
    }
    setPreferenceState(next);
  }, []);

  useEffect(() => {
    const onStorage = (event) => {
      if (event.key === THEME_STORAGE_KEY || event.key === null) {
        setPreferenceState(browserPreference());
      }
    };
    window.addEventListener('storage', onStorage);

    let mql = null;
    const onMedia = (e) => setSystemDark(Boolean(e.matches));
    try {
      mql = window.matchMedia?.('(prefers-color-scheme: dark)');
      mql?.addEventListener?.('change', onMedia);
    } catch {}

    return () => {
      window.removeEventListener('storage', onStorage);
      mql?.removeEventListener?.('change', onMedia);
    };
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', mode);
    document.documentElement.style.colorScheme = mode === 'dark' || mode === 'playful-dark' ? 'dark' : 'light';
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      const colors = {
        light: '#FFFFFF',
        dark: '#111111',
        playful: '#FFF4D6',
        'playful-dark': '#1C1917',
      };
      metaTheme.setAttribute('content', colors[mode] || '#FFFFFF');
    }
  }, [mode]);

  const value = useMemo(() => ({ preference, mode, setPreference }), [preference, mode, setPreference]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
