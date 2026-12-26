// The wall around the old main file (scripts/ci/old-file-wall.mjs), on planted changes.
import { describe, expect, it } from 'vitest';
import { compare, measure, say } from '../scripts/ci/old-file-wall.mjs';

const OLD = 'const a = 1;\nconst 言葉 = 2;\nconst c = 3;\n';

describe('the old main file may only get shorter', () => {
  it('counts lines with and without a last line break, and bytes, not characters', () => {
    expect(measure('')).toEqual({ lines: 0, bytes: 0 });
    expect(measure('a\nb\n')).toEqual({ lines: 2, bytes: 4 });
    expect(measure('a\nb')).toEqual({ lines: 2, bytes: 3 });
    expect(measure('言\n').bytes).toBe(4);
  });

  it('holds when nothing changes', () => {
    expect(compare(OLD, OLD)).toMatchObject({ lines: 0, bytes: 0, holds: true });
  });

  it('holds when a line goes', () => {
    expect(compare(OLD, OLD.replace('const a = 1;\n', ''))).toMatchObject({
      lines: -1,
      holds: true,
    });
  });

  it('falls when one line is added', () => {
    const result = compare(OLD, `${OLD}go();\n`);
    expect(result).toMatchObject({ lines: 1, holds: false });
    expect(say(result)).toContain('+1');
  });

  it('falls when a line is only made longer', () => {
    expect(compare(OLD, OLD.replace('= 3;', '= 3; go();'))).toMatchObject({
      lines: 0,
      holds: false,
    });
  });

  it('falls when lines are joined into fewer but the file is bigger', () => {
    expect(compare(OLD, OLD.replace(';\nconst c', '; go(); again(); const c'))).toMatchObject({
      lines: -1,
      holds: false,
    });
  });

  it('holds when a piece moves out and one call comes in', () => {
    const moved = OLD.replace('const a = 1;\nconst 言葉 = 2;\n', 'import "./a.mjs";\n');
    expect(compare(OLD, moved)).toMatchObject({ lines: -1, holds: true });
  });
});
