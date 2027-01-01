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
  // Point at a title to see its still
  const look = index.querySelector('.look img'), show = a => { if (a?.dataset.still && look.src !== a.dataset.still) { look.src = a.dataset.still; look.hidden = false; } };
  for (const on of ['pointerover', 'focusin']) index.addEventListener(on, e => show(e.target.closest('a')));
  $('#find').addEventListener('click', () => show(index.querySelector('a[data-still]')));
}

// The bar is white over the opening still and black once it has gone
const first = $('.hero');
if (first) new IntersectionObserver(([e]) => document.body.classList.toggle('over', e.isIntersecting), { rootMargin: '-24px 0px -95%' }).observe(first);
