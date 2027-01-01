const $ = s => document.querySelector(s);

// Index: a dialog over every page
const index = $('#index'), q = $('#q');
if (index) {
  const rows = [...index.querySelectorAll('li')];
  $('#find').onclick = () => { index.showModal(); q.focus(); };
  q.oninput = () => {
    const want = q.value.trim().toLowerCase();
    for (const r of rows) r.hidden = !r.textContent.toLowerCase().includes(want);
    $('#nothing').hidden = rows.some(r => !r.hidden);
  };
}

// The clicked card becomes the film's page, and back again
const isFilm = u => u?.pathname.startsWith('/film/');
const tag = (path, transition) => {
  const seen = [...document.querySelectorAll(`.shot[href="${path}"],.card[href="${path}"],.code a[href="${path}"]`)]
    .find(e => { const b = e.getBoundingClientRect(); return b.bottom > 0 && b.top < innerHeight && e.checkVisibility(); });
  if (!seen) return;
  seen.style.viewTransitionName = 'film';
  const done = () => { seen.style.viewTransitionName = ''; };
  transition.finished.then(done, done);
};
const home = document.body.classList.contains('home');
addEventListener('pageswap', e => { const to = e.activation?.entry?.url; if (home && e.viewTransition && to && isFilm(new URL(to))) tag(new URL(to).pathname, e.viewTransition); });
addEventListener('pagereveal', e => {
  if (!e.viewTransition) return;
  // A skipped transition (say, a hidden tab) rejects; the page itself is fine
  for (const p of ['ready', 'finished']) e.viewTransition[p].catch(() => {});
  document.documentElement.classList.add('cut');
});
addEventListener('pagereveal', e => { const from = globalThis.navigation?.activation?.from?.url; if (home && e.viewTransition && from && isFilm(new URL(from))) tag(new URL(from).pathname, e.viewTransition); });

if (home) {
  // Mark the tier on screen
  const links = [...document.querySelectorAll('.bar nav a')], on = new Set();
  const spy = new IntersectionObserver(es => {
    for (const e of es) e.isIntersecting ? on.add(e.target.id) : on.delete(e.target.id);
    for (const a of links) on.has(a.hash.slice(1)) ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
  }, { rootMargin: '-50% 0px -50%' });
  document.querySelectorAll('main>[id]').forEach(s => spy.observe(s));
  // Tabbing to a wiped-out S film scrolls to its frame
  const stage = $('.stage');
  stage.addEventListener('focusin', e => {
    const shot = e.target.closest('.shot');
    if (!shot || getComputedStyle(shot).position !== 'absolute' || !shot.matches(':focus-visible')) return;
    const at = parseFloat(shot.style.getPropertyValue('--b')) / 100;
    scrollTo({ top: stage.offsetTop + at * (stage.offsetHeight - innerHeight) + 2 });
  });
}
