/* global Audio, Blob, URL, atob, clearTimeout, document, setTimeout, window */
// Tap a word to hear it, in the card's own recorded voice. A line with no recording stays silent.
{
  const voice = window.VOICE ?? {};
  const ready = {};
  const player = new Audio();
  let timer;
  const say = (text, rate) => {
    if (!voice[text]) return;
    ready[text] ??= URL.createObjectURL(new Blob([Uint8Array.from(atob(voice[text]), (c) => c.charCodeAt(0))], { type: 'audio/mpeg' }));
    player.pause();
    player.title = text;
    player.src = ready[text];
    player.playbackRate = Number(rate) || 1; // data-rate on the element changes it
    player.play()?.catch(() => {});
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
