// BUNKI Living World — Tactile Element Tension Overlay
export class LwTensionOverlay {
  constructor() {
    this.strands = [];
    this.pointer = { x: -999, y: -999, vx: 0, vy: 0, active: false };
    this.ripples = [];
  }
  setPointer(x, y, active = true) {
    if (this.pointer.active) {
      this.pointer.vx = (x - this.pointer.x) * 0.55;
      this.pointer.vy = (y - this.pointer.y) * 0.55;
    }
    this.pointer.x = x; this.pointer.y = y; this.pointer.active = active;
  }
  clearPointer() { this.pointer.active = false; }
  addRipple(x, y, color) {
    this.ripples.push({ x, y, r: 8, alpha: 0.72, color });
    if (this.ripples.length > 8) this.ripples.shift();
  }
  setAnchors(pairs) {
    if (this.strands.length !== pairs.length) {
      this.strands = pairs.map((p) => {
        const pts = [];
        for (let i = 0; i <= 10; i++) {
          const t = i / 10;
          const x = p.ax + (p.bx - p.ax) * t;
          const y = p.ay + (p.by - p.ay) * t + Math.sin(t * Math.PI) * (p.sag || 10);
          pts.push({ x, y, ox: x, oy: y });
        }
        return { ...p, pts };
      });
    } else {
      pairs.forEach((p, idx) => {
        const s = this.strands[idx];
        Object.assign(s, p);
        s.pts[0].x = p.ax; s.pts[0].y = p.ay;
        s.pts[s.pts.length - 1].x = p.bx; s.pts[s.pts.length - 1].y = p.by;
      });
    }
  }
  pluckAll(strength = 14) {
    for (const s of this.strands) {
      for (let i = 1; i < s.pts.length - 1; i++) {
        s.pts[i].oy -= strength * Math.sin((i / (s.pts.length - 1)) * Math.PI);
      }
    }
  }
  step(dtNorm, time) {
    const dt = Math.min(1.6, dtNorm);
    for (const s of this.strands) {
      const pts = s.pts; const n = pts.length;
      const segLen = Math.max(4, (Math.hypot(s.bx - s.ax, s.by - s.ay) * 1.04) / (n - 1));
      for (let i = 1; i < n - 1; i++) {
        const p = pts[i];
        const vx = (p.x - p.ox) * 0.94; const vy = (p.y - p.oy) * 0.94;
        p.ox = p.x; p.oy = p.y;
        p.x += vx; p.y += vy + 0.16 * dt + Math.sin(time * 2.1 + i * 0.6) * 0.05;
        if (this.pointer.active) {
          const d = Math.hypot(p.x - this.pointer.x, p.y - this.pointer.y);
          if (d < 44) { const k = (1 - d / 44) * 0.28; p.x += this.pointer.vx * k; p.y += this.pointer.vy * k; }
        }
      }
      for (let iter = 0; iter < 4; iter++) {
        pts[0].x = s.ax; pts[0].y = s.ay; pts[n - 1].x = s.bx; pts[n - 1].y = s.by;
        for (let i = 0; i < n - 1; i++) {
          const a = pts[i]; const b = pts[i + 1];
          const dx = b.x - a.x; const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 0.001;
          const diff = (dist - segLen) / dist;
          if (i === 0) { b.x -= dx * diff; b.y -= dy * diff; }
          else if (i === n - 2) { a.x += dx * diff; a.y += dy * diff; }
          else { a.x += dx * diff * 0.5; a.y += dy * diff * 0.5; b.x -= dx * diff * 0.5; b.y -= dy * diff * 0.5; }
        }
      }
    }
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      this.ripples[i].r += 2.2 * dt;
      this.ripples[i].alpha *= Math.pow(0.955, dt);
      if (this.ripples[i].alpha < 0.02) this.ripples.splice(i, 1);
    }
  }
  render(ctx, alpha) {
    if (alpha <= 0.01 && !this.ripples.length) return;
    ctx.save();
    for (const r of this.ripples) {
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.strokeStyle = r.color; ctx.globalAlpha = r.alpha; ctx.lineWidth = 1.6; ctx.stroke();
    }
    if (alpha > 0.01) {
      for (const s of this.strands) {
        const pts = s.pts;
        ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length - 1; i++) {
          ctx.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) * 0.5, (pts[i].y + pts[i + 1].y) * 0.5);
        }
        ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
        ctx.strokeStyle = s.color; ctx.globalAlpha = alpha * 0.28; ctx.lineWidth = (s.width || 2) * 3.0; ctx.lineCap = 'round'; ctx.stroke();
        ctx.strokeStyle = s.soft || s.color; ctx.globalAlpha = alpha * 0.88; ctx.lineWidth = s.width || 1.8; ctx.stroke();
      }
    }
    ctx.restore();
  }
}
