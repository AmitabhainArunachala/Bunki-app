// A film's subtitles come back as whole sentences with their seconds, whatever form they had.
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import process from 'node:process';
import test from 'node:test';
import { fileURLToPath, URL } from 'node:url';
import { build } from 'esbuild';

const at = (path) => new URL('../../' + path, import.meta.url);
const { readSubtitles, joinCaptions, storedText, lineAt } = await import(
  at('prototypes/corridor/modules/rooms/films/film-lines.mjs')
);
const { createTeacherContext, digestText, sourceSentenceContext } = await import(
  at('prototypes/corridor/teacher-context.mjs')
);
// The real store, from its source: what it takes here is what the app takes.
const { outputFiles } = await build({
  entryPoints: [fileURLToPath(at('packages/reading/src/transcript.ts'))],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'node',
  target: 'node22',
});
const { importSuppliedTranscript, TRANSCRIPT_LIMITS } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
);

const { films } = JSON.parse(readFileSync(new URL('./fixtures/film-lines.json', import.meta.url)));
const letters = (text) => text.replace(/\s/gu, '');
const unmarked = (text) => text.replace(/[|¦]/gu, '');
/** The dash that opens a second speaker's row belongs to the layout, not to what is said. */
const undashed = (text) => text.replace(/^[^\S\n]*[-－][^\S\n]*/gmu, '');
const captionsOf = (film) =>
  film.captions.map(([fromMs, toMs, text]) => ({ fromMs, toMs, text: unmarked(text) }));
const textOf = (lines) => lines.map((line) => letters(line.text)).join('');
const said = (lines) => lines.map((line) => line.text);

/** Where the hand marks say a sentence ends, counted in letters. */
function marksOf(film) {
  let all = '';
  const ends = new Set();
  const cuts = new Set();
  for (const [, , text] of film.captions)
    for (const sign of undashed(text)) {
      if (sign === '|') ends.add(all.length);
      else if (sign === '¦') cuts.add(all.length);
      else if (!/\s/u.test(sign)) all += sign;
    }
  ends.delete(all.length);
  return { all, ends, cuts };
}
/** Borders right, missing and wrong: where a mark stands in the text, and where none does. */
function measure(film, lines) {
  const { all, ends, cuts } = marksOf(film);
  const found = new Set();
  let reached = 0;
  for (const line of lines) found.add((reached += letters(line.text).length));
  found.delete(all.length);
  const edges = [0, ...[...ends].sort((a, b) => a - b), all.length];
  const long = edges.slice(1).map((to, i) => [edges[i], to]);
  for (const [from, to] of long)
    if (to - from > 90) for (const cut of cuts) if (cut > from && cut < to) found.delete(cut);
  const shown = (end) => `${all.slice(Math.max(0, end - 8), end)}|${all.slice(end, end + 8)}`;
  const count = () => ({ of: 0, right: 0, missing: [], wrong: [] });
  const result = { marked: count(), bare: count() };
  const sort = (end) =>
    /[。！？!?…♪―][」』）\]]*$|[）\]]$/u.test(all.slice(0, end)) || /^[（[♪]/u.test(all.slice(end))
      ? result.marked
      : result.bare;
  for (const end of ends) {
    sort(end).of += 1;
    if (found.has(end)) sort(end).right += 1;
    else sort(end).missing.push(shown(end));
  }
  for (const end of found) if (!ends.has(end)) sort(end).wrong.push(shown(end));
  return result;
}

const clock = (ms, comma = '.') => new Date(ms).toISOString().slice(11, 23).replace('.', comma);
const short = (ms) => new Date(ms).toISOString().slice(14, 23);
const webvtt = (captions, time = clock) =>
  'WEBVTT\n' +
  captions.map((one) => `\n${time(one.fromMs)} --> ${time(one.toMs)}\n${one.text}\n`).join('');
const store = (lines, name = 'film.vtt') =>
  storedText(lines, { name }).map((part) => importSuppliedTranscript({ origin: 'paste', ...part }));
const read = (text) => {
  const result = readSubtitles(text);
  assert.equal(result.why, null, result.why);
  return result;
};
function sound(lines) {
  for (const [i, line] of lines.entries()) {
    assert.ok(Number.isSafeInteger(line.fromMs) && Number.isSafeInteger(line.toMs));
    assert.ok(line.toMs > line.fromMs, line.text);
    assert.ok(
      !i || line.fromMs >= lines[i - 1].fromMs,
      `${line.text} begins before the line above`,
    );
    assert.doesNotMatch(line.text, /[\r\n\u2028\u2029]|^\s|\s$|^$/u);
    assert.equal(line.parts[0].at, 0);
    assert.equal(line.parts[0].fromMs, line.fromMs);
    assert.ok(line.toMs > line.parts.at(-1).fromMs, `${line.text} ends before its last word`);
    for (const [n, part] of line.parts.entries()) {
      assert.ok(part.at < line.text.length && part.toMs > part.fromMs);
      assert.ok(!n || (part.at > line.parts[n - 1].at && part.fromMs >= line.parts[n - 1].fromMs));
    }
  }
}

test('one sentence over two captions is one line with its first and its last second', async () => {
  const { lines } = read(
    'WEBVTT\n\n00:00:01.000 --> 00:00:03.000\n昨日、駅の前で\n\n00:00:03.000 --> 00:00:05.500\n古い友だちに会いました。\n',
  );
  assert.deepEqual(lines, [
    {
      kind: 'speech',
      fromMs: 1000,
      toMs: 5500,
      text: '昨日、駅の前で古い友だちに会いました。',
      speaker: '',
      estimated: { from: false, to: false },
      parts: [
        { at: 0, fromMs: 1000, toMs: 3000 },
        { at: 7, fromMs: 3000, toMs: 5500 },
      ],
    },
  ]);
  const [{ body, cues }] = store(lines);
  assert.deepEqual([cues[0].startMs, cues[0].endMs], [1000, 5500]);
  assert.equal(await sentenceAround(body, '友だち'), '昨日、駅の前で古い友だちに会いました。');
});

async function sentenceAround(body, quote, start = body.indexOf(quote)) {
  const context = await createTeacherContext({
    sourceKind: 'personal-reading',
    sourceId: 'film',
    sourceDigest: await digestText(body),
    unit: 'utf16-code-unit',
    start,
    end: start + quote.length,
    index: start,
    quote,
    title: 'film',
    attribution: '',
    url: null,
    target: null,
  });
  return (await sourceSentenceContext(context, body)).quote;
}

test("the head of YouTube's own files is taken, old and new", () => {
  const cue = '\n\n00:00:01.000 --> 00:00:03.000\n昨日。\n';
  for (const head of [
    'WEBVTT\nKind: captions\nLanguage: ja',
    'WEBVTT\nKind: captions\nLanguage: ja\nStyle:\n::cue(c.colorCCCCCC) { color: rgb(204,204,204);\n }\n##',
    '\ufeffWEBVTT - ある映画',
  ])
    assert.deepEqual(said(read(head + cue).lines), ['昨日。']);
});

