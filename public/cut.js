// Runs before the page's first frame, so it can take part in the move from one page to the next
// The loader plays on a visit or a reload, not when coming back from a film
const root = document.documentElement, how = performance.getEntriesByType('navigation')[0]?.type;
if (location.pathname === '/' && !location.hash && !matchMedia('(prefers-reduced-motion:reduce)').matches && (how === 'reload' || how !== 'back_forward' && !document.referrer.startsWith(location.origin))) {
  root.classList.add('boot'); history.scrollRestoration = 'manual';
  setTimeout(() => { if (!document.body.classList.contains('three')) root.classList.remove('boot'); }, 6000); // the scene never came: show the plain list
}

// The clicked still becomes the film's page, and back again
const isFilm = u => u?.pathname.startsWith('/film/');
const tag = (path, transition) => {
  const seen = [...document.querySelectorAll(`.shot[href="${path}"] .pic,.tile[href="${path}"] .pic`)]
    .find(e => { const b = e.getBoundingClientRect(); return b.bottom > 0 && b.top < innerHeight && e.checkVisibility(); });
  if (!seen) return;
  seen.style.viewTransitionName = 'film';
  // The next page shows this same image until its larger one arrives
  try { sessionStorage.setItem('still', seen.querySelector('img')?.currentSrc ?? ''); } catch { /* storage is off */ }
  const done = () => { seen.style.viewTransitionName = ''; };
  transition.finished.then(done, done);
};
const home = () => document.body.classList.contains('home');
addEventListener('pageswap', e => { const to = e.activation?.entry?.url; if (home() && e.viewTransition && to && isFilm(new URL(to))) tag(new URL(to).pathname, e.viewTransition); });
// A skipped transition (say, a hidden tab) rejects; the page itself is fine
const quiet = t => { for (const p of ['ready', 'finished', 'updateCallbackDone']) t?.[p].catch(() => {}); };
addEventListener('pageswap', e => quiet(e.viewTransition));
addEventListener('pagereveal', e => {
  if (!e.viewTransition) return;
  quiet(e.viewTransition);
  const hero = document.querySelector('.hero .pic');
  try { const src = sessionStorage.getItem('still'); if (hero && src) hero.style.backgroundImage = `url("${src}")`; } catch { /* storage is off */ }
  document.documentElement.classList.add('cut');
});
addEventListener('pagereveal', e => { const from = globalThis.navigation?.activation?.from?.url; if (home() && e.viewTransition && from && isFilm(new URL(from))) tag(new URL(from).pathname, e.viewTransition); });

// Coming in from a still, or from the film before this one
addEventListener('pageswap', e => { const to = e.activation?.entry?.url; if (!home() && e.viewTransition && to) { const next = document.querySelector('.next'); if (next && new URL(to).pathname === next.pathname) { document.querySelector('.hero .pic').style.viewTransitionName = 'none'; tag(next.pathname, e.viewTransition); } } });
