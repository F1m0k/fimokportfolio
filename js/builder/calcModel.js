import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { loadGLTF } from '../core/assets.js';
import { ease } from '../utils/math.js';

/**
 * Большая луна на фоне итогового шага: выплывает снизу с разворотом,
 * калькулятор лежит поверх стеклянными панелями. Свой рендерер создаётся,
 * только пока шаг открыт, и полностью освобождается при уходе.
 */
export class CalcModel {
  constructor(host, reducedMotion) {
    this.host = host;
    this.rm = reducedMotion;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    host.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    this.camera.position.set(0, 0, 6);
    this.scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x0e1726, 0.55));
    const key = new THREE.DirectionalLight(0xfff6ea, 2.6);
    key.position.set(-4, 3, 3);
    const rim = new THREE.DirectionalLight(new THREE.Color(CONFIG.colors.accent), 7);
    rim.position.set(4, 1.5, -3);
    const rim2 = new THREE.DirectionalLight(new THREE.Color(CONFIG.colors.accentSoft), 2.2);
    rim2.position.set(-3, -2, -4);
    this.scene.add(key, rim, rim2);
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.t = 0;
    this.k = 0;
    this.ptr = { x: 0, y: 0 };
    this.px = 0; this.py = 0;
    this.size = 3; this.base = new THREE.Vector3();
    this._onMove = (e) => {
      this.ptr.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.ptr.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', this._onMove, { passive: true });
    this._resize();
    this._ro = new ResizeObserver(() => this._resize());
    this._ro.observe(host);
    this._load();
    this.running = true;
    this.clock = new THREE.Clock();
    this._tick = this._tick.bind(this);
    requestAnimationFrame(this._tick);
  }

  async _load() {
    try {
      const gltf = await loadGLTF(CONFIG.assets.crescent);
      if (!this.running) return;
      const m = gltf.scene;
      m.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(m);
      const c = box.getCenter(new THREE.Vector3());
      const s = 1 / box.getSize(new THREE.Vector3()).length();
      m.position.copy(c).multiplyScalar(-s);
      m.scale.setScalar(s);
      m.traverse((o) => {
        if (!o.isMesh) return;
        o.material.dispose();
        o.material = new THREE.MeshStandardMaterial({ color: 0xd5deeb, roughness: 0.5, metalness: 0.12, side: THREE.DoubleSide });
      });
      this.model = m;
      this.group.add(m);
    } catch (err) {
      console.warn('[calc] модель не загрузилась', err);
    }
  }

  _resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // компоновка: на широком экране луна справа за калькулятором, на узком — сверху
    const visH = 2 * this.camera.position.z * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const visW = visH * this.camera.aspect;
    const wide = w / h > 1.1;
    this.size = wide ? visH * 1.25 : Math.min(visW * 1.35, visH * 0.66);
    this.base = wide ? new THREE.Vector3(visW * 0.11, -visH * 0.03, 0) : new THREE.Vector3(0, visH * 0.24, 0);
  }

  _tick() {
    if (!this.running) return;
    const dt = Math.min(this.clock.getDelta(), 1 / 20);
    this.t += dt;
    if (this.model) {
      // появление: снизу, из глубины, с разворотом и мягкой «пружиной»
      this.k = Math.min(1, this.k + dt * (this.rm ? 3 : 0.55));
      const e = this.rm ? 1 : ease.outCubic(this.k);
      const sc = this.rm ? 1 : ease.outBack(Math.min(1, this.k * 1.1), 1.2);
      this.group.scale.setScalar(Math.max(0.001, this.size * (0.55 + 0.45 * sc)));
      const spin = this.rm ? 0 : (1 - e) * Math.PI * 1.5;
      this.px += (this.ptr.x - this.px) * Math.min(1, dt * 2.5);
      this.py += (this.ptr.y - this.py) * Math.min(1, dt * 2.5);
      this.group.rotation.set(0.2 + this.py * 0.12, -0.5 + spin + this.t * (this.rm ? 0 : 0.12) + this.px * 0.25, -0.18 + this.px * 0.04);
      this.group.position.set(
        this.base.x + this.px * 0.08,
        this.base.y - (1 - e) * 1.6 + (this.rm ? 0 : Math.sin(this.t * 0.8) * 0.05),
        -(1 - e) * 2,
      );
    }
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(this._tick);
  }

  dispose() {
    this.running = false;
    window.removeEventListener('pointermove', this._onMove);
    this._ro.disconnect();
    this.model?.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
