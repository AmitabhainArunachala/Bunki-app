import { describe, expect, it } from 'vitest';
import type { Target } from '../../src/core/types';
import { wordId } from '../../src/words/adapters/identity';
import {
  admit,
  contrast,
  kanji,
  KINDS,
  names,
  part,
  pattern,
  patterns,
  pointOf,
  word,
} from '../../src/words/target';

const matsu = word(wordId({ seq: 9000001, spelling: '待つ', reading: 'まつ' }));
const motsu = word(wordId({ seq: 9000002, spelling: '持つ', reading: 'もつ' }));

describe('five kinds of thing to learn', () => {
  it('an invented learner: a pattern looked up, two words mixed up, a stroke left out, in one list', () => {
    const list: Target[] = [pattern('wake-ja-nai'), contrast(matsu, motsu, 'form'), kanji('端')];
    expect(list.map((target) => target.kind)).toEqual(['pattern', 'contrast', 'kanji']);
    expect(list.map((target) => target.id)).toEqual([
      'pattern:wake-ja-nai',
      'contrast:entry:9000001:待つ|まつ#s1~entry:9000002:持つ|もつ#s1',
      'kanji:端',
    ]);
  });

  it('the same contrast named from either side is one', () => {
    expect(contrast(matsu, motsu, 'form')).toEqual(contrast(motsu, matsu, 'form'));
    expect(() => contrast(matsu, matsu, 'form')).toThrow(/two different sides/u);
    expect(() => contrast(contrast(matsu, motsu, 'form'), matsu, 'use')).toThrow(
      /never a contrast/u,
    );
  });

  it('every grammar point resolves to a pattern, and back', () => {
    const points = [{ id: 'wake-ja-nai' }, { id: 'te-shimau' }, { id: 'ba-yokatta' }];
    expect(patterns(points).map(pointOf)).toEqual(points.map((point) => point.id));
  });

  it('a name nobody knows is refused at the door and kept as it came', () => {
    const known = names([matsu, kanji('端'), part('立'), pattern('wake-ja-nai')]);
    expect(admit('kanji:端', known)).toEqual({ ok: true, target: kanji('端') });
    const refused = admit('pattern:never-heard-of', known);
    expect(refused).toMatchObject({ ok: false, kept: 'pattern:never-heard-of' });
    expect(refused.ok ? '' : `${refused.why.en} ${refused.why.ja}`).toMatch(/Nobody.+登録/u);
  });

  it('refuses the bare spelling, two signs as one kanji, and a name given twice', () => {
    expect(() => word('今日')).toThrow(/not one meaning/u);
    expect(() => word('entry:1:今日|きょう')).toThrow(/not one meaning/u);
    expect(() => kanji('今日')).toThrow(/exactly one sign/u);
    expect(() => names([kanji('端'), kanji('端')])).toThrow(/given twice/u);
    expect(KINDS).toHaveLength(5);
  });

  it.todo(
    'step 1: all 220 grammar points of the app resolve, and back (corridor.js GRAMMARS, modules/worlds.mjs)',
  );
  it.todo('step 1: two points for one pattern get one name and a pointer');
  it.todo(
    'step 1: the first forty contrasts come from modules/lexical-relations.mjs, none made up by a program',
  );
  it.todo(
    'step 1: the type moves to packages/domain/src/identity/target.ts and index.ts hands it on',
  );
  it.todo(
    "step 1: a small table says which target each of today's cards asks for; the dates stay, byte for byte",
  );
  it.todo(
    'step 2: a lasting number for each meaning, because #s2 moves when a dictionary reorders its senses',
  );
});
