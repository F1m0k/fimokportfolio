import { CONFIG } from '../config.js';

/**
 * Сценарий секции проектов:
 * появление клинка → захват → появление коробок → удар → окно проекта → коробка возвращается.
 * Запускается один раз: по кнопке или при прокрутке (что произойдёт раньше).
 */
export class ProjectsExperience {
  constructor({ stage, blade, boxes, effects, audio, panel, arenaEl, grabZone, hintEl, takeBtn, keysEl }) {
    Object.assign(this, { stage, blade, boxes, effects, audio, panel, arenaEl, grabZone, hintEl, takeBtn, keysEl });
    this.state = 'idle';
    this.started = false;
    this.object = null;
    this.hintText = hintEl.querySelector('.hint__text');
    this.touch = stage.quality.coarse;
    this.drag = null;
    this.current = null;

    this.takeBtn.textContent = CONFIG.arena.takeButton;
    this.takeBtn.addEventListener('click', () => this.take());

    this._bindGrab();
    this._onDown = this._onDown.bind(this);
    this._onUp = this._onUp.bind(this);
    window.addEventListener('pointerdown', this._onDown, { passive: true });
    window.addEventListener('pointerup', this._onUp, { passive: true });
  }

  /* ---------- запуск ---------- */

  start() {
    if (this.started) return;
    if (!this.blade.ready) {
      if (this.blade.failed) this.take(); // модель не загрузилась: сразу к коробкам
      else this.pending = true;          // ещё грузится: стартуем, как только будет готова
      return;
    }
    this.started = true;
    this.pending = false;
    this.state = 'appearing';
    this.audio.play('bladeAppear', { volume: 0.6 });
    this.blade.appear();
    this.stage.wake();
    setTimeout(() => {
      if (this.state !== 'appearing') return;
      this.state = 'await';
      this._hint(this.touch ? CONFIG.arena.hints.waitTouch : CONFIG.arena.hints.waitMouse);
      this.grabZone.hidden = false;
      this.takeBtn.hidden = false;
    }, (this.stage.quality.reducedMotion ? 0.6 : CONFIG.scene.blade.appearDuration) * 1000 * 0.8);
  }

  /* ---------- захват клинка ---------- */

