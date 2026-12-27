import { useEffect, useState } from 'react';

/** The theme currently on <html>, for canvas drawings that cannot use CSS variables. */
export function useDocumentTheme(): string {
  const [theme, setTheme] = useState(() => document.documentElement.getAttribute('data-theme') || 'light');
  useEffect(() => {
    const root = document.documentElement;
    const observer = new MutationObserver(() => setTheme(root.getAttribute('data-theme') || 'light'));
    observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    setTheme(root.getAttribute('data-theme') || 'light');
    return () => observer.disconnect();
  }, []);
  return theme;
}
