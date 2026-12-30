"""join.py: settles the clashes that every waiting kanji branch has with `next`, where both sides stay.

Run it inside a checkout in which `git merge` has stopped. It knows these and leaves every other clash alone:
  corridor.js and the modules       lines of names (import, export): the names of both sides, less what either has taken out
  whats-new.mjs                     the rows of both sides, those of the checkout first
  framework-receipt.test.mjs        both sides' lines; the number of unit test files is counted in the tree
  saved-answer-source.test.mjs      both sides' lines, and the number that holds the files both have added
It prints what it did. Nothing is committed.
"""
import re, subprocess, sys

def git(*args):
    return subprocess.run(['git', *args], capture_output=True, text=True, check=True).stdout

HUNK = re.compile(r'^<<<<<<< [^\n]*\n(.*?)^\|\|\|\|\|\|\| [^\n]*\n(.*?)^=======\n(.*?)^>>>>>>> [^\n]*\n', re.S | re.M)
NAMES = re.compile(r"^(import|export) \{(.*)\}(?: from '([^']+)')?;(.*)$")

def names_of_both(ours, base, theirs):
    """The names of both sides, module by module, in the order of the checkout; None when a line is neither import nor export."""
    def read(side):
        out = {}
        for line in side.splitlines():
            m = NAMES.match(line)
            if not m: return None
            out[m[1], m[3]] = ([name.strip() for name in m[2].split(',') if name.strip()], m[4])
        return out
    a, b, c = read(ours), read(base), read(theirs)
    if a is None or b is None or c is None: return None
    lines = []
    for what in [*a, *[one for one in c if one not in a]]:
        mine, was, other = (side.get(what, ([], ''))[0] for side in (a, b, c))
        gone = {n for n in was if n not in mine or n not in other}
        names = [n for n in mine if n not in gone] + [n for n in other if n not in mine and n not in gone]
        origin = f" from '{what[1]}'" if what[1] else ''
        if names: lines.append(f"{what[0]} {{ {', '.join(names)} }}{origin};{(a.get(what) or c.get(what))[1]}")
    return '\n'.join(lines) + '\n'

def settle(path, text):
    done = []
    def one(m):
        ours, base, theirs = m[1], m[2], m[3]
        both = names_of_both(ours, base, theirs) if path.startswith('prototypes/corridor/') else None
        if both is not None: pass
        elif path.endswith('whats-new.mjs'):
            if "id: '" not in ours: both = theirs
            elif "id: '" not in theirs: both = ours
            else: both = ours + ('' if ours.rstrip().endswith('},') else '  },\n  {\n') + theirs
        elif path.endswith('framework-receipt.test.mjs'):
            both = ours if re.search(r'vitest: \[', ours) else ours + ''.join(l for l in theirs.splitlines(True) if l not in ours)
        elif path.endswith('saved-answer-source.test.mjs'):
            # every side counts the files corridor.js reads: both have added to the same number
            count = [int(n[1]) if (n := re.search(r'length, (\d+)\)', side)) else None for side in (ours, base, theirs)]
            if None in count: return m[0]
            more = count[0] - count[1]
            notes = [re.sub(r'// (\d+) since', lambda n: f'// {int(n[1]) + more} since', l) for l in theirs.splitlines(True) if l.strip().startswith('//') and l.split(' since ')[-1] not in ours]
            mine = [l for l in ours.splitlines(True) if l.strip().startswith('//')]
            row = next(l for l in ours.splitlines(True) if 'length, ' in l)
            both = ''.join(mine + notes) + row.replace(f'length, {count[0]})', f'length, {count[0] + count[2] - count[1]})')
        else: return m[0]
        done.append(1)
        return both
    return HUNK.sub(one, text), len(done)

clashing = git('diff', '--name-only', '--diff-filter=U').split()
left = []
for path in clashing:
    git('checkout', '--conflict=diff3', '--', path)
    with open(path, encoding='utf8') as file: text = file.read()
    text, n = settle(path, text)
    if path.endswith('framework-receipt.test.mjs'):
        # the roster is every tools/**/*.test.mjs that the unit tests run: the number moves with the files that were added
        head = git('show', 'HEAD:' + path); was = int(re.search(r'vitest: \[(\d+),', head)[1])
        def tests(tree): return {f for f in git('ls-tree', '-r', '--name-only', tree).split('\n') if f.startswith('tools/') and f.endswith('.test.mjs')}
        now = was + len(tests('MERGE_HEAD') - tests('HEAD'))
        now -= len([f for f in tests('HEAD') if f not in set(git('ls-files').split('\n'))])
        text = re.sub(r'(vitest: \[)\d+, \d+', rf'\g<1>{now}, {now}', text)
        text = re.sub(r'((?:replay|export): \[\d+, )\d+', rf'\g<1>{now}', text)
        print(f'{path}: {was} unit test files become {now}')
    with open(path, 'w', encoding='utf8') as file: file.write(text)
    if '<<<<<<<' in text: left.append(path); print(f'{path}: {n} settled, {text.count("<<<<<<<")} left for a person')
    else: git('add', path); print(f'{path}: {n} settled')
sys.exit(1 if left else 0)
