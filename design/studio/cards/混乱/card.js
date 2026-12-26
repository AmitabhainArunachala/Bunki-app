/* global document */
// The sheet can be turned round. Somebody is upside down either way.
const b = document.getElementById('turn');
b.addEventListener('click', () => b.setAttribute('aria-pressed', String(document.getElementById('sheet').classList.toggle('over'))));
