/* Portable Bunki report client. No dependency on the learning app's state/storage. */
/* global createImageBitmap */
(() => {
  'use strict';
  if (window.BunkiReports) return;
  const SCHEMA = 'bunki.maintenance/v1';
  const DB_NAME = 'bunki-maintenance-reports-v1';
  const DEFAULT_LIMITS = { attachment_bytes: 2097152, attachment_count: 4, total_attachment_bytes: 6291456 };
  // Service config reaches innerHTML; only bounded integers may pass (a hostile
  // or broken service cannot inject markup through a limit).
  const LIMIT_CAPS = { attachment_bytes: 67108864, attachment_count: 32, total_attachment_bytes: 268435456 };
  const boundedLimits = (raw) => Object.fromEntries(Object.entries(DEFAULT_LIMITS).map(([key, fallback]) => {
    const value = raw?.[key];
    return [key, Number.isSafeInteger(value) && value >= 0 && value <= LIMIT_CAPS[key] ? value : fallback];
  }));
  const STATUS = { received: 'Received', looking_into_it: 'Looking into it', preparing_fix: 'Preparing a fix', ready_for_review: 'Ready for review', needs_info: 'Needs your answer', closed: 'Closed' };
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  // Contract lengths count Unicode codepoints. UTF-16 slicing can split an emoji.
  const clip = (value, length) => typeof value === 'string' ? Array.from(value).slice(0, length).join('') : '';
  const id = prefix => `${prefix}_${crypto.randomUUID().replace(/-/g, '')}`;
  const canonical = value => JSON.stringify(value, (_key, item) => item && typeof item === 'object' && !Array.isArray(item) ? Object.keys(item).sort().reduce((result, key) => { result[key] = item[key]; return result; }, {}) : item);
  const digest = async value => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))), byte => byte.toString(16).padStart(2, '0')).join('');
  let instance;

  function database() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error('This browser cannot save reports. Keep this sheet open and copy your text before leaving.'));
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        db.createObjectStore('records', { keyPath: 'id' });
        db.createObjectStore('attachments', { keyPath: 'id' });
        db.createObjectStore('meta', { keyPath: 'key' });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('Report storage is blocked by another tab. Close that tab and retry.'));
    });
  }

  function createClient(initialOptions) {
    let options = initialOptions || {};
    let service = normalizeService(options.serviceUrl);
    let dbPromise = database();
    dbPromise.catch(() => {});
    let config = null, configPromise = null, configError = '', serviceUnavailable = false, draft = null, draftDirty = false, active = 'new', selectedId = null;
    let draftCanAdoptBuild = false, exactOpen = false;
    let syncing = false, disposed = false, closing = false, unmountPromise = null, initialized = false, engaged = false, saveTimer, retryTimer, pollTimer;
    let saveQueue = Promise.resolve(), message = '', returnState = null, rows = [], previewUrls = [];
    let busy = false, attachmentBusy = false, recovering = false, followups = {}, sessionPromise = null;
    const documentOwner = id('editor'), followupSlots = {}, followupLoads = {}, acceptedWork = new Set(), closingControls = new Map();
    let draftSlot = null, savedDrafts = [], savedFollowups = [];
    const root = document.createElement('div');
    root.id = 'bunki-reports-root';
    root.dataset.driftChrome = '';
    root.innerHTML = `<div class="br-rail" aria-label="Report support"><button type="button" id="bunki-report-bug" class="br-bug" data-br="open" aria-label="Report a problem on this screen" title="Report a problem on this screen"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 7.5V6a4 4 0 0 1 8 0v1.5M9 3 7 1M15 3l2-2M8 10H3M16 10h5M8 14H2M16 14h6M8.5 18 5 21M15.5 18l3.5 3"/><rect x="7" y="7" width="10" height="14" rx="5"/><path d="M12 8v12"/></svg><span class="br-count" aria-hidden="true"></span></button></div>
      <dialog class="br-sheet" aria-labelledby="br-title"><header class="br-heading"><h2 id="br-title">Report a problem</h2><button type="button" class="br-close" data-br="close" aria-label="Close reports and return to learning">Close</button></header><nav class="br-nav" aria-label="Reports"><button type="button" data-br="new" aria-current="page">Report a problem</button><button type="button" data-br="list">My reports</button></nav><div class="br-body"></div></dialog><div class="br-sr" role="status" aria-live="polite" id="br-live"></div>`;
    document.body.append(root);
    function syncEntryLocale() {
      const ja = (options.locale || options.getContext?.()?.locale) === 'ja';
      const label = ja ? 'この画面の不具合を知らせる' : 'Report a problem on this screen';
      const button = root.querySelector('#bunki-report-bug');
      root.querySelector('.br-rail').setAttribute('aria-label', ja ? '不具合を知らせる' : 'Report a problem');
      button.setAttribute('aria-label', label);
      // the sheet's own words follow the interface language (the house voice: 不具合を知らせる · Report a problem)
      root.querySelector('[data-br="new"]').textContent = ja ? '不具合を知らせる' : 'Report a problem';
      root.querySelector('[data-br="list"]').textContent = ja ? '送った報告' : 'My reports';
      root.querySelector('.br-close').textContent = ja ? '閉じる' : 'Close';
      root.dataset.locale = ja ? 'ja' : 'en';
      button.title = label;
    }
    syncEntryLocale();
    // Embedders can still opt out; Bunki keeps one visible bug entry in every room.
    const railless = options.rail === false;
    if (railless) root.querySelector('.br-rail').style.display = 'none';
    const dialog = root.querySelector('dialog'), body = root.querySelector('.br-body'), rail = root.querySelector('.br-rail');
    // A manual popover clears clipping/stacking contexts without making learning
    // inert. It stays a descendant of the active modal for keyboard access.
    if (!railless && typeof rail.showPopover === 'function') rail.setAttribute('popover', 'manual');
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
      root.addEventListener(type, event => event.stopPropagation());
    }
    root.addEventListener('keydown', event => { if (dialog.open) event.stopPropagation(); });
    function protectClosingDialog() {
      // showModal() escapes ancestor inertness. Freeze the actual controls while
      // leaving the native dialog's saving status readable and text selectable.
      if (closing) {
        dialog.setAttribute('aria-busy', 'true');
        for (const control of dialog.querySelectorAll('button, input, select, textarea')) {
          if (!closingControls.has(control)) closingControls.set(control, { disabled: control.disabled, readOnly: control.readOnly });
          if (control.tagName === 'TEXTAREA') control.readOnly = true;
          else control.disabled = true;
        }
        const notice = body.querySelector('.br-notice');
        if (notice) { notice.hidden = false; notice.textContent = 'Finishing report saves before closing. Your text is protected while this finishes.'; }
      } else {
        dialog.removeAttribute('aria-busy');
        for (const [control, previous] of closingControls) {
          if (!control.isConnected) continue;
          control.disabled = previous.disabled;
          if (typeof previous.readOnly === 'boolean') control.readOnly = previous.readOnly;
        }
        closingControls.clear();
      }
    }
    // Native top-layer modals make even high-z-index siblings inert. Keep the
    // report entry inside the active host dialog, without taking over its UI.
    function keepEntryReachable() {
      if (disposed || dialog.open || railless) return;
      if (document.querySelector('[data-practice-once-modal="true"]')) {
        if (rail.hasAttribute('popover') && rail.matches(':popover-open')) {
          try { rail.hidePopover(); } catch { /* already closed */ }
        }
        rail.hidden = true;
        return;
      }
      rail.hidden = false;
      const hostDialogs = [...document.querySelectorAll('dialog[open]')].filter(item => item !== dialog && !root.contains(item));
      const focusedHost = document.activeElement?.closest('dialog[open]');
      const host = hostDialogs.includes(focusedHost) ? focusedHost : hostDialogs[hostDialogs.length - 1];
      // A word's page (#sheet) is no native modal: the rail stays on body, a top-layer popover above the page, and the page
      // carries its own report entry for the keyboard and screen readers. Moving the root in and out of every page re-showed
      // the popover each time: a 40–60 ms frame in WebKit on every page opened or closed (Bunki G1, one-hand/G1/DESIGN.md).
      const destination = host || document.querySelector('#stroke-page:not([inert])') || document.body;
      if (root.parentElement !== destination) destination.append(root);
      if (rail.hasAttribute('popover') && !rail.matches(':popover-open')) {
        try { rail.showPopover(); } catch { rail.removeAttribute('popover'); /* Fixed-position fallback. */ }
      }
    }
    const hostObserver = new MutationObserver(keepEntryReachable);
    hostObserver.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'inert'] });
    keepEntryReachable();

    // Closing stops new admissions, but already accepted work may still write
    // after a network/IDB await. Drain that work before its final save queue.
    function run(operation) {
      if (closing || disposed) return Promise.resolve();
      const pending = Promise.resolve().then(operation);
      acceptedWork.add(pending);
      pending.then(() => acceptedWork.delete(pending), () => acceptedWork.delete(pending));
      return pending;
    }

    function normalizeService(value) {
      if (!value) return '';
      try {
        const url = new URL(value, location.href);
        if (url.username || url.password || url.search || url.hash) return '';
        if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))) return '';
        return url.href.replace(/\/$/, '');
      } catch { return ''; }
    }
    // GitHub delivery. A static host has no report service, so a report is filed
    // as a prefilled GitHub issue that the learner submits under their own
    // account. Only an exact github.com new-issue address is accepted; a working
    // report service or Lavish review still takes precedence.
    function githubTarget() {
      const gh = options.github;
      if (!gh || typeof gh.newIssueUrl !== 'string') return null;
      try {
        const url = new URL(gh.newIssueUrl);
        if (url.origin !== 'https://github.com' || url.search || url.hash || url.username || url.password ||
          !/^\/[A-Za-z0-9-]+\/[A-Za-z0-9._-]+\/issues\/new$/.test(url.pathname)) return null;
        return { url: url.href, label: /^[a-z0-9-]{1,50}$/.test(gh.label || '') ? gh.label : '', version: clip(gh.version, 40) };
      } catch { return null; }
    }
    // A pending probe is not an absent service: GitHub is offered only when no
    // service is configured or the probe confirmed this host has none (404/405).
    const githubMode = () => !!githubTarget() && !canQueueReview() && (!service || serviceUnavailable);
    // GitHub rejects very long new-issue addresses; the words are shortened to fit
    // and the full text stays in the saved report on this device.
    const MAX_ISSUE_URL = 7000;
    function issueParts(report, words, shortened, compact = false) {
      const target = githubTarget();
      const ctx = report.context;
      let diagnostics = {};
      try { diagnostics = JSON.parse(report.evidence.find(item => item.kind === 'action_trace')?.summary || '{}') || {}; } catch { /* Context lines below still identify the screen. */ }
      const code = value => `\`${String(value).replace(/`/g, "'")}\``;
      const shots = report.attachment_ids.length;
      const first = words.split(/\r?\n/).find(line => line.trim()) || 'Problem report';
      const title = `[KAIRO] ${clip(first.trim(), 72)}`;
      const body = [
        '<!-- kairo-report v1 -->',
        '### What happened', '', words + (shortened ? '\n\n_(Shortened to fit; the full text is saved in the app.)_' : ''), '',
        '### What I expected', '', clip(report.expected, compact ? 200 : 600), '',
        '### Where', '',
        `- App: KAIRO ${target?.version || '(version unknown)'}`,
        // H2-fix (H2-5): the served build the report came from, when this copy knows it
        ...(validBuild(ctx.build) ? [`- Build: ${code(compact ? ctx.build.git_sha.slice(0, 12) : ctx.build.git_sha)}, artifact ${code(compact ? ctx.build.artifact_sha256.slice(0, 12) : ctx.build.artifact_sha256)}`] : []),
        `- Screen: ${code(ctx.surface)}`,
        `- Path: ${code(compact ? clip(ctx.route, 120) : ctx.route)}`,
        ...(ctx.content_ids.length ? [`- Content: ${(compact ? ctx.content_ids.slice(0, 4).map(value => clip(value, 60)) : ctx.content_ids).map(code).join(', ')}`] : []),
        `- Interface language: ${ctx.locale}`,
        ...(diagnostics.viewport ? [`- Viewport: ${diagnostics.viewport.width}×${diagnostics.viewport.height}`] : []),
        ...(Array.isArray(diagnostics.frames) && diagnostics.frames.length ? [`- Roughest moments this week: ${(compact ? diagnostics.frames.slice(0, 1) : diagnostics.frames).map(item => `${item.worst_ms} ms ${item.name}${item.where ? ` (${item.where})` : ''}`).join(', ')}`] : []),
        `- Category: ${report.category}`,
        `- Reported: ${report.created_at}`,
        `- Report ID on the device: ${code(report.id)}`,
        ...(shots ? [`- Screenshots: ${shots} saved on the device. Attach them here if they help.`] : []),
        ...(compact ? ['', '_Some screen details were left out to fit; Copy report text in the app has them all._'] : ['', '<details><summary>Recent screens</summary>', '', '```json', JSON.stringify(diagnostics.action_trace || []), '```', '', '</details>']),
      ].join('\n');
      return { title, body };
    }
    function issueUrl(report) {
      const target = githubTarget();
      if (!target) return '';
      const address = (words, shortened, compact) => {
        const { title, body } = issueParts(report, words, shortened, compact);
        return `${target.url}?${new URLSearchParams({ title, body, ...(target.label ? { labels: target.label } : {}) })}`;
      };
      const chars = Array.from(report.user_words);
      // Full words first; then the shortest form of the screen details; then
      // the longest prefix of the words that still fits. Never over the limit.
      for (const compact of [false, true]) {
        const full = address(report.user_words, false, compact);
        if (full.length <= MAX_ISSUE_URL) return full;
        if (address('', true, compact).length > MAX_ISSUE_URL) continue;
        let low = 0, high = chars.length;
        while (low < high) {
          const middle = Math.ceil((low + high) / 2);
          if (address(chars.slice(0, middle).join(''), true, compact).length <= MAX_ISSUE_URL) low = middle; else high = middle - 1;
        }
        if (!compact && low >= Math.min(chars.length, 400)) return address(chars.slice(0, low).join(''), true, false);
        if (compact) return address(chars.slice(0, low).join(''), true, true);
      }
      return `${target.url}?${new URLSearchParams({ title: issueParts(report, '', false).title, body: '<!-- kairo-report v1 -->\n\nThis report was too long to fill in here. Paste it from Copy report text in the app.', ...(target.label ? { labels: target.label } : {}) })}`;
    }
    const metaKey = name => `${name}:${service || 'unconfigured'}`;
    const emptyDraft = () => { draftCanAdoptBuild = true; return { actual: '', expected: '', category: 'bug', context: capture(), attachments: [], created_at: new Date().toISOString() }; };
    function serviceBuild() {
      if (!service || new URL(service).origin !== location.origin) return null;
      const build = config?.build;
      if (!build || !/^[a-f0-9]{40}$/.test(build.git_sha || '') || !/^[a-f0-9]{64}$/.test(build.artifact_sha256 || '')) return null;
      return { git_sha: build.git_sha, artifact_sha256: build.artifact_sha256 };
    }

    // H2-fix (H2-5): a context captured in this document, still without a build, takes the served build's identity once the
    // host has read it (options.hostBuild). A recovered draft keeps its unknown identity, as with the service's build.
    const validBuild = build => !!build && /^[a-f0-9]{40}$/.test(build.git_sha || '') && /^[a-f0-9]{64}$/.test(build.artifact_sha256 || '');
    function adoptHostBuild(build) {
      const held = draft?.context?.context?.build;
      if (!draftCanAdoptBuild || !held || held.git_sha || held.artifact_sha256 || !validBuild(build)) return false;
      draft.context.context.build = { git_sha: build.git_sha, artifact_sha256: build.artifact_sha256 };
      return true;
    }
    function capture() {
      let source = {};
      try { source = typeof options.getContext === 'function' ? options.getContext() || {} : {}; } catch { /* Safe minimal context remains usable. */ }
      const sha = source.build?.git_sha || source.build_sha;
      const artifact = source.build?.artifact_sha256 || source.artifact_sha256;
      const context = { app_id: 'bunki', surface: clip(source.surface, 160) || 'unknown', route: clip(source.route, 500) || '/', build: { git_sha: /^[a-f0-9]{40}$/.test(sha || '') ? sha : null, artifact_sha256: /^[a-f0-9]{64}$/.test(artifact || '') ? artifact : null }, content_ids: Array.isArray(source.content_ids) ? source.content_ids.filter(value => typeof value === 'string' && value).slice(0, 32).map(value => clip(value, 160)) : [], locale: clip(source.locale, 32) || clip(navigator.language, 32) || 'en' };
      if (!context.build.git_sha && !context.build.artifact_sha256 && serviceBuild()) context.build = serviceBuild();
      // Caller supplies semantic actions only; arbitrary nested payloads are discarded.
      const action_trace = (Array.isArray(source.action_trace) ? source.action_trace : []).slice(-8).filter(item => item && typeof item.action === 'string').map(item => ({ action: clip(item.action, 100), ...(typeof item.target === 'string' ? { target: clip(item.target, 160) } : {}), ...(typeof item.at === 'string' ? { at: clip(item.at, 40) } : {}) }));
      const appVersion = clip(options.appVersion || options.github?.version, 40);
      // The week's roughest moves on this device (the app's frame sampler): names, places and milliseconds only, five at most.
      const frames = (Array.isArray(source.frames) ? source.frames : []).slice(0, 5).filter(item => item && typeof item.name === 'string' && Number.isFinite(item.worst_ms)).map(item => ({ name: clip(item.name, 16), where: clip(typeof item.where === 'string' ? item.where : '', 80), worst_ms: Math.round(item.worst_ms), ...(typeof item.at === 'string' ? { at: clip(item.at, 40) } : {}) }));
      const diagnostics = { viewport: { width: Math.round(window.innerWidth), height: Math.round(window.innerHeight) }, ...(appVersion ? { app_version: appVersion } : {}), ...(source.content_revision ? { content_revision: clip(source.content_revision, 160) } : {}), action_trace, ...(frames.length ? { frames } : {}) };
      return { context, diagnostics };
    }

    async function read(store, key) {
      const db = await dbPromise;
      return new Promise((resolve, reject) => { const request = db.transaction(store, 'readonly').objectStore(store)[key === undefined ? 'getAll' : 'get'](key); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
    }
    async function transact(stores, writer) {
      const db = await dbPromise;
      return new Promise((resolve, reject) => {
        const tx = db.transaction(stores, 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('Report storage could not be written.'));
        tx.onabort = () => reject(tx.error || new Error('Report storage write was interrupted.'));
        try { writer(tx); } catch (error) { tx.abort(); reject(error); }
      });
    }
    const putMeta = (key, value) => transact(['meta'], tx => tx.objectStore('meta').put({ key, value }));
    // Screenshots are stored as bytes, never as Blobs: some WebKit builds (Safari
    // private browsing, some iPhones) fail, or never finish, a Blob write to
    // IndexedDB. Earlier versions stored Blobs, and every reader accepts either form.
    // A stored draft keeps its screenshots under `screenshots`, so an earlier version
    // sees the draft without them instead of a screenshot it cannot preview.
    const blobOf = item => item.blob || new Blob([item.bytes], { type: item.mime_type });
    // Q · a screenshot is read once, when it is chosen, and kept as its bytes: a save never reads the file again, so a
    // report saves offline (WebKit's offline mode fails every Blob read: NotReadableError) and a picked file that goes
    // away later cannot break it. Bytes held already are used as they are.
    const sizeOf = item => item.bytes ? item.bytes.byteLength : item.blob?.size || 0;
    async function asBytes(item) {
      if (item.bytes) { const { blob, ...rest } = item; return rest; }
      if (!item.blob) return item;
      const { blob, ...rest } = item;
      return { ...rest, bytes: await blob.arrayBuffer() };
    }
    async function storedDraft(value) {
      if (!Array.isArray(value?.attachments) || !value.attachments.length) return value;
      return { ...value, attachments: [], screenshots: await Promise.all(value.attachments.map(asBytes)) };
    }
    function liveDraft(value) {
      if (!value || typeof value !== 'object' || (!Array.isArray(value.attachments) && !Array.isArray(value.screenshots))) return value;
      const { screenshots, ...rest } = value;
      const items = [...(Array.isArray(rest.attachments) ? rest.attachments : []), ...(Array.isArray(screenshots) ? screenshots : [])];
      return { ...rest, attachments: items.map((item) => item) };
    }
    function announce(value) { root.querySelector('#br-live').textContent = value; }
    function setMessage(value) { message = value; announce(value); const element = body.querySelector('.br-notice'); if (element) { element.textContent = value; element.hidden = !value; } if (closing) protectClosingDialog(); }
    const canQueueReview = () => typeof window.lavish?.queuePrompt === 'function';
    const localServiceNote = 'You can save reports on this device. This preview has no connected report service, so nothing is sent automatically.';
    const errorText = error => error?.name === 'AbortError' ? 'The service did not reply in time. Your saved report will retry with the same ID.' : clip(error?.message, 400) || 'The service is unavailable. Your saved report can be retried.';

    async function request(path, { method = 'GET', data, token, bodyText, timeout = 18000 } = {}) {
      if (!service) throw new Error('The report service is not connected. Reports stay on this device until a service is configured.');
      if (navigator.onLine === false) throw new Error('You are offline. Reports stay on this device and retry when you reconnect.');
      const controller = new AbortController(), timer = setTimeout(() => controller.abort(), timeout);
      try {
        const response = await fetch(service + path, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(data !== undefined || bodyText ? { 'Content-Type': 'application/json' } : {}) }, ...(bodyText || data !== undefined ? { body: bodyText || JSON.stringify(data) } : {}), credentials: 'omit', signal: controller.signal });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          const error = new Error(response.status === 401 ? 'Your report session has expired. Saved reports are kept here; reconnect this browser with the service operator to restore access.' : ([404, 405].includes(response.status) ? localServiceNote : result.error?.message || `The report service is unavailable (${response.status}). Your report stays on this device.`));
          error.status = response.status; throw error;
        }
        return result;
      } finally { clearTimeout(timer); }
    }
    async function loadConfig(force = false) {
      if (canQueueReview()) { configError = 'Review mode: save your report here, then use Send to Agent in Lavish to share the queued feedback.'; return null; }
      if (serviceUnavailable && !force) return null;
      if (!service) { configError = 'The report service is not connected. You can save a report on this device.'; return null; }
      if (configPromise) return configPromise;
      configPromise = (async () => {
        try {
          const next = await request('/api/config');
          if (next?.schema_version !== SCHEMA) { serviceUnavailable = true; config = null; configError = localServiceNote; return null; }
          config = next; configError = ''; serviceUnavailable = false;
          const build = serviceBuild();
          // Only a context captured in this document may inherit this document's
          // same-origin build. Older offline drafts retain their unknown identity.
          if (build && draftCanAdoptBuild && draft && !draft.context.context.build.git_sha && !draft.context.context.build.artifact_sha256) {
            draft.context.context.build = build;
            if (draftDirty) await persistDraft();
          }
          return config;
        } catch (error) {
          // a host with no report service (a static site answers 404) is not an outage: say plainly
          // that the report stays on this device, rather than a generic service failure
          config = null;
          serviceUnavailable = [404, 405].includes(error?.status);
          configError = serviceUnavailable ? localServiceNote : errorText(error);
          return null;
        }
      })();
      try { return await configPromise; } finally { configPromise = null; }
    }
    async function session() {
      if (sessionPromise) return sessionPromise;
      const getSession = async () => {
        const saved = await read('meta', metaKey('session'));
        if (saved?.value?.token && saved.value.actor_ref) return saved.value;
        const value = await request('/api/session', { method: 'POST', data: {} });
        if (!value.token || !value.actor_ref) throw new Error('The service did not return a usable guest session.');
        await putMeta(metaKey('session'), value);
        return value;
      };
      sessionPromise = navigator.locks ? navigator.locks.request(`bunki-reports-session:${service}`, getSession) : getSession();
      try { return await sessionPromise; } finally { sessionPromise = null; }
    }
    async function authenticated(path, params = {}) { const auth = await session(); return request(path, { ...params, token: auth.token }); }

    // A document edits a persistent draft identity. sessionStorage is only a
    // recovery pointer, never an ownership lock: duplicated tabs copy it. Each
    // write compares the durable revision in the same transaction and forks on
    // a different owner or stale/deleted version, so neither tab can overwrite the other's bytes.
    const newSlot = () => ({ id: id('draft'), revision: 0 });
    const slotKey = (name, slot) => `${metaKey(name)}:${slot.id}`;
    function rememberSlot(name, slot) {
      try { sessionStorage.setItem(`bunki-reports-editor:${metaKey(name)}`, slot.id); } catch { /* The saved-draft list still recovers this draft. */ }
    }
    async function loadSlot(name, fallback) {
      let pointer;
      try { pointer = sessionStorage.getItem(`bunki-reports-editor:${metaKey(name)}`); } catch { /* Recovery remains available below. */ }
      const row = pointer ? await read('meta', `${metaKey(name)}:${pointer}`) : null;
      if (row?.value?.draft_id === pointer && Number.isSafeInteger(row.value.revision) && row.value.revision > 0) {
        return { slot: { id: pointer, revision: row.value.revision }, value: liveDraft(row.value.draft), recovered: true };
      }
      // Copy legacy slots without deleting them. Older clients and another tab
      // may still own the old key; migration must not erase their only copy.
      const legacy = await read('meta', metaKey(name));
      return { slot: newSlot(), value: legacy?.value ? liveDraft(legacy.value) : fallback(), recovered: !!legacy?.value };
    }
    async function savedSlots(name, current) {
      const prefix = `${metaKey(name)}:`;
      return (await read('meta')).filter(row => row.key === metaKey(name) ||
        (row.key.startsWith(prefix) && row.value?.draft_id && row.value?.draft && row.value.draft_id !== current?.id));
    }
    async function ensureFollowup(reportId) {
      if (followups[reportId] && followupSlots[reportId]) return;
      if (!followupLoads[reportId]) followupLoads[reportId] = (async () => {
        const loaded = await loadSlot(`followup:${reportId}`, () => ({ text: '', edit_revision: 0 }));
        if (!followups[reportId]) { followups[reportId] = loaded.value; followupSlots[reportId] = loaded.slot; }
      })();
      try { await followupLoads[reportId]; } finally { delete followupLoads[reportId]; }
    }
    function persistSlot(name, slot, value) {
      const snapshot = structuredClone(value);
      const write = async () => {
        const db = await dbPromise;
        let nextId = slot.id, nextRevision, forked = false;
        const draftValue = await storedDraft(snapshot);
        await new Promise((resolve, reject) => {
          const tx = db.transaction('meta', 'readwrite'), store = tx.objectStore('meta');
          tx.oncomplete = resolve;
          tx.onerror = tx.onabort = () => reject(tx.error || new Error('The draft could not be saved on this device.'));
          const request = store.get(slotKey(name, slot));
          request.onsuccess = () => {
            const previous = request.result?.value;
            if ((previous && (previous.revision !== slot.revision || previous.owner !== documentOwner)) || (!previous && slot.revision !== 0)) {
              nextId = id('draft'); forked = true;
            }
            nextRevision = forked ? 1 : slot.revision + 1;
            // A refused value fails this save; it must not escape as an uncaught error.
            try { store.put({ key: `${metaKey(name)}:${nextId}`, value: { draft_id: nextId, revision: nextRevision, owner: documentOwner, draft: draftValue } }); }
            catch (error) { reject(error); try { tx.abort(); } catch { /* The transaction has already ended. */ } }
          };
        });
        slot.id = nextId; slot.revision = nextRevision;
        // A queued save for a prior editor must not replace the current pointer.
        if ((name === 'draft' && slot === draftSlot) || (name.startsWith('followup:') && followupSlots[name.slice(9)] === slot)) rememberSlot(name, slot);
        if (forked) setMessage('This editor saved a separate version of the draft. Its earlier version is still recoverable.');
      };
      saveQueue = saveQueue.catch(() => {}).then(write);
      return saveQueue;
    }
    function persistDraft() {
      if (!draft || !draftSlot) return Promise.resolve();
      clearTimeout(saveTimer);
      return persistSlot('draft', draftSlot, draft);
    }
    async function refreshDrafts() { savedDrafts = await savedSlots('draft', draftSlot); }
    function recoveryMarkup(saved, action, noun) {
      if (!saved.length) return '';
      return `<details><summary>Recover saved ${noun}</summary><p class="br-note">These drafts are kept separately. Recovering one does not delete another tab’s work.</p><ul>${saved.map(row => {
        const value = row.value?.draft_id ? row.value.draft : row.value;
        const words = value?.actual || value?.text || value?.pending?.data?.text || 'Draft with selected screenshots';
        return `<li><span>${esc(clip(words, 100))}</span> <button type="button" data-br="${action}" data-id="${esc(row.key)}" ${busy || attachmentBusy ? 'disabled' : ''}>Recover draft</button></li>`;
      }).join('')}</ul></details>`;
    }
    async function recoverSlot(key, name) {
      if (busy || attachmentBusy) return;
      busy = recovering = true; render();
      try {
        if (name === 'draft' && draftDirty) await persistDraft();
        else if (name.startsWith('followup:')) {
          const reportId = name.slice(9);
          if (followups[reportId] && followupSlots[reportId]) await persistSlot(name, followupSlots[reportId], followups[reportId]);
        }
        const row = await read('meta', key), prefix = `${metaKey(name)}:`;
        if (!row || (key !== metaKey(name) && !key.startsWith(prefix))) throw new Error('That draft is no longer available.');
        // Recovery gets its own identity; the source stays intact even if another
        // tab is still editing it or the browser restarts during the next save.
        const slot = newSlot(), value = liveDraft(structuredClone(row.value?.draft_id ? row.value.draft : row.value));
        if (name === 'draft') { draft = value; draftSlot = slot; draftDirty = true; draftCanAdoptBuild = false; }
        else { const reportId = name.slice(9); followups[reportId] = value; followupSlots[reportId] = slot; }
        await persistSlot(name, slot, value);
        if (name === 'draft') await refreshDrafts();
        else savedFollowups = await savedSlots(name, slot);
        message = 'Draft recovered. Its earlier saved copy is still available.';
      } finally { busy = recovering = false; render(); }
    }
    function scheduleDraft() {
      draftDirty = true;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => run(persistDraft).catch(() => setMessage('This draft could not be saved on this device. Keep the sheet open and copy your text before leaving.')), 150);
    }
    async function refreshRows() {
      // A report never sent anywhere (no receipt, no frozen request, not opened on GitHub
      // or queued in Lavish) follows the device to its current service, so reports saved
      // before a report service was set up are delivered through it.
      const unsentElsewhere = row => !row.view?.receipt && !row.wire_text && !row.github_opened_at && !row.review_queued_at;
      rows = (await read('records')).filter(row => row.service === service || (service && unsentElsewhere(row))).sort((a, b) => b.created_at.localeCompare(a.created_at));
      root.querySelector('.br-count').textContent = rows.length ? String(rows.length) : '';
      root.querySelector('.br-count').hidden = !rows.length;
    }
    function statusLabel(row) {
      if (!row.view?.receipt) return row.review_queued_at ? 'Queued in Lavish' : row.github_opened_at ? 'Opened on GitHub' : 'Saved on this device';
      // A release claim needs server evidence; unknown client/model statuses cannot claim a fix.
      if (row.view.status === 'fixed' && row.view.release?.verified === true && row.view.release?.version) return `Fixed in ${row.view.release.version}`;
      return STATUS[row.view.status] || 'Received';
    }
    function localRow(view) {
      return { id: view.report.id, service, created_at: view.report.created_at, report: view.report, view, delivery_error: '', received_at: view.receipt.received_at };
    }
    function validView(view, expectedId) {
      return view?.report?.id && (!expectedId || view.report.id === expectedId) && view.receipt?.report_id === view.report.id && typeof view.receipt.receipt_id === 'string' && /^[a-f0-9]{64}$/.test(view.receipt.payload_sha256 || '');
    }
    async function saveView(view) {
      if (!validView(view)) throw new Error('The service reply did not contain a matching receipt. Your local report is kept for retry.');
      const previous = await read('records', view.report.id);
      if (previous?.wire_sha256 && previous.wire_sha256 !== view.receipt.payload_sha256) throw new Error('The receipt digest does not match this device’s saved payload. The report is retained for inspection.');
      await transact(['records'], tx => tx.objectStore('records').put({ ...previous, ...localRow(view) }));
      if (view.report.id === selectedId) await ensureFollowup(view.report.id);
    }
    async function reloadRemote() {
      const result = await authenticated('/api/reports');
      if (!Array.isArray(result.reports)) throw new Error('The service returned an invalid report list.');
      for (const view of result.reports) await saveView(view);
      await refreshRows();
    }
    async function attachmentBase64(blob) {
      return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1]); reader.onerror = () => reject(new Error('A saved attachment could not be read. The report remains on this device.')); reader.readAsDataURL(blob); });
    }
    async function freezePayload(row, auth) {
      if (row.wire_text) {
        if (await digest(row.wire_text) !== row.wire_sha256) throw new Error('The saved request failed its integrity check. It was not sent.');
        if (row.report.origin.actor_ref !== auth.actor_ref) throw new Error('This saved report belongs to a different guest session. Its original identity was preserved.');
        return row;
      }
      const report = structuredClone(row.report);
      report.origin.actor_ref = auth.actor_ref;
      const attachments = [];
      for (const attachmentId of report.attachment_ids) {
        const item = await read('attachments', attachmentId);
        if (!item?.blob && !item?.bytes) throw new Error('A saved attachment is missing. The report was kept and has not been sent.');
        attachments.push({ id: item.id, name: item.name, mime_type: item.mime_type, data_base64: await attachmentBase64(blobOf(item)) });
      }
      const wire_text = canonical({ idempotency_key: row.idempotency_key, report, attachments });
      // A report adopted from before setup is bound to this service as it is frozen, so a failed
      // first delivery keeps it listed here and retried, rather than tied to where it was saved.
      const frozen = { ...row, service, report, wire_text, wire_sha256: await digest(wire_text) };
      await transact(['records'], tx => tx.objectStore('records').put(frozen));
      return frozen;
    }
    async function sync() {
      if (navigator.locks) return navigator.locks.request(`bunki-reports-delivery:${service}`, { ifAvailable: true }, lock => lock ? syncUnlocked() : undefined);
      return syncUnlocked();
    }
    async function syncUnlocked() {
      if (syncing || disposed || !initialized || !service || serviceUnavailable || canQueueReview()) return;
      syncing = true;
      clearTimeout(retryTimer);
      try {
        await refreshRows();
        if (!config && !await loadConfig()) return;
        for (let row of rows.filter(item => !item.view?.receipt && !item.github_opened_at)) {
          try {
            const auth = await session();
            row = await freezePayload(row, auth);
            const view = await request('/api/reports', { method: 'POST', token: auth.token, bodyText: row.wire_text });
            if (!validView(view, row.id)) throw new Error('The service reply did not contain the matching receipt. Retrying keeps this report’s original ID.');
            if (view.receipt.payload_sha256 !== row.wire_sha256) throw new Error('The receipt digest does not match the saved payload. It was kept on this device for inspection.');
            await saveView(view);
            announce('Your report was received.');
          } catch (error) {
            await transact(['records'], tx => tx.objectStore('records').put({ ...row, delivery_error: errorText(error) }));
            configError = errorText(error);
            break;
          }
        }
        await refreshRows();
        if (dialog.open && active !== 'new' && !busy && !body.querySelector('textarea:focus')) render();
      } catch (error) { configError = errorText(error); }
      finally { syncing = false; if (!disposed && !closing && service && !serviceUnavailable && !canQueueReview() && rows.some(row => !row.view?.receipt && !row.github_opened_at)) retryTimer = setTimeout(() => run(sync), 30000); }
    }

    function snapshotReturn() {
      const element = document.activeElement;
      const selection = window.getSelection();
      returnState = { element, x: window.scrollX, y: window.scrollY, selection: selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null, start: element?.selectionStart, end: element?.selectionEnd };
    }
    async function open(mode) {
      if (!initialized) await ready;
      if (closing || disposed) return;
      engaged = true;
      if (!dialog.open) {
        snapshotReturn();
        if (!draft || (!draft.actual && !draft.expected && !draft.attachments.length)) { draft = emptyDraft(); draftSlot = newSlot(); draftDirty = false; }
        try { if (typeof options.onOpen === 'function') options.onOpen({ mode }); } catch { /* A host playback error must not block reporting. */ }
        window.dispatchEvent(new CustomEvent('bunki:reports-open', { detail: { mode } }));
        // Protect the active sheet even if the host later rerenders its modal.
        if (rail.hasAttribute('popover') && rail.matches(':popover-open')) rail.hidePopover();
        if (root.parentElement !== document.body) document.body.append(root);
        dialog.showModal();
      }
      active = mode; message = '';
      await refreshDrafts().catch(() => {}); render();
      (mode === 'new' ? body.querySelector('#br-actual') : body.querySelector('button'))?.focus({ preventScroll: true });
      if (mode === 'list') run(updateReports);
      else run(() => loadConfig().then(() => { if (dialog.open && active === 'new' && !busy) render(); }));
      if (mode === 'new' && typeof options.hostBuild === 'function') {
        run(() => Promise.resolve(options.hostBuild()).then(build => { if (adoptHostBuild(build) && dialog.open && active === 'new' && !busy) render(); }, () => {}));
      }
    }
    function restoreReturn() {
      clearTimeout(pollTimer);
      if (draftDirty && !closing && !disposed) run(persistDraft).catch(() => announce('The draft could not be saved. Reopen reports before leaving this page.'));
      const saved = returnState; returnState = null;
      if (!saved) return;
      keepEntryReachable();
      if (saved.element?.isConnected) {
        saved.element.focus({ preventScroll: true });
        if (typeof saved.start === 'number' && typeof saved.element.setSelectionRange === 'function') {
          try { saved.element.setSelectionRange(saved.start, saved.end); } catch { /* Non-text controls do not accept ranges. */ }
        }
      }
      if (saved.selection?.startContainer?.isConnected && !root.contains(saved.selection.startContainer)) {
        try { const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(saved.selection); } catch { /* Route rerender may invalidate an old range. */ }
      }
      window.scrollTo(saved.x, saved.y);
    }
    function close() { if (dialog.open) dialog.close(); }
    function clearPreviews() { previewUrls.forEach(url => URL.revokeObjectURL(url)); previewUrls = []; }
    function preview(item) { const url = URL.createObjectURL(blobOf(item)); previewUrls.push(url); return `<figure><img src="${esc(url)}" alt="Selected screenshot: ${esc(item.name)}"><figcaption>${esc(item.name)} · ${Math.ceil(sizeOf(item) / 1024)} KB</figcaption><button type="button" data-br="remove" data-id="${esc(item.id)}" aria-label="Remove ${esc(item.name)}">Remove screenshot</button></figure>`; }
    function notice() { return `<p class="br-notice" role="status" ${message ? '' : 'hidden'}>${esc(message)}</p>`; }
    // Q · a learner reads learner words (Q/DESIGN.md §8; Grok's walk: the sheet named the screen by its internal id and
    // sent him to GitHub): the screen by its name, the next step plainly, and everything technical — the screen's id,
    // where a report is filed, the exact context sent — under one quiet Details. Nothing a report needs is removed.
    const L = (ja, en) => (root.dataset.locale === 'ja' ? ja : en);
    // H2-fix (H2-5, Grok's H2 walk: Details printed a JSON block): Details says in plain words what a report carries and where
    // it goes. The exact data stays one more tap away, for the app's makers; nothing a report sends is hidden or removed.
    function plainSent(data, screen) {
      const ctx = data?.context || {};
      let diagnostics = data?.diagnostics;
      if (!diagnostics) { try { diagnostics = JSON.parse((data?.evidence || []).find(item => item.kind === 'action_trace')?.summary || 'null'); } catch { diagnostics = null; } }
      diagnostics = diagnostics && typeof diagnostics === 'object' ? diagnostics : {};
      const version = clip(diagnostics.app_version || options.appVersion || options.github?.version || '', 40);
      const build = validBuild(ctx.build) ? ctx.build.git_sha.slice(0, 12) : '';
      const app = build ? L(`バージョン ${version || '—'}、ビルド ${build}`, `version ${version || '—'}, build ${build}`)
        : L(`バージョン ${version || '—'}（この写しにはビルド番号がない）`, `version ${version || '—'} (this copy carries no build number)`);
      const size = diagnostics.viewport?.width && diagnostics.viewport?.height ? `${Math.round(diagnostics.viewport.width)} × ${Math.round(diagnostics.viewport.height)}${L('、', ', ')}` : '';
      const items = [
        L('あなたの言葉と、選んだ種類', 'Your words, and the kind of problem you chose'),
        `${L('どの画面か：', 'Which screen: ')}${esc(screen || ctx.surface?.replace(/^corridor\//, '') || '—')}`,
        `${L('このアプリ：', 'This app: ')}${esc(app)}`,
        `${L('画面の大きさと表示の言語：', 'Your screen’s size and the app’s language: ')}${esc(size)}${ctx.locale === 'ja' ? L('日本語', 'Japanese') : L('英語', 'English')}`,
        ...(Array.isArray(diagnostics.action_trace) && diagnostics.action_trace.length ? [L('その前に開いた画面の名前', 'The names of the screens you opened before it')] : []),
        ...(Array.isArray(diagnostics.frames) && diagnostics.frames.length ? [L('この端末で今週いちばん重かった動き（名前と時間だけ）', 'This week’s slowest moments on this device (names and times only)')] : []),
      ];
      return `<p class="br-note br-sent-head">${L('送るもの', 'What gets sent')}</p><ul class="br-sent">${items.map(item => `<li>${item}</li>`).join('')}</ul>`;
    }
    function exactContext(context, extra = '', screen = '') { return `<details class="br-details"><summary>${L('詳しく', 'Details')}</summary>${plainSent(context, screen)}${extra}<p class="br-note">${L('送られるのは、この欄とあなたの言葉、選んだ画像だけ。', 'Only these fields, your words, and the screenshots you choose are included.')}</p><button type="button" class="br-exact-toggle" data-br="exact" aria-expanded="${exactOpen}" aria-controls="br-exact">${exactOpen ? L('送るデータそのものを閉じる', 'Hide the exact data') : L('送るデータそのものを見る（直す人向け）', 'Show the exact data sent (for the app’s makers)')}</button><pre id="br-exact" ${exactOpen ? '' : 'hidden'}>${esc(JSON.stringify(context, null, 2))}</pre></details>`; }
    function render() {
      const focus = document.activeElement, focusId = body.contains(focus) ? focus.id : '', start = focus?.selectionStart, end = focus?.selectionEnd, scroll = body.scrollTop;
      const focusAction = body.contains(focus) ? focus.dataset.br : null, focusRecord = focus?.dataset.id;
      const detailsOpen = !!body.querySelector('.br-details')?.open, view = active;
      clearPreviews();
      const jaTitles = root.dataset.locale === 'ja';
      root.querySelector('#br-title').textContent = active === 'new' ? (jaTitles ? '不具合を知らせる' : 'Report a problem') : active === 'detail' ? (jaTitles ? 'あなたの報告' : 'Your report') : (jaTitles ? '送った報告' : 'My reports');
      root.querySelector('[data-br="new"]').setAttribute('aria-current', active === 'new' ? 'page' : 'false');
      root.querySelector('[data-br="list"]').setAttribute('aria-current', active !== 'new' ? 'page' : 'false');
      if (active === 'new') adoptHostBuild(capture().context.build);
      body.innerHTML = active === 'new' ? newMarkup() : active === 'detail' ? detailMarkup() : listMarkup();
      if (detailsOpen && view === active) { const details = body.querySelector('.br-details'); if (details) details.open = true; }
      protectClosingDialog();
      if (focusId || focusAction) {
        const replacement = focusId ? body.querySelector(`#${focusId}`) : [...body.querySelectorAll('[data-br]')].find(item => item.dataset.br === focusAction && item.dataset.id === focusRecord);
        if (replacement) { replacement.focus({ preventScroll: true }); if (typeof start === 'number' && replacement.setSelectionRange) replacement.setSelectionRange(start, end); }
      }
      body.scrollTop = scroll;
    }
    function newMarkup() {
      const limits = boundedLimits(config?.limits);
      const context = draft?.context?.context;
      const currentContext = capture().context;
      const scopeChanged = canonical({ surface: context?.surface, ids: context?.content_ids }) !== canonical({ surface: currentContext.surface, ids: currentContext.content_ids });
      const scope = [context?.surface?.replace(/^corridor\//, '').replaceAll('/', ' › '), ...(context?.content_ids || [])].filter(Boolean).join(' · ');
      const named = typeof options.describeScreen === 'function' ? options.describeScreen(context) : '';
      const delivery = canQueueReview() ? 'lavish' : githubMode() ? 'github' : service && !serviceUnavailable ? 'service' : 'device';
      const where = delivery === 'github' ? L('報告は、アプリを直す人が読む GitHub の公開ページに、あなたの言葉とこの画面の欄を入れて開く。そこで「Submit new issue」を押すと送られる。公開されるので、個人的なことは書かない。写しはこの端末に残る。', 'This opens GitHub with your words and this screen filled in. Tap “Submit new issue” there to send it. Issues in this repository are public, so leave out anything private. A copy stays on this device.')
        : delivery === 'service' && config?.public_reports === true ? L('送った報告は、画像と一緒に GitHub の公開ページに載る。個人的なことは書かない。写しはこの端末に残る。', 'Send report files it as a public GitHub issue, with its screenshots, so leave out anything private. A copy stays on this device.') : '';
      const details = where ? `<p class="br-note">${where}</p>` : '';
      return `${notice()}<p>${L('何が起きたか教えてください。レッスンの場所はそのまま残る。', 'Tell us what happened. Your place in the lesson stays here.')}</p><p class="br-context-summary"><strong>${L('この画面について', 'Reporting this screen')}</strong><br>${esc(named || scope)}${scopeChanged ? `<br><button type="button" data-br="context">${L('いまの画面に切り替える', 'Use the current screen for this draft')}</button>` : ''}</p>${options.clockNotice ? `<p class="br-note">${esc(typeof options.clockNotice === 'function' ? options.clockNotice() : options.clockNotice)}</p>` : ''}
        ${configError && !githubMode() ? `<p class="br-note">${esc(configError)}</p>` : ''}${recoveryMarkup(savedDrafts, 'recover-draft', 'reports')}<form id="br-form"><label class="br-field"><span>${L('何が起きた？', 'What happened?')}</span><textarea id="br-actual" name="actual" ${busy ? 'readonly' : ''} required maxlength="12000" rows="4" placeholder="${L('どの文、どのボタンで？', 'Which sentence or control was involved?')}">${esc(draft?.actual)}</textarea></label>
        <label class="br-field"><span>${L('どうなるはずだった？', 'What did you expect?')} <small>${L('なくてもよい', 'Optional')}</small></span><textarea id="br-expected" name="expected" ${busy ? 'readonly' : ''} maxlength="4000" rows="2">${esc(draft?.expected)}</textarea></label>
        <label class="br-field"><span>${L('種類', 'Category')}</span><select id="br-category" name="category" ${busy ? 'disabled' : ''}>${[['bug', '動かない', 'Something isn’t working'], ['content', '言葉・内容', 'Language or content'], ['experience', '学びかた', 'Learning experience'], ['idea', '思いつき', 'An idea']].map(([value, ja, en]) => `<option value="${value}" ${draft?.category === value ? 'selected' : ''}>${L(ja, en)}</option>`).join('')}</select></label>
        ${exactContext(draft?.context, details, named || scope)}${githubMode() && !draft?.attachments?.length ? `<p class="br-note">${L('画面の写真は、送るときに開くページで足せる。', 'You can add a picture of the screen on the page that opens when you send.')}</p>` : `<label class="br-field"><span>Add a screenshot <small>Optional</small></span><input id="br-files" type="file" accept="image/png,image/jpeg,image/webp" multiple ${attachmentBusy || busy ? 'disabled' : ''} aria-describedby="br-file-note"></label><p id="br-file-note" class="br-note">Choose an image yourself. Preview it below and remove anything private. PNG, JPEG or WebP; up to ${limits.attachment_count} images, ${Math.floor(limits.attachment_bytes / 1048576)} MB each.</p><div class="br-attachments">${(draft?.attachments || []).map(preview).join('')}</div>`}
        <p class="br-note">${delivery === 'lavish' ? 'Your words and screen context will join the Lavish feedback queue. Press Send to Agent in Lavish when ready. Screenshots remain saved here; use Lavish annotations to share images.' : delivery === 'github' ? L('送ると、仕上げのページが開く。そこで送信して届く。写しはこの端末に残る。', 'Send opens a page to finish sending your report there. A copy stays on this device.') : delivery === 'service' ? L('写しはこの端末に残る。', 'A copy stays on this device.') : 'Saving keeps the report in this browser. “Received” appears only when a connected service confirms delivery.'}</p><div class="br-actions br-foot"><button type="submit" class="br-primary" data-delivery="${delivery}" ${busy || attachmentBusy ? 'disabled' : ''}>${busy ? L('保存している…', 'Saving…') : delivery === 'lavish' ? 'Save & queue in Lavish' : delivery === 'github' ? L('送る', 'Send') : delivery === 'service' ? 'Send report' : 'Save on this device'}</button><button type="button" data-br="close">${L('レッスンに戻る', 'Return to lesson')}</button></div></form>`;
    }
    // the report setup link, pasted in My reports (a home-screen app keeps its own storage); the host page gives the words
    // and saves the link, and while a link opened in the browser waits on its Settings, it is not asked for here
    let relayNote = '';
    function relayMarkup() {
      const relay = options.relay;
      if (!relay || relay.waiting?.()) return '';
      const words = relay.words();
      return `<form id="br-relay-form" class="br-relay"><p id="br-relay-status" class="br-note">${esc(words.status)}</p><label class="br-field"><span>${esc(words.label)}</span><input id="br-relay-link" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false"></label><div class="br-actions"><button type="submit" id="br-relay-save">${esc(words.save)}</button></div><p id="br-relay-note" class="br-note" role="status">${esc(relayNote)}</p></form>`;
    }
    function listMarkup() {
      return `${notice()}<p class="br-note">${githubMode() ? L('報告はこの端末に残る。開くと送れる。', 'Your reports stay on this device. Open one to send it.') : 'Reports and guest access are saved in this browser. Clearing browser data removes that access.'}</p><div class="br-actions"><button type="button" data-br="refresh" ${busy ? 'disabled' : ''}>${busy ? 'Checking…' : 'Refresh & retry'}</button><button type="button" data-br="new">New report</button></div>${configError ? `<p class="br-note">${esc(configError)}</p>` : ''}${rows.length ? `<ul class="br-report-list">${rows.map(row => `<li><button type="button" data-br="detail" data-id="${esc(row.id)}"><span class="br-report-title">${esc(clip(row.report.user_words, 140))}${Array.from(row.report.user_words).length > 140 ? '…' : ''}</span><span class="br-status">${esc(statusLabel(row))}</span><time class="br-date" datetime="${esc(row.created_at)}">${esc(new Date(row.created_at).toLocaleDateString())}</time></button></li>`).join('')}</ul>` : '<h3>No reports yet</h3><p>A report can describe something broken, a language issue, or an idea for KAIRO.</p>'}${relayMarkup()}`;
    }
    function proposalMarkup(proposal) {
      return `<section class="br-proposal"><h3>${esc(proposal.title)}</h3><p class="br-note">Sensei proposal · ${esc(proposal.origin?.model_ref || 'Model not supplied')} · Requires operator review</p><p class="br-verbatim">${esc(proposal.problem)}</p><h4>Suggested change</h4><p class="br-verbatim">${esc(proposal.proposed_change)}</p>${proposal.claims?.length ? `<h4>Claims and evidence</h4><ul>${proposal.claims.map(claim => `<li><strong>${esc(({ user_report: 'Reported', inspection: 'Inspected', hypothesis: 'Hypothesis' })[claim.basis] || claim.basis)}:</strong> ${esc(claim.text)}<br><span class="br-note">Evidence: ${esc((claim.evidence_ids || []).join(', '))}</span></li>`).join('')}</ul>` : ''}<h4>Acceptance checks</h4><ol>${(proposal.acceptance_cases || []).map(item => `<li><strong>Given</strong> ${esc(item.given)}<br><strong>When</strong> ${esc(item.when)}<br><strong>Then</strong> ${esc(item.then)}</li>`).join('')}</ol>${proposal.unknowns?.length ? `<h4>Still uncertain</h4><ul>${proposal.unknowns.map(item => `<li>${esc(item)}</li>`).join('')}</ul>` : ''}<h4>Rollback</h4><p>${esc(proposal.rollback)}</p><p class="br-note">Source reports: ${esc((proposal.source_report_ids || []).join(', '))}</p><details><summary>Inspect complete proposal JSON</summary><pre>${esc(JSON.stringify(proposal, null, 2))}</pre></details><button type="button" data-br="export" data-id="${esc(proposal.id)}">Export this proposal JSON</button><p class="br-note">This proposal requests review. It cannot change the app or grant execution permission.</p></section>`;
    }
    function detailMarkup() {
      const row = rows.find(item => item.id === selectedId);
      if (!row) { active = 'list'; return listMarkup(); }
      const report = row.report, view = row.view, isReceived = !!view?.receipt, follow = followups[row.id]?.text || '', pending = followups[row.id]?.pending;
      const protectedAnswer = typeof options.protectAnswers === 'function' ? options.protectAnswers() : options.protectAnswers === true;
      const githubSend = !isReceived && githubMode();
      const issue = isReceived && /^https:\/\/github\.com\/[^/]+\/[^/]+\/issues\/\d+$/.test(view.issue?.url || '') ? view.issue : null;
      const withoutAi = config?.ai?.status === 'none';
      return `${notice()}<button type="button" data-br="list">Back to my reports</button><h3>${esc(statusLabel(row))}</h3><p class="br-note">${issue ? `Filed as issue #${esc(issue.number)}. <a href="${esc(issue.url)}" target="_blank" rel="noopener">Open it on GitHub</a>` : isReceived ? `Receipt ${esc(view.receipt.receipt_id)}` : row.review_queued_at ? 'Your words and screen context are queued in Lavish. Use Send to Agent there when you are ready. A copy remains saved in this browser.' : githubSend ? (row.github_opened_at ? 'GitHub was opened with this report. If you did not tap “Submit new issue” there, send it again.' : 'Not sent yet. Send it to GitHub to file it for fixing.') : 'Saved locally. You can leave this sheet; the report stays in this browser until it can be sent.'}</p>${githubSend ? `<div class="br-actions"><a class="br-primary br-link" href="${esc(issueUrl(report))}" target="_blank" rel="noopener" data-br="github" data-id="${esc(row.id)}">${row.github_opened_at ? 'Send to GitHub again' : 'Send to GitHub'}</a><button type="button" data-br="copy" data-id="${esc(row.id)}">Copy report text</button></div>` : ''}${row.delivery_error && !serviceUnavailable && !canQueueReview() ? `<p class="br-note">${esc(row.delivery_error)}</p>` : ''}<h4>Your original words</h4><p class="br-verbatim">${esc(report.user_words)}</p><h4>What you expected</h4><p class="br-verbatim">${esc(report.expected)}</p>${exactContext({ context: report.context, evidence: report.evidence.filter(item => item.kind === 'action_trace'), attachment_ids: report.attachment_ids }, '', report.context?.surface?.replace(/^corridor\//, '').replaceAll('/', ' › ') || '')}<div class="br-actions">${githubSend ? '' : `<button type="button" data-br="refresh" ${busy ? 'disabled' : ''}>${busy ? 'Checking…' : 'Refresh & retry'}</button>`}${!isReceived && canQueueReview() ? `<button type="button" data-br="queue-review" ${busy ? 'disabled' : ''}>${row.review_queued_at ? 'Queue in Lavish again' : 'Queue in Lavish'}</button>` : ''}${isReceived && !withoutAi ? `<button type="button" data-br="propose" ${busy || ['running', 'pending'].includes(view.triage?.state) && view.triage?.state !== 'pending' ? 'disabled' : ''}>Ask Sensei for a proposal</button>` : ''}</div>
        ${isReceived ? `<h3>${withoutAi ? 'Progress' : 'Sensei analysis'}</h3>${protectedAnswer ? '<p class="br-note">Your report is available. AI analysis and proposals can be read after the protected sitting ends, to keep answer support unchanged.</p>' : `<p class="br-note">${esc(triageText(view))}</p>${view.conversation?.length ? `<ol class="br-thread">${view.conversation.map(item => `<li><strong>${esc(item.actor === 'sensei' ? 'Sensei · AI interpretation' : item.actor === 'user' ? 'You' : withoutAi ? 'On GitHub' : 'Service update')}</strong><p class="br-verbatim">${esc(item.text)}</p></li>`).join('')}</ol>` : ''}${(view.proposals || []).map(proposalMarkup).join('')}`}${recoveryMarkup(savedFollowups, 'recover-followup', 'follow-ups')}${pending ? `<section class="br-pending"><h4>Awaiting confirmation</h4><p class="br-verbatim">${esc(pending.data.text)}</p><button type="button" data-br="retry-followup" ${busy ? 'disabled' : ''}>Retry pending follow-up</button><p class="br-note">This retries the same message and request ID. The text below is kept separately.</p></section>` : ''}<form id="br-follow-form"><label class="br-field"><span>Add a detail or reply</span><textarea id="br-follow" ${recovering || !followupSlots[row.id] ? 'readonly' : ''} maxlength="4000" rows="3">${esc(follow)}</textarea></label><div class="br-actions"><button type="submit" ${busy || pending || !followupSlots[row.id] ? 'disabled' : ''}>Send follow-up</button><button type="button" data-br="reopen" ${busy || pending || !followupSlots[row.id] ? 'disabled' : ''}>Still happening</button></div><p class="br-note">“Still happening” keeps this thread and adds the current screen context.</p></form>` : ''}`;
    }
    function triageText(view) {
      const triage = view.triage;
      if (triage?.reason) return `${triage.state ? `${triage.state.charAt(0).toUpperCase()}${triage.state.slice(1)}: ` : ''}${triage.reason}`;
      if (triage?.state === 'running') return 'Sensei is analyzing the received report. Refresh to see its response.';
      if (triage?.state === 'complete') return view.proposals?.length ? 'The service returned the proposal below. Your original words remain above.' : 'Analysis finished. The service has not returned a build proposal.';
      return config?.ai?.status && !['ready', 'available'].includes(config.ai.status) ? `AI service: ${config.ai.status}. No model response has been received.` : 'No model response has been received yet. Ask Sensei for a proposal when you are ready.';
    }

    function buildReport(source, reportId, createdAt = new Date().toISOString()) {
      return { schema_version: SCHEMA, id: reportId, revision: 1, created_at: createdAt, origin: { kind: 'user', actor_ref: 'pending_guest_session', model_ref: null }, context: source.context.context, evidence: [{ id: id('evidence'), kind: 'user_quote', summary: clip(source.actual.trim(), 4000), artifact_ref: null }, { id: id('evidence'), kind: 'action_trace', summary: JSON.stringify(source.context.diagnostics), artifact_ref: null }, ...source.attachments.map(item => ({ id: id('evidence'), kind: 'screenshot', summary: `User-selected screenshot: ${item.name}`, artifact_ref: `attachment:${item.id}` }))], execution_authority: 'none', kind: 'learner_report', category: source.category, user_words: clip(source.actual.trim(), 12000), expected: clip(source.expected.trim(), 4000) || 'Not specified', actual: clip(source.actual.trim(), 4000), reproduction_steps: [], attachment_ids: source.attachments.map(item => item.id) };
    }
    // preset carries the identity of a report already opened on GitHub in the
    // submit gesture, so the saved copy and the filed issue name the same report.
    async function submitReport(preset = null) {
      if (busy || attachmentBusy || !draft?.actual.trim()) return;
      busy = true; setMessage('Saving the report and selected screenshots on this device…'); render();
      let stored = false;
      try {
        if (draftCanAdoptBuild && service && new URL(service).origin === location.origin && !draft.context.context.build.git_sha) await loadConfig();
        await persistDraft();
        const submittedDraft = structuredClone(draft), submittedSlot = { ...draftSlot };
        const reportId = preset?.id || id('report'), report = buildReport(submittedDraft, reportId, preset?.created_at);
        const row = { id: reportId, idempotency_key: id('delivery'), service, created_at: report.created_at, report, view: null, delivery_error: '', ...(preset?.opened ? { github_opened_at: new Date().toISOString() } : {}) };
        const attachments = await Promise.all(submittedDraft.attachments.map(asBytes));
        await transact(['records', 'attachments', 'meta'], tx => {
          tx.objectStore('records').put(row);
          for (const item of attachments) tx.objectStore('attachments').put({ ...item, report_id: reportId });
          const store = tx.objectStore('meta'), key = slotKey('draft', submittedSlot), request = store.get(key);
          request.onsuccess = () => {
            const saved = request.result?.value;
            if (saved?.owner === documentOwner && saved.revision === submittedSlot.revision) store.delete(key);
          };
        });
        stored = true;
        draft = emptyDraft(); draftSlot = newSlot(); rememberSlot('draft', draftSlot); draftDirty = false;
        selectedId = reportId; active = 'detail';
        message = preset?.opened ? 'GitHub opened with this report filled in. Tap “Submit new issue” there to send it. A copy is saved here.'
          : preset ? 'Saved here. Tap “Send to GitHub” below to file it.'
            : 'Saved on this device. It has not been sent.';
        if (canQueueReview()) await queueReview(row);
        await refreshRows();
        announce(message);
      } catch (error) {
        // GitHub may already be open with a shortened copy that says the full text is saved
        // here; when the save failed, the full words exist only in this form, so say so
        message = preset?.opened && !stored
          ? `GitHub opened, but this report could not be saved on this device, so its full words are only in this form. Copy them before you close it. ${errorText(error)}`
          : `The report could not be saved. Your draft is still here. ${errorText(error)}`;
      }
      finally { busy = false; render(); }
      run(sync);
    }

    async function queueReview(row = rows.find(item => item.id === selectedId)) {
      if (!row || !canQueueReview()) { setMessage('Your report is saved here. Open this copy through Lavish to queue it for review.'); return; }
      const report = row.report;
      const prompt = `Bunki report — ${report.context.surface}\n\n${report.user_words}\n\nExpected: ${report.expected}\n\nScreen context: ${JSON.stringify(report.context)}`;
      try {
        await window.lavish.queuePrompt(prompt, {
          tag: 'bunki-report', text: `${report.context.surface}: ${report.user_words}`,
          queueKey: `bunki-report-${row.id}`,
          data: { reportId: row.id, category: report.category, context: report.context, expected: report.expected, note: report.user_words },
        });
        const updated = { ...row, review_queued_at: new Date().toISOString() };
        await transact(['records'], tx => tx.objectStore('records').put(updated));
        message = 'Saved here and queued in Lavish. Use Send to Agent in Lavish when you are ready.';
        await refreshRows();
      } catch { message = 'Saved on this device. The feedback could not be queued; retry here or copy your words into Lavish.'; }
      if (!busy) render();
      announce(message);
    }

    async function addFiles(files) {
      if (attachmentBusy || busy) return;
      attachmentBusy = true;
      const targetDraft = draft, targetSlot = draftSlot, selected = [...files];
      render();
      function checkLimits() {
        const limits = boundedLimits(config?.limits);
        if (targetDraft.attachments.length + selected.length > limits.attachment_count) throw new Error(`Choose at most ${limits.attachment_count} screenshots.`);
        if (selected.some(file => !['image/png', 'image/jpeg', 'image/webp'].includes(file.type))) throw new Error('Choose PNG, JPEG, or WebP images. No files were added.');
        if (selected.some(file => file.size > limits.attachment_bytes)) throw new Error(`Each screenshot must be at most ${Math.floor(limits.attachment_bytes / 1048576)} MB. No files were added.`);
        if ([...targetDraft.attachments.map(sizeOf), ...selected.map(file => file.size)].reduce((sum, size) => sum + size, 0) > limits.total_attachment_bytes) throw new Error('The screenshots exceed the combined size limit. Choose smaller images.');
      }
      try {
        checkLimits();
        for (const file of selected) {
          const bitmap = await createImageBitmap(file).catch(() => null);
          if (!bitmap || bitmap.width > 16000 || bitmap.height > 16000 || bitmap.width * bitmap.height > 40000000) { bitmap?.close(); throw new Error('A screenshot cannot be previewed safely. Choose a valid image smaller than 40 megapixels.'); }
          bitmap.close();
        }
        const bytes = await Promise.all(selected.map(file => file.arrayBuffer()));
        if (draft !== targetDraft || draftSlot !== targetSlot) throw new Error('The draft changed while checking the screenshots. No files were added; select them again in this draft.');
        checkLimits();
        targetDraft.attachments.push(...selected.map((file, i) => ({ id: id('attachment'), name: clip(file.name.replace(/[\\/]/g, '_'), 160) || 'screenshot', mime_type: file.type, bytes: bytes[i] })));
        draftDirty = true;
        await persistDraft(); message = '';
      } catch (error) { message = errorText(error); }
      finally { attachmentBusy = false; render(); }
    }
    async function updateReports() {
      if (busy) return;
      busy = true; render();
      try { const connected = await loadConfig(true); if (connected) { await sync(); await reloadRemote(); message = ''; configError = ''; } else { await refreshRows(); message = canQueueReview() ? 'Your saved reports are below. Use Send to Agent in Lavish to send queued notes.' : 'Your saved reports are below. They remain available on this device.'; } }
      catch (error) { message = errorText(error); }
      finally { busy = false; await refreshRows().catch(() => {}); if (dialog.open && active !== 'new') render(); }
    }
    async function propose() {
      if (busy) return;
      busy = true; render();
      try {
        const result = await authenticated(`/api/reports/${encodeURIComponent(selectedId)}/propose`, { method: 'POST', data: {} });
        message = result.queued ? 'Sensei analysis was requested. Its actual response will appear here when the service returns it.' : 'The service returned a response. Refreshing this report…';
        const view = await authenticated(`/api/reports/${encodeURIComponent(selectedId)}`);
        await saveView(view); await refreshRows();
        clearTimeout(pollTimer);
        pollTimer = setTimeout(() => { if (!closing && dialog.open && active === 'detail' && !body.querySelector('textarea:focus')) run(updateReports); }, 12000);
      } catch (error) { message = errorText(error); }
      finally { busy = false; render(); announce(message); }
    }
    async function followup(reopen, retryPending = false) {
      if (busy || !followupSlots[selectedId]) return;
      const reportId = selectedId, previous = followups[reportId] || { text: '', edit_revision: 0 };
      const text = clip((previous.text || '').trim(), 4000);
      if (previous.pending && !retryPending) { setMessage('Retry the pending follow-up first. Your next draft is kept separately.'); return; }
      if (retryPending && !previous.pending) return;
      if (!retryPending && !reopen && !text) { setMessage('Write a detail before sending your follow-up.'); body.querySelector('#br-follow')?.focus(); return; }
      const pending = previous.pending || { action: reopen ? 'reopen' : 'messages', draft_revision: previous.edit_revision || 0, draft_text: previous.text || '', data: { idempotency_key: id('message'), text: text || 'Still happening.', ...(reopen ? { context: capture().context } : {}) } };
      const slot = followupSlots[reportId] || (followupSlots[reportId] = newSlot());
      followups[reportId] = { ...previous, pending };
      busy = true; render();
      let durablySaved = false, receiptSaved = false, draftUpdated = false;
      const receivedMessage = pending.action === 'reopen' ? 'The report was reopened with your current screen context.' : 'Your follow-up was received.';
      try {
        // Persist the frozen request before network I/O. New input may continue
        // into a separate draft revision while this acknowledgement is pending.
        await persistSlot(`followup:${reportId}`, slot, followups[reportId]);
        durablySaved = true;
        const view = await authenticated(`/api/reports/${encodeURIComponent(reportId)}/${pending.action}`, { method: 'POST', data: pending.data });
        if (!validView(view, reportId)) throw new Error('The follow-up reply did not include the report receipt. Retry the pending follow-up.');
        await saveView(view);
        receiptSaved = true;
        const current = followups[reportId];
        if (current?.pending?.data.idempotency_key === pending.data.idempotency_key) {
          const sameDraft = (current.edit_revision || 0) === (pending.draft_revision || 0) && current.text === (pending.draft_text ?? pending.data.text);
          const next = { ...current };
          delete next.pending;
          // Clear the acknowledged request before awaiting storage: new input
          // must inherit this state, and must never be replaced by an old copy.
          followups[reportId] = { ...next, text: sameDraft ? '' : current.text };
          await persistSlot(`followup:${reportId}`, slot, followups[reportId]);
        }
        draftUpdated = true;
        await refreshRows(); message = receivedMessage;
      } catch (error) {
        if (receiptSaved) {
          // These failures concern local storage/refresh, not the acknowledged
          // network request. In particular, an IDB AbortError is not a timeout.
          const reason = clip(error?.message, 400) || 'Local report storage is unavailable.';
          message = draftUpdated
            ? `${receivedMessage} This report could not be refreshed. ${reason}`
            : `${receivedMessage} This device could not finish saving the updated draft. Keep this sheet open and copy any unsent text. ${reason}`;
        } else message = durablySaved ? `Your pending follow-up is kept on this device. Retry it with the button above; your next draft is separate. ${errorText(error)}` : `This follow-up could not be saved on this device. Keep this sheet open and copy your text. ${errorText(error)}`;
      }
      finally { busy = false; render(); announce(message); }
    }
    function exportProposal(proposalId) {
      const proposal = rows.find(row => row.id === selectedId)?.view?.proposals?.find(item => item.id === proposalId);
      if (!proposal) return;
      const url = URL.createObjectURL(new Blob([JSON.stringify(proposal, null, 2) + '\n'], { type: 'application/json' }));
      const link = document.createElement('a'); link.href = url; link.download = `bunki-${proposal.id.replace(/[^a-z0-9_-]/g, '')}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    // Clipboard writes must happen inside the tap itself (WebKit refuses them
    // after an await), so the copy action runs before the shared async handler.
    function copyReport(reportId) {
      const row = rows.find(item => item.id === reportId);
      if (!row || !navigator.clipboard?.writeText) { setMessage('Copying is not available here. Use Send to GitHub instead.'); return; }
      const { title, body } = issueParts(row.report, row.report.user_words, false);
      navigator.clipboard.writeText(`${title}\n\n${body}\n`).then(
        () => setMessage('Copied. Paste it into a GitHub issue or a chat with Claude.'),
        () => setMessage('Copying was not allowed here. Use Send to GitHub instead.'),
      );
    }
    async function markGithubOpened(reportId) {
      const row = await read('records', reportId);
      if (!row || row.github_opened_at) return;
      await transact(['records'], tx => tx.objectStore('records').put({ ...row, github_opened_at: new Date().toISOString() }));
      await refreshRows();
      if (dialog.open && active === 'detail' && selectedId === reportId) render();
    }
    root.addEventListener('click', event => {
      event.stopPropagation();
      if (closing || disposed) return;
      const copyButton = event.target.closest('[data-br="copy"]');
      if (copyButton && !copyButton.disabled) { copyReport(copyButton.dataset.id); return; }
      run(async () => {
        const button = event.target.closest('[data-br]');
        if (!button || button.disabled) return;
        const action = button.dataset.br;
        if (action === 'open' || action === 'new') { button.focus({ preventScroll: true }); return open('new'); }
        else if (action === 'context') { draft.context = capture(); scheduleDraft(); render(); }
        else if (action === 'exact') {
          exactOpen = !exactOpen;
          button.setAttribute('aria-expanded', String(exactOpen));
          button.textContent = exactOpen ? L('送るデータそのものを閉じる', 'Hide the exact data') : L('送るデータそのものを見る（直す人向け）', 'Show the exact data sent (for the app’s makers)');
          button.parentElement.querySelector('#br-exact')?.toggleAttribute('hidden', !exactOpen);
        }
        else if (action === 'queue-review') return queueReview();
        else if (action === 'reports' || action === 'list') return open('list');
        else if (action === 'close') close();
        else if (action === 'detail') {
          const reportId = button.dataset.id;
          selectedId = reportId; active = 'detail'; message = '';
          try {
            await ensureFollowup(reportId);
            const saved = await savedSlots(`followup:${reportId}`, followupSlots[reportId]);
            if (selectedId !== reportId || active !== 'detail') return;
            savedFollowups = saved;
          } catch (error) {
            if (selectedId !== reportId || active !== 'detail') return;
            message = `The saved follow-up could not be opened. ${errorText(error)}`;
          }
          render(); body.scrollTop = 0; body.querySelector('button')?.focus({ preventScroll: true });
        } else if (action === 'remove' && !busy) { draft.attachments = draft.attachments.filter(item => item.id !== button.dataset.id); scheduleDraft(); render(); body.querySelector('#br-files')?.focus(); }
        else if (action === 'refresh') return updateReports();
        else if (action === 'propose') return propose();
        else if (action === 'reopen') return followup(true);
        else if (action === 'retry-followup') return followup(false, true);
        else if (action === 'recover-draft' || action === 'recover-followup') {
          return recoverSlot(button.dataset.id, action === 'recover-draft' ? 'draft' : `followup:${selectedId}`);
        }
        else if (action === 'export') exportProposal(button.dataset.id);
        // The link itself navigates to GitHub; this only records that it was opened.
        else if (action === 'github') return markGithubOpened(button.dataset.id);
      }).catch(error => setMessage(errorText(error)));
    });
    root.addEventListener('input', event => {
      if (closing || disposed) return;
      if (busy && ['br-actual', 'br-expected'].includes(event.target.id)) return;
      if (event.target.id === 'br-actual') { draft.actual = event.target.value; scheduleDraft(); }
      else if (event.target.id === 'br-expected') { draft.expected = event.target.value; scheduleDraft(); }
      else if (event.target.id === 'br-follow' && !recovering && followupSlots[selectedId]) {
        const previous = followups[selectedId] || {};
        followups[selectedId] = { ...previous, text: event.target.value, edit_revision: (previous.edit_revision || 0) + 1 };
        const slot = followupSlots[selectedId] || (followupSlots[selectedId] = newSlot());
        persistSlot(`followup:${selectedId}`, slot, followups[selectedId]).catch(() => setMessage('This follow-up could not be saved. Keep the sheet open and copy your text.'));
      }
    });
    root.addEventListener('change', event => {
      if (closing || disposed) return;
      if (event.target.id === 'br-category' && !busy) { draft.category = event.target.value; scheduleDraft(); }
      if (event.target.id === 'br-files') { const files = [...event.target.files]; run(() => addFiles(files)); }
    });
    root.addEventListener('submit', event => {
      event.preventDefault();
      if (closing || disposed) return;
      if (event.target.id === 'br-relay-form') {
        const answer = options.relay?.save(root.querySelector('#br-relay-link')?.value || '');
        relayNote = answer?.note || '';
        const note = root.querySelector('#br-relay-note');
        if (note) note.textContent = relayNote;
        if (answer?.ok) root.querySelector('#br-relay-save')?.setAttribute('disabled', '');
        return;
      }
      if (event.target.id === 'br-form') {
        let preset = null;
        adoptHostBuild(capture().context.build);
        if (githubMode() && !busy && !attachmentBusy && draft?.actual.trim()) {
          // Open GitHub inside the tap: a browser blocks a window opened after the
          // save's await. If it is blocked anyway, the saved report keeps a link.
          preset = { id: id('report'), created_at: new Date().toISOString(), opened: false };
          const opened = window.open(issueUrl(buildReport(draft, preset.id, preset.created_at)), '_blank');
          if (opened) { try { opened.opener = null; } catch { /* Cross-origin windows may refuse this. */ } preset.opened = true; }
        }
        run(() => submitReport(preset));
      }
      if (event.target.id === 'br-follow-form') run(() => followup(false));
    });
    dialog.addEventListener('close', restoreReturn);
    dialog.addEventListener('cancel', event => { if (closing) event.preventDefault(); /* Otherwise native Escape restores the exact origin. */ });
    dialog.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      const controls = [...dialog.querySelectorAll('button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), summary, [tabindex="0"]')].filter(item => item.getClientRects().length);
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    });
    function onOnline() { if (engaged || rows.some(row => !row.view?.receipt && !row.github_opened_at)) run(() => loadConfig(true).then(sync)); }
    function onVisibility() { if (document.visibilityState === 'hidden' && draftDirty) run(persistDraft).catch(() => {}); }
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisibility);

    const ready = (async () => {
      try {
        const loaded = await loadSlot('draft', emptyDraft);
        draft = loaded.value; draftSlot = loaded.slot; draftCanAdoptBuild = !loaded.recovered;
        await refreshDrafts(); await refreshRows();
      }
      catch (error) { draft = emptyDraft(); draftSlot = newSlot(); configError = `Report storage is unavailable. ${errorText(error)}`; }
      initialized = true;
      // Ordinary lessons are network-idle. Only a prior pending outbox warrants reconnecting.
      if (rows.some(row => !row.view?.receipt && !row.github_opened_at)) run(() => loadConfig().then(sync));
    })();
    return {
      ready,
      openReport: () => run(() => open('new')),
      openReports: () => run(() => open('list')),
      close,
      retry: () => run(sync),
      update(next) {
        if (closing || disposed) return;
        // A service identity is part of a report's guest session and outbox; never silently rebind it.
        const nextService = normalizeService(next.serviceUrl === undefined ? service : next.serviceUrl);
        if (nextService !== service) { configError = 'The configured service changed. Reload this page to connect it; saved reports retain their original service identity.'; return; }
        options = { ...options, ...next };
        syncEntryLocale();
      },
      unmount() {
        if (unmountPromise) return unmountPromise;
        if (disposed) return Promise.resolve();
        const resumePolling = !!pollTimer;
        closing = true; root.inert = true; root.setAttribute('aria-busy', 'true'); protectClosingDialog();
        clearTimeout(saveTimer); clearTimeout(retryTimer); clearTimeout(pollTimer);
        unmountPromise = (async () => {
          try {
            await ready;
            // This set never contains unmount itself. Accepted operations can
            // still append writes after their awaits; settle them before flush.
            while (acceptedWork.size) await Promise.allSettled([...acceptedWork]);
            if (draftDirty) await persistDraft();
            for (const [reportId, value] of Object.entries(followups)) {
              if (followupSlots[reportId]) await persistSlot(`followup:${reportId}`, followupSlots[reportId], value);
            }
            await saveQueue;
          } catch (error) {
            // Keep the exact in-memory editor usable if durability is uncertain.
            closing = false; root.inert = false; root.removeAttribute('aria-busy'); unmountPromise = null;
            setMessage('Reports could not finish saving. Your editor is still available here; keep this page open and copy your text before leaving.');
            render();
            if (draftDirty) scheduleDraft();
            if (service && rows.some(row => !row.view?.receipt && !row.github_opened_at)) retryTimer = setTimeout(() => run(sync), 30000);
            if (resumePolling && dialog.open && active === 'detail') pollTimer = setTimeout(() => run(updateReports), 12000);
            throw error;
          }
          disposed = true; close();
          clearTimeout(saveTimer); clearTimeout(retryTimer); clearTimeout(pollTimer); clearPreviews();
          window.removeEventListener('online', onOnline); document.removeEventListener('visibilitychange', onVisibility);
          hostObserver.disconnect(); root.remove();
          (await dbPromise.catch(() => null))?.close(); instance = null;
        })();
        return unmountPromise;
      }

    };
  }
  window.BunkiReports = Object.freeze({ mount(options = {}) { if (instance) { instance.update(options); return instance; } instance = createClient(options); return instance; } });
})();
