/* global document */
// Three pictures can be turned the other way round and back.
for (const b of document.querySelectorAll('[data-turn]')) {
  b.setAttribute('aria-pressed', 'false');
  b.addEventListener('click', () => b.setAttribute('aria-pressed', String(document.getElementById(b.dataset.turn).classList.toggle('over'))));
}
