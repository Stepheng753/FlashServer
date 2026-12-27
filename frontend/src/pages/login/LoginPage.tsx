import { usePageStyles } from '../../lib/usePageStyles';
import { useState, type FormEvent } from 'react';
import sharedCss from '../../styles/shared.css?inline';
import pageCss from './login.css?inline';
import { jsonInit, navigation } from '../../lib/api';
import { usePageTitle } from '../../lib/usePageTitle';

/** Only same-site paths, so ?next= can never send someone elsewhere. */
export function safeNext(search: string): string {
  const next = new URLSearchParams(search).get('next') ?? '';
  return next.startsWith('/') && !next.startsWith('//') && !next.includes('\\') && !next.startsWith('/login') ? next : '/todo';
}

export default function LoginPage() {
  usePageStyles(sharedCss, pageCss);
  usePageTitle('Flash Server - Sign In');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/auth/login', jsonInit('POST', { username, password }));
      if (res.ok) {
        navigation.go(safeNext(window.location.search));
        return;
      }
      const data = await res.json().catch(() => ({}));
      setError(data.error || 'Sign in failed.');
    } catch {
      setError('Could not reach the server.');
    }
    setBusy(false);
  };

  return (
    <main className="login-wrap">
      <form className="login-card" onSubmit={(e) => void submit(e)}>
        <img src="/static/flash.gif" alt="Flash Server" />
        <h1>Flash Server</h1>
        <label htmlFor="username">Username</label>
        <input id="username" autoComplete="username" autoFocus required value={username} onChange={(e) => setUsername(e.target.value)} />
        <label htmlFor="password">Password</label>
        <input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <p role="alert" className="login-error">{error}</p>}
        <button type="submit" disabled={busy}>{busy ? 'Signing in...' : 'Sign in'}</button>
      </form>
    </main>
  );
}
