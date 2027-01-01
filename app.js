// Every page and every form, as one function from Request to Response.
import { advance, block } from './public/type.js';
import { cookie, expired, isOwner, matches } from './auth.js';
import { PAIRS, TIERS } from './seed.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const WEIGHT = { S: 9, A: 4, B: 2.4, C: 1.4, D: .9, F: .6 };
const FONT = 'https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..800&display=swap';
const colors = f => `--bg:${f.bg};--ink:${f.ink}`;
const bill = f => `<p class="bill">${f.director ? `<span><i>directed by</i> ${esc(f.director)}</span>` : ''}${f.year ? ` <span><i>released</i> ${esc(f.year)}</span>` : ''}</p>`;
const label = f => esc(f.title + (f.year ? `, ${f.year}` : ''));

const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'";
const html = (body, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'content-security-policy': CSP, 'referrer-policy': 'same-origin', 'x-content-type-options': 'nosniff' } });
const go = (to, headers = {}) => new Response(null, { status: 303, headers: { location: to, ...headers } });

const page = ({ title, about, script, body, cls = '', style = '' }) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">${about ? `
<meta name="description" content="${esc(about)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(about)}">` : `
<meta name="robots" content="noindex">`}
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="${FONT}">
<link rel="stylesheet" href="/site.css"><link rel="icon" href="data:,">
<script type="module" blocking="render" src="/${script}.js"></script></head>
<body class="${cls}" style="${style}">${body}</body></html>`;

const bar = (site, owner, films) => `<header class="bar"><a href="/" class="name">${esc(site.name)}</a>
<nav aria-label="Tiers">${site.tiers.map(([k, l]) => `<a href="/#${k}" aria-label="${k}, ${esc(l)}">${k}</a>`).join('')}</nav>
<div>${owner ? '<a href="/edit">Edit list</a>' : ''}<button type="button" id="find">Index</button></div></header>
<dialog id="index" aria-label="Index of films"><form method="dialog"><button>Close</button></form>
<input id="q" type="search" placeholder="Title, director, year" aria-label="Search films" autocomplete="off">
<ul>${films.map(f => `<li><a href="/film/${f.slug}" style="${colors(f)}"><span>${f.tier}</span><b>${esc(f.title)}</b><span>${esc(f.director)}</span><span>${esc(f.year)}</span></a></li>`).join('')}</ul>
<p id="nothing" hidden>No film matches that.</p></dialog>`;

function home(site, films, owner) {
  const by = k => films.filter(f => f.tier === k), total = films.reduce((a, f) => a + WEIGHT[f.tier], 0);
  const code = films.map((f, i) => `<a href="/film/${f.slug}" tabindex="-1" style="${colors(f)};--i:${i};--k0:${(WEIGHT[f.tier] / total).toFixed(4)};--g:${WEIGHT[f.tier]};--s:${(1 / advance(f.title.toUpperCase(), 62)).toFixed(4)}"><span>${esc(f.title)}</span></a>`).join('');
  const top = by('S'), T = top.length + .3, pc = x => (x / T * 100).toFixed(2) + '%';
  const range = i => `--a:${pc(i - .7)};--b:${pc(i)};--c:${pc(i + .3)};--d:${i < top.length ? pc(i + 1) : '100%'}`;
  const nm = site.name.toUpperCase(), count = `${films.length} ${films.length === 1 ? 'film' : 'films'}`;
  return page({
    title: site.name, about: `${count}, ranked from S to F.`, script: 'site', cls: 'home', body: `${bar(site, owner, films)}
<main><section class="open"><div class="code" aria-hidden="true">${code}</div>
<h1 style="--s:${(100 / advance(nm, 125) * .985).toFixed(2)}">${esc(site.name)}</h1>
<p>${count}, ranked${films.some(f => f.sample) ? '. Sample list for now' : ''}</p></section>
<section class="stage" id="S" aria-label="S tier, ${esc(site.tiers[0][1])}" style="--t:${T}"><div class="pin">
<div class="shot first" style="${range(0)}"><div class="in"><h2 class="let">S</h2><p class="lab">${esc(site.tiers[0][1])}</p></div></div>
${top.map((f, i) => `<a class="shot w${i % 4}" href="/film/${f.slug}" aria-label="${label(f)}" style="${colors(f)};${range(i + 1)}"><div class="in">${block(f.title, 2.04, 'wide')}${block(f.title, .85, 'tall')}<div class="foot">${bill(f)}${f.note ? `<p>${esc(f.note)}</p>` : ''}</div></div></a>`).join('')}
</div></section>
${site.tiers.slice(1).map(([k, l]) => `<section class="tier" id="${k}" aria-label="${k} tier, ${esc(l)}"><div class="sign"><h2 class="let">${k}</h2><p class="lab">${esc(l)}</p></div>
<ul>${by(k).map((f, i) => `<li style="--c:${i % 4}"><a class="card" href="/film/${f.slug}" aria-label="${label(f)}" style="${colors(f)}">${block(f.title, 2.04)}</a>${k < 'C' ? bill(f) : ''}</li>`).join('') || '<li class="none">Nothing here yet.</li>'}</ul></section>`).join('')}
</main><footer><p>${site.updated ? 'Updated ' + new Date(site.updated).toLocaleDateString('en-US', { dateStyle: 'long' }) : ''}</p><a href="#top">Back to top</a></footer>` });
}

