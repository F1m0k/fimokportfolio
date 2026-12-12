import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CONFIG } from '../config.js';
import { Tweens, clamp } from '../utils/math.js';

/**
 * Stage — единственный WebGL-контекст сайта.
 * Камера привязана к прокрутке страницы: 3D-объекты «живут» в своих секциях
 * и двигаются синхронно с DOM. Рендер останавливается, когда сцена не видна.
 */
export class Stage {
  constructor(canvas, quality) {
    this.quality = quality;
    this.canvas = canvas;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: quality.antialias,
      alpha: true,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(CONFIG.scene.fov, 1, 0.1, 100);
    this.camera.position.set(0, 0, CONFIG.scene.cameraZ);

    // Окружение для металлических отражений: считается один раз.
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.envMap = pmrem.fromScene(room, 0.04).texture;
    room.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); });
    pmrem.dispose();
    this.scene.environment = this.envMap;

    this.tweens = new Tweens();
    this.updaters = new Set();
    this.clock = new THREE.Clock(false);
    this.time = 0;

    this.pointer = { x: 0, y: 0, clientX: -1, clientY: -1, inside: false, type: 'mouse' };
    this.raycaster = new THREE.Raycaster();
    this._plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    this._ndc = new THREE.Vector2();

    this.shakeAmp = 0;
    this.visible = { hero: true, prices: false };
    this.keepAlive = 0; // >0 — кто-то просит рендерить (эффекты)
    this.running = false;
    this.paused = false;

    this.dpr = Math.min(window.devicePixelRatio || 1, quality.maxDpr);
    this._ft = { sum: 0, n: 0, warm: 0 };

    this._measureViewport();
    this.resize(true);
    this._bind();
  }

  /* ---------- размеры ---------- */

  _measureViewport() {
    // 100lvh: стабильная высота на телефонах (не прыгает с адресной строкой)
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;top:0;height:100lvh;width:0;visibility:hidden;pointer-events:none';
    document.body.appendChild(probe);
    const lvh = probe.getBoundingClientRect().height;
    probe.remove();
    this.viewW = window.innerWidth;
    this.viewH = lvh > 0 ? Math.max(lvh, window.innerHeight) : window.innerHeight;
  }

  resize(force = false) {
    const prevW = this.viewW;
    const prevH = this.viewH;
    this._measureViewport();
    // На мобильных игнорируем мелкие изменения высоты из-за адресной строки
    if (!force && this.quality.mobile && prevW === this.viewW && Math.abs(prevH - this.viewH) < 160) {
      this.viewH = prevH;
      return false;
    }
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(this.viewW, this.viewH, false);
    this.canvas.style.height = this.viewH + 'px';
    this.camera.aspect = this.viewW / this.viewH;
    this.camera.updateProjectionMatrix();
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.visH0 = 2 * CONFIG.scene.cameraZ * tan;
    this.visW0 = this.visH0 * this.camera.aspect;
    this.wpp = this.visH0 / this.viewH;
    this.portrait = this.viewW / this.viewH < 0.9;
    this.compact = this.viewW < 860;
    return true;
  }

  /** Видимый размер плоскости на глубине z (мировые единицы). */
  visibleAt(z) {
    const h = 2 * (CONFIG.scene.cameraZ - z) * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    return { h, w: h * this.camera.aspect };
  }

  /** Перевод координаты страницы (px от верха документа) в мировую Y на z = 0. */
  pageToWorldY(px) {
    return -(px - this.viewH / 2) * this.wpp;
  }

  /** Точка курсора на плоскости z. */
  pointerOnPlane(z, target) {
    this._ndc.set(this.pointer.x, this.pointer.y);
    this.raycaster.setFromCamera(this._ndc, this.camera);
    this._plane.constant = -z;
    return this.raycaster.ray.intersectPlane(this._plane, target);
  }

  raycast(objects, recursive = false) {
    this._ndc.set(this.pointer.x, this.pointer.y);
    this.raycaster.setFromCamera(this._ndc, this.camera);
    return this.raycaster.intersectObjects(objects, recursive);
  }

  /** Экранные координаты мировой точки. */
  toScreen(v3, out = { x: 0, y: 0 }) {
    const p = v3.clone().project(this.camera);
    out.x = (p.x * 0.5 + 0.5) * this.viewW;
    out.y = (-p.y * 0.5 + 0.5) * this.viewH;
    return out;
  }

  shake(amount) {
    if (this.quality.reducedMotion) return;
    this.shakeAmp = Math.max(this.shakeAmp, amount);
    this.wake();
  }

  /* ---------- события ---------- */

  _bind() {
    this._onPointer = (e) => {
      this.pointer.clientX = e.clientX;
      this.pointer.clientY = e.clientY;
      this.pointer.x = (e.clientX / this.viewW) * 2 - 1;
      this.pointer.y = -(e.clientY / this.viewH) * 2 + 1;
      this.pointer.inside = true;
      this.pointer.type = e.pointerType || 'mouse';
      this.pointer.time = performance.now();
    };
    this._onLeave = () => { this.pointer.inside = false; };
    this._onResize = () => {
      clearTimeout(this._rt);
      this._rt = setTimeout(() => {
        if (this.resize()) this.updaters.forEach((u) => u.resize?.());
        this.wake();
      }, 120);
    };
    this._onVisibility = () => {
      this.paused = document.hidden;
      if (this.paused) this.clock.stop();
      else this.wake();
    };
    this._onScroll = () => this.wake();

    window.addEventListener('pointermove', this._onPointer, { passive: true });
    window.addEventListener('pointerdown', this._onPointer, { passive: true });
    document.documentElement.addEventListener('pointerleave', this._onLeave);
    window.addEventListener('resize', this._onResize);
    window.addEventListener('scroll', this._onScroll, { passive: true });
    document.addEventListener('visibilitychange', this._onVisibility);
  }

  add(updater) {
    this.updaters.add(updater);
    if (updater.object) this.scene.add(updater.object);
  }

  /* ---------- цикл ---------- */

  shouldRun() {
    if (this.paused) return false;
    if (this.tweens.active || this.keepAlive > 0 || this.shakeAmp > 0.0005) return true;
    // под открытым окном проекта сцена не видна — не тратим GPU
    return !this.panelOpen && Object.values(this.visible).some(Boolean);
  }

  wake() {
    if (this.running || !this.shouldRun()) return;
    this.running = true;
    this.clock.start();
    this._raf = requestAnimationFrame(this._tick);
  }

  _tick = () => {
    if (!this.shouldRun()) {
      this.running = false;
      this.clock.stop();
      return;
    }
    const dt = Math.min(this.clock.getDelta(), 1 / 20);
    this.time += dt;

    // камера следует за прокруткой (точно, без задержки — иначе 3D отстанет от DOM)
    const sy = window.scrollY;
    let cx = 0;
    let cy = -sy * this.wpp;
    if (this.shakeAmp > 0.0005) {
      const t = this.time * 60;
      cx += (Math.sin(t * 1.7) + Math.sin(t * 2.9) * 0.5) * this.shakeAmp;
      cy += (Math.cos(t * 2.3) + Math.sin(t * 3.7) * 0.5) * this.shakeAmp;
      this.shakeAmp *= Math.exp(-9 * dt);
    } else this.shakeAmp = 0;
    this.camera.position.x = cx;
    this.camera.position.y = cy;

    this.tweens.update(dt);
    for (const u of this.updaters) u.update?.(dt, this.time);

    this.renderer.render(this.scene, this.camera);
    this._adapt(dt);

    this._raf = requestAnimationFrame(this._tick);
  };

  /** Адаптивное разрешение: если кадры стабильно долгие — снижаем DPR. */
  _adapt(dt) {
    const f = this._ft;
    if (f.warm < 1.5) { f.warm += dt; return; }
    // кадры ≥ 50 мс — это не нагрузка, а троттлинг фонового окна: их не учитываем
    if (dt >= 1 / 20) return;
    f.sum += dt; f.n++;
    if (f.n < 90) return;
    const avg = f.sum / f.n;
    f.sum = 0; f.n = 0;
    if (avg > 1 / 45 && this.dpr > 1) {
      this.dpr = clamp(this.dpr - 0.25, 1, 3);
      this.renderer.setPixelRatio(this.dpr);
      this.renderer.setSize(this.viewW, this.viewH, false);
      this.canvas.style.height = this.viewH + 'px';
    }
  }

  dispose() {
    cancelAnimationFrame(this._raf);
    window.removeEventListener('pointermove', this._onPointer);
    window.removeEventListener('pointerdown', this._onPointer);
    document.documentElement.removeEventListener('pointerleave', this._onLeave);
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('scroll', this._onScroll);
    document.removeEventListener('visibilitychange', this._onVisibility);
    this.updaters.forEach((u) => u.dispose?.());
    this.envMap.dispose();
    this.renderer.dispose();
  }
}
