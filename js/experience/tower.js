import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { clamp, lerp, damp, ease } from '../utils/math.js';

const sm = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();

// ключевые кадры для ПК: [прогресс, сдвиг по X (доля кадра), опускание основания (доля кадра), глубина, масштаб]
const DESKTOP_KEYS = [
  [0.0, 0.0, 0.5, -16, 0.7],    // вдали, в тумане
  [0.17, 0.2, 0.5, -2.6, 0.76], // вышка целиком
  [0.36, 0.2, 1.02, -1.2, 1.2], // наезд на будку с фонарём — «Кто я»
  [0.56, 0.24, 0.62, -2.4, 0.86], // отъезд: коробки кружат — «Что делаю»
  [0.74, 0.17, 0.8, -1.4, 1.02],  // к опорам и лестнице — «Подход»
  [0.9, 0.3, 0.43, -4.6, 0.86],   // финал: вышка сбоку
  [1.0, 0.3, 0.43, -4.6, 0.86],
];

/**
 * Сценарий секции «Вышка» — всё управляется прокруткой:
 *   0.00–0.17  вышка выплывает из тумана (зум)
 *   0.12–0.80  вышка поворачивается, сменяются главы биографии, из будки вылетают коробки
 *   0.78–0.92  вышка уходит вбок, коробки выстраиваются перед зрителем
 *   0.82–1.00  дробовик: взять, прицелиться, выстрелить — внутри проект
 * Прокрутка вверх отматывает всё назад.
 */
export class TowerExperience {
  constructor(o) {
    Object.assign(this, o);
    this.object = null;
    this.cfg = CONFIG.tower;
    this.p = 0;
    this.pRaw = 0;
    this.touch = this.stage.quality.coarse;
    this.chapterEls = [...this.chaptersEl.children];
    this.indexEls = [...this.indexEl.children];
    this.chapterV = this.chapterEls.map(() => -1);
    this.activeChapter = -1;
    this.state = 'idle'; // idle | shooting | panel
    this.current = null;
    this.vars = {};
    this.reticleOn = false;
    this.hintKey = '';
    this.shotgun.onPump = () => this.audio.pump({ volume: 0.45 });

    this.takeBtn.textContent = this.cfg.takeButton;
    this.takeBtn.addEventListener('click', () => this.take());
    this.grabZone.addEventListener('click', () => this.take());
    this._buildKeys();

    this._onDown = this._onDown.bind(this);
    this._onUp = this._onUp.bind(this);
    window.addEventListener('pointerdown', this._onDown, { passive: true });
    window.addEventListener('pointerup', this._onUp, { passive: true });
    this.measure();
  }

  measure() {
    this.secTop = this.sectionEl.offsetTop;
    this.secH = this.sectionEl.offsetHeight;
  }

  resize() { this.measure(); }

  /* ---------- прокрутка → прогресс ---------- */

  _scroll() {
    const y = window.scrollY;
    const vh = window.innerHeight;
    const run = Math.max(1, this.secH - vh);
    this.pRaw = clamp((y - this.secTop) / run, 0, 1);
    this.enter = clamp((y - this.secTop + vh) / vh, 0, 1);
    // выход из секции: вышка опускается в туман, коробки и дробовик растворяются
    this.exit = clamp((y - (this.secTop + run)) / (vh * 0.3), 0, 1);
    const pinTop = clamp(y, this.secTop, this.secTop + run);
    const st = this.stage;
    // мировая Y центра закреплённого экрана: пока секция закреплена, он «приклеен» к камере
    this.pinY = -y * st.wpp - (pinTop - y + vh / 2 - st.viewH / 2) * st.wpp;
    this.camBase = -y * st.wpp;
  }

  /**
   * Мировая Y центра закреплённого экрана для объекта на глубине z.
   * Смещение секции от камеры задано на плоскости z = 0; дальние объекты должны
   * смещаться меньше (перспектива), иначе, пока секция не закреплена, вышка «всплывает» на первом экране.
   */
  anchorY(z) {
    const camZ = CONFIG.scene.cameraZ;
    return this.camBase + (this.pinY - this.camBase) * ((camZ - z) / camZ);
  }

  _setVar(name, v) {
    const s = v.toFixed(4);
    if (this.vars[name] === s) return;
    this.vars[name] = s;
    document.documentElement.style.setProperty(name, s);
  }

  /* ---------- главы ---------- */

