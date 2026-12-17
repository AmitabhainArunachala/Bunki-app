/** One hidden audio element for universal speech playback.
 *
 * The queue owns ordering; this module owns the single reusable <audio>
 * element so speed changes apply to the clip that is already playing.
 */

const LIVE_TYPE = 'audio/mpeg';
/** The media source this engine can feed an MP3 piece by piece, or null: iPhone Safari has only the managed one. */
function liveSource(win) {
  for (const Source of [win.MediaSource, win.ManagedMediaSource]) {
    try { if (typeof Source === 'function' && Source.isTypeSupported(LIVE_TYPE)) return Source; } catch { /* not this one */ }
  }
  return null;
}
/** A recording that is still arriving, as a source for the audio element. Its stream ends cleanly only when the whole
 * recording is known to be good, so the element can reach 'ended' only then. A stream that breaks is told to onFail
 * as an interruption ('network-failed'), never as a bad clip. */
function openLive(win, Source, stream, onFail) {
  const source = new Source(), url = win.URL.createObjectURL(source), reader = stream.getReader();
  let closed = false;
  const close = () => { if (closed) return; closed = true; reader.cancel().catch(() => {}); };
  const broken = error => {
    if (closed) return;
    close();
    onFail(error?.name === 'MediaError' ? error
      : Object.assign(new Error('network-failed'), {name: 'NetworkError', code: 'network-failed', interrupted: true}));
  };
  source.addEventListener('sourceopen', async () => {
    try {
      const buffer = source.addSourceBuffer(LIVE_TYPE);
      const settled = () => new Promise((resolve, reject) => {
        const done = event => {
          buffer.removeEventListener('updateend', done); buffer.removeEventListener('error', done);
          if (event.type === 'error') reject(Object.assign(new Error('audio-error'), {name: 'MediaError', mediaCode: 3}));
          else resolve();
        };
        buffer.addEventListener('updateend', done); buffer.addEventListener('error', done);
      });
      for (;;) {
        const {value, done} = await reader.read();
        if (closed || source.readyState !== 'open') return;
        if (done) { source.endOfStream(); return; }
        const appended = settled();
        buffer.appendBuffer(value);
        await appended;
        if (closed || source.readyState !== 'open') return;
      }
    } catch (error) { broken(error); }
  }, {once: true});
  return {url, close};
}

export function createAudioPlayer(document) {
  if (!document || typeof document.createElement !== 'function') {
    throw new TypeError('document is required');
  }
  const win = document.defaultView ?? globalThis;
  let audio = document.querySelector('audio[data-speak-audio]');
  if (!audio) {
    audio = document.createElement('audio');
    audio.setAttribute('data-speak-audio', '');
    audio.hidden = true;
    audio.preload = 'auto';
    document.body.append(audio);
  }

  let current = null;

  const cleanup = handle => {
    handle.live?.close();
    if (handle.url) {
      try { win.URL.revokeObjectURL(handle.url); } catch { /* already revoked */ }
      handle.url = null;
    }
  };

  const finish = (outcome, error) => {
    const handle = current;
    if (!handle) return;
    current = null;
    cleanup(handle);
    if (error) handle.reject(error);
    else handle.resolve(outcome);
  };

  audio.addEventListener('ended', () => finish('ended'));
  audio.addEventListener('error', () => finish('error', new Error('audio-error')));

  const LiveSource = liveSource(win);
  return {
    /** Whether this engine can start a recording that is still arriving: play({stream}) instead of play({bytes}). */
    live: LiveSource !== null,
    play({ bytes, contentType, stream = null } = {}, rate = 1) {
      if (stream ? !LiveSource : !(bytes instanceof Uint8Array)) {
        return Promise.reject(new TypeError('bytes must be a Uint8Array'));
      }
      if (current) finish('stopped');
      let url, live = null, handle = null;
      try {
        if (stream) {
          live = openLive(win, LiveSource, stream, error => { if (handle && current === handle) finish('error', error); });
          url = live.url;
          if (!win.MediaSource) audio.disableRemotePlayback = true;
        } else {
          url = win.URL.createObjectURL(new win.Blob([bytes], { type: contentType || 'audio/mpeg' }));
        }
      } catch (error) {
        return Promise.reject(error);
      }
      audio.preservesPitch = true;
      audio.defaultPlaybackRate = rate;
      audio.playbackRate = rate;
      audio.src = url;
      audio.defaultPlaybackRate = rate;
      audio.playbackRate = rate;
      return new Promise((resolve, reject) => {
        handle = { url, live, resolve, reject };
        current = handle;
        let pending;
        try {
          pending = audio.play();
        } catch (error) {
          if (current === handle) finish('error', error);
          return;
        }
        Promise.resolve(pending).catch(error => {
          if (current === handle) finish('error', error);
        });
      });
    },

    pause() {
      audio.pause();
    },

    resume() {
      try {
        Promise.resolve(audio.play()).catch(() => {});
      } catch { /* an ended clip cannot resume */ }
    },

    stop() {
      audio.pause();
      finish('stopped');
    },

    setRate(rate) {
      audio.preservesPitch = true;
      audio.defaultPlaybackRate = rate;
      audio.playbackRate = rate;
    },
  };
}
