import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { loadGLTF, getGlowTexture, additive } from '../core/assets.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { damp } from '../utils/math.js';

/**
 * Вышка (Firewatch, Tilt Brush). Нарисована мазками: цвета в вершинах, текстуры — маски.
 * Поза (положение, масштаб, поворот) приходит от сценария прокрутки; здесь — плавное
 * следование за ней, тёплый фонарь в будке и всё, что связано с моделью.
 */
export class Tower {
  constructor(stage) {
    this.stage = stage;
    this.cfg = CONFIG.scene.tower;
    this.object = new THREE.Group();
    this.object.visible = false;
    this.ready = false;
    this.failed = false;

    this.pivot = new THREE.Group(); // вращение вокруг оси вышки
    this.object.add(this.pivot);

    // поза: target — куда ведёт прокрутка, cur — что сейчас на экране (с инерцией)
    this.target = { x: 0, y: 0, z: -12, s: 0.6, r: 0 };
    this.cur = { ...this.target };
    this.snap = true;
    this.height = this.cfg.height;

    // фонарь в будке смотрителя
    this.lamp = new THREE.PointLight(0xffb560, 0, 0, 2);
    this.lampGlow = new THREE.Sprite(additive(new THREE.SpriteMaterial({ map: getGlowTexture(), color: new THREE.Color('#ffc27a'), opacity: 0 })));
    this.lampGlow.renderOrder = 2;
    this.pivot.add(this.lamp, this.lampGlow);
  }

  async load() {
    try {
      const gltf = await loadGLTF(CONFIG.assets.tower);
      const model = gltf.scene;
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const k = this.cfg.height / size.y;
      // основание вышки — в нуле, ось вращения — по центру диорамы
      model.position.set(-center.x * k, -box.min.y * k, -center.z * k);
      model.scale.setScalar(k);
      model.traverse((o) => {
        if (!o.isMesh) return;
        const m = o.material;
        m.fog = true;
        m.envMapIntensity = 0.25;
        m.side = THREE.DoubleSide;
        m.roughness = Math.max(m.roughness ?? 1, 0.8);
        if (m.emissive && m.emissive.getHex() !== 0) m.emissiveIntensity = 1.6; // окна будки
        // после отправки на видеокарту копия геометрии в памяти JS не нужна — освобождаем
        Object.values(o.geometry.attributes).forEach((a) => (a.isInterleavedBufferAttribute ? a.data : a).onUpload(function () { this.array = null; }));
        o.geometry.index?.onUpload(function () { this.array = null; });
      });
      this.model = model;
      this.pivot.add(model);
      this.height = this.cfg.height;
      // будка — верхняя треть вышки, чуть смещена от центра диорамы
      this.lamp.position.set(0, this.height * 0.74, 0);
      this.lampGlow.position.copy(this.lamp.position);
      this.buildEnvironment();
      this.ready = true;
    } catch (err) {
      console.warn('[tower] модель не загрузилась', err);
      this.failed = true;
    }
  }

  /**
   * Окружение: земля до горизонта и лес из низкополигональных елей в тумане,
   * чтобы диорама стояла в мире, а не висела островком. Всё — 2 draw call'а.
   */
  buildEnvironment() {
    const H = this.height;
    const q = this.stage.quality;
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(H * 9, 48),
      new THREE.MeshStandardMaterial({ color: 0x1e2520, roughness: 1, metalness: 0 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = H * 0.035;
    this.object.add(ground);

    // ель: три яруса конусов + ствол, одна геометрия на весь лес
    const parts = [];
    const tiers = [[0.42, 0.55, 0.42], [0.33, 0.5, 0.72], [0.22, 0.42, 0.98]];
    tiers.forEach(([r, h, y]) => { const g = new THREE.ConeGeometry(r, h, 7); g.translate(0, y, 0); parts.push(g); });
    const trunk = new THREE.CylinderGeometry(0.05, 0.07, 0.3, 5);
    trunk.translate(0, 0.15, 0);
    parts.push(trunk);
    const geo = mergeGeometries(parts.map((g) => g.toNonIndexed()));
    parts.forEach((g) => g.dispose());
    geo.computeVertexNormals();
    const count = q.tier === 'low' ? 70 : q.tier === 'medium' ? 120 : 170;
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0, flatShading: true });
    const trees = new THREE.InstancedMesh(geo, mat, count);
    const m = new THREE.Matrix4(), qn = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3();
    const col = new THREE.Color();
    for (let i = 0; i < count; i++) {
      // лес только позади и по бокам — он не крутится вместе с вышкой и не заслоняет её
      const a = Math.PI * (1.05 + Math.random() * 0.9);
      const r = H * (1.6 + Math.pow(Math.random(), 0.8) * 6);
      pos.set(Math.cos(a) * r * 1.4, H * 0.03, Math.sin(a) * r);
      const k = H * (0.35 + Math.random() * 0.55) * (r > H * 3 ? 1.3 : 1);
      sc.set(k * (0.8 + Math.random() * 0.4), k, k * (0.8 + Math.random() * 0.4));
      qn.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.28);
      m.compose(pos, qn, sc);
      trees.setMatrixAt(i, m);
      col.setHSL(0.34 + Math.random() * 0.06, 0.3 + Math.random() * 0.15, 0.06 + Math.random() * 0.06);
      trees.setColorAt(i, col);
    }
    this.object.add(trees);

