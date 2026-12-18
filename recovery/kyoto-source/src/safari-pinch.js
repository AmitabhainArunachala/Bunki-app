/** One road for every pinch. Chrome and Firefox send a trackpad's pinch as a wheel step with Control held; Safari sends its
 * own gesture events and no wheel step. Here Safari's are turned into the same wheel steps, at the pointer, on the thing
 * under it, so the sky, a family and a kanji's own world each hear one pinch and need no second set of rules.
 * Fingers on glass send gesture events too, beside their touches; those have their own road and are left alone. */
export function hearSafariPinch(stage, { signal }) {
  let last = 1;
  let fingers = 0;
  const count = (e) => { fingers = e.touches.length; };
  for (const type of ['touchstart', 'touchend', 'touchcancel']) stage.addEventListener(type, count, { capture: true, passive: true, signal });
  const take = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };   // (Safari would zoom the whole page)
  stage.addEventListener('gesturestart', (e) => { take(e); last = 1; }, { capture: true, passive: false, signal });
  stage.addEventListener('gestureend', take, { capture: true, passive: false, signal });
  stage.addEventListener('gesturechange', (e) => {
    take(e);
    if (fingers > 0 || !(e.scale > 0)) return;
    const ratio = e.scale / last;
    last = e.scale;
    if (ratio === 1) return;
    // Chrome's own measure: a pinch that makes things e times larger is 100 units of wheel, going in is negative.
    e.target.dispatchEvent(new WheelEvent('wheel', {
      deltaY: -100 * Math.log(ratio), deltaMode: 0, ctrlKey: true,
      clientX: e.clientX, clientY: e.clientY, bubbles: true, cancelable: true, composed: true,
    }));
  }, { capture: true, passive: false, signal });
}
