/** The colours a voice control takes (modules/voice-tone.mjs): from the ground it stands on and the look's own reds, to the
 * floors, and written only where they differ. Moved from tools/ear.test.mjs when the 耳 went (2026-12-22). */
import { describe, expect, it } from 'vitest';

import {
  FLOOR,
  applyTone,
  chooseTone,
  contrast,
  luminance,
  plateOf,
  rgbaOf,
  toneFor,
  toneVars,
} from '../prototypes/corridor/modules/voice-tone.mjs';

describe('the choice of colours (chooseTone): from what is there, the look’s own reds, to the floors', () => {
  const hex = (h) => [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16),
    1,
  ];
  const pass = (t) => ({
    rest: contrast(t.restInk, t.plate),
    armed: contrast(t.red, t.plate),
    seal: contrast(t.seal, t.ground),
    sealInk: contrast(t.sealInk, t.seal),
    wait: contrast(t.waitInk, t.plate),
    why: contrast(t.whyInk, t.plate),
  });
  it('yoru under the print look: the bar is pale khaki and its own red is a deep one; the look’s coral never wins there', () => {
    // what the browser reported on the merged head (2026-11-12): the bar, the gate's ink, the bar's and the page's reds
    const bar = [171, 150, 106, 1];
    const t = chooseTone({
      ground: bar,
      plate: bar,
      ink: hex('#121c36'),
      reds: [hex('#450a05'), hex('#ef8079'), hex('#a02a1e'), hex('#ef8079')],
      papers: [hex('#1d2645'), hex('#f4ecd9'), hex('#131a30')],
    });
    const r = pass(t);
    expect(r.rest).toBeGreaterThanOrEqual(FLOOR.rest);
    expect(r.armed).toBeGreaterThanOrEqual(FLOOR.active);
    expect(r.seal).toBeGreaterThanOrEqual(FLOOR.plate);
    expect(r.sealInk).toBeGreaterThanOrEqual(FLOOR.active);
    expect(r.wait).toBeGreaterThanOrEqual(FLOOR.rest);
    expect(r.why).toBeGreaterThanOrEqual(FLOOR.text);
    expect(t.red).toEqual(hex('#450a05'));
  });
  it('a night card on a dark ground takes the light red with a dark glyph; a pale card the deep red with a paper glyph', () => {
    const navy = hex('#262e4b');
    const dark = chooseTone({
      ground: navy,
      plate: navy,
      ink: hex('#bebab0'),
      reds: [hex('#a02a1e'), hex('#ef8079')],
      papers: [hex('#1d2645'), hex('#f4ecd9')],
    });
    expect(dark.seal).toEqual(hex('#ef8079'));
    expect(contrast(dark.sealInk, dark.seal)).toBeGreaterThanOrEqual(FLOOR.active);
    const paper = hex('#f7f3e6');
    const pale = chooseTone({
      ground: paper,
      plate: paper,
      ink: hex('#4a453a'),
      reds: [hex('#a02a1e'), hex('#ef8079')],
      papers: [hex('#1d2645'), hex('#f4ecd9')],
    });
    expect(pale.seal).toEqual(hex('#a02a1e'));
    expect(luminance(pale.sealInk)).toBeGreaterThan(luminance(pale.seal));
    expect(contrast(pale.sealInk, pale.seal)).toBeGreaterThanOrEqual(FLOOR.active);
  });
  it('a rest ink that would sink under 3:1 is lifted to the look’s nearest ink; one that holds is kept', () => {
    const paper = hex('#f7f3e6');
    const faint = chooseTone({
      ground: paper,
      plate: paper,
      ink: hex('#e2bd6c'),
      reds: [hex('#a02a1e')],
      papers: [hex('#f4ecd9'), hex('#1d2645')],
    });
    expect(contrast(faint.restInk, paper)).toBeGreaterThanOrEqual(FLOOR.rest);
    const held = chooseTone({
      ground: paper,
      plate: paper,
      ink: hex('#4a453a'),
      reds: [hex('#a02a1e')],
      papers: [],
    });
    expect(held.restInk.slice(0, 3)).toEqual(hex('#4a453a').slice(0, 3));
  });
  it('colours as browsers compute them are read (rgb, rgba, hex)', () => {
    expect(rgbaOf('rgb(1, 2, 3)')).toEqual([1, 2, 3, 1]);
    expect(rgbaOf('rgba(1, 2, 3, 0.5)')).toEqual([1, 2, 3, 0.5]);
    expect(rgbaOf('rgb(1 2 3 / 50%)')).toEqual([1, 2, 3, 0.5]);
    expect(rgbaOf('#ef8079')).toEqual([239, 128, 121, 1]);
    expect(rgbaOf('transparent')).toEqual([0, 0, 0, 0]);
  });
  it('a control’s plate is read wherever it draws it, what is painted on top first: ::after, ::before, its own box', () => {
    // the first screen's gate draws its plate with ::after (a paper fill and a hairline); a bar's gate only a hairline
    const none = {
      backgroundColor: 'rgba(0, 0, 0, 0)',
      borderTopWidth: '0px',
      borderTopColor: 'rgb(0, 0, 0)',
    };
    const sky = {
      backgroundColor: 'rgba(246, 241, 230, 0.7)',
      borderTopWidth: '0.5px',
      borderTopColor: 'rgba(35, 48, 63, 0.46)',
    };
    expect(plateOf([sky, null, none])).toEqual({
      fill: 'rgba(246, 241, 230, 0.7)',
      line: 'rgba(35, 48, 63, 0.46)',
    });
    const hairline = { ...none, borderTopWidth: '0.5px', borderTopColor: 'rgba(52, 53, 55, 0.46)' };
    expect(plateOf([hairline, null, none])).toEqual({
      fill: 'transparent',
      line: 'rgba(52, 53, 55, 0.46)',
    });
    const before = { ...none, backgroundColor: 'rgb(1, 2, 3)' };
    const own = { ...none, backgroundColor: 'rgb(9, 9, 9)' };
    expect(plateOf([null, before, own]).fill).toBe('rgb(1, 2, 3)');
    expect(plateOf([sky, before, own]).fill).toBe('rgba(246, 241, 230, 0.7)');
    expect(plateOf([null, null, own])).toEqual({ fill: 'rgb(9, 9, 9)', line: null });
  });
  it('a tone applied again with nothing changed writes nothing (F2: no write wakes the page’s rescan)', () => {
    const props = new Map();
    let writes = 0;
    const target = {
      style: {
        getPropertyValue: (name) => props.get(name) ?? '',
        setProperty: (name, value) => {
          writes += 1;
          props.set(name, value);
        },
      },
    };
    const paper = hex('#f7f3e6');
    const t = {
      ...chooseTone({ ground: paper, plate: paper, ink: hex('#4a453a'), reds: [hex('#a02a1e')] }),
      fill: 'transparent',
      line: null,
    };
    applyTone(target, t);
    const first = writes;
    expect(first).toBeGreaterThan(0);
    applyTone(target, t);
    expect(writes).toBe(first);
  });
});

