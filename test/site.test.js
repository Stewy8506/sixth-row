import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { handle } from '../app.js';
import { open } from '../store.js';
import { FILMS, PAIRS } from '../seed.js';
import { fit } from '../public/type.js';

const signIn = { allowed: true };
const fresh = async () => {
  const sql = new DatabaseSync(':memory:');
  const store = open({ all: async (q, ...a) => sql.prepare(q).all(...a), run: async (q, ...a) => { sql.prepare(q).run(...a); } });
  await store.init();
  const env = { store, password: 'test-only', allowSignIn: async () => signIn.allowed, asset: async n => readFileSync(new URL('../public/' + n, import.meta.url), 'utf8') };
  const call = (path, body, cookie = '', origin = 'http://x.test') => handle(new Request('http://x.test' + path, body ? { method: 'POST', body: new URLSearchParams(body), headers: { origin, cookie } } : { headers: { cookie } }), env);
  return { store, call };
};
const titles = async (store, tier) => (await store.list()).filter(f => f.tier === tier).map(f => f.title);

test('every color pair is readable', () => {
  const lum = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4).reduce((a, c, i) => a + c * [.2126, .7152, .0722][i], 0);
  assert.equal(PAIRS.length, FILMS.length);
  for (const [a, b] of PAIRS) { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); assert.ok((hi + .05) / (lo + .05) >= 4.5, `${a} ${b} ${((hi + .05) / (lo + .05)).toFixed(2)}`); }
});

test('titles always fit their box', () => {
  for (const t of [...FILMS.map(f => f[0]), 'X', 'Éé 你好', 'Dr. Strangelove or: How I Learned to Stop Worrying and Love the Bomb', 'a'.repeat(90)])
    for (const aspect of [2.04, .85]) { const rows = fit(t, aspect); assert.ok(rows.reduce((a, r) => a + r.size * .687, 1.9 * (rows.length - 1)) <= 100 / aspect + .01, t); }
});

test('only the owner can change anything', async () => {
  const { store, call } = await fresh();
  assert.equal((await call('/edit')).headers.get('location'), '/login');
  await call('/edit/row', { id: 1, do: 'remove' });
  assert.equal((await store.list()).length, 29);
  assert.equal((await call('/login', { password: 'nope' })).status, 401);
  assert.equal((await call('/login', { password: 'test-only' }, '', 'http://evil.test')).status, 403);
  assert.equal((await call('/edit/row', { id: 1, do: 'remove' }, 'owner=9999999999999.abc')).headers.get('location'), '/login');
});

test('sign-in stops when the limit is reached', async () => {
  const { call } = await fresh();
  signIn.allowed = false;
  const r = await call('/login', { password: 'test-only' });
  signIn.allowed = true;
  assert.equal(r.status, 429);
  assert.equal(r.headers.get('set-cookie'), null);
});

test('add, move, remove, undo and clear', async () => {
  const { store, call } = await fresh();
  const cookie = (await call('/login', { password: 'test-only' })).headers.get('set-cookie').split(';')[0];
  const send = (p, b) => call(p, b, cookie);
  await send('/edit/film', { title: '<b>Ran</b>', year: '1985', tier: 'S', pair: '#1f4fd8 #ffe9a8' });
  assert.equal((await titles(store, 'S')).at(-1), '<b>Ran</b>');
  assert.ok(!(await (await call('/')).text()).includes('<b>Ran'));
  const ran = (await store.list()).find(f => f.title.includes('Ran'));
  assert.equal((await call('/film/' + ran.slug)).status, 200);
  await send('/edit/row', { id: ran.id, do: 'up', tier: 'S' });
  assert.equal((await titles(store, 'S')).at(-2), '<b>Ran</b>');
  await send('/edit/row', { id: ran.id, tier: 'F' });
  assert.equal((await titles(store, 'F')).at(-1), '<b>Ran</b>');
  await send('/edit/row', { id: ran.id, do: 'remove' });
  assert.equal((await call('/film/' + ran.slug)).status, 404);
  await send('/edit/restore', { id: ran.id });
  assert.equal((await send('/edit/film', { title: 'Cats', year: '1998', tier: 'F' })).headers.get('location'), '/edit?m=saved');
  assert.ok((await store.list()).some(f => f.slug === 'cats-1998'));
  await send('/edit/clear', { x: 1 });
  assert.equal((await store.list()).length, 2);
  for (const p of ['/', '/edit', '/film/' + ran.slug]) assert.equal((await send(p)).status, 200, p);
  await send('/edit/unclear', { x: 1 });
  assert.equal((await store.list()).length, 31);
});
