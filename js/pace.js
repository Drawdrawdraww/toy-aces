// Keeps the game smooth without leaving it blurry. It watches how long frames really take and moves along a ladder of picture
// sizes: down when the device can't keep up, and back up as soon as it can. When a smaller picture doesn't make frames come any
// faster, the picture was never the problem (a battery saver holding pages to 30 frames, or a busy processor): it goes straight back.
const STEP = 0.87, SLOW = 22, SMOOTH = 18.4;
const mid = L => L.slice().sort((a, b) => a - b)[L.length >> 1];

export class Pace {
  // on: { size(k), refl(on), vol(on), thin() -> true if there was something left to thin out }
  constructor({ top, floor, refl, on, start = 0, now = () => performance.now() }) {
    this.on = on; this.now = now; const L = this.L = []; let r = refl, v = true, k = top;
    for (; k > floor * 0.97 || !L.length; k *= STEP) { L.push({ k, r, v }); if (k <= 1.01 && r) L.push({ k, r: r = false, v }); if (k <= 0.88 && v) L.push({ k, r, v: v = false }); } // the mirror in the floor goes before the picture gets coarse, the light shafts nearly last
    this.i = 0; this.wall = 0; this.again = 0; this.waits = 0; this.ban = new Map(); this.fps = 0; this.clear(); this.set(this.near(start || top));
  }
  near(k) { let b = 0; this.L.forEach((q, i) => { if (q.k >= k * 0.94) b = i; }); while (b > 0 && this.L[b - 1].k === this.L[b].k) b--; return b; } // the last rung that is at least this sharp
  clear() { this.F = []; this.jolts = 0; this.last = 0; this.skip = 8; this.good = 0; }
  fresh() { this.ban.clear(); this.waits = 0; this.again = this.now() + 20000; this.trial = null; this.clear(); } // another room, another mode: everything may be tried again
  get k() { return this.L[this.i].k; }
  set(i) { i = Math.max(0, Math.min(this.L.length - 1, i)); const a = this.L[this.i], b = this.L[i]; this.i = i; if (!this.ready || a.k !== b.k) this.on.size(b.k); if (!this.ready || a.r !== b.r) this.on.refl(b.r); if (!this.ready || a.v !== b.v) this.on.vol(b.v); this.ready = true; this.F = []; this.jolts = 0; this.skip = 8; }
  // once for every picture the browser shows. Call it before drawing
  frame(t) {
    const d = t - this.last; this.last = t; if (d <= 0 || d > 1e4) { this.F = []; return; } if (this.skip > 0) { this.skip--; return; }
    if (d > 180) { if (++this.jolts > 4) this.F.push(d); return; } /* loading something, not a slow device */ this.F.push(d); let s = 0; for (const q of this.F) s += q; if (this.F.length >= 24 && s > 850) { const m = mid(this.F); this.F = []; this.jolts = 0; this.fps = 1000 / m; this.judge(m); }
  }
  judge(m) {
    if (this.wall && m < this.wall * 0.85) { this.wall = 0; this.waits = 0; this.ban.clear(); } // the saver is off again
    const T = this.trial, slow = m > Math.max(SLOW, this.wall * 1.22), smooth = m < Math.max(SMOOTH, this.wall * 1.08), t = this.now();
    if (T?.up) { // went up: is it still smooth?
      if (m > Math.max(SMOOTH, this.wall) * 1.08 && m > T.m * 1.08) { const b = this.ban.get(T.from - 1) || { n: 0 }; this.ban.set(T.from - 1, { n: b.n + 1, t: t + Math.min(240, 15 * 2 ** b.n) * 1000 }); this.trial = null; this.good = 0; this.set(T.from); return; }
      if (++T.n >= 2) this.trial = null; return;
    }
    if (T) { // went down: did it help?
      if (m < T.m * 0.93) { this.trial = null; this.real = true; }
      else if (this.L[this.i].k > this.L[T.from].k * 0.7 && this.i < this.L.length - 1) { this.set(this.i + 2); return; }
      else { this.real = false; this.wall = Math.min(m, T.m); this.again = t + Math.min(480, 45 * 2 ** this.waits++) * 1000; this.trial = null; this.good = 0; this.set(T.from); return; }
    }
    if (slow) { this.good = 0; if (this.real && this.k <= 1.01 && this.on.thin()) { this.skip = 8; return; } if (this.i >= this.L.length - 1) return; const n = Math.max(1, Math.min(3, Math.round(Math.log(Math.max(16.7, this.wall) / m) / Math.log(STEP * STEP)))); this.trial = { from: this.i, m }; this.set(this.i + n); return; }
    if (this.wall && t > this.again && this.i < this.L.length - 1) { this.good = 0; this.trial = { from: this.i, m }; this.set(this.i + 3); return; } // is it still not the picture? Asked less and less often
    if (!smooth) { this.good = 0; return; }
    if (++this.good >= 3 && this.i > 0 && t > (this.ban.get(this.i - 1)?.t || 0)) { this.good = 1; this.trial = { up: 1, from: this.i, m, n: 0 }; this.set(this.i - 1); }
  }
}
