// Only an explicit Listen click in the current Kyoto surface may borrow the host's player.
// The host owns recordings and arbitration. This mount owns only its own stop handle.
// Flow panels scroll inside the sky. Keep both the speaker and its response
// inside that panel's unfaded area without moving the document or taking focus.
function showVoiceResult(button, note) {
  const panel = button.closest('.is-flow #fractal-nodes');
  if (!panel || panel.scrollHeight <= panel.clientHeight) return;
  const edge = panel.getBoundingClientRect();
  const from = button.getBoundingClientRect();
  if (from.bottom <= edge.top || from.top >= edge.bottom) return;
  const message = note.getBoundingClientRect();
  const need = message.bottom - (edge.bottom - 22);
  const room = from.top - (edge.top + 16);
  if (need > 0 && room > 0) panel.scrollTop += Math.ceil(Math.min(need, room));
}

export function createSkyVoice({ wrap, say, paused, request }) {
  let current = null;

  function retire() {
    const old = current;
    current = null;
    if (!old) return;
    old.note?.remove();
    clearTimeout(old.timer);
    if (old.session && !old.session.ended) old.session.stop();
  }

  function listen(event, button, target) {
    const doc = wrap.ownerDocument;
    if (event?.isTrusted !== true || event.type !== 'click' || event.defaultPrevented ||
        !button?.isConnected || !wrap.contains(button) || !button.contains(event.target) ||
        !button.getClientRects().length || button.disabled || doc.hidden || paused() ||
        button.closest('[inert], [hidden], .is-hidden, [aria-hidden="true"]')) return;
    const stop = current?.button === button && current.session && !current.session.ended;
    retire();
    if (stop) return;
    const mine = current = { button, note: null, timer: 0, session: null };
    const feedback = (why = '') => {
      if (current !== mine || !button.isConnected) return;
      clearTimeout(mine.timer);
      mine.note?.remove();
      if (!why) return;
      const where = button.closest('.fw-centre-actions') || button.closest('#living-sentence-bar');
      if (!where) return;
      const note = mine.note = doc.createElement('span');
      note.className = 'sky-voice-note';
      note.dataset.japaneseLookup = 'off';
      note.dataset.earOwn = '';
      note.setAttribute('role', 'status');
      where.appendChild(note);
      note.textContent = why === 'reader'
        ? say('Article playback has priority.', '記事の朗読を優先しています。')
        : why === 'play'
        ? say('Couldn’t play the recording. Tap to retry.', '録音を再生できませんでした。もう一度お試しください。')
        : say('No recording saved on this device.', 'この端末に録音がありません。');
      showVoiceResult(button, note);
      mine.timer = setTimeout(() => { if (current === mine) note.remove(); }, 4400);
    };
    if (!target?.text || typeof request !== 'function') { feedback('missing'); return; }
    try {
      const session = request({ event, button, ...target, feedback });
      if (current !== mine) { if (session && !session.ended) session.stop(); return; }
      mine.session = session;
      if (!session && !mine.note) feedback('missing');
    } catch { feedback('play'); }
  }
  function holding(bar) {
    return Boolean(current && bar?.contains(current.button) &&
      ((current.session && !current.session.ended) || current.note?.isConnected));
  }
  return { listen, retire, holding };
}
