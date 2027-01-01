/** Common to pasted sources, listening, ordinary sentence practice and films.
 * The film room itself is loaded only when opened, including from a saved source. */
/** S, D, the app's own dictionary and depth, and the modules the record is written with. */
export let filmApp = null;
export function handIn(given) {
  filmApp = given;
}

// ------------------------------------------------------------------ one sentence card

/** So many sentences the store holds (MAX_ENTRIES in sentence-practice.mjs). From here on it is asked itself. */
const FULL = 2000;

const phraseOf = ({ origin }) => origin.text.slice(origin.start, origin.end);

/** What of the store has a say in a new card: the first sentence that asks for the same words (its promise is carried on) and
 * the same card, if it is there. The others are checked where the whole record is, in the write itself. */
function storeFor(root, words, id = null) {
  if (!root || root.entries.length >= FULL) return root ?? null;
  const first = root.entries.find(({ plan }) => phraseOf(plan) === words);
  const same = root.entries.find(({ plan }) => plan.id === id);
  return {
    version: root.version,
    entries: [...new Set([first, same])].filter(Boolean),
    responses: [],
    grades: [],
  };
}

/** The record with this one source in its inbox: a record with two hundred films takes half a second to read, and the other
 * sources have no say in this sentence. A source read from a file leans on more than itself: there the inbox stays whole. */
function withItsSource(record, { sourceKind, sourceId }) {
  const inbox = record.sourceInbox;
  const entry =
    sourceKind === 'personal-reading' && inbox?.entries.find(({ id }) => id === sourceId);
  return !entry || inbox.files?.some(({ captureId }) => captureId === sourceId)
    ? record
    : { ...record, sourceInbox: { version: 1, entries: [entry] } };
}

/**
 * One sentence as a card, for the record as it stands in the write (`latest`): no screen, no redraw. The page of a sentence
 * and 今の in a film both write with it. Throws in the record's own words when the source or the store refuses.
 * → { id, patch: { sentencePractice, teacherContexts, taken? } }
 */
export function sentenceCard(
  latest,
  { context, start, end, modes, at, id, readingCue = null, listeningCue },
) {
  const { D, practice } = filmApp;
  filmApp.assertLearningSource(withItsSource(latest, context), context);
  const passage =
    context.sourceKind === 'bundled-passage' &&
    D.passages.find((one) => one.id === context.sourceId);
  const { tokenSpan } = passage
    ? practice.prepareBundledSentencePractice(
        context,
        passage.tokens.map((token) => token.s),
      )
    : { tokenSpan: null };
  if (
    listeningCue &&
    JSON.stringify(filmApp.currentSentenceListeningCue(context)) !== JSON.stringify(listeningCue)
  )
    throw new Error('listening-cue-changed');
  const root = latest.sentencePractice;
  const current = storeFor(root, context.quote.slice(start, end));
  let candidate;
  if (readingCue) {
    const prepared = practice.prepareBundledKanjiReading(context, passage, readingCue.focusKanji);
    if (
      JSON.stringify(prepared.readingCue) !== JSON.stringify(readingCue) ||
      modes.join() !== 'kanji-reading'
    )
      throw new Error('reading-cue-changed');
    candidate = practice.createKanjiReadingPractice({ ...prepared, at, id, current });
  } else
    candidate = practice.createSentencePractice({
      context,
      start,
      end,
      tokenSpan,
      modes,
      at,
      id,
      current,
      listeningCue,
    });
  const near = storeFor(root, phraseOf(candidate.plan), candidate.plan.id);
  const accepted = practice.acceptSentencePractice(near, candidate);
  const saved = accepted.entries.find(({ plan }) => plan.id === candidate.plan.id);
  const entries = [...(root?.entries ?? [])];
  const place = entries.findIndex(({ plan }) => plan.id === saved.plan.id);
  entries.splice(place < 0 ? entries.length : place, place < 0 ? 0 : 1, saved);
  const patch = {
    sentencePractice: { ...(root ?? accepted), entries },
    teacherContexts: {
      ...filmApp.contexts.selectTeacherContext(latest.teacherContexts, context),
      activeRef: latest.teacherContexts?.activeRef || null,
    },
  };
  const asks = modes.some((mode) => ['cloze', 'kanji-reading'].includes(mode));
  if (asks && !latest.taken.some((row) => row.t === 'sentence' && row.id === saved.plan.id))
    patch.taken = [
      ...latest.taken,
      {
        t: 'sentence',
        id: saved.plan.id,
        label: context.quote,
        kind: readingCue ? '文中の語の読み' : '文の穴埋め',
        kindEn: readingCue ? 'word reading in context' : 'sentence cloze',
        ts: Date.parse(at),
        started: Date.parse(at),
        sourceContextRef: context.id,
      },
    ];
  return { id: saved.plan.id, patch };
}

