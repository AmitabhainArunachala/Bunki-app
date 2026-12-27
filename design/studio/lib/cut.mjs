/* global Buffer, Image, btoa, document */
// Picture work, done in the browser so it runs anywhere: crop, size, turn one brushed character red, lift ink off paper.
import { readFileSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';

export const dataUrl = (path) => `data:image/${{ '.png': 'png', '.webp': 'webp' }[extname(path).toLowerCase()] ?? 'jpeg'};base64,${readFileSync(path).toString('base64')}`;

/** The name of the colour profile a JPEG carries, such as "Adobe RGB (1998)", or '' for none. Museums photograph in wide profiles. */
export function profileOf(jpeg) {
  const at = jpeg.indexOf('ICC_PROFILE\0', 0, 'latin1');
  if (at < 0) return '';
  const icc = at + 14; // after the name, a part number and a count of parts
  for (let i = 0, n = Math.min(64, jpeg.readUInt32BE(icc + 128)); i < n; i++) {
    const tag = icc + 132 + 12 * i;
    if (jpeg.toString('latin1', tag, tag + 4) !== 'desc') continue;
    const d = icc + jpeg.readUInt32BE(tag + 4);
    if (jpeg.toString('latin1', d, d + 4) === 'desc') return jpeg.toString('latin1', d + 12, d + 11 + jpeg.readUInt32BE(d + 8)).trim();
    const text = d + jpeg.readUInt32BE(d + 24); // newer profiles write it in two bytes a letter, high byte first
    return jpeg.toString('latin1', text, text + jpeg.readUInt32BE(d + 20)).replaceAll('\0', '').trim();
  }
  return 'unnamed';
}

/**
 * Rewrites a museum's JPEG in sRGB, the colours a phone page is drawn in. A picture cropped without its profile comes out dull:
 * of the first cards, prints lost up to a third of their colour that way. Gives back the old profile's name, or '' if nothing was needed.
 */
export async function trueColour(browser, path) {
  const jpeg = readFileSync(path);
  const profile = jpeg[0] === 0xff && jpeg[1] === 0xd8 ? profileOf(jpeg) : '';
  if (!profile || /^sRGB/i.test(profile)) return '';
  const page = await browser.newPage();
  const data = await page.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    c.getContext('2d').drawImage(img, 0, 0);
    const blob = await new Promise((done) => c.toBlob(done, 'image/jpeg', 0.95));
    if (!blob) throw new Error('The picture is too large to convert here.');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let s = '';
    for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return btoa(s);
  }, dataUrl(path));
  await page.close();
  writeFileSync(path, Buffer.from(data, 'base64'));
  return profile;
}

/**
 * box: [x, y, w, h] in the source picture. width: pixels wide in the result (1170 is three per phone unit).
 * red: { box, dark, light, poly } turns the ink inside from black to vermilion and keeps its tone.
 * ink: { dark, light } returns only the ink, with paper made clear.
 */
export async function cut(browser, from, to, { box, width, quality = 0.84, red, ink } = {}) {
  const page = await browser.newPage();
  const src = dataUrl(from);
  const result = await page.evaluate(
    async ({ src, box, width, quality, red, ink }) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const [x, y, w, h] = box ?? [0, 0, img.width, img.height];
      if (x < 0 || y < 0 || x + w > img.width || y + h > img.height) throw new Error(`The box runs outside the picture, which is ${img.width} by ${img.height}.`);
      const full = document.createElement('canvas');
      full.width = w;
      full.height = h;
      const g = full.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, x, y, w, h, 0, 0, w, h);
      const grey = (d, i) => 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
      const ramp = (v, dark, light) => {
        const t = Math.min(1, Math.max(0, (light - v) / (light - dark)));
        return t * t * (3 - 2 * t);
      };
      if (red) {
        const [rx, ry, rw, rh] = red.box; // in the source picture
        const d = g.getImageData(rx - x, ry - y, rw, rh);
        const mask = document.createElement('canvas');
        mask.width = rw;
        mask.height = rh;
        const m = mask.getContext('2d');
        m.filter = 'blur(1px)';
        m.beginPath();
        (red.poly ?? [[0, 0], [rw, 0], [rw, rh], [0, rh]]).forEach(([a, b], i) => (i ? m.lineTo(a, b) : m.moveTo(a, b)));
        m.fill();
        const md = m.getImageData(0, 0, rw, rh).data;
        for (let i = 0; i < d.data.length; i += 4) {
          const v = grey(d.data, i);
          const a = ramp(v, red.dark, red.light) * (md[i + 3] / 255);
          const tone = 1.32 - 0.42 * Math.min(1.4, Math.max(0, (red.light - v) / (red.light - red.dark)));
          [176, 24, 8].forEach((c, k) => (d.data[i + k] = d.data[i + k] * (1 - a) + c * tone * a));
        }
        g.putImageData(d, rx - x, ry - y);
      }
      const k = (width ?? w) / w;
      const out = document.createElement('canvas');
      out.width = Math.round(w * k);
      out.height = Math.round(h * k);
      const o = out.getContext('2d', { willReadFrequently: true });
      o.imageSmoothingQuality = 'high';
      o.drawImage(full, 0, 0, out.width, out.height);
      if (ink) {
        const d = o.getImageData(0, 0, out.width, out.height);
        for (let i = 0; i < d.data.length; i += 4) {
          const v = grey(d.data, i);
          d.data[i + 3] = 255 * ramp(v, ink.dark, ink.light);
          for (let c = 0; c < 3; c++) d.data[i + c] = Math.min(d.data[i + c], ink.dark * 0.6);
        }
        o.putImageData(d, 0, 0);
      }
      const blob = await new Promise((done) => out.toBlob(done, 'image/webp', quality));
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let s = '';
      for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
      return { data: btoa(s), width: out.width, height: out.height, enlarged: k };
    },
    { src, box, width, quality, red, ink },
  );
  await page.close();
  writeFileSync(to, Buffer.from(result.data, 'base64'));
  return { ...result, data: undefined, bytes: Buffer.byteLength(result.data, 'base64') };
}

/** A rough opening: cut letters laid over a picture, the paper's grain left showing. x, y and width are in phone units, 390 to the picture's width. */
export async function lay(browser, from, to, letters) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
  await page.setContent(`<body style="margin:0;position:relative"><img style="display:block;width:390px" src="${dataUrl(from)}">${letters.map((l) => `<img style="position:absolute;mix-blend-mode:multiply;left:${l.x}px;top:${l.y}px;width:${l.width}px" src="${dataUrl(l.path)}">`).join('')}`);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  const height = await page.evaluate(() => Math.round(document.images[0].getBoundingClientRect().height));
  await page.screenshot({ path: to, type: 'jpeg', quality: 88, fullPage: true, clip: { x: 0, y: 0, width: 390, height } });
  await page.close();
}
