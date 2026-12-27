import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { applyTheme, savedTheme } from './lib/theme';

if (window.location.pathname === '/') window.history.replaceState(null, '', '/todo');
// The privacy policy and the print preview are always light
if (!/^\/(privacy|invoices\/\d+\/preview)/.test(window.location.pathname)) applyTheme(savedTheme());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