function filmPage(site, films, film, owner) {
  const i = films.findIndex(f => f.id === film.id), next = films[i + 1], prev = films[i - 1];
  const tier = site.tiers.find(t => t[0] === film.tier);
  return page({
    title: `${film.title}, ${site.name}`, about: film.note || `Ranked ${film.tier}, ${tier[1]}.`, script: 'site', cls: 'film', style: colors(film),
    body: `${bar(site, owner, films)}<main><section class="hero"><h1 aria-label="${esc(film.title)}">${block(film.title, 2.04, 'wide')}${block(film.title, .85, 'tall')}</h1><div class="foot">${bill(film)}</div></section>
<section class="say"><p class="rank"><span class="let">${film.tier}</span><span class="lab">${esc(tier[1])}</span></p>${film.note ? `<p class="note">${esc(film.note)}</p>` : ''}</section>
<nav class="more" aria-label="More films">${[[prev, 'Ranked above'], [next, 'Ranked below']].map(([f, t]) => f ? `<a class="go" href="/film/${f.slug}" style="${colors(f)}"><span class="lab">${t}</span>${block(f.title, 2.04)}</a>` : '').join('')}</nav></main>` });
}

const login = (site, wrong) => page({ title: `Sign in, ${site.name}`, script: 'site', cls: 'plain', body: `<main class="login"><h1>Sign in to edit ${esc(site.name)}</h1>
<form method="post" action="/login"><label>Password<input type="password" name="password" autocomplete="current-password" required autofocus></label>
${wrong ? `<p class="err" role="alert">${wrong}</p>` : ''}<button class="solid">Sign in</button></form></main>` });

