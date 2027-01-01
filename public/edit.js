const IMG = 'https://image.tmdb.org/t/p/w300';
const form = document.querySelector('#film'), found = document.querySelector('#found'), at = form.elements;
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const ask = async params => { const r = await fetch('/edit/tmdb?' + new URLSearchParams(params)).catch(() => null); return r?.ok ? r.json() : null; };
const say = text => found.replaceChildren(make('p', { textContent: text }));

/** Shows a film's images to choose from, keeping any that are already chosen. */
function offer(film) {
  for (const set of form.querySelectorAll('.art')) {
    const kind = set.dataset.kind, now = at[kind]?.value, all = [...new Set([...(now ? [now] : []), ...film[kind]])];
    set.hidden = !all.length;
    set.querySelector('div').replaceChildren(...all.map((p, i) => make('label', {}, make('input', { type: 'radio', name: kind, value: p, checked: !i }), make('img', { src: IMG + p, alt: `${kind === 'logo' ? 'Lettering' : 'Image'} ${i + 1}`, loading: 'lazy' }))));
  }
}
async function choose(id) {
  say('Getting images.');
  const film = await ask({ id });
  if (!film) return say('TMDB didn\'t answer. Try again, or add the film without images.');
  found.replaceChildren();
  for (const k of ['title', 'director', 'year']) at[k].value = film[k];
  at.tmdb.value = id; at.more.value = film.still.slice(0, 4).join();
  form.querySelectorAll('.art div').forEach(d => d.replaceChildren());
  offer(film);
}
let wait, turn = 0;
at.title.addEventListener('input', () => {
  clearTimeout(wait);
  const q = at.title.value.trim(), mine = ++turn;
  if (q.length < 2) return found.replaceChildren();
  wait = setTimeout(async () => {
    const films = await ask({ q });
    if (mine !== turn) return;
    if (!films) return say('TMDB didn\'t answer. You can still add the film without images.');
    if (!films.length) return say('No match on TMDB. You can still add it without images.');
    found.replaceChildren(...films.map(f => make('button', { type: 'button', onclick: () => { turn++; choose(f.id); } }, f.still ? make('img', { src: IMG + f.still, alt: '' }) : make('i'), make('b', { textContent: f.title }), make('span', { textContent: f.year }))));
  }, 300);
});
if (at.tmdb.value) ask({ id: at.tmdb.value }).then(film => film && offer(film));

// The scores choose the tier until you overrule them
const CUTS = [['S', 9], ['A', 8], ['B', 7], ['C', 5.5], ['D', 4], ['F', 0]], adds = document.querySelector('#adds'), sliders = [...form.querySelectorAll('.rate input')];
const reckon = () => { const all = sliders.map(s => +s.value).filter(Boolean), score = all.length ? Math.round(all.reduce((a, b) => a + b, 0) / all.length * 10) / 10 : null; return { score, tier: score === null ? null : CUTS.find(c => score >= c[1])[0] }; };
let follow = !at.id.value || [null, at.tier.value].includes(reckon().tier);
const tally = () => {
  const { score, tier } = reckon(); if (follow && tier) at.tier.value = tier;
  for (const s of sliders) { s.nextElementSibling.textContent = +s.value || 'Not rated'; s.style.setProperty('--v', s.value * 10 + '%'); }
  adds.textContent = score === null ? 'Slide to rate. The average picks the tier.' : at.tier.value === tier ? `${score} overall, so ${tier} tier.` : `${score} overall. The scores say ${tier}, you say ${at.tier.value}.`;
};
for (const s of sliders) s.addEventListener('input', tally);
form.querySelector('.pick').addEventListener('change', () => { follow = at.tier.value === reckon().tier; tally(); });
tally();

document.addEventListener('change', e => { if (e.target.matches('.rows select')) e.target.form.submit(); });

let held = null;
const clear = () => document.querySelectorAll('.over-tier,.at').forEach(x => x.classList.remove('over-tier', 'at'));
document.addEventListener('dragstart', e => { held = e.target.closest?.('li[data-id]'); if (held) e.dataTransfer.effectAllowed = 'move'; });
document.addEventListener('dragover', e => {
  const tier = e.target.closest?.('[data-tier]'); if (!held || !tier) return;
  e.preventDefault(); clear(); tier.classList.add('over-tier'); e.target.closest('li[data-id]')?.classList.add('at');
});
document.addEventListener('drop', async e => {
  const tier = e.target.closest?.('[data-tier]'); if (!held || !tier) return;
  e.preventDefault(); clear();
  const li = held, before = e.target.closest('li[data-id]'); if (before === li) return;
  const r = await fetch('/edit/order', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: li.dataset.id, tier: tier.dataset.tier, before: before?.dataset.id }) }).catch(() => null);
  if (!r?.ok || r.redirected) return alert('That move wasn\'t saved. Reload the page and try again.');
  before ? before.before(li) : tier.querySelector('ul').append(li);
  li.querySelector('select').value = tier.dataset.tier;
});
document.addEventListener('dragend', () => { held = null; clear(); });
