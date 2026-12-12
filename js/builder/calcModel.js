import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { loadGLTF } from '../core/assets.js';
import { ease } from '../utils/math.js';

/**
 * Модель на итоговом шаге калькулятора. Свой маленький рендерер создаётся только
 * пока шаг открыт и полностью освобождается при уходе — основная сцена в это время на паузе.
 */
export class CalcModel {
  constructor(host, reducedMotion) {
    this.host = host;
    this.rm = reducedMotion;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    host.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    this.camera.position.set(0, 0, 6);
    this.scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x0e1726, 0.9));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(-3, 3, 4);
    const rim = new THREE.DirectionalLight(new THREE.Color(CONFIG.colors.accent), 4.5);
    rim.position.set(3, 1, -3);
    this.scene.add(key, rim);
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.t = 0;
    this.k = 0;
    this.ptr = { x: 0, y: 0 };
    this._onMove = (e) => {
      const r = host.getBoundingClientRect();
      this.ptr.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      this.ptr.y = ((e.clientY - r.top) / r.height) * 2 - 1;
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
      const s = 3.4 / box.getSize(new THREE.Vector3()).length();
      m.position.copy(c).multiplyScalar(-s);
      m.scale.setScalar(s);
      m.traverse((o) => {
        if (!o.isMesh) return;
        o.material.dispose();
        o.material = new THREE.MeshStandardMaterial({ color: 0xe9eef5, roughness: 0.4, metalness: 0.15, side: THREE.DoubleSide });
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
  }

  _tick() {
    if (!this.running) return;
    const dt = Math.min(this.clock.getDelta(), 1 / 20);
    this.t += dt;
    if (this.model) {
      // появление: из точки, с разворотом и «пружиной»
      this.k = Math.min(1, this.k + dt * (this.rm ? 3 : 0.9));
      const k = this.rm ? 1 : ease.outBack(this.k, 1.4);
      this.group.scale.setScalar(Math.max(0.001, k));
      const spin = this.rm ? 0 : (1 - ease.outCubic(this.k)) * Math.PI * 2;
      this.group.rotation.set(this.ptr.y * 0.25, spin + this.t * 0.35 + this.ptr.x * 0.4, 0);
      this.group.position.y = this.rm ? 0 : Math.sin(this.t * 1.2) * 0.06;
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
