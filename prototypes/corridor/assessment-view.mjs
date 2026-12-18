/** JLPT room. Persistence and editorial admission belong to the host.
 * All exam/source strings are text nodes, including private imported content. */
const SKILLS = { vocabulary: ['文字・語彙', 'Vocabulary'], grammar: ['文法', 'Grammar'],
  reading: ['読解', 'Reading'], listening: ['聴解', 'Listening'] };
const PAPER_LABEL_EN = {
  '言語知識（文字・語彙・文法）・読解': 'Language knowledge (vocabulary & grammar) · Reading',
  '言語知識（文字・語彙・文法）': 'Language knowledge (vocabulary & grammar)',
  '言語知識（文字・語彙）': 'Language knowledge (vocabulary)',
  '言語知識（文法）': 'Grammar', '言語知識': 'Language knowledge',
  '言語知識（文法）・読解': 'Grammar · Reading', '聴解': 'Listening', '読解': 'Reading',
};
const LENGTHS = { short: ['ショート', 'Short'], medium: ['ミディアム', 'Medium'], full: ['フル模試', 'Full mock'] };
const node = (tag, className, text) => {
  const result = document.createElement(tag);
  if (className) result.className = className;
  if (text !== undefined) result.textContent = text;
  return result;
};
const button = (text, id, run, className = 'chip') => {
  const result = node('button', className, text); result.type = 'button';
  if (id) result.id = id;
  result.addEventListener('click', run); return result;
};
const digest = async bytes => [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
  .map(value => value.toString(16).padStart(2, '0')).join('');
async function mediaSource(bytes, mimeType) {
  // Keep playback usable if connectivity changes after preparation. WebKit can
  // stop resolving an already-created Blob URL when its network goes offline.
  const value = new Uint8Array(bytes), parts = [];
  for (let offset = 0; offset < value.length; offset += 32768)
    parts.push(String.fromCharCode(...value.subarray(offset, offset + 32768)));
  return `data:${mimeType};base64,${btoa(parts.join(''))}`;
}
// Printed features of a real paper, carried as private-use marks in its text (see
// tools/assessment/official-paper.mjs): underline, ruby base/reading, a boxed item number.
const PAPER_MARKS = /[\uE000-\uE006]/u;
function paperNodes(text) {
  const fragment = document.createDocumentFragment();
  let target = fragment, buffer = '';
  const flush = () => { if (buffer) { target.append(document.createTextNode(buffer)); buffer = ''; } };
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === '\uE000') { flush(); const span = node('span', 'paper-underline'); fragment.append(span); target = span; }
    else if (char === '\uE001') { flush(); target = fragment; }
    else if (char === '\uE002') {
      flush();
      const split = text.indexOf('\uE003', index), close = text.indexOf('\uE004', split);
      if (split < 0 || close < 0) continue;
      const ruby = document.createElement('ruby');
      ruby.append(document.createTextNode(text.slice(index + 1, split)), node('rt', '', text.slice(split + 1, close)));
      target.append(ruby); index = close;
    } else if (char === '\uE005') {
      flush();
      const close = text.indexOf('\uE006', index);
      if (close < 0) continue;
      target.append(node('span', 'paper-box', text.slice(index + 1, close))); index = close;
    } else if (!PAPER_MARKS.test(char)) buffer += char;
  }
  flush(); return fragment;
}
const paperPlain = text => text.replace(/\uE002([^\uE003]*)\uE003[^\uE004]*\uE004/gu, '$1').replace(/[\uE000-\uE006]/gu, '');
const minutes = ms => Math.max(0, Math.ceil(ms / 60_000));
const clockText = ms => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
/** Display structure comes from the retained item; no answer key is read. */
function assessmentQuestionLayout(form, question) {
  const groups = [];
  for (const item of form.items) {
    if (groups.at(-1)?.task !== item.task || groups.at(-1)?.skill !== item.skill)
      groups.push({ task: item.task, skill: item.skill, ids: [] });
    groups.at(-1).ids.push(item.id);
  }
  const lines = question.prompt.split('\n');
  return { group: groups.findIndex(row => row.ids.includes(question.id)) + 1,
    number: form.items.findIndex(item => item.id === question.id) + 1,
    task: DAIMON[question.task]?.[0] || SKILLS[question.skill]?.[0] || '',
    instruction: lines.length > 1 ? lines.shift().replace(/【[\s\u3000]*】/gu, '＿＿＿') : '',
    text: lines.join('\n'), fullLength: form.scope === 'full-candidate' };
}

/* ---------------------------------------------------------------- the paper
 * A JLPT form sits the way the printed paper does: its 試験科目 (paper), 問題 headers with the
 * official instruction, one continuous item number per paper, underlined targets, （ ） blanks
 * and the ★ row. Wording is the 2018 公式問題集 booklets' (N1–N3 〜なさい, N4/N5 〜てください,
 * their spacing kept). Only an information-retrieval header is ours: the paper names its own
 * document (右のページは、…である。). Rendering never changes an item: its prompt, options and
 * key stay the exact form version. */
export const DAIMON = Object.freeze({
  'kanji-reading': ['漢字読み', 'Kanji reading'], orthography: ['表記', 'Orthography'],
  'word-formation': ['語形成', 'Word formation'], 'contextual-expression': ['文脈規定', 'Words in context'],
  paraphrase: ['言い換え類義', 'Paraphrase'], usage: ['用法', 'Usage'],
  'grammar-form': ['文法形式の判断', 'Grammar form'], 'sentence-composition': ['文の組み立て', 'Sentence building (★)'],
  'text-grammar': ['文章の文法', 'Text grammar'], 'short-reading': ['内容理解（短文）', 'Short passages'],
  'mid-reading': ['内容理解（中文）', 'Mid-size passages'], 'long-reading': ['内容理解（長文）', 'Long passage'],
  'integrated-reading': ['統合理解', 'Integrated reading'], 'claim-reading': ['主張理解（長文）', 'Thematic reading'],
  'information-retrieval': ['情報検索', 'Information retrieval'],
});
const ONE_TO_FOUR = '１・２・３・４';
const WIDE = n => String(n).replace(/[0-9]/gu, d => String.fromCharCode(0xff10 + Number(d)));
// segments: strings are text; {u} an underlined blank, {b} a （ ） blank, {star} the ★ slot, {box} a numbered gap
const U = { kind: 'underline' }, B = { kind: 'blank' }, STAR = { kind: 'star' };
const box = n => ({ kind: 'box', n });
const counted = (ctx, one, two, many) => ctx.passages <= 1 ? one : ctx.passages === 2 ? two : many(ctx.passages);
// text grammar names its numbered gaps: [41]から[45]の中に…; one gap [41]に…; a gap printed in the stem （ ）に…
const gapRange = (ctx, from, within) => ctx.first === undefined ? [B] : ctx.first === ctx.last ? [box(ctx.first)]
  : [box(ctx.first), from, box(ctx.last), ...(within ? [within] : [])];
const INSTRUCTIONS = {
  // N1 and N2 share the paper's wording; N1 text grammar reads 趣旨を踏まえて, N2 内容を考えて.
  upper: (level) => ({
    'kanji-reading': () => [U, `の言葉の読み方として最もよいものを、${ONE_TO_FOUR}から一つ選びなさい。`],
    orthography: () => [U, `の言葉を漢字で書くとき、最もよいものを${ONE_TO_FOUR}から一つ選びなさい。`],
    'word-formation': () => [B, `に入れるのに最もよいものを、${ONE_TO_FOUR}から一つ選びなさい。`],
    'contextual-expression': () => [B, `に入れるのに最もよいものを、${ONE_TO_FOUR}から一つ選びなさい。`],
    paraphrase: () => [U, `の言葉に意味が最も近いものを、${ONE_TO_FOUR}から一つ選びなさい。`],
    usage: () => [`次の言葉の使い方として最もよいものを、${ONE_TO_FOUR}から一つ選びなさい。`],
    'grammar-form': () => ['次の文の', B, `に入れるのに最もよいものを、${ONE_TO_FOUR}から一つ選びなさい。`],
    'sentence-composition': () => ['次の文の', STAR, `に入る最もよいものを、${ONE_TO_FOUR}から一つ選びなさい。`],
    'text-grammar': ctx => [`次の文章を読んで、文章全体の${level === 'N1' ? '趣旨を踏まえて' : '内容を考えて'}、`,
      ...gapRange(ctx, 'から', 'の中'), `に入る最もよいものを、${ONE_TO_FOUR}から一つ選びなさい。`],
    'short-reading': ctx => [`${counted(ctx, '次の文章', '次の（１）と（２）の文章', n => `次の（１）から（${WIDE(n)}）の文章`)}を読んで、後の問いに対する答えとして最もよいものを、${ONE_TO_FOUR}から一つ選びなさい。`],
    'mid-reading': ctx => [`${counted(ctx, '次の文章', '次の（１）と（２）の文章', n => `次の（１）から（${WIDE(n)}）の文章`)}を読んで、後の問いに対する答えとして最もよいものを、${ONE_TO_FOUR}から一つ選びなさい。`],
    'long-reading': () => [`次の文章を読んで、後の問いに対する答えとして最もよいものを、${ONE_TO_FOUR}から一つ選びなさい。`],
    'integrated-reading': () => [`次のＡとＢの文章を読んで、後の問いに対する答えとして最もよいものを、${ONE_TO_FOUR}から一つ選びなさい。`],
    'claim-reading': () => [`次の文章を読んで、後の問いに対する答えとして最もよいものを、${ONE_TO_FOUR}から一つ選びなさい。`],
    'information-retrieval': () => [`次の文書を読んで、下の問いに対する答えとして最もよいものを、${ONE_TO_FOUR}から一つ選びなさい。`],
  }),
  N3: () => ({
    'kanji-reading': () => [U, `のことばの読み方として最もよいものを、${ONE_TO_FOUR}から一つえらびなさい。`],
    orthography: () => [U, `のことばを漢字で書くとき、最もよいものを、${ONE_TO_FOUR}から一つえらびなさい。`],
    'contextual-expression': () => [B, `に入れるのに最もよいものを、${ONE_TO_FOUR}から一つえらびなさい。`],
    paraphrase: () => [U, `に意味が最も近いものを、${ONE_TO_FOUR}から一つえらびなさい。`],
    usage: () => [`つぎのことばの使い方として最もよいものを、${ONE_TO_FOUR}から一つえらびなさい。`],
    'grammar-form': () => ['つぎの文の', B, `に入れるのに最もよいものを、${ONE_TO_FOUR}から一つえらびなさい。`],
    'sentence-composition': () => ['つぎの文の', STAR, `に入る最もよいものを、${ONE_TO_FOUR}から一つえらびなさい。`],
    'text-grammar': ctx => ['つぎの文章を読んで、文章全体の内容を考えて、', ...gapRange(ctx, 'から', 'の中'),
      `に入る最もよいものを、${ONE_TO_FOUR}から一つえらびなさい。`],
    'short-reading': ctx => [`${counted(ctx, 'つぎの文章', 'つぎの（１）と（２）の文章', n => `つぎの（１）から（${WIDE(n)}）の文章`)}を読んで、質問に答えなさい。答えは、${ONE_TO_FOUR}から最もよいものを一つえらびなさい。`],
    'mid-reading': ctx => [`${counted(ctx, 'つぎの文章', 'つぎの（１）と（２）の文章', n => `つぎの（１）から（${WIDE(n)}）の文章`)}を読んで、質問に答えなさい。答えは、${ONE_TO_FOUR}から最もよいものを一つえらびなさい。`],
    'long-reading': () => [`つぎの文章を読んで、質問に答えなさい。答えは、${ONE_TO_FOUR}から最もよいものを一つえらびなさい。`],
    'information-retrieval': () => [`つぎの文書を読んで、下の質問に答えなさい。答えは、${ONE_TO_FOUR}から最もよいものを一つえらびなさい。`],
  }),
  lower: (level) => ({
    'kanji-reading': () => [U, `の ことばは ひらがなで どう かきますか。${ONE_TO_FOUR}から いちばん いい ものを ひとつ えらんで ください。`],
    orthography: () => [U, `の ことばは どう かきますか。${ONE_TO_FOUR}から いちばん いい ものを ひとつ えらんで ください。`],
    'contextual-expression': () => [B, `に ${level === 'N5' ? 'なにが はいりますか' : 'なにを いれますか'}。${ONE_TO_FOUR}から いちばん いい ものを ひとつ えらんで ください。`],
    paraphrase: () => [U, `の ぶんと だいたい おなじ いみの ぶんが あります。${ONE_TO_FOUR}から いちばん いい ものを ひとつ えらんで ください。`],
    usage: () => [`つぎの ことばの つかいかたで いちばん いい ものを ${ONE_TO_FOUR}から ひとつ えらんで ください。`],
    'grammar-form': () => [B, `に 何を 入れますか。${ONE_TO_FOUR}から いちばん いい ものを 一つ えらんで ください。`],
    'sentence-composition': () => [STAR, `に 入る ものは どれですか。${ONE_TO_FOUR}から いちばん いい ものを 一つ えらんで ください。`],
    'text-grammar': ctx => [...gapRange(ctx, 'から', ''), level === 'N5'
      ? `に 何を 入れますか。ぶんしょうの いみを かんがえて、${ONE_TO_FOUR}から いちばん いい ものを 一つ えらんで ください。`
      : `に 何を 入れますか。文章の 意味を 考えて、${ONE_TO_FOUR}から いちばん いい ものを 一つ えらんで ください。`],
    'short-reading': ctx => [level === 'N5'
      ? `${counted(ctx, 'つぎの', 'つぎの （１）と（２）の', n => `つぎの （１）から（${WIDE(n)}）の`)} ぶんしょうを 読んで、しつもんに こたえて ください。こたえは、${ONE_TO_FOUR}から いちばん いい ものを 一つ えらんで ください。`
      : `${counted(ctx, 'つぎの文章', 'つぎの（１）と（２）の文章', n => `つぎの（１）から（${WIDE(n)}）の文章`)}を読んで、質問に答えてください。答えは、${ONE_TO_FOUR}から、いちばんいいものを一つえらんでください。`],
    'mid-reading': () => [level === 'N5'
      ? `つぎの ぶんしょうを 読んで、しつもんに こたえて ください。こたえは、${ONE_TO_FOUR}から いちばん いい ものを 一つ えらんで ください。`
      : `つぎの文章を読んで、質問に答えてください。答えは、${ONE_TO_FOUR}から、いちばんいいものを一つえらんでください。`],
    'information-retrieval': () => [level === 'N5'
      ? `つぎの ページを 見て、下の しつもんに こたえて ください。こたえは、${ONE_TO_FOUR}から いちばん いい ものを 一つ えらんで ください。`
      : `つぎのページを見て、下の質問に答えてください。答えは、${ONE_TO_FOUR}から、いちばんいいものを一つえらんでください。`],
  }),
};
/** The official instruction for one 大問, as segments; null for a task this level's paper lacks. */
export function officialInstruction(level, task, context = {}) {
  const table = level === 'N1' || level === 'N2' ? INSTRUCTIONS.upper(level)
    : level === 'N3' ? INSTRUCTIONS.N3() : level === 'N4' || level === 'N5' ? INSTRUCTIONS.lower(level) : null;
  // a compact practice task (not an official 大問) reads like one passage with its questions
  const make = table?.[task] ?? (/^compact-/u.test(task) ? table?.['claim-reading'] ?? table?.['mid-reading'] : null);
  return make ? make({ passages: 1, ...context }) : null;
}
const mondaiLabel = (level, number) => `${level === 'N4' || level === 'N5' ? 'もんだい' : '問題'}${WIDE(number)}`;

/** Marks in authored text, as segments: 【X】 an underlined target (【 】 an underlined
 * blank), （ ） a blank, ＿★＿ the star slot, ＿＿＿ a slot, and （n） a numbered gap when
 * `gaps` maps it to a paper number. */
export function paperSegments(text, { gaps = null } = {}) {
  const segments = [];
  const pattern = /【([^】]*)】|（[\u3000 ]+）|＿★＿|＿＿＿|_{2,}|★|（([０-９0-9]+)）/gu;
  let at = 0;
  for (const match of text.matchAll(pattern)) {
    const [whole, target, gap] = match;
    let segment;
    if (target !== undefined) segment = target.trim() ? { kind: 'target', text: target } : U;
    else if (whole === '＿★＿' || whole === '★') segment = STAR;
    else if (whole === '＿＿＿' || whole.startsWith('_')) segment = { kind: 'slot' };
    else if (gap !== undefined) {
      const n = Number(gap.normalize('NFKC'));
      if (!gaps?.has(n)) continue;
      segment = box(gaps.get(n));
    } else segment = B;
    if (match.index > at) segments.push(text.slice(at, match.index));
    segments.push(segment);
    at = match.index + whole.length;
  }
  if (at < text.length) segments.push(text.slice(at));
  return segments;
}
const PASSAGE_TASKS = new Set(['text-grammar', 'short-reading', 'mid-reading', 'long-reading',
  'integrated-reading', 'claim-reading', 'information-retrieval']);
/** The printed stem: an item's own instruction line is replaced by its 問題 header. */
export function paperStem(item) {
  // a gap numbered in its passage prints as the item number alone
  if (item.task === 'text-grammar' && item.passages.length) return [];
  const lines = item.prompt.split('\n');
  const stem = (PASSAGE_TASKS.has(item.task) && item.passages.length) || /^compact-/u.test(item.task) || lines.length < 2
    ? item.prompt : lines.slice(1).join('\n');
  // 用法 prints the word itself as the stem, not underlined: 【手際】, or 「携わる」の使い方として…
  if (item.task === 'usage')
    return [{ kind: 'word', text: stem.match(/^「(.+?)」の使い方/u)?.[1] ?? stem.replace(/^【(.*)】$/u, '$1') }];
  return paperSegments(stem);
}
/** Whether the printed stem leaves out the item's own first line, its authored instruction. */
const paperStemDropsLine = item => !(item.task === 'text-grammar' && item.passages.length) &&
  !((PASSAGE_TASKS.has(item.task) && item.passages.length) || /^compact-/u.test(item.task) || item.prompt.split('\n').length < 2);
/** The text-grammar gap an item asks about: 「文章の（２）に…」 → 2. */
const textGrammarGap = item => {
  const gap = item.task === 'text-grammar' ? item.prompt.match(/（([０-９0-9]+)）/u)?.[1] : null;
  return gap ? Number(gap.normalize('NFKC')) : null;
};

/** One paper (試験科目) laid out: 問題 groups in order and each item's continuous number. */
export function paperLayout(form, blockId) {
  const block = form.timingBlocks.find(row => row.id === blockId);
  if (!block) throw new Error(`paper-layout: no block ${blockId}`);
  const items = block.sectionIds.flatMap(id => form.sections.find(row => row.id === id).itemIds)
    .map(id => form.items.find(row => row.id === id));
  const groups = [], byItem = new Map();
  items.forEach((item, index) => {
    let group = groups.at(-1);
    if (group?.task !== item.task) {
      group = { mondai: groups.length + 1, task: item.task, itemIds: [], numbers: [], passageIds: [] };
      groups.push(group);
    }
    group.itemIds.push(item.id); group.numbers.push(index + 1);
    for (const reference of item.passages) if (!group.passageIds.includes(reference.id)) group.passageIds.push(reference.id);
    byItem.set(item.id, { number: index + 1, group });
  });
  for (const group of groups) {
    if (group.task !== 'text-grammar' || !group.passageIds.length) continue;
    group.gaps = new Map(group.itemIds.map((id, index) => [textGrammarGap(form.items.find(row => row.id === id)), group.numbers[index]]));
  }
  return { blockId, paper: block.authority.kind === 'official-fact' ? block.authority.blockId : null, groups, byItem };
}

