import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { loadGLTF } from '../core/assets.js';
import { damp, clamp, ease } from '../utils/math.js';

/**
 * Зевс справа на первом экране. Поворачивается вокруг шеи туда, где курсор
 * (на телефоне — за наклоном или плавно «осматривается»). Холодный мрамор,
 * сапфировый контровой свет и «фонарик», который идёт за курсором.
 */
export class Bust {
  constructor(stage, input, anchorEl) {
    this.stage = stage;
    this.input = input;
    this.anchorEl = anchorEl;
    this.cfg = CONFIG.scene.bust;

    this.object = new THREE.Group();     // корень: тело + свет курсора
    this.body = new THREE.Group();       // позиция, поворот к курсору, масштаб
    this.turn = new THREE.Group();       // базовый разворот лицом к зрителю
    this.body.add(this.turn);
    this.object.add(this.body);
    this.object.visible = false;

    // мягкий «фонарик» у курсора: свет на мраморе меняется, когда водишь мышью
    this.lamp = new THREE.PointLight(0xd6e2ff, 0, 0, 2);
    this.object.add(this.lamp);

    this.rot = { x: 0, y: 0 };
    this.lampPos = new THREE.Vector3(0, 0, 3);
    this.appear = 0;
    this.ready = false;
    this.uniforms = {
      uFadeY: { value: -100 },
      uFadeH: { value: 1 },
      uOpacity: { value: 0 },
      uRim: { value: new THREE.Color(CONFIG.colors.accent) },
    };
    this._pivot = { x: 0, y: 0 };
  }

