// Every page and every form, as one function from Request to Response.
import { cookie, expired, isOwner, matches } from './auth.js';
import { TIERS } from './seed.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const FONT = 'https://fonts.googleapis.com/css2?family=Host+Grotesk:wght@400..800&display=swap';
const label = f => esc(f.title + (f.year ? `, ${f.year}` : ''));

// Images come straight from TMDB's image servers, sized for the screen
const IMG = 'https://image.tmdb.org/t/p/';
const wide = p => `${IMG}w780${p} 780w, ${IMG}w1280${p} 1280w, ${IMG}w1920_and_h1080_bestv2${p} 1920w`;
const still = (p, sizes, extra = 'loading="lazy"') => `<img src="${IMG}w1280${p}" srcset="${wide(p)}" sizes="${sizes}" alt="" ${extra}>`;
/** Fills the screen: the wide still, or the tall one on a phone. */
const screen = ({ art }, extra) => art.still ? `<picture class="pic">${art.tall ? `<source media="(max-aspect-ratio:3/4)" srcset="${IMG}w780${art.tall} 780w, ${IMG}w1280${art.tall} 1280w" sizes="max(100vw,67vh)">` : ''}${still(art.still, 'max(100vw,178vh)', extra)}</picture>` : '<span class="pic"></span>';
/** The film's own title lettering, or plain type without one. */
const logo = f => `<span class="logo">${f.art.logo ? `<img src="${IMG}w500${f.art.logo}" srcset="${IMG}w500${f.art.logo} 500w, ${IMG}w780${f.art.logo} 780w" sizes="(max-width:760px) 70vw, 40vw" alt="${esc(f.title)}">` : `<b>${esc(f.title)}</b>`}</span>`;

const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: https://image.tmdb.org https://www.themoviedb.org; form-action 'self'; frame-ancestors 'none'; base-uri 'none'";
const html = (body, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'content-security-policy': CSP, 'referrer-policy': 'same-origin', 'x-content-type-options': 'nosniff' } });
const go = (to, headers = {}) => new Response(null, { status: 303, headers: { location: to, ...headers } });

const page = ({ title, about, image, script, body, cls = '' }) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>@media(prefers-reduced-motion:no-preference){@view-transition{navigation:auto}}</style>
<script src="/cut.js"></script><link rel="expect" href="#ready" blocking="render">${about ? `
<meta name="description" content="${esc(about)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(about)}">${image ? `<meta property="og:image" content="${IMG}w1280${image}"><meta name="twitter:card" content="summary_large_image">` : ''}` : `
<meta name="robots" content="noindex">`}
<link rel="preconnect" href="https://image.tmdb.org"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="${FONT}">
<link rel="stylesheet" href="/site.css"><link rel="icon" href="data:,">
<script type="module" src="/${script}.js"></script></head>
<body class="${cls}">${body}<i id="ready"></i></body></html>`;

const bar = (site, owner, films) => `<header class="bar"><nav aria-label="Tiers">${site.tiers.map(([k, l]) => `<a href="/#${k}" aria-label="${k}, ${esc(l)}">${k}</a>`).join('')}</nav><a href="/" class="name">${esc(site.name)}</a>
<div>${owner ? '<a href="/edit">Edit</a>' : ''}<button type="button" id="find">Index</button></div></header>
<dialog id="index" aria-label="Index of films"><div class="look"><img alt="" hidden></div><div class="find"><form method="dialog"><button>Close</button></form>
<input id="q" type="search" placeholder="Search" aria-label="Search films" autocomplete="off">
<ul>${films.map(f => `<li><a href="/film/${f.slug}"${f.art.still ? ` data-still="${IMG}w1280${f.art.still}"` : ''}><span>${f.tier}</span><b>${esc(f.title)}</b><i>${esc(f.director)}</i><span>${esc(f.year)}</span></a></li>`).join('')}</ul>
<p id="nothing" hidden>No film matches that.</p></div></dialog>`;

const credits = site => `<footer><p>${esc(site.name)}${site.updated ? `, updated ${new Date(site.updated).toLocaleDateString('en-US', { dateStyle: 'long' })}` : ''}</p>
<p class="tmdb"><a href="https://www.themoviedb.org"><img src="https://www.themoviedb.org/assets/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg" alt="TMDB" width="92" height="12" loading="lazy"></a> This product uses the TMDB API but is not endorsed or certified by TMDB.</p></footer>`;

function home(site, films, owner) {
  const by = k => films.filter(f => f.tier === k);
  const data = f => Object.entries({ title: f.title, by: f.director, year: f.year, note: f.note, poster: f.art.poster, back: f.art.tall }).filter(([, v]) => v).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('');
  return page({
    title: site.name, about: `${films.length} ${films.length === 1 ? 'film' : 'films'}, ranked from S to F.`, image: films[0]?.art.still, script: 'site', cls: 'home', body: `${bar(site, owner, films)}