function edit(site, films, film, q) {
  const f = film ?? { tier: TIERS.some(t => t[0] === q.get('tier')) ? q.get('tier') : 'A', bg: PAIRS[films.length % PAIRS.length][0], ink: PAIRS[films.length % PAIRS.length][1] };
  const pairs = PAIRS.some(p => p[0] === f.bg && p[1] === f.ink) ? PAIRS : [[f.bg, f.ink], ...PAIRS];
  const undo = (to, id) => `<form method="post" action="${to}"><input type="hidden" name="id" value="${id}"><button>Undo</button></form>`;
  const said = { saved: 'Saved.', removed: `Removed.${undo('/edit/restore', +q.get('id'))}`, cleared: `Samples cleared.${undo('/edit/unclear', 0)}`, settings: 'Names saved.', title: 'Add a title first.', year: 'Use a four-digit year, such as 1999.' }[q.get('m')];
  return page({ title: `Edit, ${site.name}`, script: 'edit', cls: 'plain edit', body: `<header class="bar"><a href="/" class="name">${esc(site.name)}</a><span></span><div><a href="/">View site</a><form method="post" action="/logout"><button>Sign out</button></form></div></header>
<main><div class="desk"><form id="film" method="post" action="/edit/film"><h1>${film ? 'Edit film' : 'Add a film'}</h1>${said ? `<div class="said" role="status">${said}</div>` : ''}
<div class="card" id="preview" style="${colors(f)}">${block(f.title || 'Title', 2.04)}</div>
<input type="hidden" name="id" value="${film?.id ?? ''}"><label>Title<input name="title" maxlength="90" required value="${esc(f.title)}"></label>
<div class="two"><label>Director<input name="director" maxlength="80" value="${esc(f.director)}"></label><label>Year<input name="year" inputmode="numeric" maxlength="4" pattern="(18|19|20)[0-9]{2}" title="A four-digit year" value="${esc(f.year)}"></label></div>
<fieldset><legend>Tier</legend><div class="pick">${TIERS.map(([k]) => `<label><input type="radio" name="tier" value="${k}"${k === f.tier ? ' checked' : ''}><span>${k}</span></label>`).join('')}</div></fieldset>
<label>Your note<textarea name="note" rows="4" maxlength="1200">${esc(f.note)}</textarea></label>
<fieldset><legend>Colors</legend><div class="pairs">${pairs.map(([b, n], i) => `<label style="--bg:${b};--ink:${n}"><input type="radio" name="pair" value="${b} ${n}"${b === f.bg && n === f.ink ? ' checked' : ''} aria-label="Color pair ${i + 1}"><span>Aa</span></label>`).join('')}</div></fieldset>
<div class="acts"><button class="solid">${film ? 'Save film' : 'Add film'}</button>${film ? '<a href="/edit">Cancel</a>' : ''}</div></form>
<details><summary>Site and tier names</summary><form method="post" action="/edit/settings"><label>Site name<input name="name" maxlength="40" required value="${esc(site.name)}"></label>
${site.tiers.map(([k, l]) => `<label>${k}<input name="tier:${k}" maxlength="40" value="${esc(l)}"></label>`).join('')}<button class="solid">Save names</button></form></details></div>
<div class="rows"><div class="acts"><h2>${films.length} ranked</h2>${films.some(x => x.sample) ? '<form method="post" action="/edit/clear"><button>Clear samples</button></form>' : ''}</div>
${site.tiers.map(([k, l]) => `<section data-tier="${k}"><h3>${k}<span>${esc(l)}</span></h3><ul>${films.filter(x => x.tier === k).map(x => `<li id="f${x.id}" data-id="${x.id}" draggable="true"><i style="background:linear-gradient(90deg,${x.bg} 65%,${x.ink} 65%)"></i><a href="/edit?film=${x.id}">${esc(x.title)}</a>
<form method="post" action="/edit/row"><input type="hidden" name="id" value="${x.id}"><button name="do" value="up" aria-label="Rank ${esc(x.title)} higher">Up</button><button name="do" value="down" aria-label="Rank ${esc(x.title)} lower">Down</button>
<select name="tier" aria-label="Tier for ${esc(x.title)}">${TIERS.map(t => `<option${t[0] === x.tier ? ' selected' : ''}>${t[0]}</option>`).join('')}</select><button name="do" value="remove" aria-label="Remove ${esc(x.title)}">Remove</button></form></li>`).join('')}</ul></section>`).join('')}</div></main>` });
}

const TYPES = { css: 'text/css', js: 'text/javascript' };
let misses = 0, lockedUntil = 0;