/** What YouTube writes for its own captions: the row before stays on the screen above the new one. */
function rolling(captions, { between = true, timed = true } = {}) {
  let out = 'WEBVTT\nKind: captions\nLanguage: ja\n';
  let above = ' ';
  for (const { fromMs, toMs, text } of captions) {
    const half = Math.ceil(text.length / 2);
    const middle = clock(Math.round(fromMs + ((toMs - fromMs) * half) / text.length));
    const row = timed ? `${text.slice(0, half)}<${middle}><c>${text.slice(half)}</c>` : text;
    const end = between ? toMs - 10 : toMs;
    out += `\n${clock(fromMs)} --> ${clock(end)} align:start position:0%\n${above}\n${row}\n`;
    if (between) out += `\n${clock(end)} --> ${clock(toMs)} align:start position:0%\n${text}\n \n`;
    above = text;
  }
  return out;
}

test('rolling captions say every row once, in both usual shapes', () => {
  for (const film of films.filter((one) => one.captionsBy === 'youtube-auto')) {
    const captions = captionsOf(film);
    const plain = said(joinCaptions(captions));
    for (const shape of [
      {},
      { between: false },
      { timed: false },
      { between: false, timed: false },
    ]) {
      const result = read(rolling(captions, shape));
      assert.equal(result.kind, 'rolling', JSON.stringify(shape));
      assert.deepEqual(said(result.lines), plain, `${film.id} ${JSON.stringify(shape)}`);
      sound(result.lines);
    }
  }
});

test('captions that stay on the screen into the next one keep their order and their seconds', () => {
  const captions = captionsOf(films.find((film) => film.id === 'game'));
  const lingering = captions.map((caption, i) => ({
    ...caption,
    toMs: Math.max(caption.toMs, (captions[i + 1]?.toMs ?? caption.toMs + 10) - 10),
  }));
  const { lines, kind } = read(webvtt(lingering));
  assert.equal(kind, 'webvtt');
  assert.equal(textOf(lines), textOf(joinCaptions(captions)));
  sound(lines);
  for (const [i, line] of lines.entries())
    assert.ok(!i || line.fromMs >= lines[i - 1].toMs, `${line.text} begins inside the line above`);
});

test('a second word time inside a caption gives the exact second of the sentence that begins there', () => {
  const { lines } = read(
    'WEBVTT\n\n00:00:01.000 --> 00:00:05.000\n行きます<00:00:03.700><c>次は</c><00:00:04.100><c>京都です</c>\n',
  );
  assert.deepEqual(said(lines), ['行きます', '次は京都です']);
  assert.deepEqual([lines[0].toMs, lines[1].fromMs], [3700, 3700]);
  assert.deepEqual(lines[1].estimated, { from: false, to: false });
  assert.deepEqual(
    lines[1].parts.map((part) => [part.at, part.fromMs]),
    [
      [0, 3700],
      [2, 4100],
    ],
  );
});

test('overlapping voices keep separate words and seconds even when every caption overlaps', () => {
  for (const count of [2, 11, 13]) {
    const rows = Array.from({ length: count }, (_, i) => ({
      fromMs: i * 500,
      toMs: i * 500 + 4000,
      text: i % 2 ? '私の横から' : '海を見ながら',
    }));
    assert.deepEqual(
      joinCaptions(rows).map(({ fromMs, toMs, text }) => ({ fromMs, toMs, text })),
      rows,
    );
  }
});

test('a change of speaker keeps its full overlap even in a two-row pattern', () => {
  for (const speakers of [
    ['先生：', '生徒：'],
    ['- ', '- '],
  ]) {
    const captions = Array.from({ length: 14 }, (_, i) => ({
      text: speakers[i % 2] + (i % 2 ? '並びましょう' : '窓を開けた'),
      fromMs: 1000 * i,
      toMs: 1000 * i + 1800,
    }));
    const times = ({ fromMs, toMs }) => [fromMs, toMs];
    assert.deepEqual(joinCaptions(captions).map(times), captions.map(times));
  }
});

test('a repeated rolling row still joins the next words when cue times overlap', () => {
  const { kind, lines } = read(
    'WEBVTT\n\n00:01.000 --> 00:04.000\n海を\n\n00:03.000 --> 00:06.000\n海を\n見ながら歩いた。\n',
  );
  assert.equal(kind, 'rolling');
  assert.deepEqual(said(lines), ['海を見ながら歩いた。']);
  assert.deepEqual([lines[0].fromMs, lines[0].toMs], [1000, 6000]);
});

test('two people who say the same are no rolling captions', () => {
  const same = ['はい。', 'はい。', 'はい。', '行こう。', '行こう。'];
  const captions = same.map((text, i) => ({ fromMs: i * 1000, toMs: i * 1000 + 1000, text }));
  assert.deepEqual(said(read(webvtt(captions)).lines), same);
});

// Borders per film: [where marks stand: right of all, where none do: right of all, wrong ones]. Reached on 1 January 2027.
const REACHED = {
  cooking: [29, 29, 0, 0, 0],
  interview: [45, 45, 0, 0, 0],
  news: [19, 19, 0, 0, 0],
  drama: [14, 14, 27, 28, 0],
  vlog: [0, 0, 36, 37, 0],
  children: [5, 5, 22, 22, 0],
  lecture: [30, 30, 0, 0, 0],
  game: [0, 0, 50, 51, 0],
};
test('sentences end where the hand marks say', (t) => {
  assert.deepEqual(films.map((film) => film.id).sort(), Object.keys(REACHED).sort());
  assert.ok(films.reduce((sum, film) => sum + film.captions.length, 0) >= 240);
  const total = [0, 0, 0, 0, 0];
  for (const film of films) {
    const { marked, bare } = measure(film, joinCaptions(captionsOf(film)));
    const wrong = [...marked.wrong, ...bare.wrong];
    const now = [marked.right, marked.of, bare.right, bare.of, wrong.length];
    now.forEach((value, i) => (total[i] += value));
    t.diagnostic(
      `${film.id}: with marks ${now[0]} of ${now[1]}, without ${now[2]} of ${now[3]}, wrong ${now[4]}` +
        [...marked.missing, ...bare.missing].map((place) => `\n    missing ${place}`).join('') +
        wrong.map((place) => `\n    wrong ${place}`).join(''),
    );
    const held = REACHED[film.id];
    assert.deepEqual([now[1], now[3]], [held[1], held[3]], `${film.id}: the hand marks changed`);
    assert.ok(now[0] >= held[0] && now[2] >= held[2], `${film.id}: a border was lost`);
    assert.ok(now[4] <= held[4], `${film.id}: a sentence is cut in the middle`);
  }
  t.diagnostic(
    `all: with marks ${total[0]}/${total[1]}, without ${total[2]}/${total[3]}, wrong ${total[4]}`,
  );
  assert.equal(total[0], total[1], 'Every border where a mark stands');
  assert.ok(total[2] >= total[3] * 0.9);
});