  async load() {
    try {
      const gltf = await loadGLTF(CONFIG.assets.bust);
      const model = gltf.scene;
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model, true); // точный бокс: у корня модели есть поворот
      // Модель обрезана снизу, поэтому масштаб считаем по высоте исходной статуи
      const H = this.cfg.sourceHeight;
      const k = 1 / H;
      const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
      const cy = box.max.y - H / 2;
      model.position.set(-cx * k, -cy * k, -cz * k);
      model.scale.setScalar(k);

      const u = this.uniforms;
      model.traverse((o) => {
        if (!o.isMesh) return;
        const old = o.material;
        const m = new THREE.MeshStandardMaterial({
          map: old.map, roughness: 0.62, metalness: 0.0, envMapIntensity: 0.12,
          transparent: true, side: THREE.FrontSide,
        });
        m.onBeforeCompile = (sh) => {
          Object.assign(sh.uniforms, u);
          sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nvarying float vWorldY;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWorldY = (modelMatrix * vec4(transformed, 1.0)).y;');
          sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying float vWorldY;\nuniform float uFadeY;\nuniform float uFadeH;\nuniform float uOpacity;\nuniform vec3 uRim;')
            // холодный мрамор: обесцвеченная запечённая текстура, чуть больше контраста
            .replace('#include <map_fragment>', `#include <map_fragment>
              float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
              diffuseColor.rgb = vec3(clamp((lum - 0.5) * 1.2 + 0.5, 0.0, 1.0)) * vec3(1.0, 0.985, 0.96);`)
            // сапфировая кромка по силуэту + растворение ниже пояса и плавное появление
            .replace('#include <dithering_fragment>', `#include <dithering_fragment>
              float fr = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
              gl_FragColor.rgb += uRim * fr * 0.45;
              gl_FragColor.a *= uOpacity * smoothstep(uFadeY, uFadeY + uFadeH, vWorldY);`);
        };
        old.dispose();
        o.material = m;
        o.renderOrder = 1;
        // после загрузки в видеопамять копия геометрии в JS больше не нужна
        Object.values(o.geometry.attributes).forEach((a) => (a.isInterleavedBufferAttribute ? a.data : a).onUpload(function () { this.array = null; }));
        o.geometry.index?.onUpload(function () { this.array = null; });
      });
      this.model = model;
      this.turn.add(model);
      this.turn.rotation.y = this.cfg.yaw;
      this.turn.position.y = -this.cfg.pivot; // вращаемся вокруг шеи
      this.ready = true;
      this.object.visible = this.stage.visible.hero;
      this.stage.wake();
    } catch (err) {
      console.warn('[bust] модель не загрузилась', err);
    }
  }

  /** Положение и размер — по прямоугольнику якоря в вёрстке (он закреплён вместе с первым экраном). */
  _place() {
    const st = this.stage;
    const c = this.cfg;
    const r = this.anchorEl.getBoundingClientRect();
    const h = (r.height * st.wpp) / (c.frameTop - c.frameBottom);
    const mid = (c.frameTop + c.frameBottom) / 2;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const x = st.camera.position.x + (cx / st.viewW - 0.5) * st.visW0;
    const y = st.camera.position.y - (cy / st.viewH - 0.5) * st.visH0 + (c.pivot - mid) * h;
    this.body.position.set(x, y, 0);
    this.h = h;
    // точка шеи на экране — от неё считаем, куда смотреть
    this._pivot.x = cx;
    this._pivot.y = cy - (c.pivot - mid) * h / st.wpp;
    this.uniforms.uFadeY.value = st.camera.position.y - (r.bottom / st.viewH - 0.5) * st.visH0;
    this.uniforms.uFadeH.value = r.height * st.wpp * 0.3;
  }

  update(dt, t) {
    if (!this.ready || !this.stage.visible.hero) return;
    const st = this.stage;
    this._place();
    const v = this.input.get();
    const p = st.pointer;
    const rm = st.quality.reducedMotion;

    // куда смотреть: мышь — относительно самой статуи, иначе — гироскоп/автономный взгляд
    let lx, ly;
    if (p.type === 'mouse' && p.inside) {
      lx = clamp((p.clientX - this._pivot.x) / (st.viewW * 0.45), -1, 1);
      ly = clamp((p.clientY - this._pivot.y) / (st.viewH * 0.5), -1, 1);
    } else {
      lx = v.x * (v.active ? 1 : 0.6);
      ly = -v.y * (v.active ? 1 : 0.6);
    }
    this.rot.y = damp(this.rot.y, lx * this.cfg.maxYaw, this.cfg.follow, dt);
    this.rot.x = damp(this.rot.x, ly * this.cfg.maxPitch, this.cfg.follow, dt);

    // появление: из темноты, снизу вверх, с лёгким разворотом
    this.appear = Math.min(1, this.appear + dt / (rm ? 0.4 : 1.8));
    const k = ease.outCubic(this.appear);
    this.uniforms.uOpacity.value = k;
    const breathe = rm ? 0 : Math.sin(t * 0.7) * 0.012;
    this.body.position.y += (1 - k) * -0.35 + breathe * this.h * 0.1;
    this.body.rotation.set(this.rot.x, this.rot.y + (1 - k) * -0.35, 0);
    this.body.scale.setScalar(this.h * (0.96 + 0.04 * k));

    // «фонарик»: перед статуей, следует за курсором
    const camY = st.camera.position.y;
    let tx, ty;
    if (p.type === 'mouse' && p.inside) {
      tx = (p.clientX / st.viewW - 0.5) * st.visW0 * 0.8;
      ty = camY - (p.clientY / st.viewH - 0.5) * st.visH0 * 0.8;
    } else {
      tx = this.body.position.x + Math.sin(t * 0.4) * 1.6;
      ty = this.body.position.y + Math.cos(t * 0.31) * 0.8;
    }
    this.lampPos.x = damp(this.lampPos.x, tx, 3, dt);
    this.lampPos.y = damp(this.lampPos.y, ty, 3, dt);
    this.lamp.position.set(this.lampPos.x, this.lampPos.y, 2.6);
    this.lamp.intensity = 4 * k * this.h * 0.35;
  }

  dispose() {
    this.model?.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); } });
  }
}
