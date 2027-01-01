// All reads and writes. `db` needs only async all(sql, ...args) and run(sql, ...args),
// so the same queries work on local SQLite and on Cloudflare D1.
import { ART, FACTORS, FILMS, INTRO, SCORES, TIERS } from './seed.js';

const slugify = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'film';
const ORDER = `instr('${TIERS.map(t => t[0]).join('')}', tier), pos, id`;

export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS films (id INTEGER PRIMARY KEY, slug TEXT UNIQUE NOT NULL, title TEXT NOT NULL,
  year TEXT, director TEXT, tier TEXT NOT NULL, pos INTEGER NOT NULL, note TEXT, art TEXT, scores TEXT,
  sample INTEGER NOT NULL DEFAULT 0, gone INTEGER NOT NULL DEFAULT 0)`,
  'CREATE TABLE IF NOT EXISTS site (key TEXT PRIMARY KEY, value TEXT)',
];

export function open(db) {
  const read = f => ({ ...f, art: JSON.parse(f.art || '{}'), scores: JSON.parse(f.scores || '{}') });
  const list = async () => (await db.all(`SELECT * FROM films WHERE gone = 0 ORDER BY ${ORDER}`)).map(read);
  const get = async id => (await db.all('SELECT * FROM films WHERE id = ?', id)).map(read)[0];
  const touch = () => set('updated', new Date().toISOString());
  const set = (k, v) => db.run('INSERT INTO site (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', k, v);

  async function freeSlug(title, year, id = 0) {
    for (let n = 0; ; n++) {
      const slug = slugify(title) + (n && year ? '-' + year : '') + (n > (year ? 1 : 0) ? '-' + n : '');
      if (!(await db.all('SELECT id FROM films WHERE slug = ? AND id <> ?', slug, id)).length) return slug;
    }
  }
  /** Puts a film in a tier, before another film, or last. */
  async function place(id, tier, before) {
    const ids = (await list()).filter(f => f.tier === tier && f.id !== id).map(f => f.id);
    const at = ids.indexOf(before);
    ids.splice(at < 0 ? ids.length : at, 0, id);
    await db.run('UPDATE films SET tier = ? WHERE id = ?', tier, id);
    // One statement however long the tier is: D1's free plan caps queries per request
    const order = JSON.stringify(ids);
    await db.run('UPDATE films SET pos = (SELECT key FROM json_each(?) WHERE value = films.id) WHERE id IN (SELECT value FROM json_each(?))', order, order);
    await touch();
  }

  return {
    list, get, place,
    async init() {
      for (const table of SCHEMA) await db.run(table);
      if ((await db.all('SELECT key FROM site LIMIT 1')).length) return;
      await set('name', 'Sixth Row');
      for (const [k, label] of TIERS) await set('tier:' + k, label);
      for (const [i, [title, year, director, tier, note]] of FILMS.entries())
        await db.run('INSERT INTO films (slug, title, year, director, tier, pos, note, art, scores, sample) VALUES (?,?,?,?,?,?,?,?,?,1)',
          slugify(title), title, year, director, tier, i, note, JSON.stringify(ART[i]), JSON.stringify(Object.fromEntries(FACTORS.map(([k], n) => [k, SCORES[i][n]]))));
    },
    async site() {
      const v = Object.fromEntries((await db.all('SELECT key, value FROM site')).map(r => [r.key, r.value]));
      return { name: v.name, by: v.by ?? '', head: v.head ?? 'Just my opinion.', intro: v.intro ?? INTRO, updated: v.updated, tiers: TIERS.map(([k]) => [k, v['tier:' + k] ?? '']) };
    },
    async settings(words, labels) {
      for (const k of ['name', 'by', 'head', 'intro']) await set(k, words[k]);
      for (const [k, v] of labels) await set('tier:' + k, v);
      await touch();
    },
    async save(f) {
      const slug = await freeSlug(f.title, f.year, f.id);
      if (f.id) {
        const old = await get(f.id);
        await db.run('UPDATE films SET slug=?, title=?, year=?, director=?, note=?, art=?, scores=?, sample=0 WHERE id=?', slug, f.title, f.year, f.director, f.note, JSON.stringify(f.art), JSON.stringify(f.scores), f.id);
        if (old.tier !== f.tier) await place(f.id, f.tier); else await touch();
        return f.id;
      }
      await db.run('INSERT INTO films (slug, title, year, director, tier, pos, note, art, scores) VALUES (?,?,?,?,?,1e9,?,?,?)', slug, f.title, f.year, f.director, f.tier, f.note, JSON.stringify(f.art), JSON.stringify(f.scores));
      const { id } = (await db.all('SELECT id FROM films WHERE slug = ?', slug))[0];
      await place(id, f.tier);
      return id;
    },
    async step(id, by) {
      const film = await get(id), ids = (await list()).filter(f => f.tier === film.tier).map(f => f.id), to = ids.indexOf(id) + by;
      if (to >= 0 && to < ids.length) await place(id, film.tier, by < 0 ? ids[to] : ids[to + 1]);
    },
    gone: async (id, on) => { await db.run('UPDATE films SET gone = ? WHERE id = ?', on ? 1 : 0, id); await touch(); },
    samples: async on => { await db.run('UPDATE films SET gone = ? WHERE sample = 1 AND gone = ?', on ? 2 : 0, on ? 0 : 2); await touch(); },
  };
}
