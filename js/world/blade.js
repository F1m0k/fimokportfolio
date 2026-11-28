import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { loadGLTF, normalizeModel, getGlowTexture, additive } from '../core/assets.js';
import { damp, ease, clamp } from '../utils/math.js';

const _v = new THREE.Vector3();
const _corners = Array.from({ length: 8 }, () => new THREE.Vector3());

/**
 * Клинок из архива (Blades of chaos).
 * Состояния: hidden → appearing → idle → held → wield ⇄ strike.
 */
export class Blade {
  constructor(stage) {
    this.stage = stage;
    this.cfg = CONFIG.scene.blade;
    this.object = new THREE.Group();
    this.object.visible = false;
    this.spin = new THREE.Group();   // вращения анимаций
    this.object.add(this.spin);

    this.state = 'hidden';
    this.ready = false;
    this.home = new THREE.Vector3();
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.rot = new THREE.Euler();
    this.scale = 1;
    this.appearK = 0;
    this.present = 1; // 0..1 — присутствие клинка в зоне действия
    this.target = new THREE.Vector3();

    // золотой блик, скользящий по металлу
    this.glint = new THREE.PointLight(new THREE.Color(CONFIG.colors.softGold), 0, 5, 1.6);
    this.object.add(this.glint);

    this.aura = new THREE.Sprite(new THREE.SpriteMaterial({
      map: getGlowTexture(), color: new THREE.Color(CONFIG.colors.gold), transparent: true, opacity: 0, depthWrite: false,
    }));
    this.aura.renderOrder = -1;
    additive(this.aura.material);
    this.object.add(this.aura);
  }

