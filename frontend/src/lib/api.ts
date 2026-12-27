/** Same-origin fetch for the API. The session cookie travels automatically. */
export function loginUrl(next: string): string {
  return `/login?next=${encodeURIComponent(next)}`;
}

export const navigation = {
  go(url: string) {
    window.location.assign(url);
  },
};

export async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(input, init);
  if (res.status === 401) {
    // Google-authorization 401s carry a status field; only a missing site login sends us to /login
    const body: unknown = await res.clone().json().catch(() => null);
    if (!body || typeof body !== 'object' || !('status' in body)) {
      navigation.go(loginUrl(window.location.pathname + window.location.search));
    }
  }
  return res;
}

export function jsonInit(method: string, body: unknown): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

export async function logout(): Promise<void> {
  await fetch('/api/auth/logout', { method: 'POST' });
  navigation.go('/login');
}
