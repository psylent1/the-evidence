import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker, {fingerprint, validateInput} from '../worker/intake.ts';

const body = {target:'anatomy-of-an-evidence-record:independence', reason:'source', url:'https://example.org/record',
  note:'Please review the originating document.', token:'test-token'};
const host = 'https://news.example.org';
const req = (input = JSON.stringify(body), headers = {}) => new Request(host + '/api/intake', {
  method:'POST', body:input, headers:{origin:host, 'CF-Connecting-IP':'192.0.2.4', 'Content-Type':'application/json', ...headers},
});
function bindings() {
  const writes: string[][] = [];
  return {writes, env: {
    ASSETS: {fetch: async () => new Response('asset')},
    INTAKE_ENABLED:'true', INTAKE_HOSTNAME:'news.example.org', TURNSTILE_SECRET:'test-secret', TURNSTILE_SITE_KEY:'test-site-key',
    INTAKE_LIMIT: {limit: async () => ({success:true})},
    DB: {prepare: () => ({bind: (...parameters: string[]) => ({run: async () => {writes.push(parameters)}})})},
  }};
}
test('validates known targets and rejects credentials, alternate schemes and oversized text', () => {
  assert.ok(validateInput(body));
  for (const item of [{target:'invented'}, {url:'http://example.org'}, {url:'https://name@example.org/'}, {note:'x'.repeat(2001)}]) {
    assert.equal(validateInput({...body, ...item}), undefined);
  }
});
test('groups tracking variants and preserves distinct meaningful fragments', async () => {
  assert.equal(await fingerprint('a', 'https://example.org/?utm_campaign=x#p1'), await fingerprint('a', 'https://example.org/#p1'));
  assert.notEqual(await fingerprint('a', 'https://example.org/#p2'), await fingerprint('a', 'https://example.org/#p1'));
});
test('closed, cross-origin, oversized and rate-limited requests reach no queue', async () => {
  const {env, writes} = bindings();
  assert.equal((await worker.fetch(req(), {...env, INTAKE_ENABLED:'false'})).status, 503);
  assert.equal((await worker.fetch(req(undefined, {origin:'https://other.example.org'}), env)).status, 403);
  assert.equal((await worker.fetch(req('X'.repeat(8193)), env)).status, 413);
  assert.equal((await worker.fetch(req(), {...env, INTAKE_LIMIT:{limit:async () => ({success:false})}})).status, 429);
  assert.deepEqual(writes, []);
});
test('requires verified action and hostname and writes neither IP nor token', async t => {
  const {env, writes} = bindings();
  const verifier = t.mock.method(globalThis, 'fetch', async () => Response.json({success:true, action:'other', hostname:'news.example.org'}));
  assert.equal((await worker.fetch(req(), env)).status, 403);
  verifier.mock.mockImplementation(async () => Response.json({success:true, action:'submit-evidence', hostname:'news.example.org'}));
  assert.equal((await worker.fetch(req(), env)).status, 202);
  assert.equal(writes.length, 1);
  assert.ok(writes[0].includes(body.note));
  assert.ok(!writes[0].includes(body.token) && !writes[0].includes('192.0.2.4'));
});
