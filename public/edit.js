import { block } from '/type.js';
const form = document.querySelector('#film'), view = document.querySelector('#preview');
form.addEventListener('input', () => {
  const [bg, ink] = form.elements.pair.value.split(' ');
  view.style.cssText = `--bg:${bg};--ink:${ink}`;
  view.innerHTML = block(form.elements.title.value.trim() || 'Title', 2.04);
});
document.addEventListener('change', e => { if (e.target.matches('.rows select')) e.target.form.submit(); });

let held = null;
const clear = () => document.querySelectorAll('.over,.at').forEach(x => x.classList.remove('over', 'at'));
document.addEventListener('dragstart', e => { held = e.target.closest?.('li[data-id]'); if (held) e.dataTransfer.effectAllowed = 'move'; });
document.addEventListener('dragover', e => {
  const tier = e.target.closest?.('[data-tier]'); if (!held || !tier) return;
  e.preventDefault(); clear(); tier.classList.add('over'); e.target.closest('li[data-id]')?.classList.add('at');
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
