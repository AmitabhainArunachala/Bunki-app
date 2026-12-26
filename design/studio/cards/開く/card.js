/* global document */
// Touch the first doors and they slide right open. Open the second pair yourself. The last pair only rattles.
const by = (id) => document.getElementById(id);
by('doors').addEventListener('click', () => by('open').classList.toggle('wide'));
by('slide').addEventListener('click', () => by('tobira').classList.toggle('wide'));
const last = by('last');
last.addEventListener('click', () => { last.classList.remove('push'); void last.offsetWidth; last.classList.add('push'); });
