import {latest, records} from '../src/content.mts';

type Env = {
  ASSETS: {fetch(request: Request): Promise<Response>};
  DB?: {prepare(query: string): {bind(...args: string[]): {run(): Promise<unknown>}}};
  INTAKE_LIMIT?: {limit(input: {key: string}): Promise<{success: boolean}>};
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET?: string;
  INTAKE_HOSTNAME?: string;
  INTAKE_ENABLED?: string;
};
const targets = new Set(records.flatMap(record =>
  latest(record).claims.map(claim => record.slug + ':' + claim.id)));
const reasons = new Set(['fact', 'context', 'source', 'translation', 'new', 'rights']);
const action = 'submit-evidence';
const maxBytes = 8192;
const response = (status: number, message: string, extra = {}) =>
  Response.json({message, ...extra}, {status, headers: {'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'}});

async function readLimited(req: Request) {
  if (Number(req.headers.get('content-length')) > maxBytes) throw new RangeError('Body too large');
  const reader = req.body?.getReader();
  if (!reader) throw new SyntaxError('Missing body');
  const bytes = new Uint8Array(maxBytes);
  let offset = 0;
  try {
    while (true) {
      const {done, value} = await reader.read();
      if (done) break;
      if (offset + value.length > bytes.length) {
        await reader.cancel();
        throw new RangeError('Body too large');
      }
      bytes.set(value, offset);
      offset += value.length;
    }
  } finally {
    reader.releaseLock();
  }
  return JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes.subarray(0, offset)));
}

export function validateInput(input: unknown) {
  if (!input || typeof input !== 'object') return;
  const item = input as Record<string, unknown>;
  const {target, reason, url, token} = item;
  const note = typeof item.note === 'string' ? item.note.trim() : '';
  if (typeof target !== 'string' || typeof reason !== 'string' || typeof url !== 'string' ||
      typeof token !== 'string' || !token || token.length > 2048 || url.length > 1000 ||
      note.length < 20 || note.length > 2000 || !reasons.has(reason) ||
      (target === 'publication:rights' ? reason !== 'rights' : !targets.has(target))) return;
  try {
    const uri = new URL(url);
    if (uri.protocol !== 'https:' || uri.username || uri.password || !uri.hostname.includes('.')) return;
    return {target, reason, url: uri.href, note, token};
  } catch {
    return;
  }
}

export async function fingerprint(target: string, url: string) {
  const uri = new URL(url);
  // Keep meaningful fragments and query values. Strip common campaign parameters.
  for (const key of [...uri.searchParams.keys()]) {
    if (/^utm_/i.test(key) || ['fbclid', 'gclid'].includes(key)) uri.searchParams.delete(key);
  }
  uri.searchParams.sort();
  const bytes = new TextEncoder().encode(JSON.stringify([target, uri.href]));
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
    item => item.toString(16).padStart(2, '0')).join('');
}

export default {
  async fetch(req: Request, env: Env) {
    const url = new URL(req.url);
    if (url.pathname !== '/api/intake' && url.pathname !== '/api/intake/') return env.ASSETS.fetch(req);
    const {DB, INTAKE_LIMIT, TURNSTILE_SITE_KEY, TURNSTILE_SECRET, INTAKE_HOSTNAME} = env;
    if (env.INTAKE_ENABLED !== 'true' || !DB || !INTAKE_LIMIT || !TURNSTILE_SITE_KEY || !TURNSTILE_SECRET ||
        !INTAKE_HOSTNAME || url.hostname !== INTAKE_HOSTNAME) {
      return response(503, 'Evidence intake is closed.');
    }
    if (req.method === 'GET') return response(200, 'Evidence intake is open.', {siteKey: TURNSTILE_SITE_KEY});
    if (req.method !== 'POST') return response(405, 'Use the evidence submission form.');
    if (req.headers.get('origin') !== url.origin) return response(403, 'Submit from this website.');
    if (req.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() !== 'application/json') {
      return response(415, 'Use the evidence submission form.');
    }
    const ip = req.headers.get('CF-Connecting-IP');
    if (!ip) return response(403, 'Unable to verify the connection.');
    try {
      const limit = await INTAKE_LIMIT.limit({key: 'client:' + ip});
      if (!limit.success) return response(429, 'Too many attempts. Please wait before trying again.');
      let input;
      try { input = validateInput(await readLimited(req)); }
      catch (error) { return response(error instanceof RangeError ? 413 : 400, 'Submission is invalid or too large.'); }
      if (!input) return response(400, 'Check the claim, explanation and HTTPS evidence URL.');
      const challenge = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST', signal: AbortSignal.timeout(5000),
        body: new URLSearchParams({secret: TURNSTILE_SECRET, response: input.token, remoteip: ip}),
      });
      if (!challenge.ok) return response(503, 'The security check is temporarily unavailable.');
      const validated = await challenge.json() as {success?: boolean; action?: string; hostname?: string};
      if (!validated.success || validated.action !== action || validated.hostname !== INTAKE_HOSTNAME) {
        return response(403, 'Please complete a fresh security check.');
      }
      const group = await fingerprint(input.target, input.url);
      await DB.prepare(`INSERT INTO intake (id, target, reason, url, note, fingerprint)
        VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(fingerprint, reason, note) DO NOTHING`)
        .bind(crypto.randomUUID(), input.target, input.reason, input.url, input.note, group).run();
      return response(202, 'Evidence received for private review.');
    } catch {
      return response(503, 'Intake is temporarily unavailable.');
    }
  },
};
