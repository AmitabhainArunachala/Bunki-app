// Live Learner Knowledge Graph Engine for BUNKI · 境 (SAKAI)
// Tracks radical, spine, kanji, confusion edge, and +1 compound mastery with real compounding unlocks.

const STORAGE_KEY = 'bunki.sakai.v1';

export const SENTENCES = [
  {
    id: 's0',
    numeral: '一',
    title: '組織の記憶',
    english: 'Where does an organization keep its memory? Even after people leave, only the way of doing things remains.',
    segments: [
      { word: '組織' },
      { text: 'は、記憶をどこに置くのか。' },
      { br: true },
      { text: '人が去っても、やり方だけは残る。' }
    ]
  },
  {
    id: 's1',
    numeral: '二',
    title: '組織と職責',
    english: 'Within a complex organization, you become deeply aware of your own responsibilities.',
    segments: [
      { text: '複雑な' },
      { word: '組織' },
      { text: 'の中で、自分の' },
      { word: '職責' },
      { text: 'を深く' },
      { word: '意識' },
      { text: 'する。' }
    ]
  },
  {
    id: 's2',
    numeral: '三',
    title: '職人と織物',
    english: 'Years of experience give rise to an artisan\u2019s sure perception and the beauty of woven cloth.',
    segments: [
      { text: '長年の経験が、' },
      { word: '職人' },
      { text: 'の確かな' },
      { word: '認識' },
      { text: 'と' },
      { word: '織物' },
      { text: 'の美を生む。' }
    ]
  },
  {
    id: 's3',
    numeral: '四',
    title: '常識と職業',
    english: 'Knowledge that questions convention opens the door to a new vocation.',
    segments: [
      { word: '常識' },
      { text: 'を疑う' },
      { word: '知識' },
      { text: 'こそ、新しい' },
      { word: '職業' },
      { text: 'の扉を開く。' }
    ]
  }
];

export const COMPOUNDS = [
  {
    word: '組織',
    reading: 'そしき',
    meaning: 'organization · structure',
    kanji: ['組', '織'],
    primaryKanji: '織',
    slotIndex: 1,
    clue: '組＿',
    sentenceId: 's0',
    snippet: '組織は、記憶をどこに置くのか。人が去っても、やり方だけは残る。'
  },
  {
    word: '織物',
    reading: 'おりもの',
    meaning: 'woven textile · fabric',
    kanji: ['織'],
    primaryKanji: '織',
    slotIndex: 0,
    clue: '＿物',
    sentenceId: 's2',
    snippet: '長年の経験が、職人の確かな認識と織物の美を生む。'
  },
  {
    word: '組織図',
    reading: 'そしきず',
    meaning: 'organization chart',
    kanji: ['組', '織'],
    primaryKanji: '織',
    slotIndex: 1,
    clue: '組＿図',
    sentenceId: 's1',
    snippet: '新しい体制に合わせて、全社の組織図を描き直した。'
  },
  {
    word: '知識',
    reading: 'ちしき',
    meaning: 'knowledge · insight',
    kanji: ['識'],
    primaryKanji: '識',
    slotIndex: 1,
    clue: '知＿',
    sentenceId: 's3',
    snippet: '常識を疑う知識こそ、新しい職業の扉を開く。'
  },
  {
    word: '意識',
    reading: 'いしき',
    meaning: 'consciousness · awareness',
    kanji: ['識'],
    primaryKanji: '識',
    slotIndex: 1,
    clue: '意＿',
    sentenceId: 's1',
    snippet: '複雑な組織の中で、自分の職責を深く意識する。'
  },
  {
    word: '認識',
    reading: 'にんしき',
    meaning: 'recognition · perception',
    kanji: ['識'],
    primaryKanji: '識',
    slotIndex: 1,
    clue: '認＿',
    sentenceId: 's2',
    snippet: '長年の経験が、職人の確かな認識と織物の美を生む。'
  },
  {
    word: '常識',
    reading: 'じょうしき',
    meaning: 'common sense · convention',
    kanji: ['識'],
    primaryKanji: '識',
    slotIndex: 1,
    clue: '常＿',
    sentenceId: 's3',
    snippet: '常識を疑う知識こそ、新しい職業の扉を開く。'
  },
  {
    word: '職業',
    reading: 'しょくぎょう',
    meaning: 'occupation · vocation',
    kanji: ['職'],
    primaryKanji: '職',
    slotIndex: 0,
    clue: '＿業',
    sentenceId: 's3',
    snippet: '常識を疑う知識こそ、新しい職業の扉を開く。'
  },
  {
    word: '職人',
    reading: 'しょくにん',
    meaning: 'artisan · master craftsperson',
    kanji: ['職'],
    primaryKanji: '職',
    slotIndex: 0,
    clue: '＿人',
    sentenceId: 's2',
    snippet: '長年の経験が、職人の確かな認識と織物の美を生む。'
  },
  {
    word: '職責',
    reading: 'しょくせき',
    meaning: 'duty · responsibility of post',
    kanji: ['職'],
    primaryKanji: '職',
    slotIndex: 0,
    clue: '＿責',
    sentenceId: 's1',
    snippet: '複雑な組織の中で、自分の職責を深く意識する。'
  }
];

