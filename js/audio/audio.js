import { CONFIG } from '../config.js';

const STORAGE_KEY = 'fimok-sound';

/**
 * Звук: Web Audio API.
 * Контекст создаётся только после первого жеста пользователя: на загрузке ничего не звучит.
 * Файлы из архива декодируются один раз; недостающие звуки синтезируются.
 */
export class Audio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.buffers = new Map();
    this.loading = null;
    let saved = null;
    try { saved = localStorage.getItem(STORAGE_KEY); } catch { /* приватный режим */ }
    this.enabled = saved !== 'off';
    this._unlock = this._unlock.bind(this);
    window.addEventListener('pointerdown', this._unlock, { capture: true, passive: true });
    window.addEventListener('keydown', this._unlock, { capture: true });
  }

  _unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.8 : 0;
      this.master.connect(this.ctx.destination);
      this._load();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  /** Заранее скачиваем файлы (без AudioContext), чтобы после первого жеста звук был готов. */
  prefetch() {
    if (this.raw) return this.raw;
    this.raw = Promise.all(Object.entries(CONFIG.assets.sounds).map(async ([name, url]) => {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(res.status);
        return [name, await res.arrayBuffer()];
      } catch (err) {
        console.warn('[audio] не удалось загрузить', name, err);
        return [name, null];
      }
    }));
    return this.raw;
  }

  _load() {
    if (this.loading) return this.loading;
    this.loading = this.prefetch().then((list) => Promise.all(list.map(async ([name, data]) => {
      if (!data) return;
      try {
        const buf = await this.ctx.decodeAudioData(data);
        this.buffers.set(name, buf);
      } catch (err) {
        console.warn('[audio] не удалось декодировать', name, err);
      }
    })));
    return this.loading;
  }

  setEnabled(on) {
    this.enabled = on;
    try { localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off'); } catch { /* ignore */ }
    if (this.master) {
      const t = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(t);
      this.master.gain.setTargetAtTime(on ? 0.8 : 0, t, 0.05);
    }
  }

  /** Проиграть файл из архива. */
  play(name, { volume = 1, rate = 1, delay = 0, offset = 0, duration } = {}) {
    if (!this.enabled || !this.ctx) return;
    const buf = this.buffers.get(name);
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = volume;
    src.connect(g).connect(this.master);
    const t = this.ctx.currentTime + delay;
    if (duration) {
      g.gain.setValueAtTime(volume, t + duration * 0.7);
      g.gain.linearRampToValueAtTime(0.0001, t + duration);
      src.start(t, offset, duration);
    } else src.start(t, offset);
  }

  /** Мягкий «золотой» аккорд при открытии проекта (синтез). */
  chime({ volume = 0.22 } = {}) {
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(volume, t + 0.03);
    out.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 5200;
    out.connect(lp).connect(this.master);
    [659.25, 987.77, 1318.5, 1975.5].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = i === 0 ? 'triangle' : 'sine';
      o.frequency.value = f;
      g.gain.value = [0.5, 0.32, 0.2, 0.08][i];
      o.connect(g).connect(out);
      o.start(t + i * 0.035);
      o.stop(t + 1.7);
    });
  }

  /** Глухой удар коробки о «пол» при появлении (синтез). */
  thud({ volume = 0.35, delay = 0 } = {}) {
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.22);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(volume, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.32);
  }

  /** Помпа дробовика: два металлических щелчка «клац-клац» (шум через полосовой фильтр). */
  pump({ volume = 0.5, delay = 0 } = {}) {
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx;
    [0, 0.17].forEach((dt, i) => {
      const t = ctx.currentTime + delay + dt;
      const len = 0.06;
      const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * len), ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let k = 0; k < d.length; k++) d[k] = (Math.random() * 2 - 1) * Math.pow(1 - k / d.length, 3);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = i ? 2400 : 1500;
      bp.Q.value = 2.2;
      const g = ctx.createGain();
      g.gain.value = volume * (i ? 0.9 : 1);
      src.connect(bp).connect(g).connect(this.master);
      src.start(t);
      // низкий «удар» металла о металл
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.frequency.setValueAtTime(i ? 320 : 220, t);
      o.frequency.exponentialRampToValueAtTime(90, t + 0.05);
      og.gain.setValueAtTime(volume * 0.5, t);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      o.connect(og).connect(this.master);
      o.start(t);
      o.stop(t + 0.08);
    });
  }

  /** Гильза падает: два коротких звонких «динь». */
  shell({ volume = 0.18, delay = 0.45 } = {}) {
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx;
    [0, 0.11].forEach((dt, i) => {
      const t = ctx.currentTime + delay + dt;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = i ? 2900 : 3400;
      g.gain.setValueAtTime(volume * (i ? 0.6 : 1), t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(g).connect(this.master);
      o.start(t);
      o.stop(t + 0.13);
    });
  }

  dispose() {
    window.removeEventListener('pointerdown', this._unlock, { capture: true });
    window.removeEventListener('keydown', this._unlock, { capture: true });
    this.ctx?.close();
  }
}
