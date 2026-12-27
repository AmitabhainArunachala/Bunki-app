/* global Buffer */
// Museums photograph in wide colour profiles. A crop that loses the profile looks right and comes out dull, so a machine looks.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { profileOf } from './cut.mjs';

/** The profile a picture file carries, when a phone would read its numbers wrongly without it. '' when it is plain sRGB. */
export function wideProfile(file) {
  const bytes = readFileSync(file);
  let name = '';
  if (bytes[0] === 0xff && bytes[1] === 0xd8) name = profileOf(bytes);
  else if (bytes.toString('latin1', 8, 12) === 'WEBP') {
    const at = bytes.indexOf('ICCP', 12, 'latin1'); // a WebP keeps the same profile in a chunk of its own
    if (at > 0 && at < 64) name = profileOf(Buffer.concat([Buffer.from('ICC_PROFILE\0\x01\x01', 'latin1'), bytes.subarray(at + 8, at + 8 + bytes.readUInt32LE(at + 4))]));
  }
  return /^sRGB/iu.test(name) ? '' : name;
}

/** What is wrong with the colours of a card's pictures, as far as the museums' files here can show it. */
export function colourFaults(card) {
  const bad = [];
  const list = (folder) => (existsSync(join(card.dir, folder)) ? readdirSync(join(card.dir, folder)) : []).filter((f) => /\.(?:jpe?g|webp)$/iu.test(f));
  for (const f of list('raw')) {
    if (!(card.works ?? []).includes(f.replace(/\.\w+$/u, ''))) continue;
    const profile = wideProfile(join(card.dir, 'raw', f));
    if (profile) bad.push(`raw/${f} is still in ${profile}, so a crop of it comes out dull. studio fetch ${card.word} ${f.replace(/\.\w+$/u, '')} turns it into sRGB. Then cut it again.`);
  }
  for (const f of list('art')) {
    const profile = wideProfile(join(card.dir, 'art', f));
    if (profile) bad.push(`art/${f} carries ${profile}. Turn it into sRGB, the colours a phone page is drawn in.`);
  }
  return bad;
}
