/** Install before the first navigation. Observe the visible hub sprites on
 * Drift's current #fx frame without asking the app to reveal a target. */
export function installPaintedHubProbe() {
  const { window, performance } = globalThis;
  const hubs = [];
  window.__paintedDriftHubs = hubs;
  const symbols = new WeakMap(), proto = window.CanvasRenderingContext2D.prototype;
  const { fillText, drawImage, clearRect } = proto;
  // drawWorld retires all previous hits, even if a word has only just covered a hub.
  proto.clearRect = function (...args) {
    const result = clearRect.apply(this, args);
    if (this.canvas.id === 'fx') hubs.length = 0;
    return result;
  };
  proto.fillText = function (text, ...args) {
    if (this.canvas.width === 96 && this.canvas.height === 96) symbols.set(this.canvas, String(text));
    return fillText.call(this, text, ...args);
  };
  proto.drawImage = function (...args) {
    const result = drawImage.apply(this, args);
    const [sprite, left, top, width, height] = args;
    if (this.canvas.id === 'fx' && this.globalAlpha >= 0.04 && args.length === 5 &&
        sprite instanceof window.HTMLCanvasElement && sprite.width === 96 && sprite.height === 96 && symbols.has(sprite)) {
      // drawWorld paints from (x - .57 * size, y - .5 * size) at 1.14 * size.
      // Record the sprite centre and the slightly higher hit centre used by hubAt.
      hubs.push({ label: symbols.get(sprite), alpha: this.globalAlpha, at: performance.now(),
        x: left + width / 2, y: top + height / 2, hubY: top + height * 0.5 / 1.14 });
    }
    return result;
  };
}
