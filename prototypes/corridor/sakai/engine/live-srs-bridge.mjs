// Strictly Read-Only Live Learner Record / Shared-Study Bridge for BUNKI · 境 (SAKAI)
// NEVER creates any IndexedDB database on an unpaired browser:
// checks indexedDB.databases() first before ever opening an existing database.

import { COMPOUND_BY_WORD, KANJI_BY_CHAR } from '../data/universe-families.mjs';

const TARGET_DB_PATTERNS = [/^kairo-record/i, /^bunki-shared-study-/i];

function openExistingDbReadOnly(name) {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(name);
      let createdFresh = false;
      req.onupgradeneeded = () => {
        // Safety guard: never initialize or mutate an unseen DB
        createdFresh = true;
        try { req.transaction?.abort(); } catch { /* ignore */ }
      };
      req.onsuccess = () => {
        const db = req.result;
        if (createdFresh) {
          try { db.close(); } catch { /* ignore */ }
          resolve(null);
          return;
        }
        resolve(db);
      };
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readAllFromStore(db, storeName, maxItems = 4000) {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = typeof store.getAll === 'function' ? store.getAll(undefined, maxItems) : null;
      if (!req) { resolve([]); return; }
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

/** Extract word/kanji familiarity signals from any recognized Bunki learner record payload. */
function harvestRecordSignals(record, wordSignals, kanjiSignals) {
  if (!record || typeof record !== 'object') return;

  // 1. Bunki Corridor S.srs + S.taken + driftState
  if (record.srs && typeof record.srs === 'object') {
    for (const [key, entry] of Object.entries(record.srs)) {
      if (!entry || typeof entry !== 'object') continue;
      // Keys look like "word:組織", "kanji:織", or bare terms
      const term = key.includes(':') ? key.slice(key.indexOf(':') + 1) : key;
      const state = Number(entry.state ?? 0);
      const reps = Number(entry.reps ?? entry.reviews ?? 0);
      const lapses = Number(entry.lapses ?? 0);
      const stability = Number(entry.stability ?? entry.s ?? 0);
      const known = state === 2 || stability >= 7 || (reps >= 2 && lapses === 0);
      const seen = reps > 0 || state >= 1;

      if (COMPOUND_BY_WORD[term]) {
        const prev = wordSignals.get(term) || { known: false, seen: false, lapses: 0, reps: 0 };
        wordSignals.set(term, {
          known: prev.known || known,
          seen: prev.seen || seen,
          lapses: prev.lapses + lapses,
          reps: prev.reps + reps
        });
      }
      if (KANJI_BY_CHAR[term]) {
        const prev = kanjiSignals.get(term) || { mastery: 0, lapses: 0, reps: 0 };
        const m = known ? 0.92 : seen ? 0.48 : 0.2;
        kanjiSignals.set(term, {
          mastery: Math.max(prev.mastery, m),
          lapses: prev.lapses + lapses,
          reps: prev.reps + reps
        });
      }
    }
  }

  // 2. Drift known/unknown maps
  const drift = record.driftState?.store || record.driftState || record;
  if (drift && typeof drift.known === 'object' && drift.known) {
    for (const term of Object.keys(drift.known)) {
      if (COMPOUND_BY_WORD[term]) {
        wordSignals.set(term, { known: true, seen: true, lapses: 0, reps: 2 });
      }
      for (const ch of [...term]) {
        if (KANJI_BY_CHAR[ch]) {
          const prev = kanjiSignals.get(ch) || { mastery: 0, lapses: 0, reps: 0 };
          kanjiSignals.set(ch, { ...prev, mastery: Math.max(prev.mastery, 0.86), reps: prev.reps + 1 });
        }
      }
    }
  }

  // 3. Taken cards list
  if (Array.isArray(record.taken)) {
    for (const item of record.taken) {
      const term = item?.term || item?.word || item?.id;
      if (typeof term !== 'string') continue;
      if (COMPOUND_BY_WORD[term] && !wordSignals.has(term)) {
        wordSignals.set(term, { known: false, seen: true, lapses: 0, reps: 1 });
      }
    }
  }
}

/**
 * Inspect same-origin Bunki storage strictly read-only.
 * Resolves `{ available: false }` cleanly with zero DB creation on unpaired browsers.
 */
export async function probeLiveLearnerRecord() {
  const wordSignals = new Map();
  const kanjiSignals = new Map();
  const sources = [];

  // A. Check same-origin localStorage (strictly read-only)
  try {
    const legacy = localStorage.getItem('kairo-corridor-v1');
    if (legacy) {
      const parsed = JSON.parse(legacy);
      harvestRecordSignals(parsed, wordSignals, kanjiSignals);
      if (wordSignals.size || kanjiSignals.size) sources.push('Bunki record');
    }
  } catch {
    /* ignore storage errors */
  }

  try {
    const driftRaw = localStorage.getItem('bunki-drift-v1');
    if (driftRaw) {
      const parsed = JSON.parse(driftRaw);
      harvestRecordSignals(parsed, wordSignals, kanjiSignals);
      if ((wordSignals.size || kanjiSignals.size) && !sources.includes('Bunki record')) {
        sources.push('Bunki reading');
      }
    }
  } catch {
    /* ignore */
  }

  // B. Check existing IndexedDB databases ONLY if indexedDB.databases() lists them first
  if (typeof indexedDB !== 'undefined' && typeof indexedDB.databases === 'function') {
    let dbs = [];
    try {
      dbs = await indexedDB.databases();
    } catch {
      dbs = [];
    }

    const existingNames = dbs
      .map((d) => d?.name)
      .filter((name) => typeof name === 'string' && TARGET_DB_PATTERNS.some((re) => re.test(name)));

    for (const dbName of existingNames) {
      const db = await openExistingDbReadOnly(dbName);
      if (!db) continue;
      try {
        const storeNames = Array.from(db.objectStoreNames || []);
        for (const sName of storeNames) {
          const rows = await readAllFromStore(db, sName, 2000);
          for (const row of rows) {
            if (!row || typeof row !== 'object') continue;
            // RecordController document envelope: { collection: 'learner-record', id: 'current', value: {...} }
            if (row.collection === 'learner-record' && row.value) {
              harvestRecordSignals(row.value, wordSignals, kanjiSignals);
              continue;
            }
            // Shared study card / review rows
            const term = row.term || row.word || row.expression || row.value?.term;
            if (typeof term === 'string') {
              const state = Number(row.state ?? row.card?.state ?? row.value?.state ?? 0);
              const reps = Number(row.reps ?? row.card?.reps ?? row.value?.reps ?? 0);
              const lapses = Number(row.lapses ?? row.card?.lapses ?? row.value?.lapses ?? 0);
              if (COMPOUND_BY_WORD[term]) {
                const known = state === 2 || reps >= 2;
                const prev = wordSignals.get(term) || { known: false, seen: false, lapses: 0, reps: 0 };
                wordSignals.set(term, {
                  known: prev.known || known,
                  seen: prev.seen || reps > 0 || state >= 1,
                  lapses: prev.lapses + lapses,
                  reps: prev.reps + reps
                });
              }
            }
          }
        }
        if (wordSignals.size || kanjiSignals.size) {
          const label = dbName.startsWith('bunki-shared-study') ? 'Shared Study' : 'Bunki Record';
          if (!sources.includes(label)) sources.push(label);
        }
      } catch {
        /* ignore store read error */
      } finally {
        try { db.close(); } catch { /* ignore */ }
      }
    }
  }

  // Propagate known compounds into constituent family kanji mastery
  for (const [word, sig] of wordSignals.entries()) {
    const comp = COMPOUND_BY_WORD[word];
    if (!comp) continue;
    const ch = comp.primaryKanji;
    const prev = kanjiSignals.get(ch) || { mastery: 0, lapses: 0, reps: 0 };
    const boost = sig.known ? 0.9 : sig.seen ? 0.45 : 0.22;
    kanjiSignals.set(ch, {
      mastery: Math.max(prev.mastery, boost),
      lapses: prev.lapses + sig.lapses,
      reps: prev.reps + sig.reps
    });
  }

  const available = wordSignals.size > 0 || kanjiSignals.size > 0;
  return {
    available,
    sourceLabel: sources.join(' + ') || 'My Record',
    wordSignals,
    kanjiSignals,
    stats: {
      matchedWords: wordSignals.size,
      knownWords: [...wordSignals.values()].filter((s) => s.known).length,
      matchedKanji: kanjiSignals.size
    }
  };
}