/** The page of a source that is listened to elsewhere: its place, its transcripts and excerpts. As it was in corridor.js. */
export function createListeningForms(host) {
  const { S, tx, el, render, recordReady, recordWritable, commitStorePatch, openSourceReading, listeningField, transcriptRangeLabel, appendListeningLink, appendTranscriptTime, protectSourcePaste, keepSourceEditPlace, replaceSourceDraft, sourceEditPoint, openSubmittedReading } = host;
  const listeningExcerptDrafts = new Map();
  function listeningExcerptDraft(sourceId) {
    const key = `${host.recordEpoch}:${sourceId}`;
    if (listeningExcerptDrafts.has(key)) return listeningExcerptDrafts.get(key);
    const state = { recovery: null, draft: null, error: false, pending: false };
    const epoch = host.recordEpoch, installation = host.recordInstallation, app = host.recordApp;
    try {
      state.recovery = host.sources.createListeningExcerptRecovery({ storage: localStorage,
        installationText: installation.text, databaseName: installation.databaseName, sourceId,
        assertCurrent: () => recordWritable(epoch) && installation === host.recordInstallation && app === host.recordApp && installation.assertCurrent() === true });
      state.draft = state.recovery.read();
    } catch { state.error = true; }
    listeningExcerptDrafts.set(key, state); return state;
  }
  const listeningTranscriptDrafts = new Map();
  function listeningTranscriptDraft(sourceId) {
    const key = `${host.recordEpoch}:${sourceId}`;
    if (listeningTranscriptDrafts.has(key)) return listeningTranscriptDrafts.get(key);
    const state = { recovery: null, draft: null, error: false, pending: false, loading: false, fileRequest: 0, preview: null };
    const epoch = host.recordEpoch, installation = host.recordInstallation, app = host.recordApp;
    try {
      state.recovery = host.sources.createListeningTranscriptRecovery({ storage: localStorage,
        installationText: installation.text, databaseName: installation.databaseName, sourceId,
        assertCurrent: () => recordWritable(epoch) && installation === host.recordInstallation && app === host.recordApp && installation.assertCurrent() === true });
      state.draft = state.recovery.read();
    } catch { state.error = true; }
    listeningTranscriptDrafts.set(key, state); return state;
  }
  function renderListeningSource(main, saved) {
    const module = host.sources, inbox = module.parseSourceInbox(S.sourceInbox);
    const transcript = module.selectListeningTranscript(inbox, saved.id);
    if (transcript) { renderListeningTranscript(main, saved, transcript); return; }
    const excerpt = module.selectListeningExcerpt(inbox, saved.id);
    if (excerpt) {
      const source = module.selectSourceCapture(inbox, excerpt.sourceId);
      main.append(el('p', 'feed-meta', tx(`自分で用意した抜粋 · ${module.formatMediaTime(excerpt.startSeconds)}${excerpt.endSeconds === null ? '' : `–${module.formatMediaTime(excerpt.endSeconds)}`}`,
        `Transcript excerpt supplied by you · ${module.formatMediaTime(excerpt.startSeconds)}${excerpt.endSeconds === null ? '' : `–${module.formatMediaTime(excerpt.endSeconds)}`}`)));
      appendListeningLink(main, source.encounterUrl, excerpt.startSeconds, 'listening-excerpt-original');
      const parent = el('button', 'chip', tx('元の出典と、ほかの抜粋', 'Source and other excerpts')); parent.type = 'button'; parent.id = 'listening-excerpt-parent';
      parent.addEventListener('click', () => openSourceReading(excerpt.sourceId, null, host.learningSourceVisit)); main.append(parent); return;
    }
    if (!saved.encounterUrl) return;
    const listening = module.selectListeningSource(inbox, saved.id);
    if (!listening) {
      const panel = el('details', 'listening-panel'); panel.id = 'listening-setup';
      panel.append(el('summary', '', tx('あとで聞く出典として残す', 'Use as a listening source')));
      const form = el('form', 'listening-form'); form.id = 'listening-register-form';
      const kindLabel = el('label', '', tx('出典の種類', 'Source type')); kindLabel.htmlFor = 'listening-kind';
      const kind = el('select', 'chat-field'); kind.id = kindLabel.htmlFor;
      for (const [value, label] of [['video', tx('動画', 'Video')], ['podcast', tx('ポッドキャスト', 'Podcast')]]) {
        const option = el('option', '', label); option.value = value; kind.append(option);
      }
      form.append(kindLabel, kind);
      const creator = listeningField(form, 'listening-creator', tx('チャンネル・制作者（省略可）', 'Channel or creator (optional)')); creator.maxLength = 500;
      const save = el('button', 'chip', tx('聞く出典として保存', 'Save listening source')); save.type = 'submit'; save.id = 'listening-register-save'; save.disabled = !recordWritable();
      const status = el('p', 'teacher-note', tx('保存されるのはリンクだけです。動画は保存されません。',
        'Only the link is saved, not the video.')); status.setAttribute('role', 'status');
      form.addEventListener('submit', async (event) => {
        event.preventDefault(); if (save.disabled || !recordWritable()) return;
        const epoch = host.recordEpoch, input = { sourceId: saved.id, kind: kind.value, creator: creator.value }; save.disabled = true;
        const kept = await commitStorePatch((latest) => ({ sourceInbox: module.registerListeningSource(latest.sourceInbox, input) }));
        if (kept && recordReady(epoch) && form.isConnected) render();
        else if (form.isConnected) { status.textContent = tx('まだ保存できていない。入力はここに残る。', 'This has not been saved. Your input stays here.'); save.disabled = !recordWritable(); }
      });
      form.append(save, status); panel.append(form); main.append(panel); return;
    }
    const section = el('section', 'listening-panel'); section.id = 'listening-source';
    section.append(el('h2', '', listening.kind === 'video' ? tx('動画を聴く', 'Listening · video') : tx('ポッドキャストを聴く', 'Listening · podcast')));
    if (listening.creator) section.append(el('p', 'feed-meta', listening.creator));
    if (listening.position) appendListeningLink(section, saved.encounterUrl, listening.position.seconds, 'listening-resume');
    const form = el('form', 'listening-form'); form.id = 'listening-position-form';
    const time = listeningField(form, 'listening-position', tx('最後に確認した時間（分:秒 または 時:分:秒）', 'Last confirmed time (m:ss or h:mm:ss)'),
      listening.position ? module.formatMediaTime(listening.position.seconds) : ''); time.maxLength = 20; time.placeholder = '1:13';
    const save = el('button', 'chip', tx('この位置を覚えておく', 'Keep this listening place')); save.type = 'submit'; save.id = 'listening-position-save'; save.disabled = !recordWritable();
    const status = el('p', 'teacher-note', listening.position ? tx(`確認した位置 ${module.formatMediaTime(listening.position.seconds)}`, `Saved place ${module.formatMediaTime(listening.position.seconds)}`)
      : tx('聞いた位置はまだ保存していない。元のアプリで確認した時間を入力する。', 'No listening place saved yet. Enter the time you confirmed in the original player.'));
    status.id = 'listening-position-status'; status.setAttribute('role', 'status');
    form.addEventListener('submit', async (event) => {
      event.preventDefault(); if (save.disabled || !recordWritable()) return;
      const epoch = host.recordEpoch; save.disabled = true;
      try {
        const input = { sourceId: saved.id, seconds: module.parseMediaTime(time.value), revision: crypto.randomUUID(),
          confirmedAt: new Date().toISOString(), expectedRevision: listening.position?.revision || null };
        let failure = null;
        const kept = await commitStorePatch((latest) => {
          try { return { sourceInbox: module.confirmListeningPosition(latest.sourceInbox, input) }; }
          catch (error) { failure = error; throw error; }
        });
        if (!kept) throw failure || new Error('position-save-failed');
        if (recordReady(epoch) && form.isConnected) render();
      } catch (error) {
        if (status.isConnected) status.textContent = error?.code === 'invalid-media-time'
          ? tx('1:13 や 1:02:30 の形で入力する。位置はまだ変わっていない。', 'Enter a time such as 1:13 or 1:02:30. The saved place has not changed.')
          : error?.code === 'listening-position-conflict'
            ? tx('保存位置が変わった。この出典を開き直して確認する。', 'The saved place changed. Reopen this source to check it before saving again.')
            : tx('位置を保存できなかった。入力した時間はここに残る。', 'The listening place could not be saved. Your entered time stays here.');
      } finally { if (form.isConnected) save.disabled = !recordWritable(); }
    });
    form.append(save, status); section.append(form);
    renderTranscriptImportForm(section, saved);
    renderListeningExcerptForm(section, saved, listening);
    for (const link of (inbox.transcripts || []).filter((entry) => entry.sourceId === saved.id)) {
      const open = el('button', 'source-inbox-title', tx(`${link.document.input.name} · ${link.document.cues.length} 個の字幕`,
        `${link.document.input.name} · ${link.document.cues.length} ${link.document.cues.length === 1 ? 'caption' : 'captions'}`));
      open.type = 'button'; open.dataset.listeningTranscript = link.captureId;
      open.addEventListener('click', () => openSourceReading(link.captureId, null, host.learningSourceVisit)); section.append(open);
    }
    for (const link of (inbox.excerpts || []).filter((entry) => entry.sourceId === saved.id)) {
      const capture = module.selectSourceCapture(inbox, link.captureId);
      const open = el('button', 'source-inbox-title', `${module.formatMediaTime(link.startSeconds)} · ${[...capture.candidate.article.body.text.trim()].slice(0, 70).join('')}`);
      open.type = 'button'; open.dataset.listeningExcerpt = link.captureId;
      open.addEventListener('click', () => openSourceReading(link.captureId, null, host.learningSourceVisit)); section.append(open);
    }
    main.append(section);
  }
  function renderListeningExcerptForm(section, saved, listening) {
    const module = host.sources, state = listeningExcerptDraft(saved.id);
    const panel = el('details', 'listening-panel'); panel.id = 'listening-excerpt-panel'; panel.open = !!state.draft;
    panel.append(el('summary', '', tx('字幕・書き起こしの抜粋を残す', 'Keep a transcript excerpt')));
    panel.append(el('p', 'teacher-note', tx('文章を貼り付け、直してから保存します。',
      'Paste the text and correct it before saving.')));
    const form = el('form', 'listening-form'); form.id = 'listening-excerpt-form';
    const initial = state.draft?.input || { text: '', start: listening.position ? module.formatMediaTime(listening.position.seconds) : '', end: '' };
    const start = listeningField(form, 'listening-excerpt-start', tx('抜粋の開始時刻', 'Excerpt starts at'), initial.start); start.maxLength = 20; start.placeholder = '1:13';
    const end = listeningField(form, 'listening-excerpt-end', tx('終了時刻（省略可）', 'Ends at (optional)'), initial.end); end.maxLength = 20; end.placeholder = '1:40';
    const body = listeningField(form, 'listening-excerpt-text', tx('自分で用意した抜粋', 'Transcript excerpt supplied by you'), initial.text, true); body.maxLength = module.SOURCE_INBOX_LIMITS.text;
    const save = el('button', 'chip', tx('抜粋と時刻を保存', 'Save excerpt and time')); save.type = 'submit'; save.id = 'listening-excerpt-save';
    // Treat excerpts like all other source text editors.
    const status = el('p', 'teacher-note'); status.id = 'listening-excerpt-status'; status.setAttribute('role', 'status');
    protectSourcePaste(body, status);
    keepSourceEditPlace(body, () => state.draft);
    const refresh = () => {
      save.disabled = state.pending || !recordWritable() || !body.value.trim() || !start.value.trim();
      status.textContent = state.error ? tx('下書きを端末に保存できない。閉じる前に文章と時刻をコピーする。',
        'This draft could not be saved on this device. Copy the text and times before closing.')
        : tx('下書きはこの端末にあります。', 'Draft on this device.');
    };
    const remember = () => {
      const input = { text: body.value, start: start.value, end: end.value };
      if (state.draft && JSON.stringify(state.draft.input) === JSON.stringify(input)) return;
      state.draft = { revision: crypto.randomUUID(), editedAt: new Date().toISOString(), input };
      try { if (!state.recovery) throw new Error('draft-unavailable'); state.recovery.edit(input, state.draft.revision, state.draft.editedAt); state.error = false; }
      catch { state.error = true; }
    };
    form.addEventListener('input', () => { remember(); refresh(); });
    form.addEventListener('submit', async (event) => {
      event.preventDefault(); if (save.disabled || !recordWritable()) return;
      remember(); const submitted = state.draft, epoch = host.recordEpoch; state.pending = true; save.disabled = true;
      const place = sourceEditPoint(submitted);
      try {
        const input = { id: submitted.revision, capturedAt: submitted.editedAt, text: submitted.input.text,
          startSeconds: module.parseMediaTime(submitted.input.start), endSeconds: submitted.input.end.trim() ? module.parseMediaTime(submitted.input.end) : null };
        if (input.endSeconds !== null && input.endSeconds <= input.startSeconds) throw new Error('invalid-excerpt-range');
        const kept = await commitStorePatch((latest) => ({ sourceInbox: module.addListeningExcerpt(latest.sourceInbox, saved.id, input) }));
        if (!kept || !recordWritable(epoch)) throw new Error('excerpt-save-failed');
        let cleared = false;
        try { cleared = state.recovery?.consume(submitted.revision) === true; } catch { state.error = true; }
        if (cleared && state.draft?.revision === submitted.revision) state.draft = null;
        if (form.isConnected && !state.draft) openSubmittedReading(submitted, place, host.learningSourceVisit);
        else if (status.isConnected) status.textContent = tx('抜粋を保存した。ここに残った下書きは、閉じる前に確認する。',
          'The excerpt is saved. Check the draft still here before closing.');
      } catch (error) {
        if (status.isConnected) status.textContent = error?.code === 'invalid-media-time' || error?.message === 'invalid-excerpt-range'
          ? tx('開始・終了時刻を確認する。終了は開始より後にする。下書きは残っている。', 'Check the times; the end must be after the start. Your draft is kept.')
          : tx('抜粋はまだ保存できていない。下書きはここに残る。', 'The excerpt has not been saved. Your draft stays here.');
      } finally { state.pending = false; if (form.isConnected) save.disabled = !recordWritable() || !body.value.trim() || !start.value.trim(); }
    });
    form.append(save, status); panel.append(form); section.append(panel); refresh();
  }
  function renderListeningTranscript(main, saved, transcript) {
    const transcriptDoc = transcript.document, input = transcriptDoc.input;
    main.append(el('p', 'feed-meta', tx(`自分で用意した${input.origin === 'file' ? 'ファイル' : '文章'} · ${input.name} · ${transcriptDoc.cues.length} 個の字幕`,
      `Supplied by you · ${input.origin === 'file' ? 'file' : 'pasted text'} · ${input.name} · ${transcriptDoc.cues.length} ${transcriptDoc.cues.length === 1 ? 'caption' : 'captions'}`)));
    const first = transcriptDoc.cues[0], context = S.sourceContextReturn;
    const selection = context?.sourceId === saved.id && context.sourceDigest === transcriptDoc.bodySha256 &&
      transcriptDoc.body.slice(context.start, context.end) === context.quote ? context : { sourceDigest: transcriptDoc.bodySha256,
      start: first.start, end: first.end, quote: transcriptDoc.body.slice(first.start, first.end) };
    appendTranscriptTime(main, saved, selection, 'transcript-original-time');
    const actions = el('div', 'teacher-actions');
    const parent = el('button', 'chip', tx('元の出典と字幕へ', 'Source and transcripts')); parent.type = 'button'; parent.id = 'transcript-parent';
    parent.addEventListener('click', () => openSourceReading(transcript.sourceId, null, host.learningSourceVisit));
    const download = el('button', 'chip', tx('用意した字幕をダウンロード', 'Download supplied transcript')); download.type = 'button'; download.id = 'transcript-download';
    download.addEventListener('click', () => {
      const blob = new Blob([input.text], { type: input.format === 'webvtt' ? 'text/vtt;charset=utf-8' : 'text/plain;charset=utf-8' });
      const link = el('a'); link.href = URL.createObjectURL(blob);
      link.download = input.origin === 'file' ? input.name : `transcript.${input.format === 'webvtt' ? 'vtt' : 'srt'}`; document.body.append(link);
      link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    });
    actions.append(parent, download); main.append(actions);
    const index = el('details', 'listening-panel'); index.id = 'transcript-cues';
    index.append(el('summary', '', tx('字幕の時刻から読む', 'Read from a caption time')));
    let shown = 0;
    const more = el('button', 'chip', tx('字幕をもっと表示', 'Show more captions')); more.type = 'button'; more.id = 'transcript-cues-more';
    const addRows = () => {
      const limit = Math.min(transcriptDoc.cues.length, shown + 50);
      for (; shown < limit; shown++) {
        const cue = transcriptDoc.cues[shown], quote = transcriptDoc.body.slice(cue.start, cue.end);
        const open = el('button', 'source-inbox-title', `${transcriptRangeLabel(cue)} · ${[...quote].slice(0, 60).join('')}`);
        open.type = 'button'; open.dataset.transcriptCue = String(shown);
        open.addEventListener('click', () => openSourceReading(saved.id, { sourceId: saved.id, sourceDigest: transcriptDoc.bodySha256,
          start: cue.start, end: cue.end, quote }, host.learningSourceVisit)); index.insertBefore(open, more);
      }
      more.hidden = shown === transcriptDoc.cues.length;
    };
    more.addEventListener('click', addRows); index.append(more); addRows(); main.append(index);
  }
  function renderTranscriptImportForm(section, saved) {
    const module = host.sources, state = listeningTranscriptDraft(saved.id), epoch = host.recordEpoch;
    state.fileRequest++; state.loading = false; state.preview = null;
    const panel = el('details', 'listening-panel'); panel.id = 'transcript-import-panel'; panel.open = !!state.draft;
    panel.append(el('summary', '', tx('時刻付き字幕を持ち込む', 'Import a timed transcript')));
    panel.append(el('p', 'teacher-note', tx('用意した UTF-8 の .vtt / .srt ファイル（1 MB 以内）、または字幕の文章を使う。取り込む前に内容を確認できる。',
      'Use a UTF-8 .vtt or .srt file (up to 1 MB), or paste timed subtitles. Preview the text before keeping it.')));
    const form = el('form', 'listening-form'); form.id = 'transcript-import-form';
    const label = el('label', '', tx('字幕ファイルを選ぶ', 'Choose a subtitle file')); label.htmlFor = 'transcript-import-file';
    const file = el('input', 'chat-field'); file.type = 'file'; file.id = label.htmlFor; file.accept = '.vtt,.srt,text/vtt,application/x-subrip';
    const paste = el('button', 'chip', tx('字幕を編集・貼り付け', 'Edit or paste subtitles')); paste.type = 'button'; paste.id = 'transcript-use-paste';
    const formatLabel = el('label', '', tx('字幕の形式', 'Subtitle format')); formatLabel.htmlFor = 'transcript-import-format';
    const format = el('select', 'chat-field'); format.id = formatLabel.htmlFor;
    for (const [value, title] of [['webvtt', 'WebVTT (.vtt)'], ['srt', 'SubRip (.srt)']]) { const option = el('option', '', title); option.value = value; format.append(option); }
    form.append(label, file, paste, formatLabel, format);
    const body = listeningField(form, 'transcript-import-text', tx('字幕の内容（時刻を含む）', 'Subtitle text, including times'), '', true);
    body.maxLength = module.TRANSCRIPT_LIMITS.characters; body.spellcheck = false;
    const name = el('p', 'feed-meta'); name.id = 'transcript-import-name';
    const preview = el('button', 'chip', tx('内容を確認', 'Preview transcript')); preview.type = 'button'; preview.id = 'transcript-preview';
    const save = el('button', 'chip', tx('字幕と時刻を保存', 'Save transcript and times')); save.type = 'submit'; save.id = 'transcript-import-save';
    const summary = el('div', 'transcript-preview'); summary.id = 'transcript-preview-content';
    const status = el('p', 'teacher-note'); status.id = 'transcript-import-status'; status.setAttribute('role', 'status');
    protectSourcePaste(body, status);
    let editingCopy = false;
    const defaults = () => ({ origin: 'paste', format: 'webvtt', name: 'Pasted transcript', text: '' });
    state.updateControls = () => {
      if (!form.isConnected) return;
      preview.disabled = state.loading || state.pending || !recordWritable(epoch) || !state.draft?.input.text.trim();
      save.disabled = preview.disabled || state.preview?.revision !== state.draft?.revision;
    };
    const refresh = (replace = false) => {
      const input = state.draft?.input || defaults();
      if (replace) { body.value = input.text; format.value = input.format; }
      body.readOnly = input.origin === 'file' && !editingCopy; format.disabled = body.readOnly;
      name.textContent = input.origin === 'file' ? input.name : tx('貼り付けた字幕', 'Pasted subtitles');
      preview.disabled = state.loading || state.pending || !recordWritable(epoch) || !input.text.trim();
      save.disabled = preview.disabled || state.preview?.revision !== state.draft?.revision;
      status.textContent = state.loading ? tx('字幕ファイルを開いている…', 'Opening the subtitle file…')
        : state.error ? tx('下書きを端末に保存できない。閉じる前に文章をコピーするか、元のファイルを残す。', 'This draft could not be saved on this device. Copy the text or keep the original file before closing.')
          : tx('下書きはこの端末にあります。', 'Draft on this device.');
    };
    const remember = (input) => {
      if (JSON.stringify(state.draft?.input) === JSON.stringify(input)) return;
      state.draft = { input, revision: crypto.randomUUID(), editedAt: new Date().toISOString() }; state.preview = null; summary.replaceChildren();
      try { if (!state.recovery) throw new Error('draft-unavailable'); state.recovery.edit(input, state.draft.revision, state.draft.editedAt); state.error = false; }
      catch { state.error = true; }
    };
    body.addEventListener('input', () => { remember({ ...defaults(), format: format.value, text: body.value }); refresh(); });
    format.addEventListener('change', () => { remember({ ...defaults(), format: format.value, text: body.value }); refresh(); });
    paste.addEventListener('click', () => {
      state.fileRequest++; state.loading = false;
      // Changing the input mode alone is not an edit. Keep the original file,
      // including byte-exact line endings, until the learner changes the text.
      editingCopy = true; refresh(); body.focus();
    });
    file.addEventListener('change', async () => {
      const selected = file.files?.[0]; file.value = ''; if (!selected || !recordWritable(epoch)) return;
      const request = ++state.fileRequest, revision = state.draft?.revision; state.loading = true; refresh(); let message = null;
      try {
        const extension = selected.name.toLowerCase().match(/\.(vtt|srt)$/u)?.[1];
        if (!extension || selected.size > 1000000 || selected.name.length > 255) throw new Error('file-format');
        const bytes = await selected.arrayBuffer();
        if (request !== state.fileRequest || !form.isConnected || !recordWritable(epoch)) return;
        if (revision !== state.draft?.revision) { message = tx('ファイルを開く間に下書きが変わった。必要なら同じファイルをもう一度選ぶ。',
          'Your draft changed while the file opened. Choose the file again to use it.'); return; }
        const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
        if (text.length > module.TRANSCRIPT_LIMITS.characters) throw new Error('file-capacity');
        const next = { origin: 'file', format: extension === 'vtt' ? 'webvtt' : 'srt', name: selected.name, text };
        if (module.previewListeningTranscript(next).status !== 'available') {
          message = tx('字幕の形式か時刻を確認する。前の下書きは変えていない。',
            'Check the subtitle format and times. Your draft is unchanged.'); return;
        }
        const previous = state.draft?.input;
        if (previous?.text && previous.text !== next.text &&
            !window.confirm(tx('今の字幕の下書きを選んだファイルで置き換えますか？',
              'Replace your current subtitle draft with the selected file?'))) {
          message = tx('今の下書きを残した。', 'Your draft is unchanged.'); return;
        }
        if (!form.isConnected || !recordWritable(epoch) || state.fileRequest !== request || state.draft?.revision !== revision) return;
        if (!previous?.text) remember(next);
        else if (!replaceSourceDraft(state, next)) {
          message = tx('新しい字幕を端末に保存できなかった。今の下書きを残した。',
            'The new subtitles could not be saved. Your draft is unchanged.'); return;
        }
        state.preview = null; summary.replaceChildren(); editingCopy = false; refresh(true);
      } catch { message = tx('このファイルは開けなかった。UTF-8 の .vtt / .srt（1 MB・24万文字以内）を選ぶ。前の下書きは残っている。',
        'This file could not open. Choose a UTF-8 .vtt or .srt file within 1 MB and 240,000 characters. Your previous draft is kept.'); }
      finally { if (request === state.fileRequest) { state.loading = false; if (form.isConnected) { refresh(); if (message) status.textContent = message; } } }
    });
    preview.addEventListener('click', () => {
      if (preview.disabled) return;
      try {
        const result = module.previewListeningTranscript(state.draft.input);
        if (result.status !== 'available') throw new Error('transcript-unavailable');
        state.preview = { revision: state.draft.revision, document: result.document }; summary.replaceChildren();
        summary.append(el('p', 'feed-meta', tx(`${result.document.cues.length} 個の字幕 · 最初の${Math.min(3, result.document.cues.length)}件`, `${result.document.cues.length} ${result.document.cues.length === 1 ? 'caption' : 'captions'} · first ${Math.min(3, result.document.cues.length)} shown`)));
        for (const cue of result.document.cues.slice(0, 3)) summary.append(el('p', 'teacher-source-quote',
          `${transcriptRangeLabel(cue)}\n${result.document.body.slice(cue.start, cue.end)}`));
        refresh();
      } catch { state.preview = null; summary.replaceChildren(); refresh(); status.textContent = tx('字幕を読み取れなかった。形式・時刻・空行を確認する。下書きと元のリンクは残っている。',
        'The transcript could not be read. Check the format, times and blank lines. Your draft and source link are kept.'); }
    });
    form.addEventListener('submit', async (event) => {
      event.preventDefault(); if (save.disabled || !recordWritable(epoch)) return;
      const submitted = state.draft; state.pending = true; refresh();
      try {
        const kept = await commitStorePatch((latest) => ({ sourceInbox: module.addListeningTranscript(latest.sourceInbox, saved.id,
          { id: submitted.revision, capturedAt: submitted.editedAt, input: submitted.input }) }));
        if (!kept || !recordWritable(epoch)) throw new Error('transcript-save-failed');
        let cleared = false;
        try { cleared = state.recovery?.consume(submitted.revision) === true; } catch { state.error = true; }
        if (cleared && state.draft?.revision === submitted.revision) { state.draft = null; state.preview = null; }
        if (form.isConnected && !state.draft) openSourceReading(submitted.revision, null, host.learningSourceVisit);
        else if (status.isConnected) status.textContent = tx('字幕を保存した。ここに残った下書きは、閉じる前に確認する。', 'The transcript is saved. Check the draft still here before closing.');
      } catch { if (status.isConnected) status.textContent = tx('字幕はまだ保存できていない。下書きと元の出典は残っている。', 'The transcript has not been saved. Your draft and source are kept.'); }
      finally { state.pending = false; state.updateControls?.(); }
    });
    form.append(name, preview, summary, save, status); panel.append(form); section.append(panel); refresh(true);
    keepSourceEditPlace(body, () => state.draft);
  }
  return Object.freeze({ renderListeningSource });
}

