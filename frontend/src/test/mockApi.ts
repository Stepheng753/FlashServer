import { vi } from 'vitest';

type Handler = unknown | ((body: unknown) => unknown);
export interface Call { method: string; url: string; body: unknown }

/** Replaces fetch with a table of "METHOD /path" responses and records every call. */
export function mockApi(routes: Record<string, Handler>) {
  const calls: Call[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    calls.push({ method, url: input, body });
    const key = `${method} ${input}`;
    const match = key in routes ? routes[key] : routes[`${method} ${input.split('?')[0]}`];
    if (match === undefined) return new Response(JSON.stringify({ error: 'not mocked' }), { status: 404 });
    const value = typeof match === 'function' ? match(body) : match;
    if (value instanceof Response) return value;
    return new Response(typeof value === 'string' ? value : JSON.stringify(value), { status: 200 });
  }));
  return calls;
}
