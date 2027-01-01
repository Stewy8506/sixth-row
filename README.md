# Sixth Row

A public film tier list where rank is scale: S-tier films fill the screen, and every tier below is set smaller.

No framework and no dependencies. Pages are plain HTML from one small server, and the motion is CSS (scroll-driven animations and view transitions). Browsers without those get a simpler version.

## Run it

Needs Node 22.13 or later.

```bash
npm start
```

Open http://localhost:4600. To edit the list, go to `/edit` and sign in with the `OWNER_PASSWORD` that the first run writes to `.env`. Change that line and restart to use your own.

```bash
npm test
```

## Put it online

It runs on Cloudflare's free plan, with no domain needed. Sign in with `npx wrangler login`, then:

1. `npx wrangler d1 create sixth-row`, and put the ID it prints in `wrangler.jsonc`.
2. `node dump.js > list.sql`, then `npx wrangler d1 execute sixth-row --remote --file list.sql` to copy your local list.
3. `npm run deploy`
4. `npx wrangler secret put OWNER_PASSWORD` to set the editing password.

After that, the live list and the local one are separate.

## Files

| File | What it does |
|---|---|
| `app.js` | Every page and form, as one `Request` to `Response` function |
| `store.js` | The list, in SQL that suits SQLite and Cloudflare D1 |
| `auth.js` | The owner's sign-in |
| `seed.js` | Sample films and color pairs |
| `server.js` | Runs it locally |
| `worker.js`, `wrangler.jsonc` | Run it on Cloudflare |
| `dump.js` | Prints the local list as SQL for a new live database |
| `public/type.js` | Sets each title as a solid block of type |

The list lives in `films.db`. That file and `.env` are not in the repository. The films and notes that ship here are samples.
