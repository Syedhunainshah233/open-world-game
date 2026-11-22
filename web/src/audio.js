// Tiny synthesized sound effects, no audio files needed.
export class Audio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.muted = false;
    this.engine = null;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.5;
        this.master.connect(this.ctx.destination);
        const len = this.ctx.sampleRate * 0.5;
        this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const ch = this.noise.getChannelData(0);
        for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      } catch (e) {
        this.ctx = null;
        return;
      }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  get ok() {
    return this.ctx && this.enabled && !this.muted;
  }

  setMuted(m) {
    this.muted = m;
    if (this.ctx) {
      if (m) this.ctx.suspend().catch(() => {});
      else if (this.enabled) this.ctx.resume().catch(() => {});
    }
  }

  setEnabled(e) {
    this.enabled = e;
    if (!e) this.stopEngine();
  }

  tone(freq, dur, type = 'sine', vol = 0.3, when = 0, slide = 0) {
    if (!this.ok) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  burst(dur, vol, cutoff) {
    if (!this.ok) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t);
    s.stop(t + dur + 0.02);
  }

  shot(kind = 'pistol', far = false) {
    const v = far ? 0.25 : 0.7;
    if (kind === 'shotgun') this.burst(0.35, v, 1400);
    else if (kind === 'sniper') {
      this.burst(0.5, v * 1.1, 1200);
      this.tone(90, 0.3, 'sine', 0.3);
    }
    else if (kind === 'rifle') this.burst(0.12, v * 0.8, 2600);
    else this.burst(0.18, v, 2000);
  }

  hit() {
    this.tone(160, 0.15, 'square', 0.18, 0, -80);
  }

  coin() {
    this.tone(880, 0.09, 'square', 0.12);
    this.tone(1320, 0.14, 'square', 0.12, 0.08);
  }

  reload() {
    this.tone(300, 0.06, 'square', 0.12);
    this.tone(220, 0.08, 'square', 0.12, 0.35);
    this.tone(500, 0.05, 'square', 0.14, 0.7);
  }

  hitmark(kill) {
    this.tone(kill ? 1400 : 1100, 0.05, 'square', 0.1);
  }

  click() {
    this.tone(600, 0.05, 'triangle', 0.15);
  }

  success() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.22, i * 0.11));
  }

  fail() {
    [392, 330, 262].forEach((f, i) => this.tone(f, 0.25, 'sawtooth', 0.12, i * 0.16));
  }

  horn() {
    this.tone(420, 0.35, 'square', 0.12);
    this.tone(520, 0.35, 'square', 0.08);
  }

  engineUpdate(speed) {
    if (!this.ok) {
      this.stopEngine();
      return;
    }
    if (!this.engine) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 400;
      o.type = 'sawtooth';
      g.gain.value = 0.0;
      o.connect(f).connect(g).connect(this.master);
      o.start();
      this.engine = { o, g };
    }
    const s = Math.min(1, Math.abs(speed) / 35);
    const t = this.ctx.currentTime;
    this.engine.o.frequency.setTargetAtTime(45 + s * 110, t, 0.1);
    this.engine.g.gain.setTargetAtTime(0.05 + s * 0.06, t, 0.1);
  }

  stopEngine() {
    if (this.engine) {
      try {
        this.engine.o.stop();
      } catch (e) {
        /* already stopped */
      }
      this.engine = null;
    }
  }
}
