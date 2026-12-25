/** Rules first: every known mistake is an example with the right answer beside it, and the rules run against all of them. */
import type { DeskLine, Rule, RuleSays, Says, Slip } from './types';

const verdict = (shown: string, right: string): Says =>
  shown === right ? { says: 'right' } : { says: 'wrong', right };

const KIN: Record<string, string> = { 父: 'とう', 母: 'かあ', 兄: 'にい', 姉: 'ねえ' };
const WEEKDAY: Record<string, string> = {
  月: 'げつ',
  火: 'か',
  水: 'すい',
  木: 'もく',
  金: 'きん',
  土: 'ど',
  日: 'にち',
};

export const kinBeforeSan: Rule = {
  id: 'kin-before-san',
  what: {
    en: 'father, mother, brother and sister before さん and ちゃん',
    ja: '「さん」「ちゃん」の前の父・母・兄・姉',
  },
  judge(line) {
    const m = /^(お?)([父母兄姉])(さん|ちゃん)$/.exec(line.written);
    if (!m) return null;
    return verdict(line.shown, `${m[1] ?? ''}${KIN[m[2] ?? ''] ?? ''}${m[3] ?? ''}`);
  },
};

export const weekdayInBrackets: Rule = {
  id: 'weekday-in-brackets',
  what: { en: 'a weekday in brackets', ja: 'かっこの中の曜日' },
  judge(line) {
    const m = /^[（(]([月火水木金土日])[）)]$/.exec(line.written);
    return m ? verdict(line.shown, WEEKDAY[m[1] ?? ''] ?? '') : null;
  },
};

export const personAfterCountry: Rule = {
  id: 'person-after-country',
  what: { en: '人 after a country reads じん', ja: '国名のあとの「人」は「じん」' },
  judge(line) {
    if (!/国人$/.test(line.written)) return null;
    if (line.shown.endsWith('じん')) return { says: 'right' };
    return line.shown.endsWith('にん')
      ? { says: 'wrong', right: `${line.shown.slice(0, -2)}じん` }
      : null;
  },
};

export const peopleCount: Rule = {
  id: 'people-count',
  what: { en: 'one person, two people', ja: '一人・二人' },
  judge(line) {
    if (/^[1１一]人$/.test(line.written)) return verdict(line.shown, 'ひとり');
    return /^[2２二]人$/.test(line.written) ? verdict(line.shown, 'ふたり') : null;
  },
};

/** The examples themselves as a rule: the wrong reading of a known slip is wrong, its right one is right,
 *  and a third reading of the same writing is unsure. */
export function byExample(slips: readonly Slip[]): Rule {
  const known = new Map<string, Slip[]>();
  for (const slip of slips) known.set(slip.written, [...(known.get(slip.written) ?? []), slip]);
  return {
    id: 'by-example',
    what: { en: 'a mistake we have seen before', ja: '以前に見つかった誤り' },
    judge(line) {
      const hits = known.get(line.written);
      if (!hits) return null;
      if (hits.some((s) => s.right === line.shown || s.alsoRight?.includes(line.shown)))
        return { says: 'right' };
      const slip = hits.find((s) => s.shown === line.shown);
      return slip
        ? { says: 'wrong', right: slip.right }
        : { says: 'unsure', why: 'a known writing with a reading we have not seen' };
    },
  };
}

export function deskRules(slips: readonly Slip[]): Rule[] {
  return [kinBeforeSan, weekdayInBrackets, personAfterCountry, peopleCount, byExample(slips)];
}

/** The first rule that speaks decides. Names and old Japanese are a person's to decide. */
export function judge(rules: readonly Rule[], line: DeskLine): RuleSays & { rule?: string } {
  if (line.kind === 'name' || line.kind === 'classical')
    return { says: 'unsure', why: 'names and old Japanese are decided by a person' };
  for (const rule of rules) {
    const says = rule.judge(line);
    if (says) return { ...says, rule: rule.id };
  }
  return { says: 'silent' };
}

export interface RuleFailure {
  slip: string;
  expected: string;
  got: string;
}

/** Run the rules against every example: the slip as shown must be caught with the right answer, by the rule the
 *  example names, and the right answer must pass. An empty list means the rules hold. */
export function proveRules(rules: readonly Rule[], slips: readonly Slip[]): RuleFailure[] {
  const failures: RuleFailure[] = [];
  const line = (slip: Slip, shown: string): DeskLine => ({
    id: slip.id,
    written: slip.written,
    shown,
    queue: 'rest',
  });
  for (const slip of slips) {
    const wrong = judge(rules, line(slip, slip.shown));
    if (wrong.says !== 'wrong' || wrong.right !== slip.right || wrong.rule !== slip.rule) {
      failures.push({
        slip: slip.id,
        expected: `wrong, right ${slip.right}, by ${slip.rule}`,
        got: JSON.stringify(wrong),
      });
    }
    const right = judge(rules, line(slip, slip.right));
    if (right.says !== 'right')
      failures.push({
        slip: slip.id,
        expected: `right for ${slip.right}`,
        got: JSON.stringify(right),
      });
  }
  return failures;
}
