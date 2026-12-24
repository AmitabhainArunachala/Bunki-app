// Eight hands, one character: whichever you touch becomes the red one, and it is still the same word.
/* global document */
const all = [...document.querySelectorAll('.m')];
for (const one of all) one.addEventListener('click', () => all.forEach((m) => m.classList.toggle('red', m === one)));