test('the words alone carry most borders when a film leaves no silence between captions', (t) => {
  let [right, of, wrong] = [0, 0, 0];
  for (const film of films) {
    let now = 0;
    const captions = captionsOf(film).map(({ fromMs, toMs, text }) => {
      const from = now;
      now += toMs - fromMs;
      return { fromMs: from, toMs: now, text };
    });
    const { marked, bare } = measure(film, joinCaptions(captions));
    right += marked.right + bare.right;
    of += marked.of + bare.of;
    wrong += marked.wrong.length + bare.wrong.length;
  }
  t.diagnostic(`${right} of ${of}, wrong ${wrong}`);
  assert.ok(right >= 260 && of === 280 && wrong <= 3, `${right} of ${of}, wrong ${wrong}`);
});

/** Spoken Japanese written for listening exercises, by nobody who knew this job: marks off, cut after every 17 to 23 letters. */
test('text from elsewhere, cut without regard for its sentences, still gets most borders', (t) => {
  const { units } = JSON.parse(
    readFileSync(
      at('prototypes/corridor/tools/assessment/authoring/n2-full-01/audio-scripts.json'),
    ),
  );
  let [right, of, wrong] = [0, 0, 0];
  for (const { text } of units.flatMap((unit) => unit.cues)) {
    if (!text || text.length < 25 || !/[。？]/u.test(text)) continue;
    const ends = new Set();
    let all = '';
    let depth = 0;
    for (const sign of letters(text)) {
      if (/[「『]/u.test(sign)) depth += 1;
      if (/[」』]/u.test(sign)) depth -= 1;
      if (/[。？！]/u.test(sign)) {
        if (!depth) ends.add(all.length);
      } else if (sign !== '、') all += sign;
    }
    ends.delete(all.length);
    const captions = [];
    for (let from = 0; from < all.length;) {
      const to = Math.min(all.length, from + 17 + ((from * 5 + captions.length) % 7));
      captions.push({ fromMs: from * 125, toMs: to * 125, text: all.slice(from, to) });
      from = to;
    }
    const lines = joinCaptions(captions);
    assert.equal(textOf(lines), all);
    const found = new Set();
    let reached = 0;
    for (const line of lines) found.add((reached += letters(line.text).length));
    found.delete(all.length);
    of += ends.size;
    for (const end of ends) right += Number(found.has(end));
    for (const end of found) wrong += Number(!ends.has(end));
  }
  t.diagnostic(`${right} of ${of} without one mark or silence, wrong ${wrong}`);
  // Reached on 1 January 2027: 241 of 284, wrong 19.
  assert.ok(of > 250 && right >= of * 0.84 && wrong <= of * 0.07, `${right} of ${of}, ${wrong}`);
});

test('no letter is lost or doubled, no second runs backwards, and the store gives every line back', () => {
  for (const film of films) {
    const lines = joinCaptions(captionsOf(film));
    assert.equal(textOf(lines), marksOf(film).all, film.id);
    sound(lines);
    for (const [i, line] of lines.entries()) {
      // A sound lies inside the seconds of the words beside it; what is spoken comes one after the other.
      const before = lines
        .slice(0, i)
        .findLast((one) => line.kind === 'sound' || one.kind !== 'sound');
      const inside = line.kind === 'sound' && line.estimated.from;
      assert.ok(
        !before || (inside ? line.toMs <= before.toMs : line.fromMs >= before.toMs),
        `${film.id}: ${line.text}`,
      );
      assert.ok(letters(line.text).length <= 95 && line.toMs - line.fromMs <= 20_000, line.text);
    }
    const [document, ...more] = store(lines);
    assert.equal(more.length, 0);
    assert.deepEqual(
      document.cues.map((cue) => [cue.startMs, cue.endMs, document.body.slice(cue.start, cue.end)]),
      lines.map((line) => [line.fromMs, line.toMs, line.text]),
    );
  }
});

test('a word in the middle of a film gets its whole sentence from the sentence finder of today', async () => {
  const wanted = [
    [
      'cooking',
      '小さじ',
      '用意するのは、卵を3個とだしを大さじ3杯、それからしょうゆを小さじ1/2杯だけです。',
    ],
    ['interview', '大学', 'いえ、娘がこっちの大学に通っていて、会いに来ました。'],
    [
      'news',
      '182.5',
      '気象台によりますと、県の北部では、けさ5時までの24時間に182.5ミリの雨が降り、平年の7月1か月分の半分を超えたということです。',
    ],
    ['drama', '借金', '父さんが残した借金のことも あの人が毎週 店に来てたことも 全部 知ってた'],
    [
      'vlog',
      '早起きしました',
      'いつもは昼間に来ることが多いんですけど昼はもう本当に歩けないぐらい混むので今日は頑張って早起きしました',
    ],
    ['children', 'ぴゅうっと', 'あるひ つよい かぜが ふいて ぼうしは ぴゅうっと とんでいきました'],
    ['game', '当たり判定', 'これ当たり判定が見た目より小さいんですよ'],
  ];
  for (const [id, word, sentence] of wanted) {
    const [{ body }] = store(joinCaptions(captionsOf(films.find((film) => film.id === id))));
    assert.equal(await sentenceAround(body, word), sentence);
  }
});

test('every form of file gives the same lines', () => {
  const numbered = (captions) =>
    '\ufeff' +
    captions
      .map(
        ({ fromMs, toMs, text }, i) =>
          `${i + 1}\r\n${clock(fromMs, ',')} --> ${clock(toMs, ',')}\r\n{\\an8}<i>${text.replaceAll('\n', '\\N')}</i>\r\n`,
      )
      .join('\r\n');
  const forms = {
    'without hours': (captions) => webvtt(captions, short),
    'settings, notes, styles and names of captions': (captions) =>
      'WEBVTT - 映画\n\nSTYLE\n::cue { color: white }\n\nNOTE\n訳注 00:00\n二行目\n' +
      captions
        .map(
          ({ fromMs, toMs, text }, i) =>
            `\ncue-${i}\n${clock(fromMs)} --> ${clock(toMs)} line:80% align:center\n<c.yellow>${text}</c>\n` +
            (i % 9 ? '' : '\nNOTE 確認\n'),
        )
        .join(''),
    'SubRip with BOM, CRLF, \\N, {\\an8} and <i>': numbered,
    'SubRip without an empty row between captions': (captions) =>
      numbered(captions).slice(1).replaceAll('\r\n\r\n', '\r\n'),
    'SubRip with full-width times and a dot': (captions) =>
      captions
        .map(
          ({ fromMs, toMs, text }, i) => `${i + 1}\n${clock(fromMs)} --> ${clock(toMs)}\n${text}\n`,
        )
        .join('\n')
        .replace(/^[\d:.]+ --> [\d:.]+$/gmu, (row) =>
          row.replace(/[\d:]/gu, (one) => String.fromCharCode(one.charCodeAt(0) + 0xfee0)),
        ),
  };
  for (const film of films) {
    const captions = captionsOf(film);
    const wanted = joinCaptions(captions);
    for (const [name, write] of Object.entries(forms)) {
      const result = read(write(captions));
      assert.deepEqual(result.lines, wanted, `${film.id}: ${name}`);
      assert.equal(result.dropped, 0, `${film.id}: ${name}`);
    }
  }
});

