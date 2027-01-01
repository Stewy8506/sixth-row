// Cloudflare host for app.js. Files in public/ are served before this runs.
import { handle } from './app.js';
import { open } from './store.js';

export default {
  fetch(req, { DB, SIGN_INS, OWNER_PASSWORD, TMDB_TOKEN }) {
    const store = open({
      all: async (q, ...a) => (await DB.prepare(q).bind(...a).all()).results,
      run: (q, ...a) => DB.prepare(q).bind(...a).run(),
    });
    const allowSignIn = async r => (await SIGN_INS.limit({ key: r.headers.get('cf-connecting-ip') ?? 'unknown' })).success;
    const tmdb = path => fetch('https://api.themoviedb.org/3' + path, { headers: { authorization: 'Bearer ' + TMDB_TOKEN } });
    return handle(req, { store, tmdb, allowSignIn, password: OWNER_PASSWORD });
  },
};
