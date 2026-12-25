import { describe, expect, it } from 'vitest';
import type { Question } from '../../src/host/types';
import { createStudyRoom, studyManifest } from '../../src/rooms/study/index';
import { standInHost } from '../checks/host';
import { sheet } from '../checks/page';

const card = (n: number): Question => ({
  id: `q${n}`,
  on: { kind: 'word', id: `entry:word${n}#s1` },
  ability: 'read',
  prompt: `prompt-${n}@1`,
});

function pileOf(count: number) {
  let n = 0;
  return async () => (n < count ? card(++n) : null);
}

describe('the study room', () => {
  it('says what it replaces', () => {
    expect(studyManifest.replaces).toEqual(['prototypes/corridor/modules/study-host.mjs']);
  });

  it('asks every card through the host, in order, and uses no other call but leave', async () => {
    const { host, calls, asked, left } = standInHost();
    const { at, root } = sheet();
    const room = createStudyRoom({ next: pileOf(3) });
    await room.enter(host, at);
    await room.idle();
    expect(asked.map((q) => q.id)).toEqual(['q1', 'q2', 'q3']);
    expect(root.textContent).toContain('That is all for now.');
    expect(root.textContent).toContain('ここまでです。');
    root.one('BUTTON').click();
    expect(left).toEqual([{ room: 'study', scroll: 0, phase: 'reading' }]);
    expect(calls).toEqual(['ask', 'ask', 'ask', 'leave']);
  });

  it('shows what came back in both languages, and no date', async () => {
    let let1: () => void = () => {};
    const gate = new Promise<void>((go) => (let1 = go));
    let asked = 0;
    const { host } = standInHost({
      async ask() {
        asked += 1;
        if (asked === 2) await gate;
        return { attempt: 'a', outcome: 'mic-dead', help: [] };
      },
    });
    const { at, root } = sheet();
    const room = createStudyRoom({ next: pileOf(2) });
    await room.enter(host, at);
    await new Promise((r) => setTimeout(r, 0));
    expect(root.textContent).toContain('The microphone gave nothing.');
    expect(root.textContent).toContain('マイクが音を拾えませんでした。');
    expect(root.textContent).not.toMatch(/\d/);
    let1();
    await room.idle();
  });

  it('broken on purpose: a host that cannot ask is said out loud, and no grade is made up', async () => {
    const { host, calls } = standInHost({
      ask: () => Promise.reject(new Error('the part that asks is gone')),
    });
    const { at, root } = sheet();
    const room = createStudyRoom({ next: pileOf(3) });
    await room.enter(host, at);
    await room.idle();
    expect(calls).toEqual(['ask']);
    expect(root.textContent).toContain('Nothing was counted.');
    expect(root.textContent).toContain('何も記録されていません。');
  });

  it('left in the middle, it hands back the card in hand and asks no more', async () => {
    let answer: () => void = () => {};
    const { host, calls } = standInHost({
      ask: () =>
        new Promise((done) => (answer = () => done({ attempt: 'a', outcome: 'answer', help: [] }))),
    });
    const { at } = sheet();
    const room = createStudyRoom({ next: pileOf(3) });
    await room.enter(host, at);
    await new Promise((r) => setTimeout(r, 0));
    expect(room.exit()).toEqual({ room: 'study', scroll: 0, phase: 'reading', focus: 'q1' });
    answer();
    await room.idle();
    expect(calls).toEqual(['ask']);
  });

  it('while the first card is on its way it says so, and a visit that was left asks nothing', async () => {
    const come: ((question: Question | null) => void)[] = [];
    const { host, asked } = standInHost();
    const { at, root } = sheet();
    const room = createStudyRoom({ next: () => new Promise((done) => come.push(done)) });
    await room.enter(host, at);
    expect(root.textContent).toContain('One moment.');
    expect(root.textContent).toContain('少しお待ちください。');
    room.exit();
    await room.enter(host, at);
    come[0]?.(card(1));
    await new Promise((r) => setTimeout(r, 0));
    expect(asked).toEqual([]);
    come[1]?.(card(2));
    await new Promise((r) => setTimeout(r, 0));
    expect(asked.map((q) => q.id)).toEqual(['q2']);
  });

  it.todo(
    'step 2: a half-finished answer travels in the return as one attempt and reopens halfway',
  );
  it.todo(
    'step 2: the next card lies painted before the grade is pressed, 0.1 s on a four-year-old phone',
  );
  it.todo('step 2: an answer given without a network is asked again by nobody and counted once');
});
