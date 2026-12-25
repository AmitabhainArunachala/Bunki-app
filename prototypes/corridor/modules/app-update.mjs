/** A newer version of the app takes over by itself, and never under the learner's hands (master plan 0.3-06).
 *
 * The offline worker (sw.js) fetches a new version while the old one is on the screen, and then waits until every
 * window of the app is closed. Nobody is told that, and on a phone it seldom happens: the old version stayed, and what
 * its address no longer holds stayed shut. So the waiting version is asked to take over when the app has just been
 * opened, or comes back to the front with nothing begun (`idle`), and the page is loaded again once. The worker itself
 * refuses while another window of the app is open. On a first visit no worker is in charge, and nothing is asked. */
const CHANNEL = 'kairo-sw/update/v1';
/** The change takes a moment. But the browser lets the old worker finish what it is fetching first (a first visit's
 * fonts, say), so the page waits this long under its cover, gives itself back, and changes when the time comes. */
const COVER_MS = 4000;
/** and this long when the learner asked for the new version */
const PRESSED_MS = 15_000;
/** an app that stays open asks for a newer version when it comes back to the front, this far apart */
const LOOK_MS = 60 * 60 * 1000;
/** two changes this close together are no two versions but a fault: never load the page in a circle */
const AGAIN_MS = 60_000;
const CHANGED = 'bunki-app-changed-at';

/** `cover()` hides the page while it changes and returns what uncovers it; `go(address)` loads the page again;
 * `store()` is the window's own storage, which may be refused. */
export function followUpdates({ workers, page, store, idle, cover, go, now = Date.now, wait = setTimeout }) {
  let looked = now();
  let changing = null;
  let address = null;
  let uncover = null;
  const covered = () => (uncover ??= cover());
  const registration = async () =>
    workers?.controller ? ((await workers.getRegistration().catch(() => null)) ?? null) : null;

  let gone = false;
  const again = () => {
    if (gone) return;
    gone = true;
    try { store().setItem(CHANGED, String(now())); } catch { /* no notes on this device: then it never asks by itself */ }
    covered();
    go(address);
  };
  // the new version is in charge, whoever asked for it and however late: this page goes along, but not out of a card
  const follow = () => {
    if (changing || idle()) return again();
    page.addEventListener('visibilitychange', follow, { once: true });
  };
  let served = !!workers?.controller;
  workers?.addEventListener('controllerchange', () => {
    if (served) follow();
    served = true;
  });

  const ask = (worker, ms) =>
    new Promise((resolve) => {
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = (event) => resolve(event.data);
      worker.postMessage({ type: CHANNEL, action: 'ACTIVATE_UPDATE' }, [port2]);
      wait(() => resolve(null), ms);
    });

  async function takeOver(to) {
    const waiting = (await registration())?.waiting;
    if (!waiting) return 'none';
    covered();
    address = to;
    const said = await ask(waiting, to ? PRESSED_MS : COVER_MS);
    if (said?.activated || gone) {
      again();
      return 'changed';
    }
    address = null;
    uncover();
    uncover = null;
    return said?.reason || 'later';
  }
  /** Change to the version that waits, and open `to` in it: 'changed', 'none', 'later', or why not
   * ('other-clients-open' …). */
  const change = (to = null) =>
    (changing ??= takeOver(to).finally(() => {
      changing = null;
    }));

  const justChanged = () => {
    try {
      const at = Number(store().getItem(CHANGED));
      store().setItem(CHANGED, String(at));
      return now() - at < AGAIN_MS;
    } catch {
      return true;
    }
  };
  if (!justChanged()) void change();

  page.addEventListener('visibilitychange', async () => {
    if (page.visibilityState !== 'visible') return;
    if (idle() && !justChanged() && (await change()) !== 'none') return;
    if (now() - looked < LOOK_MS) return;
    looked = now();
    void (await registration())?.update().catch(() => {});
  });

  return {
    change,
    /** Fetch the newest version now; true when one is here and waits. */
    async arrived() {
      const own = await registration();
      if (!own) return false;
      if (!own.waiting) await own.update().catch(() => {});
      const coming = own.installing;
      if (coming)
        await new Promise((resolve) => {
          coming.addEventListener('statechange', () => coming.state !== 'installing' && resolve());
          if (coming.state !== 'installing') resolve();
        });
      return !!own.waiting;
    },
  };
}