  async load() {
    const gltf = await loadGLTF(CONFIG.assets.blade);
    const model = gltf.scene;
    model.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material;
      m.envMapIntensity = 1.35;
      m.emissive = new THREE.Color(CONFIG.colors.softGold);
      m.emissiveIntensity = 0.55;
      m.side = THREE.FrontSide;
      if (m.map) m.map.anisotropy = 4;
      this.material = m;
      this.mesh = o;
    });
    // модель лежит по диагонали: ставим вертикально (длинная ось — Y)
    model.rotation.x = CONFIG.scene.blade.modelRotation?.[0] ?? 0;
    model.rotation.y = CONFIG.scene.blade.modelRotation?.[1] ?? 0;
    model.rotation.z = CONFIG.scene.blade.modelRotation?.[2] ?? 0;
    const { pivot, size } = normalizeModel(model, 1);
    this.model = pivot;
    this.localBox = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(), size);
    this.spin.add(pivot);
    this.ready = true;
    this.layout();
  }

  layout() {
    const st = this.stage;
    const top = this._arenaTop ?? 0;
    const h = this._arenaH ?? st.viewH;
    this.height = Math.min(this.cfg.height, st.visH0 * 0.42) * (st.portrait ? 0.9 : 1);
    this.home.set(0, st.pageToWorldY(top + h * (st.portrait ? 0.56 : 0.58)), 1);
    if (this.state === 'idle' || this.state === 'hidden') this.pos.copy(this.home);
    this.rest = new THREE.Vector3(st.visW0 * (st.portrait ? 0.3 : 0.36), this.home.y - st.visH0 * 0.26, 1.6);
  }

  setArena(el) {
    this._arenaTop = el.offsetTop;
    this._arenaH = el.offsetHeight;
    this.layout();
  }

  resize(el) { if (el) this.setArena(el); else this.layout(); }

  appear() {
    if (!this.ready) return;
    this.state = 'appearing';
    this.object.visible = true;
    this.appearK = 0;
    const rm = this.stage.quality.reducedMotion;
    this.stage.tweens.add({
      duration: rm ? 0.6 : this.cfg.appearDuration,
      ease: (t) => t,
      update: (_, k) => { this.appearK = k; },
      complete: () => { this.state = 'idle'; },
    });
  }

  /** Экранный прямоугольник клинка (для зоны захвата). */
  screenRect() {
    if (!this.ready) return null;
    this.object.updateMatrixWorld(true);
    const b = this.localBox;
    const m = this.spin.matrixWorld; // localBox задан в координатах spin (масштаб pivot уже учтён)
    let i = 0;
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
      _corners[i++].set(x, y, z).applyMatrix4(m);
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const out = { x: 0, y: 0 };
    for (const c of _corners) {
      this.stage.toScreen(c, out);
      minX = Math.min(minX, out.x); maxX = Math.max(maxX, out.x);
      minY = Math.min(minY, out.y); maxY = Math.max(maxY, out.y);
    }
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }

  /** Курсор (или палец) внутри секции проектов? Считается без чтения layout. */
  _inZone(usePointer) {
    const st = this.stage;
    if (!st.visible.arena) return false;
    const top = (this._arenaTop ?? 0) - window.scrollY;
    const bottom = top + (this._arenaH ?? st.viewH);
    if (st.pointer.type !== 'mouse') {
      // на телефоне: клинок виден, пока секция занимает заметную часть экрана
      const visible = Math.min(bottom, st.viewH) - Math.max(top, 0);
      return visible > st.viewH * 0.45;
    }
    if (!usePointer) return false;
    const y = st.pointer.clientY;
    return y > top + 40 && y < bottom - 10;
  }

  grab() { this.state = 'held'; }
  release() { if (this.state === 'held') this.state = 'idle'; }
  wield() { this.state = 'wield'; }

  /** Удар по коробке: замах → рывок → удар (onImpact) → возврат. */
  strike(targetPos, size, onImpact) {
    this.state = 'strike';
    const from = this.pos.clone();
    const side = targetPos.x > 0 ? -1 : 1; // заходим со стороны центра экрана
    const wind = new THREE.Vector3(targetPos.x - side * size * 1.0, targetPos.y + size * 1.15, targetPos.z + size * 0.9);
    const hit = new THREE.Vector3(targetPos.x + side * size * 0.55, targetPos.y - size * 0.25, targetPos.z + size * 0.9);
    const rm = this.stage.quality.reducedMotion;
    const st = this.stage;
    this.strikeRot = { z: this.rot.z };
    st.tweens.add({
      duration: rm ? 0.15 : 0.24, ease: ease.outCubic,
      update: (k) => {
        this.pos.lerpVectors(from, wind, k);
        this.rot.z = THREE.MathUtils.lerp(this.strikeRot.z, side * 0.9, k);
      },
      complete: () => {
        let fired = false;
        st.tweens.add({
          duration: rm ? 0.1 : 0.15, ease: ease.inQuad,
          update: (k) => {
            this.pos.lerpVectors(wind, hit, k);
            this.rot.z = THREE.MathUtils.lerp(side * 0.9, -side * 1.35, k);
            if (k > 0.55 && !fired) { fired = true; onImpact?.(); }
          },
          complete: () => {
            if (!fired) onImpact?.();
            setTimeout(() => { if (this.state === 'strike') this.state = 'wield'; }, 260);
          },
        });
      },
    });
  }

  update(dt, t) {
    if (this.state === 'hidden' || (!this.stage.visible.arena && this.state !== 'strike')) return;
    const st = this.stage;
    const rm = st.quality.reducedMotion;
    const H = this.height;

    if (this.state === 'appearing') {
      const k = this.appearK;
      const e = ease.outExpo(k);
      // влетает из глубины, вращаясь, и тормозит с лёгкой инерцией
      this.pos.set(this.home.x + (1 - e) * 1.2, this.home.y + (1 - e) * 2.2, this.home.z - (1 - e) * (rm ? 2 : 22));
      this.rot.set((1 - e) * 1.2, (1 - e) * (rm ? 1 : 9.5), (1 - e) * -0.8);
      this.scale = H * (0.6 + 0.4 * ease.outCubic(k));
      this.aura.material.opacity = Math.sin(k * Math.PI) * 0.55 + k * 0.12;
    } else if (this.state === 'idle') {
      const bob = rm ? 0 : Math.sin(t * 1.4) * 0.08;
      this.pos.x = damp(this.pos.x, this.home.x, 6, dt);
      this.pos.y = damp(this.pos.y, this.home.y + bob, 6, dt);
      this.pos.z = damp(this.pos.z, this.home.z, 6, dt);
      this.rot.x = damp(this.rot.x, 0, 4, dt);
      this.rot.y = damp(this.rot.y, Math.sin(t * 0.6) * 0.55, 3, dt);
      this.rot.z = damp(this.rot.z, Math.sin(t * 0.8) * 0.06, 4, dt);
      this.scale = damp(this.scale, H, 6, dt);
      this.aura.material.opacity = damp(this.aura.material.opacity, 0.12 + Math.sin(t * 2) * 0.03, 4, dt);
    } else if (this.state === 'held' || this.state === 'wield') {
      const p = st.pointerOnPlane(1.4, this.target);
      const usePointer = p && (st.pointer.type === 'mouse' ? st.pointer.inside : performance.now() - (st.pointer.time || 0) < 2500);

      // зона действия клинка — секция проектов; вне её клинок растворяется
      if (this.state === 'wield') {
        const inZone = this._inZone(usePointer);
        const wasHidden = this.present < 0.05;
        this.present = damp(this.present, inZone ? 1 : 0, inZone ? 9 : 12, dt);
        if (inZone && wasHidden && usePointer) {
          // появляемся сразу под курсором, а не прилетаем через весь экран
          this.pos.set(this.target.x, this.target.y, 1.4);
        }
      } else this.present = 1;
      const wieldScale = H * this.cfg.wieldScale;
      let tx, ty, tz;
      if (this.state === 'held' || usePointer) {
        // рукоять под пальцем/курсором, клинок чуть выше
        tx = this.target.x + (this.state === 'held' ? 0 : wieldScale * 0.18);
        ty = this.target.y + (this.state === 'held' ? 0 : wieldScale * 0.32);
        tz = 1.4;
      } else {
        tx = this.rest.x; ty = this.rest.y; tz = this.rest.z;
      }
      const px = this.pos.x;
      this.pos.x = damp(this.pos.x, tx, 14, dt);
      this.pos.y = damp(this.pos.y, ty, 14, dt);
      this.pos.z = damp(this.pos.z, tz, 10, dt);
      const vx = (this.pos.x - px) / Math.max(dt, 1e-4);
      this.vel.x = damp(this.vel.x, vx, 10, dt);
      this.rot.x = damp(this.rot.x, -0.15, 6, dt);
      this.rot.y = damp(this.rot.y, 0.35 + clamp(this.vel.x * 0.05, -0.4, 0.4), 6, dt);
      this.rot.z = damp(this.rot.z, (this.state === 'held' ? 0 : -0.45) - clamp(this.vel.x * 0.06, -0.6, 0.6), 8, dt);
      this.scale = damp(this.scale, this.state === 'held' ? H * 0.85 : wieldScale, 7, dt);
      this.aura.material.opacity = damp(this.aura.material.opacity, 0.1, 4, dt);
    } else if (this.state === 'strike') {
      this.scale = damp(this.scale, H * this.cfg.wieldScale, 8, dt);
      this.rot.x = damp(this.rot.x, -0.1, 8, dt);
      this.rot.y = damp(this.rot.y, 0.25, 8, dt);
    }

    const pr = this.state === 'strike' ? 1 : this.present;
    this.object.visible = pr > 0.01;
    this.object.position.copy(this.pos);
    this.spin.rotation.copy(this.rot);
    this.spin.scale.setScalar(this.scale * ease.outCubic(pr));
    this.aura.scale.set(this.scale * 1.6, this.scale * 1.9, 1);
    this.aura.position.set(0, 0, -0.4);

    // блик скользит вдоль лезвия
    const g = (t * 0.45) % 1;
    _v.set(Math.sin(t * 1.3) * this.scale * 0.35, (g - 0.5) * this.scale * 1.1, this.scale * 0.45);
    this.glint.position.copy(_v);
    this.glint.intensity = (this.state === 'hidden' ? 0 : 7) * Math.sin(g * Math.PI);
    this.glint.distance = this.scale * 1.6;
  }

  dispose() {
    this.model?.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      const m = o.material;
      ['map', 'normalMap', 'emissiveMap', 'metalnessMap', 'roughnessMap'].forEach((k) => m[k]?.dispose());
      m.dispose();
    });
    this.aura.material.dispose();
  }
}
