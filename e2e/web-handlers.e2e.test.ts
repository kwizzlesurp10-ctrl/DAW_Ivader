/**
 * Exercise the standalone web-handler export used by Vercel, not a private
 * function called directly by tests. No provider credentials or calls needed.
 * @vitest-environment node
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

const routes = [
  ['generate-audio', () => import('../api/generate-audio')],
  ['generate-song', () => import('../api/generate-song')],
  ['hf-generate', () => import('../api/hf-generate')],
] as const;

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe.each(routes)('%s standalone web handler', (route, load) => {
  it('exposes fetch and returns web responses for preflight, unsupported methods, and POST', async () => {
    vi.stubEnv('REPLICATE_API_TOKEN', '');
    vi.stubEnv('OPEN_ROUTER_API_KEY', '');
    vi.stubEnv('HUGGINGFACE_API_TOKEN', '');
    const upstreamFetch = vi.fn();
    vi.stubGlobal('fetch', upstreamFetch);

    const { default: entrypoint } = await load();
    expect(entrypoint).toBeTypeOf('object');
    expect(entrypoint.fetch).toBeTypeOf('function');

    const url = `https://example.com/api/${route}`;
    const preflight = await entrypoint.fetch(new Request(url, { method: 'OPTIONS' }));
    expect(preflight).toBeInstanceOf(Response);
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('Access-Control-Allow-Methods')).toBe('POST, OPTIONS');

    const unsupported = await entrypoint.fetch(new Request(url));
    expect(unsupported.status).toBe(405);
    expect(await unsupported.json()).toEqual({ error: 'Method not allowed' });

    const post = await entrypoint.fetch(new Request(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: 'test' }),
    }));
    expect(post.status).toBe(503);
    expect(post.headers.get('Content-Type')).toContain('application/json');
    expect(await post.json()).toHaveProperty('error');
    expect(upstreamFetch).not.toHaveBeenCalled();
  });
});
