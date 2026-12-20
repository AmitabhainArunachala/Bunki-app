// Dust that obeys a particle. One canvas of flecks (gold leaf on konshi, foam on an indigo block, ink on washi) and
// one force per motion name: each force says where every fleck should be at this moment, given where the marked
// phrase (A), the particle (P), the second phrase (B), the rest (R) and the whole sentence (S) sit on the stage.
// Flecks follow their place, so a change of example or particle is the same dust finding a new order.
//
//   var field = new BunkiDust.Field(canvas, { count: 1400, palette: 'gold' });
//   field.set('land', { F, A, P, B, R, S, fs });   // rects in canvas pixels: {x0,y0,x1,y1}; fs = sentence font size
//   field.start(); field.stop(); field.still();    // still(): one settled frame, for reduced motion
(function () {
  'use strict';
  var TAU = Math.PI * 2;
  var mix = function (a, b, t) { return a + (b - a) * t; };
  var clamp = function (x, a, b) { return x < a ? a : x > b ? b : x; };
  var smooth = function (t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  var env = function (s, a, b) { return s < a ? s / a : s > b ? Math.max(0, (1 - s) / (1 - b)) : 1; };
  function qb(o, x0, y0, x1, y1, x2, y2, t) { var m = 1 - t; o.x = m * m * x0 + 2 * m * t * x1 + t * t * x2; o.y = m * m * y0 + 2 * m * t * y1 + t * t * y2; }
  function ring(o, r, px, py, ang) { o.x = r.cx + Math.cos(ang) * (r.w / 2 + px); o.y = r.cy + Math.sin(ang) * (r.h / 2 + py); }
  function circ(o, cx, cy, rad, ang) { o.x = cx + Math.cos(ang) * rad; o.y = cy + Math.sin(ang) * rad; }
  function perim(o, x0, y0, w, h, u) {
    var L = 2 * (w + h), d = (((u % 1) + 1) % 1) * L;
    if (d < w) { o.x = x0 + d; o.y = y0; } else if (d < w + h) { o.x = x0 + w; o.y = y0 + d - w; }
    else if (d < 2 * w + h) { o.x = x0 + w - (d - w - h); o.y = y0 + h; } else { o.x = x0; o.y = y0 + h - (d - 2 * w - h); }
  }
  // Where an incoming stream starts: the left edge, or the top when the marked phrase already sits at the left.
  function source(f, G, o) {
    var F = G.F, A = G.A, src = G.src;
    if (src) { var an = f.v * TAU, rr = Math.sqrt(f.w) * 0.62; o.x = src.cx + Math.cos(an) * src.rx * rr; o.y = src.cy + Math.sin(an) * src.ry * rr; return; }
    if (A.x0 - F.x0 > F.w * 0.22) { o.x = F.x0 - 12 + f.w * F.w * 0.14; o.y = A.cy + (f.v - 0.5) * F.h * 0.9; }
    else { o.x = F.x0 + f.v * F.w * 0.8; o.y = F.y0 - 12 + f.w * F.h * 0.1; }
  }

  var shapes = {};
  function def(name, cfg, fn) { cfg.fn = fn; shapes[name] = cfg; }
  var tmp = { x: 0, y: 0, a: 0, c: 0 };

  // ------------------------------------------------------------------------------------------ streams that arrive
  function landFn(aim) {
    return function (f, t, G, o) {
      var A = G.A, K = G.k;
      if (aim) {
        // a purpose is sighted, not reached: brackets above and below the phrase and the two marks of a sight.
        // Nothing closes round it, so nothing is drawn across the words on either side.
        var up = (f.k % 2 ? 1 : -1) * Math.PI / 2, sway = Math.sin(t * 0.6 + f.p1) * 0.04;
        if (f.q < 0.2) { ring(o, A, 16 * K, 14 * K, up + (f.u - 0.5) * 1.5 + sway); o.a = 0.95; return; }
        if (f.q < 0.31) { ring(o, A, 34 * K, 27 * K, up + (f.u - 0.5) * 1.5 - sway); o.a = 0.6; return; }
        if (f.q < 0.43) { var far = (20 + f.v * 40) * K; ring(o, A, far, far * 0.72 + 6 * K, up); o.a = 0.92; return; }
      } else if (f.q < 0.2) { ring(o, A, 16 * K, 10 * K, f.u * TAU + t * 0.3); o.a = 0.95; return; }
      else if (f.q < 0.46) {
        // what lands stays: a heap under the phrase
        var g = (f.u + f.v + f.w) / 1.5 - 1;
        o.x = A.cx + g * A.w * 0.62; o.y = A.y1 + 27 * K - (f.p1 / TAU) * 21 * K * Math.exp(-g * g * 3.2); o.a = 0.9; return;
      }
      source(f, G, tmp);
      var sx = tmp.x, sy = tmp.y, e = Math.pow(f.s, 1.3), ang, ex, ey;
      if (aim) { var hx = G.src ? G.src.cx : sx, hy = G.src ? G.src.cy : A.cy; sx = mix(hx, sx, 0.3); sy = mix(hy, sy, 0.3); }
      if (G.lead > G.fs * 0.6 && sx < A.x0 - G.lead * 0.4) {
        // other words stand between the source and the marked phrase: the stream goes over them and comes down on it
        ang = (aim ? -1.72 : -1.92) + (f.u - 0.5) * (aim ? 0.4 : 1.1); ex = A.cx + Math.cos(ang) * (A.w / 2 + 16 * K); ey = A.cy + Math.sin(ang) * (A.h / 2 + (aim ? 14 : 10) * K);
        qb(o, sx, sy, mix(sx, ex, 0.7), A.y0 - 1.15 * G.fs - Math.max(0, sy - A.cy) * 0.8, ex, ey, e); o.a = env(f.s, 0.1, 0.93) * 0.9; return;
      }
      ang = Math.atan2(sy - A.cy, sx - A.cx) + (f.v - 0.5) * (aim ? 0.3 : 1.1);
      ex = A.cx + Math.cos(ang) * (A.w / 2 + 16 * K); ey = A.cy + Math.sin(ang) * (A.h / 2 + 10 * K);
      qb(o, sx, sy, mix(sx, ex, 0.62), mix(sy, ey, 0.92), ex, ey, e); o.a = env(f.s, 0.1, 0.93) * 0.9;
    };
  }
  def('land', { flow: 1, rate: 0.2, follow: 10 }, landFn(false));
  def('aim', { flow: 1, rate: 0.2, follow: 10 }, landFn(true));

  // from one phrase over to another: pass (B to A), then (A to B), send (B to A, passing on)
  function arcFn(rev, lands) {
    return function (f, t, G, o) {
      var A = rev ? G.B : G.A, B = rev ? G.A : G.B, K = G.k;
      if (f.q < 0.22) { ring(o, A, 15 * K, 10 * K, f.u * TAU + t * 0.3); o.a = lands ? 0.95 : 0.5; return; }
      if (f.q < 0.34) { ring(o, B, 12 * K, 8 * K, f.u * TAU - t * 0.25); o.a = 0.55; return; }
      var top = Math.min(A.y0, B.y0) - (64 + f.v * 44) * K, jx = (f.w - 0.5) * 16 * K;
      qb(o, B.cx + jx, B.y0 - 6 * K, (A.cx + B.cx) / 2, top, A.cx + jx * 0.4, A.y0 - 10 * K, smooth(f.s)); o.a = env(f.s, 0.1, 0.9) * 0.9;
    };
  }
  def('pass', { flow: 1, rate: 0.26, follow: 10 }, arcFn(false, true));
  def('then', { flow: 1, rate: 0.26, follow: 10 }, arcFn(true, true));
  def('send', { flow: 1, rate: 0.26, follow: 10 }, arcFn(false, false));

  // the tool is the channel: in under the marked phrase, out to the thing it works on
  def('through', { flow: 1, rate: 0.2, follow: 10 }, function (f, t, G, o) {
    var A = G.A, B = G.B, K = G.k, y = A.y1 + 7 * K;
    if (f.q < 0.2) { ring(o, B, 14 * K, 9 * K, f.u * TAU + t * 0.3); o.a = 0.9; return; }
    if (f.s < 0.5) { source(f, G, tmp); qb(o, tmp.x, tmp.y, A.x0 - 46 * K, y, A.x1 + 4 * K, y + (f.v - 0.5) * 4 * K, Math.pow(f.s * 2, 1.15)); }
    else qb(o, A.x1 + 4 * K, y, (A.x1 + B.cx) / 2, y + (38 + f.v * 16) * K, B.cx, B.y1 + 9 * K, smooth((f.s - 0.5) * 2));
    o.a = env(f.s, 0.08, 0.93) * 0.9;
  });

  // a heading: lines gather toward it and go on past
  def('head', { flow: 1, rate: 0.16, follow: 10 }, function (f, t, G, o) {
    var A = G.A, F = G.F, K = G.k, x = mix(F.x0 - 20, F.x1 + 20, f.s), y0 = A.cy + (f.v - 0.5) * F.h * 0.8;
    o.x = x; o.y = mix(y0, A.cy + (f.v - 0.5) * 64 * K, smooth((x - F.x0) / Math.max(60, A.cx - F.x0))); o.a = env(f.s, 0.08, 0.9) * 0.85;
  });

  // a start: everything leaves this point
  def('from', { flow: 1, rate: 0.22, follow: 10 }, function (f, t, G, o) {
    var A = G.A, K = G.k;
    if (f.q < 0.14) { ring(o, A, 10 * K, 7 * K, f.u * TAU + t * 0.4); o.a = 0.95; return; }
    var ang = (f.v - 0.5) * 3.5, d = Math.pow(f.s, 0.85) * G.F.w * 0.5;
    ring(o, A, 10 * K, 7 * K, ang); o.x += Math.cos(ang) * d; o.y += Math.sin(ang) * d; o.a = env(f.s, 0.04, 0.3) * (1 - f.s * 0.62);
  });
  def('leave', { flow: 1, rate: 0.24, follow: 10 }, function (f, t, G, o) {
    var A = G.A, K = G.k;
    if (f.q < 0.3) { ring(o, A, 13 * K, 9 * K, f.u * TAU + t * 0.3); o.a = 0.85; return; }
    var j = (f.v - 0.5) * 18 * K;
    qb(o, A.x1 + 6 * K, A.y0 + j * 0.3, A.x1 + 110 * K, A.y0 - 24 * K + j, A.x1 + 250 * K + j, A.y0 - 170 * K, Math.pow(f.s, 0.9)); o.a = env(f.s, 0.05, 0.55) * 0.9;
  });
  // the way taken: a band running straight through the place
  def('ribbon', { flow: 1, rate: 0.17, follow: 10 }, function (f, t, G, o) {
    var A = G.A, F = G.F, K = G.k, x = mix(F.x0 - 20, F.x1 + 20, f.s);
    o.x = x; o.y = A.cy + (f.v - 0.5) * A.h * 1.5 + Math.sin(x * 0.011 + t * 0.6) * 10 * K; o.a = env(f.s, 0.08, 0.9) * (0.45 + 0.5 * Math.exp(-Math.pow((x - A.cx) / (A.w + 80 * K), 2)));
  });
  // a limit: the stream runs up to a wall and stops
  def('until', { flow: 1, rate: 0.2, follow: 10 }, function (f, t, G, o) {
    var A = G.A, K = G.k, wx = A.x1 + 16 * K, H = 150 * K;
    if (f.q < 0.24) { o.x = wx + (f.w - 0.5) * 2.5; o.y = A.cy + (f.u - 0.5) * H; o.a = 0.95; return; }
    source(f, G, tmp);
    var e = Math.pow(f.s, 0.9); o.x = mix(tmp.x, wx - 4 * K, e); o.y = mix(tmp.y, A.cy + (f.v - 0.5) * H * 0.9, smooth(e * 1.3)); o.a = env(f.s, 0.1, 0.97) * 0.85;
  });

  // ------------------------------------------------------------------------------------------------ holds and ties
  def('take', { flow: 1, rate: 0.3, follow: 10 }, function (f, t, G, o) {
    var A = G.A, B = G.B, K = G.k;
    if (f.q < 0.55) { ring(o, A, 13 * K, 9 * K, f.u * TAU + t * 0.9); o.a = 0.9; return; }
    qb(o, B.cx, B.y1 + 8 * K, (A.cx + B.cx) / 2, Math.max(A.y1, B.y1) + (46 + f.v * 18) * K, A.cx, A.y1 + 10 * K, smooth(f.s)); o.a = env(f.s, 0.1, 0.9) * 0.85;
  });
  // two bound in one loop that crosses at the particle
  def('bind', { rate: 0.1, follow: 4 }, function (f, t, G, o) {
    var A = G.A, B = G.B, P = G.P, K = G.k, th = TAU * (f.u + t * 0.05), c = Math.cos(th);
    var reach = c > 0 ? B.x1 + 16 * K - P.cx : P.cx - A.x0 + 16 * K;
    o.x = P.cx + c * reach; o.y = P.cy + Math.sin(2 * th) * (P.h * 0.5 + 16 * K) + (f.v - 0.5) * 4 * K; o.a = 0.92;
  });
  def('quote', { flow: 1, rate: 0.2, follow: 6 }, function (f, t, G, o) {
    var A = G.A, R = G.R, K = G.k, L = 24 * K, pad = 10 * K;
    if (f.q < 0.4) { if (f.u < 0.5) { o.x = A.x0 - pad + f.u * 2 * L; o.y = A.y0 - pad; } else { o.x = A.x0 - pad; o.y = A.y0 - pad + (f.u - 0.5) * 2 * L; } o.a = 0.95; return; }
    if (f.q < 0.8) { if (f.u < 0.5) { o.x = A.x1 + pad - f.u * 2 * L; o.y = A.y1 + pad; } else { o.x = A.x1 + pad; o.y = A.y1 + pad - (f.u - 0.5) * 2 * L; } o.a = 0.95; return; }
    qb(o, A.cx, A.y0 - pad, (A.cx + R.cx) / 2, A.y0 - 64 * K, R.cx, R.y0 - 8 * K, f.s); o.a = env(f.s, 0.1, 0.9) * 0.6;
  });
  def('also', { flow: 1, rate: 0.25, follow: 6 }, function (f, t, G, o) {
    var A = G.A, K = G.k, dy = A.h * 0.85 + 22 * K;
    if (f.q < 0.4) { ring(o, A, 15 * K, 10 * K, f.u * TAU + t * 0.35); o.a = 0.95; return; }
    if (f.q < 0.86) {
      var i = f.q < 0.66 ? 1 : 2, sc = i === 1 ? 0.82 : 0.66, ang = f.u * TAU - t * 0.3;
      o.x = A.cx - 40 * K * i + Math.cos(ang) * (A.w / 2 + 15 * K) * sc; o.y = A.cy + dy * i + Math.sin(ang) * (A.h / 2 + 10 * K) * sc; o.a = i === 1 ? 0.62 : 0.36; return;
    }
    qb(o, A.cx - 40 * K, A.cy + dy - A.h * 0.5, A.cx - 70 * K, A.cy + dy * 0.3, A.x0 - 16 * K, A.cy, smooth(f.s)); o.a = env(f.s, 0.1, 0.9) * 0.8;
  });
  def('none', { flow: 1, rate: 0.22, follow: 8 }, function (f, t, G, o) {
    var A = G.A, K = G.k;
    if (f.q < 0.3) { ring(o, A, 18 * K, 12 * K, Math.floor(f.u * 30) / 30 * TAU + t * 0.1); o.a = 0.8; return; }
    var ang = f.v * TAU, d = Math.pow(f.s, 0.7) * 240 * K;
    ring(o, A, 18 * K, 12 * K, ang); o.x += Math.cos(ang) * d; o.y += Math.sin(ang) * d; o.a = Math.pow(1 - f.s, 2) * 0.8;
  });
  def('tie', { flow: 1, rate: 0.28, follow: 10 }, function (f, t, G, o) {
    var A = G.A, B = G.B, P = G.P, K = G.k;
    if (f.q < 0.22) { ring(o, A, 14 * K, 10 * K, f.u * TAU + t * 0.3); o.a = 0.95; return; }
    if (f.q < 0.44) { ring(o, B, 14 * K, 10 * K, f.u * TAU - t * 0.3); o.a = 0.95; return; }
    qb(o, A.cx, A.y1 + 10 * K, P.cx, P.y1 + (50 + f.v * 12) * K, B.cx, B.y1 + 10 * K, f.s); o.a = env(f.s, 0.06, 0.94) * 0.9;
  });
  def('wrap', { rate: 0.1, follow: 4 }, function (f, t, G, o) {
    var A = G.A, P = G.P, K = G.k, pad = 11 * K, x0 = Math.min(A.x0, P.x0) - pad, x1 = Math.max(A.x1, P.x1) + pad;
    perim(o, x0, A.y0 - pad, x1 - x0, A.h + 2 * pad, f.u + t * 0.045); o.y += (f.v - 0.5) * 3; o.a = 0.92;
  });
  // a question rises: the mark is drawn from its dot upward
  def('ask', { flow: 1, rate: 0.3, follow: 10 }, function (f, t, G, o) {
    var P = G.P, A = G.A, K = G.k, r = 19 * K, cx = P.cx + 20 * K, cy = P.y0 - 56 * K;
    if (f.q < 0.12) { circ(o, cx, cy + r + 24 * K, 3.5 * K, f.u * TAU); o.a = 1; return; }
    if (f.q < 0.26) { ring(o, A, 12 * K, 8 * K, f.u * TAU + t * 0.2); o.a = 0.45; return; }
    var s = f.s, j = (f.v - 0.5) * 4 * K;
    if (s < 0.22) { o.x = cx + j; o.y = mix(cy + r + 14 * K, cy + r * 0.2, s / 0.22); }
    else { var ph = mix(1.35, -3.0, (s - 0.22) / 0.78); o.x = cx + Math.cos(ph) * r + j; o.y = cy - r * 0.78 + Math.sin(ph) * r + j; }
    o.a = env(s, 0.06, 0.9) * 0.95;
  });
  def('fork', { flow: 1, rate: 0.3, follow: 10 }, function (f, t, G, o) {
    var P = G.P, K = G.k, left = f.k % 2 === 0, T = left ? G.A : G.B, lit = (Math.sin(t * 1.3) > 0) === left ? 1 : 0.32;
    if (f.q < 0.3) { ring(o, T, 13 * K, 9 * K, f.u * TAU + t * 0.3 * (left ? 1 : -1)); o.a = 0.9 * lit; return; }
    qb(o, P.cx, P.y0 - 4 * K, (P.cx + T.cx) / 2, P.y0 - (56 + f.v * 14) * K, T.cx, T.y0 - 9 * K, smooth(f.s)); o.a = env(f.s, 0.1, 0.9) * lit;
  });
  // out to the listener and back
  def('share', { rate: 0.16, follow: 8 }, function (f, t, G, o) {
    var A = G.A, P = G.P, L = G.L, K = G.k;
    if (f.q < 0.2) { ring(o, A, 14 * K, 9 * K, f.u * TAU + t * 0.2); o.a = 0.55; return; }
    if (f.q < 0.4) { circ(o, L.cx, L.cy, (20 + 5 * Math.sin(t * 1.2)) * K, f.u * TAU - t * 0.3); o.a = 0.9; return; }
    qb(o, P.cx, P.y0 - 6 * K, (P.cx + L.cx) / 2, Math.min(P.y0, L.cy) - (56 + f.v * 30) * K, L.cx, L.cy - 22 * K, 0.5 - 0.5 * Math.cos(TAU * f.s)); o.a = 0.85;
  });
  // told: wave fronts leave the speaker and do not come back
  def('tell', { flow: 1, rate: 0.16, follow: 9 }, function (f, t, G, o) {
    var P = G.P, A = G.A, K = G.k;
    if (f.q < 0.14) { ring(o, A, 12 * K, 8 * K, f.u * TAU + t * 0.2); o.a = 0.5; return; }
    var s = ((f.k % 5) / 5 + t * 0.16) % 1, rad = (26 + s * 300) * K, ang = (f.v - 0.5) * 1.5 - 0.25;
    o.x = P.x1 + 2 * K + Math.cos(ang) * rad; o.y = P.cy + Math.sin(ang) * rad * 0.9; o.a = env(s, 0.06, 0.5) * (1 - s * 0.55);
  });
  // a condition: everything narrows to a gate under the particle, then opens on the result
  def('gate', { flow: 1, rate: 0.2, follow: 10 }, function (f, t, G, o) {
    var A = G.A, B = G.B, P = G.P, K = G.k, gx = P.cx, gy = P.y1 + 10 * K;
    if (f.q < 0.16) { o.x = (f.k % 2 ? P.x0 + 2 : P.x1 - 2) + (f.w - 0.5) * 2.5; o.y = P.y1 + (2 + f.u * 22) * K; o.a = 0.95; return; }
    if (f.q < 0.3) { ring(o, B, 13 * K, 9 * K, f.u * TAU + t * 0.3); o.a = 0.9; return; }
    if (f.s < 0.5) { var e = f.s * 2; o.x = mix(A.x0 - (80 + f.w * 70) * K, gx, Math.pow(e, 1.1)); o.y = mix(gy + (f.v - 0.5) * 170 * K, gy + (f.v - 0.5) * 4 * K, smooth(e)); }
    else qb(o, gx, gy, (gx + B.cx) / 2, gy + (30 + f.v * 22) * K, B.cx, B.y1 + 9 * K, smooth((f.s - 0.5) * 2));
    o.a = env(f.s, 0.08, 0.93) * 0.88;
  });
  // named ones, and more trailing off
  def('etc', { rate: 0.1, follow: 4 }, function (f, t, G, o) {
    var A = G.A, B = G.B, K = G.k;
    if (f.q < 0.3) { ring(o, A, 13 * K, 9 * K, f.u * TAU + t * 0.3); o.a = 0.95; return; }
    if (f.q < 0.6) { ring(o, B, 13 * K, 9 * K, f.u * TAU - t * 0.3); o.a = 0.95; return; }
    var i = 1 + Math.min(2, Math.floor((f.q - 0.6) / 0.4 * 3));
    circ(o, B.cx + 56 * K * i, B.y1 + (22 + 9 * i) * K + Math.sin(t * 0.9 + i) * 3 * K, (16 - 3.4 * i) * K, Math.floor(f.u * (16 - 3 * i)) / (16 - 3 * i) * TAU + t * 0.2); o.a = 0.78 - 0.2 * i;
  });
  // one point laid down, then another under it, and room for a third
  def('stack', { flow: 1, rate: 0.22, follow: 8 }, function (f, t, G, o) {
    var A = G.A, B = G.B, S = G.S, K = G.k, i = f.q < 0.4 ? 0 : f.q < 0.8 ? 1 : 2;
    var x0 = i === 0 ? A.x0 : i === 1 ? B.x0 : B.x0 + B.w * 0.3, len = i === 0 ? A.w + G.P.w : i === 1 ? B.w : B.w * 0.8;
    o.x = x0 + len * f.u - (1 - smooth(Math.min(1, f.s * 1.8))) * 60 * K; o.y = S.y1 + (14 + i * 13) * K + (f.v - 0.5) * 4 * K; o.a = (i === 2 ? 0.4 : 0.92) * env(f.s, 0.08, 0.93);
  });
  // two runs from one line: the one measured, and the yardstick
  def('than', { flow: 1, rate: 0.3, follow: 10 }, function (f, t, G, o) {
    var A = G.A, S = G.S, K = G.k, long = f.q < 0.6;
    if (f.q > 0.9) { ring(o, A, 12 * K, 8 * K, f.u * TAU + t * 0.3); o.a = 0.7; return; }
    o.x = S.x0 + (long ? S.w * 1.05 : S.w * 0.5) * f.s; o.y = S.y1 + (long ? 16 : 32) * K + (f.v - 0.5) * 4 * K; o.a = env(f.s, 0.06, 0.9) * (long ? 0.95 : 0.6);
  });
  // being somewhere: nothing travels, the place holds it
  def('rest', { flow: 1, rate: 0.1, follow: 3 }, function (f, t, G, o) {
    var A = G.A, K = G.k;
    if (f.q < 0.72) {
      var r = Math.sqrt(f.u), ang = f.v * TAU + t * 0.05 * (f.k % 2 ? 1 : -1);
      o.x = A.cx + Math.cos(ang) * r * (A.w * 0.5 + 46 * K); o.y = A.y1 + 12 * K + Math.sin(ang) * r * 13 * K + Math.sin(t * 0.7 + f.w * TAU) * 1.5; o.a = 0.92 - r * 0.35; return;
    }
    var s = (f.u + t * 0.03) % 1;
    o.x = A.cx + (f.v - 0.5) * (A.w + 60 * K) + Math.sin(t * 0.5 + f.w * 9) * 6 * K; o.y = A.y0 - s * 90 * K; o.a = env(s, 0.2, 0.6) * 0.5;
  });

  // ------------------------------------------------------------------------------------------------------- a time
  // An axis under the sentence, a needle from the marked phrase down to it, and what the particle does with the moment.
  function timeFn(mode) {
    var window_ = mode === 'span' || mode === 'limit' || mode === 'untilTime' || mode === 'deadline';
    return function (f, t, G, o) {
      var A = G.A, S = G.S, F = G.F, K = G.k, y = S.y1 + 26 * K, x0 = Math.max(F.x0 + 14, S.x0 - 150 * K), x1 = Math.min(F.x1 - 14, S.x1 + 190 * K), top = S.y1 - A.y1 > G.fs * 0.8 ? S.y1 + 4 * K : A.y1 + 3 * K;
      var pin = window_ ? A.x1 + 6 * K : A.cx, v = f.v - 0.5;
      if (f.q < 0.34) {
        if (f.k % 9 === 0) { o.x = x0 + Math.round(f.u * 14) / 14 * (x1 - x0); o.y = y + v * 12 * K; o.a = 0.6; return; }
        o.x = x0 + ((f.u + t * 0.012) % 1) * (x1 - x0); o.y = y + v * 2.5; o.a = 0.5; return;
      }
      if (f.q < 0.5) { o.x = pin + (f.w - 0.5) * 2.5; o.y = mix(top, y + 9 * K, f.u); o.a = 0.95; return; }
      if (mode === 'tick') { circ(o, pin, y, (9 + 3 * Math.sin(t * 1.5)) * K, f.u * TAU + t * 0.6); o.a = 0.95; }
      else if (mode === 'before') { var d = Math.pow(f.u, 1.5); o.x = pin - 6 * K - d * 250 * K; o.y = y + 3 * K + v * 18 * K * (1 - d); o.a = 0.9 * (1 - d * 0.6); }
      else if (mode === 'after') { var d2 = (Math.pow(f.u, 1.4) + f.s * 0.12) % 1; o.x = pin + 6 * K + d2 * 270 * K; o.y = y + 3 * K + v * 18 * K * (1 - d2); o.a = 0.9 * (1 - d2 * 0.7); }
      else if (mode === 'near') { o.x = mix(pin - 120 * K, pin - 4 * K, f.s); o.y = y + 3 * K + v * 16 * K * (1 - f.s); o.a = env(f.s, 0.1, 0.92) * 0.9; }
      else {
        var a0 = mode === 'untilTime' || mode === 'deadline' ? x0 : A.x0 - 4 * K;
        if (mode !== 'span' && f.q > 0.9) { o.x = pin + (f.w - 0.5) * 3; o.y = y + 6 * K + (f.u - 0.5) * 30 * K; o.a = 1; return; }
        if (mode === 'span' && f.q > 0.86) { o.x = (f.k % 2 ? pin : a0) + (f.w - 0.5) * 2; o.y = y + (f.u - 0.5) * 26 * K; o.a = 0.7; return; }
        if (mode === 'deadline' && f.q > 0.76) { var e = smooth(f.s); o.x = mix(pin - 150 * K, pin - 9 * K, e); o.y = y - 9 * K - Math.sin(e * Math.PI) * 26 * K; o.a = env(f.s, 0.1, 0.9); return; }
        o.x = mix(a0, pin - 3 * K, (f.u + f.s * 0.15) % 1); o.y = y + 4 * K + v * (mode === 'span' || mode === 'limit' ? 14 : 8) * K; o.a = 0.85;
      }
    };
  }
  ['tick', 'before', 'after', 'near', 'span', 'limit', 'untilTime', 'deadline'].forEach(function (m) { def(m, { flow: 1, rate: 0.25, follow: 8 }, timeFn(m)); });

  // -------------------------------------------------------------------------------------------------------- で
  def('arena', { rate: 0.1, follow: 4 }, function (f, t, G, o) {
    var A = G.A, S = G.S, K = G.k, rx = S.w / 2 + 58 * K, ry = S.h / 2 + 44 * K;
    if (f.q < 0.12) { o.x = A.x0 + f.u * A.w; o.y = A.y1 + 6 * K + (f.v - 0.5) * 2.5; o.a = 1; return; }
    if (f.q < 0.6) { var ang = f.u * TAU + t * 0.14; o.x = S.cx + Math.cos(ang) * rx; o.y = S.cy + Math.sin(ang) * ry + (f.v - 0.5) * 5 * K; o.a = 0.95; return; }
    var r = Math.sqrt(f.v) * 0.93, a2 = f.w * TAU + t * (0.12 + 0.35 * (1 - r)) * (f.k % 2 ? 1 : -1);
    o.x = S.cx + Math.cos(a2) * r * rx; o.y = S.cy + Math.sin(a2) * r * ry; o.a = 0.42;
  });
  def('group', { flow: 1, rate: 0.12, follow: 9 }, function (f, t, G, o) {
    var A = G.A, S = G.S, K = G.k, e = (t * 0.11) % 1, y = S.y1 + 34 * K, xa = A.x0 - 30 * K, xb = S.x1 + 150 * K;
    if (f.q < 0.14) { ring(o, A, 13 * K, 9 * K, f.u * TAU + t * 0.3); o.a = 0.8; return; }
    if (f.q < 0.4) { var ee = (((e - f.u * 0.3) % 1) + 1) % 1; o.x = mix(xa, xb, ee); o.y = y + (f.v - 0.5) * 4 * K; o.a = env(ee, 0.1, 0.9) * 0.4 * (1 - f.u); return; }
    var i = f.k % 3; circ(o, mix(xa, xb, e) + [0, 30, 15][i] * K, y + [0, 0, -24][i] * K, 11 * K, f.u * TAU + t * 1.1); o.a = env(e, 0.08, 0.92) * 0.95;
  });
  // what it is made from: a sheet lifts off the marked phrase and stands up as a box around the thing made
  def('become', { flow: 1, rate: 0.16, follow: 9 }, function (f, t, G, o) {
    var A = G.A, B = G.B, K = G.k, s = f.s, off = 11 * K, bx = B.x0 - 10 * K, by = B.y0 - 10 * K, bw = B.w + 20 * K, bh = B.h + 20 * K;
    var seg = Math.floor(f.u * 3), uu = (f.u * 3) % 1, px, py;
    if (seg === 0) { perim(tmp, bx, by, bw, bh, uu); px = tmp.x; py = tmp.y; }
    else if (seg === 1) { perim(tmp, bx + off, by - off, bw, bh, uu); px = tmp.x; py = tmp.y; }
    else { var c = Math.floor(uu * 4), cu = (uu * 4) % 1; px = bx + (c % 2 ? bw : 0) + off * cu; py = by + (c > 1 ? bh : 0) - off * cu; }
    if (s < 0.28) { o.x = A.x0 + f.u * A.w; o.y = A.y1 + 5 * K + f.v * 9 * K; o.a = env(s / 0.28, 0.2, 1) * 0.9; }
    else if (s < 0.56) { qb(o, A.x0 + f.u * A.w, A.y1 + 9 * K, (A.cx + B.cx) / 2, Math.max(A.y1, B.y1) + 50 * K, px, py, smooth((s - 0.28) / 0.28)); o.a = 0.9; }
    else { o.x = px; o.y = py; o.a = env((s - 0.56) / 0.44, 0, 0.8) * 0.95; }
  });

  // ---------------------------------------------------------------------------------------------------- は and が
  // が points: lines from all round stop at the one thing
  function pointFn(n, tight) {
    return function (f, t, G, o) {
      var A = G.A, K = G.k;
      if (f.q < (tight ? 0.3 : 0.16)) { var second = tight && f.q < 0.12; ring(o, A, (second ? 30 : 15) * K, (second ? 21 : 10) * K, f.u * TAU + t * (second ? -0.3 : 0.4)); o.a = second ? 0.6 : 0.95; return; }
      var idx = f.k % n, ang = TAU * idx / n + t * 0.05, len = (130 + (idx % 3) * 55) * K, e = Math.pow(f.s, 0.8), c = Math.cos(ang), s = Math.sin(ang), lat = (f.v - 0.5) * (tight ? 7 : 3) * K;
      var ex = A.cx + c * (A.w / 2 + (tight ? 44 : 22) * K), ey = A.cy + s * (A.h / 2 + (tight ? 32 : 15) * K);
      o.x = ex + c * len * (1 - e) - s * lat; o.y = ey + s * len * (1 - e) + c * lat; o.a = env(f.s, 0.15, 0.94) * 0.9;
    };
  }
  def('point', { flow: 1, rate: 0.3, follow: 10 }, pointFn(14, false));
  def('point2', { flow: 1, rate: 0.3, follow: 10 }, pointFn(6, true));
  // は opens: a wedge of light from the topic over everything said about it
  def('beam', { flow: 1, rate: 0.14, follow: 9 }, function (f, t, G, o) {
    var A = G.A, R = G.R, K = G.k;
    if (f.q < 0.12) { ring(o, A, 13 * K, 9 * K, f.u * TAU + t * 0.3); o.a = 0.95; return; }
    var ox = A.x1 + 4 * K, reach = Math.max(R.x1 - ox + 150 * K, 260 * K), half = Math.atan2(R.h * 0.5 + 64 * K, Math.max(120 * K, R.x1 - ox));
    var edge = f.q < 0.36, ang = edge ? (f.k % 2 ? 1 : -1) * half : (f.v - 0.5) * 2 * half, d = f.s * reach;
    o.x = ox + Math.cos(ang) * d; o.y = A.cy + Math.sin(ang) * d; o.a = env(f.s, 0.05, 0.7) * (edge ? 0.95 : 0.55);
  });
  // は sets one case apart: a clearing round it, the rest kept at a distance
  def('apart', { rate: 0.1, follow: 3 }, function (f, t, G, o) {
    var A = G.A, F = G.F, K = G.k, rx = A.w / 2 + 120 * K, ry = A.h / 2 + 86 * K;
    if (f.q < 0.3) { ring(o, A, 17 * K, 11 * K, f.u * TAU + t * 0.25); o.a = 0.95; return; }
    var x = F.x0 + ((f.u + t * 0.004) % 1) * F.w, y = F.y0 + f.v * F.h + Math.sin(t * 0.4 + f.w * 20) * 8, dx = (x - A.cx) / rx, dy = (y - A.cy) / ry, d = Math.sqrt(dx * dx + dy * dy);
    if (d < 1) { var k = 1 / Math.max(d, 0.001); x = A.cx + dx * k * rx; y = A.cy + dy * k * ry; }
    o.x = x; o.y = y; o.a = d < 1 ? 0.7 : 0.34;
  });
  // が as "but": the line runs under the first statement and swerves at the particle
  def('turn', { flow: 1, rate: 0.18, follow: 10 }, function (f, t, G, o) {
    var B = G.B, P = G.P, S = G.S, K = G.k, y1 = S.y1 + 12 * K, y0 = S.y0 - 14 * K, lat = (f.v - 0.5) * 7 * K, s = f.s, xa = S.x0 - 70 * K, xc = P.x1 + 22 * K;
    if (s < 0.45) { o.x = mix(xa, P.cx, s / 0.45); o.y = y1 + lat; }
    else if (s < 0.6) { var e = smooth((s - 0.45) / 0.15); o.x = mix(P.cx, xc, e); o.y = mix(y1, y0, e) + lat; }
    else { o.x = mix(xc, B.x1 + 90 * K, (s - 0.6) / 0.4); o.y = y0 + lat; }
    o.a = env(s, 0.08, 0.92) * 0.9;
  });
  // 象は鼻が長い: は opens over the whole, が (in the second colour) points at the one part
  def('both', { flow: 1, rate: 0.2, follow: 10 }, function (f, t, G, o) {
    if (f.k % 2) { shapes.beam.fn(f, t, G, o); return; }
    var A = G.A; G.A = G.B; shapes.point.fn(f, t, G, o); G.A = A; o.c = 1;
  });

  // ----------------------------------------------------------------------------------------------------- geometry
  function rect(r) {
    var q = { x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1 };
    q.w = q.x1 - q.x0; q.h = q.y1 - q.y0; q.cx = (q.x0 + q.x1) / 2; q.cy = (q.y0 + q.y1) / 2; return q;
  }
  function prep(g) {
    var G = { fs: g.fs || 60, keep: g.keep || [], src: g.src || null, lead: g.lead || 0 };
    G.k = clamp(G.fs / 64, 0.5, 1.3);
    var K = G.k;
    G.F = rect(g.F); G.S = rect(g.S || g.A); G.A = rect(g.A); G.P = rect(g.P || g.A);
    G.R = g.R && g.R.x1 - g.R.x0 > 2 ? rect(g.R) : rect({ x0: G.P.x1 + 30 * K, y0: G.P.y0, x1: G.P.x1 + 170 * K, y1: G.P.y1 });
    G.B = g.B && g.B.x1 - g.B.x0 > 2 ? rect(g.B) : G.R;
    var roomy = G.F.x1 - G.S.x1 > 230 * K;
    var lx = roomy ? G.S.x1 + 170 * K : Math.min(G.F.x1 - 46 * K, G.P.cx + 60 * K), ly = roomy ? G.S.cy - 6 * K : G.S.y0 - 96 * K;
    G.L = rect({ x0: lx - 1, y0: ly - 1, x1: lx + 1, y1: ly + 1 });
    return G;
  }

  // ------------------------------------------------------------------------------------------------------ the field
  var PALETTES = {
    gold: { tones: ['#f6e3a1', '#e9c56c', '#d9a93f', '#b9872c', '#fff6d6', '#dfe7f2', '#ee6a4f'], w: [0.2, 0.27, 0.26, 0.13, 0.06, 0.04, 0.04], accent: '#f0795e', fade: 0.085 },
    foam: { tones: ['#ffffff', '#f6f0e2', '#dce8f6', '#b7cfee', '#f2b84a', '#ee6a4f'], w: [0.3, 0.28, 0.2, 0.12, 0.05, 0.05], accent: '#f6c35c', fade: 0.085 },
    ink: { tones: ['#15171c', '#2b303b', '#4a4f5c', '#c63d27'], w: [0.5, 0.24, 0.14, 0.12], accent: '#c63d27', fade: 0.12 },
  };
  function Field(canvas, opt) {
    opt = opt || {};
    this.c = canvas; this.x = canvas.getContext('2d'); this.n = opt.count || 1200; this.sc = opt.scale || 1;
    this.setPalette(opt.palette || 'gold', opt.tones, opt.accent);
    this.shape = shapes.rest; this.G = null; this.t = Math.random() * 40; this.last = 0; this.on = false; this.changed = -9;
    this.ptr = { x: -1e5, y: -1e5, down: false }; this.boost = 0; this.raf = 0; this.w = 0; this.h = 0; this.d = 1;
    this.f = [];
    for (var i = 0; i < this.n; i++) {
      var big = Math.random();
      this.f.push({ k: i, u: Math.random(), v: Math.random(), w: Math.random(), q: i / this.n, s: Math.random(), sp: 0.75 + Math.random() * 0.5,
        x: 0, y: 0, tx: 0, ty: 0, ox: 0, oy: 0, px: 0, py: 0, al: 0, born: false,
        size: big < 0.7 ? 1.1 + Math.random() * 0.9 : big < 0.95 ? 2 + Math.random() * 1.2 : 3.4 + Math.random() * 2.2, asp: 0.6 + Math.random() * 0.8,
        tone: 0, tw: 1.2 + Math.random() * 3.2, tp: Math.random() * TAU, j1: 0.6 + Math.random(), j2: 0.6 + Math.random(), p1: Math.random() * TAU, p2: Math.random() * TAU, jit: 0.8 + Math.random() * 2.2 });
    }
    // q decides a fleck's part in a force, so it must not follow the draw order: shuffle it
    for (var a = this.n - 1; a > 0; a--) { var b = Math.floor(Math.random() * (a + 1)), tq = this.f[a].q; this.f[a].q = this.f[b].q; this.f[b].q = tq; }
    this.tones();
    var self = this;
    this.tick = function (now) { self.raf = 0; if (!self.on) return; self.frame(now); self.raf = requestAnimationFrame(self.tick); };
  }
  Field.prototype.setPalette = function (name, tones, accent) {
    var p = PALETTES[name] || PALETTES.gold;
    this.pal = { tones: tones || p.tones, w: tones ? tones.map(function () { return 1 / tones.length; }) : p.w, accent: accent || p.accent, fade: p.fade };
    if (this.f) this.tones();
  };
  Field.prototype.tones = function () {
    var w = this.pal.w, n = this.f.length, i = 0, acc = 0;
    for (var tIx = 0; tIx < w.length; tIx++) { acc += w[tIx]; var end = tIx === w.length - 1 ? n : Math.round(acc * n); for (; i < end; i++) this.f[i].tone = tIx; }
  };
  Field.prototype.resize = function () {
    var r = this.c.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
    if (!r.width || !r.height) return false;
    this.w = r.width; this.h = r.height; this.d = d;
    this.c.width = Math.round(r.width * d); this.c.height = Math.round(r.height * d);
    this.x.setTransform(d, 0, 0, d, 0, 0);
    return true;
  };
  Field.prototype.set = function (name, g, quiet) {
    var next = shapes[name] || shapes.rest;
    if (!quiet && (next !== this.shape || !this.G)) this.changed = this.t;
    this.shape = next; this.G = prep(g);
  };
  Field.prototype.pointer = function (x, y, down) { this.ptr.x = x; this.ptr.y = y; if (down !== undefined) this.ptr.down = down; };
  Field.prototype.start = function () { if (this.on) return; this.on = true; this.last = 0; if (!this.raf) this.raf = requestAnimationFrame(this.tick); };
  Field.prototype.stop = function () { this.on = false; if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; } };
  Field.prototype.still = function () { this.stop(); this.changed = -9; for (var i = 0; i < 90; i++) this.step(0.033, false); this.x.clearRect(0, 0, this.w, this.h); for (var j = 0; j < 14; j++) this.step(0.016, true); };
  Field.prototype.frame = function (now) {
    var dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0.016; this.last = now;
    this.step(dt, true);
  };
  var out = { x: 0, y: 0, a: 0, c: 0 };
  Field.prototype.step = function (dt, draw) {
    var x = this.x, G = this.G, sh = this.shape, f, i, n = this.f.length, ptr = this.ptr;
    this.boost += ((ptr.down ? 1 : 0) - this.boost) * Math.min(1, dt * 4);
    this.t += dt * (1 + this.boost * 0.9);
    var t = this.t;
    if (draw) {
      x.globalCompositeOperation = 'destination-out'; x.globalAlpha = 1; x.fillStyle = 'rgba(0,0,0,' + (t - this.changed < 0.32 ? 0.34 : this.pal.fade) + ')'; x.fillRect(0, 0, this.w, this.h);
      x.globalCompositeOperation = 'source-over';
    }
    if (!G) return;
    var morph = t - this.changed < 0.9, kf = 1 - Math.exp(-dt * (morph ? 3.4 : sh.follow)), jump = 70 * G.k, jump2 = jump * jump;
    var ka = Math.min(1, dt * 6), R = 120, R2 = R * R, decay = Math.exp(-dt * 3.2), rate = dt * sh.rate * (1 + this.boost * 1.4), tones = this.pal.tones, last = -2, sz, a, keep = G.keep, lift = t - this.changed < 0.5, S = G.S;
    for (i = 0; i < n; i++) {
      f = this.f[i];
      f.s += rate * f.sp; if (f.s >= 1) f.s -= 1;
      out.c = 0; sh.fn(f, t, G, out);
      var tx = out.x + Math.sin(t * f.j1 + f.p1) * f.jit, ty = out.y + Math.cos(t * f.j2 + f.p2) * f.jit;
      if (!f.born) { f.born = true; f.x = tx + (f.u - 0.5) * 240; f.y = ty + (f.v - 0.5) * 240; }
      else if (!morph && sh.flow) { var jx = tx - f.tx, jy = ty - f.ty; if (jx * jx + jy * jy > jump2) { f.x = tx; f.y = ty; f.al = 0; } }
      f.tx = tx; f.ty = ty;
      f.x += (tx - f.x) * kf; f.y += (ty - f.y) * kf;
      var px = f.x + f.ox - ptr.x, py = f.y + f.oy - ptr.y, d2 = px * px + py * py;
      if (d2 < R2) { var d = Math.sqrt(d2) || 1, push = (1 - d / R) * 520 * dt; f.ox += px / d * push; f.oy += py / d * push; }
      f.ox *= decay; f.oy *= decay;
      f.al += (out.a - f.al) * ka;
      if (!draw) continue;
      a = f.al * (0.62 + 0.38 * Math.sin(t * f.tw + f.tp));
      if (a < 0.02) { f.px = f.x + f.ox; f.py = f.y + f.oy; continue; }
      var tone = out.c ? -1 : f.tone;
      if (tone !== last) { x.fillStyle = x.strokeStyle = tone < 0 ? this.pal.accent : tones[tone]; last = tone; }
      sz = f.size * this.sc;
      // a fleck in flight is drawn as the stroke it travelled this frame, so a stream is a line, not a row of stamps
      var cx = f.x + f.ox, cy = f.y + f.oy, mx = cx - f.px, my = cy - f.py, m2 = mx * mx + my * my;
      // the dust stays off the small text it is there to explain (the translation, the labels, the buttons)
      // for the first half second of a change the dust lifts clear of the sentence, so the last shape never smears the new words
      if (lift && cx > S.x0 - 34 && cx < S.x1 + 34 && cy > S.y0 - 24 && cy < S.y1 + 36) a *= 0.07;
      var seg = m2 > 1.4 && m2 < 3600, lx = seg && f.px < cx ? f.px : cx, hx2 = seg && f.px > cx ? f.px : cx, ly = seg && f.py < cy ? f.py : cy, hy2 = seg && f.py > cy ? f.py : cy;
      for (var m = 0; m < keep.length; m++) {
        var kr = keep[m];
        if (hx2 > kr.x0 && lx < kr.x1 && hy2 > kr.y0 && ly < kr.y1) {
          if (!kr.soft) a *= 0.06;
          // a word of the sentence: the dust thins toward the letters, so it never sits on them
          else if (cx > kr.x0 && cx < kr.x1 && cy > kr.y0 && cy < kr.y1) { var in1 = Math.min(cx - kr.x0, kr.x1 - cx, cy - kr.y0, kr.y1 - cy); a *= in1 >= 7 ? 0.05 : 1 - 0.95 * in1 / 7; }
          else if (m2 > 36) a *= 0.08;
          break;
        }
      }
      x.globalAlpha = a > 1 ? 1 : a;
      if (m2 > 1.4 && m2 < 3600) { x.lineWidth = (sz > 3.2 ? 3.2 : sz) * 0.85; x.beginPath(); x.moveTo(f.px, f.py); x.lineTo(cx, cy); x.stroke(); }
      else x.fillRect(cx - sz / 2, cy - sz * f.asp / 2, sz, sz * f.asp);
      f.px = cx; f.py = cy;
    }
    x.globalAlpha = 1;
  };

  window.BunkiDust = { Field: Field, shapes: shapes, palettes: PALETTES };
})();