export async function handle(req, env) {
  const url = new URL(req.url), { pathname: path, searchParams: q } = url, { store } = env;
  if (/^\/(site|edit|type)\.(css|js)$/.test(path))
    return new Response(await env.asset(path.slice(1)), { headers: { 'content-type': TYPES[path.split('.')[1]] + '; charset=utf-8', 'cache-control': 'no-cache' } });

  const owner = await isOwner(req, env.password);
  if (req.method === 'POST') {
    let from; try { from = new URL(req.headers.get('origin')).host; } catch { /* missing or null */ }
    if (from !== url.host) return new Response('Blocked: this form was sent from another site.', { status: 403 });
    return post(path, req, env, owner, url);
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response(null, { status: 405 });

  const site = await store.site();
  if (path === '/login') return owner ? go('/edit') : html(login(site));
  const films = await store.list();
  if (path === '/') return html(home(site, films, owner));
  if (path === '/edit') return owner ? html(edit(site, films, films.find(f => f.id === +q.get('film')), q)) : go('/login');
  let slug; try { slug = decodeURIComponent(path.replace(/^\/film\//, '')); } catch { /* malformed */ }
  const film = path.startsWith('/film/') && films.find(f => f.slug === slug);
  if (film) return html(filmPage(site, films, film, owner));
  return html(page({ title: `Not found, ${site.name}`, script: 'site', cls: 'plain', body: '<main class="login"><h1>That page isn\'t here</h1><p><a href="/">See the full list</a></p></main>' }), 404);
}

async function post(path, req, env, owner, url) {
  const { store } = env;
  if (path === '/edit/order' && owner) {
    const { id, tier, before } = await req.json().catch(() => ({}));
    if (!TIERS.some(t => t[0] === tier) || !await store.get(+id)) return new Response(null, { status: 400 });
    await store.place(+id, tier, +before);
    return new Response(null, { status: 204 });
  }
  const form = await req.formData().catch(() => new FormData()), v = k => String(form.get(k) ?? '').trim();
  if (path === '/login') {
    const site = await store.site();
    if (Date.now() < lockedUntil) return html(login(site, 'Too many tries. Wait a minute, then try again.'), 429);
    if (await matches(v('password'), env.password)) { misses = 0; return go('/edit', { 'set-cookie': await cookie(env.password, url.protocol === 'https:') }); }
    if (++misses >= 5) { misses = 0; lockedUntil = Date.now() + 6e4; }
    return html(login(site, 'That password isn\'t right.'), 401);
  }
  if (path === '/logout') return go('/', { 'set-cookie': expired });
  if (!owner) return go('/login');

  const id = +v('id'), film = id ? await store.get(id) : null, tier = TIERS.some(t => t[0] === v('tier')) ? v('tier') : 'A';
  if (path === '/edit/film') {
    const back = m => go(`/edit?m=${m}${film ? '&film=' + id : ''}`), [bg, ink] = v('pair').split(' ');
    if (!v('title')) return back('title');
    if (v('year') && !/^(18|19|20)\d\d$/.test(v('year'))) return back('year');
    const pair = [bg, ink].every(c => /^#[0-9a-f]{6}$/.test(c)) ? [bg, ink] : PAIRS[0];
    await store.save({ id: film?.id, title: v('title').slice(0, 90), year: v('year'), director: v('director').slice(0, 80), note: v('note').slice(0, 1200), tier, bg: pair[0], ink: pair[1] });
    return go('/edit?m=saved');
  }
  if (path === '/edit/settings') {
    if (v('name')) await store.settings(v('name').slice(0, 40), TIERS.map(([k]) => [k, v('tier:' + k).slice(0, 40)]));
    return go('/edit?m=settings');
  }
  if (path === '/edit/clear') { await store.samples(true); return go('/edit?m=cleared'); }
  if (path === '/edit/unclear') { await store.samples(false); return go('/edit'); }
  if (film && path === '/edit/restore') { await store.gone(id, false); return go('/edit#f' + id); }
  if (film && path === '/edit/row') {
    if (v('do') === 'remove') { await store.gone(id, true); return go('/edit?m=removed&id=' + id); }
    if (v('do') === 'up' || v('do') === 'down') await store.step(id, v('do') === 'up' ? -1 : 1);
    else if (tier !== film.tier) await store.place(id, tier);
    return go('/edit#f' + id);
  }
  return new Response('Not found', { status: 404 });
}
