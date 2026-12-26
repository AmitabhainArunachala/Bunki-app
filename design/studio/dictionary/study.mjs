/**
 * Cards and practice for an entry. The schedule is the app's own: srs-days.mjs with the pinned FSRS-6, through its review
 * hook (decideReview). Nothing here decides a due date.
 *
 * Three places can hold the record, asked in this order:
 *   1. the app, when it opens the page and sets window.BUNKI_HOST (see README, "Joining the app");
 *   2. this browser (localStorage), always;
 *   3. the page around this one, which is told about every save so it can keep a copy.
 */
import * as fsrsApi from '@app/vendor/shared-study-engine/client/vendor/ts-fsrs.mjs';
import { answeredToday, createScheduler, decideReview, noteAnswered, waitWords, wordIdentity } from '@app/modules/srs-days.mjs';
import pin from '@app/data/fsrs-pin.json';

export const KEY = 'bunki.entry.study.v1';
const CARD = 'bunki.card/1';
const SURFACE = 'room:dictionary';
const empty = () => ({ v: 1, cards: {}, log: [], marks: {}, flags: [] });

/** Words the learner has said they know, from a record of the app's own shape (kairo-corridor-v1). Read only. */
export function lexiconFrom(record) {
  const known = new Set();
  for (const [key, row] of Object.entries(record?.met?.entries ?? {})) {
    if (row?.said?.value !== 'known') continue;
    try {
      const [, kind, spelling] = JSON.parse(key);
      if (kind === 'word' && spelling) known.add(spelling);
    } catch {
      /* a key of another shape names no word */
    }
  }
  return known;
}

export function createStudy({ storage, host = null, tell = () => {}, clock = () => new Date() }) {
  const scheduler = createScheduler(fsrsApi, pin);
  const read = () => {
    try {
      const s = JSON.parse(storage?.getItem(KEY) || 'null');
      return s?.v === 1 ? { ...empty(), ...s } : empty();
    } catch {
      return empty();
    }
  };
  const write = (s) => {
    s.log = s.log.slice(-1000);
    try {
      storage.setItem(KEY, JSON.stringify(s));
      return true;
    } catch {
      return false;
    }
  };
  const idOf = (word, reading) => wordIdentity(word, reading);

  return {
    /** the words the learner knows, or null when nobody can say */
    known() {
      if (host?.known) return new Set(host.known());
      let app = null;
      try {
        app = JSON.parse(storage?.getItem('kairo-corridor-v1') || 'null');
      } catch {
        /* not the app's browser */
      }
      const mine = new Set([...lexiconFrom(app), ...Object.entries(read().marks).filter(([, v]) => v === 'Know it').map(([w]) => w)]);
      return app ? mine : null;
    },
    mark(word, value) {
      const s = read();
      if (value) s.marks[word] = value;
      else delete s.marks[word];
      const ok = write(s);
      host?.mark?.(word, value);
      return ok;
    },
    marked: (word) => read().marks[word] ?? null,
    card: (word, reading) => read().cards[idOf(word, reading)] ?? null,
    attempts: (word, reading) => read().log.filter((r) => r.id === idOf(word, reading)),
    /** Makes the card, due at once. A card that exists keeps its schedule; only its two sides are replaced. */
    save(card) {
      const s = read();
      const id = idOf(card.word, card.reading);
      const was = s.cards[id];
      const row = { ...card, schema: CARD, id, made: was?.made ?? clock().toISOString(), srs: was?.srs ?? fsrsApi.createEmptyCard(clock()) };
      s.cards[id] = row;
      const ok = write(s);
      if (ok) {
        host?.saveCard?.(row);
        tell({ kind: 'card', id, row });
      }
      return { ok, card: ok ? this.card(card.word, card.reading) : null, isNew: !was };
    },
    /**
     * One practice answer. It is always written down. It also grades the card when there is one and the app's own rules
     * allow it: once a study day, and only when the card is due.
     */
    answer({ word, reading, question, tag, right, picked, tests = 'meaning' }) {
      const now = clock();
      const s = read();
      const id = idOf(word, reading);
      const card = s.cards[id];
      const evidence = { kind: 'attempt', item: { kind: 'word', term: word, reading }, surface: SURFACE, tests, answer: { rating: right ? 3 : 1 }, revealed: true, answeredAt: now.getTime() };
      const row = { at: now.toISOString(), id, word, question, right, picked, tag: right ? null : tag };
      const said = decideReview(evidence, card?.srs ?? null, { now, answered: answeredToday(storage, now) });
      let next = null;
      if (said.write) {
        const { card: after } = scheduler.next(card.srs, now, said.rating);
        card.srs = after;
        row.grade = said.rating;
        row.due = new Date(after.due).toISOString();
        next = { due: row.due, words: waitWords(new Date(after.due).getTime() - now.getTime()) };
      }
      s.log.push(row);
      const saved = write(s);
      if (saved && said.write) noteAnswered(storage, id, SURFACE, now);
      if (saved) {
        host?.attempt?.(evidence, row);
        tell({ kind: 'attempt', id: `${id}|${row.at}`, row });
        if (said.write) tell({ kind: 'card', id, row: card });
      }
      return { saved, graded: Boolean(said.write), reason: said.reason ?? null, next, due: card ? new Date(card.srs.due).toISOString() : null };
    },
    /** when the card comes back, in the app's words */
    wait(card) {
      const ms = new Date(card.srs.due).getTime() - clock().getTime();
      return ms <= 0 ? 'now' : `in ${waitWords(ms)}`;
    },
    flag(row) {
      const s = read();
      const full = { ...row, at: clock().toISOString() };
      s.flags.push(full);
      const ok = write(s);
      if (ok) tell({ kind: 'flag', id: `${row.word}|${row.id}|${full.at}`, row: full });
      return ok;
    },
    /** Joins another copy of the record to this one: every answer of both, and of each card the copy reviewed last. */
    join(text) {
      let other = null;
      try {
        other = JSON.parse(text);
      } catch {
        /* not a record */
      }
      if (other?.v !== 1) return false;
      const s = read();
      const union = (a, b, key) => [...new Map([...(b ?? []), ...a].map((r) => [key(r), r])).values()].sort((x, y) => (x.at < y.at ? -1 : 1));
      const seen = (c) => `${c?.srs?.last_review ? new Date(c.srs.last_review).toISOString() : ''}|${c?.made ?? ''}`;
      s.log = union(s.log, other.log, (r) => `${r.id}|${r.at}`);
      s.flags = union(s.flags, other.flags, (r) => `${r.id}|${r.at}`);
      s.marks = { ...other.marks, ...s.marks };
      for (const [id, c] of Object.entries(other.cards ?? {})) if (!s.cards[id] || seen(c) > seen(s.cards[id])) s.cards[id] = c;
      return write(s);
    },
    flags: (word) => read().flags.filter((f) => f.word === word),
  };
}