test("text copied from YouTube's transcript panel", () => {
  const rows = [
    [0, 'はいどうも皆さんこんにちは'],
    [3, '今日は京都の'],
    [5, '嵐山に来ています'],
    [63, '12:30に出発しました'],
    [3723, 'お疲れさまでした'],
  ];
  const time = (s) =>
    (s >= 3600 ? `${Math.floor(s / 3600)}:` : '') +
    `${String(Math.floor(s / 60) % 60).padStart(s >= 3600 ? 2 : 1, '0')}:${String(s % 60).padStart(2, '0')}`;
  const spoken = (s) =>
    (s >= 3600 ? `${Math.floor(s / 3600)} 時間 ` : '') +
    (s >= 60 ? `${Math.floor(s / 60) % 60} 分 ` : '') +
    `${s % 60} 秒`;
  const forms = [
    rows.map(([s, text]) => `${time(s)}\n${text}`).join('\n'),
    rows.map(([s, text]) => `${time(s)} ${text}`).join('\n'),
    rows.map(([s, text]) => `${time(s)}\t${text}`).join('\r\n'),
    rows.map(([s, text]) => `${time(s)}\n${spoken(s)}\n${text}`).join('\n'),
    '文字起こし\n\n' + rows.map(([s, text]) => `${time(s)}\n${text}`).join('\n'),
  ];
  for (const [i, form] of forms.entries()) {
    const { lines, kind, dropped, why } = readSubtitles(form);
    assert.deepEqual([kind, dropped, why], ['transcript', i === 4 ? 1 : 0, null]);
    assert.deepEqual(said(lines), [
      'はいどうも皆さんこんにちは',
      '今日は京都の嵐山に来ています',
      '12:30に出発しました',
      'お疲れさまでした',
    ]);
    assert.deepEqual(
      lines.map((line) => line.fromMs),
      [0, 3000, 63_000, 3_723_000],
    );
    assert.ok(lines.every((line) => line.estimated.to));
    // The panel cuts its times to whole seconds, so a row's last word may sound after the next row's time.
    assert.ok(lines[0].toMs > 3000, String(lines[0].toMs));
    sound(lines);
  }
});

const one = (text) => joinCaptions([{ fromMs: 1000, toMs: 5000, text }]);
test('two sentences in one caption become two lines, the second with an estimated second', () => {
  const lines = one('行きます。来ますか？');
  assert.deepEqual(said(lines), ['行きます。', '来ますか？']);
  assert.deepEqual(lines[0].estimated, { from: false, to: true });
  assert.deepEqual(lines[1].estimated, { from: true, to: false });
  assert.deepEqual(
    [lines[0].fromMs, lines[0].toMs, lines[1].fromMs, lines[1].toMs],
    [1000, 3000, 3000, 5000],
  );
});

test('who speaks, and sounds on their own', () => {
  const who = (text) => one(text).map((line) => [line.kind, line.speaker, line.text]);
  assert.deepEqual(who('－どこ行くの\n－駅まで'), [
    ['speech', '', 'どこ行くの'],
    ['speech', '', '駅まで'],
  ]);
  assert.deepEqual(who('- どこ行くの\n- 駅まで').length, 2);
  // The sign in front of a speaker takes no time: the first word is heard from its first second.
  for (const text of ['－どこ行くの\n－駅まで', '>> どこ行くの', '≫どこ行くの。']) {
    const [first] = one(text);
    assert.deepEqual([first.fromMs, first.estimated.from, first.parts[0].at], [1000, false, 0]);
  }
  assert.deepEqual(who('－5度まで下がりました'), [['speech', '', '－5度まで下がりました']]);
  assert.deepEqual(who('太郎：昨日、行ったよ。'), [['speech', '太郎', '太郎：昨日、行ったよ。']]);
  assert.deepEqual(who('（母）早くしなさい\n（太郎）はーい'), [
    ['speech', '母', '（母）早くしなさい'],
    ['speech', '太郎', '（太郎）はーい'],
  ]);
  assert.deepEqual(who('集合は10:30です。'), [['speech', '', '集合は10:30です。']]);
  assert.deepEqual(who('東京（とうきょう）に行きます。'), [
    ['speech', '', '東京（とうきょう）に行きます。'],
  ]);
  assert.deepEqual(who('約束（二週間）を守る。'), [['speech', '', '約束（二週間）を守る。']]);
  assert.deepEqual(who('男性：ああ、そうなんだ。じゃあ、いいですよ。'), [
    ['speech', '男性', '男性：ああ、そうなんだ。'],
    ['speech', '男性', 'じゃあ、いいですよ。'],
  ]);
  assert.deepEqual(
    who('（どうしよう、もう間に合わない！）').map(([kind]) => kind),
    ['speech'],
  );
  for (const text of [
    '♪～',
    '（拍手）',
    '[音楽]',
    '（ドアの閉まる音）',
    '（拍手と歓声）',
    '(laughter)',
    '（間）',
  ])
    assert.deepEqual(who(text), [['sound', '', text]]);
  assert.deepEqual(who('♪ 春が来た ♪'), [['song', '', '♪ 春が来た ♪']]);
  for (const [text, kind, kept] of [
    ['♪ 春が来た\n花が咲いた ♪', 'song', '♪ 春が来た 花が咲いた ♪'],
    ['　♪ 春が来た ♪ ', 'song', '♪ 春が来た ♪'],
    ['（拍手と\n歓声）', 'sound', '（拍手と 歓声）'],
    [' ♪～', 'sound', '♪～'],
  ]) {
    assert.deepEqual(who(text), [[kind, '', kept]]);
    sound(one(text));
    assert.equal(store(one(text))[0].body, kept);
  }
  assert.deepEqual(who('今日は[音楽]京都に来ました'), [
    ['speech', '', '今日は京都に来ました'],
    ['sound', '', '[音楽]'],
  ]);
  assert.deepEqual(
    read('WEBVTT\n\n00:01.000 --> 00:02.000\n<v 太郎>はい。</v>\n').lines[0].speaker,
    '太郎',
  );
  const claps = joinCaptions([
    { fromMs: 0, toMs: 1000, text: '昨日、駅の前で' },
    { fromMs: 1000, toMs: 1600, text: '（拍手）' },
    { fromMs: 1600, toMs: 3000, text: '友だちに会いました。' },
  ]);
  assert.deepEqual(said(claps), ['昨日、駅の前で友だちに会いました。', '（拍手）']);
  assert.equal(lineAt(claps, 1200), 0);
});