/** Raw results by the official 得点区分, with the published facts beside them. No conversion. */
export function officialSectionResults(facts, form, scoreItems) {
  return facts.sections.map(section => {
    const rows = scoreItems.filter(row => section.skills.includes(row.skill));
    const byTask = [];
    for (const row of rows) {
      const task = form.items.find(item => item.id === row.itemId)?.task;
      let entry = byTask.find(value => value.task === task);
      if (!entry) byTask.push(entry = { task, correct: 0, total: 0 });
      entry.total += 1; if (row.result === 'correct') entry.correct += 1;
    }
    return { ...section, total: rows.length, correct: rows.filter(row => row.result === 'correct').length, byTask };
  });
}

// BEGIN reading-facts/view
// Generated reading facts. Only sealed question identity and admitted excerpts.
const bundledReadingRelease = {"edition":"805c2f59e12a6b95d6be40272e187c3f5c82c8a29e0d75cfef128dd19d29fb65","catalog":"5429dd6a04f8fb48a98ef07ac208e8faf6f258eeffff0a03348a74556f1428f2","dictionary":[["dict-v2/index.json","d20bb1fa3f968bd2f5e4e84c2ed0221fbd0d2d655f17dbc23713152995619b84"],["dict-v2/00.json","40bd35fc3605eed61db54b73e56e7fb9ca1ef670ba5d275acafc38d29a820685"],["dict-v2/01.json","e93dc8a5c97011032517db3a72e70975f632701dfd33971cb950d78e62ea03a6"],["dict-v2/02.json","9ac1638c2cb03d339ab51f8d8f736643e41e5a34a87e2ad3ce07b084e36c3d78"],["dict-v2/03.json","8a9ad35425e81e993aab8cf7ef45ab80f2c16fa98ced5f78c5284becad17b82c"],["dict-v2/04.json","f65ca5c79e78f977a8d7ea2d9646a463e975013dac8b8b859d85a94886f51e9b"],["dict-v2/05.json","6dec1f4c2fb2338093d7bb9d753ec8b00bb55fc62ab7fa39e600a812cca3aed5"],["dict-v2/06.json","1dd71f8cb516c9d70afcb51c2242967c59d44bbd9b65b3785a34faf97e0de1bd"],["dict-v2/07.json","18f73ea54d406982efb862d10f5a480e069e097e085e8e8363cde57888eed033"],["dict-v2/08.json","d13729245a01e56a14351a81fc534e109759657fb0ecdbd474490ee95f2595e9"],["dict-v2/09.json","33ef6440ed4fccfcbe699e4649fe7b70a176b182e59ce727c3176e125b0fc10b"],["dict-v2/0a.json","373d58f021180ce13ee15224cd79000c2e8406518fc05e7fdaddf7c15890308d"],["dict-v2/0b.json","d83924999832a2a8f08dfa60756b6bab1eb0307070982eb1d281988195c5a287"],["dict-v2/0c.json","0c2744b3fea0cad6eb013278f9dd9b16643d73939b9897e9cd9a8041a5653a82"],["dict-v2/0d.json","c9124f3de90fc67f7c24d3ef4941896d3447f81d9f111607bc90f852e5365518"],["dict-v2/0e.json","4aba95e3b5185271ec61194e38ae67baed95e40104f2f5a8d96a748f735477b3"],["dict-v2/0f.json","4949be91842f41d4ee3026d76c99b66dd3cd34054844bcb912dbda218c8f39fa"]]};
const bundledReadingQuestions = {"f39ec8a0a058a090fdad8ec6d57a63c4af2f0aa5917f052363f2b5f51e6f57f9":["kairo-original-jlpt-n1-written-01:written-review","bunki-machine-check/1",["machine-check-v1:7dc6ee894e69ddd50039176fa72e58d92bc2346af645a1d6e06513f5b27edfd4"],{"a6cca50d5ed74240da4e849e78f2b7632b09b1b56786cc17010201ea4635f228":["kairo-original-jlpt-n1-written-01:q01","緩和"],"7f1768bbf8f9f826dd67bf6a94d5ecfefd96378f8888509745f6a93b97481136":["kairo-original-jlpt-n1-written-01:q02","賢明"],"33acb5762aa19d4eccc3ec4d710689cbb7e597ba26b9099874cd463659572dd6":["kairo-original-jlpt-n1-written-01:q03","趣旨"],"a3c2dd5bd8c1cfe95e7553deda84f77d700e7b09c6df2478e75e288dc82f4a77":["kairo-original-jlpt-n1-written-01:q04","名残"]}],"bb143cd86521c2f25c33904dbb5a6d2629cfd130e8308924847fb3acbc7100b3":["kairo-original-jlpt-n1-written-02:written-review","bunki-machine-check/1",["machine-check-v1:21d88521c44954bbd888f223b294b39e50a35224298d94a0154c9d050b2c0b2b"],{"7623bb7d642b18a6ab3a2add2815de56ab109d720a33161251c69a6e7b2dbe99":["kairo-original-jlpt-n1-written-02:q01","措置"],"cd74cdb8b73986c6aef6bddf4875ce105db1740a94d97442eb2fd43d16c4f5b0":["kairo-original-jlpt-n1-written-02:q02","培う"],"3cf882979a1f078bb3da4b3eed8f247e32d8f52b942f231bb322388b3ba759d9":["kairo-original-jlpt-n1-written-02:q03","顕著"],"24027b1fac16e01b12e5594541a748f79341f1767c44c5beda4934775d6c7920":["kairo-original-jlpt-n1-written-02:q04","兆し"]}],"d86463420406db0841f71d90ad4cb5f783a91702ee676f9223529212aceb2a84":["kairo-original-jlpt-n1-written-03:written-review","bunki-machine-check/1",["machine-check-v1:73213511235f1c51f948c6431cadd310f112db7cf4a409155285a897dab9ac52"],{"588bca90b7318db229c5fb57088828f9abf7cec22b9cddefd872dfaf173a6e65":["kairo-original-jlpt-n1-written-03:q01","懸念"],"7949ba06803e0b17a475e6207b42182493fdac5a86ccb6cde86f7d8975d80a2c":["kairo-original-jlpt-n1-written-03:q02","是正"],"5e416e9445b9e74219654ab797f99483d2db0117cf7a172c9ad1c2b29a7cff45":["kairo-original-jlpt-n1-written-03:q03","危ぶむ"],"33dc3e4d1e10702c33d0eeb24ab26e614473ab624a96b65d4311417cbbc2ed94":["kairo-original-jlpt-n1-written-03:q04","凌ぐ"]}],"bc7ff46c213cd61b09eaeb35987f61a5a888f4e06bed5452b9994eee0e1b948e":["kairo-original-jlpt-n1-written-04:written-review","bunki-machine-check/1",["machine-check-v1:e5b749284039655b3f76b0b679ef93b09d0ef16ab6ff3a17c0487fa3eb694895"],{"9b2b64a73601304bd79c5f8b30d3e15911924ed42ed6f97c6926f1f5c03eb75b":["kairo-original-jlpt-n1-written-04:q01","遂行"],"adde2f09b08d643a34db54d94d3a947f06b5127bbb8f96207dd13193a309372d":["kairo-original-jlpt-n1-written-04:q02","如実"],"b39a59adab9d927ee5a91fddcaedc7e66b0f6311ea9778beb464cc1281057a03":["kairo-original-jlpt-n1-written-04:q03","模索"],"65847302d484c5000a6595428f985a0ed05ecdbbaa080bf409b41b6e847c8319":["kairo-original-jlpt-n1-written-04:q04","煩わしい"]}],"9b81f02f8df876e104619ede272b31985a50963917bc1471ea6805d470af5825":["kairo-original-jlpt-n1-written-05:written-review","bunki-machine-check/1",["machine-check-v1:ef9130c1e953e03ba3ae7de8dbcc81285ab2f8f6a5cbafa4d5f4cd45069cc993"],{"dc812fa1ff4fde405985808204ba9c31d4c33012cbc051c6d666f11b5bce283b":["kairo-original-jlpt-n1-written-05:q01","露呈"],"aa6790c419570917d5eeffce374ae985ca776a1f0c3660c086de0d1a00004f37":["kairo-original-jlpt-n1-written-05:q02","打診"],"e420167d2c4affa9aea037ee2047d0674636997820805c2a25254d6602227fae":["kairo-original-jlpt-n1-written-05:q03","陳腐"],"81ed42037f2a547ebb66f444564c9e706b01988fb031c7103ab0fa70e17dbf64":["kairo-original-jlpt-n1-written-05:q04","趣"]}],"1683c3c2fd53f27995099e32ff2fac67c63574b97c3eee1cd345d7ee3f8e387e":["kairo-original-jlpt-n1-written-12-01:written-review","bunki-machine-check/1",["machine-check-v1:e42460e2a577a6c657e21f8978eb091b626673898f5b3d975c07722a89934602"],{"97bd4684a64c2df1fa5a83e9923075b77ce4ab382acea243bec9c98e8440c026":["kairo-original-jlpt-n1-written-12-01:q01","賄って"]}],"56d6ea3b6024cd04447a72c36640ee99c672808d93bcd22f7ccdb4c1e2c198a2":["kairo-original-jlpt-n2-short-01:written-review","bunki-ai-review/2",["assessment-ai-editorial-v2:0ce3c2558d264153632a8c4e054a3fdb617f7699653c21b063fab46822b990d2","assessment-ai-editorial-v2:214e169c2aca78ae7e9147e6fac59773db9719cb3f43d18e621ab6a54bd2735c","assessment-ai-editorial-v2:4acd0903051b060a1aeb4c423cbc550f0ae6aa7d3ba21aef48a54ff5a87bf2e8","assessment-ai-editorial-v2:a83735c6144fe3664d545e0d923f8d447580b7278c9aadb4554334f86d71f023","assessment-ai-editorial-v2:c8fe41d9399614ec9eb10ee671813788d4a26e1993c0a24ceb27cfdbcda3400d","assessment-ai-editorial-v2:cfa3d788157935224fbe9fca1542e14845dd193e71cc8529434c21c5ff521748","assessment-ai-editorial-v2:efa187004775698e8380a3159565daeb4e11121de2d01fa296522f52bf7e94e0"],{"f5892b70d9ee1bbb899655e1ee870d475cc89232c853e6d7851fca0bed3ee07c":["kairo-original-jlpt-n2-short-01:q01","点検",["bunki-essay-n2-creator-god",716,700,719,1089,1118,"「創造神」という言葉はどこまで正しいか","動画の疑問符から出発し、本文へ戻り、言葉の荷物を点検する。"]]}],"893cdb36bdb10b3eef0d18af4bb93229025389ba94b8acddd25d67d9014f235a":["kairo-original-jlpt-n2-written-01:written-review","bunki-machine-check/1",["machine-check-v1:ceb3a0a8e21cb419d1c47ef8278a2acdcdb9503d01695c69cbf5f60caed94d29"],{"c764d2bd1c17507b3a96623e824e5ce04c54ea8d3c86e52192433016370639fb":["kairo-original-jlpt-n2-written-01:q01","継続",["bunki-read-n2-grit-checked",327,323,350,529,570,"「やり抜く力」は確かめられたか――グリット研究のその後","グリットと成績や継続との相関は中程度にとどまり、誠実性とは非常に強く相関していた。"]],"3b0ca9b11dc2e2858ec4115d530f9fa264ed466d98d3c64e61f18cbcc60713df":["kairo-original-jlpt-n2-written-01:q02","延長"],"f713c7e433e131acf3a5c6e191996d14992eb848d4e5221ff022e335ce59fd7a":["kairo-original-jlpt-n2-written-01:q03","診断"]}],"659981f0bed16c00f39fbdedc85dd5c58e4a2b8c0e38a07845bdce5d7961c58c":["kairo-original-jlpt-n2-written-02:written-review","bunki-machine-check/1",["machine-check-v1:498efd8c8798b6ade4ea3bffce63a74385394edb8592fe4e9f2b03cf53190a5b"],{"aafb26d595f98e1b3f6bbd18f53ea33c385e1cb565cfc817d3af813776802955":["kairo-original-jlpt-n2-written-02:q01","移転"],"0103d1e02931c528ca6d32343a83a154ba06c21d99ba5b8e8c3b36765506edca":["kairo-original-jlpt-n2-written-02:q02","修繕"],"43f6b658bd7ecec1919ecf8a21da7939fa5ab6d5c8fe6153218f74b7b8c8d840":["kairo-original-jlpt-n2-written-02:q03","行列"]}],"790145b4aada694c91c696305be7bd5877cb77ff0585b99ff4f94f02302b891c":["kairo-original-jlpt-n2-written-03:written-review","bunki-machine-check/1",["machine-check-v1:a11884d61b0334014808f48bcc446e8fcf6c113c93995da3a9387112baf7b04f"],{"d9ada16e0873433711cd2a87fcfd7bff7594f94083ad74eeeaf36907b39b1620":["kairo-original-jlpt-n2-written-03:q01","寿命"],"1decac97712c51204249ff805cb169eae16de732e0302259c509655d0d179819":["kairo-original-jlpt-n2-written-03:q02","募集"],"05777b1794e0cea5ff782f777c8bc88aaefb7a99ba9de0964f9cfe80748c4514":["kairo-original-jlpt-n2-written-03:q03","線路"]}],"f1977b39aa6992f8dd39aac6fadc77409fd1320b564c568252183c2c2d32a818":["kairo-original-jlpt-n2-written-04:written-review","bunki-machine-check/1",["machine-check-v1:d9c1034882537cea7185a58a0f2ea310692233d4ac75424ee7933afd304ea727"],{"053fc89dfc8c91c68fde9f9fa15ba29cc228615068a89becfcb9d000e31bf2cc":["kairo-original-jlpt-n2-written-04:q01","換気"],"00c0cc5afb33a1bec8ff7e898c8b4037883ea847903c3c2b1d5ae5668e4501bd":["kairo-original-jlpt-n2-written-04:q02","熟語"],"1ef960b230ced1a6c467aca7d3b9506ee7a1d86dea59459a94850d11f86606cb":["kairo-original-jlpt-n2-written-04:q03","沿道"]}],"92ab4769a9fba5da086187889e7ace2e8a91f736f69676ff3f5b576e6c751bd8":["kairo-original-jlpt-n2-written-05:written-review","bunki-machine-check/1",["machine-check-v1:05bf79f1c874d030c5aec9f176931ab62a432a27899bc6119d9421b34cddbb1b"],{"ef0946cc25778f970ad16250e515339c79e4fd6a8949093111e0d1b246377437":["kairo-original-jlpt-n2-written-05:q01","避難"],"83a9482eb746cdc818a3aec60e167fbd6a54324465bb598d8aaaf771dddf7dcc":["kairo-original-jlpt-n2-written-05:q02","湿度"],"f7ceb91fd5a61e7784905b83b5cbdc6db58a1c0aa8498cbe3911802b947b3dd1":["kairo-original-jlpt-n2-written-05:q03","展示"]}],"4b42948f2362c2c87b0fe4c797a2f619a4f1b2ced3e83f9da0dd08ec3d0186df":["kairo-original-jlpt-n3-written-01:written-review","bunki-machine-check/1",["machine-check-v1:2649c45dbe0e52b8ab8561c51ca994c3199b81422fa66227f13f2e62fe770eb0"],{"8fcd85151ef86091da0adcd18c7851ffc8c03a1348abb5e7fce60ddb8e83917d":["kairo-original-jlpt-n3-written-01:q01","家賃"],"a2095da27669cde6bd1399b4f3a524af86f0a4cba53e65938d78e738305e5f67":["kairo-original-jlpt-n3-written-01:q02","到着"],"8f4aa8972aa154a6cb53a1dfd90b1459f2cbea49ad8a28a0c7c37aea1de839ac":["kairo-original-jlpt-n3-written-01:q03","芝生"],"45b1479ea1ed53580747052e0d72ae0f1c28fb6e836eb7a848700c774780224e":["kairo-original-jlpt-n3-written-01:q04","優勝"]}],"9cb18c309bb609fc13712eae6d474c92f64b6904659ccb5c5dc0995a9f7ab659":["kairo-original-jlpt-n3-written-02:written-review","bunki-machine-check/1",["machine-check-v1:94f1372f7bf14b46d76cb8b7303bdca826cb9f374efd46f4f898d44c870270dc"],{"6cfc8fbb23f9b060f3f09b7e9662050636c50aff789828a4bc23fda49f9dfc58":["kairo-original-jlpt-n3-written-02:q01","宿泊"],"86223da107426e8f04953ebae41443c967c138096ebee297b36212a60b480f19":["kairo-original-jlpt-n3-written-02:q02","観光"],"04d26767034d35f406f8d233f70550ba45682dfae2b5d1111fbfb0e7391c7d2e":["kairo-original-jlpt-n3-written-02:q03","共同"],"adbceabeb5c1229fa880ef80850e7fcdffb8c08765cb15630eeb8c81dfe596b3":["kairo-original-jlpt-n3-written-02:q04","親戚"]}],"d3377cc1d00150ad8475f49e96e5c6099f5c5c4375ad152fdbc007545a0c6b51":["kairo-original-jlpt-n3-written-03:written-review","bunki-machine-check/1",["machine-check-v1:e395a1b65e648f9ba8ef574a874d6f58f29c8f2941bf9f037aa461dd228278fa"],{"21b71d8a51594958cdbd7c5eea9b9143a19996f67976000fa828a591490c230e":["kairo-original-jlpt-n3-written-03:q01","栄養"],"cc0d07d687b64bcd4767cfe058f161f379ec9d787621f1e567858c9c627c68af":["kairo-original-jlpt-n3-written-03:q02","睡眠"],"fa0d4f0eacc34d3457c58c71aeaf0acfe6e6c5b190f7b2ab2b73f67fd624b140":["kairo-original-jlpt-n3-written-03:q03","科目"],"6b47fd9166968441b039f7f0bc5cb3b316550870a391adc5eda10dc36aaa8562":["kairo-original-jlpt-n3-written-03:q04","住民"]}],"f8fe61cb355fd2532a15151e32766b6cb02494ff8a3de9898d82142b8f9e8178":["kairo-original-jlpt-n3-written-04:written-review","bunki-machine-check/1",["machine-check-v1:21aba7dfb68b171e54cd82d20b5608f8cb7cea64176ceca844e7977e3f015fee"],{"c11bee915535542b7d8fd6b246a645fa8e3b853e24b8144aced55fa340d698f6":["kairo-original-jlpt-n3-written-04:q01","収穫",["bunki-essay-n2-nakaima-time",311,292,318,452,489,"過去・現在・未来と「中今」","約束を守るには過去の記憶が要るし、種をまくには未来の収穫を思う必要がある。"]],"12a98754e47eb037cdfa8ccccb66c1857cc672194e040de86859b68aeb6b18ed":["kairo-original-jlpt-n3-written-04:q02","屋根"],"6757e40a4a9d74bb629475f8e01fff7387961508db1524c5e09d7259060dbca9":["kairo-original-jlpt-n3-written-04:q03","上達",["bunki-essay-n1-city",263,255,270,404,427,"都市の匿名性と言語","他方では、その気楽さが上達を止めることもある。"]],"1f771317af86594bde1b6c733314e08656bc47dd9928e12a29a0c64636aca3b7":["kairo-original-jlpt-n3-written-04:q04","畑"]}],"ae50bf3d41d790fdf738e93b5922e8726e08cc3a50331744ddcccf565dfdb517":["kairo-original-jlpt-n3-written-05:written-review","bunki-machine-check/1",["machine-check-v1:24d02628f08db9c2562b9d72ad3cf0079f3eeea78ac93f73f57d65ab62211df6"],{"41364e8fc7ceddc83993154228ff98a7405ae6558742cd6a2aed4df0970a289c":["kairo-original-jlpt-n3-written-05:q01","乗客"],"859ec3ad6a160b213c11c348955040895451104319f503d452739ab061752ca1":["kairo-original-jlpt-n3-written-05:q02","出版"],"f2b4600697c5d4cf73ac43b8c07f755f7c09dc547d6626d5e53edf6fd937558d":["kairo-original-jlpt-n3-written-05:q03","通勤"],"0d414dcce1b55221ab5e3a832be3ef6da3d4f43bd5119551dbb1a76a5948ad36":["kairo-original-jlpt-n3-written-05:q04","機能",["bunki-read-n2-shima-4004",169,162,184,298,334,"世界初の汎用マイクロプロセッサは、日本の電卓から生まれた","ビジコンの計画は、電卓の機能ごとに専用のチップを何種類も作るものだった。"]]}],"03209d3bec52f7b8722876c6b13df584c5654df6163b8ccb805ec4cf7f45de01":["kairo-original-jlpt-n4-written-01:written-review","bunki-machine-check/1",["machine-check-v1:4087a5c18c03f8479c83442d1ed7b38056e55b4f0177d2359b3ab484647e110c"],{"aa24f59d211e5cc72e75606acd9291cc448f4613ffaab415972b6d162545d558":["kairo-original-jlpt-n4-written-01:q01","品物"],"b74447e30f3e2d972e990258497a6644986f99cc925c34c40ca275764d06ea2c":["kairo-original-jlpt-n4-written-01:q02","規則"],"ba864a99c91dfb41a37b7e52bfb7e691b8c39e06c538b4f5f0d01f51e99a0e48":["kairo-original-jlpt-n4-written-01:q03","値段"]}],"bacb14f18b5055ab43a900f1fcb55d09f13586aef184ff3710e3451786502315":["kairo-original-jlpt-n4-written-02:written-review","bunki-machine-check/1",["machine-check-v1:fd72b873877e11dc79be07f65150a4c9162938bbdbccb0a9b05da78e9dec44a9"],{"986b50d8b16198ce4c42bf4a05e8040a0f26529e9e74961fb03fbf3ff009838d":["kairo-original-jlpt-n4-written-02:q01","旅館"],"345acdb1615e2757b8c639d323ceddf00ac993502ecaa99e11c760516233c83a":["kairo-original-jlpt-n4-written-02:q02","準備",["bunki-graded-n4-market",28,15,36,20,50,"朝の市場","まだ早い時間でしたが、店の人たちはもう準備を終えていました。"]],"9e1bab8d47a46243b57e0bc649187e978528898a55426f5747a7558eab582eed":["kairo-original-jlpt-n4-written-02:q03","退院"]}],"cc853ac05d2fab6fca1fd819a8c5c3c1b5af5bf4caa7ac44954c17da3664c7c7":["kairo-original-jlpt-n4-written-03:written-review","bunki-machine-check/1",["machine-check-v1:bc5022c8786d48ecd718dc80176f0634c5690bffcc1f714bcccff8f0bd14d5a2"],{"a0a1981a5485daf9002c6bfc1eb361c4b907b79083cf3762c001a70d7c75d64b":["kairo-original-jlpt-n4-written-03:q01","台風"],"597ed8c7488219c2c369aa5be4d6dba07f3a702bdd1e57c9ece068c8d1cde3f7":["kairo-original-jlpt-n4-written-03:q02","経験",["bunki-essay-n2-testimony-literacy",457,449,467,666,691,"体験談をどう受け取るか","語られているのは本人の経験か、他人から聞いた話か。"]],"fbc69c0d72d8aeec3d85708d20dd5326fa26326e7dc9287857c9a9cb2e9882aa":["kairo-original-jlpt-n4-written-03:q03","会議",["bunki-graded-n3-world-beginning",30,14,38,21,55,"世界のはじまりに現れた三柱","ただし、そこには大きな音も、光の爆発も、神々の会議も描かれていない。"]]}],"0e6188b42bc54b9c0b893a6ace3d106fb311a1f0840559a4b96905a436074975":["kairo-original-jlpt-n4-written-04:written-review","bunki-machine-check/1",["machine-check-v1:51c9f6216640e927e6ca1aae8317e13ce9602a1ea1d25d30397c87010f3ef626"],{"a3a27fe109f55bd8c1610f7d8e196a9cc09fd3e86c82b4cb82eed177092b1c72":["kairo-original-jlpt-n4-written-04:q01","試合"],"860e6a5f2782a2c17dfc97395f07c6088526c492a0439c20af4b8e7c7227613b":["kairo-original-jlpt-n4-written-04:q02","季節",["bunki-graded-n3-river",50,45,57,65,84,"川沿いの道","川沿いには、季節の変化がはっきり出る。"]],"a50456b0c7517ccc66193b5631f036372ac9f496a2af99b880c77036daf0c482":["kairo-original-jlpt-n4-written-04:q03","住所",["bunki-graded-n4-letter",64,52,74,76,108,"引き出しの中の手紙","封筒には切手が貼ってありましたが、住所は書いてありませんでした。"]]}],"c4d497c961e25ce6d6e2be01f5b8acaf390a0754ce68b91af44b36a5a96253d8":["kairo-original-jlpt-n4-written-05:written-review","bunki-machine-check/1",["machine-check-v1:55fd898cb173cf56d6d28195a769a72c70310551b55b8b0babe4d78141683a1c"],{"f73a5d04486bafdc05021bbf70da1668ff20c4682e732b2f7f2cc0b36b816133":["kairo-original-jlpt-n4-written-05:q01","番組"],"6acb4db9b89972b95948c33e94a5a4e3f600215b41607dadb0fdbdf6c2d47f82":["kairo-original-jlpt-n4-written-05:q02","無理",["bunki-graded-n3-thanks-before-help",748,740,753,1127,1148,"「助けて」より先に「ありがとう」？","二つを混ぜず、どちらも無理に押し付けない。"]],"aed0b6bfc0ad81890652873e7189787ea98621eeac1133c33ac3b54579013673":["kairo-original-jlpt-n4-written-05:q03","約束"]}],"18485941dc166bcc29fe540e4dd4942f7ffa223d1579abbed704d146ea30f34a":["kairo-original-jlpt-n5-written-01:written-review","bunki-machine-check/1",["machine-check-v1:bad853d5e953c671c6227c57d619f04d1f5869e07b8bc345f63677c3c2a0e6fd"],{"506c6f24c819e88faa214b76def6a1cace04430b5e55bd96364c29068ffdefa0":["kairo-original-jlpt-n5-written-01:q01","天気"],"5ba283e1b9b82a8ef41618bf11060295b146260fd1e6c5fb58697ed9be7f3d85":["kairo-original-jlpt-n5-written-01:q02","安い"],"88aa442b2449465adae83e4d541f3fd65ef8289326ac62a2c29c6661b5d8271b":["kairo-original-jlpt-n5-written-01:q03","白い"]}],"8ef3cf90bfaa72f76bc526d949927651814be01eaae84c1a208839c0766b5c58":["kairo-original-jlpt-n5-written-02:written-review","bunki-machine-check/1",["machine-check-v1:ecda644577fee5f7cbf19adeebf8bdee11b93d47d497911baa5ab7dbf8bd3a5f"],{"40aa7314e285997039386123753a4def51c7c072720673cc70e496c90e17dc25":["kairo-original-jlpt-n5-written-02:q01","右"],"e04ad0b3981ea128c60d65f50deff8a7f1554134cfd06d87639d688811b5dcff":["kairo-original-jlpt-n5-written-02:q02","午後"],"c14dd8ba6691d6332b0b5cfa90032f5c1d763be6cded7dff55587a5e9771c5b7":["kairo-original-jlpt-n5-written-02:q03","水",["bunki-graded-n5-kitchen",42,42,49,59,69,"台所の音","水の音も聞こえます。"]]}],"84ddfc0a425245a42dc983f9268848efe3e6d8b818e8ea4055f7e2d9bce719b8":["kairo-original-jlpt-n5-written-03:written-review","bunki-machine-check/1",["machine-check-v1:3d7d88a3bf6b37e533221e4b523ace51d4081f00e01e754dc33eca0660bf8fbb"],{"df45d4faaf6694e019647431c1e3ae3e0a163260328152f4419f6f4040faa3a8":["kairo-original-jlpt-n5-written-03:q01","電車",["bunki-graded-n5-station",24,24,31,31,41,"駅で待つ時間","電車はまだ来ません。"]],"2c65d34b499b1786ce1a741ccb81676b45a64abd1bad1163ec46fdab8daf9f41":["kairo-original-jlpt-n5-written-03:q02","出口"],"9b6da97a9d5ebaf31de6b21390baea09b1b0ea096d0d46d757cf31e446180536":["kairo-original-jlpt-n5-written-03:q03","毎朝",["bunki-graded-n5-neighbour",16,16,26,25,38,"となりの部屋の人","毎朝、六時に部屋を出ます。"]]}],"5c1ee0e9cf6c79d7ee3317f994da6efcf77226a7d8dc808787e8d9f3d8c7c381":["kairo-original-jlpt-n5-written-04:written-review","bunki-machine-check/1",["machine-check-v1:892b791b702ef7a81cbaf9ba1d239ad81d0b887797bb87a3a2374e519268d692"],{"2d7a4771151598356f2fe65b004eff65e85ef958113833fd5f6bf759d842b3ff":["kairo-original-jlpt-n5-written-04:q01","手紙",["bunki-graded-n4-letter",167,164,183,236,262,"引き出しの中の手紙","私はその手紙を捨てないで、本の間に入れておきました。"]],"991813855232c2d1efdb4f304eb317d37b85bc8928e91d5dd3258a6f74106789":["kairo-original-jlpt-n5-written-04:q02","公園",["bunki-graded-n5-morning",86,86,96,131,147,"静かな朝","公園のベンチでパンを食べました。"]],"1642279624186612f2baaac47b77f86d80083d7976806ed9474d8446a2bdc621":["kairo-original-jlpt-n5-written-04:q03","名前",["bunki-graded-n5-station",68,64,75,92,109,"駅で待つ時間","私は駅の名前をゆっくり読みました。"]]}],"a2490f66af135bb32b94ff352c9b757097f9ed4a6b82f9eb757262fefbf4ab31":["kairo-original-jlpt-n5-written-05:written-review","bunki-machine-check/1",["machine-check-v1:97f49b66b95c9744e28a88322064bafcbdd2b722606d0f88b589bf0c7199e287"],{"f2ceeb6cf8ea792a03cfc4c2051d57bf8f2a4945bc601f2482d8da6a59551157":["kairo-original-jlpt-n5-written-05:q01","病院"],"d82e979c46361d73201511d485aea3a6fc2aabfa9eea87f230002eaea8e34be9":["kairo-original-jlpt-n5-written-05:q02","料理",["bunki-graded-n5-kitchen",6,0,13,0,17,"台所の音","夜、母が台所で料理を作っています。"]],"99bd7843160782f0610563cf634507a87151f6cf2490862aed3012e5591ede56":["kairo-original-jlpt-n5-written-05:q03","薬"]}]};

