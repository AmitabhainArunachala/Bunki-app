// BUNKI Interactive Kanji Wall — Kyoto Kanji Museum Arcade Studio (漢字ミュージアム遊戯室)
// 4 museum-inspired, linguistically honest arcade games built directly on Bunki's verified data:
//   1. 部首合体 · Radical Forge        (60s radical assembly — snap real Jōyō kanji from Radical + ?)
//   2. 辞書早引き · Wall Speed-Hunt     (live spatial dictionary lookup race ON the 2,136-kanji wall!)
//   3. 熟語連鎖 · Compound Chain       (chain everyday Bunki compound words across partner cards!)
//   4. 音符見抜き · Sound-Core Detective (deduce unfamiliar On'yomi readings from verified Keisei cores!)
// NOTE: Pure practice & personal-best arcade scores (localStorage). NEVER spam-writes to Bunki FSRS-6
// automatically — optional explicit "+ Save to Review" buttons appear ONLY on the post-game summary!

const BEST_STORAGE_KEY = 'bunki.poster.games.best.v1';

function loadBest() {
  try { return JSON.parse(localStorage.getItem(BEST_STORAGE_KEY) || '{}') || {}; } catch { return {}; }
}
function saveBest(gameId, score) {
  const all = loadBest();
  const prev = Number(all[gameId] || 0);
  if (score > prev) {
    all[gameId] = score;
    try { localStorage.setItem(BEST_STORAGE_KEY, JSON.stringify(all)); } catch {}
    return { best: score, isNew: true };
  }
  return { best: prev, isNew: false };
}

