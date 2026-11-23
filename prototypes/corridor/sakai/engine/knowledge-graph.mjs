// Live 8-Family / 41-Kanji Knowledge Graph Engine for BUNKI · 境 (SAKAI)
// Supports real read-only Bunki learner record ("My Record") alongside 3 clean presets.

import {
  FAMILIES,
  FAMILY_BY_ID,
  KANJI_BY_CHAR,
  COMPOUND_BY_WORD,
  ALL_COMPOUNDS
} from '../data/universe-families.mjs';

const STORAGE_KEY = 'bunki.sakai.v2';

function buildPresetState(presetId, liveRecord = null) {
  const kanji = {};
  const edges = {};
  const compounds = {};

  if (presetId === 'record' && liveRecord?.available) {
    for (const ch of Object.keys(KANJI_BY_CHAR)) {
      const sig = liveRecord.kanjiSignals.get(ch);
      kanji[ch] = sig ? Number(Math.min(1, sig.mastery).toFixed(2)) : 0.28;
    }
    for (const fam of FAMILIES) {
      for (const pair of fam.confusionPairs) {
        const aM = kanji[pair.a] ?? 0.28;
        const bM = kanji[pair.b] ?? 0.28;
        edges[pair.id] = (aM >= 0.85 && bM >= 0.85) ? 0.16 : 0.72;
      }
    }
    for (const comp of ALL_COMPOUNDS) {
      const sig = liveRecord.wordSignals.get(comp.word);
      if (sig?.known) compounds[comp.word] = 'known';
      else if (sig?.seen || (kanji[comp.primaryKanji] ?? 0) >= 0.28) compounds[comp.word] = 'frontier';
      else compounds[comp.word] = 'locked';
    }
  } else {
    // Deterministic rich knowledge profiles across ALL 8 families / 41 kanji
    for (const fam of FAMILIES) {
      fam.members.forEach((ch, idx) => {
        if (presetId === 'mastery') {
          kanji[ch] = idx === fam.members.length - 1 ? 0.72 : 0.95;
        } else if (presetId === 'early') {
          kanji[ch] = idx === 0 ? 0.34 : 0.16;
        } else {
          // 'n2' Frontier: meaningful known anchors + vivid active frontier edges in every family!
          if (ch === '組') kanji[ch] = 0.94;
          else if (ch === '識') kanji[ch] = 0.56;
          else if (ch === '織') kanji[ch] = 0.36;
          else if (ch === '職') kanji[ch] = 0.28;
          else if (idx === 0) kanji[ch] = 0.9;
          else if (idx === 1) kanji[ch] = 0.58;
          else if (idx === 2) kanji[ch] = 0.38;
          else kanji[ch] = 0.26;
        }
      });

      fam.confusionPairs.forEach((pair, pIdx) => {
        if (presetId === 'mastery') {
          edges[pair.id] = pIdx === fam.confusionPairs.length - 1 ? 0.52 : 0.14;
        } else if (presetId === 'early') {
          edges[pair.id] = 0.92;
        } else {
          edges[pair.id] = pIdx === 0 ? 0.86 : pIdx === 1 ? 0.72 : 0.62;
        }
      });

      fam.compounds.forEach((word, wIdx) => {
        const comp = COMPOUND_BY_WORD[word];
        if (presetId === 'mastery') {
          compounds[word] = wIdx % 5 === 4 ? 'frontier' : 'known';
        } else if (presetId === 'early') {
          compounds[word] = wIdx % 3 === 0 ? 'frontier' : 'locked';
        } else {
          // N2 Frontier: preserve iconic 組織 frontier + 知識/意識 known on 戠, plus realistic anchors across all 8 families
          if (fam.id === 'shoku') {
            if (word === '知識' || word === '意識' || word === '番組' || word === '組む') compounds[word] = 'known';
            else compounds[word] = 'frontier';
          } else {
            const km = kanji[comp.primaryKanji] ?? 0.3;
            if (km >= 0.85 && wIdx % 2 === 0) compounds[word] = 'known';
            else if (km >= 0.25) compounds[word] = 'frontier';
            else compounds[word] = 'locked';
          }
        }
      });
    }
  }

  return {
    presetId,
    kanji,
    edges,
    compounds,
    streak: 0,
    completedCount: 0,
    recentUnlocked: [],
    rematchQueue: []
  };
}

export class KnowledgeGraph {
  constructor() {
    this.listeners = new Set();
    this.liveRecord = null;
    this.state = this._load();
  }

  setLiveRecord(record) {
    this.liveRecord = record;
    if (record?.available && this.state.presetId === 'record') {
      this.state = buildPresetState('record', record);
      this._emit({ type: 'preset', presetId: 'record' });
    }
  }

