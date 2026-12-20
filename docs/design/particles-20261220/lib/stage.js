// A sentence and the dust under it. The sentence is cut into the marked phrase, the particle and the second phrase
// (lib/design.js); their places on screen are what the force acts on (lib/dust.js).
//   var st = new BunkiStage(root, { count: 1400, palette: 'gold' });   root holds canvas.dust and .sent
//   st.show(example);          example: { parts, m }
//   st.setPalette('foam');
(function () {
  'use strict';
  var PUNCT = /^[、。？！?!,.]+/;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var GLUE = /^(?:[\u3040-\u309f]|ます|ました|ません|です|でした|ない|なかった|した|して|って|たい|いる|ている|から|まで|より|ので|のに|けど|ながら|[、。？！?!,.「」]+)$/;
  var seg = window.Intl && Intl.Segmenter ? new Intl.Segmenter('ja', { granularity: 'word' }) : null;
  function chunks(text) {
    if (!seg || text.length < 4) return [text];
    var out = [];
    Array.from(seg.segment(text)).forEach(function (x) { if (out.length && GLUE.test(x.segment)) out[out.length - 1] += x.segment; else out.push(x.segment); });
    return out;
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function Stage(root, opt) {
    opt = opt || {};
    this.root = root; this.canvas = root.querySelector('canvas.dust'); this.sent = root.querySelector('.sent');
    this.field = new window.BunkiDust.Field(this.canvas, { count: opt.count || 900, palette: opt.palette || 'gold', scale: opt.scale || 1 });
    this.ex = null; this.visible = false; this.sized = false; this.still = !!opt.still || reduce; this.src = opt.src ? root.querySelector(opt.src) : null;
    var self = this;
    root.addEventListener('pointermove', function (e) { var r = self.canvas.getBoundingClientRect(); self.field.pointer(e.clientX - r.left, e.clientY - r.top); });
    root.addEventListener('pointerdown', function (e) { var r = self.canvas.getBoundingClientRect(); self.field.pointer(e.clientX - r.left, e.clientY - r.top, true); });
    var up = function () { self.field.pointer(-1e5, -1e5, false); };
    root.addEventListener('pointerup', function () { self.field.ptr.down = false; });
    root.addEventListener('pointerleave', up); root.addEventListener('pointercancel', up);
    if (window.IntersectionObserver) {
      new IntersectionObserver(function (items) {
        self.visible = items[items.length - 1].isIntersecting;
        if (self.visible) { self.place(true); if (!self.still) self.field.start(); else self.field.still(); } else self.field.stop();
      }, { rootMargin: '80px' }).observe(root);
    } else { this.visible = true; }
    if (window.ResizeObserver) new ResizeObserver(function () { self.sized = false; self.place(true); if (self.still && self.visible) self.field.still(); }).observe(root);
  }

  Stage.prototype.setPalette = function (name) { this.field.setPalette(name); if (this.still && this.visible) this.field.still(); };

  Stage.prototype.show = function (ex) {
    this.ex = ex;
    var sent = this.sent, cell = null, i = 0;
    sent.textContent = ''; sent.style.fontSize = '';
    ex.parts.forEach(function (part) {
      var text = part.t;
      if (part.r === 't' && cell) { var m = PUNCT.exec(text); if (m) { cell.appendChild(el('span', 'pn', m[0])); text = text.slice(m[0].length); } }
      if (!text) return;
      (part.r === 't' ? chunks(text) : [text]).forEach(function (piece) {
        if (part.r !== 'p' || !cell) { cell = el('span', 'cell'); cell.style.setProperty('--i', i++); sent.appendChild(cell); }
        var s = el('span', { m: 'w mk', p: 'w pt', b: 'w sc', t: 'w' }[part.r], piece);
        s.dataset.r = part.r; cell.appendChild(s);
      });
    });
    // one line when a modest step down in size allows it; otherwise the lines are balanced by the page's own CSS
    var room = sent.clientWidth; sent.style.whiteSpace = 'nowrap'; var need = sent.scrollWidth; sent.style.whiteSpace = '';
    if (room > 0 && need > room + 1 && room / need >= 0.66) sent.style.fontSize = (parseFloat(getComputedStyle(sent).fontSize) * room / need * 0.985).toFixed(1) + 'px';
    this.place(false);
    var self = this;
    if (!reduce && sent.animate) {
      Array.prototype.forEach.call(sent.querySelectorAll('.cell'), function (c, k) {
        c.animate([{ opacity: 0, transform: 'translateY(0.32em)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 60 * k, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
      });
      var pt = sent.querySelector('.pt');
      if (pt) pt.animate([{ transform: 'scale(1.5) rotate(-6deg)', opacity: 0 }, { transform: 'scale(.94)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }], { duration: 520, delay: 180, easing: 'cubic-bezier(.3,1.4,.4,1)', fill: 'backwards' });
    }
    if (this.still && this.visible) this.field.still();
    clearTimeout(this.again);
    this.again = setTimeout(function () { self.place(true); if (self.still && self.visible) self.field.still(); }, 900);
  };

  // Read where the words are and hand that to the dust. quiet: a resize, not a new order.
  Stage.prototype.place = function (quiet) {
    if (!this.ex) return;
    if (!this.sized) { if (!this.field.resize()) return; this.sized = true; }
    var cr = this.canvas.getBoundingClientRect(), fs = parseFloat(getComputedStyle(this.sent).fontSize) || 48, half = fs * 0.52;
    var words = Array.prototype.slice.call(this.sent.querySelectorAll('.w'));
    if (!words.length) return;
    function box(list) {
      if (!list.length) return null;
      var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      list.forEach(function (e) {
        var r = e.getBoundingClientRect(), cy = (r.top + r.bottom) / 2, lines = Math.max(1, Math.round(r.height / (fs * 1.5)));
        var top = lines > 1 ? r.top + (r.height / lines) / 2 - half : cy - half, bot = lines > 1 ? r.bottom - (r.height / lines) / 2 + half : cy + half;
        x0 = Math.min(x0, r.left); x1 = Math.max(x1, r.right); y0 = Math.min(y0, top); y1 = Math.max(y1, bot);
      });
      return { x0: x0 - cr.left, y0: y0 - cr.top, x1: x1 - cr.left, y1: y1 - cr.top };
    }
    var pIx = words.findIndex(function (w) { return w.dataset.r === 'p'; });
    var G = {
      fs: fs, F: { x0: 0, y0: 0, x1: cr.width, y1: cr.height }, S: box(words),
      A: box(words.filter(function (w) { return w.dataset.r === 'm'; })) || box(words.slice(0, 1)),
      P: box(pIx >= 0 ? [words[pIx]] : words.slice(0, 1)),
      B: box(words.filter(function (w) { return w.dataset.r === 'b'; })),
      R: box(words.slice(pIx + 1)),
      keep: Array.prototype.filter.call(this.root.querySelectorAll('[data-keep]'), function (e) { return e.offsetParent !== null; }).map(function (e) { var r = e.getBoundingClientRect(); return { x0: r.left - cr.left - 6, y0: r.top - cr.top - 3, x1: r.right - cr.left + 6, y1: r.bottom - cr.top + 3 }; }),
    };
    // the letters themselves are kept clear: every word and mark of the sentence, line by line
    Array.prototype.forEach.call(this.sent.querySelectorAll('.w, .pn'), function (e) {
      Array.prototype.forEach.call(e.getClientRects(), function (r) {
        var cy = (r.top + r.bottom) / 2;
        G.keep.push({ x0: r.left - cr.left - 1, y0: cy - half - cr.top + 1, x1: r.right - cr.left + 1, y1: cy + half - cr.top - 1, soft: 1 });
      });
    });
    // how much of the sentence stands on the marked phrase's own line before it
    var lead = 0;
    words.forEach(function (w) { if (w.dataset.r === 'm') return; var r = w.getBoundingClientRect(), cy = (r.top + r.bottom) / 2 - cr.top; if (Math.abs(cy - (G.A.y0 + G.A.y1) / 2) < half && r.left - cr.left < G.A.x0) lead = Math.max(lead, G.A.x0 - (r.left - cr.left)); });
    G.lead = lead;
    if (this.src && this.src.offsetParent !== null) { var sr = this.src.getBoundingClientRect(); if (sr.width > 4) G.src = { cx: sr.left + sr.width / 2 - cr.left, cy: sr.top + sr.height / 2 - cr.top, rx: sr.width / 2, ry: sr.height / 2 }; }
    this.field.set(this.ex.m, G, quiet);
  };

  Stage.chunks = chunks;
  window.BunkiStage = Stage;
})();