function readingQuestionFact(selected, item) {
  const form = selected?.form, editorial = selected?.attempt?.editorialAtStart;
  if (!form || form.privatePack !== undefined || !item) return null;
  const row = bundledReadingQuestions[form.sha256], found = row?.[3]?.[item.sha256];
  if (!row || !Array.isArray(found) || row[0] !== form.id || found[0] !== item.id ||
      form.revisionId !== 'assessment-form:' + form.sha256 ||
      item.revisionId !== 'assessment-item:' + item.sha256 ||
      editorial?.policyVersion !== row[1] ||
      JSON.stringify(editorial?.decisionRevisionIds) !== JSON.stringify(row[2])) return null;
  return found;
}
// END reading-facts/view

function kanaBeats(kana) {
  if (typeof kana !== 'string' || !/^[ぁ-ゖー]{1,24}$/u.test(kana)) return null;
  const units = [];
  for (const letter of kana) {
    if ('ゃゅょぁぃぅぇぉゎ'.includes(letter)) {
      const last = units.at(-1);
      if (!last || last.length !== 1 || 'っんー'.includes(last)) return null;
      units[units.length - 1] += letter;
    } else units.push(letter);
  }
  return units;
}

// Local comparison only. Keep contracted sounds together, preserve small っ,
// and anchor an insertion or deletion to a neighbouring beat on both sides.
function readingChange(chosen, key) {
  const a = kanaBeats(chosen), b = kanaBeats(key);
  if (!a || !b || chosen === key) return null;
  let start = 0, endA = a.length, endB = b.length;
  while (start < endA && start < endB && a[start] === b[start]) start++;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }
  if (start === endA || start === endB) {
    if (start) start--;
    else { endA++; endB++; }
  }
  const from = a.slice(start, endA).join(''), to = b.slice(start, endB).join('');
  if (!from || !to || from === to) return null;
  return { from, to, beat: endA === endB && endB === start + 1 ? start + 1 : null };
}

/** Read the controller's durable explanation. Never reconstruct the key from
 * a form, infer a reading from spelling, judge a free answer or alter a mark. */
export function assessmentReadingContrast(selected, item, explanation) {
  const attempt = selected?.attempt, form = selected?.form;
  if (!attempt || attempt.mode !== 'practice' || attempt.status !== 'in-progress' || attempt.clock?.interrupted !== false ||
      !readingQuestionFact(selected,item) || attempt.form?.sha256 !== form.sha256 ||
      attempt.form.id !== form.id || attempt.form.revisionId !== form.revisionId ||
      attempt.editorialAtStart?.status !== 'ai-reviewed-practice' ||
      form.provenance?.kind !== 'original-ai' || form.rights?.display?.status !== 'allowed' ||
      form.rights?.adapt?.status !== 'allowed' || !Array.isArray(attempt.conditions) ||
      !attempt.conditions.includes('assisted') || !Array.isArray(attempt.answers)) return null;
  if (!item || item.skill !== 'vocabulary' || item.task !== 'kanji-reading' ||
      item.response?.kind !== 'selected' || item.rights?.display?.status !== 'allowed' ||
      item.rights?.adapt?.status !== 'allowed' || item.provenance?.kind !== 'original-ai' ||
      attempt.cursor?.itemId !== item.id || !Array.isArray(form.items) || !form.items.includes(item) ||
      typeof item.prompt !== 'string' ||
      explanation?.verdict !== 'incorrect' || explanation.itemId !== item.id ||
      explanation.itemRevisionId !== item.revisionId) return null;
  const answer = attempt.answers?.find(row => row?.item?.id === item.id);
  const mark = answer?.assistance, { chosen, key } = explanation;
  if (answer?.reached !== true || answer.item.revisionId !== item.revisionId || answer.item.sha256 !== item.sha256 ||
      answer.response?.kind !== 'selected' || answer.response.optionId !== chosen?.optionId ||
      mark?.kind !== 'explanation' || !Number.isSafeInteger(mark.at) || mark.at < 0 ||
      mark.response?.kind !== 'selected' || mark.response.optionId !== chosen?.optionId ||
      explanation.assistance?.kind !== mark.kind || explanation.assistance.at !== mark.at ||
      explanation.assistance.response?.kind !== 'selected' || explanation.assistance.response.optionId !== chosen?.optionId ||
      typeof chosen?.optionId !== 'string' || typeof key?.optionId !== 'string' || chosen.optionId === key.optionId) return null;
  const options = item.response.options;
  if (!Array.isArray(options) || ![chosen, key].every(part =>
    options.filter(option => option?.id === part.optionId && option.text === part.text).length === 1)) return null;
  const marked = Array.from(item.prompt.matchAll(/【([^】]+)】/gu), match => match[1]).filter(term => term.trim());
  if (marked.length !== 1 || !/^[\p{Script=Han}ぁ-ゖ々]{1,20}$/u.test(marked[0])) return null;
  const term = marked[0];
  const change = readingChange(chosen.text, key.text);
  if (!change) return null;
  const fact = readingQuestionFact(selected,item);
  if (!fact || fact[1] !== term || key.optionId !== item.response.answerOptionId ||
      chosen.optionId === item.response.answerOptionId) return null;
  const passage = item.subjects?.length === 1 && item.subjects[0] === 'word:' + term && fact[2];
  const example = passage && !item.prompt.replace(/[【】\s]/gu,'').includes(passage[7].replace(/\s/gu,''))
    ? { text: passage[7], title: passage[6], reading: key.text } : null;
  return { term, ...change, example };
}

