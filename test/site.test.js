import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { handle } from '../app.js';
import { open } from '../store.js';
import { ART, FILMS, earned, overall } from '../seed.js';

const signIn = { allowed: true };
const fresh = async () => {
  const sql = new DatabaseSync(':memory:');
  const store = open({ all: async (q, ...a) => sql.prepare(q).all(...a), run: async (q, ...a) => { sql.prepare(q).run(...a); } });
  await store.init();
  const tmdb = async path => Response.json(path.startsWith('/search') ? { results: [{ id: 7, title: 'Ran', release_date: '1985-06-01', backdrop_path: '/a.jpg' }] } : { title: 'Ran', release_date: '1985-06-01', credits: { crew: [{ job: 'Director', name: 'Akira Kurosawa' }] }, images: { backdrops: [{ file_path: '/a.jpg', width: 1920, iso_639_1: null, vote_average: 5, vote_count: 2 }], posters: [], logos: [] } });
  const env = { store, tmdb, password: 'test-only', allowSignIn: async () => signIn.allowed, asset: async n => readFileSync(new URL('../public/' + n, import.meta.url), 'utf8') };
  const call = (path, body, cookie = '', origin = 'http://x.test') => handle(new Request('http://x.test' + path, body ? { method: 'POST', body: new URLSearchParams(body), headers: { origin, cookie } } : { headers: { cookie } }), env);
  return { store, call };
};
const titles = async (store, tier) => (await store.list()).filter(f => f.tier === tier).map(f => f.title);

test('every sample film has its images', () => {
  assert.equal(ART.length, FILMS.length);
  for (const a of ART) for (const p of [a.still, a.tall, a.logo, ...a.more]) assert.match(p, /^\/\w+\.(jpg|png|svg)$/);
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
  await send('/edit/film', { title: '<b>Ran</b>', year: '1985', tier: 'S', tmdb: '7', still: '/a.jpg', tall: '"><script>', more: '/a.jpg,/b.jpg,nope' });
  assert.equal((await titles(store, 'S')).at(-1), '<b>Ran</b>');
  assert.ok(!(await (await call('/')).text()).includes('<b>Ran'));
  const ran = (await store.list()).find(f => f.title.includes('Ran'));
  assert.deepEqual(ran.art, { id: 7, still: '/a.jpg', more: ['/b.jpg'] });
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

test('the page ranks every film without the 3D wall', async () => {
  const page = await (await (await fresh()).call('/')).text(), rows = page.split('<section class="row').slice(1);
  assert.deepEqual(rows.map(r => r.match(/id="(.)"/)[1] + (r.match(/<li>/g) ?? []).length), ['S4', 'A9', 'B7', 'C4', 'D3', 'F2']);
});

test('scores pick a tier, and the owner can overrule them', async () => {
  assert.equal(overall({}), null); assert.equal(overall({ plot: 9, joy: 8.5 }), 8.8);
  assert.deepEqual([10, 9, 8.9, 7, 5.5, 4, 3.9].map(earned), ['S', 'S', 'A', 'B', 'C', 'D', 'F']);
  const { store, call } = await fresh(), cookie = (await call('/login', { password: 'test-only' })).headers.get('set-cookie').split(';')[0];
  await call('/edit/film', { title: 'Ran', tier: 'S', 'score:plot': '7', 'score:joy': '99', 'score:acting': '0', 'score:look': 'x' }, cookie);
  const ran = (await store.list()).find(f => f.title === 'Ran');
  assert.deepEqual(ran.scores, { plot: 7, joy: 10 });
  assert.match(await (await call('/film/ran')).text(), /The scores say A. I say S\./);
  await call('/edit/settings', { name: 'Mine', head: 'Fight me.', by: '<i>Me</i>', intro: 'Hello' }, cookie);
  const page = await (await call('/')).text(); assert.ok(page.includes('Hello') && page.includes('Fight me.') && !page.includes('<i>Me'));
});

test('only the owner can search TMDB', async () => {
  const { call } = await fresh();
  assert.equal((await call('/edit/tmdb?q=ran')).status, 403);
  const cookie = (await call('/login', { password: 'test-only' })).headers.get('set-cookie').split(';')[0];
  assert.deepEqual(await (await call('/edit/tmdb?q=ran', null, cookie)).json(), [{ id: 7, title: 'Ran', year: '1985', still: '/a.jpg' }]);
  const film = await (await call('/edit/tmdb?id=7', null, cookie)).json();
  assert.equal(film.director, 'Akira Kurosawa');
  assert.deepEqual(film.still, ['/a.jpg']);
});
