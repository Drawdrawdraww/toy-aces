// Small synthesized sounds, so the game needs no audio files.
export class Sound {
  constructor() { this.ctx = null; this.enabled = true; }
  unlock() {
    if (this.ctx || !this.enabled) { this.ctx?.resume?.(); return; }
    try {
      const C = window.AudioContext || window.webkitAudioContext; this.ctx = new C();
      const c = this.ctx; this.master = c.createGain(); this.master.gain.value = 0.6; this.master.connect(c.destination);
      // engine: two buzzing oscillators through a filter
      this.eg = c.createGain(); this.eg.gain.value = 0; this.ef = c.createBiquadFilter(); this.ef.type = 'lowpass'; this.ef.frequency.value = 900;
      this.o1 = c.createOscillator(); this.o1.type = 'sawtooth'; this.o2 = c.createOscillator(); this.o2.type = 'square';
      this.o1.connect(this.ef); this.o2.connect(this.ef); this.ef.connect(this.eg); this.eg.connect(this.master); this.o1.start(); this.o2.start();
      // noise buffer for guns and explosions
      const len = c.sampleRate; this.noise = c.createBuffer(1, len, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { this.ctx = null; }
  }
  engine(thr, speed) {
    if (!this.ctx) return; const t = this.ctx.currentTime, on = this.enabled ? 1 : 0;
    const f = 70 + thr * 95 + speed * 6;
    this.o1.frequency.setTargetAtTime(f, t, 0.1); this.o2.frequency.setTargetAtTime(f * 1.505, t, 0.1);
    this.eg.gain.setTargetAtTime(on * (0.025 + thr * 0.035), t, 0.15); this.ef.frequency.setTargetAtTime(500 + thr * 1200, t, 0.2);
  }
  burst(dur, freq, q, vol, type = 'bandpass') {
    if (!this.ctx || !this.enabled) return; const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
    return f;
  }
  tone(f1, f2, dur, vol) {
    if (!this.ctx || !this.enabled) return; const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain(); o.type = 'sine';
    o.frequency.setValueAtTime(f1, t); o.frequency.linearRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  lockTone() { this.tone(880, 1320, 0.12, 0.12); setTimeout(() => this.tone(1320, 1320, 0.1, 0.1), 130); }
  unlockTone() { this.tone(700, 420, 0.15, 0.06); }
  rocket(v = 1) { const f = this.burst(0.9, 500, 0.6, 0.35 * v, 'lowpass'); if (f) f.frequency.exponentialRampToValueAtTime(2400, this.ctx.currentTime + 0.6); }
  warn() { this.tone(1500, 1500, 0.06, 0.09); }
  gun(v = 1) { this.burst(0.07, 1800, 0.8, 0.22 * v); }
  hit() { this.burst(0.05, 3200, 4, 0.25); }
  hurt() { this.burst(0.12, 600, 1, 0.3); }
  boom(dist = 2) {
    const v = Math.max(0.15, 1 - dist / 12); const f = this.burst(1.4, 900, 0.7, 0.9 * v, 'lowpass');
    if (f) f.frequency.exponentialRampToValueAtTime(90, this.ctx.currentTime + 1.2);
  }
}
