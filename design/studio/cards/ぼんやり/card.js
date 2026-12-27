/* global document */
// A touch brings the word back into focus, and the haze takes it again.
const clear = document.getElementById('clear');
document.querySelector('#open .hit').addEventListener('click', () => clear.classList.toggle('again'));