<main id="run"><h1 class="sr">${esc(site.name)}, a film tier list</h1><canvas id="wall" aria-hidden="true"></canvas>
<div class="list">${site.tiers.map(([k, l]) => `<section class="row" id="${k}" data-name="${esc(l)}"><h2><b>${k}</b><span class="sr">${esc(l)}</span></h2>
<ul>${by(k).map(f => `<li><a href="/film/${f.slug}"${data(f)}>${f.art.poster ? `<img src="${IMG}w342${f.art.poster}" alt="${label(f)}" loading="lazy">` : `<span>${esc(f.title)}</span>`}</a></li>`).join('')}</ul></section>`).join('')}</div>
<p id="tip" aria-hidden="true" hidden></p>
<section id="film" aria-label="Film" tabindex="-1" hidden><p class="tier-of"><b class="in"></b><span class="as"></span></p><h2></h2><p class="by"></p><p class="say"></p>
<div><a class="open">See stills</a><button type="button" class="prev" aria-label="Previous film">Previous</button><button type="button" class="next-film" aria-label="Next film">Next</button><button type="button" class="shut">Put back</button></div></section>
<script type="module" src="/wall.js"></script></main>${credits(site)}` });
}

function filmPage(site, films, film, owner) {
  const next = films[films.findIndex(f => f.id === film.id) + 1], tier = site.tiers.find(t => t[0] === film.tier);
  return page({
    title: `${film.title}, ${site.name}`, about: film.note || `Ranked ${film.tier}, ${tier[1]}.`, image: film.art.still, script: 'site', cls: 'film over',
    body: `${bar(site, owner, films)}<main><h1 class="sr">${esc(film.title)}</h1><section class="shot hero">${screen(film, 'fetchpriority="high"')}${logo(film)}</section>
<section class="about"><p><a href="/#${film.tier}"><b>${film.tier}</b> ${esc(tier[1])}</a></p>${film.note ? `<p class="note">${esc(film.note)}</p>` : '<span></span>'}<p>${esc(film.director)}${film.director && film.year ? '<br>' : ''}${esc(film.year)}</p></section>
${film.art.more?.length ? `<section class="more" aria-label="Stills">${film.art.more.map(p => `<span class="pic">${still(p, '100vw')}</span>`).join('')}</section>` : ''}
${next ? `<a class="shot next" href="/film/${next.slug}" aria-label="Next, ${label(next)}">${screen(next, 'loading="lazy"')}${logo(next)}</a>` : ''}</main>${credits(site)}` });
}

const login = (site, wrong) => page({ title: `Sign in, ${site.name}`, script: 'site', cls: 'plain', body: `<main class="login"><h1>Sign in to edit ${esc(site.name)}</h1>
<form method="post" action="/login"><label>Password<input type="password" name="password" autocomplete="current-password" required autofocus></label>
${wrong ? `<p class="err" role="alert">${wrong}</p>` : ''}<button class="solid">Sign in</button></form></main>` });

const KINDS = [['poster', 'Cover'], ['still', 'Still'], ['tall', 'Phone image'], ['logo', 'Title lettering']];
const choice = (kind, p, on) => `<label><input type="radio" name="${kind}" value="${p}"${on ? ' checked' : ''}><img src="${IMG}w300${p}" alt="" loading="lazy"></label>`;

function edit(site, films, film, q) {
  const f = film ?? { tier: TIERS.some(t => t[0] === q.get('tier')) ? q.get('tier') : 'A', art: {} };
  const undo = (to, id) => `<form method="post" action="${to}"><input type="hidden" name="id" value="${id}"><button>Undo</button></form>`;
  const said = { saved: 'Saved.', removed: `Removed.${undo('/edit/restore', +q.get('id'))}`, cleared: `Samples cleared.${undo('/edit/unclear', 0)}`, settings: 'Names saved.', title: 'Add a title first.', year: 'Use a four-digit year, such as 1999.' }[q.get('m')];
  return page({ title: `Edit, ${site.name}`, script: 'edit', cls: 'plain edit', body: `<header class="bar"><span></span><a href="/" class="name">${esc(site.name)}</a><div><a href="/">View site</a><form method="post" action="/logout"><button>Sign out</button></form></div></header>
