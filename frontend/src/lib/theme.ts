import { useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';

function prefersDark() {
  return window.matchMedia?.('(prefers-color-scheme: dark)');
}

/** localStorage.theme; without one, the system preference (the To-Do board defaults to light). */
export function savedTheme(): Theme {
  const saved = localStorage.getItem('theme');
  if (saved) return saved === 'dark' ? 'dark' : 'light';
  if (/^\/(todo)?$/.test(window.location.pathname)) return 'light';
  return prefersDark()?.matches ? 'dark' : 'light';
}

export function applyTheme(theme: Theme): void {
  document.documentElement.setAttribute('data-theme', theme);
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState<Theme>(savedTheme);
  useEffect(() => applyTheme(theme), [theme]);
  // Follow the system while the user has not chosen
  useEffect(() => {
    const query = prefersDark();
    const follow = () => {
      if (!localStorage.getItem('theme')) setTheme(savedTheme());
    };
    query?.addEventListener('change', follow);
    return () => query?.removeEventListener('change', follow);
  }, []);
  const toggle = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem('theme', next);
    setTheme(next);
  };
  return [theme, toggle];
}
