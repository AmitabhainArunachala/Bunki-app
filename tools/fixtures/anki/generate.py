"""Answers from Anki's own engine (the `anki` package, 26.11), for tools/srs-anki-parity.test.mjs.

Made-up review histories only. Every step asks Anki what each of the four answers would do, then follows one of them.
Anki reads the real clock, so a made-up instant is staged: the card's last review is placed as far before the end of Anki's
own study day as it is before the end of the made-up one, which is the distance Anki counts days from. Where Anki ends its
day is checked first, under 24 different clocks. Its fuzz is off
(ANKI_TEST_MODE), as Bunki's is; everything else is as Anki ships it.

    python3 -m venv v && v/bin/pip install anki==26.11
    v/bin/python generate.py --histories 60 --seed 20261223 > anki-26.11-histories.json
"""
import argparse, json, os, random, subprocess, sys, tempfile, time
os.environ['ANKI_TEST_MODE'] = '1'
from anki import cards_pb2
from anki.buildinfo import version
from anki.collection import Collection

JST = 9 * 3600
MIN, HOUR, DAY = 60, 3600, 86400
START = 1798729200  # 2027-01-01T00:00:00+09:00
FITTED = [0.4, 1.6, 3.1, 11.2, 6.1, 0.9, 2.8, 0.01, 1.7, 0.2, 0.9, 1.6, 0.07, 0.3, 1.5, 0.5, 2.1, 0.6, 0.12, 0.08, 0.18]
POLICIES = [
    {'name': 'pin', 'retention': 0.9, 'learningSteps': ['1m', '10m'], 'w': None},
    {'name': 'gentle', 'retention': 0.85, 'learningSteps': ['10m'], 'w': None},
    {'name': 'fitted', 'retention': 0.93, 'learningSteps': ['1m', '10m'], 'w': FITTED},
]

def collection(policy):
    col = Collection(os.path.join(tempfile.mkdtemp(), 'c.anki2'))
    col.set_config('fsrs', True)
    conf = col.decks.get_config(1)
    conf['desiredRetention'] = policy['retention']
    conf['new']['delays'] = [float(s[:-1]) for s in policy['learningSteps']]
    conf['lapse']['delays'] = [10.0]
    if policy['w']:
        conf['fsrsParams6'] = policy['w']
    col.decks.update_config(conf)
    note = col.new_note(col.models.by_name('Basic'))
    note['Front'] = 'made up'
    col.add_note(note, 1)
    return col, note.cards()[0]

def next_day_at(t):
    """Anki's rule for the end of the study day, at a made-up instant in Japan; `check_day_rule` holds it to Anki's answer"""
    return (t + JST - 4 * HOUR) // DAY * DAY + DAY + 4 * HOUR - JST

def check_day_rule():
    """Anki itself, started once under each of 24 clocks: its study day must end where next_day_at says"""
    program = ('import os,tempfile,time;from anki.collection import Collection;c=Collection(os.path.join(tempfile.mkdtemp(),"c.anki2"));'
               'print(c._backend.sched_timing_today().next_day_at)')
    real = time.time()
    for hour in range(24):
        west = (time.gmtime(real).tm_hour - hour + 12) % 24 - 12
        ends = int(subprocess.check_output([sys.executable, '-c', program], env={**os.environ, 'TZ': f'MADE{west:+d}'}))
        local = int(real) - west * HOUR
        expected = (local - 4 * HOUR) // DAY * DAY + DAY + 4 * HOUR + west * HOUR
        if ends != expected:
            raise SystemExit(f'Anki ends its day elsewhere at {hour}:00: {ends} against {expected}')

def read(state):
    normal = state.normal
    kind = normal.WhichOneof('kind')
    v = getattr(normal, kind)
    if kind == 'relearning':
        return {'type': 3, 'secs': v.learning.scheduled_secs, 'left': v.learning.remaining_steps, 'ivl': v.review.scheduled_days,
                's': v.learning.memory_state.stability, 'd': v.learning.memory_state.difficulty}
    if kind == 'learning':
        return {'type': 1, 'secs': v.scheduled_secs, 'left': v.remaining_steps, 'ivl': 0, 's': v.memory_state.stability, 'd': v.memory_state.difficulty}
    return {'type': 2, 'days': v.scheduled_days, 'left': 0, 'ivl': v.scheduled_days, 's': v.memory_state.stability, 'd': v.memory_state.difficulty}

def outcomes(col, card, state, t, last):
    timing = col._backend.sched_timing_today()
    real = int(time.time())
    card.load()
    if state is None:
        card.type, card.queue, card.due, card.ivl, card.left, card.reps = 0, 0, 1, 0, 0, 0
        card.memory_state, card.last_review_time = None, None
    else:
        card.type, card.queue = state['type'], 2 if state['type'] == 2 else 1
        card.due = timing.days_elapsed if state['type'] == 2 else real
        card.ivl, card.left, card.factor, card.reps = state['ivl'], state['left'], 2500, 5
        card.memory_state = cards_pb2.FsrsMemoryState(stability=state['s'], difficulty=state['d'])
        card.last_review_time = timing.next_day_at - (next_day_at(t) - last)
    col.update_card(card)
    states = col._backend.get_scheduling_states(card.id)
    return [read(getattr(states, name)) for name in ('again', 'hard', 'good', 'easy')]

def history(col, card, rng, length):
    t = START + 30 + rng.randrange(0, 60 * DAY, MIN)  # never on 04:00:00 itself, a second Anki counts to both days
    state, last, steps = None, None, []
    for _ in range(length):
        four = outcomes(col, card, state, t, last)
        grade = rng.choices([1, 2, 3, 4], [16, 10, 62, 12])[0]
        steps.append([t, grade, [[o.get('days', 0), o.get('secs', 0), round(o['s'], 5), round(o['d'], 4)] for o in four]])
        state, last = four[grade - 1], t
        if state['type'] == 2:
            days = state['days']
            wait = rng.choice([days * DAY, max(1, days) * DAY - rng.randrange(0, 14 * HOUR, MIN), int(days * DAY * rng.uniform(1, 2.2)), rng.randrange(HOUR, DAY, MIN)])
        else:
            wait = rng.choice([state['secs'], state['secs'] + rng.randrange(0, 20 * MIN, MIN), rng.randrange(MIN, 40 * HOUR, MIN)])
        t += max(MIN, wait // MIN * MIN)
    return steps

if __name__ == '__main__':
    args = argparse.ArgumentParser()
    args.add_argument('--histories', type=int, default=60)
    args.add_argument('--length', type=int, default=14)
    args.add_argument('--seed', type=int, default=20261223)
    args = args.parse_args()
    check_day_rule()
    rng = random.Random(args.seed)
    out = {'format': 'bunki-anki-histories', 'version': 1, 'anki': version, 'zone': 'Asia/Tokyo', 'dayStartsAt': 4,
           'made-up': True, 'step': ['epoch seconds', 'grade followed', 'for Again Hard Good Easy: [days, seconds, stability, difficulty]'], 'policies': []}
    for policy in POLICIES:
        col, card = collection(policy)
        out['policies'].append({**policy, 'histories': [history(col, card, rng, args.length) for _ in range(args.histories)]})
        col.close()
    json.dump(out, sys.stdout, separators=(',', ':'))
