import { idbRows, sharedEngine, standIns, startApp } from '../index';

/** The browser's entry. The build bundles this file; nothing else touches `window`. */
const WAY = 'bunki-whole-way';

const app = startApp({
  document,
  address: location.hash,
  ports: {
    ...standIns(),
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    online: () => navigator.onLine,
    rows: idbRows(indexedDB),
    keep: {
      read: () => localStorage.getItem(WAY),
      write: (text) => localStorage.setItem(WAY, text),
    },
    save(name, text) {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([text], { type: 'application/x-ndjson' }));
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
      return Promise.resolve();
    },
  },
  // its own file beside this one: the first line doesn't wait for it
  engine: sharedEngine(new URL('./engine.js', import.meta.url).href),
  onAddress: (address) => {
    if (location.hash !== address) history.replaceState(null, '', address);
  },
});

addEventListener('hashchange', () => void app.visit(location.hash));

if ('serviceWorker' in navigator) void navigator.serviceWorker.register('./sw.js').catch(() => {});
