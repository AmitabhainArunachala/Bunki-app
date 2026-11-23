// BUNKI · 青 (AO) — Continuous 5-Angle Mastery Field
// Plain-English learner model: Read, Hear, Build, Recall, Family.
// Law: Scaffolding on the daylight book page dissolves smoothly to pure sumi ink ONLY as
// real plain-print recall & immediacy grow (building in-world raises Build, never fake Read credit).

const STORAGE_KEY = 'bunki_ao_mastery_v1';

const DEFAULT_STATE = {
  清水: { read: 0.14, hear: 0.18, build: 0.15, recall: 0.08, family: 0.12, lastMs: null },
  晴天: { read: 0.28, hear: 0.30, build: 0.22, recall: 0.16, family: 0.20, lastMs: null },
  感情: { read: 0.10, hear: 0.14, build: 0.12, recall: 0.06, family: 0.10, lastMs: null },
  精神: { read: 0.38, hear: 0.32, build: 0.28, recall: 0.22, family: 0.26, lastMs: null },
  静か: { read: 0.78, hear: 0.80, build: 0.72, recall: 0.70, family: 0.68, lastMs: 1480 },
};

export const ANGLES = [
  { key: 'read', label: 'Read', jp: '読' },
  { key: 'hear', label: 'Hear', jp: '聴' },
  { key: 'build', label: 'Build', jp: '構' },
  { key: 'recall', label: 'Recall', jp: '憶' },
  { key: 'family', label: 'Family', jp: '連' },
];

function cloneDefaults() {
  return JSON.parse(JSON.stringify(DEFAULT_STATE));
}

export class AoMasteryField {
  constructor() {
    this.state = this._load();
    this.listeners = new Set();
  }

  _load() {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return cloneDefaults();
      return { ...cloneDefaults(), ...JSON.parse(raw) };
    } catch {
      return cloneDefaults();
    }
  }

  _save() {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      /* ignore private storage */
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

  getAngles(word) {
    if (!this.state[word]) {
      this.state[word] = { read: 0.12, hear: 0.12, build: 0.12, recall: 0.08, family: 0.10, lastMs: null };
    }
    return this.state[word];
  }

  getFluency(word) {
    const a = this.getAngles(word);
    return a.read * 0.26 + a.hear * 0.16 + a.build * 0.18 + a.recall * 0.26 + a.family * 0.14;
  }

  // Visual scaffolding opacity on the book page: 1.0 (fresh) -> 0.0 (calm plain ink above 84% fluency)
  getScaffolding(word) {
    const f = this.getFluency(word);
    return Math.max(0, Math.min(1, 1 - (f - 0.10) / 0.74));
  }

  recordBuild(word, delta = 0.34) {
    const a = this.getAngles(word);
    a.build = Math.min(0.95, a.build + delta);
    this._emit();
  }

  recordHeard(word) {
    const a = this.getAngles(word);
    a.hear = Math.min(0.96, a.hear + 0.26);
    this._emit();
  }

  recordPlainRecall(word, elapsedMs, siblings = []) {
    const a = this.getAngles(word);
    a.lastMs = Math.round(elapsedMs);
    const boost = elapsedMs < 1900 ? 0.56 : elapsedMs < 3900 ? 0.40 : 0.26;
    a.recall = Math.min(1.0, a.recall + boost);
    a.read = Math.min(1.0, a.read + boost * 0.95);
    a.build = Math.min(1.0, Math.max(a.build, 0.76));
    a.family = Math.min(1.0, a.family + 0.34);

    // Ripple family transfer across the other 青 siblings!
    for (const sib of siblings) {
      if (sib === word) continue;
      const sa = this.getAngles(sib);
      sa.family = Math.min(0.96, sa.family + 0.20);
    }

    this._emit();
    return {
      fluency: this.getFluency(word),
      scaffolding: this.getScaffolding(word),
      band: elapsedMs < 1900 ? 'Instant' : elapsedMs < 3900 ? 'Steady' : 'Building',
      srsHint:
        elapsedMs < 1900
          ? 'Ready for longer plain-print intervals'
          : elapsedMs < 3900
            ? 'Solid recall — keep in active print rotation'
            : 'Settling in — revisit soon in plain print',
    };
  }
}
