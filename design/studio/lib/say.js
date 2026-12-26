/* global SpeechSynthesisUtterance, clearTimeout, document, setTimeout, speechSynthesis, window */
// Tap a word to hear it, with the phone's own Japanese voice. The app swaps in its recordings.
{
  const synth = 'speechSynthesis' in window ? speechSynthesis : null;
  let timer;
  const say = (text, rate) => {
    if (!synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ja-JP';
    u.rate = Number(rate) || 0.85; // data-rate on the element changes it
    synth.speak(u);
  };
  document.querySelectorAll('[data-say]').forEach((el) => {
    const go = () => {
      say(el.dataset.say, el.dataset.rate);
      document.querySelectorAll('.on').forEach((x) => x.classList.remove('on'));
      if (el.tagName === 'BUTTON') return;
      el.classList.add('on');
      clearTimeout(timer);
      timer = setTimeout(() => el.classList.remove('on'), 2200);
    };
    el.addEventListener('click', go);
    if (el.tagName !== 'BUTTON')
      el.addEventListener('keydown', (key) => {
        if (key.key !== 'Enter' && key.key !== ' ') return;
        key.preventDefault();
        go();
      });
  });
}
