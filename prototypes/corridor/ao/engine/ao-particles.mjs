// BUNKI · 青 (AO) — Tactile Element Tension & Living Particle Overlay
// Connects separated parts in Layer 1 (Compound Bridge) and Layer 2 (3D Relief Unravel)
// using element-authentic physics: spring-water droplets (氵), warm golden light threads (日),
// rose-lacquer heart cords (忄), pearl rice motes (米), or calm silver tension bars (争)!

export class AoTensionOverlay {
  constructor() {
    this.strands = [];
    this.motes = Array.from({ length: 24 }, (_, i) => ({
      t: (i * 0.137) % 1,
      speed: 0.18 + (i % 5) * 0.06,
      offset: ((i * 37) % 17) - 8,
      size: 1.5 + (i % 3) * 1.1,
    }));
    this.pointer = { x: -999, y: -999, vx: 0, vy: 0, active: false };
    this.ripples = [];
  }

  setPointer(x, y, active = true) {
    if (this.pointer.active) {
      this.pointer.vx = (x - this.pointer.x) * 0.55;
      this.pointer.vy = (y - this.pointer.y) * 0.55;
    }
    this.pointer.x = x;
    this.pointer.y = y;
    this.pointer.active = active;
  }

  clearPointer() {
    this.pointer.active = false;
  }

  addRipple(x, y, color) {
    this.ripples.push({ x, y, r: 8, alpha: 0.72, color });
    if (this.ripples.length > 8) this.ripples.shift();
  }

  setAnchors(pairs) {
    // Smoothly rebuild or update elastic tension strands between part A and part B
    if (this.strands.length !== pairs.length) {
      this.strands = pairs.map((p) => {
        const pts = [];
        const N = 12;
        for (let i = 0; i <= N; i++) {
          const t = i / N;
          const x = p.ax + (p.bx - p.ax) * t;
          const y = p.ay + (p.by - p.ay) * t + Math.sin(t * Math.PI) * (p.sag || 10);
          pts.push({ x, y, ox: x, oy: y });
        }
        return { ...p, pts };
      });
    } else {
      pairs.forEach((p, idx) => {
        const s = this.strands[idx];
        s.ax = p.ax; s.ay = p.ay; s.bx = p.bx; s.by = p.by;
        s.color = p.color; s.soft = p.soft; s.width = p.width; s.sag = p.sag;
        s.pts[0].x = p.ax; s.pts[0].y = p.ay;
        const last = s.pts.length - 1;
        s.pts[last].x = p.bx; s.pts[last].y = p.by;
      });
    }
  }

  pluckAll(strength = 14) {
    for (const s of this.strands) {
      const mid = Math.floor(s.pts.length / 2);
      for (let i = 1; i < s.pts.length - 1; i++) {
        const w = Math.sin((i / (s.pts.length - 1)) * Math.PI);
        s.pts[i].oy -= strength * w * (i === mid ? 1.15 : 0.85);
      }
    }
  }

  step(dtNorm, time) {
    const dt = Math.min(1.6, dtNorm);
    for (const s of this.strands) {
      const pts = s.pts;
      const n = pts.length;
      const totalDist = Math.hypot(s.bx - s.ax, s.by - s.ay);
      const segLen = Math.max(4, (totalDist * 1.04) / (n - 1));

      for (let i = 1; i < n - 1; i++) {
        const p = pts[i];
        const vx = (p.x - p.ox) * 0.94;
        const vy = (p.y - p.oy) * 0.94;
        p.ox = p.x;
        p.oy = p.y;
        p.x += vx;
        p.y += vy + 0.16 * dt + Math.sin(time * 2.2 + i * 0.6) * 0.06;

        if (this.pointer.active) {
          const d = Math.hypot(p.x - this.pointer.x, p.y - this.pointer.y);
          if (d < 46) {
            const k = (1 - d / 46) * 0.28;
            p.x += this.pointer.vx * k;
            p.y += this.pointer.vy * k;
          }
        }
      }

      for (let iter = 0; iter < 5; iter++) {
        pts[0].x = s.ax; pts[0].y = s.ay;
        pts[n - 1].x = s.bx; pts[n - 1].y = s.by;
        for (let i = 0; i < n - 1; i++) {
          const a = pts[i];
          const b = pts[i + 1];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 0.001;
          const diff = (dist - segLen) / dist;
          if (i === 0) {
            b.x -= dx * diff;
            b.y -= dy * diff;
          } else if (i === n - 2) {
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

    for (const m of this.motes) {
      m.t = (m.t + m.speed * 0.008 * dt) % 1;
    }

    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.r += 2.2 * dt;
      r.alpha *= Math.pow(0.955, dt);
      if (r.alpha < 0.02) this.ripples.splice(i, 1);
    }
  }

  render(ctx, alpha, effect = 'heart') {
    if (alpha <= 0.01 && this.ripples.length === 0) return;
    ctx.save();

    // Soft organic ripple rings (from clicking / settling!)
    for (const r of this.ripples) {
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = r.alpha;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    if (alpha > 0.01 && this.strands.length > 0) {
      for (const s of this.strands) {
        const pts = s.pts;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length - 1; i++) {
          const xc = (pts[i].x + pts[i + 1].x) * 0.5;
          const yc = (pts[i].y + pts[i + 1].y) * 0.5;
          ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
        }
        ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);

        // Outer soft luminous halo
        ctx.strokeStyle = s.color;
        ctx.globalAlpha = alpha * 0.28;
        ctx.lineWidth = (s.width || 2) * 3.2;
        ctx.lineCap = 'round';
        ctx.stroke();

        // Crisp pigment core
        ctx.strokeStyle = s.soft || s.color;
        ctx.globalAlpha = alpha * 0.88;
        ctx.lineWidth = s.width || 1.8;
        ctx.stroke();
      }

      // Travelling element droplets / pollen motes / sun sparkles along the lead strand
      const lead = this.strands[Math.floor(this.strands.length / 2)];
      if (lead) {
        const pts = lead.pts;
        const count = effect === 'grain' || effect === 'water' ? 14 : 8;
        for (let i = 0; i < count; i++) {
          const m = this.motes[i];
          const fi = m.t * (pts.length - 1);
          const idx = Math.min(pts.length - 2, Math.floor(fi));
          const frac = fi - idx;
          const x = pts[idx].x + (pts[idx + 1].x - pts[idx].x) * frac;
          const y = pts[idx].y + (pts[idx + 1].y - pts[idx].y) * frac + m.offset * 0.45;
          ctx.beginPath();
          ctx.arc(x, y, m.size, 0, Math.PI * 2);
          ctx.fillStyle = lead.soft || lead.color;
          ctx.globalAlpha = alpha * Math.sin(m.t * Math.PI) * 0.72;
          ctx.fill();
        }
      }
    }

    ctx.restore();
  }
}
