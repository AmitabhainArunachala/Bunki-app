// BUNKI · 深 (SHIN) — 60fps Verlet-Integrated Braided Crimson Silk Thread Physics
// Real gravity sag, tension constraints, finger-pluck transverse wave propagation,
// and braided crimson specular fiber rendering on 2D high-DPI overlay canvas.

export class VerletSilkSystem {
  constructor() {
    this.strands = [];
    this.pointer = { x: -9999, y: -9999, vx: 0, vy: 0, active: false };
    this.lastPointer = { x: 0, y: 0 };
  }

  /**
   * Configure N strands between pairs of anchor endpoints [{ax, ay, bx, by, color, soft, width, sag}]
   */
  setAnchors(anchorPairs) {
    const segs = 12;
    if (this.strands.length !== anchorPairs.length) {
      this.strands = anchorPairs.map((pair) => {
        const pts = [];
        for (let i = 0; i <= segs; i += 1) {
          const t = i / segs;
          const x = pair.ax + (pair.bx - pair.ax) * t;
          const y = pair.ay + (pair.by - pair.ay) * t + Math.sin(t * Math.PI) * (pair.sag ?? 12);
          pts.push({ x, y, ox: x, oy: y });
        }
        return {
          pts,
          color: pair.color || '#ff3226',
          soft: pair.soft || '#ff9b8e',
          width: pair.width || 2.1,
          sag: pair.sag ?? 12,
          tension: pair.tension ?? 0.96,
        };
      });
      return;
    }

    // Update endpoints smoothly without resetting momentum (preserves pluck waves!)
    for (let s = 0; s < anchorPairs.length; s += 1) {
      const pair = anchorPairs[s];
      const st = this.strands[s];
      const last = st.pts.length - 1;
      st.pts[0].x = pair.ax;
      st.pts[0].y = pair.ay;
      st.pts[0].ox = pair.ax;
      st.pts[0].oy = pair.ay;
      st.pts[last].x = pair.bx;
      st.pts[last].y = pair.by;
      st.pts[last].ox = pair.bx;
      st.pts[last].oy = pair.by;
      st.color = pair.color || st.color;
      st.soft = pair.soft || st.soft;
      st.width = pair.width || st.width;
      st.sag = pair.sag ?? st.sag;
    }
  }

  setPointer(x, y, active = true) {
    if (this.pointer.active) {
      this.pointer.vx = (x - this.lastPointer.x) * 0.65;
      this.pointer.vy = (y - this.lastPointer.y) * 0.65;
    } else {
      this.pointer.vx = 0;
      this.pointer.vy = 0;
    }
    this.lastPointer.x = x;
    this.lastPointer.y = y;
    this.pointer.x = x;
    this.pointer.y = y;
    this.pointer.active = active;
  }

  clearPointer() {
    this.pointer.active = false;
    this.pointer.vx = 0;
    this.pointer.vy = 0;
  }

  pluckAll(strength = 12) {
    for (let s = 0; s < this.strands.length; s += 1) {
      const pts = this.strands[s].pts;
      const dir = s % 2 === 0 ? 1 : -1;
      for (let i = 1; i < pts.length - 1; i += 1) {
        const w = Math.sin((i / (pts.length - 1)) * Math.PI);
        pts[i].oy -= dir * strength * w * (0.6 + (s % 3) * 0.25);
      }
    }
  }

  step(dtNorm = 1.0, timeSec = 0) {
    const damping = 0.945;
    const dt2 = Math.min(1.6, dtNorm * dtNorm);

    for (let s = 0; s < this.strands.length; s += 1) {
      const st = this.strands[s];
      const pts = st.pts;
      const n = pts.length;
      const ax = pts[0].x;
      const ay = pts[0].y;
      const bx = pts[n - 1].x;
      const by = pts[n - 1].y;
      const chord = Math.hypot(bx - ax, by - ay);
      const restLen = Math.max(4, (chord * 1.045) / (n - 1));
      const gravity = 0.19 + (st.sag / 65) * 0.22;

      // 1) Verlet integration + subtle silk breath + finger pluck impulse
      for (let i = 1; i < n - 1; i += 1) {
        const p = pts[i];
        const vx = (p.x - p.ox) * damping;
        const vy = (p.y - p.oy) * damping;
        p.ox = p.x;
        p.oy = p.y;

        const breath = Math.sin(timeSec * 2.1 + s * 1.15 + i * 0.45) * 0.045;
        p.x += vx;
        p.y += vy + (gravity + breath) * dt2;

        if (this.pointer.active) {
          const dx = p.x - this.pointer.x;
          const dy = p.y - this.pointer.y;
          const d2 = dx * dx + dy * dy;
          const radius = 58;
          if (d2 < radius * radius) {
            const d = Math.sqrt(d2) + 0.001;
            const falloff = 1 - d / radius;
            p.x += this.pointer.vx * falloff * 0.55;
            p.y += this.pointer.vy * falloff * 0.55 + (dy / d) * falloff * 1.4;
          }
        }
      }

      // 2) Constraint relaxation (6 passes for taut silk elasticity)
      for (let iter = 0; iter < 6; iter += 1) {
        pts[0].x = ax;
        pts[0].y = ay;
        pts[n - 1].x = bx;
        pts[n - 1].y = by;

        for (let i = 0; i < n - 1; i += 1) {
          const a = pts[i];
          const b = pts[i + 1];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 0.0001;
          const diff = ((dist - restLen) / dist) * st.tension;

          if (i === 0) {
            b.x -= dx * diff;
            b.y -= dy * diff;
          } else if (i + 1 === n - 1) {
            a.x += dx * diff;
            a.y += dy * diff;
          } else {
            a.x += dx * diff * 0.5;
            a.y += dy * diff * 0.5;
            b.x -= dx * diff * 0.5;
            b.y -= dy * diff * 0.5;
          }
        }
      }
    }
  }

  render(ctx, opacity = 1.0) {
    if (opacity <= 0.01 || this.strands.length === 0) return;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let s = 0; s < this.strands.length; s += 1) {
      const st = this.strands[s];
      const pts = st.pts;
      if (pts.length < 3) continue;

      const traceCurve = (yShift = 0) => {
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y + yShift);
        for (let i = 1; i < pts.length - 1; i += 1) {
          const mx = (pts[i].x + pts[i + 1].x) * 0.5;
          const my = (pts[i].y + pts[i + 1].y) * 0.5 + yShift;
          ctx.quadraticCurveTo(pts[i].x, pts[i].y + yShift, mx, my);
        }
        const last = pts[pts.length - 1];
        ctx.lineTo(last.x, last.y + yShift);
      };

      // Outer crimson atmospheric bloom
      ctx.globalAlpha = opacity * 0.24;
      ctx.strokeStyle = st.color;
      ctx.lineWidth = st.width * 4.4;
      traceCurve(0);
      ctx.stroke();

      // Core braided crimson silk cord
      ctx.globalAlpha = opacity * 0.94;
      ctx.strokeStyle = st.color;
      ctx.lineWidth = st.width;
      traceCurve(0);
      ctx.stroke();

      // Specular inner braided sheen filament
      ctx.globalAlpha = opacity * 0.62;
      ctx.strokeStyle = st.soft;
      ctx.lineWidth = Math.max(0.75, st.width * 0.4);
      ctx.setLineDash([7, 5]);
      traceCurve(-0.7);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();
  }
}
