import { clamp, damp } from '../utils/math.js';

/**
 * Единый источник «направления взгляда» для Луны и светлячков:
 * мышь → гироскоп (по разрешению) → плавная автономная анимация.
 * Значения нормализованы в диапазоне [-1, 1].
 */
export class Input {
  constructor(stage) {
    this.stage = stage;
    this.value = { x: 0, y: 0, strength: 0 };
    this.gyro = { active: false, x: 0, y: 0, baseBeta: null };
    this._onOrient = this._onOrient.bind(this);
    this.object = null;
  }

  get supportsGyro() {
    return typeof window.DeviceOrientationEvent !== 'undefined' && this.stage.quality.coarse;
  }

  /** Вызывается только по нажатию пользователя (iOS требует жест). */
  async enableGyro() {
    try {
      const DOE = window.DeviceOrientationEvent;
      if (typeof DOE.requestPermission === 'function') {
        const res = await DOE.requestPermission();
        if (res !== 'granted') return false;
      }
      window.addEventListener('deviceorientation', this._onOrient, { passive: true });
      this.gyro.active = true;
      this.gyro.baseBeta = null;
      return true;
    } catch {
      return false;
    }
  }

  disableGyro() {
    window.removeEventListener('deviceorientation', this._onOrient);
    this.gyro.active = false;
  }

  _onOrient(e) {
    if (e.gamma == null || e.beta == null) return;
    if (this.gyro.baseBeta === null) this.gyro.baseBeta = e.beta;
    this.gyro.x = clamp(e.gamma / 30, -1, 1);
    this.gyro.y = clamp(-(e.beta - this.gyro.baseBeta) / 25, -1, 1);
  }

  update(dt, t) {
    const p = this.stage.pointer;
    let tx, ty, ts;
    this.value.active = true; // есть реальный «курсор» (мышь, палец или наклон)
    if (this.gyro.active) {
      tx = this.gyro.x; ty = this.gyro.y; ts = 1;
    } else if ((p.type === 'mouse' && p.inside) || (p.type !== 'mouse' && performance.now() - (p.time || 0) < 1400)) {
      tx = p.x; ty = p.y; ts = 1;
    } else {
      this.value.active = false;
      // автономное движение: медленная фигура Лиссажу
      tx = Math.sin(t * 0.21) * 0.55;
      ty = Math.sin(t * 0.16 + 1.3) * 0.35;
      ts = 0.55;
    }
    const v = this.value;
    v.rx = tx; // без сглаживания — для частиц, которым нужна мгновенная реакция
    v.ry = ty;
    v.x = damp(v.x, tx, 4, dt);
    v.y = damp(v.y, ty, 4, dt);
    v.strength = damp(v.strength, ts, 2, dt);
  }

  get() { return this.value; }

  dispose() { this.disableGyro(); }
}