  _chapters(p) {
    let active = -1;
    this.cfg.chapters.forEach((c, i) => {
      const fi = i === 0 ? 1 : sm((p - c.from) / 0.035); // первая глава видна сразу при входе
      const fo = 1 - sm((p - (c.to - 0.035)) / 0.035);
      const v = Math.round(Math.min(fi, fo) * 1000) / 1000;
      if (v > 0.5) active = i;
      if (v !== this.chapterV[i]) {
        this.chapterV[i] = v;
        const el = this.chapterEls[i];
        el.style.setProperty('--v', v);
        el.classList.toggle('is-on', v > 0);
      }
    });
    if (active !== -1 && active !== this.activeChapter) {
      this.activeChapter = active;
      this.indexEls.forEach((li, i) => li.classList.toggle('is-on', i === active));
    }
  }

  /* ---------- вышка ---------- */

  _towerPose(p) {
    const st = this.stage;
    const por = st.portrait;
    const tc = CONFIG.scene.tower;
    const f = sm((p - 0.78) / 0.14);
    const turn = sm((p - 0.12) / 0.68);
    // картина Tilt Brush дорисована только с части ракурсов — вращаем в пределах «красивой» дуги
    const r = -0.6 - 1.5 * turn + f * 0.25;
    let fx, bf, z, s;
    if (por) {
      const a = sm(p / 0.17);
      z = lerp(lerp(-16, -2.2, ease.outCubic(a)), -4.2, f);
      s = lerp(lerp(0.7, 0.46, a), 0.42, f);
      fx = lerp(0, 0.24, f);
      bf = 0.5;
    } else {
      // ПК: «операторская» раскладка — камера подъезжает к разным частям вышки по главам
      const K = DESKTOP_KEYS;
      let i = 0;
      while (i < K.length - 2 && p > K[i + 1][0]) i++;
      const A = K[i], B = K[i + 1];
      const k = sm((p - A[0]) / (B[0] - A[0]));
      fx = lerp(A[1], B[1], k);
      bf = lerp(A[2], B[2], k);
      z = lerp(A[3], B[3], k);
      s = lerp(A[4], B[4], k);
    }
    const vis = st.visibleAt(z);
    const x = fx * vis.w;
    const base = this.anchorY(z) - vis.h * bf - (this.exit || 0) * vis.h * 1.8;
    return { x, y: base, z, s, r };
  }

  /* ---------- коробки ---------- */

  _boxes(p, t) {
    const st = this.stage;
    const por = st.portrait;
    const tw = this.tower;
    const items = this.boxes.items;
    const n = items.length;
    const H = tw.height * tw.cur.s;
    const f = sm((p - 0.8) / 0.1);
    const finalSize = Math.min(CONFIG.scene.boxes.size, por ? st.visW0 * 0.27 : st.visW0 * 0.075 + 0.12);
    tw.cabWorld(_c);
    for (let i = 0; i < n; i++) {
      const b = items[i];
      const em = 0.26 + i * (0.34 / n);
      const q = sm((p - em) / 0.09);
      // орбита вокруг вышки
      const ang = (i / n) * Math.PI * 2 + t * 0.22 + tw.cur.r * 0.4;
      const R = H * 0.55;
      _a.set(
        tw.cur.x + Math.cos(ang) * R,
        tw.cur.y + H * (0.42 + 0.1 * Math.sin(i * 1.7)),
        tw.cur.z + Math.sin(ang) * R * 0.7,
      );
      // вылет из будки по дуге
      const k = ease.outCubic(q);
      _a.lerpVectors(_c, _a, k);
      _a.y += Math.sin(q * Math.PI) * H * 0.18;
      // финальная раскладка перед зрителем
      if (por) {
        const cols = Math.min(2, n);
        const row = Math.floor(i / cols);
        const inRow = Math.min(cols, n - row * cols);
        const col = i - row * cols;
        _b.set((col - (inRow - 1) / 2) * finalSize * 1.6 - st.visW0 * 0.06, this.anchorY(0.8) - st.visH0 * 0.02 - row * finalSize * 1.45, 0.8);
      } else {
        _b.set(st.visW0 * 0.1 + (i - (n - 1) / 2) * finalSize * 1.8, this.anchorY(0.6) + (i % 2 ? -0.3 : 0.18) * finalSize + st.visH0 * 0.04, 0.6);
      }
      _a.lerp(_b, f);
      const size = lerp(finalSize * 0.55, finalSize, Math.max(k * 0.6, f));
      this.boxes.place(b, _a, size, q * clamp(1 - (this.exit || 0) * 2.5, 0, 1), f > 0.97 && !this.exit);
    }
  }

  /* ---------- дробовик ---------- */

