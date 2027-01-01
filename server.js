// Local host for app.js. Nothing here is needed on Cloudflare.
import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { appendFileSync, chmodSync, existsSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { brotliCompressSync, constants } from 'node:zlib';
import { handle } from './app.js';
import { open } from './store.js';

const here = p => new URL(p, import.meta.url);
if (!existsSync(here('.env')) || !/^OWNER_PASSWORD=./m.test(readFileSync(here('.env'), 'utf8'))) {
  appendFileSync(here('.env'), `OWNER_PASSWORD=${randomBytes(9).toString('base64url')}\n`);
  chmodSync(here('.env'), 0o600);
}
process.loadEnvFile(here('.env'));

const sql = new DatabaseSync(process.env.DB ?? here('films.db'));
const store = open({ all: async (q, ...a) => sql.prepare(q).all(...a), run: async (q, ...a) => { sql.prepare(q).run(...a); } });
await store.init();
let tries = [];
const allowSignIn = async () => (tries = tries.filter(t => t > Date.now() - 6e4)).push(Date.now()) <= 5;
const tmdb = path => fetch('https://api.themoviedb.org/3' + path, { headers: { authorization: 'Bearer ' + process.env.TMDB_TOKEN } });
const env = { store, tmdb, allowSignIn, password: process.env.OWNER_PASSWORD, asset: async name => readFileSync(here('public/' + name), 'utf8') };
const port = +(process.env.PORT ?? 4600);

http.createServer(async (q, r) => {
  try {
    const parts = []; let size = 0;
    for await (const c of q) { if ((size += c.length) > 1e5) { r.writeHead(413).end(); return; } parts.push(c); }
    const res = await handle(new Request(`http://${q.headers.host}${q.url}`, { method: q.method, headers: q.headers, ...(parts.length ? { body: Buffer.concat(parts) } : {}) }), env);
    let body = Buffer.from(await res.arrayBuffer());
    const headers = Object.fromEntries(res.headers);
    if (body.length > 500 && /\bbr\b/.test(q.headers['accept-encoding'] ?? '')) {
      body = brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } });
      headers['content-encoding'] = 'br';
    }
    r.writeHead(res.status, headers).end(q.method === 'HEAD' ? undefined : body);
  } catch (e) { console.error(e); if (!r.headersSent) r.writeHead(500); r.end('Something went wrong.'); }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