<main><div class="desk"><form id="film" method="post" action="/edit/film"><h1>${film ? 'Edit film' : 'Add a film'}</h1>${said ? `<div class="said" role="status">${said}</div>` : ''}
<input type="hidden" name="id" value="${film?.id ?? ''}"><input type="hidden" name="tmdb" value="${esc(f.art.id)}"><input type="hidden" name="more" value="${esc(f.art.more?.join())}">
<div><label>Title<input name="title" maxlength="90" required autocomplete="off" value="${esc(f.title)}"></label><div id="found" aria-live="polite"></div></div>
<div class="two"><label>Director<input name="director" maxlength="80" value="${esc(f.director)}"></label><label>Year<input name="year" inputmode="numeric" maxlength="4" pattern="(18|19|20)[0-9]{2}" title="A four-digit year" value="${esc(f.year)}"></label></div>
<fieldset><legend>Tier</legend><div class="pick">${TIERS.map(([k]) => `<label><input type="radio" name="tier" value="${k}"${k === f.tier ? ' checked' : ''}><span>${k}</span></label>`).join('')}</div></fieldset>
<label>Your note<textarea name="note" rows="3" maxlength="1200">${esc(f.note)}</textarea></label>
${KINDS.map(([k, l]) => `<fieldset class="art" data-kind="${k}"${f.art[k] ? '' : ' hidden'}><legend>${l}</legend><div>${f.art[k] ? choice(k, f.art[k], true) : ''}</div></fieldset>`).join('')}
<div class="acts"><button class="solid">${film ? 'Save film' : 'Add film'}</button>${film ? '<a href="/edit">Cancel</a>' : ''}</div></form>
<details><summary>Site and tier names</summary><form method="post" action="/edit/settings"><label>Site name<input name="name" maxlength="40" required value="${esc(site.name)}"></label>
${site.tiers.map(([k, l]) => `<label>${k}<input name="tier:${k}" maxlength="40" value="${esc(l)}"></label>`).join('')}<button class="solid">Save names</button></form></details></div>
<div class="rows"><div class="acts"><h2>${films.length} ranked</h2>${films.some(x => x.sample) ? '<form method="post" action="/edit/clear"><button>Clear samples</button></form>' : ''}</div>
${site.tiers.map(([k, l]) => `<section data-tier="${k}"><h3>${k}<span>${esc(l)}</span></h3><ul>${films.filter(x => x.tier === k).map(x => `<li id="f${x.id}" data-id="${x.id}" draggable="true">${x.art.still ? `<img src="${IMG}w300${x.art.still}" alt="" loading="lazy" draggable="false">` : '<i></i>'}<a href="/edit?film=${x.id}">${esc(x.title)}</a>
<form method="post" action="/edit/row"><input type="hidden" name="id" value="${x.id}"><button name="do" value="up" aria-label="Rank ${esc(x.title)} higher">Up</button><button name="do" value="down" aria-label="Rank ${esc(x.title)} lower">Down</button>
<select name="tier" aria-label="Tier for ${esc(x.title)}">${TIERS.map(t => `<option${t[0] === x.tier ? ' selected' : ''}>${t[0]}</option>`).join('')}</select><button name="do" value="remove" aria-label="Remove ${esc(x.title)}">Remove</button></form></li>`).join('')}</ul></section>`).join('')}</div></main>` });
}

/** TMDB for the editor: films matching a title, or one film's details and images. */
async function lookup(env, q) {
  const ask = async path => { const r = await env.tmdb(path); if (!r.ok) throw new Error(`TMDB ${r.status}`); return r.json(); };
  try {
    const id = Math.trunc(+q.get('id'));
    if (!id) return Response.json((await ask('/search/movie?query=' + encodeURIComponent((q.get('q') ?? '').slice(0, 90)))).results.slice(0, 6).map(m => ({ id: m.id, title: m.title, year: m.release_date?.slice(0, 4) ?? '', still: m.backdrop_path })));
    const d = await ask(`/movie/${id}?append_to_response=images,credits&include_image_language=en,null`);
    const best = (list, lang, width, n) => list.filter(i => (i.iso_639_1 ?? '') === lang && i.width >= width).sort((a, b) => b.vote_average * Math.log(b.vote_count + 2) - a.vote_average * Math.log(a.vote_count + 2)).slice(0, n).map(i => i.file_path);
    return Response.json({ id, title: d.title, year: d.release_date?.slice(0, 4) ?? '', director: d.credits.crew.filter(c => c.job === 'Director').map(c => c.name).join(' and '), poster: [...new Set([d.poster_path, ...best(d.images.posters, 'en', 480, 12)])].filter(Boolean), still: best(d.images.backdrops, '', 1280, 24), tall: best(d.images.posters, '', 780, 12), logo: best(d.images.logos, 'en', 200, 12) });
  } catch (e) { console.error(e.message); return Response.json({ error: 'TMDB didn\'t answer.' }, { status: 502 }); }
}

const TYPES = { css: 'text/css', js: 'text/javascript' };

export async function handle(req, env) {
  const url = new URL(req.url), { pathname: path, searchParams: q } = url, { store } = env;
  if (/^\/(site|edit|cut|wall)\.(css|js)$/.test(path))
    return new Response(await env.asset(path.slice(1)), { headers: { 'content-type': TYPES[path.split('.')[1]] + '; charset=utf-8', 'cache-control': 'no-cache' } });

  const owner = await isOwner(req, env.password);
  if (req.method === 'POST') {
    let from; try { from = new URL(req.headers.get('origin')).host; } catch { /* missing or null */ }
    if (from !== url.host) return new Response('Blocked: this form was sent from another site.', { status: 403 });
    return post(path, req, env, owner, url);
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response(null, { status: 405 });

  const [site, films] = await Promise.all([store.site(), store.list()]);
  if (path === '/login') return owner ? go('/edit') : html(login(site));
  if (path === '/') return html(home(site, films, owner));
  if (path === '/edit') return owner ? html(edit(site, films, films.find(f => f.id === +q.get('film')), q)) : go('/login');
  if (path === '/edit/tmdb') return owner ? lookup(env, q) : new Response(null, { status: 403 });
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
    if (!await env.allowSignIn(req)) return html(login(site, 'Too many tries. Wait a minute, then try again.'), 429);
    if (await matches(v('password'), env.password)) return go('/edit', { 'set-cookie': await cookie(env.password, url.protocol === 'https:') });
    return html(login(site, 'That password isn\'t right.'), 401);
  }
  if (path === '/logout') return go('/', { 'set-cookie': expired });
  if (!owner) return go('/login');

  const id = +v('id'), film = id ? await store.get(id) : null, tier = TIERS.some(t => t[0] === v('tier')) ? v('tier') : 'A';
  if (path === '/edit/film') {
    const back = m => go(`/edit?m=${m}${film ? '&film=' + id : ''}`);
    if (!v('title')) return back('title');
    if (v('year') && !/^(18|19|20)\d\d$/.test(v('year'))) return back('year');
    const file = p => /^\/\w+\.(jpg|png|svg)$/.test(p) ? p : undefined;
    const art = { id: +v('tmdb') || undefined, poster: file(v('poster')), still: file(v('still')), tall: file(v('tall')), logo: file(v('logo')) };
    art.more = v('more').split(',').filter(p => file(p) && p !== art.still).slice(0, 3);
    await store.save({ id: film?.id, title: v('title').slice(0, 90), year: v('year'), director: v('director').slice(0, 80), note: v('note').slice(0, 1200), tier, art });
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
