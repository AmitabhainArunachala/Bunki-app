// BUNKI · 深 (SHIN) — Continuous Multi-Angle Knowledge Field
// Replaces binary Known/Unknown toggles with a 5-angle mastery vector + real millisecond immediacy.
// Unifying Law: Visual scaffolding dissolves smoothly toward naked ink on washi as fluency rises.

const STORAGE_KEY = 'bunki_shin_mastery_v1';

const DEFAULT_ANGLES = {
  組織: { print: 0.14, ear: 0.22, structure: 0.18, recall: 0.08, transfer: 0.15, lastMs: null },
  職業: { print: 0.42, ear: 0.55, structure: 0.35, recall: 0.28, transfer: 0.32, lastMs: null },
  知識: { print: 0.92, ear: 0.88, structure: 0.90, recall: 0.86, transfer: 0.84, lastMs: 1120 },
  意識: { print: 0.68, ear: 0.62, structure: 0.58, recall: 0.48, transfer: 0.52, lastMs: 2150 },
  織物: { print: 0.12, ear: 0.15, structure: 0.22, recall: 0.06, transfer: 0.20, lastMs: null },
  組む: { print: 0.78, ear: 0.80, structure: 0.76, recall: 0.70, transfer: 0.68, lastMs: 1450 },
};

export const ANGLE_META = [
  { key: 'print', label: 'Plain Print', jp: '読' },
  { key: 'ear', label: 'Voice / Ear', jp: '聴' },
  { key: 'structure', label: 'Kanji Relief', jp: '構' },
  { key: 'recall', label: 'Cold Recall', jp: '憶' },
  { key: 'transfer', label: 'Family Transfer', jp: '連' },
];

function cloneDefaults() {
  return JSON.parse(JSON.stringify(DEFAULT_ANGLES));
}

export class MasteryField {
  constructor() {
    this.state = this._load();
    this.listeners = new Set();
  }

  _load() {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return cloneDefaults();
      const parsed = JSON.parse(raw);
      return { ...cloneDefaults(), ...parsed };
    } catch {
      return cloneDefaults();
    }
  }

  _save() {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      /* private mode */
    }
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _emit() {
    this._save();
    this.listeners.forEach((fn) => fn(this));
  }

  reset() {
    this.state = cloneDefaults();
    this._emit();
  }

  getWordAngles(word) {
    if (!this.state[word]) {
      this.state[word] = { print: 0.15, ear: 0.15, structure: 0.15, recall: 0.1, transfer: 0.1, lastMs: null };
    }
    return this.state[word];
  }

  /**
   * Overall continuous fluency score in [0..1]
   */
  getFluency(word) {
    const a = this.getWordAngles(word);
    return (a.print * 0.26 + a.ear * 0.18 + a.structure * 0.18 + a.recall * 0.24 + a.transfer * 0.14);
  }

  /**
   * Unifying Physical Law:
   * Visual scaffolding opacity dissolves smoothly from 1.0 -> 0.0 as fluency rises!
   * Above 0.85 fluency, the word sits as pure calm sumi ink on washi paper.
   */
  getScaffoldingOpacity(word) {
    const f = this.getFluency(word);
    return Math.max(0, Math.min(1, 1 - (f - 0.12) / 0.74));
  }

  getWeakestAngle(word) {
    const a = this.getWordAngles(word);
    let minMeta = ANGLE_META[0];
    let minVal = 999;
    for (const meta of ANGLE_META) {
      if (a[meta.key] < minVal) {
        minVal = a[meta.key];
        minMeta = meta;
      }
    }
    return { ...minMeta, value: minVal };
  }

  /**
   * Record world-layer encoding (raises structural/transfer readiness; does NOT grant plain-print recall credit!)
   */
  recordWorldEncoding(word, { angle = 'structure', delta = 0.28 } = {}) {
    const a = this.getWordAngles(word);
    a[angle] = Math.min(0.95, a[angle] + delta);
    this._emit();
  }

  /**
   * Record spoken voice exposure
   */
  recordVoiceHeard(word) {
    const a = this.getWordAngles(word);
    a.ear = Math.min(0.96, a.ear + 0.22);
    this._emit();
  }

  /**
   * Record uncued plain-print recall with real millisecond immediacy!
   * Law 1: Only cold plain-print performance advances recall + print fluency + sibling transfer.
   */
  recordPlainPrintRecall(word, latencyMs, { siblingWords = [] } = {}) {
    const a = this.getWordAngles(word);
    a.lastMs = Math.round(latencyMs);

    // Immediacy bonus: < 1800ms = effortless fluency; 1800-3800ms = solid; > 3800ms = emerging
    const immediacyBoost = latencyMs < 1800 ? 0.52 : latencyMs < 3800 ? 0.38 : 0.24;
    a.recall = Math.min(1.0, a.recall + immediacyBoost);
    a.print = Math.min(1.0, a.print + immediacyBoost * 0.92);
    a.structure = Math.min(1.0, Math.max(a.structure, 0.72));
    a.transfer = Math.min(1.0, a.transfer + 0.30);

    // Compounding transfer wave to sibling words sharing 織 / 戠 / 糸
    for (const sib of siblingWords) {
      if (sib === word) continue;
      const sa = this.getWordAngles(sib);
      sa.transfer = Math.min(0.96, sa.transfer + 0.22);
    }

    this._emit();
    return {
      fluency: this.getFluency(word),
      scaffolding: this.getScaffoldingOpacity(word),
      immediacyBand: latencyMs < 1800 ? 'Effortless' : latencyMs < 3800 ? 'Steady' : 'Building',
    };
  }
}