export function createAssessmentView(host) {
  // the room opens where the learner last chose to stand; with no choice yet it opens at N2
  let level = host.initialLevel?.() || 'N2', length = 'short', catalog = null, failed = false, loading = false;
  let previousPreference;
  let selectedId = null, undoToken = 0, undoNotice = null, historyOpen = false, notice = null, legacyOpen = false, focusItemId = null, linked = null;
  let activeAudio = null, audioKey = null, audioUrl = null, audioLoading = false;
  let lifecycle = 0, playbackEpoch = 0, advancingAudio = false, deliveryLoading = false;
  let resumeOnEntry = false, entryResumePending = false;
  // why-sheet: which item's sheet is open (view-only), and where focus goes after the next render
  let whyOpenItemId = null, focusAfterRender = null, questionMapOpenAttemptId = null;
  const deliveryFailures = new Set();
  const imageUrls = new Map();
  let confirmation = null;
  const tx = (ja, en) => host.english() ? en : ja;
  const paperLabel = ja => tx(ja, PAPER_LABEL_EN[ja] || ja);
  // Room headings follow the active interface language.
  const sectionHeading = (ja, en, jaAlone = ja) => {
    const heading = node('h2', 'exam-section-heading', tx(jaAlone, en)); heading.lang = host.english() ? 'en' : 'ja';
    return heading;
  };
  // the one honest note (contract §5), from the host; a bare fixture page draws the element without its words
  const honest = (kind) => { if (host.note) return host.note(kind); const line = node('p', 'note'); line.dataset.kind = kind; return line; };
  // S · how a question was made and checked (its review label, its author and verifier families) stays in the form's
  // record and the export; the learner's page shows none of it (John, 2026-10-16: no "made by AI" anywhere)
  const titleOf = entry => host.english() ? entry.titleEn : entry.titleJa;
  const hasListening = entry => Number(entry.skillCounts?.listening) > 0;
  const isOfficial = entry => entry?.sourceClass === 'official-private';
  const officialOf = selected => (selected ? host.officialEntry?.(selected) || null : null);
  // Real-paper text keeps its printed underlines, ruby and boxed numbers; other forms stay plain text.
  const textNode = (tag, className, text, official) => {
    if (!official) return node(tag, className, text);
    const element = node(tag, className); element.append(paperNodes(text)); return element;
  };
  let importing = false, importNotice = null;
  const pageUrls = new Set();
  const refresh = () => host.render();
  const selection = () => host.selection(selectedId);
  const owned = () => host.owned?.() !== false;
  const alive = generation => generation === lifecycle && owned();
  const deliveryUnits = selected => host.delivery?.(selected)?.units || [];
  function lookupAdmitted(attemptId, itemId) {
    const current = selection();
    if (!owned() || !current || current.attempt.attemptId !== attemptId) return false;
    if (current.attempt.status !== 'in-progress') return true;
    return current.attempt.mode === 'practice' && current.attempt.cursor.itemId === itemId;
  }
  async function beforeLookup(attemptId, itemId) {
    if (!lookupAdmitted(attemptId, itemId)) return false;
    const current = selection();
    if (current.attempt.status !== 'in-progress') return true;
    if (host.assistance?.(current, itemId)) return true;
    if (!await command({ kind: 'dictionary-lookup', itemId })) return false;
    const after = selection();
    return owned() && after?.attempt.attemptId === attemptId && after.attempt.status === 'in-progress' &&
      after.attempt.cursor.itemId === itemId && !!host.assistance?.(after, itemId);
  }
  function appendText(container, text, selected, itemId, role, block = container) {
    const assistanceAllowed = selected.attempt.mode === 'practice' || selected.attempt.status !== 'in-progress';
    if (assistanceAllowed && host.appendLookupText) host.appendLookupText(container, text, {
      surface: 'assessment', attemptId: selected.attempt.attemptId, itemId, role, block,
      furigana: 'on-demand', admit: () => lookupAdmitted(selected.attempt.attemptId, itemId),
      beforeOpen: () => beforeLookup(selected.attempt.attemptId, itemId),
    });
    else container.append(document.createTextNode(text));
  }
  function questionText(container, text, selected, itemId, role) {
    let cursor = 0;
    for (const match of text.matchAll(/【([^】]+)】/gu)) {
      appendText(container, text.slice(cursor, match.index), selected, itemId, role);
      const target = node('span', 'exam-target');
      // the underlined target stays part of its prompt's one keyboard stop
      appendText(target, match[1], selected, itemId, role, container); container.append(target);
      cursor = match.index + match[0].length;
    }
    appendText(container, text.slice(cursor), selected, itemId, role);
  }
  // The printed-paper facts belong to the machine-checked JLPT forms; other classes keep the plain sheet.
  const paperMode = selected => !!host.machineCheckLabel?.(selected) && selected.form.exam.family === 'jlpt';
  const officialFacts = level => host.officialFacts?.(level) || null;
  // Paper segments onto the sheet. Words go through `write` (the study-mode lookup, plain text when
  // timed); a target or printed word stays part of its parent's one keyboard stop.
  function appendSegments(parent, segments, current = null, write = (into, text) => into.append(document.createTextNode(text))) {
    for (const segment of segments) {
      if (typeof segment === 'string') { write(parent, segment, parent); continue; }
      const kind = segment.kind;
      const span = node('span', kind === 'underline' ? 'exam-underline-blank' : kind === 'blank' ? 'exam-blank'
        : kind === 'star' ? 'exam-slot exam-star-slot' : kind === 'slot' ? 'exam-slot' : kind === 'target' ? 'exam-target'
          : kind === 'box' ? 'exam-gap-box' : 'exam-word');
      if (kind === 'target' || kind === 'word') write(span, segment.text, parent);
      else span.textContent = kind === 'underline' ? '\u3000\u3000\u3000\u3000' : kind === 'blank' ? '（\u3000\u3000\u3000）'
        : kind === 'star' ? '★' : kind === 'slot' ? '\u3000' : String(segment.n);
      if (kind === 'box' && segment.n === current) span.dataset.current = 'true';
      parent.append(span);
    }
    return parent;
  }
  // 試験科目: a written paper's official name and its minutes and questions, from the entry
  function entryPapers(entry) {
    const facts = officialFacts(entry.level);
    if (entry.timingAuthority !== 'official-fact' || !facts?.blueprint) return [];
    return facts.blueprint.timingBlocks.filter(block => block.duration === 'fixed' && !block.skills.includes('listening'))
      .map(block => ({ label: paperLabel(facts.score.papers[block.id]), minutes: block.minutes,
        questions: block.skills.reduce((total, skill) => total + Number(entry.skillCounts?.[skill] || 0), 0) }));
  }
  const paperName = (selected, blockId) => {
    const spec = selected.form.timingBlocks.find(row => row.id === blockId);
    return spec?.authority.kind === 'official-fact' ? paperLabel(officialFacts(selected.form.exam.track)?.score.papers[spec.authority.blockId]) || null : null;
  };
  function blockUnits(selected) {
    const open = selected.attempt.blocks.find(row => row.status === 'open');
    const spec = selected.form.timingBlocks.find(row => row.id === open?.blockId);
    const ids = spec?.sectionIds.flatMap(id => selected.form.sections.find(row => row.id === id)?.itemIds || []) || [];
    return deliveryUnits(selected).filter(unit => unit.itemIds.some(id => ids.includes(id)));
  }
  const nextUnit = selected => blockUnits(selected).find(unit =>
    selected.attempt.audio.find(row => row.media.sha256 === unit.media.sha256)?.status !== 'ended');
  function canVisit(selected, itemId) {
    if (selected.attempt.mode !== 'timed') return true;
    const units = blockUnits(selected), pending = nextUnit(selected);
    const target = units.find(unit => unit.kind === 'question' && unit.itemIds.includes(itemId));
    return !target || !pending || units.indexOf(target) <= units.indexOf(pending) ||
      (pending.kind === 'example' && pending.itemIds.includes(itemId));
  }
  async function verifiedBytes(selected, media) {
    const asset = host.mediaBytes ? await host.mediaBytes(selected, media.assetId)
      : { bytes: await (await host.mediaBlob(selected, media.assetId)).arrayBuffer(), mimeType: media.mimeType };
    if (asset.mimeType !== media.mimeType || await digest(asset.bytes) !== media.bytesSha256)
      throw new Error('media-version-mismatch');
    return asset.bytes;
  }

  // A background response must leave the pressed or focused control in place.
  let pendingCatalog = null;
  async function loadCatalog() {
    if (loading || catalog) return;
    loading = true; failed = false;
    try { catalog = await host.catalog(); }
    catch {
      failed = true;
      // Let a synchronous failure show Retry after the initial catalog has mounted.
      await null;
    }
    finally {
      loading = false;
      const settle = pendingCatalog;
      pendingCatalog = null;
      settle?.();
    }
  }
  function stopAudio() {
    if (activeAudio) { activeAudio.onended = null; activeAudio.onerror = null; activeAudio.pause(); activeAudio.removeAttribute('src'); activeAudio.load(); }
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    activeAudio = null; audioKey = null; audioUrl = null;
  }
  function cancelPendingPlayback() {
    playbackEpoch += 1; audioLoading = false; advancingAudio = false;
  }
  async function resumeAttempt(generation) {
    const current = selection();
    if (!alive(generation) || !current || current.attempt.status !== 'in-progress') return false;
    if (!current.attempt.clock.interrupted) return true;
    const ok = await host.action({ kind: 'resume' });
    if (!alive(generation)) return false;
    const updated = selection();
    if (!ok) notice = tx('再開を保存できませんでした。もう\u4E00度お試しください。', 'Couldn’t resume the test. Please try again.');
    return ok && updated?.attempt.attemptId === current.attempt.attemptId && updated.attempt.status === 'in-progress';
  }
  async function command(action, internal = false) {
    if (!owned() || host.pending() || (!internal && advancingAudio && action.kind === 'visit')) return false;
    if (action.kind === 'visit' && selection() && !canVisit(selection(), action.itemId)) return false;
    if (action.kind === 'close-block' && selection()?.attempt.mode === 'timed' && nextUnit(selection())) return false;
    const generation = lifecycle;
    notice = null;
    if (action.kind === 'visit') {
      whyOpenItemId = null;
      questionMapOpenAttemptId = null;
    }
    if (!internal && ['answer', 'visit', 'flag', 'assistance', 'dictionary-lookup'].includes(action.kind) && !await resumeAttempt(generation)) { refresh(); return false; }
    if (['close-block', 'abandon', 'submit', 'interruption'].includes(action.kind)) {
      cancelPendingPlayback(); await suspendAudio();
    }
    if (action.kind === 'visit' && activeAudio && !activeAudio.paused) {
      const current = selection();
      const item = current?.form.items.find(row => row.id === action.itemId);
      if (current?.attempt.mode !== 'timed' &&
          !item?.media.some(row => `${current.attempt.attemptId}:${row.sha256}` === audioKey)) await suspendAudio();
    }
    if (!alive(generation)) return false;
    const ok = await host.action(action);
    if (!alive(generation)) return false;
    const current = selection();
    if (activeAudio && (!current || current.attempt.status !== 'in-progress' ||
        !current.attempt.blocks.some(row => row.status === 'open'))) stopAudio();
    if (!ok) notice = tx('保存できませんでした。もう\u4E00度お試しください。', 'Couldn’t save that change. Please try again.');
    refresh(); return ok;
  }
  async function audioFact(attemptId, mediaId, action, positionMs, generation = lifecycle) {
    if (!alive(generation) || host.selection()?.attempt.attemptId !== attemptId ||
        host.selection()?.attempt.status !== 'in-progress') return false;
    const ok = await host.action({ kind: 'audio', mediaId, action, positionMs: Math.max(0, Math.floor(positionMs)) });
    if (!alive(generation)) return false;
    if (!ok) notice = tx('再生の記録を保存できませんでした。', 'Couldn’t save the playback record.');
    refresh(); return ok;
  }
  async function suspendAudio() {
    if (!owned()) { stopAudio(); return; }
    if (!activeAudio || activeAudio.paused) return;
    const current = host.selection();
    const media = current?.form.media.find(row => `${current.attempt.attemptId}:${row.sha256}` === audioKey);
    const position = activeAudio.currentTime * 1000;
    activeAudio.pause();
    if (media) await audioFact(current.attempt.attemptId, media.id, 'pause', position);
  }
  // A level with no test is not a dead end: its older sets are named here. Whether their answers were checked stays in
  // their data (set.approved), never on the page.
  function renderOlderSets(main, hasTests = false) {
    const older = host.olderSets?.(level) || { state: 'failed', sets: [] };
    const sets = older.sets;
    const block = node('section', 'exam-older'); block.dataset.examOlder = level; block.dataset.olderState = older.state;
    block.append(sectionHeading('以前の練習セット', 'Older practice sets'));
    if (older.state === 'loading') {
      block.append(node('p', 'exam-status', tx('以前の練習セットを読み込み中…', 'Loading the older practice sets…')));
      main.append(block);
      const generation = lifecycle, requested = level;
      older.settled?.then(() => {
        if (!alive(generation) || level !== requested || !block.isConnected) return;
        const fragment = document.createDocumentFragment();
        renderOlderSets(fragment, hasTests);
        block.replaceWith(fragment);
      });
      return;
    }
    if (older.state === 'failed') {
      block.append(node('p', 'exam-status', hasTests
        ? tx('以前の練習セットを読み込めませんでした。', 'The older practice sets couldn’t load.')
        : tx(`${level}のテストは、まだありません。以前の練習セットを読み込めませんでした。`, `No ${level} tests yet, and the older practice sets couldn’t load.`)));
      block.append(button(tx('もう\u4E00度読み込む', 'Try loading again'), 'exam-older-retry', () => host.retryOlderIndex?.()));
      main.append(block); return;
    }
    if (!hasTests || !sets.length) block.append(node('p', '', sets.length
        ? tx(`${level}のテストは、まだありません。アプリの単語表と例文から、${level}の短い練習セットが${sets.length}つあり、今すぐ使えます。`,
          `No ${level} tests yet. ${sets.length} short ${level} sets from the app’s word lists and example sentences are ready now.`)
        : tx(`${level}のテストは、まだありません。`, `No ${level} tests yet.`)));
    if (sets.length) block.append(node('p', 'exam-older-limits', tx('語彙・文法・読解のみ。聴解と時間制限はありません。', 'Vocabulary, grammar and reading only — no listening, no timer.')));
    const body = node('div', 'exam-sheet-body');
    for (const set of sets) {
      const door = button(host.english() ? (set.title.en || set.title.ja) : set.title.ja, null, () => host.startOlder(set.setId), 'entry-row exam-older-set');
      door.dataset.legacySet = set.setId;
      door.append(node('span', 'exam-older-meta', tx(`${set.items}問`, `${set.items} questions`)));
      door.disabled = !!host.olderSetLoading?.(set.setId);
      body.append(door);
      if (host.olderSetFailed?.(set.setId)) {
        const failure = node('p', 'exam-status exam-older-failed', tx('このセットを読み込めませんでした。もう\u4E00度押すと再試行します。', 'This set couldn’t load. Press it again to retry.'));
        failure.dataset.olderFailed = set.setId; body.append(failure);
      }
    }
    if (sets.length) block.append(body);
    main.append(block);
  }
  // Only the visible V2 library is authoritative. A catalog id can outlive
  // a revision. Older results remain in history, without marking a new set.
  function catalogProgress(entries, attempts) {
    const byDigest = new Map(entries.filter(e => e.availability.ready && e.formSha256).map(e => [e.formSha256, e]));
    const latest = new Map(), open = new Set();
    for (const row of attempts) {
      const ref = row.form;
      const entry = byDigest.get(ref?.sha256);
      if (!entry || ref.kind !== 'form' || ref.id !== entry.id || ref.revisionId !== 'assessment-form:' + ref.sha256) continue;
      if (row.status === 'in-progress') open.add(entry);
      if (row.status !== 'submitted' || !Number.isSafeInteger(row.endedAt)) continue;
      const prior = latest.get(entry);
      if (!prior || prior.endedAt <= row.endedAt) latest.set(entry, row);
    }
    return { latest, open };
  }
  function nextCatalogEntry(shown, progress) {
    if (!progress.latest.size || progress.open.size) return null;
    return shown.find(entry => entry.availability.ready && !progress.latest.has(entry)) || null;
  }
  function chooseExamLevel(value, control) {
    if (control.isConnected === false || !owned()) return;
    const refocus = document.activeElement === control;
    level = value;
    host.rememberLevel?.(value);
    refresh();
    if (refocus && (document.activeElement === document.body || document.activeElement === control)) {
      document.querySelector('[data-exam-level="' + value + '"]')?.focus({ preventScroll: true });
    }
  }
  function renderCatalog(main) {
    // This room can survive many returns to the sky. Re-read discovery only
    // here, never while presenting a question, a result or a confirmation.
    const requested = host.learningLevel?.();
    if (requested !== previousPreference && /^N[1-5]$/u.test(requested)) level = requested;
    previousPreference = requested;
    const heading = node('h1', 'view-title', tx('JLPT 模試・練習', 'JLPT tests & practice')); heading.lang = host.english() ? 'en' : 'ja';
    main.append(heading);
    main.append(node('p', 'exam-intro', tx('級を選ぶ', 'Choose a level')));
    const levels = node('div', 'exam-levels'); levels.setAttribute('role', 'group'); levels.setAttribute('aria-label', tx('級', 'Level'));
    // each level is a card in its own colour: how many tests it holds, how many you finished, and
    // your last score there (accuracy on that test, never an official JLPT score)
    const library = host.library(), taken = library?.attempts || [];
    const trackOf = attempt => library?.forms.find(row => row.sha256 === attempt.form.sha256)?.exam.track;
    const updaters = [];
    for (const value of ['N5', 'N4', 'N3', 'N2', 'N1']) {
      const control = button('', null, () => chooseExamLevel(value, control), 'chip exam-level-card');
      control.setAttribute('aria-pressed', String(value === level)); control.dataset.examLevel = value; control.dataset.level = value;
      const progress = node('span', 'exam-level-progress');
      const tests = node('span', 'exam-level-tests');
      const last = node('span', 'exam-level-last');
      control.append(node('span', 'exam-level-name', value), tests, last, progress);
      const update = () => {
        const available = catalog?.entries.filter(entry => entry.level === value && entry.availability.ready);
        const count = available?.length ?? null;
        const mine = taken.filter(attempt => trackOf(attempt) === value);
        const finished = mine.filter(attempt => attempt.status === 'submitted').sort((a, b) => a.endedAt - b.endedAt);
        const score = finished.at(-1) && host.selection(finished.at(-1).attemptId)?.score;
        control.dataset.last = score ? 'score' : mine.some(attempt => attempt.status === 'in-progress') ? 'in-progress' : 'none';
        progress.style.setProperty('--done', String(count ? catalogProgress(available, mine).latest.size / count : 0));
        tests.textContent = count === null ? '' : tx(`テスト ${count} 本`, `${count} ${count === 1 ? 'test' : 'tests'}`);
        last.textContent = score ? tx(`前回 ${score.correct}/${score.totalItems}`, `last ${score.correct}/${score.totalItems}`)
          : mine.some(attempt => attempt.status === 'in-progress') ? tx('途中のテストあり', 'one in progress') : tx('まだ受けていません', 'not taken yet');
        control.setAttribute('aria-label', [value, tests.textContent, last.textContent].filter(Boolean).join(' · '));
      };
      updaters.push(update);
      update();
      levels.append(control);
    }
    main.append(levels);
    // Guided practice uses this anchor even when a level only has written
    // tests. Offer a choice only when it changes the visible papers.
    const lengths = node('div', 'exam-lengths');
    lengths.style.display = 'none';
    const updateLengths = () => {
      if (!catalog) return;
      const papers = catalog.entries.filter(e => e.level === level && !isOfficial(e));
      const modes = Object.keys(LENGTHS).filter(value => papers.some(e => e.mode === value));
      const ready = value => papers.some(e => e.mode === value && e.availability.ready);
      if (modes.length && !modes.includes(length)) length = modes.find(ready) || modes[0];
      if (modes.length < 2) return;
      lengths.style.display = '';
      lengths.setAttribute('role', 'group');
      lengths.setAttribute('aria-label', tx('模試の長さ', 'Mock test length'));
      for (const value of modes) {
        const control = button(tx(...LENGTHS[value]), null, () => { length = value; refresh(); }, 'exam-length');
        control.setAttribute('aria-pressed', String(value === length)); control.dataset.examLength = value;
        const time = !ready(value) ? tx('確認中', 'In review') : value === 'short' ? tx('約20分', 'About 20 min')
          : value === 'medium' ? tx('約60分', 'About 60 min') : tx('本番と同じ時間配分', 'Full exam timing');
        control.append(node('span', 'exam-length-time', time)); lengths.append(control);
      }
    };
    updaters.push(updateLengths);
    updateLengths();
    main.append(lengths);
    renderCatalogBody(main, taken, updaters);
  }
  function renderCatalogBody(main, taken, updaters) {
    const generation = lifecycle;
    if (!catalog) {
      const status = node('p', 'exam-status', failed ? tx('問題\u4E00覧を読み込めませんでした。', 'Couldn’t load the tests.') : tx('読み込み中…', 'Loading tests…'));
      main.append(status);
      let retry = null;
      if (failed) {
        retry = button(tx('再試行', 'Try again'), 'exam-retry', loadCatalog);
        main.append(retry);
      }
      pendingCatalog = () => {
        if (!alive(generation) || status.isConnected === false) return;
        if (typeof status.replaceWith !== 'function') { refresh(); return; }
        for (const update of updaters) update();
        if (retry) retry.remove();
        const fragment = document.createDocumentFragment();
        renderCatalogBody(fragment, taken, updaters);
        status.replaceWith(fragment);
      };
      if (!failed && !loading) void loadCatalog();
      return;
    }
    const written = catalog.entries.filter(entry => entry.level === level && entry.mode === 'written' && !isOfficial(entry));
    const entries = catalog.entries.filter(entry => entry.level === level && entry.mode === length && !isOfficial(entry));
    const sections = catalog.entries.filter(entry => entry.level === level && entry.mode === 'section' && !isOfficial(entry));
    const levelChecked = catalog.entries.some(entry => entry.level === level && entry.mode !== 'written' && !isOfficial(entry));
    // the one primary: only when this learner has already finished a test at this level, the first ready test they have not finished
    const recordsHere = catalogProgress(catalog.entries.filter(entry => entry.level === level && !isOfficial(entry)), taken);
    const next = nextCatalogEntry([...written, ...entries, ...sections], recordsHere);
    if (next) {
      const go = button(tx(`次のテスト：${titleOf(next)}`, `Next test: ${titleOf(next)}`), null, () => { confirmation = { kind: 'start', entry: next }; refresh(); }, 'take exam-next');
      go.dataset.examNext = next.id; go.disabled = host.pending(); main.append(go);
    }
    const shown = [];
    const group = (cls, ja, en, jaAlone, list) => {
      const sheet = node('section', cls); const body = node('div', 'exam-sheet-body');
      sheet.append(sectionHeading(ja, en, jaAlone), body);
      const series = cls === 'exam-written' ? { index: 0 } : null;
      for (const entry of list) { renderCard(body, entry, recordsHere, series); shown.push(entry); }
      main.append(sheet); return sheet;
    };
    if (written.length) group('exam-written', '筆記テスト', 'Written tests', '筆記テスト', written).dataset.examWritten = level;
    if (entries.length) group('exam-length-group', `${LENGTHS[length][0]}模試`, `${LENGTHS[length][1]} mock tests`, `${LENGTHS[length][0]}模試`, entries);
    if (sections.length) group('exam-skill-group', '分野別の練習', 'Practice by skill', '分野別の練習', sections);
    // The older corpus-built sets stay reachable below every level's tests.
    if (!levelChecked || written.length) renderOlderSets(main, written.length > 0);
    renderOfficial(main);
    const records = node('div', 'exam-sheet-body exam-records');
    const attempts = host.library()?.attempts || [];
    if (attempts.length || host.received?.().length) records.append(button(tx('これまでの結果', 'Test history'), 'exam-history', () => { historyOpen = true; refresh(); }));
    const requested = host.learningLevel?.();
    const older = requested ? tx(`${requested} の短い練習セット`, `Older ${requested} practice sets`)
      : tx('以前の短い練習セット（全レベル）', 'All older practice sets, every level');
    records.append(button(older, 'exam-legacy', () => { legacyOpen = true; refresh(); }));
    main.append(records);
    sourcesFold(main, shown);
  }
  // one Sources fold for the page: what the tests on it are and where their material comes from
  function sourcesFold(main, shown) {
    if (!shown.length) return;
    const details = node('details', 'exam-sources');
    details.append(node('summary', '', tx('出典', 'Sources')));
    details.append(node('p', '', shown.every(entry => entry.sourceClass === 'original-ai')
      ? tx('JLPTの出題形式に沿って作成したオリジナル問題です。聴解を含まないテストもあります。', 'Original questions written to follow the JLPT format. Written tests have no listening.')
      : tx('出典と利用条件を以下に示します。', 'Sources and usage details are listed below.')));
    details.append(node('p', '', tx('JLPT公式問題ではありません。', 'Not an official JLPT paper.')));
    const seen = new Set();
    for (const entry of shown) for (const sourceId of entry.sourceIds || []) {
      if (seen.has(sourceId)) continue; seen.add(sourceId);
      const source = (catalog?.sources || []).find(row => row.id === sourceId);
      if (!source?.url || !/^https:\/\//u.test(source.url)) continue;
      const link = node('a', '', source.title || sourceId); link.href = source.url;
      link.target = '_blank'; link.rel = 'noopener noreferrer'; details.append(link);
    }
    main.append(details);
  }
  // Real JLPT papers the learner imported on this device. Never mixed with the original tests.
  function renderOfficial(main) {
    const group = node('section', 'exam-official'); group.dataset.examOfficial = level;
    group.append(sectionHeading('本物の試験', 'Real JLPT papers', '本物の試験（この端末だけ）'));
    const imported = catalog.entries.filter(entry => isOfficial(entry) && entry.level === level);
    group.append(node('p', 'exam-status', imported.length
      ? tx('日本語能力試験の公式問題集から、この端末に読み込んだ問題です。個人学習用で、バックアップ・同期・外部のAIには送りません。',
        'Questions from the official JLPT workbooks, imported on this device for personal study. They never go into backups, sync or an outside AI.')
      // H2-fix (H2-6, Grok's H2 walk): the same three facts in a learner's words: his own workbook, made into a private file
      // for himself, brought in here (the file picker below still takes the .kairo-private-pack file). The wording is held
      // by tools/verify-h2fix.mjs; the night of 2026-11-23 had shortened it and it is back as it was.
      : tx(`${level}の本物の試験は、まだありません。自分の公式問題集から、自分だけが使うファイルを Mac で作り、ここで読み込みます。この端末から出ません。`,
        `No real ${level} test here yet. If you own an official JLPT workbook, you can turn it into a private file for yourself on your Mac and bring it in here. It stays on this device.`)));
    for (const entry of imported) renderOfficialCard(group, entry);
    const label = node('label', 'chip exam-official-import');
    label.append(node('span', '', importing ? tx('確認して保存しています…', 'Checking and saving…') : tx('本物の試験を読み込む', 'Import a real test')));
    const input = node('input'); input.type = 'file'; input.multiple = true; input.id = 'exam-official-file';
    input.accept = '.kairo-private-pack,application/json,audio/mpeg,image/jpeg'; input.disabled = importing || !host.importPrivatePack;
    input.className = 'exam-official-file';
    const generation = lifecycle;
    input.addEventListener('change', async () => {
      if (!alive(generation) || input.isConnected === false) return;
      const files = [...(input.files || [])]; if (!files.length || importing) return;
      importing = true; importNotice = null; refresh();
      const result = await host.importPrivatePack(files);
      importing = false;
      if (!alive(generation)) return;
      importNotice = { code: result.ok ? 'imported' : `${result.code}:${result.detail || ''}`, text: result.ok ? tx(`「${result.entry.titleJa}」を読み込みました（${result.entry.questionCount}問）。`, `Imported "${result.entry.titleEn}" (${result.entry.questionCount} questions).`)
        : result.code === 'private-pack-changed' ? tx('ファイルの中身が作成時と\u4E00致しません。Macで作り直してください。', 'The file does not match what was built. Rebuild it on your Mac.')
          : result.code === 'private-pack-quota' || result.code === 'private-pack-storage' ? tx('この端末に保存できませんでした。空き容量を確認してください。', 'Couldn’t store it on this device. Check your free space.')
            : tx('本物の試験のファイルとして読めませんでした。', 'That file isn’t a real-test pack.') };
      // A file can finish after the learner has switched levels or begun
      // a test. Update the catalogue without changing their choice or paper.
      if (result.ok) { catalog = null; importNotice.packId = result.entry.packId; }
      if (!confirmation && !historyOpen && !legacyOpen && !selection()) refresh();
    });
    label.append(input); group.append(label);
    if (importNotice) {
      const status = node('p', 'exam-status exam-official-notice', importNotice.text); status.setAttribute('role', 'status');
      if (importNotice.code) status.dataset.importCode = importNotice.code;
      group.append(status);
      const target = importNotice.packId && catalog.entries.find(e => isOfficial(e) && e.packId === importNotice.packId);
      if (target && target.level !== level && /^N[1-5]$/u.test(target.level)) {
        const jump = button(tx(`${target.level}の試験を見る`, `Show ${target.level} tests`), 'exam-show-import',
          () => chooseExamLevel(target.level, jump));
        group.append(jump);
      }
    }
    main.append(group);
  }
  function officialBadge(entry) {
    const badge = node('p', 'exam-official-badge'); badge.lang = 'ja';
    badge.append(node('span', 'exam-official-mark', entry.review.label), node('span', 'exam-official-byline', entry.review.byline || ''));
    return badge;
  }
  function renderOfficialCard(main, entry) {
    const card = node('article', 'exam-form exam-official-form'); card.dataset.examForm = entry.id; card.dataset.officialForm = entry.id;
    card.append(officialBadge(entry), node('h2', '', titleOf(entry)));
    const listeningMinutes = Math.ceil((entry.listeningTiming?.recordedDurationMs || 0) / 60_000);
    card.append(node('p', 'exam-form-meta', tx(`${entry.questionCount}問 · 言語知識・読解 ${entry.durationMinutes - Math.ceil((entry.listeningTiming?.scheduledDurationMs || 0) / 60_000)}分 · 聴解 約${listeningMinutes}分`,
      `${entry.questionCount} questions · language knowledge and reading ${entry.durationMinutes - Math.ceil((entry.listeningTiming?.scheduledDurationMs || 0) / 60_000)} min · listening about ${listeningMinutes} min`)));
    card.append(node('p', 'exam-skills', Object.entries(SKILLS).filter(([skill]) => Number(entry.skillCounts?.[skill]) > 0)
      .map(([, labels]) => tx(...labels)).join(' · ')));
    const start = button(tx('本番と同じ条件で始める', 'Start under exam conditions'), null, () => { confirmation = { kind: 'start', entry }; refresh(); }, 'take');
    start.dataset.examStart = entry.id; start.disabled = host.pending(); card.append(start);
    const remove = button(tx('この端末から削除', 'Remove from this device'), null, () => { confirmation = { kind: 'remove', entry }; refresh(); });
    remove.dataset.officialRemove = entry.id; card.append(remove);
    main.append(card);
  }
  // one row per test: its name, one quiet line (questions, minutes, sections), and at the right what you did last
  function renderCard(main, entry, recordsHere, series = null) {
    const card = node('article', 'exam-form'); card.dataset.examForm = entry.id;
    const finished = recordsHere?.open.has(entry) ? null : recordsHere?.latest.get(entry);
    const score = finished ? host.selection(finished.attemptId)?.score : null;
    const skills = Object.entries(SKILLS).filter(([skill]) => Number(entry.skillCounts?.[skill]) > 0).map(([, labels]) => tx(...labels)).join(' · ');
    // what kind of sitting this is leads the line, as each card said before the night: timed like the real exam (its
    // papers), or practice that is not a mock test (machine-checked sets)
    const papers = entryPapers(entry);
    const kind = papers.length ? tx('本試験と同じ時間割', 'Timed like the real exam')
      : entry.review?.status === 'machine-checked' ? tx('練習（模試ではありません）', 'Practice, not a mock test') : '';
    const lineText = [kind, tx(`${entry.questionCount}問`, `${entry.questionCount} questions`), tx(`約${entry.durationMinutes}分`, `${entry.durationMinutes} min`), skills].filter(Boolean).join(' · ');
    const ready = entry.availability.ready;
    const start = ready ? button('', null, () => { confirmation = { kind: 'start', entry }; refresh(); }, 'exam-row') : node('div', 'exam-row');
    start.append(node('span', 'exam-row-title', titleOf(entry)));
    // One timetable for adjacent ready written papers with identical details.
    // Every button still names its own test and points to the complete line.
    if (series && ready && papers.length) {
      if (series.line !== lineText) {
        series.line = lineText;
        const timing = node('p', 'exam-row-line exam-timing', lineText);
        timing.id = 'exam-timing-' + (++series.index);
        card.append(timing);
      }
      start.setAttribute('aria-describedby', 'exam-timing-' + series.index);
    } else {
      if (series) series.line = null;
      start.append(node('span', 'exam-row-line', lineText));
    }
    const aside = score ? `${score.correct}/${score.totalItems}`
      : recordsHere?.open.has(entry) ? tx('途中', 'In progress')
        : ready ? '' : hasListening(entry) ? tx('問題と音声を確認中', 'Question and audio review in progress')
          : tx('問題を確認中', 'Question review in progress');
    if (aside) start.append(node('span', 'exam-row-aside', aside));
    if (ready) { start.dataset.examStart = entry.id; start.disabled = host.pending(); }
    card.append(start); main.append(card);
  }
  function renderConfirmation(main, value) {
    const section = node('section', 'exam-confirm'); section.setAttribute('aria-labelledby', 'exam-confirm-title');
    section.append(node('h2', '', value.kind === 'start' ? titleOf(value.entry) : value.kind === 'remove'
      ? tx('この端末から削除しますか？', 'Remove from this device?') : tx('このパートを終了しますか？', 'Finish this section?')));
    section.firstChild.id = 'exam-confirm-title';
    if (value.kind === 'start' && isOfficial(value.entry)) {
      section.prepend(officialBadge(value.entry));
      section.append(node('p', '', tx('本番と同じ条件で受けます。言語知識・読解は時間を計り、聴解は公式の音声を最初から最後まで\u4E00度だけ続けて流します。聴解の音声は止めたり、戻したり、もう\u4E00度聞いたりできません。',
        'This runs like the real exam: the language-knowledge and reading paper is timed, and the listening plays the official recordings once, straight through. Listening can’t be paused, rewound or replayed.')));
      section.append(node('p', '', tx('結果は、公式の得点区分ごとの正答数で表示します。尺度得点への換算や合否の予測はしません。',
        'Results show your raw correct answers for each official score section. No conversion to a scaled score and no pass prediction.')));
      section.append(node('p', 'exam-download-note', tx('この端末に保存した問題と音声を確認してから計時を始めます。', 'The questions and audio stored on this device are checked before the timer starts.')));
      section.append(button(tx('本番モードで始める', 'Start exam mode'), 'exam-confirm-start', async () => {
        if (!owned()) return; const generation = lifecycle;
        const ok = await host.start(value.entry, 'timed'); if (!alive(generation)) return;
        if (ok) { confirmation = null; refresh(); }
      }, 'take'));
    } else if (value.kind === 'remove') {
      section.prepend(officialBadge(value.entry));
      section.append(node('p', '', tx('この端末から問題と音声を削除します。これまでの結果は残ります。もう\u4E00度使うときは、ファイルを読み込み直してください。',
        'This deletes the questions and audio from this device. Your past results stay. Import the file again to use it.')));
      section.append(button(tx('削除する', 'Remove'), 'exam-confirm-remove', async () => {
        if (!owned()) return; const generation = lifecycle;
        const ok = await host.removePrivatePack?.(value.entry.packId); if (!alive(generation)) return;
        confirmation = null; if (ok) catalog = null;
        importNotice = { code: ok ? 'removed' : 'remove-failed', text: ok ? tx('この端末から削除しました。', 'Removed from this device.') : tx('削除できませんでした。', 'Couldn’t remove it.') };
        refresh();
      }));
    } else if (value.kind === 'start') {
      const writtenSection = ['section', 'written'].includes(value.entry.mode), audio = hasListening(value.entry);
      if (writtenSection) section.append(node('p', 'exam-scope-note', tx(
        `${value.entry.questionCount}問・${value.entry.durationMinutes}分の短縮練習です。JLPT本試験の全問題・全科目ではありません。${audio ? '' : '聴解は含みません。'}`,
        `${value.entry.questionCount} questions · ${value.entry.durationMinutes} minutes: a shorter practice set, not a complete JLPT examination.${audio ? '' : ' Listening is not included.'}`)));
      // the official papers this test sits (its 試験科目 and their real minutes); a level without them
      // still names the real format, so a short set is never mistaken for the whole examination
      const papers = entryPapers(value.entry);
      if (papers.length) {
        const sitting = node('div', 'exam-papers'); sitting.dataset.examPapers = String(papers.length);
        sitting.append(node('p', '', papers.length > 1
          ? tx(`本試験と同じく、筆記は${papers.length}つの試験科目に分かれています。1つ目が終わると2つ目の時間が始まります。`,
            `As in the real test, the written part is ${papers.length} papers. The second paper's time starts when the first ends.`)
          : tx('本試験と同じ試験科目・時間です。', 'The same paper and time as the real test.')));
        const list = node(papers.length > 1 ? 'ol' : 'ul', 'exam-paper-list');
        for (const row of papers) {
          const line = node('li', ''); line.lang = 'ja';
          line.append(node('span', 'exam-paper-name', row.label), node('span', 'exam-paper-time',
            tx(` ${row.minutes}分 · ${row.questions}問`, ` ${row.minutes} min · ${row.questions} questions`)));
          list.append(line);
        }
        sitting.append(list, node('p', 'exam-paper-note', tx(
          '時間は本試験と同じですが、問題数は本試験のおよそ半分です。聴解はまだありません。',
          'The time is the real test’s; the number of questions is about half the real paper’s. Listening is not included yet.')));
        section.append(sitting);
      } else if (value.entry.level === 'N1') {
        const official = node('p', 'exam-official-format', tx('本試験N1：言語知識・読解110分、聴解55分。',
          'Official N1: Language Knowledge / Reading 110 min; Listening 55 min.'));
        const source = node('a', '', tx('公式の試験構成', 'Official test structure'));
        source.href = 'https://www.jlpt.jp/e/guideline/testsections.html'; source.target = '_blank'; source.rel = 'noopener noreferrer';
        official.append(document.createTextNode(' '), source); section.append(official);
      }
      section.append(node('p', 'exam-study-help', tx(
        '学習モードでは時間制限なし。日本語を押すと読みや意味を確認できます。調べた問題は「助けあり」と保存します。解説は回答後に開けます。',
        'Study mode is untimed. Tap Japanese to see its reading and meaning. Looking up a word marks that question with help; explanations open after you answer.')));
      section.append(node('p', 'exam-timed-help', tx(
        '本番形式モードでは時間制限があり、辞書・ふりがな・訳・解説は表示しません。終了したパートには戻れません。',
        'Timed exam mode has no dictionary, furigana, translations or explanations. A finished section cannot be reopened.')));
      section.append(node('p', 'exam-bookmark-note', tx(
        '不正解は「あとで見直す」を押さなくても自動保存し、ほかの練習でその語にまた出会えるようにします。「あとで見直す」は目印です。',
        'Wrong answers are saved automatically, even without a bookmark, so those words come back in your other practice. A bookmark is just your reminder.')));
      section.append(node('p', 'exam-download-note', host.pending()
        ? audio ? tx('問題と音声を保存しています…', 'Downloading questions and audio…') : tx('問題を保存しています…', 'Downloading questions…')
        : audio ? tx('始める前に問題と音声を保存します。保存が終わってから計時を始めます。', 'Questions and audio download before the timer starts.')
          : tx('始める前に問題を保存します。保存が終わってから計時を始めます。', 'Questions download before the timer starts.')));
      section.append(button(tx('学習モードで始める', 'Start study mode'), 'exam-practice-start', async () => {
        if (!owned()) return; const generation = lifecycle;
        const ok = await host.start(value.entry, 'practice'); if (!alive(generation)) return;
        if (ok) { confirmation = null; refresh(); }
      }, 'take'));
      section.append(button(tx('本番形式・時間制限あり', 'Start timed exam mode'), 'exam-confirm-start', async () => {
        if (!owned()) return; const generation = lifecycle;
        const ok = await host.start(value.entry, 'timed'); if (!alive(generation)) return;
        if (ok) { confirmation = null; refresh(); }
      }));
    } else if (value.kind === 'stop') {
      section.firstChild.textContent = tx('この模試を中止しますか？', 'Stop this test?');
      section.append(node('p', '', tx('回答は保存します。この結果は弱点の判定やカードの自動追加に使いません。',
        'Your answers will be saved. This stopped test won’t create weakness reports or automatic review cards.')));
      section.append(button(tx('中止する', 'Stop test'), 'exam-confirm-stop', async () => {
        if (await command({ kind: 'abandon' })) { confirmation = null; stopAudio(); refresh(); }
      }));
    } else {
      const selected = selection(), block = selected?.attempt.blocks.find(row => row.blockId === value.blockId);
      const spec = selected?.form.timingBlocks.find(row => row.id === value.blockId);
      const ids = spec?.sectionIds.flatMap(id => selected.form.sections.find(row => row.id === id)?.itemIds || []) || [];
      const left = selected?.attempt.answers.filter(row => ids.includes(row.item.id) && row.response.kind === 'unanswered').length || 0;
      section.append(node('p', '', left ? tx(`${left}問が未回答です。終了すると、このパートの回答は変更できません。`,
        `${left} questions are unanswered. You won’t be able to change this section afterward.`) : tx('終了すると、このパートの回答は変更できません。', 'You won’t be able to change this section afterward.')));
      section.append(button(tx('終了する', 'Finish section'), 'exam-confirm-finish', async () => {
        confirmation = null;
        if (block?.status === 'open') await command({ kind: 'close-block', blockId: value.blockId });
        else refresh();
      }, 'take'));
    }
    section.append(button(tx('戻る', 'Back'), 'exam-confirm-back', () => {
      if (value.kind === 'start') host.clearStartNotice?.();
      confirmation = null; refresh();
    }));
    for (const control of section.querySelectorAll('button')) control.disabled = host.pending();
    main.append(section);
  }
  function renderHistory(main) {
    main.append(node('h1', 'view-title', tx('これまでの結果', 'Test history')));
    for (const attempt of [...(host.library()?.attempts || [])].reverse()) {
      const form = host.library().forms.find(row => row.sha256 === attempt.form.sha256);
      const row = button(`${form?.exam.track || ''} · ${new Date(attempt.startedAt).toLocaleDateString()} · ${attempt.status === 'in-progress'
        ? tx('途中', 'In progress') : attempt.status === 'abandoned' ? tx('中断', 'Stopped') : tx('完了', 'Completed')}`, null,
      () => { selectedId = attempt.attemptId; historyOpen = false; refresh(); }, 'entry-row');
      row.dataset.examAttempt = attempt.attemptId; main.append(row);
    }
    const localIds = new Set((host.library()?.attempts || []).map(row => row.attemptId));
    for (const view of host.received?.() || []) {
      if (localIds.has(view.attemptId) || !view.headResults.length || view.projection.tombstones.length) continue;
      const section = node('section', 'exam-received');
      if (view.projection.requiresChoice || view.headResults.length !== 1) {
        section.append(node('p', '', tx('別の端末から異なる結果が届きました。確認が済むまで学習に反映しません。',
          'Different versions arrived from another device. These results won’t guide learning until the conflict is resolved.')));
      } else {
        const result = view.headResults[0].payload;
        section.append(node('h2', '', tx('別の端末での結果', 'Result from another device')),
          node('p', '', new Date(result.endedAt).toLocaleDateString()));
        if (result.outcome === 'abandoned') section.append(node('p', '', tx('中断した模試', 'Test stopped')));
        else section.append(node('p', '', tx(`保存された結果：${result.items.filter(row => row.result === 'correct').length} / ${result.items.length}問正解`,
          `Saved result: ${result.items.filter(row => row.result === 'correct').length} of ${result.items.length} correct`)));
      }
      main.append(section);
    }
    if (host.reconciliation?.()?.state === 'pending') main.append(node('p', '', tx('\u4E00部の結果は、対応する問題を読み込んでから復習に反映します。',
      'Some results are waiting for their question pack before review cards can be prepared.')));
    main.append(button(tx('模試に戻る', 'Back to tests'), 'exam-history-back', () => { historyOpen = false; refresh(); }));
  }
  async function finishAudio(selected, media, element, key, generation, epoch) {
    const continuing = () => alive(generation) && epoch === playbackEpoch;
    if (!continuing() || activeAudio !== element || audioKey !== key) return;
    advancingAudio = true; audioLoading = true;
    try {
      if (!await audioFact(selected.attempt.attemptId, media.id, 'ended', media.durationMs, generation)) return;
      const current = selection();
      if (!continuing() || !current || current.attempt.status !== 'in-progress' || current.attempt.clock.interrupted) return;
      if (current.attempt.mode !== 'timed') return;
      const next = nextUnit(current);
      if (!next) return;
      if (!next.itemIds.includes(current.attempt.cursor.itemId) &&
          !await command({ kind: 'visit', itemId: next.itemIds[0] }, true)) return;
      if (!continuing()) return;
      const updated = selection();
      const nextMedia = updated.form.media.find(row => row.sha256 === next.media.sha256);
      await playAudio(updated, nextMedia, { automatic: true });
    } finally {
      if (continuing()) { advancingAudio = false; audioLoading = false; refresh(); }
    }
  }
  async function playAudio(selected, media, { automatic = false } = {}) {
    if (!owned() || (audioLoading && !automatic) || host.pending() || !media) return;
    const pendingUnit = nextUnit(selected);
    if (selected.attempt.mode === 'timed' && pendingUnit?.media.sha256 !== media.sha256) return;
    const generation = lifecycle, epoch = playbackEpoch;
    const continuing = () => alive(generation) && epoch === playbackEpoch;
    audioLoading = true; notice = null;
    try {
      if (!automatic && !await resumeAttempt(generation)) { stopAudio(); return; }
      if (!continuing() || selection()?.attempt.clock.interrupted) return;
      const key = `${selected.attempt.attemptId}:${media.sha256}`;
      if (key !== audioKey) {
        if (!automatic) await suspendAudio();
        if (!continuing()) return;
        // Keep the same element across the fixed listening sequence so WebKit
        // retains the user's playback grant. Blob bytes are never reread.
        activeAudio ||= new Audio();
        const bytes = await verifiedBytes(selected, media);
        if (!continuing() || selection()?.attempt.attemptId !== selected.attempt.attemptId) return;
        activeAudio.onended = null; activeAudio.onerror = null; activeAudio.pause();
        const oldUrl = audioUrl;
        const source = await mediaSource(bytes, media.mimeType);
        if (!continuing()) { URL.revokeObjectURL(source); return; }
        audioUrl = source;
        activeAudio.src = audioUrl; audioKey = key;
        if (oldUrl) URL.revokeObjectURL(oldUrl);
      }
      if (!continuing() || !activeAudio) return;
      // A resumed element needs handlers for this playback generation, including
      // when its verified source and the native element can be reused.
      const element = activeAudio;
      element.preload = 'auto';
      element.onended = () => { void finishAudio(selected, media, element, key, generation, epoch).catch(error => {
        if (continuing()) { host.onMediaError?.(error); notice = tx('音声が中断しました。再生を再開してください。', 'Audio paused. Resume playback to continue.'); refresh(); }
      }); };
      element.onerror = () => {
        if (continuing() && activeAudio === element && audioKey === key)
          void audioFact(selected.attempt.attemptId, media.id, 'error', element.currentTime * 1000, generation);
      };
      const playback = selection()?.attempt.audio.find(row => row.media.id === media.id);
      const replay = playback?.status === 'ended';
      const position = replay ? 0 : playback?.positionMs || 0;
      if (!await audioFact(selected.attempt.attemptId, media.id, replay ? 'replay' : 'start', position, generation)) return;
      if (!continuing() || !activeAudio) return;
      // A successful persistence transaction can close an expired block instead
      // of accepting its requested audio start. Recheck the committed state.
      const committed = selection();
      if (!committed || committed.attempt.attemptId !== selected.attempt.attemptId ||
          committed.attempt.status !== 'in-progress' || committed.attempt.clock.interrupted ||
          committed.attempt.audio.find(row => row.media.id === media.id)?.status !== 'playing' ||
          !blockUnits(committed).some(unit => unit.media.sha256 === media.sha256)) {
        stopAudio(); return;
      }
      activeAudio.currentTime = position / 1000; await activeAudio.play();
    } catch (error) {
      if (!continuing()) return;
      host.onMediaError?.(error);
      if (activeAudio && audioKey === `${selected.attempt.attemptId}:${media.sha256}`)
        await audioFact(selected.attempt.attemptId, media.id, 'error', activeAudio.currentTime * 1000, generation);
      if (automatic && continuing()) await command({ kind: 'interruption', reason: 'audio-autoplay-blocked' }, true);
      if (alive(generation)) { notice = tx('音声が中断しました。再生を再開してください。', 'Audio paused. Resume playback to continue.'); refresh(); }
    } finally { if (continuing()) { audioLoading = false; refresh(); } }
  }
  function renderAudio(main, selected, media, example = false) {
    const playback = selected.attempt.audio.find(row => row.media.id === media.id);
    const played = !!playback?.starts, finished = playback?.status === 'ended';
    const playingHere = playback?.status === 'playing' && audioKey === `${selected.attempt.attemptId}:${media.sha256}` && activeAudio && !activeAudio.paused;
    const next = nextUnit(selected);
    const play = button(playingHere ? tx('再生中', 'Playing') : audioLoading ? tx('音声を準備中…', 'Loading audio…') : finished ? tx('もう\u4E00度聴く', 'Play again') : played
      ? tx('音声を続ける', 'Resume audio') : tx('音声を再生', 'Play audio'), example ? 'exam-example-audio-play' : 'exam-audio-play', () => playAudio(selected, media));
    play.disabled = !owned() || host.pending() || audioLoading || playingHere ||
      (selected.attempt.mode === 'timed' && (finished || next?.media.sha256 !== media.sha256));
    main.append(play, node('p', 'exam-audio-status', selected.attempt.mode === 'timed'
      ? tx('音声は順番に、\u4E00度ずつ続けて流れます。', 'Recordings play in order, once each, without pauses between them.')
      : tx('音量を確認してから再生してください。', 'Check your volume before playing.')));
  }
  // The printed page for checking the typed question against the paper.
  function renderOfficialPages(main, selected, itemId) {
    const details = node('details', 'exam-official-pages'); details.dataset.officialPages = itemId;
    details.append(node('summary', '', tx('原本のページを見る', 'See the printed page')));
    const generation = lifecycle;
    details.addEventListener('toggle', () => {
      if (!details.open || details.dataset.loaded) return;
      details.dataset.loaded = 'true';
      void host.officialPages(selected, itemId).then(pages => {
        if (!alive(generation) || !details.isConnected) return;
        if (!pages.length) details.append(node('p', 'exam-status', tx('この問題のページはありません。', 'No page is stored for this question.')));
        for (const page of pages) {
          const url = URL.createObjectURL(page.blob); pageUrls.add(url);
          const image = node('img', 'exam-official-page'); image.src = url; image.alt = tx(`原本 ${page.sheet}`, `Printed page ${page.sheet}`);
          details.append(image);
        }
      }).catch(() => { if (details.isConnected) details.append(node('p', 'exam-status', tx('ページを読み込めませんでした。', 'Couldn’t load the page.'))); });
    });
    main.append(details);
  }
  function renderLeaveControls(main) {
    const controls = node('div', 'exam-leave-controls');
    controls.append(button(tx('中断して保存', 'Save and leave'), 'exam-leave', async () => {
      const visit = host.leaveVisit?.();
      if (host.leaveVisit && visit === undefined) return;
      await suspendAudio();
      if (visit !== host.leaveVisit?.()) return;
      if (await command({ kind: 'interruption', reason: 'user-pause' }) && visit === host.leaveVisit?.()) {
        stopAudio(); resumeOnEntry = true; host.leave(visit);
      }
    }));
    controls.append(button(tx('ここで終了', 'Stop here'), 'exam-stop', () => { confirmation = { kind: 'stop' }; refresh(); }));
    main.append(controls);
  }
  async function preparePresentation(selected) {
    if (deliveryLoading || !owned()) return;
    const generation = lifecycle; deliveryLoading = true;
    try {
      const media = selected.form.media.find(row => row.kind === 'audio');
      if (media) await verifiedBytes(selected, media);
      if (alive(generation) && !host.delivery?.(selected)) throw new Error('assessment-delivery-unavailable');
    } catch (error) {
      if (alive(generation)) { deliveryFailures.add(selected.form.sha256); host.onMediaError?.(error); }
    } finally { if (alive(generation)) { deliveryLoading = false; refresh(); } }
  }
  function closeWhy() { whyOpenItemId = null; focusAfterRender = '#exam-why'; refresh(); }
  async function openWhy(itemId) {
    const current = selection();
    const answer = current?.attempt.answers.find(row => row.item.id === itemId);
    if (!current || current.attempt.status !== 'in-progress' || !answer) return;
    if (!answer.assistance) {
      // durable before reveal: the key appears only once the mark is saved
      if (!await command({ kind: 'assistance', itemId, reason: 'explanation' })) return;
      if (!selection()?.attempt.answers.find(row => row.item.id === itemId)?.assistance) return;
    }
    whyOpenItemId = itemId; focusAfterRender = '#exam-why-title'; refresh();
  }
  function appendReadingContrast(sheet, selected, item, explanation, variant) {
    if (!host.readingRelease?.(bundledReadingRelease)) return;
    const contrast = assessmentReadingContrast(selected, item, explanation);
    if (!contrast) return;
    const { term, from, to, beat, example } = contrast;
    if (!variant) {
      const line = node('p', 'exam-reading-change');
      const left = node('span', 'exam-reading-before', from); left.lang = 'ja';
      const right = node('strong', 'exam-reading-after', to); right.lang = 'ja';
      const label = beat
        ? tx(`この文の「${term}」の${beat}拍目`, `${term} here · beat ${beat}`)
        : tx(`この文の「${term}」`, `${term} here`);
      const hint = node('span', 'exam-reading-position', label);
      const change = node('span', 'exam-reading-difference');
      change.append(left, document.createTextNode(' → '), right);
      line.append(hint, change); sheet.append(line);
    }
    if (!example || typeof document.createElement('dialog').showModal !== 'function') return;
    const proof = readingQuestionFact(selected,item)?.[2];
    const trusted = () => host.readingRelease?.(bundledReadingRelease) && host.readingSource?.(proof,term,example.reading);
    if (!trusted()) return;

    // The prompt is a separate, opaque surface. No option labels, readings, source title,
    // audio or clickable annotation enter its accessible tree until the reader asks.
    const generation = lifecycle;
    const current = () => {
      if (!sheet.isConnected || !alive(generation) || host.pending() || whyOpenItemId !== item.id) return false;
      if (!trusted()) return false;
      const now = selection();
      return now?.attempt?.attemptId === selected.attempt.attemptId &&
        now.attempt.revisionId === selected.attempt.revisionId && now.attempt.status === 'in-progress' &&
        now.attempt.mode === 'practice' && !now.attempt.clock?.interrupted && now.attempt.cursor?.itemId === item.id;
    };
    const door = button(tx('別の文で読む', 'Read it in another sentence'), null, () => {
      if (!current() || sheet.querySelector('dialog[open]')) return;
      const dialog = node('dialog', 'exam-reading-stage');
      const heading = tx(`この文の「${term}」を読んでみよう`, `How do you read ${term} here?`);
      dialog.setAttribute('aria-label', heading);
      const title = node('h3', 'exam-reading-question', heading); title.tabIndex = -1;
      const sentence = node('p', 'exam-reading-sentence', example.text); sentence.lang = 'ja';
      const back = button(tx('解説に戻る', 'Back to the explanation'), null, dismiss, 'exam-reading-back');
      const compare = button(tx('読みを確かめる', 'Compare the reading'), null, () => {
        if (!dialog.open || !compare.isConnected) return;
        if (!current()) { dismiss(); return; }
        const reading = node('p', 'exam-reading-key', (variant ? tx('本文の読み　', 'Reading in this text · ') : '') +
          term + "　" + example.reading);
        reading.lang = 'ja'; reading.tabIndex = -1;
        const source = node('p', 'exam-reading-source', tx('出典　', 'From '));
        const name = node('span', '', example.title); name.lang = 'ja'; source.append(name);
        compare.replaceWith(reading, source);
        reading.focus();
      }, 'exam-reading-compare');
      function dismiss() {
        if (dialog.open) dialog.close();
        dialog.remove();
        if (current()) door.focus({ preventScroll: true });
      }
      dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
      dialog.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        event.preventDefault(); event.stopPropagation(); dismiss();
      });
      dialog.append(title, sentence, compare, back);
      sheet.append(dialog);
      try { dialog.showModal(); } catch { dialog.remove(); door.remove(); return; }
      title.focus();
    }, 'exam-reading-door');
    door.setAttribute('aria-haspopup', 'dialog');
    sheet.append(door);
  }
  // Called only with a controller-authorized explanation or terminal result.
  function listedReading(form, question, response, keyText) {
    if (form.provenance?.kind !== 'original-ai' || form.rights?.display?.status !== 'allowed' ||
        question.provenance?.kind !== 'original-ai' || question.rights?.display?.status !== 'allowed' ||
        question.skill !== 'vocabulary' || question.task !== 'kanji-reading' ||
        question.response?.kind !== 'selected' || response?.kind !== 'selected') return null;
    if (question.subjects?.length !== 1 || !question.subjects[0]?.startsWith('word:')) return null;
    const reading = question.response.options.find(entry => entry.id === response.optionId)?.text;
    const witness = { term: question.subjects[0].slice(5), reading, key: keyText };
    if (!host.readingRelease?.(bundledReadingRelease)) return null;
    return host.listedReading?.(form, question, response, witness) ? witness : null;
  }
  function readingNote({term, reading, key}) {
    return node('p', 'exam-listed-reading', tx(
      `「${term}」には「${reading}」という読みもあります。この問題では「${key}」が正解として指定されています。`,
      `The dictionary also lists ${reading} for ${term}. This question scores against ${key}.`));
  }
  function paperAnswerLabel(variant) {
    return variant ? tx('この問題の指定', 'Paper key') : tx('正解', 'Correct answer');
  }
  function renderWhySheet(main, explanation, selected, question) {
    const sheet = node('section', 'exam-why-sheet'); sheet.id = 'exam-why-sheet';
    sheet.setAttribute('role', 'region'); sheet.setAttribute('aria-labelledby', 'exam-why-title');
    const title = node('h2', '', tx('解説', 'Explanation')); title.id = 'exam-why-title'; title.tabIndex = -1;
    const rule = node('p', 'exam-rationale');
    appendText(rule, explanation.rule || tx('この問題の解説はまだありません。', 'No explanation has been written for this question yet.'), selected, question.id, 'explanation');
    if (explanation.rule) rule.lang = 'ja';
    const mark = selected.attempt.answers.find(row => row.item.id === question.id);
    const variant = !!assessmentReadingContrast(selected,question,explanation) &&
      explanation.verdict === 'incorrect' && explanation.itemId === question.id &&
      explanation.itemRevisionId === question.revisionId && mark?.assistance?.kind === 'explanation' &&
      mark.response?.optionId === explanation.chosen.optionId && mark.assistance.response?.optionId === explanation.chosen.optionId &&
      explanation.chosen.text === question.response.options.find(row => row.id === explanation.chosen.optionId)?.text &&
      listedReading(selected.form, question, mark.response, explanation.key.text);
    const verdict = node('p', 'exam-why-verdict', variant ? tx('採点上は不正解です。', 'Marked incorrect by this key.')
      : explanation.verdict === 'correct' ? tx('正解。', 'Correct.') : tx('不正解。', 'Incorrect.'));
    verdict.dataset.verdict = explanation.verdict;
    const chosen = node('p', '', `${tx('あなたの回答', 'Your answer')}: `);
    appendText(chosen, explanation.chosen.text, selected, question.id, 'choice');
    const key = node('p', '', `${paperAnswerLabel(variant)}: `);
    appendText(key, explanation.key.text, selected, question.id, 'choice');
    sheet.append(title, verdict, chosen, key);
    if (variant) sheet.append(readingNote(variant));
    sheet.append(rule);
    appendReadingContrast(sheet, selected, question, explanation, variant);
    sheet.append(node('p', 'exam-why-absent', tx('ほかの選択肢には解説がありません。', 'No explanation is available for the other choices.')));
    sheet.append(button(tx('閉じる', 'Close'), 'exam-why-close', closeWhy));
    sheet.addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); closeWhy(); } });
    main.append(sheet);
  }
  // Untimed practice only, after a committed selected answer. Timed attempts get no door at all.
  function renderWhy(main, selected, question, answer) {
    if (selected.attempt.mode !== 'practice' || question.response.kind !== 'selected' ||
        (!answer.assistance && answer.response.kind !== 'selected')) return;
    const line = node('p', 'exam-why');
    if (answer.assistance) {
      const locked = node('span', 'exam-why-locked', tx('助けあり · 解説を見たので、この回答は確定しています', 'With help · you opened the explanation, so this answer is locked'));
      locked.id = 'exam-why-locked'; line.append(locked);
    }
    const door = button(answer.assistance ? tx('解説をもう\u4E00度見る', 'See the explanation again') : tx('なぜ？— 解説を見る', 'Why? — See the explanation'),
      'exam-why', () => openWhy(question.id), 'chip exam-why-door');
    door.disabled = host.pending(); line.append(door);
    if (!answer.assistance) {
      const cost = node('span', 'exam-why-cost', tx('見ると、この回答は確定し「助けあり」になります', 'Opening it locks this answer and records it as answered with help'));
      cost.id = 'exam-why-cost'; door.setAttribute('aria-describedby', 'exam-why-cost'); line.append(cost);
    }
    main.append(line);
    const explanation = whyOpenItemId === question.id && answer.assistance
      ? host.explanation?.(selected.attempt.attemptId, question.id) : null;
    if (explanation) renderWhySheet(main, explanation, selected, question);
  }
  function renderScoreSections(main, selected, facts, assistedItem) {
    const { form, score } = selected;
    const rows = officialSectionResults(facts, form, score.items);
    // its own class: .exam-official / data-exam-official name the room's real-paper import group
    const box = node('section', 'exam-official-results'); box.dataset.examOfficialResults = form.exam.track;
    box.append(node('h2', 'exam-official-title', tx('得点区分別の結果（素点）', 'By official score section (raw count)')));
    for (const row of rows) {
      const part = node('div', 'exam-official-row'); part.dataset.scoreSection = row.id;
      const label = node('p', 'exam-official-label', paperLabel(row.label)); label.lang = host.english() ? 'en' : 'ja';
      const helped = score.items.filter(item => row.skills.includes(item.skill) && assistedItem(item.itemId)).length;
      const spent = minutes(score.items.filter(item => row.skills.includes(item.skill)).reduce((n, item) => n + item.elapsedMs, 0));
      const raw = node('p', 'exam-official-raw', row.total
        ? tx(`${row.correct} / ${row.total} 問正解${helped ? `（助けあり ${helped}）` : ''} · ${spent}分`,
          `${row.correct} of ${row.total} correct${helped ? ` (${helped} with help)` : ''} · ${spent} min`)
        : tx('この練習にはありません', 'Not in this practice'));
      raw.dataset.raw = row.total ? `${row.correct}/${row.total}` : 'none';
      const fact = node('p', 'exam-official-fact', tx(
        `本試験：尺度得点 ${row.range[0]}〜${row.range[1]}点 · 基準点 ${row.sectionalMinimum}点`,
        `Real test: scaled ${row.range[0]}–${row.range[1]} · sectional minimum ${row.sectionalMinimum}`));
      part.append(label, raw, fact);
      if (row.byTask.length) {
        const list = node('ul', 'exam-official-daimon');
        for (const entry of row.byTask) {
          const line = node('li', ''); line.dataset.task = entry.task;
          const title = node('span', 'exam-daimon-name', tx(...(DAIMON[entry.task] || [entry.task, entry.task]))); title.lang = host.english() ? 'en' : 'ja';
          line.append(title, node('span', 'exam-daimon-count', ` ${entry.correct}/${entry.total}`));
          list.append(line);
        }
        part.append(list);
      }
      box.append(part);
    }
    const ranges = facts.sections.every(row => row.range[1] === 60) ? tx('各0〜60点', 'each 0–60')
      : facts.sections.map(row => `${paperLabel(row.label)} ${row.range[0]}–${row.range[1]}`).join(tx('、', ', '));
    box.append(node('p', 'exam-official-pass', tx(
      `本試験の合格点は ${facts.passMark}点（0〜180点）で、すべての得点区分が基準点以上であることも必要です。`,
      `The real test's pass mark is ${facts.passMark} of 180, and every score section must also reach its minimum.`)),
    node('p', 'exam-official-note', tx(
      `本試験の得点は項目応答理論による尺度得点（${ranges}）で、素点からは換算できません。この結果は合否の予測ではありません。`,
      `Real scores are scaled by item response theory (${ranges}); a raw count cannot be converted into them. This is not a pass prediction.`)));
    main.append(box);
  }
  function renderQuestion(main, selected) {
    const { form, attempt } = selected;
    main.dataset.examMode = attempt.mode;
    const block = attempt.blocks.find(row => row.status === 'open');
    // the level the paper is at stands in its own colour at the head of the sheet (FEEL pass
    // 2026-10-02: "the level displayed on each screen"); the heading's words are unchanged
    const heading = node('h1', 'exam-heading');
    const track = String(form.exam.track || '');
    const trackChip = node('span', /^N[1-5]$/u.test(track) ? 'level-chip exam-level-chip' : 'exam-level-text', track);
    if (/^N[1-5]$/u.test(track)) trackChip.dataset.level = track;
    heading.append(trackChip, ` ${form.scope === 'full-candidate' ? tx('模試', 'mock test') : tx('練習', 'practice')}`);
    main.append(heading);
    main.append(node('p', 'exam-mode-badge', attempt.mode === 'practice'
      ? tx('学習モード · 辞書と読みの確認', 'Study mode · lookup available')
      : tx('本番形式 · 時間制限あり · ヒントなし', 'Timed exam mode · no hints')));
    if (form.scope !== 'full-candidate') main.append(node('p', 'exam-scope-note', tx(
      `${form.items.length}問の短縮練習 · 本試験の全科目ではありません`,
      `${form.items.length}-question practice set · not a complete JLPT examination`)));
    const official = officialOf(selected);
    if (official) main.append(officialBadge(official));
    if (!block) {
      const pending = attempt.blocks.find(row => row.status === 'pending');
      main.append(node('p', '', tx('このパートは終了しました。準備ができたら次のパートへ進んでください。',
        'This section is finished. Start the next section when you’re ready.')));
      const nextPaper = pending && paperName(selected, pending.blockId);
      if (nextPaper && paperMode(selected)) {
        const spec = form.timingBlocks.find(row => row.id === pending.blockId);
        const line = node('p', 'exam-next-paper', tx(`次の試験科目：${nextPaper}（${minutes(spec.durationMs)}分）`,
          `Next paper: ${nextPaper} (${minutes(spec.durationMs)} min)`)); line.dataset.examNextPaper = spec.authority.blockId;
        main.append(line);
      }
      if (pending) main.append(button(tx('次のパートを始める', 'Start next section'), 'exam-next-block', () => command({ kind: 'start-next-block' }), 'take'));
      return;
    }
    const question = form.items.find(row => row.id === attempt.cursor.itemId);
    const answer = attempt.answers.find(row => row.item.id === question?.id);
    const spec = form.timingBlocks.find(row => row.id === block.blockId);
    const ids = spec.sectionIds.flatMap(id => form.sections.find(row => row.id === id).itemIds);
    const index = ids.indexOf(question?.id);
    const top = node('div', 'exam-progress');
    top.append(node('span', '', tx(`${index + 1} / ${ids.length} 問`, `Question ${index + 1} of ${ids.length}`)));
    const timer = node('span', 'exam-timer', attempt.mode === 'timed' ? clockText(host.remaining(selected)) : tx('時間制限なし', 'Untimed'));
    timer.id = 'exam-timer'; top.append(timer); main.append(top);
    const save = node('p', 'exam-save', host.pending() ? tx('保存中…', 'Saving…') : tx('保存済み', 'Saved'));
    save.setAttribute('role', 'status'); main.append(save);
    if (!question) return;
    if (question.skill === 'listening' && !host.delivery?.(selected)) {
      const failed = deliveryFailures.has(form.sha256);
      main.append(node('p', 'exam-status', failed
        ? tx('音声の準備を確認できませんでした。', 'Couldn’t load the listening instructions.')
        : tx('音声の準備を確認しています…', 'Loading listening instructions…')));
      if (failed) main.append(button(tx('再試行', 'Try again'), 'exam-delivery-retry', () => {
        deliveryFailures.delete(form.sha256); void preparePresentation(selected);
      }));
      else if (!deliveryLoading) void preparePresentation(selected);
      renderLeaveControls(main); return;
    }
    const pending = nextUnit(selected);
    const example = attempt.mode === 'timed' && pending?.kind === 'example' ? pending
      : deliveryUnits(selected).find(unit => unit.kind === 'example' && unit.itemIds.includes(question.id) &&
        attempt.audio.find(row => row.media.sha256 === unit.media.sha256)?.status !== 'ended');
    if (example) {
      top.firstChild.textContent = tx('説明と例題・採点なし', 'Instructions and example · not scored');
      main.append(node('h2', 'exam-example-title', tx('聞き方を確認しよう', 'Listen to the instructions and example')),
        node('p', 'exam-instruction', tx('例題が終わると、最初の問題が表示されます。', 'The first question appears when the example finishes.')));
      renderAudio(main, selected, form.media.find(row => row.sha256 === example.media.sha256), true);
      renderLeaveControls(main); return;
    }
    // One sheet for every form. A machine-checked JLPT form sits the real paper on it: the official
    // 試験科目 name, 問題 numbers and item numbers that restart with each paper, the official
    // instruction wording, underlined targets, blanks, ★ and numbered gaps. A real paper imported
    // on this device prints its own section title and text with their printed marks. Other forms
    // keep their retained instruction line and whole-form numbering.
    const level = form.exam.track;
    const place = paperMode(selected) ? paperLayout(form, block.blockId).byItem.get(question.id) || null : null;
    const layout = assessmentQuestionLayout(form, question);
    const write = role => (into, text, stop) => appendText(into, text, selected, question.id, role, stop);
    const paper = node('article', 'exam-paper'); paper.lang = 'ja';
    paper.setAttribute('aria-labelledby', 'exam-task-title'); main.append(paper);
    const paperHeader = node('header', 'exam-paper-header');
    const skillHeading = node('p', 'exam-skill');
    appendText(skillHeading, (place && paperName(selected, block.blockId)) || (question.skill === 'listening' ? tx('聴解', 'Listening')
      : ['N1', 'N2'].includes(level) ? paperLabel('言語知識（文字・語彙・文法）・読解')
        : tx(...(SKILLS[question.skill] || [question.skill,question.skill]))), selected, question.id, 'instruction'); paperHeader.append(skillHeading);
    const taskHeading = node('h2', 'exam-task-heading'); taskHeading.lang = host.english() ? 'en' : 'ja';
    // Practice retains the printed Japanese as study text and lookup doors,
    // beneath the active English heading. Both fragments share one Tab stop.
    const headingText = (container, ja, en) => {
      write('instruction')(container, tx(ja, en), taskHeading);
      if (host.english() && selected.attempt.mode === 'practice') {
        const original = node('small', 'exam-heading-original');
        original.lang = 'ja'; original.dataset.uiContent = 'learning';
        container.append(original);
        write('instruction')(original, ja, taskHeading);
      }
    };
    const printed = official ? form.sections.find(row => row.itemIds.includes(question.id)) : null;
    if (place) {
      taskHeading.dataset.mondai = String(place.group.mondai); taskHeading.dataset.task = place.group.task;
      const number = node('span', 'exam-mondai-no');
      taskHeading.append(number, document.createTextNode('\u3000'));
      headingText(number, mondaiLabel(level, place.group.mondai), `Question ${place.group.mondai}`);
      const name = node('span', 'exam-daimon');
      taskHeading.append(name);
      headingText(name, ...(DAIMON[place.group.task] || SKILLS[question.skill] || [question.task,question.task]));
    } else {
      const number = printed ? spec.sectionIds.indexOf(printed.id) + 1 : layout.group;
      const [taskJa, taskEn] = DAIMON[question.task] || SKILLS[question.skill] || [question.task,question.task];
      headingText(taskHeading, `問題 ${number}\u3000${taskJa}`, `Question ${number}\u3000${taskEn}`);
    }
    taskHeading.id = 'exam-task-title'; paperHeader.append(taskHeading);
    const officialLine = place ? officialInstruction(level, place.group.task, { passages: place.group.passageIds.length,
      ...(place.group.gaps ? { first: place.group.numbers[0], last: place.group.numbers.at(-1) } : {}) }) : null;
    if (printed) {
      const instruction = textNode('p', 'exam-task-instruction exam-official-instruction', printed.title, true); instruction.lang = 'ja'; instruction.dataset.uiContent = 'learning';
      paperHeader.append(instruction);
    } else if (officialLine) {
      const instruction = node('p', 'exam-task-instruction exam-mondai-instruction');
      instruction.dataset.uiContent = 'learning';
      appendSegments(instruction, officialLine, null, write('instruction')); paperHeader.append(instruction);
    } else if (layout.instruction && !official && (!place || paperStemDropsLine(question))) {
      const instruction = node('p', 'exam-task-instruction');
      instruction.dataset.uiContent = 'learning';
      appendText(instruction, layout.instruction, selected, question.id, 'instruction'); paperHeader.append(instruction);
    }
    paper.append(paperHeader);
    for (const reference of question.passages) {
      const passage = form.passages.find(row => row.sha256 === reference.sha256);
      const text = node('section', 'exam-passage'); text.lang = 'ja';
      if (place && ['short-reading', 'mid-reading'].includes(place.group.task) && place.group.passageIds.length > 1)
        text.append(node('p', 'exam-passage-label', `（${place.group.passageIds.indexOf(reference.id) + 1}）`));
      if (passage?.title) {
        const heading = official ? textNode('h3', '', passage.title, true) : node('h3', '');
        heading.dataset.uiContent = 'learning';
        if (!official) appendText(heading, passage.title, selected, question.id, 'passage'); text.append(heading);
      }
      // a real paper keeps its printed underlines, ruby and boxed numbers
      const body = official ? textNode('p', '', passage?.text || '', true) : node('p', '');
      if (!official && place?.group.gaps) appendSegments(body, paperSegments(passage?.text || '', { gaps: place.group.gaps }), place.number, write('passage'));
      else if (!official) appendText(body, passage?.text || '', selected, question.id, 'passage');
      text.append(body); paper.append(text);
    }
    // A real paper's prompt opens with its own printed number box; the sheet adds none.
    const prompt = official ? textNode('p', 'mock-question exam-prompt', question.prompt, true)
      : node('p', place ? 'mock-question exam-prompt exam-paper-question' : 'mock-question exam-prompt');
    prompt.lang = 'ja';
    if (!official) prompt.append(node('span', 'exam-question-number', String(place ? place.number : layout.number)));
    if (place) { prompt.dataset.paperNumber = String(place.number); appendSegments(prompt, paperStem(question), null, write('prompt')); }
    else if (!official) questionText(prompt, layout.text, selected, question.id, 'prompt');
    paper.append(prompt);
    if (attempt.mode === 'practice' && host.english() && question.translatedInstruction)
      paper.append(node('p', 'exam-instruction', question.translatedInstruction));
    for (const reference of question.media) {
      const media = form.media.find(row => row.sha256 === reference.sha256);
      if (media?.kind === 'audio') {
        if (deliveryUnits(selected).find(unit => unit.media.sha256 === media.sha256)?.kind !== 'example')
          renderAudio(main, selected, media);
      } else if (media?.kind === 'image') {
        const image = node('img', 'exam-image'); image.alt = media.alt; main.append(image);
        if (imageUrls.has(media.sha256)) image.src = imageUrls.get(media.sha256);
        else { const generation = lifecycle; void verifiedBytes(selected, media).then(async bytes => {
          if (!alive(generation)) return;
          const source = await mediaSource(bytes, media.mimeType);
          if (!alive(generation) || imageUrls.has(media.sha256)) { URL.revokeObjectURL(source); return; }
          imageUrls.set(media.sha256, source);
          if (image.isConnected) image.src = imageUrls.get(media.sha256);
        }).catch(() => { if (alive(generation) && image.isConnected) image.replaceWith(node('p', 'exam-notice', tx('画像を読み込めませんでした。', 'Couldn’t load the image.'))); }); }
      }
    }
    if (question.response.kind === 'selected') {
      const options = node('div', 'mock-opts'); options.setAttribute('role', 'group'); options.setAttribute('aria-label', tx('解答', 'Answer choices'));
      // short choices print across the page, as on the paper
      if (paperMode(selected) && question.response.options.every(option => [...option.text].length <= 9)) options.classList.add('exam-opts-row');
      question.response.options.forEach((option, number) => {
        const unit = deliveryUnits(selected).find(row => row.kind === 'question' && row.itemIds.includes(question.id));
        const audioOnly = question.skill === 'listening' && (!unit || !unit.printedOptions || !!unit.spokenOptionItemIds?.includes(question.id));
        const lookupChoice = attempt.mode === 'practice' && !audioOnly && !official && !!host.appendLookupText;
        const control = button(audioOnly || lookupChoice ? String(number + 1) : official ? `${number + 1}\u3000` : `${number + 1}\u3000${option.text}`, null, () => {
          // keep keyboard focus on the chosen option across the re-render (one Tab then reaches the why-door)
          focusAfterRender = `[data-exam-option="${CSS.escape(option.id)}"]`;
          return command({ kind: 'answer', itemId: question.id, response: { kind: 'selected', optionId: option.id } });
        }, lookupChoice ? 'mock-opt exam-option-number' : 'mock-opt');
        if (official && !audioOnly) control.append(paperNodes(option.text));
        control.lang = 'ja'; control.dataset.uiContentValue = option.text; control.dataset.examOption = option.id;
        control.setAttribute('aria-pressed', String(answer.response.kind === 'selected' && answer.response.optionId === option.id));
        control.disabled = host.pending() || !!answer.assistance;
        if (lookupChoice) {
          control.setAttribute('aria-label', tx(`回答 ${number + 1}: ${option.text}`, `Answer ${number + 1}: ${option.text}`));
          const row = node('div', 'exam-option-row'); row.dataset.selected = control.getAttribute('aria-pressed');
          const text = node('span', 'exam-option-text'); text.dataset.uiContent = 'learning';
          appendText(text, option.text, selected, question.id, 'choice'); row.append(control, text); options.append(row);
        } else options.append(control);
      });
      if (answer.assistance) options.setAttribute('aria-describedby', 'exam-why-locked');
      if (attempt.mode === 'practice') paper.append(node('p', 'exam-study-help', tx(
        '番号を押して回答。日本語を押すと読みと意味を確認できます。',
        'Select a number to answer. Tap Japanese to look up its reading and meaning.')));
      paper.append(options);
    }
    if (!answer.assistance && host.assistance?.(selected, question.id)) main.append(node('p', 'exam-lookup-assisted', tx(
      '助けあり · 辞書を使った問題です。回答は変更できます。', 'With help · dictionary used on this question. You can still change your answer.')));
    renderWhy(main, selected, question, answer);
    if (official && host.officialPages) renderOfficialPages(main, selected, question.id);
    const flag = button(answer.flagged ? tx('目印を外す', 'Remove bookmark') : tx('あとで見直す', 'Bookmark for later'), 'exam-flag',
      () => command({ kind: 'flag', itemId: question.id, flagged: !answer.flagged }));
    flag.setAttribute('aria-pressed', String(answer.flagged)); flag.disabled = host.pending(); main.append(flag);
    main.append(node('p', 'exam-bookmark-note', tx('不正解は目印なしでも、終了時に自動保存されます。',
      'Wrong answers are saved automatically when you finish, with or without a bookmark.')));
    const nav = node('div', 'mock-nav');
    if (index > 0) { const previous = button(tx('前へ', 'Previous'), 'exam-prev', () => command({ kind: 'visit', itemId: ids[index - 1] })); previous.dataset.examVisit = ids[index - 1]; nav.append(previous); }
    if (index + 1 < ids.length) { const next = button(tx('次へ', 'Next'), 'exam-next', () => command({ kind: 'visit', itemId: ids[index + 1] }), 'take'); next.dataset.examVisit = ids[index + 1]; nav.append(next); }
    else nav.append(button(tx('このパートを終了', 'Finish section'), 'exam-finish-block', () => { confirmation = { kind: 'finish', blockId: block.blockId }; refresh(); }, 'take'));
    for (const control of nav.querySelectorAll('button')) control.disabled = host.pending() || advancingAudio ||
      (!!control.dataset.examVisit && !canVisit(selected, control.dataset.examVisit)) ||
      (control.id === 'exam-finish-block' && attempt.mode === 'timed' && !!nextUnit(selected)); main.append(nav);
    const map = node('details', 'exam-question-map');
    map.open = questionMapOpenAttemptId === selected.attempt.attemptId;
    map.addEventListener('toggle', () => {
      questionMapOpenAttemptId = map.open ? selected.attempt.attemptId : null;
    });
    map.append(node('summary', '', tx('解答\u4E00覧・見直し', 'All questions and your bookmarks')));
    const grid = node('div', 'exam-question-grid');
    ids.forEach((id, i) => {
      const saved = attempt.answers.find(row => row.item.id === id);
      const control = button(`${i + 1}${saved.flagged ? tx(' 目印', ' Mark') : saved.response.kind !== 'unanswered' ? ' ✓' : ''}${saved.assistance ? ' 助' : ''}`, null,
        () => command({ kind: 'visit', itemId: id }));
      control.setAttribute('aria-label', tx(`${i + 1}問目${saved.flagged ? '、要見直し' : ''}${saved.assistance ? '、助けあり' : ''}`,
        `Question ${i + 1}${saved.flagged ? ', flagged' : ''}${saved.assistance ? ', with help' : ''}`));
      control.dataset.examVisit = id;
      control.disabled = host.pending() || advancingAudio || !canVisit(selected, id); grid.append(control);
    }); map.append(grid); main.append(map);
    renderLeaveControls(main);
  }
  // Raw correct answers per official score section, beside the published pass marks. No conversion.
  function renderOfficialSections(main, entry, score) {
    const table = node('section', 'exam-official-sections'); table.setAttribute('aria-labelledby', 'exam-official-sections-title');
    const heading = node('h2', '', tx('得点区分ごとの正答数', 'Correct answers by official score section')); heading.id = 'exam-official-sections-title';
    table.append(heading);
    const list = node('dl', 'exam-official-section-list');
    for (const section of entry.officialSections) {
      const rows = score.items.filter(row => section.skills.includes(row.skill));
      const correct = rows.filter(row => row.result === 'correct').length;
      const item = node('div'); item.dataset.officialSection = section.id;
      item.append(node('dt', '', tx(section.titleJa, section.titleEn)),
        node('dd', 'exam-official-raw', tx(`${correct} / ${rows.length} 問正解`, `${correct} of ${rows.length} correct`)),
        node('dd', 'exam-official-mark', tx(`基準点 ${section.sectionMinimum}点（${section.scaledRange[0]}〜${section.scaledRange[1]}点の尺度得点）`,
          `Sectional minimum ${section.sectionMinimum} (on a ${section.scaledRange[0]}–${section.scaledRange[1]} scaled score)`)));
      list.append(item);
    }
    table.append(list);
    if (entry.passMark) table.append(node('p', 'exam-official-pass', tx(`合格点 ${entry.passMark.total}点 / ${entry.passMark.maximum}点（尺度得点の合計）`,
      `Pass mark ${entry.passMark.total} of ${entry.passMark.maximum} (total of scaled scores)`)));
    const note = node('p', 'exam-score-note exam-official-scale', tx('本試験の得点は項目応答理論による尺度得点（各0–60）で、素点からは換算できません。', 'Real JLPT scores are scaled by item response theory (0–60 per section); raw counts can’t be converted.')); note.lang = host.english() ? 'en' : 'ja';
    table.append(note);
    main.append(table);
  }
  function renderResult(main, selected) {
    const { form, attempt, score } = selected;
    const stopped = attempt.status === 'abandoned';
    const independence = host.independence?.(selected) || null;
    const assistedItem = itemId => !!host.assistance?.(selected, itemId) || !!attempt.answers.find(row => row.item.id === itemId)?.assistance;
    main.append(node('h1', 'view-title', stopped ? tx('中断した練習', 'Attempt stopped') : tx('結果', 'Your results')));
    const official = officialOf(selected);
    if (official) main.append(officialBadge(official));
    if (stopped) main.append(node('p', '', tx('回答を保存しました。中断した結果は弱点の判定に使いません。', 'Your answers are saved. A stopped test won’t count toward your weak spots.')));
    else {
      // an assisted answer was committed before its explanation opened; the headline says how many
      main.append(node('p', 'exam-score', tx(`${score.correct} / ${score.totalItems} 問正解`, `${score.correct} of ${score.totalItems} correct`) +
        (independence?.assistedCorrect ? tx(`（うち助けあり ${independence.assistedCorrect}）`, `, including ${independence.assistedCorrect} with help`) : '')));
      main.append(node('p', 'exam-score-note', tx('この模試の正答数です。JLPT公式の換算点や合否予測ではありません。', 'This is your accuracy on this test, not an official JLPT score or pass prediction.')));
      if (independence) main.append(node('p', 'exam-independence', independence.independent === null
        ? tx(`問題ごとの助けの記録なし ${independence.answered - independence.assisted} · 助けあり ${independence.assisted} · 未回答 ${independence.unanswered}`,
          `No item-level help recorded ${independence.answered - independence.assisted} · With help ${independence.assisted} · Unanswered ${independence.unanswered}`)
        : tx(`自力 ${independence.independent} · 助けあり ${independence.assisted} · 未回答 ${independence.unanswered}`,
          `Independent ${independence.independent} · With help ${independence.assisted} · Unanswered ${independence.unanswered}`)));
      const counts = node('dl', 'exam-counts');
      for (const [label, count] of [[tx('不正解', 'Incorrect'), score.incorrect], [tx('未回答', 'Unanswered'), score.unanswered], [tx('未到達', 'Not reached'), score.notReached]]) {
        const item = node('div'); item.append(node('dt', '', label), node('dd', '', String(count))); counts.append(item);
      } main.append(counts);
      // A machine-checked JLPT form reports raw counts by the published 得点区分; a real paper by its
      // pack's official sections; everything else by skill.
      const facts = paperMode(selected) ? officialFacts(form.exam.track)?.score : null;
      if (facts) renderScoreSections(main, selected, facts, assistedItem);
      else {
        if (official) renderOfficialSections(main, official, score);
        const skills = node('div', 'exam-results-skills');
        for (const [skill, labels] of Object.entries(SKILLS)) {
          const rows = score.items.filter(row => row.skill === skill); if (!rows.length) continue;
          const correct = rows.filter(row => row.result === 'correct').length;
          const helped = rows.filter(row => assistedItem(row.itemId)).length;
          skills.append(node('p', '', `${tx(...labels)} · ${correct}/${rows.length}${helped ? tx(`（助けあり ${helped}）`, ` (${helped} with help)`) : ''} · ${minutes(rows.reduce((n, row) => n + row.elapsedMs, 0))} ${tx('分', 'min')}`));
        } main.append(skills);
      }
      const conditions = node('details', 'exam-conditions');
      conditions.append(node('summary', '', tx('受験時の状況', 'Test conditions')));
      conditions.append(node('p', '', attempt.mode === 'timed' ? tx('時間制限あり', 'Timed attempt') : tx('時間制限なし', 'Untimed practice')));
      if (attempt.priorExposure === 'reported') conditions.append(honest('record'));
      if (attempt.priorExposure === 'unknown') conditions.append(node('p', '', tx('以前に同じ問題を見たかどうか：未記録', 'Previous exposure: not recorded')));
      if (attempt.conditions.some(value => value !== 'assisted')) conditions.append(node('p', '', tx('途中の中断などを含む結果です。', 'Includes interruptions or changes to test conditions.')));
      if (independence?.assisted) conditions.append(node('p', '', tx(`辞書・解説を使った問題：${independence.assisted}問`,
        `Help used on ${independence.assisted} question${independence.assisted === 1 ? '' : 's'}`)));
      if (independence?.attribution === 'unknown') conditions.append(node('p', '', tx('問題を特定できない助けの記録があります。', 'Includes help that isn’t tied to a specific question.')));
      main.append(conditions);
      const followup = host.followup(attempt.attemptId);
      if (followup) {
        const missed = followup.evidence.filter(row => row.outcome === 'incorrect').length;
        const listed = followup.evidence.filter(row => row.outcome === 'incorrect' &&
          host.readingRelease?.(bundledReadingRelease) &&
          host.listedReading?.(followup.form, row.item, row.response)).length;
        if (listed) main.append(node('p', 'exam-bookmark-note', tx(
          `採点の指定と異なる回答は${missed}件で、そのうち辞書に載っている別の読みは${listed}件です。目印の有無にかかわらず回答は保存しました。未回答は、言葉を知らないという判定には使いません。`,
          `Responses that differed from the key · ${missed}. Other dictionary readings among them · ${listed}. Responses are saved with or without bookmarks. Unanswered questions indicate timing only.`)));
        else main.append(node('p', 'exam-bookmark-note', tx(
          `不正解${missed}問の記録を保存しました。目印の有無に関わらず、関連する言葉や文法との次の出会いに引き継ぎます。未回答は、言葉を知らないという判定には使いません。`,
          `${missed} wrong answers saved, with or without bookmarks. Related words and grammar can reappear in later study. Unanswered questions are pacing evidence, not vocabulary weaknesses.`)));
        const historical = followup.actions.filter(row => row.status === 'added').length;
        const { currentCount, removableCount } = host.removableAdditions?.(followup) ||
          { currentCount: historical, removableCount: historical };
        main.append(node('p', 'exam-followup', currentCount ? tx(`${currentCount}件を保存しました。「今日」で復習する項目を選べます。`,
          `${currentCount} follow-ups saved. Choose which ones to start from Today.`) : official
          ? tx('結果をこの端末に保存しました。', 'Results saved on this device.')
          : tx('結果を保存しました。先生との学習にも引き継がれます。', 'Results saved for your next study session with Sensei.')));
        if (followup.status === 'pending-mapping') main.append(node('p', '', tx('\u4E00部の復習カードを準備中です。結果は保存済みです。', 'Some review cards still need preparation. Your results are safely saved.')));
        if (removableCount) main.append(button(tx('自動追加を取り消す', 'Undo automatic additions'), 'exam-undo-additions', async () => {
          if (!owned() || host.pending()) return; const generation = lifecycle;
          const token = ++undoToken;
          const ok = await host.undo(followup.id); if (!alive(generation) || token !== undoToken) return;
          notice = undoNotice = ok ? currentCount > removableCount
            ? tx('未学習の自動追加を取り消しました。学習済みの項目は残しています。', 'Automatic additions removed. Items you’ve already studied are kept.')
            : tx('自動追加を取り消しました。結果は保存されています。', 'Automatic additions removed. Your results are still saved.')
            : tx('取り消しを保存できませんでした。もう\u4E00度お試しください。', 'Couldn’t save the removal. Please try again.'); refresh();
        }));
      }
      // A real question never goes to an outside AI model.
      if (official) main.append(node('p', 'exam-status exam-official-private', tx('本物の問題は先生（外部のAI）には送りません。', 'Real questions are never sent to Sensei (an outside AI).')));
      else main.append(button(tx('先生と復習する', 'Review with Sensei'), 'exam-sensei', () => host.sensei(attempt.attemptId)));
    }
    for (const result of score.items) {
      const question = form.items.find(row => row.id === result.itemId);
      const details = node('details', `exam-answer ${result.result}`);
      details.dataset.examItem = result.itemId;
      const isLinked = linked && linked.attemptId === attempt.attemptId && linked.itemId === result.itemId;
      if (isLinked && linked.details.open) {
        details.open = true;
        linked = { attemptId: attempt.attemptId, itemId: result.itemId, details };
      } else if (isLinked) {
        linked = null;
      } else if (result.itemId === focusItemId && attempt.attemptId === selectedId) {
        // arrived from "return to this sentence": this question, open and in view, once
        details.open = true; focusItemId = null;
        linked = { attemptId: attempt.attemptId, itemId: result.itemId, details };
        requestAnimationFrame(() => details.scrollIntoView({ block: 'center' }));
      } else if (linked && linked.attemptId !== attempt.attemptId) {
        linked = null;
      }
      const helped = assistedItem(result.itemId);
      if (helped) details.dataset.examAssisted = 'true';
      const plain = official ? paperPlain : text => text;
      const daimon = paperMode(selected) && DAIMON[question.task] ? tx(...DAIMON[question.task]) : null;
      // A real paper's prompt opens with its printed number; the list already numbers each question.
      const promptLine = official ? plain(question.prompt.replace(/^\uE005\d+\uE006\u3000?/u, '')).split('\n').at(-1) || tx('本文の空欄', 'Blank in the passage')
        : question.prompt.split('\n').at(-1);
      const summary = node('summary', '', `${form.items.indexOf(question) + 1}. ${daimon ? `〔${daimon}〕 ` : ''}${promptLine}${helped ? tx(' · 助けあり', ' · With help') : ''}`);
      summary.dataset.uiContentValue = promptLine; details.append(summary);
      const choice = id => { const index = question.response.options.findIndex(row => row.id === id);
        return index < 0 ? '' : official ? `${index + 1}　${plain(question.response.options[index].text)}` : question.response.options[index].text; };
      const selectedOption = question.response.kind === 'selected' && result.response.kind === 'selected'
        ? choice(result.response.optionId) : tx('未回答', 'No answer');
      const sourcePrompt = official ? textNode('p', 'exam-result-prompt', question.prompt, true) : node('p', 'exam-result-prompt');
      if (!official) questionText(sourcePrompt, question.prompt, selected, question.id, 'prompt');
      details.append(sourcePrompt);
      const response = node('p', '', `${tx('あなたの回答', 'Your answer')}: `);
      appendText(response, selectedOption || '', selected, question.id, 'choice'); details.append(response);
      const variant = !official && result.result === 'incorrect' && question.response.kind === 'selected' &&
        listedReading(form, question, result.response, choice(question.response.answerOptionId));
      if (question.response.kind === 'selected') {
        const key = node('p', '', `${paperAnswerLabel(variant)}: `);
        appendText(key, choice(question.response.answerOptionId), selected, question.id, 'choice'); details.append(key);
      }
      if (variant) details.append(readingNote(variant));
      const rationale = node('p', 'exam-rationale'); appendText(rationale, question.rationale, selected, question.id, 'explanation'); details.append(rationale);
      main.append(details);
      if (!official) details.append(button(tx('先生にこの問題を聞く', 'Ask Sensei about this question'), null,
        () => host.sensei(attempt.attemptId, question.id)));
    }
    main.append(button(tx('模試に戻る', 'Back to tests'), 'exam-done', async () => {
      selectedId = null; linked = null; notice = null; undoToken += 1; await host.dismiss(attempt.attemptId); refresh();
    }, 'take'));
  }
  // A window that cannot write the record still owes the learner a room that
  // says so. An empty main here was the blank JLPT room of 2026-09-24.
  function renderUnowned(main) {
    const state = host.recordState?.() || { kind: 'blocked', message: '' };
    const card = node('section', 'room-state'); card.dataset.roomState = state.kind;
    card.setAttribute('role', 'status');
    card.append(node('h1', 'view-title', tx('JLPT 模試・練習', 'JLPT tests & practice')));
    if (state.kind === 'booting') card.append(node('p', '', tx('記録を開いています…', 'Opening your notebook…')));
    else if (state.kind === 'busy') card.append(node('p', '', state.message || tx('記録を読み込んでいます…', 'Restoring your notebook…')));
    else {
      card.append(node('p', '', tx('この窓では練習を始められません。', 'You can’t practise in this window right now.')));
      if (state.message) card.append(node('p', 'room-state-why', state.message));
      card.append(button(tx('この窓を再読み込み', 'Reload this window'), 'room-state-reload', () => host.reload ? host.reload() : location.reload()));
    }
    main.append(card);
  }
  return {
    render(main) {
      if (focusAfterRender) {
        // applied after the rebuilt room is in the document; a missing target is a no-op
        const target = focusAfterRender; focusAfterRender = null;
        requestAnimationFrame(() => document.querySelector(target)?.focus());
      }
      if (!owned()) { linked = null; stopAudio(); renderUnowned(main); return true; }
      if (legacyOpen) {
        main.append(button(tx('模試に戻る', 'Back to mock tests'), 'exam-close-legacy', () => { legacyOpen = false; refresh(); }));
        return false;
      }
      main.classList.add('assessment-room'); main.lang = host.english() ? 'en' : 'ja';
      if (notice || host.notice()) { const status = node('p', 'exam-notice', notice || host.notice()); status.setAttribute('role', 'alert'); main.append(status); }
      const current = selection();
      if (resumeOnEntry && current?.attempt.status === 'in-progress' && !confirmation && !historyOpen) {
        resumeOnEntry = false; entryResumePending = true;
        const generation = lifecycle;
        void resumeAttempt(generation).finally(() => {
          if (alive(generation)) { entryResumePending = false; refresh(); }
        });
      }
      if (entryResumePending) {
        main.append(node('p', 'exam-save', tx('模試を再開しています…', 'Resuming your test…'))); return true;
      }
      if (confirmation) renderConfirmation(main, confirmation);
      else if (historyOpen) renderHistory(main);
      else if (current) {
        if (current.attempt.status === 'in-progress') renderQuestion(main, current);
        else { main.dataset.examAttempt = current.attempt.attemptId; renderResult(main, current); }
      }
      else renderCatalog(main);
      return true;
    },
    open(attemptId, itemId) {
      if (confirmation?.kind === 'start') host.clearStartNotice?.();
      undoToken += 1; if (owned() && notice === undoNotice) notice = null;
      selectedId = attemptId; linked = null; focusItemId = itemId || null; whyOpenItemId = null;
      historyOpen = false; legacyOpen = false; confirmation = null;
      if (!selection()) { selectedId = null; focusItemId = null; notice = tx('その問題はもう表示できません。', 'That question is no longer available.'); }
    },
    tick() {
      if (!owned()) { stopAudio(); return; }
      const selected = host.selection();
      if (!selected || selected.attempt.status !== 'in-progress') return;
      const timer = document.getElementById('exam-timer');
      if (timer && selected.attempt.mode === 'timed') timer.textContent = clockText(host.remaining(selected));
      if (selected.attempt.mode === 'timed' && selected.attempt.blocks.some(row => row.status === 'open') && host.remaining(selected) <= 0)
        void command({ kind: 'tick' });
    },
    async interrupt() { cancelPendingPlayback(); await suspendAudio(); if (!owned()) return false; return host.action({ kind: 'interruption', reason: 'background' }); },
    async suspend() { linked = null; cancelPendingPlayback(); await suspendAudio(); resumeOnEntry = true; },
    dispose() { lifecycle += 1; linked = null; undoToken += 1; cancelPendingPlayback(); deliveryLoading = false; entryResumePending = false; whyOpenItemId = null; focusAfterRender = null; stopAudio(); for (const url of imageUrls.values()) URL.revokeObjectURL(url); imageUrls.clear(); for (const url of pageUrls) URL.revokeObjectURL(url); pageUrls.clear(); },
  };
}