/** The signs of the shelf, drawn as the room’s are. */
const SHELF_SIGNS = Object.freeze({
  play: '<path fill="currentColor" d="M8 5v18l15-9z"/>',
  keep: '<path fill="currentColor" d="M8 5h12v18l-6-5-6 5z"/>',
  out: '<path d="M7 7l14 14M21 7L7 21"/>',
});
export const shelfSign = (name) =>
  `<svg viewBox="0 0 28 28" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${SHELF_SIGNS[name]}</svg>`;

/** The door in Learn and on the bookshelf. */
export function filmButton(host, from) {
  const { S, tx, el } = host;
  const page = host.window ?? globalThis.window;
  const doc = host.document ?? globalThis.document;
  const reading = from === 'read';
  if (!reading && !doc.getElementById('films-button-look')) {
    const look = el('style');
    look.id = 'films-button-look';
    look.textContent = FILM_BUTTON_LOOK;
    (doc.head ?? doc.body).append(look);
  }
  const button = el('button', reading ? 'grammar-link' : 'films-door');
  button.type = 'button';
  button.id = `films-${from}`;
  if (reading) button.append(el('span', 'l-ja', tx('YouTube の映画を見る', 'Films from YouTube')));
  else {
    button.dataset.filmLight = 'off';
    const text = el('span', 'films-door-text');
    text.append(
      el('span', 'films-door-name', tx('映画', 'Films')),
      el('span', 'films-door-does', tx('YouTube を見て、気になる語にふれる', 'Watch YouTube, touch any word')),
    );
    const sign = el('span', 'films-door-sign');
    sign.innerHTML = shelfSign('play');
    button.append(text, sign);
  }
  button.addEventListener('click', () => {
    host.keepDoorReturn('films', button);
    S.view = 'films';
    host.render();
    page.scrollTo(0, 0);
  });
  return button;
}