test('marks of the file go, what a reader sees stays', () => {
  const text = (raw) => said(read(`WEBVTT\n\n00:01.000 --> 00:09.000\n${raw}\n`).lines);
  assert.deepEqual(text('A &amp; B は 3 &lt; 5 です。'), ['A & B は 3 < 5 です。']);
  assert.deepEqual(text('<b>太い</b><font color="#fff">文字</font>です。'), ['太い文字です。']);
  assert.deepEqual(text('<ruby>漢字<rt>かんじ</rt></ruby>です。'), ['漢字です。']);
  assert.deepEqual(text('I ❤ <3 です。'), ['I ❤ <3 です。']);
  assert.deepEqual(text('ｶﾒﾗﾊﾞｯｸﾞを買った｡'), ['カメラバッグを買った。']);
  assert.deepEqual(text('厚さは1.5センチです。'), ['厚さは1.5センチです。']);
  assert.deepEqual(text('モーニング娘。のライブです。'), ['モーニング娘。のライブです。']);
  assert.deepEqual(text('1. 卵を割ります。 2. 混ぜます。'), ['1. 卵を割ります。', '2. 混ぜます。']);
  assert.deepEqual(text('Mr. Smithが来ました。'), ['Mr. Smithが来ました。']);
  assert.deepEqual(text('「行くよ」「待って」'), ['「行くよ」', '「待って」']);
  // Two rows must not build the arrow together that the store refuses.
  const arrow = read('WEBVTT\n\n00:01.000 --> 00:09.000\n右へ--\n>左へ行きます。\n').lines;
  assert.equal(store(arrow)[0].body, '右へ-- >左へ行きます。');
  assert.deepEqual(text('え？って思った。'), ['え？って思った。']);
  const count = [3, 2, 1].map((n, i) => ({ fromMs: i * 1000, toMs: i * 1000 + 900, text: `${n}` }));
  assert.ok(!said(joinCaptions(count)).join('|').includes('321'));
  const latin = joinCaptions([
    { fromMs: 0, toMs: 1000, text: '来月New' },
    { fromMs: 1000, toMs: 2000, text: 'Yorkに行きます。' },
  ]);
  assert.deepEqual(said(latin), ['来月New Yorkに行きます。']);
});

test('a live source that knows no ends yet, and lines that do not change when more comes', () => {
  const captions = captionsOf(films.find((film) => film.id === 'game'));
  const live = captions.map(({ fromMs, text }) => ({ fromMs, text }));
  const lines = joinCaptions(live);
  assert.equal(textOf(lines), letters(live.map((caption) => caption.text).join('')));
  sound(lines);
  assert.ok(lines.at(-1).estimated.to);
  const whole = joinCaptions(captions);
  for (let n = 20; n < captions.length; n += 7) {
    const early = joinCaptions(captions.slice(0, n));
    const settled = early.filter((line) => line.toMs < captions[n - 1].fromMs).slice(0, -1);
    assert.deepEqual(whole.slice(0, settled.length), settled, `after ${n} captions`);
  }
});

test('a monologue without any end is cut after clauses, never longer than a line can be', () => {
  const clause = [
    '駅まで歩いていって',
    '電車が遅れていたので',
    'バスに乗ろうとしたけど',
    '人が多くて乗れなかったから',
  ];
  const captions = Array.from({ length: 60 }, (_, i) => ({
    fromMs: i * 2000,
    toMs: i * 2000 + 2000,
    text: clause[i % 4],
  }));
  const lines = joinCaptions(captions);
  assert.equal(textOf(lines), captions.map((caption) => caption.text).join(''));
  for (const line of lines) {
    assert.ok(letters(line.text).length <= 95 && line.toMs - line.fromMs <= 20_000, line.text);
    assert.match(line.text, /(?:いって|ので|けど|から)$/u);
  }
  const unbroken = one('東京都内の公園では朝から多くの人が集まり'.repeat(12));
  assert.ok(unbroken.length >= 3 && unbroken.every((line) => letters(line.text).length <= 95));
});

test('a film too long for one text is kept in several, each accepted', () => {
  const captions = Array.from({ length: 7001 }, (_, i) => ({
    fromMs: i * 1500,
    toMs: i * 1500 + 1400,
    text: `これは${i}番目の字幕です。`,
  }));
  const { lines, dropped } = read(webvtt(captions));
  assert.equal(dropped, 0);
  assert.equal(lines.length, 7001);
  const documents = store(lines, '夜の町/第一部.srt');
  assert.deepEqual(
    documents.map((document) => [document.input.name, document.cues.length]),
    [
      ['夜の町 第一部 1.vtt', 3000],
      ['夜の町 第一部 2.vtt', 3000],
      ['夜の町 第一部 3.vtt', 1001],
    ],
  );
  assert.equal(documents.map((document) => document.body).join('\n\n'), said(lines).join('\n\n'));
  const wide = Array.from({ length: 2900 }, (_, i) => ({
    fromMs: i * 15_000,
    toMs: i * 15_000 + 14_000,
    text: '長い文がここに入ります、'.repeat(7) + 'です。',
  }));
  const long = store(joinCaptions(wide));
  assert.ok(long.length > 1);
  for (const { body } of long) assert.ok(body.length <= TRANSCRIPT_LIMITS.body);
});

test('a mark inside a bracket does not cut the sentence round it', () => {
  for (const text of [
    '彼は（本当！）と驚いた。',
    '何（本当？）から始めるのか分からない。',
    '今日は(すごい！)とても暑いです。',
  ])
    assert.deepEqual(said(joinCaptions([{ fromMs: 0, toMs: 4000, text }])), [text]);
  assert.deepEqual(
    said(joinCaptions([{ fromMs: 0, toMs: 4000, text: 'もう帰る。（本当！）でも待って。' }])),
    ['もう帰る。', '（本当！）', 'でも待って。'],
  );
});

test('a song with its sign only at both ends is sung in between, and the talk after it is not', () => {
  const rows = [
    '聞いてください。',
    '♪ 春が来た 花が',
    '咲いた みんなで',
    '歌おう ♪',
    'いかがでしたか。',
  ];
  const captions = rows.map((text, i) => ({ fromMs: i * 2000, toMs: i * 2000 + 2000, text }));
  const lines = joinCaptions(captions);
  assert.deepEqual(said(lines), rows);
  assert.deepEqual(
    lines.map((line) => line.kind),
    ['speech', 'song', 'song', 'song', 'speech'],
  );
  // One sign at the start of a song and a cheerful one behind a sentence much later: nothing between is sung.
  const talk = ['♪ 春が来た', 'さて、始めましょう。', '今日は楽しいね♪'];
  const kinds = joinCaptions(
    talk.map((text, i) => ({ fromMs: i * 2000, toMs: i * 2000 + 1800, text })),
  );
  assert.deepEqual(
    kinds.map((line) => line.kind),
    ['song', 'speech', 'speech'],
  );
});