    // низкий туман, плывущий над землёй
    this.mist = [];
    for (let i = 0; i < 7; i++) {
      const sp = new THREE.Sprite(additive(new THREE.SpriteMaterial({ map: getGlowTexture(), color: new THREE.Color('#6d7671'), opacity: 0.16 })));
      const a = (i / 7) * Math.PI * 2;
      sp.position.set(Math.cos(a) * H * 1.6, H * 0.12, Math.sin(a) * H * 1.6);
      sp.scale.set(H * 3.2, H * 0.7, 1);
      sp.userData.a = a;
      this.object.add(sp);
      this.mist.push(sp);
    }
    this.env = [ground, trees];
  }

  /** Поза от сценария. snap — без инерции (первый кадр, резкий скачок прокрутки). */
  setPose(pose, snap = false) {
    Object.assign(this.target, pose);
    if (snap) this.snap = true;
  }

  /** Мировая точка будки — отсюда вылетают коробки. */
  cabWorld(out = new THREE.Vector3()) {
    if (!this.ready) return out.set(this.cur.x, this.cur.y + this.height * this.cur.s * 0.78, this.cur.z);
    return out.set(0, this.height * 0.78, 0).applyMatrix4(this.pivot.matrixWorld);
  }

  update(dt, t) {
    if (!this.ready || !this.object.visible) return;
    const c = this.cur, g = this.target;
    if (this.snap) { Object.assign(c, g); this.snap = false; }
    const l = this.stage.quality.reducedMotion ? 14 : (this.fast ? 16 : 7);
    c.x = damp(c.x, g.x, l, dt);
    c.y = damp(c.y, g.y, l, dt);
    c.z = damp(c.z, g.z, l, dt);
    c.s = damp(c.s, g.s, l, dt);
    c.r = damp(c.r, g.r, l, dt);
    this.object.position.set(c.x, c.y, c.z);
    this.object.scale.setScalar(c.s);
    this.pivot.rotation.y = c.r;
    // фонарь живой: мягкое неровное мерцание
    const flick = 0.82 + Math.sin(t * 7.3) * 0.06 + Math.sin(t * 13.1) * 0.05 + Math.sin(t * 2.1) * 0.07;
    this.lamp.intensity = 9 * flick * (this.lampOn ?? 1);
    this.lamp.distance = this.height * 2.2;
    this.lampGlow.scale.setScalar(this.height * 0.55 * (0.9 + flick * 0.1));
    this.lampGlow.material.opacity = 0.32 * flick * (this.lampOn ?? 1);
    if (this.mist) this.mist.forEach((sp, i) => {
      const a = sp.userData.a + t * 0.03;
      sp.position.x = Math.cos(a) * this.height * 1.6;
      sp.position.z = Math.sin(a) * this.height * 1.6;
      sp.material.opacity = 0.12 + Math.sin(t * 0.4 + i) * 0.04;
    });
    this.object.updateMatrixWorld(true);
  }

  dispose() {
    this.model?.traverse((o) => {
      if (!o.isMesh) return;
      o.geometry.dispose();
      o.material.map?.dispose();
      o.material.dispose();
    });
    this.lampGlow.material.dispose();
    this.env?.forEach((o) => { o.geometry.dispose(); o.material.dispose(); });
    this.mist?.forEach((sp) => sp.material.dispose());
  }
}
