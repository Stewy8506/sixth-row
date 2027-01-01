// Cloudflare host for app.js. Files in public/ are served before this runs.
import { handle } from './app.js';
import { open } from './store.js';

export default {
  fetch(req, { DB, SIGN_INS, OWNER_PASSWORD }) {
    const store = open({
      all: async (q, ...a) => (await DB.prepare(q).bind(...a).all()).results,
      run: (q, ...a) => DB.prepare(q).bind(...a).run(),
    });
    const allowSignIn = async r => (await SIGN_INS.limit({ key: r.headers.get('cf-connecting-ip') ?? 'unknown' })).success;
    return handle(req, { store, allowSignIn, password: OWNER_PASSWORD });
  },
};
