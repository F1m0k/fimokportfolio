const STORAGE_KEY = 'fimok-sound';

/**
 * Мягкие синты интерфейса на Web Audio: никаких файлов, всё генерируется.
 * Контекст создаётся только после первого жеста пользователя.
 */
export class Audio {
  constructor() {
    this.ctx = null;
    let saved = null;
    try { saved = localStorage.getItem(STORAGE_KEY); } catch { /* приватный режим */ }
    this.enabled = saved !== 'off';
    this._unlock = this._unlock.bind(this);
    window.addEventListener('pointerdown', this._unlock, { capture: true, passive: true });
    window.addEventListener('keydown', this._unlock, { capture: true });
    this._last = 0;
  }

  _unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.55 : 0;
      // мягкий «тёплый» фильтр на всё
      this.lp = this.ctx.createBiquadFilter();
      this.lp.type = 'lowpass';
      this.lp.frequency.value = 3800;
      this.master.connect(this.lp).connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setEnabled(on) {
    this.enabled = on;
    try { localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off'); } catch { /* ignore */ }
    if (this.master) this.master.gain.setTargetAtTime(on ? 0.55 : 0, this.ctx.currentTime, 0.05);
  }

  _ok() { return this.enabled && this.ctx && this.ctx.state === 'running'; }

  /** Одна мягкая нота: синус + треугольник, плавная атака и затухание. */
  _note(freq, { at = 0, dur = 0.35, vol = 0.12, type = 'sine', detune = 6 } = {}) {
    const ctx = this.ctx;
    const t = ctx.currentTime + at;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.master);
    [[type, 0], ['triangle', detune]].forEach(([tp, dt], i) => {
      const o = ctx.createOscillator();
      o.type = tp;
      o.frequency.value = freq;
      o.detune.value = dt;
      const og = ctx.createGain();
      og.gain.value = i ? 0.35 : 1;
      o.connect(og).connect(g);
      o.start(t);
      o.stop(t + dur + 0.05);
    });
  }

  /** Лёгкий «тик» при наведении (не чаще раза в 60 мс). */
  tick() {
    if (!this._ok()) return;
    const now = performance.now();
    if (now - this._last < 60) return;
    this._last = now;
    this._note(1320, { dur: 0.08, vol: 0.035 });
  }

  /** Нажатие кнопки. */
  click() { if (this._ok()) this._note(660, { dur: 0.16, vol: 0.08 }); }

  /** Выбор варианта: две ноты вверх. */
  select(on = true) {
    if (!this._ok()) return;
    if (on) { this._note(587, { dur: 0.2, vol: 0.08 }); this._note(880, { at: 0.06, dur: 0.28, vol: 0.07 }); }
    else { this._note(523, { dur: 0.18, vol: 0.06 }); this._note(392, { at: 0.05, dur: 0.22, vol: 0.05 }); }
  }

  /** Переход шага: мягкий «вжух» из отфильтрованного шума. */
  step(dir = 1) {
    if (!this._ok()) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const len = 0.28;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * len), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((i / d.length) * Math.PI);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(dir > 0 ? 500 : 1800, t);
    bp.frequency.exponentialRampToValueAtTime(dir > 0 ? 1800 : 500, t + len);
    const g = ctx.createGain();
    g.gain.value = 0.09;
    src.connect(bp).connect(g).connect(this.master);
    src.start(t);
  }

  /** Открытие конструктора / итог: мягкий аккорд. */
  chord() {
    if (!this._ok()) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this._note(f, { at: i * 0.05, dur: 1.1, vol: 0.05 }));
  }

  dispose() {
    window.removeEventListener('pointerdown', this._unlock, { capture: true });
    window.removeEventListener('keydown', this._unlock, { capture: true });
    this.ctx?.close();
  }
}