export const COMPOUND_BY_WORD = Object.fromEntries(COMPOUNDS.map((c) => [c.word, c]));

export const CONFUSION_PAIRS = [
  { id: '職↔識', a: '職', b: '識', hint: 'Ear (耳) answers a vocation; Speech (言) discerns truth.' },
  { id: '織↔識', a: '織', b: '識', hint: 'Thread (糸) weaves structure; Speech (言) names knowledge.' },
  { id: '職↔織', a: '職', b: '織', hint: 'Ear (耳) holds an office or craft; Thread (糸) binds cloth and groups.' }
];

export const PRESETS = {
  n2: {
    id: 'n2',
    label: 'N2 Frontier',
    shortDesc: 'Knows 糸·言·耳·組 + 知識·意識 · active confusion across 織 / 識 / 職',
    radicals: { '糸': 1.0, '言': 1.0, '耳': 1.0 },
    spines: { '戠': 0.52, '且': 0.9 },
    kanji: { '組': 0.94, '織': 0.36, '識': 0.56, '職': 0.28 },
    edges: { '職↔識': 0.88, '織↔識': 0.72, '職↔織': 0.64 },
    compounds: {
      '組織': 'frontier',
      '織物': 'frontier',
      '組織図': 'frontier',
      '知識': 'known',
      '意識': 'known',
      '認識': 'frontier',
      '常識': 'frontier',
      '職業': 'frontier',
      '職人': 'frontier',
      '職責': 'frontier'
    }
  },
  early: {
    id: 'early',
    label: 'Early Explorer',
    shortDesc: 'Knows radicals 糸·言·耳 · entire 戠 phonetic family uncharted',
    radicals: { '糸': 0.9, '言': 0.9, '耳': 0.85 },
    spines: { '戠': 0.14, '且': 0.25 },
    kanji: { '組': 0.32, '織': 0.12, '識': 0.14, '職': 0.1 },
    edges: { '職↔識': 0.95, '織↔識': 0.92, '職↔織': 0.9 },
    compounds: {
      '組織': 'locked',
      '織物': 'frontier',
      '組織図': 'locked',
      '知識': 'frontier',
      '意識': 'locked',
      '認識': 'locked',
      '常識': 'locked',
      '職業': 'frontier',
      '職人': 'locked',
      '職責': 'locked'
    }
  },
  mastery: {
    id: 'mastery',
    label: 'High Mastery',
    shortDesc: 'Family mostly sealed · final polish on 織物 and 職責 edge',
    radicals: { '糸': 1.0, '言': 1.0, '耳': 1.0 },
    spines: { '戠': 0.96, '且': 1.0 },
    kanji: { '組': 1.0, '織': 0.86, '識': 0.96, '職': 0.84 },
    edges: { '職↔識': 0.16, '織↔識': 0.12, '職↔織': 0.54 },
    compounds: {
      '組織': 'known',
      '織物': 'frontier',
      '組織図': 'known',
      '知識': 'known',
      '意識': 'known',
      '認識': 'known',
      '常識': 'known',
      '職業': 'known',
      '職人': 'known',
      '職責': 'frontier'
    }
  }
};

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export class KnowledgeGraph {
  constructor() {
    this.listeners = new Set();
    this.state = this._load();
  }

  _createFromPreset(presetId) {
    const preset = PRESETS[presetId] || PRESETS.n2;
    return {
      presetId: preset.id,
      radicals: deepClone(preset.radicals),
      spines: deepClone(preset.spines),
      kanji: deepClone(preset.kanji),
      edges: deepClone(preset.edges),
      compounds: deepClone(preset.compounds),
      fsrs: presetId === 'mastery'
        ? { '組': 42.0, '織': 14.5, '識': 28.0, '職': 12.2 }
        : presetId === 'early'
          ? { '組': 1.2, '織': 0.4, '識': 0.5, '職': 0.4 }
          : { '組': 18.4, '織': 1.4, '識': 3.2, '職': 1.1 },
      streak: 0,
      forgedCount: 0,
      recentUnlocked: [],
      rematchQueue: []
    };
  }

  _load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.kanji && parsed.compounds && parsed.edges) {
          return parsed;
        }
      }
    } catch (_) {
      // Ignore storage failures in restricted contexts
    }
    return this._createFromPreset('n2');
  }

  _save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch (_) {
      // Ignore storage quota errors
    }
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _emit(event = { type: 'update' }) {
    this._save();
    for (const fn of this.listeners) {
      fn(this.state, event);
    }
  }

  applyPreset(presetId) {
    this.state = this._createFromPreset(presetId);
    this._emit({ type: 'preset', presetId: this.state.presetId });
  }

  reset() {
    this.applyPreset(this.state.presetId || 'n2');
  }

  getKanjiStatus(char) {
    const score = this.state.kanji[char] ?? 0;
    if (score >= 0.85) return 'known';
    if (score >= 0.25) return 'frontier';
    return 'locked';
  }

  getKanjiMastery(char) {
    return this.state.kanji[char] ?? 0;
  }

  getEdgeTension(edgeId) {
    return this.state.edges[edgeId] ?? 0;
  }

  isEdgeActive(edgeId) {
    return (this.state.edges[edgeId] ?? 0) >= 0.38;
  }

  getActiveEdgesForKanji(char) {
    return CONFUSION_PAIRS.filter(
      (p) => (p.a === char || p.b === char) && this.isEdgeActive(p.id)
    );
  }

  getCompoundStatus(word) {
    return this.state.compounds[word] || 'locked';
  }

  getCompoundsForKanji(char) {
    return COMPOUNDS.filter((c) => c.primaryKanji === char || c.kanji.includes(char));
  }

  getUnlockableCompoundsForKanji(char) {
    return COMPOUNDS.filter(
      (c) => (c.primaryKanji === char || c.kanji.includes(char)) && this.getCompoundStatus(c.word) !== 'known'
    );
  }

  /**
   * Resolves a kanji edge (typically after a Forge snap or direct seal).
   * Raises kanji mastery, calms attached confusion edges, and compounds +1 compounds into Known territory.
   * Returns exact ripple details for animations and banners.
   */
  resolveEdge(kanjiChar, solvedWord = null) {
    const prevTerritory = this.getTelemetry().territoryPct;
    const prevMastery = this.state.kanji[kanjiChar] ?? 0;

    // Elevate kanji mastery decisively into sealed territory
    this.state.kanji[kanjiChar] = Math.min(1.0, Math.max(0.92, prevMastery + 0.56));
    this.state.spines['戠'] = Math.min(1.0, (this.state.spines['戠'] ?? 0.4) + 0.16);
    if (kanjiChar === '組') {
      this.state.spines['且'] = 1.0;
    }

    // Calm confusion edges touching this kanji (stronger drop if sibling is also known)
    const calmedEdges = [];
    for (const pair of CONFUSION_PAIRS) {
      if (pair.a === kanjiChar || pair.b === kanjiChar) {
        const sibling = pair.a === kanjiChar ? pair.b : pair.a;
        const before = this.state.edges[pair.id] ?? 0;
        const siblingKnown = (this.state.kanji[sibling] ?? 0) >= 0.85;
        const next = siblingKnown ? Math.max(0.08, before - 0.68) : Math.max(0.18, before - 0.48);
        this.state.edges[pair.id] = Number(next.toFixed(2));
        if (before >= 0.38 && next < 0.38) {
          calmedEdges.push(pair.id);
        }
      }
    }

    // Compounding unlocks: illuminate +1 compounds anchored by this kanji!
    const newlyUnlocked = [];
    const newlyFrontier = [];

    for (const comp of COMPOUNDS) {
      const status = this.state.compounds[comp.word];
      if (comp.word === solvedWord && status !== 'known') {
        this.state.compounds[comp.word] = 'known';
        newlyUnlocked.push(comp.word);
        continue;
      }
      if (comp.primaryKanji === kanjiChar) {
        // Check if all constituent family kanji are ready
        const prereqReady = comp.kanji.every((k) => (this.state.kanji[k] ?? 0) >= 0.3);
        if (status !== 'known' && prereqReady) {
          this.state.compounds[comp.word] = 'known';
          newlyUnlocked.push(comp.word);
        } else if (status === 'locked') {
          this.state.compounds[comp.word] = 'frontier';
          newlyFrontier.push(comp.word);
        }
      } else if (status === 'locked') {
        // Solving one 戠 sibling warms the other siblings' compounds to frontier!
        if (['織', '識', '職'].includes(kanjiChar) && comp.kanji.includes(comp.primaryKanji)) {
          this.state.compounds[comp.word] = 'frontier';
          newlyFrontier.push(comp.word);
        }
      }
    }

    this.state.streak = (this.state.streak || 0) + 1;
    this.state.forgedCount = (this.state.forgedCount || 0) + 1;
    this.state.recentUnlocked = newlyUnlocked;

    // Remove satisfied rematches
    this.state.rematchQueue = (this.state.rematchQueue || []).filter(
      (item) => item.word !== solvedWord && item.targetKanji !== kanjiChar
    );

    // Also track FSRS stability (days) per kanji so Plain-Type Probes visibly update real memory stability!
    this.state.fsrs = this.state.fsrs || { '組': 18.4, '織': 1.4, '識': 3.2, '職': 1.1 };
    const prevStability = this.state.fsrs[kanjiChar] ?? 1.2;
    const nextStability = Number((prevStability * 3.4 + 2.4).toFixed(1));
    this.state.fsrs[kanjiChar] = nextStability;

    const nextTerritory = this.getTelemetry().territoryPct;
    const ripple = {
      kanji: kanjiChar,
      solvedWord,
      newlyUnlocked,
      newlyFrontier,
      calmedEdges,
      prevTerritory,
      nextTerritory,
      prevStability,
      nextStability
    };

    this._emit({ type: 'resolve', ripple });
    return ripple;
  }

  /**
   * Records a confusion slip in Forge: strengthens the exact pair edge and schedules a crisp rematch.
   */
  recordConfusion(targetKanji, chosenKanji, word) {
    this.state.streak = 0;
    const pair = CONFUSION_PAIRS.find(
      (p) => (p.a === targetKanji && p.b === chosenKanji) || (p.a === chosenKanji && p.b === targetKanji)
    );
    if (pair) {
      this.state.edges[pair.id] = Math.min(1.0, Number(((this.state.edges[pair.id] ?? 0.5) + 0.22).toFixed(2)));
    }
    // Slight dip on target kanji so edge stays alive until nailed
    this.state.kanji[targetKanji] = Math.max(0.24, Number(((this.state.kanji[targetKanji] ?? 0.4) - 0.1).toFixed(2)));

    // Schedule rematch cleanly 1 beat later
    const queue = this.state.rematchQueue || [];
    if (!queue.some((q) => q.word === word)) {
      queue.push({ word, targetKanji, confusedWith: chosenKanji });
      this.state.rematchQueue = queue;
    }

    const result = {
      targetKanji,
      chosenKanji,
      word,
      pairId: pair ? pair.id : `${targetKanji}↔${chosenKanji}`,
      hint: pair ? pair.hint : ''
    };
    this._emit({ type: 'confusion', result });
    return result;
  }

  /**
   * Reopens a kanji to active frontier so a learner can re-drill or test live graph updates.
   */
  reopenEdge(kanjiChar) {
    this.state.kanji[kanjiChar] = 0.34;
    for (const pair of CONFUSION_PAIRS) {
      if (pair.a === kanjiChar || pair.b === kanjiChar) {
        this.state.edges[pair.id] = 0.78;
      }
    }
    for (const comp of COMPOUNDS) {
      if (comp.primaryKanji === kanjiChar) {
        this.state.compounds[comp.word] = 'frontier';
      }
    }
    this.state.recentUnlocked = [];
    this._emit({ type: 'reopen', kanji: kanjiChar });
  }

  /**
   * Builds a prioritized Forge challenge queue strictly from active unresolved edges and +1 frontier compounds.
   */
  getForgeQueue(focusKanji = null) {
    const shokuFamily = COMPOUNDS.filter((c) => ['織', '識', '職'].includes(c.primaryKanji));
    const scored = shokuFamily.map((comp) => {
      const compStatus = this.getCompoundStatus(comp.word);
      const kanjiMastery = this.getKanjiMastery(comp.primaryKanji);
      const activeEdges = this.getActiveEdgesForKanji(comp.primaryKanji).length;
      const isRematch = (this.state.rematchQueue || []).some((q) => q.word === comp.word);

      let priority = 0;
      if (isRematch) priority += 120;
      if (focusKanji && comp.primaryKanji === focusKanji) priority += 55;
      if (compStatus === 'frontier') priority += 40;
      if (compStatus === 'locked') priority += 26;
      if (compStatus === 'known') priority -= 25;
      priority += activeEdges * 14;
      priority += Math.round((1 - kanjiMastery) * 28);

      return { ...comp, priority, isRematch, compStatus };
    });

    scored.sort((a, b) => b.priority - a.priority);
    return scored;
  }

  getTelemetry() {
    const knownCompounds = COMPOUNDS.filter((c) => this.state.compounds[c.word] === 'known').length;
    const frontierCompounds = COMPOUNDS.filter((c) => this.state.compounds[c.word] === 'frontier').length;
    const activeEdges = CONFUSION_PAIRS.filter((p) => this.isEdgeActive(p.id)).length;
    const sealedKanji = ['組', '織', '識', '職'].filter((k) => this.getKanjiStatus(k) === 'known').length;

    const kanjiWeight = (['組', '織', '識', '職'].reduce((sum, k) => sum + (this.state.kanji[k] ?? 0), 0) / 4) * 0.4;
    const compWeight = (knownCompounds / COMPOUNDS.length) * 0.45;
    const edgeWeight = ((CONFUSION_PAIRS.length - activeEdges) / CONFUSION_PAIRS.length) * 0.15;
    const territoryPct = Math.round((kanjiWeight + compWeight + edgeWeight) * 100);

    return {
      territoryPct,
      knownCompounds,
      frontierCompounds,
      totalCompounds: COMPOUNDS.length,
      activeEdges,
      totalEdges: CONFUSION_PAIRS.length,
      sealedKanji,
      totalKanji: 4,
      streak: this.state.streak || 0
    };
  }
}