test('a sound written beside the words takes none of their seconds', () => {
  const one = (text) => joinCaptions([{ fromMs: 1000, toMs: 6000, text }]);
  for (const text of [
    '(laughter) 行ったわ。',
    'おはようございます。(laughter)',
    '（拍手） では、どうぞ。（笑い）',
  ]) {
    const spoken = one(text).filter((line) => line.kind === 'speech');
    assert.equal(spoken.length, 1);
    assert.deepEqual([spoken[0].fromMs, spoken[0].toMs], [1000, 6000], text);
  }
  const [first, second] = one('行くよ。（拍手）待ってよ。').filter(
    (line) => line.kind === 'speech',
  );
  assert.deepEqual(
    [first.fromMs, first.toMs, second.fromMs, second.toMs],
    [1000, 3222, 3222, 6000],
  );
});

test('captions on top of each other: never shorter than anybody can speak', () => {
  const few = [
    { fromMs: 0, toMs: 4000, text: '昨日のことは' },
    { fromMs: 500, toMs: 4500, text: 'もう忘れたよ。' },
    { fromMs: 1000, toMs: 5000, text: '本当に忘れたの？' },
  ];
  assert.ok(joinCaptions(few)[0].toMs >= 4500);
  const film = Array.from({ length: 40 }, (_, i) => ({
    fromMs: i * 500,
    toMs: i * 500 + 4000,
    text: '昨日の話をもう一度聞いた。',
  }));
  const lines = joinCaptions(film);
  for (const line of lines) {
    assert.ok(line.toMs - line.fromMs >= 1200, 'the end of the sentence is cut off');
    assert.ok(line.estimated.to || line === lines.at(-1));
  }
});

test('a long text without any place to cut is never cut through one sign', () => {
  const text = `${'あ'.repeat(399)}😀${'い'.repeat(900)}`;
  const lines = joinCaptions([{ fromMs: 0, toMs: 60_000, text }]);
  assert.ok(lines.length > 1 && lines.every((line) => line.text.isWellFormed()));
  assert.equal(said(lines).join(''), text);
  assert.ok(lines.every((line) => line.text.length <= 800));
});

test('the seconds of single words stay with them when letters change their width', () => {
  const text = 'ｶﾞﾗｽを割った。次は皿だ。';
  const [, second] = joinCaptions([
    { fromMs: 0, toMs: 5000, text, words: [{ at: text.indexOf('次'), ms: 3210 }] },
  ]);
  assert.deepEqual(
    [second.text, second.fromMs, second.estimated.from],
    ['次は皿だ。', 3210, false],
  );
});

const inRow = (rows, step = 2000) =>
  rows.map((text, i) => ({ fromMs: i * step, toMs: i * step + Math.min(step, 2000) - 100, text }));
const kinds = (lines) => lines.map((line) => `${line.kind} ${line.text}`);

test('a bracket in a sentence belongs to it, wherever it stands and however many there are', () => {
  for (const text of [
    '（まさか！）と思った。',
    '（誰？）から電話が来たのか聞いた。',
    '兄は（やった！）（最高！）と叫んだ。',
    '兄は【危ない！】と叫んだ。',
    '兄は[危ない！]と叫んだ。',
    '兄は（（危ない！））と叫んだ。',
    '兄は（危ない！とか）叫んだ。',
    '兄は（危ない！ 逃げろ！）と叫んだ。',
  ])
    assert.deepEqual(said(one(text)), [text]);
  assert.deepEqual(said(joinCaptions(inRow(['兄は（危ない！', '）と叫んだ。']))), [
    '兄は（危ない！）と叫んだ。',
  ]);
  // Nobody closes it: the marks count as ever.
  assert.equal(one(`兄は（危ない！${'すぐに逃げてください。'.repeat(10)}`).length, 11);
  // A remark behind a whole sentence, a thought of its own, and a bracket nobody closes stay as they were.
  assert.deepEqual(said(one('もう帰る。（嘘！）でも待って。')), [
    'もう帰る。',
    '（嘘！）',
    'でも待って。',
  ]);
  assert.deepEqual(said(one('（どうしよう、もう間に合わない！）すみません、急いでください。')), [
    '（どうしよう、もう間に合わない！）',
    'すみません、急いでください。',
  ]);
  assert.deepEqual(said(joinCaptions(inRow(['面白いね！（笑', '次は京都です。', '行きます。']))), [
    '面白いね！',
    '（笑 次は京都です。'.replace(' ', ''),
    '行きます。',
  ]);
});

test('a song ends with its last sign, whatever stands at the end of its rows', () => {
  const talk = 'ありがとうございました。';
  const song = (rows, step) => kinds(joinCaptions(inRow(['どうぞ。', ...rows, talk], step)));
  const wanted = (rows) => [
    'speech どうぞ。',
    ...rows.map((row) => `song ${row}`),
    `speech ${talk}`,
  ];
  for (const rows of [
    ['♪ 雨がやんだ', '虹が出た。', '歩こう ♪'],
    ['♪♪ 雨がやんだ', '虹が出た', '歩こう ♪♪'],
    ['♪ 雨がやんだ', '虹が出た', '歩こう'],
    ['♪ 雨がやんだ', ...Array.from({ length: 24 }, (_, i) => `道は続く ${i}`), '歩こう ♪'],
  ])
    assert.deepEqual(song(rows), wanted(rows));
  assert.deepEqual(song(['♪ 雨がやんだ', '虹が出た', '歩こう ♪'], 7500).length, 5);
  // Spoken to the hall between two rows: not sung.
  for (const call of ['みんな、元気？', '一緒に！'])
    assert.ok(song(['♪ 雨がやんだ', call, '歩こう ♪']).includes(`speech ${call}`));
  // Behind the sign, in the same caption and in the next.
  assert.deepEqual(kinds(one('♪ 歩こう ♪ いかがでしたか。')), [
    'song ♪ 歩こう ♪',
    'speech いかがでしたか。',
  ]);
  assert.deepEqual(kinds(one('歩こう ♪ いかがでしたか。')), [
    'speech 歩こう ♪',
    'speech いかがでしたか。',
  ]);
  assert.deepEqual(
    kinds(joinCaptions(inRow(['♪ 雨がやんだ', '歩こう ♪ いかがでしたか。', 'では。']))),
    ['song ♪ 雨がやんだ', 'song 歩こう ♪', 'speech いかがでしたか。', 'speech では。'],
  );
  assert.deepEqual(kinds(one('♪ 雨がやんだ ♪ 虹が出た')), ['song ♪ 雨がやんだ ♪ 虹が出た']);
  assert.deepEqual(said(one('るんるん♪るんるん♪')), ['るんるん♪るんるん♪']);
  assert.deepEqual(said(joinCaptions(inRow(['花が咲いて ♪', 'いかがでしたか']))), [
    '花が咲いて ♪',
    'いかがでしたか',
  ]);
  // In a film with full stops, a sentence that begins behind a song's row is not its next row.
  assert.ok(
    kinds(joinCaptions(inRow(['どうぞ。', '♪ 雨がやんだ', '駅の前で', '兄に会った。']))).includes(
      'speech 駅の前で兄に会った。',
    ),
  );
});

