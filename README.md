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

## Files

| File | What it does |
|---|---|
| `app.js` | Every page and form, as one `Request` to `Response` function |
| `store.js` | The list, in SQL that suits SQLite and Cloudflare D1 |
| `auth.js` | The owner's sign-in |
| `seed.js` | Sample films and color pairs |
| `server.js` | Runs it locally |
| `public/type.js` | Sets each title as a solid block of type |

The list lives in `films.db`. That file and `.env` are not in the repository. The films and notes that ship here are samples.
