/** One host per shell. The controller never escapes this room. */
export function createPageLightRoom(port, platform = globalThis) {
  let controller = null;
  let activeHost = null;

  function unmount() {
    const mounted = controller;
    controller = null;
    mounted?.destroy();
  }

  function destroy() {
    // The shell retires this page before it detaches the DOM, even mid-load.
    activeHost = null;
    unmount();
  }

  function syncListen() {
    controller?.syncListen?.();
  }

  function renderPageLight(main, load = async () => Object.assign({},
    ...await Promise.all([
      import('../../page-light.mjs'),
      import('../../reading-light.mjs'),
      import('../../encounter-evidence.mjs'),
      // Only the fresh invitation asks another text to speak; a comparison never loads it.
      ...(port.visit?.intent === 'fresh'
        ? [import('../../reading-invitation.mjs')] : []),
    ]))) {
    const { el, tx } = port;
    const visit = port.visit;
    const host = el('div');
    activeHost = host;
    host.id = 'page-light-host'; host.dataset.japaneseLookup = 'off';
    main.append(host);
    let actionSerial = 0, ownsAudio = false;
    // This host is still the mounted, topmost page-light frame.
    const current = () => activeHost === host && host.isConnected && port.view === 'page-light' && !!visit && !port.personalHost &&
      visit === port.visit && port.recordReady(visit.epoch) &&
      (!visit.current || visit.current());
    // Both rooms leave as soon as a test, quiz, pending
    // review or another return frame takes ownership. Its own frame is the one it stands in.
    const freshRoutes = ['review', 'lessons', 'mock', 'tests', 'probe', 'deckplay', 'aiquiz', 'guided',
      'sentence-practice', 'contextdeck', 'dojo'];
    const freshRoom = () => {
      if (port.busy) return false;
      const frames = Array.isArray(port.frames) ? port.frames : [];
      return !frames.some((frame, index) => {
        if (!frame || frame.door) return false;
        if (frame.pageLight && index === frames.length - 1 && port.view === 'page-light') return false;
        return frame.pageLight || frame.kanjiCourseReturn || frame.learningSourceVisit ||
          frame.paperQuest || freshRoutes.includes(frame.view);
      });
    };
    const live = () => current() && freshRoom();
    const captures = () => {
      try {
        // Read apart from the Study engine's readiness: a cold start can schedule it after this view settles and never
        // redraw. A paired adapter's warming bridge returns [] and must not borrow this frame's captures.
        const bridge = port.studyBridge;
        return typeof bridge?.readCaptures === 'function' ? bridge.readCaptures({ preserveClaims: visit.intent === 'fresh' }) : [];
      } catch { return []; }
    };
    const readCaptures = () => (live() ? captures() : []);
    const readTaken = () => (live() ? port.taken : []);
    const savedAnswer = (...args) =>
      (live() && typeof port.savedAnswerFor === 'function' ? port.savedAnswerFor(...args) : null);
    const allowed = id => {
      if (!live()) return false;
      const row = port.catalog?.find(article => article.id === id);
      return !!row && !row.private && !row.personalHost && row.by !== 'sensei' &&
        !row.sourceContext && !row.sourceContextRef && !row.hidden && row.published !== false &&
        !row.libraryCandidate && port.discoverable(row) !== false &&
        !String(row.file || '').startsWith('archive/');
    };
    const stop = () => {
      actionSerial += 1;
      // Next also retires a reading started from a text selection.
      if (ownsAudio) {
        ownsAudio = false;
        try { if (typeof port.cancelExcerptPlayback === 'function') port.cancelExcerptPlayback(); } catch { /* already stopped */ }
      }
      try { const { voiceLayer } = port; if (typeof voiceLayer !== 'undefined' && typeof voiceLayer.stop === 'function') voiceLayer.stop(); } catch { /* not ours */ }
    };
    const close = () => {
      actionSerial += 1;
      if (activeHost !== host || !host.isConnected || port.view !== 'page-light') return;
      port.close(visit);
    };
    host.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || event.defaultPrevented || port.covered) return;
      event.preventDefault(); close();
    });
    const leave = el('button', 'chip', tx('戻る', 'Back'));
    leave.type = 'button';
    leave.addEventListener('click', close); host.append(leave);
    if (!live()) {
      host.prepend(el('p', '', tx('この読みを開けませんでした。', 'This reading couldn’t open.')));
      return;
    }
    host.addEventListener('focusin', event => {
      if (!live() || !visit || event.target.id !== visit.focusId || visit.sourceY == null) return;
      const y = visit.sourceY;
      platform.requestAnimationFrame(() => {
        if (!live() || platform.document.activeElement !== event.target || visit.sourceY !== y) return;
        platform.window.scrollTo(0, y);
        port.clearReturn(visit);
      });
    });
    const unavailable = () => {
      if (!current()) return;
      unmount();
      const message = el('p', '', tx('この二つの文章は今は開けません。', 'These two passages can’t be opened now.'));
      message.setAttribute('role', 'status');
      if (!live()) { host.replaceChildren(leave); leave.focus(); return; }
      const retry = el('button', 'chip', tx('もう一度ひらく', 'Try again'));
      retry.type = 'button';
      retry.addEventListener('click', start, { once: true });
      host.replaceChildren(message, retry, leave);
      retry.focus();
    };
    const start = async () => {
      if (!live()) return;
      host.replaceChildren(el('p', 'loading', tx('透かし読みをひらいています。', 'Opening the light.')), leave);
      try {
        const { mountPageLight, prepareReadingLight, verifyLightAnchor, projectEncounterEvidence, readingInvitation, pagePair } = await load();
        if (!live()) return;
        if (visit.source?.pair) port.setPair(visit, pagePair(visit.source.pair));
        const catalog = port.catalog;
        const articleFor = async entry => {
          if (!live() || port.catalog !== catalog) return null;
          const id = typeof entry === 'string' ? entry : entry?.id;
          const row = catalog.find(r => r.id === id);
          if (!row || !allowed(id)) return null;
          const article = await port.ensureArticle(row);
          if (!(live() && port.catalog === catalog && catalog.find(r => r.id === id) === row &&
            article === row && allowed(id))) return null;
          const film = port.filmSources?.get(article);
          return film ? film.original() : article;
        };
        const displayAnchor = anchor => {
          const film = port.filmSources?.get(port.catalog.find(row => row.id === anchor.passage));
          if (!film) return anchor;
          return { ...anchor, quote: film.text(anchor.quote), offset: film.text(anchor.quote.slice(0, anchor.offset)).length };
        };
        const loadIndex = async () => {
          if (!live()) return null;
          try {
            const response = await platform.fetch('data/encounter-index.json');
            const index = response.ok ? await response.json() : null;
            return live() ? index : null;
          } catch { return null; }
        };
        const getEvidence = input => {
          if (!live()) return [];
          const events = projectEncounterEvidence({
            ...input, personalHost: false, captures: readCaptures(), taken: readTaken(),
            savedAnswerFor: savedAnswer, freshInvitation: visit.intent === 'fresh',
          });
          return live() ? events : [];
        };
        // A deliberate Finish can rule out a destination. It never
        // proves recognition or prevents reopening the original.
        const freshTarget = id => live() && port.catalog === catalog && !Object.hasOwn(port.readDone || {}, id);
        const options = () => ({
          mode: 'explore', intent: visit.intent, source: visit.source, catalog: port.catalog,
          getArticle: articleFor, freshTarget, level: visit.level,
          allowed, current: () => port.catalog === catalog && live(),
          loadIndex,
          getEvidence,
        });
        // Only public anchors and the relation travel with this navigation
        // frame. The selected identity is independent of its last ordinal.
        const print = quote => quote.normalize('NFKC').replace(/\s/gu, '');
        const remember = l => Object.freeze({
          origin: Object.freeze({ ...l.origin }), target: Object.freeze({ ...l.target }),
          key: l.key, relation: l.relation,
        });
        const bookmark = (active = visit.active, choices = visit.choices, revealed = !!visit.state?.revealed) =>
          ({ choices, active, intent: visit.intent, revealed, personalized: visit.personalized === true });
        let leaves;
        if (visit.choices) {
          leaves = await prepareReadingLight({ ...options(), resume: bookmark() });
          if (!live()) return;
          if (!leaves?.length) { unavailable(); return; }
        } else if (visit.intent === 'fresh') {
          if (visit.source == null) {
            const invited = typeof readingInvitation === 'function' ? await readingInvitation({
              mode: 'explore', personalHost: false, catalog: port.catalog, getArticle: articleFor,
              getTaken: readTaken, getCaptures: readCaptures, savedAnswerFor: savedAnswer,
              current: () => port.catalog === catalog && live(), allowed,
              loadIndex, freshTarget, level: visit.level, includeOpening: true,
              disclosedAt: quote => visit.lines?.indexOf(print(quote)) ?? -1,
              finishedAt: id => live() && Object.hasOwn(port.readDone || {}, id) ? port.readDone[id] : null,
            }) : null;
            if (!live()) return;
            if (invited && Array.isArray(invited.leaves) && invited.leaves.length) {
              port.setInvitation(visit, invited);
              leaves = invited.leaves;
            }
          } else {
            leaves = await prepareReadingLight({ ...options(), unmarked: true });
            if (!live()) return;
          }
        } else {
          leaves = await prepareReadingLight(options());
        }
        if (!live()) return;
        leaves = Array.isArray(leaves) ? leaves : [];
        const choices = Object.freeze(leaves.map(remember));
        if (choices.length) {
          port.setChoices(visit, choices);
        }
        const usable = choice => !!choice && port.catalog === catalog && live() && allowed(choice.origin.passage) &&
          allowed(choice.target.passage) && live();
        const checkAnchor = anchor => verifyLightAnchor(anchor, {
          ...options(), resume: bookmark(visit.active, [visit.active], true),
        });
        controller = mountPageLight(host, {
          leaves, displayAnchor, language: port.bi() ? 'en' : 'ja', intent: visit.intent, state: visit.state,
          personalized: visit.personalized === true, reread: visit.reread === true,
          focusId: visit.focusId, stop, onClose: close,
          onChange(state) {
            if (!live() || !choices[state.index]) return;
            const choice = choices[state.index];
            // Only a real plain → pair transition advances the slip. A front,
            // restored pair, slider movement and closed or stale visit cannot.
            if (visit.intent === 'fresh' && visit.lines && state.revealed === true &&
                visit.state?.revealed === false && visit.state.index === state.index &&
                visit.active === choice && state.identity?.intent === 'fresh' &&
                ['origin', 'target'].every(side => ['passage', 'quote', 'offset', 'count', 'nth', 'word', 'reading', 'surface'].every(
                  key => state.identity[side]?.[key] === choice[side][key]))) {
              for (const { quote } of [choice.origin, choice.target]) {
                port.rememberLine(visit, print(quote));
              }
            }
            port.select(visit, choice, state);
          },
          canListen: anchor => {
            const { voiceLayer } = port;
            if (typeof voiceLayer?.canSayExcerpt === 'function') {
              return voiceLayer.canSayExcerpt({
                text: displayAnchor(anchor).quote, sourceId: anchor.passage, narration: port.articleNarration,
              }) === true;
            }
            // Standalone bundles never load voiceLayer; keep their ordinary behaviour.
            // Otherwise fail closed while voiceLayer is loading or unavailable, and let syncListen reveal verified controls.
            return Boolean(platform.window?.__CORRIDOR_BUNDLE__);
          },
          async confirmPage(index, commit) {
            const choice = choices[index], serial = ++actionSerial;
            if (!usable(choice)) { unavailable(); return; }
            const rows = await prepareReadingLight({
              ...options(), resume: bookmark(choice, [choice], false),
            });
            if (serial !== actionSerial) return;
            if (!usable(choice) || rows.length !== 1) { unavailable(); return; }
            commit(rows[0]);
          },
          listen(anchor, button) {
            void (async () => {
              const serial = ++actionSerial;
              if (!live()) return;
              const actual = await checkAnchor(anchor);
              if (serial !== actionSerial || button?.isConnected === false) return;
              if (!actual || !usable(visit.active)) { unavailable(); return; }
              ownsAudio = true;
              port.playNarratedExcerpt(displayAnchor(actual).quote, button, actual.passage);
            })();
          },
          openWord(anchor, button) {
            void (async () => {
              if (!live() || port.covered) return;
              const serial = ++actionSerial;
              const actual = await checkAnchor(anchor);
              if (serial !== actionSerial || !button.isConnected || port.covered || !live()) return;
              if (!actual || !Number.isInteger(actual.index) || !usable(visit.active)) { unavailable(); return; }
              port.openWord(actual, button);
            })();
          },
          openOccurrence(anchor, focusId) {
            void (async () => {
              const serial = ++actionSerial;
              if (!live()) return;
              const actual = await checkAnchor(anchor);
              if (serial !== actionSerial) return;
              if (!actual || !Number.isInteger(actual.index) || !usable(visit.active)) { unavailable(); return; }
              // roomTransition may defer the actual source handoff.
              const textStamp = () => JSON.stringify([visit.active.origin, visit.active.target].map(({passage}) =>
                port.catalog.find(p => p.id === passage)?.tokens?.map(t => [t?.s,t?.b,t?.r,t?.c,t?.p])));
              const stamp = textStamp();
              port.roomTransition(() => {
                if (serial !== actionSerial) return;
                if (!usable(visit.active) || textStamp() !== stamp) { unavailable(); return; }
                port.openOccurrence(visit, actual, focusId);
              });
            })();
          },
        });
      } catch {
        if (!live()) return;
        const retry = el('button', 'chip', tx('もう一度ひらく', 'Try again'));
        retry.type = 'button'; retry.addEventListener('click', start, { once: true });
        host.replaceChildren(el('p', '', tx('透かし読みを開けませんでした。', 'The light couldn’t open.')), retry, leave);
        retry.focus();
      }
    };
    void start();
  }

  return Object.freeze({ renderPageLight, destroy, syncListen });
}