describe('a control where it stands (toneFor)', () => {
  // a small page: each element has a parent, a computed style and nothing else
  const page = () => {
    const styles = new Map();
    const view = {
      innerWidth: 390,
      innerHeight: 844,
      getComputedStyle: (el) => ({
        backgroundColor: 'rgba(0, 0, 0, 0)',
        borderTopWidth: '0px',
        borderTopColor: 'rgb(0, 0, 0)',
        color: 'rgb(0, 0, 0)',
        getPropertyValue: (name) => styles.get(el)?.[name] ?? '',
        ...styles.get(el),
      }),
    };
    const doc = { defaultView: view, elementsFromPoint: () => under };
    let under = [];
    const make = (style, parentElement = null, ground = '') => {
      const el = {
        ownerDocument: doc,
        parentElement,
        style: { getPropertyValue: (name) => (name === '--voice-ground' ? ground : '') },
        contains: (other) => other === el,
        getBoundingClientRect: () => ({ left: 10, top: 10, width: 44, height: 44 }),
      };
      styles.set(el, style);
      return el;
    };
    doc.documentElement = make({ '--red': '#a02a1e', '--ink': '#1d2645', '--ground-0': '#f4ecd9' });
    return { doc, make, stand: (...els) => (under = els) };
  };
  it('reads what lies behind it, and the seal meets its floors there', () => {
    const { doc, make, stand } = page();
    const card = make({ backgroundColor: 'rgb(247, 243, 230)' }, doc.documentElement);
    const control = make({ color: 'rgb(74, 69, 58)' }, card);
    stand(control, card, doc.documentElement);
    const t = toneFor(control);
    expect(t.ground).toEqual([247, 243, 230, 1]);
    expect(contrast(t.seal, t.ground)).toBeGreaterThanOrEqual(FLOOR.plate);
    expect(contrast(t.sealInk, t.seal)).toBeGreaterThanOrEqual(FLOOR.active);
    expect(Object.keys(toneVars(t))).toEqual(
      expect.arrayContaining(['--vt-seal', '--vt-seal-ink', '--vt-wait']),
    );
  });
  it('a surface that draws its own ground (the sky) says what it is', () => {
    const { doc, make, stand } = page();
    const sky = make({}, doc.documentElement, '#0b1030');
    const control = make({ color: 'rgb(230, 230, 230)' }, sky);
    stand(control, sky, doc.documentElement);
    expect(toneFor(control).ground).toEqual([11, 16, 48, 1]);
  });
});