test('sounds in one caption come one after the other and last long enough to be seen', () => {
  const spans = (caption) =>
    joinCaptions([caption])
      .filter((line) => line.kind === 'sound')
      .map((line) => [line.fromMs, line.toMs]);
  const from = { fromMs: 1000, toMs: 6000 };
  assert.deepEqual(spans({ ...from, text: '行くよ。（拍手）' }), [[5000, 6000]]);
  assert.deepEqual(spans({ ...from, text: '（拍手）（笑い）行くよ。' }), [
    [1000, 2000],
    [2000, 3000],
  ]);
  assert.deepEqual(spans({ ...from, text: '行くよ。（拍手）（笑い）（歓声）' }), [
    [3000, 4000],
    [4000, 5000],
    [5000, 6000],
  ]);
  assert.deepEqual(spans({ fromMs: 0, toMs: 900, text: '（拍手）はい。（笑い）' }), [
    [0, 450],
    [450, 900],
  ]);
});

test('no line ends before its last word whose second is known', () => {
  const text = '昨日の夜に見た夢をまだ覚えている。';
  const words = (from) => [
    { at: 6, ms: from + 1500 },
    { at: 11, ms: from + 2900 },
  ];
  const film = Array.from({ length: 20 }, (_, i) => ({
    fromMs: i * 600,
    toMs: i * 600 + 3500,
    text,
    words: words(i * 600),
  }));
  for (const [i, line] of joinCaptions(film).entries()) {
    assert.equal(line.toMs, i * 600 + 3500, 'to the end of the caption, and no further');
    assert.deepEqual(
      line.parts.map((part) => [part.at, part.fromMs - i * 600]),
      [
        [0, 0],
        [6, 1500],
        [11, 2900],
      ],
    );
  }
  // A caption that closes before its own last word, and a live one whose end nobody knows.
  for (const toMs of [2000, null]) {
    const [line] = joinCaptions([{ fromMs: 0, toMs, text, words: words(0) }]);
    assert.ok(line.toMs >= 2900 + 6 * 120, String(line.toMs));
  }
  // Two words with one second, and letters that grow fewer between two words.
  const [same] = joinCaptions([
    { fromMs: 0, toMs: 2000, text: 'もう-', words: [1, 2].map((at) => ({ at, ms: 2000 })) },
  ]);
  assert.ok(same.toMs > 2000, String(same.toMs));
  sound(
    joinCaptions([
      {
        fromMs: 0,
        toMs: 4000,
        text: '右へ-->行く',
        words: [2, 4, 5, 6].map((at) => ({ at, ms: at * 500 })),
      },
    ]),
  );
  // A longer caption under a shorter one of the same sentence.
  const [both] = joinCaptions([
    { fromMs: 0, toMs: 4000, text: '昨日の夜に見た', words: [{ at: 5, ms: 2600 }] },
    { fromMs: 500, toMs: 2000, text: '夢を覚えている。' },
  ]);
  assert.ok(both.toMs >= 2600 + 2 * 120, String(both.toMs));
});

test('what is put behind a sentence among friends belongs to it', () => {
  const before = [
    '昨日は楽しかったね',
    'また行こうよ',
    '何時に起きたの',
    '七時くらいかな',
    '眠そうだね',
  ];
  const film = (rows, gap = 600) => {
    let now = 0;
    const captions = [...before, ...rows, 'うんそうだね'].map((text, i) => {
      const fromMs = now;
      const toMs = now + text.length * 125;
      now = toMs + (i === before.length ? gap : 600);
      return { fromMs, toMs, text };
    });
    return said(joinCaptions(captions)).slice(before.length, -1);
  };
  for (const whole of [
    'いないよ二階に',
    '来たよ京都から',
    '知ってるよ駅の前だけど',
    '友達だよ会社の佐藤さん',
    'ごめんね急に来ちゃって',
    'ありがとう手伝ってくれて',
  ])
    assert.deepEqual(film([whole]), [whole]);
  // What could begin a sentence of its own still does.
  for (const two of [
    ['いいね', '次に何する'],
    ['ごめん', 'ちょっと待って'],
    ['すみません', '水を取って'],
    ['寒いですね', '京都から来ました'],
  ])
    assert.deepEqual(film([two.join('')]), two);
  // A breath in the middle of the next sentence.
  assert.deepEqual(film(['毎週出張だそうですね体に', 'は気をつけてください'], 300), [
    '毎週出張だそうですね',
    '体には気をつけてください',
  ]);
  assert.deepEqual(film(['いいね特に', '色がきれい'], 300), ['いいね', '特に色がきれい']);
  assert.deepEqual(film(['いいね最初から', 'やり直そう'], 300), ['いいね', '最初からやり直そう']);
});

test('which line is being said', () => {
  const lines = joinCaptions(captionsOf(films[0]));
  for (const [i, line] of lines.entries()) {
    assert.equal(lineAt(lines, line.fromMs), i);
    assert.equal(lineAt(lines, line.toMs - 1), i);
  }
  assert.equal(lineAt(lines, lines[0].fromMs - 1), -1);
  assert.equal(lineAt(lines, lines[0].toMs + 1), -1);
  assert.equal(lineAt(lines, lines.at(-1).toMs), -1);
  assert.equal(lineAt([], 5), -1);
});

test('five thousand captions are ready in under 300 ms, and asking for the line costs nothing', (t) => {
  const some = films.flatMap(captionsOf);
  let now = 0;
  const captions = Array.from({ length: 5000 }, (_, i) => {
    const { fromMs, toMs, text } = some[i % some.length];
    const from = now;
    now += toMs - fromMs + (i % 3) * 200;
    return { fromMs: from, toMs: from + toMs - fromMs, text };
  });
  const file = webvtt(captions);
  const auto = rolling(
    captions.map((caption) => ({ ...caption, text: caption.text.replaceAll('\n', '') })),
  );
  // On a busy computer the clock also counts other programs, so the time this one worked counts if it is less.
  const best = (run) =>
    Math.min(
      ...Array.from({ length: 5 }, () => {
        const start = performance.now();
        const worked = process.cpuUsage();
        run();
        const clocked = performance.now() - start;
        const { user, system } = process.cpuUsage(worked);
        return Math.min(clocked, (user + system) / 1000);
      }),
    );
  const open = best(() => joinCaptions([{ fromMs: 0, toMs: 9000, text: '（'.repeat(50_000) }]));
  assert.ok(open < 300, `a bracket nobody closes: ${open}`);
  const { lines } = read(file);
  const plain = best(() => readSubtitles(file));
  const rolled = best(() => readSubtitles(auto));
  const asked = best(() => {
    for (let ms = 0; ms < 6000; ms += 1) lineAt(lines, (ms * 7919) % now);
  });
  t.diagnostic(
    `a file ${plain.toFixed(0)} ms, rolling ${rolled.toFixed(0)} ms, 6,000 questions ${asked.toFixed(1)} ms`,
  );
  assert.ok(plain < 300 && rolled < 300, `${plain} ${rolled}`);
  assert.ok(asked < 300, String(asked));
});

