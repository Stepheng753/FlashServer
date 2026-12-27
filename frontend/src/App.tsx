import { lazy, startTransition, Suspense, useEffect, useLayoutEffect, useState, type ComponentType } from 'react';
import { Footer } from './components/Footer';
import { apiFetch } from './lib/api';
import { applyTheme, savedTheme } from './lib/theme';

const loaders = {
  todo: () => import('./pages/todo/TodoPage'),
  monitoring: () => import('./pages/monitoring/MonitoringPage'),
  tutoring: () => import('./pages/tutoring/TutoringPage'),
  invoices: () => import('./pages/invoices/InvoicesPage'),
  preview: () => import('./pages/preview/PreviewPage'),
  finance: () => import('./pages/finance/FinancePage'),
  privacy: () => import('./pages/privacy/PrivacyPage'),
  login: () => import('./pages/login/LoginPage'),
};

const pages = Object.fromEntries(Object.entries(loaders).map(([name, load]) => [name, lazy(load)])) as unknown as Record<PageName, ComponentType<{ invoiceId?: number }>>;

export type PageName = keyof typeof loaders;

export function route(pathname: string): { page: PageName; invoiceId?: number } | null {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/') return { page: 'todo' };
  const preview = /^\/invoices\/(\d+)\/preview$/.exec(path);
  if (preview) return { page: 'preview', invoiceId: Number(preview[1]) };
  if (path === '/tutoring/dashboard') return { page: 'tutoring' };
  const name = path.slice(1);
  return name !== 'preview' && Object.hasOwn(loaders, name) ? { page: name as PageName } : null;
}

const PUBLIC: PageName[] = ['login', 'privacy'];
const WITH_FOOTER: PageName[] = ['todo', 'monitoring', 'tutoring', 'invoices', 'finance'];

/** The path to switch to in place, or null to let the browser handle the click. */
function inAppPath(event: MouseEvent): string | null {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const link = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
  if (!link || link.target || link.hasAttribute('download') || link.getAttribute('href')?.startsWith('#')) return null;
  const url = new URL(link.href, window.location.href);
  return url.origin === window.location.origin && route(url.pathname) ? url.pathname + url.search : null;
}

export default function App() {
  const [location, setLocation] = useState(() => ({ path: window.location.pathname, visit: 0 }));
  const [signedIn, setSignedIn] = useState(false);
  const match = route(location.path);
  const needsLogin = match !== null && !PUBLIC.includes(match.page);

  useEffect(() => {
    const show = () => startTransition(() => setLocation((l) => ({ path: window.location.pathname, visit: l.visit + 1 })));
    const onClick = (event: MouseEvent) => {
      const next = inAppPath(event);
      if (!next) return;
      event.preventDefault();
      window.history.pushState(null, '', next);
      show();
      window.scrollTo(0, 0);
    };
    document.addEventListener('click', onClick);
    window.addEventListener('popstate', show);
    return () => {
      document.removeEventListener('click', onClick);
      window.removeEventListener('popstate', show);
    };
  }, []);

  // Nothing private is drawn until the server confirms the session; a 401 goes to /login
  useEffect(() => {
    if (!needsLogin || signedIn) return;
    void apiFetch('/api/auth/me').then((res) => {
      if (!res.ok) return;
      setSignedIn(true);
      // Fetch the other pages now so switching to them is instant
      Object.values(loaders).forEach((load) => void load());
    });
  }, [needsLogin, signedIn]);

  // The privacy policy and the print preview are always light
  useLayoutEffect(() => {
    applyTheme(match?.page === 'privacy' || match?.page === 'preview' ? 'light' : savedTheme());
  }, [location.path, match?.page]);

  if (!match) return <p style={{ padding: 24 }}>Page not found. <a href="/todo">Go to the To-Do board</a></p>;
  if (needsLogin && !signedIn) return null;
  const Page = pages[match.page];
  return (
    <Suspense fallback={null}>
      {WITH_FOOTER.includes(match.page) ? (
        <div className="app-shell">
          <div className="app-main">
            <Page key={location.visit} />
          </div>
          <Footer />
        </div>
      ) : (
        <Page key={location.visit} invoiceId={match.invoiceId} />
      )}
    </Suspense>
  );
}