function shuffle(arr) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function createPosterGames({ root, stageEl, data, audio, host, canvasEngine, huntLevel, setWallForHunt, restoreWallAfterHunt, onInspectKanji, onRecordMutated }) {
  // Full modal overlay (used for Launcher, Radical Forge, Compound Chain, Sound Detective, Summary)
  const modal = document.createElement('div');
  modal.className = 'kp-game-modal is-hidden';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-label', 'Kyoto Kanji Museum Arcade Games');
  root.append(modal);

  // Floating compact HUD bar directly over the live 2,136-kanji wall (for Wall Speed-Hunt!)
  const huntHud = document.createElement('div');
  huntHud.className = 'kp-hunt-hud is-hidden';
  stageEl.append(huntHud);

  let activeMode = null; // null | 'launcher' | 'forge' | 'hunt' | 'chain' | 'sound' | 'summary'
  let timerId = 0;
  let difficulty = 'joyo'; // 'joyo' | 'elem'
  let huntDictOrder = 'dict'; // 'dict' | 'kkld' | 'grade'
  let visit = 0, advanceId = 0;

  function clearTimer() {
    if (timerId) { clearInterval(timerId); timerId = 0; }
  }

  function closeAll({ silent = false } = {}) {
    visit++;
    if (advanceId) { clearTimeout(advanceId); advanceId = 0; }
    clearTimer();
    const wasHunt = activeMode === 'hunt';
    activeMode = null;
    modal.classList.add('is-hidden');
    modal.innerHTML = '';
    huntHud.classList.add('is-hidden');
    huntHud.innerHTML = '';
    if (wasHunt) {
      canvasEngine.setHuntHandler(null);
      canvasEngine.setHuntRadar(null);
      restoreWallAfterHunt?.({ silent });
    }
  }

  // A round and its map use the same projection. A wider game is an explicit
  // one-visit choice. It cannot write the browsing preference or the learner.
  function huntPool(level) {
    if (data.dictionaryState === 'loading' || data.dictionaryState === 'failed') return [];
    return data.items.filter(x => x.isJoyo && x.inBunki && x.radNum && x.radObj &&
      (!data.hasFullKanken || x.inWall) && (!level || data.matchesSingleFilter(x, level)) &&
      (difficulty === 'elem' ? x.kr >= 1 && x.kr <= 6 : x.freqRank <= 1500));
  }

  // === ARCADE LAUNCHER (Inspired by Kyoto Kanji Museum in Gion) ===
  function openLauncher({ wideHunt = false } = {}) {
    closeAll();
    activeMode = 'launcher';
    const ticket = visit, level = huntLevel?.();
    const current = () => ticket === visit && activeMode === 'launcher';
    const best = loadBest();
    const forgeCount = data.buildForgeRounds({ elementaryOnly: difficulty === 'elem' }).length;

    modal.classList.remove('is-hidden');
    modal.innerHTML = `
      <div class="kp-gm-sheet kp-gm-launcher">
        <div class="kp-gm-head">
          <div>
            <div class="kp-gm-eyebrow">KYOTO KANJI MUSEUM · 漢字遊戯室</div>
            <h2 class="kp-gm-title">Kanji Wall Arcade</h2>
          </div>
          <div class="kp-gm-head-r">
            <div class="kp-seg" role="group" aria-label="Game difficulty">
              <button type="button" class="kp-seg-btn${difficulty === 'elem' ? ' is-active' : ''}" data-diff="elem">Grade 1–6</button>
              <button type="button" class="kp-seg-btn${difficulty === 'joyo' ? ' is-active' : ''}" data-diff="joyo">All Jōyō</button>
            </div>
            <button type="button" class="kp-d-x" data-gact="close" aria-label="Close arcade">×</button>
          </div>
        </div>
        ${level ? `<div class="kp-seg" role="group" aria-label="Wall Speed-Hunt levels">
          <button type="button" class="kp-seg-btn${wideHunt ? '' : ' is-active'}" aria-pressed="${!wideHunt}" data-hunt-scope="level">Hunt · ${level.value}</button>
          <button type="button" class="kp-seg-btn${wideHunt ? ' is-active' : ''}" aria-pressed="${wideHunt}" data-hunt-scope="all">Hunt · All levels</button>
        </div>` : ''}

        <div class="kp-gm-grid">
          <button type="button" class="kp-gm-card" data-start="forge">
            <div class="kp-gm-badge" lang="ja">部首合体</div>
            <div class="kp-gm-visual" lang="ja"><span class="kp-gm-v-rad">扌</span><span class="kp-gm-v-plus">+</span><span class="kp-gm-v-q">?</span><span class="kp-gm-v-eq">→</span><span class="kp-gm-v-res">持</span></div>
            <div class="kp-gm-cname">Radical Forge</div>
            <div class="kp-gm-cdesc">60s sprint · Given a radical in its real position (left, top, right, wrap), snap as many valid partner pieces into real kanji as you can! (${forgeCount} verified radicals)</div>
            <div class="kp-gm-foot"><span>60 sec · Karuta Board</span><span>Best: ${best.forge || 0}</span></div>
          </button>

          <button type="button" class="kp-gm-card" data-start="hunt">
            <div class="kp-gm-badge" lang="ja">辞書早引き</div>
            <div class="kp-gm-visual" lang="ja"><span class="kp-gm-v-rad" data-hunt-glyph></span><span class="kp-gm-v-meta" data-hunt-clue></span></div>
            <div class="kp-gm-cname">Wall Speed-Hunt</div>
            <div class="kp-gm-cdesc" data-hunt-note aria-live="polite"></div>
            <div class="kp-gm-foot"><span data-hunt-count></span><span>Best: ${best.hunt ? `${best.hunt} pts` : '0'}</span></div>
          </button>

          <button type="button" class="kp-gm-card" data-start="chain">
            <div class="kp-gm-badge" lang="ja">熟語連鎖</div>
            <div class="kp-gm-visual" lang="ja"><span class="kp-gm-v-rad">文</span><span class="kp-gm-v-plus">→</span><span class="kp-gm-v-res">化</span><span class="kp-gm-v-plus">→</span><span class="kp-gm-v-rad">学</span></div>
            <div class="kp-gm-cname">Compound Chain</div>
            <div class="kp-gm-cdesc">60s sprint · Tap every card that combines with the anchor into a real everyday Japanese word (文化, 文法…), then chain into your last match!</div>
            <div class="kp-gm-foot"><span>60 sec · Word Matrix</span><span>Best: ${best.chain || 0}</span></div>
          </button>

          <button type="button" class="kp-gm-card" data-start="sound">
            <div class="kp-gm-badge" lang="ja">音符見抜き</div>
            <div class="kp-gm-visual" lang="ja"><span class="kp-gm-v-rad">青</span><span class="kp-gm-v-plus">⇒</span><span class="kp-gm-v-res">精</span><span class="kp-gm-v-meta">せい!</span></div>
            <div class="kp-gm-cname">Sound-Core Detective</div>
            <div class="kp-gm-cdesc">60s sprint · Deduce the On’yomi reading of unfamiliar kanji from their verified Keisei sound core — build real pattern literacy!</div>
            <div class="kp-gm-foot"><span>60 sec · Keisei Radar</span><span>Best: ${best.sound || 0}</span></div>
          </button>
        </div>
      </div>
    `;

    modal.querySelectorAll('[data-diff]').forEach((b) => {
      b.addEventListener('click', () => {
        if (!current()) return;
        difficulty = b.dataset.diff;
        openLauncher({ wideHunt });
      });
    });
    modal.querySelectorAll('[data-hunt-scope]').forEach(b => {
      b.addEventListener('click', () => {
        if (!current()) return;
        openLauncher({ wideHunt: b.dataset.huntScope === 'all' });
        modal.querySelector('[data-hunt-scope][aria-pressed="true"]')?.focus();
      });
    });
    modal.querySelector('[data-gact="close"]').addEventListener('click', closeAll);
    modal.querySelector('[data-start="forge"]').addEventListener('click', startRadicalForge);
    const hunt = modal.querySelector('[data-start="hunt"]');
    function refreshHunt() {
      if (!current()) return;
      const filter = wideHunt ? null : level;
      const pool = huntPool(filter), sample = pool[0];
      const waiting = data.dictionaryState === 'loading', failed = data.dictionaryState === 'failed';
      hunt.disabled = !sample && !failed;
      hunt.querySelector('[data-hunt-glyph]').textContent = sample?.char || '';
      hunt.querySelector('[data-hunt-clue]').textContent = sample ? `${sample.radObj.displayChar} · ${sample.strokes}画` : '';
      hunt.querySelector('[data-hunt-note]').textContent = waiting ? 'Loading radical clues…'
        : failed ? 'Radical clues unavailable. Tap to retry.'
        : !sample ? 'No targets at this difficulty. Choose another range.'
        : 'Use the radical and stroke count to find each kanji on the Wall.';
      hunt.querySelector('[data-hunt-count]').textContent = (filter?.value || 'All levels') +
        (sample ? ' · ' + Math.min(5, pool.length) + ' kanji' : '');
    }
    refreshHunt();
    // First opening may still be waiting on the Wall's existing enrichment.
    // Finishing it updates the choice only, never starts a timer.
    if (data.dictionaryState === 'loading') {
      data.enrichCorpora?.().then(() => {
        if (!current()) return;
        // A previous launcher may already be retrying a failed index.
        // retryDictionary returns that same in-flight request in this state.
        if (data.dictionaryState === 'loading') data.retryDictionary().then(refreshHunt, refreshHunt);
        else refreshHunt();
      }, refreshHunt);
    }
    hunt.addEventListener('click', () => {
      if (!current() || hunt.disabled) return;
      if (data.dictionaryState === 'failed') {
        hunt.disabled = true;
        hunt.querySelector('[data-hunt-note]').textContent = 'Loading radical clues…';
        data.retryDictionary().then(refreshHunt, refreshHunt);
        return;
      }
      startWallSpeedHunt({ wideHunt });
    });
    modal.querySelector('[data-start="chain"]').addEventListener('click', startCompoundChain);
    modal.querySelector('[data-start="sound"]').addEventListener('click', startSoundDetective);
  }

  // === SHARED END-OF-ROUND SUMMARY (with OPTIONAL explicit "+ Save to Review" per kanji!) ===
  function showSummary({ gameId, titleJa, titleEn, score, statsLine, itemsSeen = [], onReplay }) {
    clearTimer();
    const { best, isNew } = saveBest(gameId, score);
    const uniqueItems = [];
    const seen = new Set();
    for (const entry of itemsSeen) {
      if (!entry?.char || seen.has(entry.char)) continue;
      seen.add(entry.char);
      uniqueItems.push(entry);
    }

    modal.classList.remove('is-hidden');
    modal.innerHTML = `
      <div class="kp-gm-sheet kp-gm-summary">
        <div class="kp-gm-head">
          <div>
            <div class="kp-gm-eyebrow">${titleJa} · ROUND COMPLETE</div>
            <h2 class="kp-gm-title">${titleEn}</h2>
          </div>
          <button type="button" class="kp-d-x" data-gact="close" aria-label="Close">×</button>
        </div>

        <div class="kp-gm-score-hero">
          <div class="kp-gm-score-num">${score.toLocaleString()}</div>
          <div class="kp-gm-score-meta">
            <div>${statsLine}</div>
            <div class="kp-gm-best">${isNew ? '✦ NEW PERSONAL BEST!' : `Personal Best: ${best.toLocaleString()}`}</div>
          </div>
        </div>

        ${uniqueItems.length ? `
          <div class="kp-gm-tray-head">Kanji encountered this round — click any to inspect on Wall, or explicitly Start Review:</div>
          <div class="kp-gm-seen-grid">
            ${uniqueItems.slice(0, 18).map((x) => {
              const it = data.byChar.get(x.char);
              const inReview = Boolean(it?.kanjiStudy?.enrolled);
              const canEnroll = Boolean(it?.kanjiStudy?.canEnroll);
              return `
                <div class="kp-gm-seen-card">
                  <button type="button" class="kp-gm-seen-jump" data-jump="${x.char}" title="Inspect ${x.char} on the Kanji Wall">
                    <span class="kp-gm-seen-k" lang="ja">${x.char}</span>
                    <span class="kp-gm-seen-info">
                      <span class="kp-gm-seen-top">${x.note || it?.meaning || ''}</span>
                      <span class="kp-gm-seen-sub" lang="ja">${x.reading || it?.reading || ''}</span>
                    </span>
                  </button>
                  ${canEnroll ? `<button type="button" class="kp-gm-save-btn${inReview ? ' is-saved' : ''}" data-save="${x.char}" ${inReview ? 'disabled' : ''} title="${inReview ? `${x.char} is already enrolled in Review` : `Explicitly promote ${x.char} to scheduled Bunki Review`}">${inReview ? '✓ In Review' : '+ Start Review'}</button>` : ''}
                </div>
              `;
            }).join('')}
          </div>
        ` : ''}

        <div class="kp-gm-actions">
          <button type="button" class="kp-cta-main" style="flex:1" data-gact="replay">Play Again ▶</button>
          <button type="button" class="kp-cta-sec" style="flex:1" data-gact="launcher">All 4 Museum Games</button>
          <button type="button" class="kp-cta-sec" style="flex:0.8" data-gact="close">Back to Wall</button>
        </div>
      </div>
    `;

    modal.querySelector('[data-gact="close"]').addEventListener('click', closeAll);
    modal.querySelector('[data-gact="launcher"]').addEventListener('click', openLauncher);
    modal.querySelector('[data-gact="replay"]').addEventListener('click', onReplay);
    modal.querySelectorAll('[data-jump]').forEach((b) => {
      b.addEventListener('click', () => {
        const ch = b.dataset.jump;
        closeAll();
        onInspectKanji?.(ch);
      });
    });
    modal.querySelectorAll('[data-save]').forEach((b) => {
      b.addEventListener('click', async () => {
        const ch = b.dataset.save;
        const it = data.byChar.get(ch);
        if (!it || !it.kanjiStudy?.canEnroll || b.classList.contains('is-saved')) return;
        b.disabled = true;
        b.textContent = 'Enrolling…';
        let ok = false;
        try {
          const res = await host.lightStarInFsrs?.(ch, it.reading || it.on[0] || it.kun[0] || '');
          ok = Boolean(res === true || res?.ok === true) && Boolean(host.isKept?.('kanji', ch));
        } catch {
          ok = false;
        }
        data.srsCounts = data.syncSrs();
        onRecordMutated?.();
        if (ok) {
          b.classList.add('is-saved');
          b.textContent = '✓ In Review';
        } else {
          b.disabled = false;
          b.textContent = 'Could not enroll';
          b.title = 'Study record refused or unavailable — retry when ready';
        }
      });
    });
  }

  // =========================================================================
  // GAME 1: 部首合体 · RADICAL FORGE (Kyoto Kanji Museum Karuta Assembly!)
  // =========================================================================
  function startRadicalForge() {
    closeAll();
    activeMode = 'forge';
    const rounds = shuffle(data.buildForgeRounds({ elementaryOnly: difficulty === 'elem' }));
    if (!rounds.length) { openLauncher(); return; }

    const allJoyoParts = data.items
      .filter((x) => x.isJoyo && x.inBunki && x.strokes >= 2 && x.strokes <= 11 && (difficulty !== 'elem' || (x.kr >= 1 && x.kr <= 6)))
      .map((x) => x.char);

    let roundIdx = 0;
    let timeLeft = 60;
    let score = 0;
    let streak = 0;
    let maxStreak = 0;
    let forgedTotal = 0;
    let wrongClicks = 0;
    const forgedList = [];

    let curRound = null;
    let boardCards = [];
    let validRemaining = 0;

    function dealRound() {
      curRound = rounds[roundIdx % rounds.length];
      roundIdx++;
      const validSet = new Set(curRound.pairs.map((p) => p.partner));
      const chosenValid = shuffle(curRound.pairs).slice(0, 6);
      const decoys = [];
      const decoyPool = shuffle(allJoyoParts);
      for (const ch of decoyPool) {
        if (decoys.length >= 6) break;
        if (validSet.has(ch) || ch === curRound.rad.char || ch === curRound.rad.variant) continue;
        // Double-check `ch` doesn't accidentally form a kanji with this radical
        const formsAny = data.items.some((it) => it.radNum === curRound.rad.num && (it.parts || []).includes(ch));
        if (formsAny) continue;
        decoys.push(ch);
      }

      boardCards = shuffle([
        ...chosenValid.map((p) => ({ char: p.partner, valid: true, target: p.target, found: false })),
        ...decoys.map((ch) => ({ char: ch, valid: false, target: null, found: false })),
      ]);
      validRemaining = chosenValid.length;
      renderForge();
    }

    function renderForge(flashMsg = '', flashGood = true, recentTarget = null) {
      const r = curRound.rad;
      const slot = curRound.slotType; // 'left' | 'top' | 'right' | 'wrap'
      const posLabel = slot === 'left' ? 'Left 偏 · Radical + ?'
        : slot === 'top' ? 'Top 冠 · Radical over ?'
        : slot === 'right' ? 'Right 旁 · ? + Radical'
        : 'Wrap 垂/繞 · Radical wrapping ?';

      const diagramHtml = slot === 'top'
        ? `<div class="kp-fg-box is-top"><div class="kp-fg-rad" lang="ja">${r.displayChar}</div><div class="kp-fg-q">${recentTarget ? recentTarget.char : '?'}</div></div>`
        : slot === 'right'
        ? `<div class="kp-fg-box is-lr"><div class="kp-fg-q">${recentTarget ? recentTarget.char : '?'}</div><div class="kp-fg-rad" lang="ja">${r.displayChar}</div></div>`
        : slot === 'wrap'
        ? `<div class="kp-fg-box is-wrap"><div class="kp-fg-rad" lang="ja">${r.displayChar}</div><div class="kp-fg-q">${recentTarget ? recentTarget.char : '?'}</div></div>`
        : `<div class="kp-fg-box is-lr"><div class="kp-fg-rad" lang="ja">${r.displayChar}</div><div class="kp-fg-q">${recentTarget ? recentTarget.char : '?'}</div></div>`;

      modal.classList.remove('is-hidden');
      modal.innerHTML = `
        <div class="kp-gm-sheet kp-gm-play">
          <div class="kp-gm-hud">
            <div class="kp-gm-hud-l">
              <span class="kp-gm-badge" lang="ja">部首合体 · RADICAL FORGE</span>
              <span class="kp-gm-stat">Score <b data-f="score">${score}</b></span>
              <span class="kp-gm-stat">Streak <b data-f="streak">${streak}×</b></span>
              <span class="kp-gm-stat">Forged <b>${forgedTotal}</b></span>
            </div>
            <div class="kp-gm-hud-r">
              <span class="kp-gm-timer${timeLeft <= 10 ? ' is-low' : ''}" data-f="timer">${timeLeft}s</span>
              <button type="button" class="kp-btn" data-gact="skip">Next Radical ↻</button>
              <button type="button" class="kp-d-x" data-gact="quit" aria-label="Exit game">×</button>
            </div>
          </div>

          <div class="kp-fg-stage">
            <div class="kp-fg-target">
              ${diagramHtml}
              <div class="kp-fg-info">
                <div class="kp-fg-rname" lang="ja">${r.displayChar} ${r.jaName || r.jaBase}${r.romaName ? ` (${r.romaName})` : ''}</div>
                <div class="kp-fg-rsub">${r.en ? `Meaning: “${r.en}” · ` : ''}${posLabel} · <b>${validRemaining}</b> remaining on this board</div>
                <div class="kp-fg-fb ${flashMsg ? (flashGood ? 'is-good' : 'is-bad') : ''}">${flashMsg || 'Tap every mini-character below that combines with this radical into a real Jōyō kanji!'}</div>
              </div>
            </div>

            <div class="kp-fg-cards">
              ${boardCards.map((c, idx) => `
                <button type="button" class="kp-fg-card${c.found ? ' is-found' : ''}" data-cidx="${idx}" ${c.found ? 'disabled' : ''}>
                  <span class="kp-fg-ck" lang="ja">${c.found ? c.target.char : c.char}</span>
                  <span class="kp-fg-cm">${c.found ? `${c.target.reading} · ${c.target.meaning}` : (data.byChar.get(c.char)?.meaning || '')}</span>
                </button>
              `).join('')}
            </div>

            ${forgedList.length ? `
              <div class="kp-fg-tray">
                <span class="kp-fg-tray-lbl">Forged:</span>
                ${forgedList.slice(-10).reverse().map((f) => `<span class="kp-fg-pill" lang="ja" title="${f.note}">${f.char} <small>${f.reading}</small></span>`).join('')}
              </div>
            ` : ''}
          </div>
        </div>
      `;

      modal.querySelector('[data-gact="quit"]').addEventListener('click', openLauncher);
      modal.querySelector('[data-gact="skip"]').addEventListener('click', dealRound);
      modal.querySelectorAll('[data-cidx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const card = boardCards[Number(btn.dataset.cidx)];
          if (!card || card.found) return;
          if (card.valid) {
            card.found = true;
            validRemaining--;
            streak++;
            if (streak > maxStreak) maxStreak = streak;
            const pts = 100 + Math.min(streak - 1, 8) * 25;
            score += pts;
            forgedTotal++;
            const t = card.target;
            forgedList.push({ char: t.char, reading: t.reading, note: `${r.displayChar}+${card.char}=${t.char} (${t.meaning})` });
            audio?.playKoto?.(4 + (streak % 5), 0.08);
            const msg = `✦ ${r.displayChar} + ${card.char} → ${t.char} (${t.reading}) · “${t.meaning}”  +${pts}`;
            if (validRemaining <= 0) {
              score += 150; // board clear bonus!
              renderForge(`${msg}  ·  BOARD CLEAR +150!`, true, t);
              setTimeout(() => { if (activeMode === 'forge') dealRound(); }, 520);
            } else {
              renderForge(msg, true, t);
            }
          } else {
            streak = 0;
            wrongClicks++;
            audio?.playWoodblock?.(230, 0.05);
            btn.classList.add('is-shake');
            const fb = modal.querySelector('.kp-fg-fb');
            if (fb) {
              fb.className = 'kp-fg-fb is-bad';
              fb.textContent = `✕ ${r.displayChar} + ${card.char} does not form a standard Jōyō kanji — keep scanning!`;
            }
            const stEl = modal.querySelector('[data-f="streak"]');
            if (stEl) stEl.textContent = '0×';
          }
        });
      });
    }

    dealRound();
    timerId = setInterval(() => {
      if (activeMode !== 'forge') return clearTimer();
      timeLeft--;
      const tEl = modal.querySelector('[data-f="timer"]');
      if (tEl) { tEl.textContent = `${timeLeft}s`; tEl.classList.toggle('is-low', timeLeft <= 10); }
      if (timeLeft <= 0) {
        const acc = forgedTotal + wrongClicks > 0 ? Math.round((forgedTotal / (forgedTotal + wrongClicks)) * 100) : 0;
        showSummary({
          gameId: 'forge', titleJa: '部首合体', titleEn: 'Radical Forge',
          score,
          statsLine: `${forgedTotal} kanji forged · ${acc}% accuracy · Max streak ${maxStreak}×`,
          itemsSeen: forgedList,
          onReplay: startRadicalForge,
        });
      }
    }, 1000);
  }

  // =========================================================================
  // GAME 2: 辞書早引き · WALL SPEED-HUNT (Live Dictionary Lookup Race on the Wall!)
  // =========================================================================
  function startWallSpeedHunt({ wideHunt = false } = {}) {
    if (activeMode === 'hunt') closeAll();
    const level = wideHunt ? null : huntLevel?.();
    const targets = shuffle(huntPool(level)).slice(0, 5);
    if (!targets.length) {
      openLauncher({ wideHunt });
      return false;
    }
    closeAll();
    activeMode = 'hunt';
    const ticket = visit;
    const current = () => ticket === visit && activeMode === 'hunt';
    if (setWallForHunt?.(huntDictOrder, level) === false) {
      closeAll({ silent: true });
      return false;
    }
    let idx = 0;
    let score = 0;
    let targetStartMs = performance.now();
    let totalMs = 0;
    let usedHint = false;
    let feedback = 'Scan the real broadsheet below — click the exact kanji tile!';
    const foundRecords = [];

    function renderHud() {
      const t = targets[idx];
      if (!current() || !t) return;
      const actionable = () => current() && !advanceId && targets[idx] === t;
      const elapsed = ((performance.now() - targetStartMs) / 1000).toFixed(1);
      const r = t.radObj;
      const orderNote = huntDictOrder === 'dict'
        ? `Dictionary Order: Radical #${r.num} ${r.displayChar} (${r.jaName || r.en}) → ${t.strokes}画`
        : huntDictOrder === 'kkld'
        ? `KKLD Order: SKIP ${t.skipCode || t.shapeMeta.mark}${t.kkld ? ` · KKLD #${t.kkld}` : ''} · ${t.strokes}画`
        : `School Order: ${t.gradeMeta.label} (${t.gradeMeta.ja}) · Radical #${r.num} ${r.displayChar}`;

      huntHud.classList.remove('is-hidden');
      huntHud.innerHTML = `
        <div class="kp-hunt-main">
          <div class="kp-hunt-target-k" lang="ja">${t.char}</div>
          <div class="kp-hunt-clues">
            <div class="kp-hunt-top">
              <span class="kp-gm-badge" lang="ja">辞書早引き · ${level?.value || 'All levels'} · ${idx + 1}/${targets.length}</span>
              <span class="kp-hunt-mean">${t.meaning}</span>
              <span class="kp-hunt-rd" lang="ja">${t.reading}</span>
            </div>
            <div class="kp-hunt-coords">${orderNote}</div>
            <div class="kp-hunt-fb">${feedback}</div>
          </div>
        </div>
        <div class="kp-hunt-right">
          <div class="kp-seg" role="group" aria-label="Dictionary shelf">
            <button type="button" class="kp-seg-btn${huntDictOrder === 'dict' ? ' is-active' : ''}" data-hord="dict">部首 Dict</button>
            <button type="button" class="kp-seg-btn${huntDictOrder === 'kkld' ? ' is-active' : ''}" data-hord="kkld">KKLD</button>
            <button type="button" class="kp-seg-btn${huntDictOrder === 'grade' ? ' is-active' : ''}" data-hord="grade">Grade</button>
          </div>
          <span class="kp-gm-timer" data-h="clock">${elapsed}s</span>
          <span class="kp-gm-stat">Score <b>${score}</b></span>
          <button type="button" class="kp-btn" data-hact="radar">◎ Radar Hint</button>
          <button type="button" class="kp-btn" data-hact="skip">Skip ›</button>
          <button type="button" class="kp-d-x" data-hact="quit" aria-label="Exit speed hunt">×</button>
        </div>
      `;

      huntHud.querySelectorAll('[data-hord]').forEach((b) => {
        b.addEventListener('click', () => {
          if (!actionable()) return;
          huntDictOrder = b.dataset.hord;
          setWallForHunt?.(huntDictOrder, level);
          canvasEngine.setHuntRadar(null);
          renderHud();
        });
      });
      huntHud.querySelector('[data-hact="radar"]').addEventListener('click', () => {
        if (!actionable()) return;
        usedHint = true;
        canvasEngine.setHuntRadar(t.char);
        feedback = `◎ Radar glowing around ${t.char}’s neighborhood on the broadsheet!`;
        renderHud();
      });
      huntHud.querySelector('[data-hact="skip"]').addEventListener('click', () => {
        if (!actionable()) return;
        canvasEngine.setHuntRadar(null);
        canvasEngine.pulseBeacon(t.char);
        foundRecords.push({ char: t.char, reading: t.reading, note: `Skipped (${t.meaning})` });
        advanceTarget();
      });
      huntHud.querySelector('[data-hact="quit"]').addEventListener('click', () => {
        if (current()) openLauncher();
      });
    }

    function advanceTarget() {
      idx++;
      usedHint = false;
      canvasEngine.setHuntRadar(null);
      if (idx >= targets.length) {
        const avgSec = (totalMs / Math.max(1, foundRecords.length) / 1000).toFixed(1);
        closeAll();
        activeMode = 'summary';
        const summaryVisit = visit;
        showSummary({
          gameId: 'hunt', titleJa: '辞書早引き', titleEn: 'Wall Speed-Hunt',
          score,
          statsLine: `${targets.length} kanji · Avg lookup ${avgSec}s per kanji (${huntDictOrder.toUpperCase()} layout)`,
          itemsSeen: foundRecords,
          onReplay: () => { if (visit === summaryVisit) startWallSpeedHunt({ wideHunt }); },
        });
        return;
      }
      targetStartMs = performance.now();
      feedback = 'Next entry! Use Radical # & strokes to lock onto it fast.';
      renderHud();
    }

    canvasEngine.setHuntHandler((clickedChar) => {
      if (!current() || advanceId) return;
      const target = targets[idx];
      if (!target) return;
      if (clickedChar === target.char) {
        const dt = performance.now() - targetStartMs;
        totalMs += dt;
        const speedPts = Math.max(100, Math.round(600 - dt / 30)) - (usedHint ? 120 : 0);
        const pts = Math.max(80, speedPts);
        score += pts;
        audio?.playKoto?.(6, 0.09);
        canvasEngine.pulseBeacon(target.char);
        foundRecords.push({ char: target.char, reading: target.reading, note: `${(dt / 1000).toFixed(1)}s · ${target.meaning}` });
        feedback = `✦ FOUND ${target.char} in ${(dt / 1000).toFixed(1)}s!  +${pts} pts`;
        renderHud();
        advanceId = setTimeout(() => {
          if (!current()) return;
          advanceId = 0;
          advanceTarget();
        }, 650);
      } else {
        audio?.playWoodblock?.(240, 0.05);
        const cIt = data.byChar.get(clickedChar);
        if (cIt) {
          let dirHint = '';
          if (huntDictOrder === 'dict') {
            if (cIt.radNum !== target.radNum) {
              dirHint = cIt.radNum < target.radNum
                ? `Go FURTHER → Radical #${target.radNum} ${target.radObj.displayChar} comes AFTER #${cIt.radNum} ${cIt.radObj.displayChar}`
                : `Go EARLIER ← Radical #${target.radNum} ${target.radObj.displayChar} comes BEFORE #${cIt.radNum} ${cIt.radObj.displayChar}`;
            } else {
              dirHint = `RIGHT RADICAL (${target.radObj.displayChar})! Look ${cIt.strokes < target.strokes ? 'further →' : 'earlier ←'} (${target.strokes}画 vs ${cIt.strokes}画)`;
            }
          } else if (huntDictOrder === 'grade') {
            dirHint = cIt.kankenRank < target.kankenRank
              ? `Go LOWER ↓ ${target.gradeMeta.ja} is after ${cIt.gradeMeta.ja}`
              : cIt.kankenRank > target.kankenRank
              ? `Go HIGHER ↑ ${target.gradeMeta.ja} is before ${cIt.gradeMeta.ja}`
              : `RIGHT GRADE (${target.gradeMeta.ja})! Radical #${target.radNum} ${target.radObj.displayChar} vs #${cIt.radNum}`;
          } else {
            dirHint = `Tapped ${clickedChar} (SKIP ${cIt.skipCode || '?'}) — Target is SKIP ${target.skipCode || '?'} (KKLD #${target.kkld || '?'})`;
          }
          feedback = `Warm/Cold: ${dirHint}`;
        }
        renderHud();
      }
    });

    renderHud();
    timerId = setInterval(() => {
      if (!current()) return;
      const cEl = huntHud.querySelector('[data-h="clock"]');
      if (cEl) cEl.textContent = `${((performance.now() - targetStartMs) / 1000).toFixed(1)}s`;
    }, 120);
    return true;
  }

  // =========================================================================
  // GAME 3: 熟語連鎖 · COMPOUND CHAIN (Everyday Jukugo Word-Matrix Sprint!)
  // =========================================================================
  function startCompoundChain() {
    closeAll();
    activeMode = 'chain';
    const graph = data.buildChainGraph();
    const richAnchors = [...graph.entries()]
      .filter(([ch, mp]) => {
        const it = data.byChar.get(ch);
        if (!it || mp.size < 5) return false;
        return difficulty !== 'elem' || (it.kr >= 1 && it.kr <= 6);
      })
      .map(([ch]) => ch);
    if (!richAnchors.length) { openLauncher(); return; }

    let anchor = richAnchors[Math.floor(Math.random() * richAnchors.length)];
    let lastFoundPartner = null;
    let timeLeft = 60;
    let score = 0;
    let streak = 0;
    let wordsBuilt = 0;
    const chainHistory = [anchor];
    const encountered = [];
    let cards = [];
    let remainingValid = 0;

    function dealAnchor(ch) {
      anchor = ch;
      const neighbors = graph.get(ch) || new Map();
      const validList = shuffle([...neighbors.entries()]).slice(0, 5);
      const validSet = new Set(validList.map(([k]) => k));
      const decoys = [];
      for (const cand of shuffle(richAnchors)) {
        if (decoys.length >= 5) break;
        if (cand === ch || validSet.has(cand) || neighbors.has(cand)) continue;
        decoys.push(cand);
      }
      cards = shuffle([
        ...validList.map(([pCh, info]) => ({ char: pCh, valid: true, info, found: false })),
        ...decoys.map((pCh) => ({ char: pCh, valid: false, info: null, found: false })),
      ]);
      remainingValid = validList.length;
      lastFoundPartner = null;
      renderChain();
    }

    function renderChain(msg = '', good = true) {
      const aIt = data.byChar.get(anchor);
      modal.classList.remove('is-hidden');
      modal.innerHTML = `
        <div class="kp-gm-sheet kp-gm-play">
          <div class="kp-gm-hud">
            <div class="kp-gm-hud-l">
              <span class="kp-gm-badge" lang="ja">熟語連鎖 · COMPOUND CHAIN</span>
              <span class="kp-gm-stat">Score <b>${score}</b></span>
              <span class="kp-gm-stat">Streak <b>${streak}×</b></span>
              <span class="kp-gm-stat">Words <b>${wordsBuilt}</b></span>
            </div>
            <div class="kp-gm-hud-r">
              <span class="kp-gm-timer${timeLeft <= 10 ? ' is-low' : ''}" data-c="timer">${timeLeft}s</span>
              <button type="button" class="kp-btn" data-gact="chain-next">${lastFoundPartner ? `Chain to ${lastFoundPartner} →` : 'New Anchor ↻'}</button>
              <button type="button" class="kp-d-x" data-gact="quit" aria-label="Exit">×</button>
            </div>
          </div>

          <div class="kp-fg-stage">
            <div class="kp-fg-target">
              <div class="kp-fg-box is-lr">
                <div class="kp-fg-rad" lang="ja">${anchor}</div>
                <div class="kp-fg-q" lang="ja">${lastFoundPartner || '?'}</div>
              </div>
              <div class="kp-fg-info">
                <div class="kp-fg-rname" lang="ja">${anchor} · ${aIt?.meaning || ''} (${aIt?.reading || ''})</div>
                <div class="kp-fg-rsub">Chain: ${chainHistory.slice(-7).join(' → ')} · <b>${remainingValid}</b> compounds left on board</div>
                <div class="kp-fg-fb ${msg ? (good ? 'is-good' : 'is-bad') : ''}">${msg || `Tap every kanji below that combines with ${anchor} into a real Japanese compound word!`}</div>
              </div>
            </div>

            <div class="kp-fg-cards is-10">
              ${cards.map((c, i) => `
                <button type="button" class="kp-fg-card${c.found ? ' is-found' : ''}" data-idx="${i}" ${c.found ? 'disabled' : ''}>
                  <span class="kp-fg-ck" lang="ja">${c.found ? c.info.word : c.char}</span>
                  <span class="kp-fg-cm">${c.found ? `${c.info.reading} · ${c.info.meaning}` : (data.byChar.get(c.char)?.meaning || '')}</span>
                </button>
              `).join('')}
            </div>
          </div>
        </div>
      `;

      modal.querySelector('[data-gact="quit"]').addEventListener('click', openLauncher);
      modal.querySelector('[data-gact="chain-next"]').addEventListener('click', () => {
        const nextCh = (lastFoundPartner && (graph.get(lastFoundPartner)?.size || 0) >= 4)
          ? lastFoundPartner
          : richAnchors[Math.floor(Math.random() * richAnchors.length)];
        chainHistory.push(nextCh);
        dealAnchor(nextCh);
      });
      modal.querySelectorAll('[data-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const c = cards[Number(btn.dataset.idx)];
          if (!c || c.found) return;
          if (c.valid) {
            c.found = true;
            remainingValid--;
            streak++;
            wordsBuilt++;
            lastFoundPartner = c.char;
            const pts = 90 + Math.min(streak - 1, 8) * 20;
            score += pts;
            encountered.push({ char: c.char, reading: c.info.reading, note: `${c.info.word} (${c.info.meaning})` });
            audio?.playKoto?.(4 + (streak % 5), 0.08);
            const fbText = `✦ ${c.info.word} (${c.info.reading}) · “${c.info.meaning}”  +${pts}`;
            if (remainingValid <= 0) {
              score += 120;
              renderChain(`${fbText} · CHAINING → ${c.char}! +120`, true);
              setTimeout(() => {
                if (activeMode !== 'chain') return;
                const nextCh = (graph.get(c.char)?.size || 0) >= 4 ? c.char : richAnchors[Math.floor(Math.random() * richAnchors.length)];
                chainHistory.push(nextCh);
                dealAnchor(nextCh);
              }, 540);
            } else {
              renderChain(fbText, true);
            }
          } else {
            streak = 0;
            audio?.playWoodblock?.(230, 0.05);
            btn.classList.add('is-shake');
            const fb = modal.querySelector('.kp-fg-fb');
            if (fb) {
              fb.className = 'kp-fg-fb is-bad';
              fb.textContent = `✕ ${anchor} + ${c.char} isn’t a common everyday compound here — try another!`;
            }
          }
        });
      });
    }

    dealAnchor(anchor);
    timerId = setInterval(() => {
      if (activeMode !== 'chain') return clearTimer();
      timeLeft--;
      const tEl = modal.querySelector('[data-c="timer"]');
      if (tEl) { tEl.textContent = `${timeLeft}s`; tEl.classList.toggle('is-low', timeLeft <= 10); }
      if (timeLeft <= 0) {
        showSummary({
          gameId: 'chain', titleJa: '熟語連鎖', titleEn: 'Compound Chain',
          score,
          statsLine: `${wordsBuilt} compounds forged · Chain length ${chainHistory.length}`,
          itemsSeen: encountered,
          onReplay: startCompoundChain,
        });
      }
    }, 1000);
  }

  // =========================================================================
  // GAME 4: 音符見抜き · SOUND-CORE DETECTIVE (Verified Keisei Phonetic Literacy!)
  // =========================================================================
  function startSoundDetective() {
    closeAll();
    activeMode = 'sound';

    // Build verified puzzles from topPhoneticList
    const puzzles = [];
    for (const s of data.topPhoneticList) {
      const coreIt = data.byChar.get(s.core);
      if (!coreIt) continue;
      for (const m of s.members) {
        if (m.char === s.core || !m.isJoyo || !m.on.length) continue;
        if (difficulty === 'elem' && !(m.kr >= 1 && m.kr <= 6)) continue;
        const primarySound = s.sound.split('・')[0];
        const answer = m.on.find((o) => o === primarySound) || m.on[0];
        puzzles.push({ series: s, coreIt, target: m, answer });
      }
    }
    if (!puzzles.length) { openLauncher(); return; }
    const deck = shuffle(puzzles);
    const allOnPool = [...new Set(deck.map((p) => p.answer))];

    let idx = 0;
    let timeLeft = 60;
    let score = 0;
    let streak = 0;
    let rightCount = 0;
    let totalAnswered = 0;
    const seenList = [];

    function renderSound(msg = '', good = true) {
      const pz = deck[idx % deck.length];
      const t = pz.target;
      const decoys = shuffle(allOnPool.filter((o) => o !== pz.answer && !t.on.includes(o))).slice(0, 3);
      const opts = shuffle([pz.answer, ...decoys]);

      modal.classList.remove('is-hidden');
      modal.innerHTML = `
        <div class="kp-gm-sheet kp-gm-play">
          <div class="kp-gm-hud">
            <div class="kp-gm-hud-l">
              <span class="kp-gm-badge" lang="ja">音符見抜き · SOUND DETECTIVE</span>
              <span class="kp-gm-stat">Score <b>${score}</b></span>
              <span class="kp-gm-stat">Streak <b>${streak}×</b></span>
              <span class="kp-gm-stat">Solved <b>${rightCount}</b></span>
            </div>
            <div class="kp-gm-hud-r">
              <span class="kp-gm-timer${timeLeft <= 10 ? ' is-low' : ''}" data-s="timer">${timeLeft}s</span>
              <button type="button" class="kp-d-x" data-gact="quit" aria-label="Exit">×</button>
            </div>
          </div>

          <div class="kp-sd-stage">
            <div class="kp-sd-clue">
              <span>Semantic Radical: <b lang="ja">${t.radObj.displayChar}</b> (${t.radObj.en || t.radObj.jaName})</span>
              <span>·</span>
              <span>Sound Core Hint: <b class="is-shu" lang="ja">${pz.series.core}</b> (${pz.coreIt.meaning})</span>
            </div>
            <div class="kp-sd-hero" lang="ja">${t.char}</div>
            <div class="kp-sd-mean">“${t.meaning}” · ${t.gradeMeta.label} (${t.kk || t.jlpt})</div>
            <div class="kp-fg-fb ${msg ? (good ? 'is-good' : 'is-bad') : ''}">${msg || `Spot the hidden sound core 「${pz.series.core}」 inside ${t.char} — what is its On’yomi reading?`}</div>

            <div class="kp-sd-opts">
              ${opts.map((o) => `<button type="button" class="kp-sd-opt" data-ans="${o}" lang="ja">${o}</button>`).join('')}
            </div>
          </div>
        </div>
      `;

      modal.querySelector('[data-gact="quit"]').addEventListener('click', openLauncher);
      let locked = false;
      modal.querySelectorAll('[data-ans]').forEach((b) => {
        b.addEventListener('click', () => {
          if (locked) return;
          locked = true;
          totalAnswered++;
          const picked = b.dataset.ans;
          if (picked === pz.answer) {
            b.classList.add('is-right');
            streak++;
            rightCount++;
            const pts = 100 + Math.min(streak - 1, 8) * 20;
            score += pts;
            seenList.push({ char: t.char, reading: pz.answer, note: `音符 ${pz.series.core} → ${t.meaning}` });
            audio?.playKoto?.(4 + (streak % 5), 0.08);
            const fb = modal.querySelector('.kp-fg-fb');
            if (fb) { fb.className = 'kp-fg-fb is-good'; fb.textContent = `✦ YES! ${t.char} inherits 「${pz.answer}」 from sound core ${pz.series.core}! +${pts}`; }
            setTimeout(() => { if (activeMode === 'sound') { idx++; renderSound(); } }, 460);
          } else {
            b.classList.add('is-wrong');
            modal.querySelector(`[data-ans="${pz.answer}"]`)?.classList.add('is-right');
            streak = 0;
            seenList.push({ char: t.char, reading: pz.answer, note: `音符 ${pz.series.core} (${pz.answer}) · ${t.meaning}` });
            audio?.playWoodblock?.(230, 0.05);
            const fb = modal.querySelector('.kp-fg-fb');
            if (fb) { fb.className = 'kp-fg-fb is-bad'; fb.textContent = `${t.char} takes 「${pz.answer}」 from sound core ${pz.series.core} (${pz.series.members.slice(0, 4).map((x) => x.char).join('・')})`; }
            setTimeout(() => { if (activeMode === 'sound') { idx++; renderSound(); } }, 1050);
          }
        });
      });
    }

    renderSound();
    timerId = setInterval(() => {
      if (activeMode !== 'sound') return clearTimer();
      timeLeft--;
      const tEl = modal.querySelector('[data-s="timer"]');
      if (tEl) { tEl.textContent = `${timeLeft}s`; tEl.classList.toggle('is-low', timeLeft <= 10); }
      if (timeLeft <= 0) {
        const acc = totalAnswered ? Math.round((rightCount / totalAnswered) * 100) : 0;
        showSummary({
          gameId: 'sound', titleJa: '音符見抜き', titleEn: 'Sound-Core Detective',
          score,
          statsLine: `${rightCount}/${totalAnswered} deduced (${acc}%)`,
          itemsSeen: seenList,
          onReplay: startSoundDetective,
        });
      }
    }, 1000);
  }

  return {
    openLauncher,
    startRadicalForge,
    startWallSpeedHunt,
    startCompoundChain,
    startSoundDetective,
    close: closeAll,
    isOpen: () => activeMode !== null,
    isHuntActive: () => activeMode === 'hunt',
  };
}
