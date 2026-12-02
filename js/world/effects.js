import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { getGlowTexture, additive } from '../core/assets.js';
import { rand, ease } from '../utils/math.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();

/**
 * Эффекты разрушения: обломки (InstancedMesh), искры (Points), вспышка и ударная волна.
 * Всё из заранее созданных пулов: при ударе не создаётся ни одной новой геометрии.
 */
export class Effects {
  constructor(stage, boxMaterial) {
    this.stage = stage;
    const q = stage.quality;
    this.object = new THREE.Group();
    this.active = false;

    // --- обломки
    this.debrisMax = CONFIG.scene.debris[q.tier];
    this.debris = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), boxMaterial, this.debrisMax);
    this.debris.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.debris.frustumCulled = false;
    this.debris.count = 0;
    this.pieces = Array.from({ length: this.debrisMax }, () => ({
      pos: new THREE.Vector3(), vel: new THREE.Vector3(), rot: new THREE.Euler(), av: new THREE.Vector3(),
      size: new THREE.Vector3(), life: 0, ttl: 0, floor: 0, alive: false,
    }));
    this.object.add(this.debris);

    // --- искры
    this.sparkMax = CONFIG.scene.sparks[q.tier];
    this.sparkPos = new Float32Array(this.sparkMax * 3);
    this.sparkLife = new Float32Array(this.sparkMax);
    this.sparkVel = new Float32Array(this.sparkMax * 3);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3).setUsage(THREE.DynamicDrawUsage));
    sg.setAttribute('aLife', new THREE.BufferAttribute(this.sparkLife, 1).setUsage(THREE.DynamicDrawUsage));
    sg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    this.sparkGeo = sg;
    this.sparkMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uScale: { value: 1 }, uPixelRatio: { value: stage.dpr }, uColor: { value: new THREE.Color(CONFIG.colors.softGold) } },
      vertexShader: /* glsl */ `
        attribute float aLife; uniform float uScale, uPixelRatio; varying float vLife;
        void main() { vLife = aLife; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = (0.03 + aLife * 0.07) * uScale * uPixelRatio / -mv.z; }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor; varying float vLife;
        void main() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0 || vLife <= 0.0) discard;
          float a = pow(1.0 - d, 2.0) * vLife; gl_FragColor = vec4(uColor * (1.2 + vLife), a);
          #include <colorspace_fragment>
        }`,
    });
    additive(this.sparkMat);
    this.sparks = new THREE.Points(sg, this.sparkMat);
    this.sparks.frustumCulled = false;
    this.object.add(this.sparks);
    this.sparkCursor = 0;

    // --- вспышка
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({
      map: getGlowTexture(), color: new THREE.Color('#ffe2a6'), transparent: true, opacity: 0, depthWrite: false,
    }));
    this.flash.visible = false;
    additive(this.flash.material);
    this.object.add(this.flash);

    // --- ударная волна
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.9, 1, 64),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(CONFIG.colors.gold), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
    );
    this.ring.visible = false;
    additive(this.ring.material);
    this.object.add(this.ring);

    this.flashT = 1;
    this.ringT = 1;
    this.resize();
  }

  resize() {
    const st = this.stage;
    this.sparkMat.uniforms.uScale.value = st.viewH / (2 * Math.tan(THREE.MathUtils.degToRad(st.camera.fov / 2)));
  }

  /** Взрыв коробки в точке center, size — размер коробки, floorY — уровень «пола». */
  burst(center, size, floorY, dir = 1) {
    // разрушение — ответ на действие пользователя, поэтому обломки есть всегда;
    // при «уменьшить движение» отключена только тряска камеры (см. Stage.shake)
    this.active = true;
    this.stage.keepAlive++;
    this._alive = (this._alive || 0) + 1;

    // вспышка + волна
    this.flash.position.copy(center).add(_p.set(0, 0, size * 0.6));
    this.flash.visible = true;
    this.flashT = 0;
    this.flashSize = size * 4.2;
    this.ring.position.copy(center).add(_p.set(0, 0, size * 0.55));
    this.ring.visible = true;
    this.ringT = 0;
    this.ringSize = size * 1.25;

    {
      // обломки: части коробки 3×3×3 с разбросом, выбираем доступное количество
      const n = this.debrisMax;
      for (let i = 0; i < n; i++) {
        const pc = this.pieces[i];
        const gx = (i % 3) - 1, gy = (Math.floor(i / 3) % 3) - 1, gz = (Math.floor(i / 9) % 3) - 1;
        pc.pos.set(center.x + gx * size * 0.3, center.y + gy * size * 0.3, center.z + gz * size * 0.3);
        const out = _p.set(gx + rand(-0.6, 0.6) + dir * 0.6, gy + rand(0.2, 1.2), gz + rand(-0.4, 0.9)).normalize();
        const speed = rand(2.6, 5.4) * size;
        pc.vel.copy(out).multiplyScalar(speed);
        pc.vel.y += rand(1.5, 3.2) * size;
        pc.rot.set(rand(0, 6), rand(0, 6), rand(0, 6));
        pc.av.set(rand(-9, 9), rand(-9, 9), rand(-9, 9));
        const base = size * rand(0.16, 0.34);
        pc.size.set(base * rand(0.7, 1.4), base * rand(0.5, 1.2), base * rand(0.25, 0.9));
        pc.life = 0;
        pc.ttl = rand(1.4, 2.2);
        pc.floor = floorY + pc.size.y * 0.5;
        pc.alive = true;
      }
      this.debris.count = n;
    }

    // искры
    const sparks = this.sparkMax;
    for (let k = 0; k < sparks; k++) {
      const i = this.sparkCursor;
      this.sparkCursor = (this.sparkCursor + 1) % this.sparkMax;
      const a = rand(0, Math.PI * 2);
      const el = rand(-0.3, 1.2);
      const sp = rand(2.5, 7.5) * size;
      this.sparkPos[i * 3] = center.x;
      this.sparkPos[i * 3 + 1] = center.y;
      this.sparkPos[i * 3 + 2] = center.z + size * 0.4;
      this.sparkVel[i * 3] = Math.cos(a) * Math.cos(el) * sp + dir * size;
      this.sparkVel[i * 3 + 1] = Math.sin(el) * sp + size * 1.5;
      this.sparkVel[i * 3 + 2] = Math.sin(a) * Math.cos(el) * sp * 0.6;
      this.sparkLife[i] = rand(0.6, 1);
    }
  }

  update(dt) {
    if (!this.active) return;
    let busy = false;
    const g = -14;

    // обломки
    if (this.debris.count > 0) {
      let alive = 0;
      for (let i = 0; i < this.debris.count; i++) {
        const pc = this.pieces[i];
        if (!pc.alive) { _m.makeScale(0, 0, 0); this.debris.setMatrixAt(i, _m); continue; }
        pc.life += dt;
        pc.vel.y += g * dt;
        pc.pos.addScaledVector(pc.vel, dt);
        if (pc.pos.y < pc.floor) {
          pc.pos.y = pc.floor;
          pc.vel.y *= -0.32;
          pc.vel.x *= 0.7; pc.vel.z *= 0.7;
          pc.av.multiplyScalar(0.6);
        }
        pc.rot.x += pc.av.x * dt; pc.rot.y += pc.av.y * dt; pc.rot.z += pc.av.z * dt;
        const fade = pc.life > pc.ttl - 0.5 ? Math.max(0, (pc.ttl - pc.life) / 0.5) : 1;
        if (pc.life >= pc.ttl) pc.alive = false;
        else alive++;
        _s.copy(pc.size).multiplyScalar(ease.outCubic(fade));
        _m.compose(pc.pos, _q.setFromEuler(_e.copy(pc.rot)), _s);
        this.debris.setMatrixAt(i, _m);
      }
      this.debris.instanceMatrix.needsUpdate = true;
      if (alive === 0) this.debris.count = 0;
      else busy = true;
    }

    // искры
    let sparkAlive = false;
    for (let i = 0; i < this.sparkMax; i++) {
      if (this.sparkLife[i] <= 0) continue;
      sparkAlive = true;
      this.sparkVel[i * 3 + 1] += g * 0.35 * dt;
      const drag = Math.exp(-2.2 * dt);
      this.sparkVel[i * 3] *= drag; this.sparkVel[i * 3 + 1] *= drag; this.sparkVel[i * 3 + 2] *= drag;
      this.sparkPos[i * 3] += this.sparkVel[i * 3] * dt;
      this.sparkPos[i * 3 + 1] += this.sparkVel[i * 3 + 1] * dt;
      this.sparkPos[i * 3 + 2] += this.sparkVel[i * 3 + 2] * dt;
      this.sparkLife[i] = Math.max(0, this.sparkLife[i] - dt * 1.1);
    }
    if (sparkAlive) {
      this.sparkGeo.attributes.position.needsUpdate = true;
      this.sparkGeo.attributes.aLife.needsUpdate = true;
      this.sparkMat.uniforms.uPixelRatio.value = this.stage.dpr;
      busy = true;
    }

    // вспышка
    if (this.flashT < 1) {
      this.flashT = Math.min(1, this.flashT + dt / 0.45);
      const k = this.flashT;
      this.flash.scale.setScalar(this.flashSize * (0.5 + ease.outExpo(k) * 0.8));
      this.flash.material.opacity = (k < 0.12 ? k / 0.12 : 1 - ease.outCubic((k - 0.12) / 0.88)) * 0.95;
      busy = true;
    } else this.flash.visible = false;

    if (this.ringT < 1) {
      this.ringT = Math.min(1, this.ringT + dt / 0.6);
      const k = ease.outQuart(this.ringT);
      this.ring.scale.setScalar(this.ringSize * (0.3 + k));
      this.ring.material.opacity = (1 - this.ringT) * 0.6;
      busy = true;
    } else this.ring.visible = false;

    if (!busy) {
      this.active = false;
      this.stage.keepAlive = Math.max(0, this.stage.keepAlive - this._alive);
      this._alive = 0;
    }
  }

  dispose() {
    this.debris.geometry.dispose();
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
    this.flash.material.dispose();
    this.ring.geometry.dispose();
    this.ring.material.dispose();
  }
}
