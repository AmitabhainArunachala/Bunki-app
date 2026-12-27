// Touch the brushed word and it leans once more.
const word = document.querySelector('#word');
word.addEventListener('click', () => {
  word.classList.remove('again');
  requestAnimationFrame(() => word.classList.add('again'));
});
