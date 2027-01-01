# Sixth Row

A public film tier list you can walk up to. Six glowing tier blocks, a lit shelf for each, and every film a case you can pull out and turn over.

No framework, no 3D library and no dependencies. Pages are plain HTML from one small server, and the wall is about 10 KB of hand-written WebGL drawn from that HTML. Without WebGL, or with reduced motion on, you get the same list as a flat grid.

## Run it

Needs Node 22.13 or later.

```bash
npm start
```

Open http://localhost:4600. To edit the list, go to `/edit` and sign in with the `OWNER_PASSWORD` that the first run writes to `.env`. Change that line and restart to use your own.

Stills, phone images and title lettering come from [TMDB](https://www.themoviedb.org). To search it from the editor, put your API Read Access Token in `.env` as `TMDB_TOKEN=...`. Without one you can still add films, but without images.

```bash
npm test
```

## Put it online

It runs on Cloudflare's free plan, with no domain needed. Sign in with `npx wrangler login`, then:

1. `npx wrangler d1 create sixth-row`, and put the ID it prints in `wrangler.jsonc`.
2. `node dump.js > list.sql`, then `npx wrangler d1 execute sixth-row --remote --file list.sql` to copy your local list.
3. `npm run deploy`
4. `npx wrangler secret put OWNER_PASSWORD` to set the editing password, and the same with `TMDB_TOKEN` for film search.

After that, the live list and the local one are separate.

## Files

| File | What it does |
|---|---|
| `app.js` | Every page and form, as one `Request` to `Response` function |
| `store.js` | The list, in SQL that suits SQLite and Cloudflare D1 |
| `auth.js` | The owner's sign-in |
| `seed.js` | Sample films and their images |
| `server.js` | Runs it locally |
| `worker.js`, `wrangler.jsonc` | Run it on Cloudflare |
| `dump.js` | Prints the local list as SQL for a new live database |
| `public/wall.js` | The 3D wall |
| `public/` | The styles, and the small scripts for the site and the editor |

The list lives in `films.db`. That file and `.env` are not in the repository. The films and notes that ship here are samples.

This product uses the TMDB API but is not endorsed or certified by TMDB.
