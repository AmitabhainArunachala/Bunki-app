/** Install before app startup. A press primes the shared player with exactly 50 ms
 * of silence. A different header, duration, payload or player must count as media. */
export function installPrimerProbe() {
  window.__isPlaybackPrimer = (element, src) => {
    if (!element?.matches?.('audio[data-speak-audio]') || !src?.startsWith('data:audio/wav;base64,')) return false;
    let bytes;
    try { bytes = atob(src.slice(src.indexOf(',') + 1)); } catch { return false; }
    if (bytes.length !== 844 || bytes.slice(0, 4) !== 'RIFF' || bytes.slice(8, 16) !== 'WAVEfmt ' ||
        bytes.slice(36, 40) !== 'data') return false;
    const view = new DataView(Uint8Array.from(bytes, ch => ch.charCodeAt(0)).buffer);
    // RIFF length, fmt length, PCM, mono, 8 kHz, 16-bit samples, 400 samples of zero.
    return view.getUint32(4, true) === 836 && view.getUint32(16, true) === 16 &&
      view.getUint16(20, true) === 1 && view.getUint16(22, true) === 1 &&
      view.getUint32(24, true) === 8000 && view.getUint32(28, true) === 16000 &&
      view.getUint16(32, true) === 2 && view.getUint16(34, true) === 16 &&
      view.getUint32(40, true) === 800 && new Uint8Array(view.buffer, 44).every(sample => sample === 0);
  };
}