test('broken files: a reason or what could be read, never an exception', (t) => {
  const captions = captionsOf(films[1]);
  const good = webvtt(captions);
  const srt = captions
    .map((c, i) => `${i + 1}\n${clock(c.fromMs, ',')} --> ${clock(c.toMs, ',')}\n${c.text}\n`)
    .join('\n');
  const cue = '00:00:02.000 --> 00:00:04.000\nはい。\n';
  const noise = String.fromCharCode(...Array.from({ length: 3000 }, (_, i) => (i * 73) % 256));
  const reasons = {
    empty: [
      '',
      ' ',
      '\n\n\n',
      '\ufeff',
      'WEBVTT',
      'WEBVTT\n\n',
      'WEBVTT\n\nNOTE nur eine Notiz\n',
      'WEBVTT\n\n00:01.000 --> 00:02.000\n\n',
      '1\n00:00:01,000 --> 00:00:02,000\n\n\n2\n00:00:03,000 --> 00:00:04,000\n\n',
    ],
    'not-text': [
      null,
      undefined,
      7,
      {},
      [],
      noise,
      '\u0000'.repeat(50),
      '\ufffd\ufffd\ufffdあ',
      '\ufffd'.repeat(400) + good,
    ],
    'no-times': [
      '昨日、駅の前で友だちに会いました。',
      '{"events":[]}',
      '<html><body>404</body></html>',
      'https://youtu.be/abcdefghijk',
    ],
    'unknown-offset': [`WEBVTT\nX-TIMESTAMP-MAP=LOCAL:00:00:00.000,MPEGTS:900000\n\n${cue}`],
    'out-of-order': [
      webvtt([...captions].reverse()),
      webvtt([captions[3], captions[1], captions[2]]),
      webvtt(captions.slice(20)) + webvtt(captions.slice(0, 20)).slice(6),
      srt.split('\n\n').reverse().join('\n\n'),
    ],
    'cut-off': [
      good.slice(0, good.lastIndexOf('-->') + 2),
      good.slice(0, good.lastIndexOf('-->') + 3),
      good.slice(0, good.lastIndexOf('-->') + 9),
      good.slice(0, good.lastIndexOf('-->') + 16),
      good.slice(0, good.lastIndexOf('-->') + 17),
      srt.slice(0, srt.lastIndexOf('-->') + 12),
      `WEBVTT\n\n00:00:0x.000 --> 00:00:04.000\nはい。\n\n${cue}`,
      `WEBVTT\n\n00:00:09.000 --> 00:00:04.000\nはい。\n`,
      `WEBVTT\n\n00:00:61.000 --> 00:01:02.000\nはい。\n\n00:01:03.000 --> 00:01:04.000\nうん。\n`,
      `WEBVTT\n\n-->\nはい。\n`,
      `WEBVTT\n\n--> 00:00:04.000\nはい。\n`,
      `WEBVTT\n\n99999999:00:00.000 --> 99999999:00:01.000\nはい。\n`,
      `1\n00:00:01,000 -->\nはい。\n`,
    ],
  };
  let files = 0;
  const check = (text, why) => {
    files += 1;
    const result = readSubtitles(text);
    if (why) assert.equal(result.why, why, JSON.stringify(String(text).slice(0, 80)));
    sound(result.lines);
    if (result.lines.length) store(result.lines);
    return result;
  };
  for (const [why, texts] of Object.entries(reasons)) for (const text of texts) check(text, why);
  const named = files;
  // A cut inside the words of the last caption can't be seen; everything before it is there.
  for (let i = 1; i <= 40; i += 1) {
    const { lines } = check(good.slice(0, Math.floor((good.length * i) / 41)));
    assert.ok(marksOf(films[1]).all.startsWith(textOf(lines)) || i < 3, `cut ${i}`);
  }
  t.diagnostic(`${named} files with a named reason, ${files - named} cut at any place`);
  assert.ok(named >= 30 && files >= 50);
  for (const list of [
    null,
    undefined,
    'x',
    [null],
    [{}],
    [{ fromMs: NaN, text: 'あ' }],
    [{ fromMs: -5, text: 'あ' }],
  ])
    assert.deepEqual(joinCaptions(list), []);
  assert.deepEqual(storedText([], { name: 'x' }), []);
});

test('two thousand films of random pieces: every letter is there and the store takes every line', () => {
  const pieces =
    '昨日 、 。 行きました です ます ね けど 「 」 ？ … ―― （拍手） [音楽] （拍手と\n歓声） ♪ ♪\n 太郎： － -- > >> ≫ \n \n－ 3 10:30 New York . ・・・ （ ） て だから はい を の ｶﾒﾗ 𠮷 👨‍👩‍👧 \u200b --> <i> &amp; ~ ー っ 1. \\N'
      .split(' ')
      .concat(' ', '　');
  let state = 20270101;
  const random = (below) => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return (((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296) * below;
  };
  // Dashes and arrows that open a speaker's turn are layout; the order changes where captions overlap.
  const counted = (text) =>
    [...text.replace(/-->/gu, '→').normalize('NFKC')]
      .filter((sign) => !/[\s\u200b\-‐‑–>≫]/u.test(sign))
      .sort()
      .join('');
  for (let film = 0; film < 2000; film += 1) {
    const captions = [];
    let now = 0;
    for (let n = random(12); n > 0; n -= 1) {
      const text = Array.from({ length: 1 + random(8) }, () => pieces[random(pieces.length) | 0]);
      const length = 1 + Math.floor(random(4000));
      captions.push({
        fromMs: now,
        toMs: random(10) < 1 ? null : now + length,
        text: text.join(''),
        words:
          random(2) < 1
            ? []
            : text.map((_, i) => ({
                at: text.slice(0, i).join('').length,
                ms: now + Math.floor(((length * 1.2) / text.length) * i),
              })),
      });
      now += random(6) < 1 ? 0 : Math.floor(random(4500));
    }
    const shown = JSON.stringify(captions);
    const lines = joinCaptions(captions);
    assert.equal(
      counted(lines.map((line) => line.text).join('\n')),
      counted(captions.map((caption) => caption.text).join('\n')),
      shown,
    );
    sound(lines);
    const kept = store(lines).flatMap(({ cues, body }) =>
      cues.map((cue) => [cue.startMs, body.slice(cue.start, cue.end)]),
    );
    assert.deepEqual(
      kept,
      lines.map((line) => [line.fromMs, line.text]),
      shown,
    );
    store(readSubtitles(webvtt(captions.filter((caption) => caption.toMs))).lines);
  }
});

process.stdout.write(
  `${films.reduce((sum, film) => sum + film.captions.length, 0)} captions in ${films.length} films\n`,
);