const FILM_BUTTON_LOOK = `
.films-door {
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: none;
  box-shadow: none;
  color: inherit;
  font: inherit;
  letter-spacing: inherit;
  text-align: left;
  cursor: pointer;
  touch-action: manipulation;
}
.films-door:focus-visible { outline: 2px solid var(--color-accent); outline-offset: -3px; }
.films-door svg { display: block; flex: none; width: 28px; height: 28px; }

/* ---- its door in Learn: the screen, small ---- */

:root:not(#\\#):not(#\\#) .films-door + .learn-section { border-top: 0; }

:root:not(#\\#):not(#\\#):not(#\\#) .films-door {
  --color-ink: color-mix(in oklab, var(--zen-text) 45%, white);
  --color-ink-2: color-mix(in oklab, var(--zen-text) 82%, var(--zen-stage));
  --color-accent: var(--zen-accent);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  box-sizing: border-box;
  width: 100%;
  min-height: 92px;
  margin: 0 0 26px;
  padding: 14px 22px 16px 20px;
  border-radius: var(--radius-control, 4px);
  background: linear-gradient(100deg, color-mix(in oklab, var(--zen-stage-deep) 82%, transparent), transparent 70%), url('print/konshi.webp') 50% 8% / max(100%, 900px) auto no-repeat, var(--zen-stage-crown);
  color: var(--color-ink);
  font-family: var(--bars-font);
}
.films-door-text { display: grid; gap: 2px; min-width: 0; }
.films-door-name { font: 800 var(--type-title)/1.25 var(--bars-ja); }
html:not([lang='ja']) .films-door-name { font-family: var(--bars-font); }
.films-door-does { color: var(--color-ink-2); font-size: var(--type-body); line-height: 1.4; }
.films-door-sign { flex: none; }
.films-door .films-door-sign svg { width: 36px; height: 36px; }

@media (prefers-reduced-motion: reduce) { .films-door * { animation: none; transition: none; } }
`;

