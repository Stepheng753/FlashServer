import { lazy, Suspense, type ComponentType } from 'react';

const pages = {
  todo: lazy(() => import('./pages/todo/TodoPage')),
  monitoring: lazy(() => import('./pages/monitoring/MonitoringPage')),
  tutoring: lazy(() => import('./pages/tutoring/TutoringPage')),
  invoices: lazy(() => import('./pages/invoices/InvoicesPage')),
  preview: lazy(() => import('./pages/preview/PreviewPage')),
  finance: lazy(() => import('./pages/finance/FinancePage')),
  privacy: lazy(() => import('./pages/privacy/PrivacyPage')),
  login: lazy(() => import('./pages/login/LoginPage')),
};

export type PageName = keyof typeof pages;

export function route(pathname: string): { page: PageName; invoiceId?: number } | null {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/') return { page: 'todo' };
  const preview = /^\/invoices\/(\d+)\/preview$/.exec(path);
  if (preview) return { page: 'preview', invoiceId: Number(preview[1]) };
  if (path === '/tutoring/dashboard') return { page: 'tutoring' };
  const name = path.slice(1);
  return name !== 'preview' && Object.hasOwn(pages, name) ? { page: name as PageName } : null;
}

// Links are ordinary anchors, so every page is a fresh load with only its own stylesheet
export default function App() {
  const match = route(window.location.pathname);
  if (!match) return <p style={{ padding: 24 }}>Page not found. <a href="/todo">Go to the To-Do board</a></p>;
  const Page = pages[match.page] as ComponentType<{ invoiceId?: number }>;
  return (
    <Suspense fallback={null}>
      <Page invoiceId={match.invoiceId} />
    </Suspense>
  );
}