  _gunAnchors() {
    const st = this.stage;
    const por = st.portrait;
    this.shotgun.setAnchors({
      float: new THREE.Vector3(por ? -st.visW0 * 0.12 : -st.visW0 * 0.24, this.anchorY(2.2) - st.visH0 * (por ? 0.18 : 0.17), 2.2),
      held: new THREE.Vector3(por ? st.visW0 * 0.14 : st.visW0 * 0.25, this.anchorY(por ? 4.4 : 3.6) - st.visH0 * (por ? 0.3 : 0.25), por ? 4.4 : 3.6),
    });
  }

  take() {
    if (this.shotgun.state !== 'float') return;
    this.shotgun.take();
    this.audio.play('grab', { volume: 0.5 });
    this.grabZone.hidden = true;
    this.takeBtn.hidden = true;
  }

  _buildKeys() {
    this.keysEl.innerHTML = '';
    this.boxes.items.forEach((b) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = `Открыть проект: ${b.project.title}`;
      btn.addEventListener('click', () => {
        if (this.shotgun.state === 'float') this.take();
        setTimeout(() => this.shoot(b), 300);
      });
      this.keysEl.appendChild(btn);
    });
  }

  /* ---------- выстрел ---------- */

  _onDown(e) {
    if (!e.isPrimary) return;
    this._tap = { x: e.clientX, y: e.clientY, t: performance.now() };
  }

  _onUp(e) {
    const tap = this._tap;
    this._tap = null;
    if (!tap || !e.isPrimary || !this.stage.visible.tower) return;
    if (Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > (e.pointerType === 'mouse' ? 8 : 16) || performance.now() - tap.t > 800) return;
    if (this.panel.isOpen || e.target.closest('a, button, .panel, .header, .grab-zone')) return;
    if (!this.shotgun.held || this.pRaw < 0.8) return;
    this.stage._onPointer(e);
    const box = this.boxes.pick();
    if (box) this.shoot(box);
    else if (e.pointerType === 'mouse') this.shoot(null); // в молоко — просто выстрел
  }

  shoot(box) {
    if (this.state !== 'idle' || this.shotgun.state !== 'held') return;
    if (box && box.state !== 'idle') return;
    this.state = 'shooting';
    this.current = box;
    const fireNow = () => {
      if (!this.shotgun.fire()) { this.state = 'idle'; return; }
      this.audio.play('shot', { volume: 0.85 });
      this.audio.shell({ delay: 0.62 });
      this.reticleEl.classList.add('is-fire');
      setTimeout(() => this.reticleEl.classList.remove('is-fire'), 160);
      if (!box) { setTimeout(() => { this.state = 'idle'; }, 820); return; }
      setTimeout(() => {
        const center = this.boxes.worldCenter(box, new THREE.Vector3());
        const dir = center.x > this.shotgun.pos.x ? 1 : -1;
        this.boxes.breakBox(box);
        this.effects.burst(center, box.size, center.y - box.size * 0.5, dir);
        this.audio.play('hit', { volume: 0.7 });
        this.audio.play('break', { volume: 0.5, delay: 0.02, duration: 2.2 });
        this.stage.shake(0.05 * box.size + 0.03);
        setTimeout(() => this._open(box), this.stage.quality.reducedMotion ? 300 : 700);
      }, 70);
    };
    if (box) {
      // сначала довести ствол до цели — особенно важно на телефоне
      this.shotgun.aimAt(this.boxes.worldCenter(box, _a));
      this._lockBox = box;
      setTimeout(fireNow, this.touch ? 170 : 60);
    } else fireNow();
  }

  _open(box) {
    this.state = 'panel';
    this.audio.chime();
    this.stage.panelOpen = true;
    this.panel.open(box.project, box.index, this.boxes.items.length);
  }

  onPanelClose() {
    this.stage.panelOpen = false;
    this.stage.wake();
    const box = this.current;
    this.current = null;
    setTimeout(() => {
      if (box) this.boxes.respawn(box);
      this.state = 'idle';
    }, 280);
  }

  /* ---------- подсказки, прицел ---------- */

  _hint(key) {
    if (key === this.hintKey) return;
    this.hintKey = key;
    const h = this.cfg.hints;
    const text = { take: this.touch ? h.takeTouch : h.takeMouse, aim: this.touch ? h.aimTouch : h.aimMouse }[key];
    if (text) this.hintEl.querySelector('.hint__text').textContent = text;
    this.hintEl.classList.toggle('is-on', !!text);
  }

  _reticle(show, x, y, lockBox) {
    const r = this.reticleEl;
    if (show !== this.reticleOn) {
      this.reticleOn = show;
      r.classList.toggle('is-on', show);
      document.body.classList.toggle('has-gun', show);
    }
    if (!show) return;
    r.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    const lock = !!lockBox;
    if (lock !== this._locked || lockBox !== this._lockedBox) {
      this._locked = lock;
      this._lockedBox = lockBox;
      r.classList.toggle('is-lock', lock);
      r.querySelector('.reticle__label').textContent = lockBox ? lockBox.project.title : '';
    }
  }

  /* ---------- кадр ---------- */

  update(dt, t) {
    this._scroll();
    const st = this.stage;
    const visible = st.visible.tower;
    this._setVar('--tower-in', ease.inOutCubic(this.enter));
    this._setVar('--tower-p', this.pRaw);
    if (!visible) {
      this.tower.object.visible = false;
      this.boxes.object.visible = false;
      this._reticle(false);
      if (!this.grabZone.hidden) this.grabZone.style.transform = 'translate3d(-9999px,0,0)';
      return;
    }
    // плавный прогресс для 3D; текст — по нему же, чтобы всё двигалось вместе
    const snap = Math.abs(this.pRaw - this.p) > 0.25;
    this.p = snap ? this.pRaw : damp(this.p, this.pRaw, st.quality.reducedMotion ? 20 : 9, dt);
    const p = this.p;
    this._chapters(p);

    const tw = this.tower;
    tw.object.visible = tw.ready;
    if (tw.ready) {
      tw.fast = this.exit > 0;
      tw.setPose(this._towerPose(p), snap);
      tw.lampOn = sm((p - 0.05) / 0.12);
    }
    this.boxes.object.visible = tw.ready || tw.failed;
    if (tw.failed) Object.assign(tw.cur, this._towerPose(p)); // без модели коробки всё равно летают по тем же траекториям
    if (tw.ready || tw.failed) this._boxes(p, t);

    // дробовик
    this._gunAnchors();
    const gun = this.shotgun;
    if (p > 0.82 && gun.state === 'hidden') { gun.appear(); this.audio.play('appear', { volume: 0.45 }); }
    if (p < 0.76 && gun.state === 'float') gun.hide();
    const inZone = p > 0.79;
    gun.away = !inZone || this.exit > 0.05; // дробовик прячется вне финальной главы и возвращается сам
    // прицеливание
    let lockBox = null;
    if (gun.held && inZone) {
      const ptr = st.pointer;
      const mouse = ptr.type === 'mouse' && ptr.inside;
      if (this.state === 'shooting' && this._lockBox) lockBox = this._lockBox;
      else if (mouse) lockBox = this.boxes.pick();
      if (lockBox) gun.aimAt(this.boxes.worldCenter(lockBox, _a));
      else if (mouse) gun.aimAt(st.pointerOnPlane(0.6, _a) || _a.set(0, this.pinY, 0));
      else gun.aimAt(_a.set(st.visW0 * 0.05, this.pinY, 0.6));
      this.boxes.setHovered(lockBox);
      if (mouse) {
        let x = ptr.clientX, y = ptr.clientY;
        if (lockBox) { const s = st.toScreen(this.boxes.worldCenter(lockBox, _b)); x = s.x; y = s.y; }
        this._reticle(true, x, y, lockBox);
      } else if (lockBox) {
        const s = st.toScreen(this.boxes.worldCenter(lockBox, _b));
        this._reticle(true, s.x, s.y, lockBox);
      } else this._reticle(false);
    } else {
      this.boxes.setHovered(null);
      this._reticle(false);
      if (this.state !== 'shooting') this._lockBox = null;
    }
    // подсказки и зона «взять»
    if (p > 0.82 && gun.state === 'float') {
      this._hint('take');
      this.takeBtn.hidden = false;
      const r = gun.screenRect();
      if (r) {
        this.grabZone.hidden = false;
        const pad = this.touch ? 30 : 16;
        const w = Math.max(r.w + pad * 2, 120), h = Math.max(r.h + pad * 2, 70);
        const s = this.grabZone.style;
        s.width = w + 'px';
        s.height = h + 'px';
        s.transform = `translate3d(${r.x + r.w / 2 - w / 2}px, ${r.y + r.h / 2 - h / 2}px, 0)`;
      }
    } else {
      this.grabZone.hidden = true;
      this.takeBtn.hidden = true;
      this._hint(gun.held && inZone ? 'aim' : '');
    }
  }

  dispose() {
    window.removeEventListener('pointerdown', this._onDown);
    window.removeEventListener('pointerup', this._onUp);
  }
}
