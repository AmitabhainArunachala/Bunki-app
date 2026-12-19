/**
 * Test support for the voice route: a real MP3 that says nothing, and a stand-in for fal that hands
 * it back. Checks never reach the provider and never read a key (VOICE.NOPAIR brief: "Never call the
 * paid provider from tests; stub it").
 */

/** A real MPEG-1 Layer III file of silence, about `ms` long: 32 kbps, 44.1 kHz, mono frames of
 * 104 bytes whose side information is all zero (no coded samples), so a browser decodes and plays it
 * and its clock moves. Starts with an ID3v2 tag so sniffers name it audio/mpeg. */
export function silentMp3(ms = 1500) {
  const FRAME = 104;
  const frames = Math.max(1, Math.ceil(ms / (1152 / 44.1)));
  const id3 = Uint8Array.from([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0]);
  const out = new Uint8Array(id3.length + frames * FRAME);
  out.set(id3, 0);
  for (let i = 0; i < frames; i += 1) out.set([0xff, 0xfb, 0x10, 0xc4], id3.length + i * FRAME);
  return out;
}

/** fal stood in for: every new clip is `silentMp3()`; `calls` lists the texts asked for. */
export function stubSynthesize({ fail = null } = {}) {
  const calls = [];
  const synthesize = async (text, { key } = {}) => {
    calls.push({ text, keyGiven: typeof key === 'string' && key.length > 0 });
    if (fail) throw Object.assign(new Error('stub provider refused'), { billed: fail.billed });
    return { bytes: silentMp3(), contentType: 'audio/mpeg' };
  };
  return { synthesize, calls };
}