  _load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.kanji && parsed.compounds && parsed.edges) {
          // Ensure every current kanji/compound exists (handles corpus updates gracefully)
          const base = buildPresetState(parsed.presetId === 'record' ? 'n2' : (parsed.presetId || 'n2'));
          return {
            ...base,
            ...parsed,
            kanji: { ...base.kanji, ...parsed.kanji },
            edges: { ...base.edges, ...parsed.edges },
            compounds: { ...base.compounds, ...parsed.compounds }
          };
        }
      }
    } catch {
      /* ignore storage access errors */
    }
    return buildPresetState('n2');
  }

  _save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      /* ignore quota errors */
    }
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _emit(event = { type: 'update' }) {
    this._save();
    for (const fn of this.listeners) fn(this.state, event);
  }

  applyPreset(presetId) {
    if (presetId === 'record' && !this.liveRecord?.available) return;
    this.state = buildPresetState(presetId, this.liveRecord);
    this._emit({ type: 'preset', presetId: this.state.presetId });
  }

  reset() {
    this.applyPreset(this.state.presetId || 'n2');
  }

  getKanjiMastery(char) {
    return this.state.kanji[char] ?? 0;
  }

  getKanjiStatus(char) {
    const score = this.getKanjiMastery(char);
    if (score >= 0.85) return 'known';
    if (score >= 0.25) return 'frontier';
    return 'locked';
  }

  isEdgeActive(edgeId) {
    return (this.state.edges[edgeId] ?? 0) >= 0.38;
  }

  getActiveEdgesForKanji(char) {
    const k = KANJI_BY_CHAR[char];
    if (!k) return [];
    const fam = FAMILY_BY_ID[k.familyId];
    return fam.confusionPairs.filter((p) => (p.a === char || p.b === char) && this.isEdgeActive(p.id));
  }

  getCompoundStatus(word) {
    return this.state.compounds[word] || 'locked';
  }

  getCompoundsForKanji(char) {
    const k = KANJI_BY_CHAR[char];
    if (!k) return [];
    return k.words.map((w) => COMPOUND_BY_WORD[w]).filter(Boolean);
  }

  getUnlockableCompoundsForKanji(char) {
    return this.getCompoundsForKanji(char).filter((c) => this.getCompoundStatus(c.word) !== 'known');
  }

  /**
   * Called strictly after passing Step 2 (Plain Print Recall) or an explicit Mark Known action.
   * Elevates mastery, calms sibling confusion edges, and unlocks attached +1 everyday compounds.
   */
  resolveEdge(kanjiChar, solvedWord = null) {
    const k = KANJI_BY_CHAR[kanjiChar];
    if (!k) return null;
    const fam = FAMILY_BY_ID[k.familyId];
    const prevFamily = this.getFamilyTelemetry(fam.id).territoryPct;
    const prevGlobal = this.getGlobalTelemetry().territoryPct;

    const prevMastery = this.state.kanji[kanjiChar] ?? 0;
    this.state.kanji[kanjiChar] = Math.min(1.0, Math.max(0.92, prevMastery + 0.56));

    // Calm confusion edges touching this kanji
    const calmedEdges = [];
    for (const pair of fam.confusionPairs) {
      if (pair.a === kanjiChar || pair.b === kanjiChar) {
        const sibling = pair.a === kanjiChar ? pair.b : pair.a;
        const before = this.state.edges[pair.id] ?? 0;
        const siblingKnown = (this.state.kanji[sibling] ?? 0) >= 0.85;
        const next = siblingKnown ? Math.max(0.08, before - 0.68) : Math.max(0.18, before - 0.5);
        this.state.edges[pair.id] = Number(next.toFixed(2));
        if (before >= 0.38 && next < 0.38) calmedEdges.push(pair.id);
      }
    }

    // Compounding unlocks: illuminate +1 everyday words anchored by this kanji!
    const newlyUnlocked = [];
    for (const word of fam.compounds) {
      const comp = COMPOUND_BY_WORD[word];
      const status = this.state.compounds[word];
      if (word === solvedWord && status !== 'known') {
        this.state.compounds[word] = 'known';
        newlyUnlocked.push(word);
        continue;
      }
      if (comp.primaryKanji === kanjiChar && status !== 'known') {
        this.state.compounds[word] = 'known';
        newlyUnlocked.push(word);
      } else if (status === 'locked') {
        // Solving one family member warms sibling words to frontier
        this.state.compounds[word] = 'frontier';
      }
    }

    this.state.streak = (this.state.streak || 0) + 1;
    this.state.completedCount = (this.state.completedCount || 0) + 1;
    this.state.recentUnlocked = newlyUnlocked;
    this.state.rematchQueue = (this.state.rematchQueue || []).filter(
      (item) => item.word !== solvedWord && item.targetKanji !== kanjiChar
    );

    const nextFamily = this.getFamilyTelemetry(fam.id).territoryPct;
    const nextGlobal = this.getGlobalTelemetry().territoryPct;
    const ripple = {
      familyId: fam.id,
      kanji: kanjiChar,
      solvedWord,
      newlyUnlocked,
      calmedEdges,
      prevTerritory: prevFamily,
      nextTerritory: nextFamily,
      prevGlobal,
      nextGlobal
    };

    this._emit({ type: 'resolve', ripple });
    return ripple;
  }

  recordSlip(targetKanji, word, note = '') {
    const k = KANJI_BY_CHAR[targetKanji];
    if (!k) return;
    const fam = FAMILY_BY_ID[k.familyId];
    this.state.streak = 0;

    for (const pair of fam.confusionPairs) {
      if (pair.a === targetKanji || pair.b === targetKanji) {
        this.state.edges[pair.id] = Math.min(1.0, Number(((this.state.edges[pair.id] ?? 0.5) + 0.16).toFixed(2)));
      }
    }
    this.state.kanji[targetKanji] = Math.max(0.24, Number(((this.state.kanji[targetKanji] ?? 0.4) - 0.08).toFixed(2)));

    const queue = this.state.rematchQueue || [];
    if (!queue.some((q) => q.word === word)) {
      queue.push({ word, targetKanji, familyId: fam.id });
      this.state.rematchQueue = queue;
    }

    this._emit({ type: 'slip', targetKanji, word, note });
  }

  reopenEdge(kanjiChar) {
    const k = KANJI_BY_CHAR[kanjiChar];
    if (!k) return;
    const fam = FAMILY_BY_ID[k.familyId];
    this.state.kanji[kanjiChar] = 0.34;
    for (const pair of fam.confusionPairs) {
      if (pair.a === kanjiChar || pair.b === kanjiChar) this.state.edges[pair.id] = 0.78;
    }
    for (const word of k.words) {
      this.state.compounds[word] = 'frontier';
    }
    this.state.recentUnlocked = [];
    this._emit({ type: 'reopen', kanji: kanjiChar });
  }

  getRecallQueue(familyId, focusKanji = null, specificWord = null) {
    const fam = FAMILY_BY_ID[familyId] || FAMILIES[0];
    const items = fam.compounds
      .map((w) => COMPOUND_BY_WORD[w])
      .filter((c) => c && !KANJI_BY_CHAR[c.primaryKanji]?.companion);

    const scored = items.map((comp) => {
      const compStatus = this.getCompoundStatus(comp.word);
      const km = this.getKanjiMastery(comp.primaryKanji);
      const activeEdges = this.getActiveEdgesForKanji(comp.primaryKanji).length;
      const isRematch = (this.state.rematchQueue || []).some((q) => q.word === comp.word);

      let priority = 0;
      if (specificWord && comp.word === specificWord) priority += 500;
      if (isRematch) priority += 120;
      if (focusKanji && comp.primaryKanji === focusKanji) priority += 65;
      if (compStatus === 'frontier') priority += 42;
      if (compStatus === 'locked') priority += 24;
      if (compStatus === 'known') priority -= 28;
      priority += activeEdges * 14 + Math.round((1 - km) * 26);

      return { ...comp, priority, isRematch, compStatus };
    });

    scored.sort((a, b) => b.priority - a.priority);
    return scored;
  }

  getFamilyTelemetry(familyId) {
    const fam = FAMILY_BY_ID[familyId] || FAMILIES[0];
    const totalKanji = fam.members.length;
    const sealedKanji = fam.members.filter((c) => this.getKanjiStatus(c) === 'known').length;
    const totalCompounds = fam.compounds.length;
    const knownCompounds = fam.compounds.filter((w) => this.state.compounds[w] === 'known').length;
    const totalEdges = fam.confusionPairs.length;
    const activeEdges = fam.confusionPairs.filter((p) => this.isEdgeActive(p.id)).length;

    const kWeight = (fam.members.reduce((sum, c) => sum + (this.state.kanji[c] ?? 0), 0) / Math.max(1, totalKanji)) * 0.42;
    const cWeight = (knownCompounds / Math.max(1, totalCompounds)) * 0.44;
    const eWeight = ((totalEdges - activeEdges) / Math.max(1, totalEdges)) * 0.14;
    const territoryPct = Math.round((kWeight + cWeight + eWeight) * 100);

    return {
      familyId: fam.id,
      territoryPct,
      sealedKanji,
      totalKanji,
      knownCompounds,
      totalCompounds,
      activeEdges,
      totalEdges,
      streak: this.state.streak || 0
    };
  }

  getGlobalTelemetry() {
    const allChars = Object.keys(KANJI_BY_CHAR);
    const sealedKanji = allChars.filter((c) => this.getKanjiStatus(c) === 'known').length;
    const knownCompounds = ALL_COMPOUNDS.filter((c) => this.state.compounds[c.word] === 'known').length;
    const allPairs = FAMILIES.flatMap((f) => f.confusionPairs);
    const activeEdges = allPairs.filter((p) => this.isEdgeActive(p.id)).length;
    const avgPct = Math.round(
      FAMILIES.reduce((sum, f) => sum + this.getFamilyTelemetry(f.id).territoryPct, 0) / FAMILIES.length
    );

    return {
      territoryPct: avgPct,
      sealedKanji,
      totalKanji: allChars.length,
      knownCompounds,
      totalCompounds: ALL_COMPOUNDS.length,
      activeEdges,
      totalEdges: allPairs.length,
      streak: this.state.streak || 0
    };
  }
}
