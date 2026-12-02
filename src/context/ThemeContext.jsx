// Light / dark / system theme, shared by the header toggle, Settings and the charts.
import { createContext, useContext, useEffect, useRef, useState } from 'react';

const ThemeContext = createContext(null);
const mq = () => window.matchMedia('(prefers-color-scheme: dark)');

function readMode() {
  try {
    const t = localStorage.getItem('theme');
    return t === 'light' || t === 'dark' ? t : 'system';
  } catch {
    return 'system';
  }
}

export function ThemeProvider({ children }) {
  const [mode, setMode] = useState(readMode);
  const [systemDark, setSystemDark] = useState(() => mq().matches);

  useEffect(() => {
    const m = mq();
    const onChange = (e) => setSystemDark(e.matches);
    m.addEventListener('change', onChange);
    return () => m.removeEventListener('change', onChange);
  }, []);

  const dark = mode === 'dark' || (mode === 'system' && systemDark);

  const first = useRef(true);
  useEffect(() => {
    const root = document.documentElement;
    // Fade colors on a real switch, not on first load
    if (!first.current && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      root.classList.add('theme-anim');
      setTimeout(() => root.classList.remove('theme-anim'), 250);
    }
    first.current = false;
    root.classList.toggle('dark', dark);
    try { localStorage.setItem('theme', mode); } catch { /* storage may be blocked */ }
  }, [dark, mode]);

  const toggle = () => setMode(dark ? 'light' : 'dark');

  return <ThemeContext.Provider value={{ mode, setMode, dark, toggle }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