/** The shell draws the two buttons without importing the room. A saved film
 * or one of its sentences is also a way in, even before visiting the shelf. */
export function createFilmEntry(host, load) {
  const { S, el, tx } = host;
  let pending, room, source;
  function ready() {
    return pending ??= load().then(async (api) => {
      const next = api.createFilmDoor(host);
      await next.ready();
      source = api.filmSource;
      room = next;
    }).catch((error) => {
      pending = null;
      throw error;
    });
  }

  function wait(main, view, id) {
    const note = el('p', 'loading', tx('読み込み中…', 'Loading…'));
    main.append(note);
    const epoch = host.recordEpoch;
    const current = () => note.isConnected && host.recordEpoch === epoch && S.view === view &&
      (view !== 'source-reader' || S.sourceCaptureId === id);
    ready().then(() => {
      if (current()) host.render();
    }, () => {
      if (!current()) return;
      const again = el('button', 'chip', tx('もう一度開く', 'Try again'));
      again.type = 'button';
      again.addEventListener('click', () => host.render());
      note.replaceChildren(tx('映画を開けませんでした。', 'The film could not open. '), again);
    });
  }

  const youtube = (url) => /^https?:\/\/(?:[\w-]+\.)*(?:youtube(?:-nocookie)?\.com|youtu\.be)\//iu.test(url ?? '');
  return Object.freeze({
    ready,
    door: (from) => filmButton(host, from),
    film: (id) => room?.film(id) ?? null,
    leave: () => room.leave(),
    shelf(main) {
      if (room) room.shelf(main);
      else wait(main, 'films');
    },
    view(main, saved) {
      if (room) return room.view(main);
      if (!youtube(saved?.encounterUrl)) return false;
      wait(main, 'source-reader', S.sourceCaptureId);
      return true;
    },
    source(context) {
      if (context.sourceKind !== 'personal-reading' || !youtube(context.url)) return [];
      if (room) return source(context);
      const slot = (host.document ?? globalThis.document).createTextNode('');
      const epoch = host.recordEpoch;
      ready().then(() => {
        if (slot.isConnected && host.recordEpoch === epoch) slot.replaceWith(...source(context));
      }, () => slot.remove()); // The original sentence and its return button remain.
      return [slot];
    },
  });
}
