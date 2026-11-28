export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => clamp((v - a) / (b - a), 0, 1);

/** Кадронезависимое сглаживание: lambda — «скорость» догоняния. */
export const damp = (current, target, lambda, dt) => lerp(current, target, 1 - Math.exp(-lambda * dt));

export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);

export const ease = {
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  outQuart: (t) => 1 - Math.pow(1 - t, 4),
  outExpo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  inQuad: (t) => t * t,
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outBack: (t, s = 1.4) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2),
};

/**
 * Простые твины на общем тикере сцены (без лишних RAF).
 * tween({ duration, ease, update(t), complete() })
 */
export class Tweens {
  constructor() { this.list = []; }
  add({ duration, delay = 0, ease: e = ease.outCubic, update, complete }) {
    const tw = { t: -delay, duration, e, update, complete, dead: false };
    this.list.push(tw);
    return tw;
  }
  get active() { return this.list.length > 0; }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const tw = this.list[i];
      if (tw.dead) { this.list.splice(i, 1); continue; }
      tw.t += dt;
      if (tw.t < 0) continue;
      const k = Math.min(1, tw.t / tw.duration);
      tw.update?.(tw.e(k), k);
      if (k >= 1) {
        this.list.splice(i, 1);
        tw.complete?.();
      }
    }
  }
}
