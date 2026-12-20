// One tap, one sentence spoken, by the preview's own voice endpoints on this origin (voice/voice-endpoints.mjs).
// The page pairs itself once (POST /v1/pair/redeem-speak, as the preview's own pair.js does), keeps the token in
// memory only, and asks POST /v1/audio/speak for the clip (audio/mpeg). A clip heard once is kept for this visit,
// so a second tap costs nothing and starts at once. Nothing here speaks by itself: speak() is called from a tap.
//   BunkiVoice.speak('学校に行く。', function (state) { ... })   state: loading | playing | idle | error
//   ?mute=1 on the page plays every clip silently (for checks).
(function () {
  'use strict';
  var MODEL = 'elevenlabs/tts/eleven-v4', VOICE = 'EGPLqH9Wz2tNLu58EJVR';
  var muted = /[?&]mute=1\b/.test(location.search);
  var token = '', pairing = null, clips = new Map(), audio = null, turn = 0, tell = null;
  function code() {
    var a = new Uint8Array(6); crypto.getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('').toUpperCase();
  }
  function pair() {
    if (token) return Promise.resolve(token);
    if (!pairing) {
      pairing = fetch('/v1/pair/redeem-speak', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code: code(), learner: 'bunki-preview' }) })
        .then(function (r) { if (!r.ok) throw new Error('pair ' + r.status); return r.json(); })
        .then(function (j) { if (!j || !j.token) throw new Error('pair'); token = j.token; return token; })
        .finally(function () { pairing = null; });
    }
    return pairing;
  }
  function clip(text) {
    if (clips.has(text)) return clips.get(text);
    var p = pair().then(function (tok) {
      return fetch('/v1/audio/speak', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok },
        body: JSON.stringify({ profile: { providerRoute: 'fal', model: MODEL, voice: VOICE, settings: { language_code: 'ja' } }, segments: [{ text: text, language: 'ja' }] }) });
    }).then(function (r) {
      if (!r.ok) throw new Error('speak ' + r.status);
      return r.blob();
    }).then(function (b) { return URL.createObjectURL(b); });
    clips.set(text, p);
    p.catch(function () { clips.delete(text); });
    return p;
  }
  function stop() {
    turn++;
    if (audio) { try { audio.pause(); } catch (_) {} audio = null; }
    if (tell) { var t = tell; tell = null; t('idle'); }
  }
  function speak(text, onstate) {
    stop();
    var mine = ++turn, say = function (s) { if (mine === turn && onstate) onstate(s); };
    tell = onstate || null;
    say('loading');
    return clip(text).then(function (url) {
      if (mine !== turn) return;
      audio = new Audio(url); audio.muted = muted; if (muted) audio.volume = 0;
      audio.onended = function () { if (mine === turn) { tell = null; say('idle'); } };
      say('playing');
      return audio.play();
    }).catch(function (e) { if (mine === turn) { tell = null; say('error'); } window.__voiceError = String(e && e.message || e); });
  }
  window.BunkiVoice = { speak: speak, stop: stop, muted: muted };
})();
