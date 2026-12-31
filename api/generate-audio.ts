import Replicate from 'replicate';
import {
  parseGenerateAudioRequest,
  GENERATE_AUDIO_DURATION_MIN,
  GENERATE_AUDIO_DURATION_MAX,
  GENERATE_AUDIO_DURATION_DEFAULT,
  GENERATE_AUDIO_PROMPT_MAX_LENGTH,
} from '../schemas/generateAudioSchema.js';

/** Stability AI Stable Audio 2.5 model on Replicate. */
const STABLE_AUDIO_MODEL = 'stability-ai/stable-audio-2.5';
/** Backward-compatible alias for older references in this file. */
const STABLE_AUDIO_REPLICATE_MODEL = STABLE_AUDIO_MODEL;

/**
 * Timeout for the Replicate API request.
 * Must be less than maxDuration (300s) so we can return a proper error
 * rather than letting Vercel kill the function (FUNCTION_INVOCATION_FAILED).
 */
const REPLICATE_REQUEST_TIMEOUT_MS = 250_000;

/**
 * Extract a plain URL string from a Replicate output value.
 * Handles: plain string, array of strings, FileOutput object with url() method
 * (which returns a URL object), FileOutput.toString().
 */
function extractUrl(value: unknown): string | null {
  if (typeof value === 'string' && (value.startsWith('http') || value.startsWith('data:'))) return value;
  if (Array.isArray(value)) {
    for (const item of value) {
      const u = extractUrl(item);
      if (u) return u;
    }
    return null;
  }
  if (value && typeof value === 'object') {
    // FileOutput with url() method — returns a URL object (not a string)
    if (typeof (value as { url?: unknown }).url === 'function') {
      const r = (value as { url: () => unknown }).url();
      if (typeof r === 'string' && r.startsWith('http')) return r;
      // Handle URL object returned by FileOutput.url()
      if (r && typeof r === 'object' && 'href' in r && typeof (r as { href: unknown }).href === 'string') {
        return (r as { href: string }).href;
      }
    }
    // FileOutput with toString()
    const s = String(value);
    if (s.startsWith('http') || s.startsWith('data:')) return s;
  }
  return null;
}

export const config = { maxDuration: 300 };

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function jsonResponse(obj: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  });
}

async function handler(request: Request): Promise<Response> {
  if (!request || typeof request !== 'object') {
    return jsonResponse({ error: 'Invalid request' }, 500);
  }
  try {
    return await handleRequest(request);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err ?? 'Unknown error');
    console.error('[generate-audio] unhandled:', message);
    return jsonResponse({ error: `Internal error: ${message}` }, 500);
  }
}

// Use the web Request/Response API rather than the Node.js (req, res) signature.
export default { fetch: handler };

async function handleRequest(request: Request): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  // Only POST is supported — single-shot generation
  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const replicateToken = process.env.REPLICATE_API_TOKEN?.trim();

  if (!replicateToken) {
    return jsonResponse(
      { error: 'No audio backend configured. Set REPLICATE_API_TOKEN in your environment variables.' },
      503
    );
  }

  let rawBody: unknown;
  try { rawBody = await request.json(); }
  catch { return jsonResponse({ error: 'Invalid JSON body' }, 400); }

  const parsed = parseGenerateAudioRequest(rawBody);
  if (!parsed.ok) return jsonResponse({ error: parsed.error }, 400);

  const { prompt, duration } = parsed.data;

  // Generate audio via Replicate (Stable Audio 2.5).
  console.log(`[generate-audio] replicate: prompt="${prompt}" duration=${duration}s`);
  const replicate = new Replicate({ auth: replicateToken, useFileOutput: false });

  // Single-shot: replicate.run() waits for the prediction to complete and returns output directly.
  let output: unknown;
  const replicateTimeoutController = new AbortController();
  const replicateTimeoutId = setTimeout(
    () => replicateTimeoutController.abort(),
    REPLICATE_REQUEST_TIMEOUT_MS
  );
  try {
    output = await replicate.run(STABLE_AUDIO_MODEL, {
      input: {
        prompt,
        duration,
        cfg_scale: 7,
        steps: 8,
      },
      signal: replicateTimeoutController.signal,
    });
  } catch (err) {
    clearTimeout(replicateTimeoutId);
    const name = (err as Error)?.name;
    const message = err instanceof Error ? err.message : String(err);
    if (name === 'AbortError') {
      return jsonResponse(
        { error: 'Generation failed: Replicate request timed out. The model may be cold — try again in a moment.' },
        502
      );
    }
    console.error('[generate-audio] generation failed:', message);
    return jsonResponse({ error: `Generation failed: ${message}` }, 502);
  } finally {
    clearTimeout(replicateTimeoutId);
  }

  const url = extractUrl(output);
  if (!url) {
    console.error('[generate-audio] no audio URL in output:', JSON.stringify(output));
    return jsonResponse({ error: 'Model returned no audio URL' }, 502);
  }

  return jsonResponse({ url }, 200);
}