  _bindGrab() {
    const z = this.grabZone;
    z.addEventListener('pointerdown', (e) => {
      if (this.state !== 'await') return;
      e.preventDefault();
      try { z.setPointerCapture(e.pointerId); } catch { /* указатель уже отпущен */ }
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dist: 0 };
      z.classList.add('is-grabbing');
      document.body.classList.add('cursor-grabbing');
      this.blade.grab();
      this.audio.play('click', { volume: 0.35, rate: 0.8 });
    });
    z.addEventListener('pointermove', (e) => {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      this.drag.dist = Math.hypot(e.clientX - this.drag.x, e.clientY - this.drag.y);
      if (this.drag.dist > (this.touch ? 36 : 48)) this.take();
    });
    const end = (e) => {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      this.drag = null;
      z.classList.remove('is-grabbing');
      document.body.classList.remove('cursor-grabbing');
      if (this.state === 'await' && e.type === 'pointerup') {
        // короткое касание/клик по клинку тоже его берёт — на телефоне так удобнее
        this.take();
        return;
      }
      if (this.state === 'await') {
        this.blade.release();
        // подсказка «дышит», если отпустили слишком рано
        this.hintEl.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 380, easing: 'ease-out' });
      }
    };
    z.addEventListener('pointerup', end);
    z.addEventListener('pointercancel', end);
  }

  take() {
    if (this.state === 'armed' || this.state === 'strike' || this.state === 'panel') return;
    this.started = true;
    this.state = 'armed';
    this.grabZone.hidden = true;
    this.takeBtn.hidden = true;
    document.body.classList.remove('cursor-grabbing');
    if (this.blade.ready) {
      if (this.blade.state === 'hidden') { this.blade.object.visible = true; this.blade.state = 'idle'; }
      this.blade.wield();
      this.audio.play('grab', { volume: 0.55 });
      this.stage.shake(0.025);
    }
    this.boxes.appear(this.audio);
    this._buildKeys();
    setTimeout(() => this._hint(this.touch ? CONFIG.arena.hints.armedTouch : CONFIG.arena.hints.armedMouse), 500);
  }

  _buildKeys() {
    this.keysEl.innerHTML = '';
    this.boxes.items.forEach((b) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = `Разбить коробку: ${b.project.title}`;
      btn.addEventListener('click', (e) => { e.stopPropagation(); this.strike(b); });
      this.keysEl.appendChild(btn);
    });
  }

  /* ---------- удар ---------- */

  /*
   * Тап/клик по коробке. Слушаем pointerdown/pointerup, а не click:
   * iOS Safari не отправляет click по «некликабельным» элементам до window,
   * поэтому на iPhone удар раньше не срабатывал. Сдвиг пальца > порога — это прокрутка, не тап.
   */
  _onDown(e) {
    if (!e.isPrimary) return;
    this._tap = { x: e.clientX, y: e.clientY, t: performance.now() };
  }

  _onUp(e) {
    const tap = this._tap;
    this._tap = null;
    if (!tap || !e.isPrimary) return;
    const moved = Math.hypot(e.clientX - tap.x, e.clientY - tap.y);
    if (moved > (e.pointerType === 'mouse' ? 8 : 16) || performance.now() - tap.t > 800) return;
    if (this.state !== 'armed' || this.panel.isOpen) return;
    if (e.target.closest('a, button, input, .panel, .header')) return;
    this.stage._onPointer(e); // координаты именно точки отпускания
    const box = this.boxes.pick();
    if (box) this.strike(box);
  }

  strike(box) {
    if (this.state !== 'armed' || box.state !== 'idle') return;
    this.state = 'strike';
    this.current = box;
    this.boxes.setHovered(null);
    document.body.classList.remove('cursor-pointer');
    const center = this.boxes.worldCenter(box);
    this.audio.play('swing', { volume: 0.7 });
    const impact = () => {
      const dir = center.x > 0 ? 1 : -1;
      this.boxes.breakBox(box);
      this.effects.burst(center, box.size, box.home.y - box.size * 0.5, dir);
      this.audio.play('hit', { volume: 0.8 });
      this.audio.play('break', { volume: 0.55, delay: 0.02, duration: 2.4 });
      this.stage.shake(0.05 * box.size + 0.02);
      setTimeout(() => this._open(box), this.stage.quality.reducedMotion ? 250 : 720);
    };
    if (this.blade.ready && this.blade.state !== 'hidden') this.blade.strike(center, box.size, impact);
    else impact();
  }

  _open(box) {
    this.state = 'panel';
    this.audio.chime();
    this.stage.panelOpen = true;
    this.panel.open(box.project, box.index, this.boxes.items.length);
  }

  /** Вызывается панелью при закрытии. */
  onPanelClose() {
    this.stage.panelOpen = false;
    this.stage.wake();
    const box = this.current;
    this.current = null;
    setTimeout(() => {
      if (box) this.boxes.respawn(box);
      this.state = 'armed';
    }, 280);
  }

  _hint(text) {
    this.hintText.textContent = text;
    this.hintEl.classList.add('is-on');
  }

  /* ---------- кадр ---------- */

  update() {
    if (!this.stage.visible.arena) {
      if (!this.grabZone.hidden) this.grabZone.style.transform = 'translate3d(-9999px, 0, 0)';
      return;
    }
    if (this.state === 'await' && !this.grabZone.hidden) {
      const r = this.blade.screenRect();
      if (r) {
        const pad = this.touch ? 28 : 16;
        const w = Math.max(r.w + pad * 2, 88);
        const h = Math.max(r.h + pad * 2, 120);
        const s = this.grabZone.style;
        s.width = w + 'px';
        s.height = h + 'px';
        s.transform = `translate3d(${r.x + r.w / 2 - w / 2}px, ${r.y + r.h / 2 - h / 2}px, 0)`;
      }
    }
    if (this.state === 'armed' && this.stage.pointer.type === 'mouse' && this.stage.pointer.inside) {
      const box = this.boxes.pick();
      if (box !== this.boxes.hovered) {
        this.boxes.setHovered(box);
        document.body.classList.toggle('cursor-pointer', !!box);
      }
    }
  }

  dispose() {
    window.removeEventListener('pointerdown', this._onDown);
    window.removeEventListener('pointerup', this._onUp);
  }
}
