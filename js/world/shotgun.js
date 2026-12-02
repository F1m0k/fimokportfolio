import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { getGlowTexture, additive, loadGLTF } from '../core/assets.js';
import { damp, ease, clamp } from '../utils/math.js';

const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 1, 0);
const _corners = Array.from({ length: 8 }, () => new THREE.Vector3());

/** Текстура ореха для приклада и цевья: волокна и лак. */
function woodTexture() {
  const w = 512, h = 128;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, '#5a3218');
  grd.addColorStop(0.5, '#6e3d1d');
  grd.addColorStop(1, '#432410');
  g.fillStyle = grd;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) {
    const y = Math.random() * h;
    g.strokeStyle = `rgba(${Math.random() > 0.5 ? '30,14,4' : '150,90,45'},${0.15 + Math.random() * 0.25})`;
    g.lineWidth = 0.6 + Math.random() * 1.6;
    g.beginPath();
    g.moveTo(0, y);
    for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x * 0.02 + i) * (2 + Math.random() * 3));
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Рифлёное цевьё: тёмные кольца по текстуре. */
function gripTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = '#5c3319';
  g.fillRect(0, 0, 256, 32);
  for (let x = 6; x < 256; x += 16) { g.fillStyle = 'rgba(20,10,3,0.75)'; g.fillRect(x, 0, 5, 32); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Текстура вспышки выстрела: лучи + ядро. */
function flashTexture() {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d');
  g.translate(s / 2, s / 2);
  for (let i = 0; i < 9; i++) {
    g.rotate((Math.PI * 2) / 9 + Math.random() * 0.2);
    const len = s * (0.3 + Math.random() * 0.2);
    const grd = g.createLinearGradient(0, 0, len, 0);
    grd.addColorStop(0, 'rgba(255,240,200,1)');
    grd.addColorStop(1, 'rgba(255,150,40,0)');
    g.fillStyle = grd;
    g.beginPath();
    g.moveTo(0, -4); g.lineTo(len, 0); g.lineTo(0, 4); g.fill();
  }
  const core = g.createRadialGradient(0, 0, 0, 0, 0, s * 0.2);
  core.addColorStop(0, 'rgba(255,255,240,1)');
  core.addColorStop(1, 'rgba(255,170,60,0)');
  g.fillStyle = core;
  g.beginPath(); g.arc(0, 0, s * 0.2, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Профиль (u — вдоль ствола, v — вверх) → выдавленная деталь с фаской, ствол вдоль +Z. */
function profile(points, depth, bevel) {
  const s = new THREE.Shape();
  points.forEach(([u, v], i) => (i ? s.lineTo(u, v) : s.moveTo(u, v)));
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 8 });
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(-Math.PI / 2); // u → +Z, глубина → X
  geo.computeVertexNormals();
  return geo;
}

/**
 * Помповый дробовик, собранный процедурно: вороненая сталь, орех, золотые акценты.
 * Состояния: hidden → float (ждёт, пока возьмут) → held (целится) ⇄ fire (отдача, помпа).
 */
export class Shotgun {
  constructor(stage) {
    this.stage = stage;
    this.object = new THREE.Group();
    this.object.visible = false;
    this.gun = new THREE.Group();     // вся модель, ствол вдоль +Z
    this.object.add(this.gun);
    this.state = 'hidden';
    this.ready = true;

    const steel = new THREE.MeshStandardMaterial({ color: 0x24272c, metalness: 0.92, roughness: 0.3, envMapIntensity: 1.3 });
    const steelDark = new THREE.MeshStandardMaterial({ color: 0x16181b, metalness: 0.85, roughness: 0.42, envMapIntensity: 1 });
    const gold = new THREE.MeshStandardMaterial({ color: new THREE.Color(CONFIG.colors.gold), metalness: 1, roughness: 0.26, envMapIntensity: 1.4 });
    this.woodTex = woodTexture();
    this.gripTex = gripTexture();
    const wood = new THREE.MeshStandardMaterial({ map: this.woodTex, roughness: 0.42, metalness: 0, envMapIntensity: 0.6 });
    const grip = new THREE.MeshStandardMaterial({ map: this.gripTex, roughness: 0.55, metalness: 0 });
    this.materials = [steel, steelDark, gold, wood, grip];
    const g = this.gun;

    // ствольная коробка
    const receiver = new THREE.Mesh(profile([[-0.1, -0.075], [0.44, -0.075], [0.44, 0.075], [0.02, 0.095], [-0.1, 0.065]], 0.07, 0.012), steel);
    g.add(receiver);
    // золотая гравировка по коробке
    const inlay = new THREE.Mesh(new THREE.BoxGeometry(0.084, 0.006, 0.4), gold);
    inlay.position.set(0, 0.03, 0.17);
    g.add(inlay);
    // ствол и подствольный магазин
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.032, 1.08, 20), steel);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.04, 0.98);
    g.add(barrel);
    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.05, 20), steelDark);
    muzzle.rotation.x = Math.PI / 2;
    muzzle.position.set(0, 0.04, 1.5);
    g.add(muzzle);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.84, 16), steelDark);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, -0.032, 0.86);
    g.add(tube);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 16), gold);
    cap.rotation.x = Math.PI / 2;
    cap.position.set(0, -0.032, 1.29);
    g.add(cap);
    // мушка
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 8), gold);
    bead.position.set(0, 0.078, 1.47);
    g.add(bead);
    // цевьё (двигается при перезарядке)
    this.pump = new THREE.Group();
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.05, 0.36, 24, 1), grip);
    fore.rotation.x = Math.PI / 2;
    fore.scale.set(1, 1, 0.92);
    this.gripTex.repeat.set(1, 1);
    this.pump.add(fore);
    this.pump.position.set(0, -0.028, 0.78);
    this.pumpHome = 0.78;
    g.add(this.pump);
    // приклад с пистолетной шейкой
    const stock = new THREE.Mesh(profile([
      [-0.08, 0.065], [-0.36, 0.05], [-0.98, 0.02], [-1.0, -0.06], [-0.99, -0.25], [-0.93, -0.28],
      [-0.5, -0.13], [-0.32, -0.17], [-0.22, -0.23], [-0.14, -0.2], [-0.1, -0.075],
    ], 0.07, 0.016), wood);
    g.add(stock);
    const butt = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.32, 0.03), steelDark);
    butt.position.set(0, -0.12, -1.0);
    butt.rotation.x = -0.12;
    g.add(butt);
    // спусковая скоба и крючок
    const guard = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.008, 8, 24, Math.PI), steel);
    guard.rotation.set(0, Math.PI / 2, Math.PI);
    guard.position.set(0, -0.075, 0.06);
    g.add(guard);
    const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.05, 0.016), gold);
    trigger.position.set(0, -0.1, 0.07);
    trigger.rotation.x = 0.3;
    g.add(trigger);
    // окно выброса гильзы (справа)
    this.ejectPort = new THREE.Vector3(0.05, 0.03, 0.22);

    // нормализуем длину
    const box = new THREE.Box3().setFromObject(g);
    this.len = box.getSize(new THREE.Vector3()).z;
    this.muzzleLocal = new THREE.Vector3(0, 0.04, 1.53);
    this.localBox = box;
    this.k = CONFIG.scene.shotgun.length / this.len;

    // вспышка, свет выстрела и гильзы
    this.flashTex = flashTexture();
    this.flash = new THREE.Sprite(additive(new THREE.SpriteMaterial({ map: this.flashTex, color: 0xffd9a0, opacity: 0 })));
    this.flash.position.copy(this.muzzleLocal).add(new THREE.Vector3(0, 0, 0.12));
    this.flash.scale.setScalar(0.001);
    g.add(this.flash);
    this.glow = new THREE.Sprite(additive(new THREE.SpriteMaterial({ map: getGlowTexture(), color: 0xffb060, opacity: 0 })));
    this.glow.position.copy(this.flash.position);
    g.add(this.glow);
    this.light = new THREE.PointLight(0xffb060, 0, 6, 2);
    this.light.position.copy(this.flash.position);
    g.add(this.light);

    const shellGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.1, 12);
    const shellMat = new THREE.MeshStandardMaterial({ color: 0x8e2a20, roughness: 0.5, metalness: 0.1 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xc79a4b, roughness: 0.3, metalness: 1 });
    this.shellGeo = shellGeo;
    this.materials.push(shellMat, brassMat);
    this.brassGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.03, 12);
    this.shells = Array.from({ length: 3 }, () => {
      const sh = new THREE.Group();
      sh.add(new THREE.Mesh(shellGeo, shellMat));
      const br = new THREE.Mesh(this.brassGeo, brassMat);
      br.position.y = -0.05;
      sh.add(br);
      sh.visible = false;
      this.stage.scene.add(sh);
      return { obj: sh, vel: new THREE.Vector3(), spin: new THREE.Vector3(), life: 0 };
    });
    this.shellCursor = 0;

    // динамика
    this.pos = new THREE.Vector3();
    this.quat = new THREE.Quaternion();
    this.aim = new THREE.Vector3(0, 0, -10);
    this.recoil = 0;
    this.recoilV = 0;
    this.pumpK = 0;
    this.present = 0;
    this.appearK = 0;
    this.flashT = 1;
  }

  /**
   * Модель «Jolly the Shotgun» заменяет процедурный дробовик, если загрузилась.
   * Ориентация определяется сама: длинная ось — ствол (+Z), дуло — на тонком конце.
   * Материал specular-glossiness переводится в металл/шероховатость на лету (один раз).
   */
  async loadModel() {
    try {
      const gltf = await loadGLTF(CONFIG.assets.shotgun);
      gltf.scene.updateMatrixWorld(true);
      let src = null;
      gltf.scene.traverse((o) => { if (o.isMesh && !src) src = o; });
      const geo = src.geometry.clone();
      geo.applyMatrix4(src.matrixWorld);
      geo.computeBoundingBox();
      const size = geo.boundingBox.getSize(new THREE.Vector3());
      const c = geo.boundingBox.getCenter(new THREE.Vector3());
      geo.translate(-c.x, -c.y, -c.z);
      const axes = ['x', 'y', 'z'].sort((a, b) => size[b] - size[a]);
      const unit = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
      // строки матрицы: новая X = третья ось, Y = вторая (высота), Z = длинная (ствол)
      geo.applyMatrix4(new THREE.Matrix4().makeBasis(unit[axes[2]], unit[axes[1]], unit[axes[0]]).transpose());
      // приклад толще ствола: толстый конец должен оказаться сзади (−Z)
      const pos = geo.attributes.position;
      const half = size[axes[0]] / 2;
      let front = [Infinity, -Infinity], back = [Infinity, -Infinity];
      for (let i = 0; i < pos.count; i++) {
        const z = pos.getZ(i), y = pos.getY(i);
        if (z > half * 0.8) { front[0] = Math.min(front[0], y); front[1] = Math.max(front[1], y); }
        if (z < -half * 0.8) { back[0] = Math.min(back[0], y); back[1] = Math.max(back[1], y); }
      }
      if (front[1] - front[0] > back[1] - back[0]) geo.rotateY(Math.PI);
      if (CONFIG.scene.shotgun.flipUp) geo.rotateZ(Math.PI);
      // масштаб и положение как у процедурной модели — вся логика (дуло, гильзы) остаётся прежней
      const k = this.len / size[axes[0]];
      geo.scale(k, k, k);
      geo.translate(0, 0, (this.localBox.max.z + this.localBox.min.z) / 2);
      geo.computeBoundingBox();
      // дуло: средняя высота вершин у переднего конца
      let my = 0, mn = 0;
      for (let i = 0; i < pos.count; i++) if (pos.getZ(i) > geo.boundingBox.max.z - 0.06) { my += pos.getY(i); mn++; }
      this.muzzleLocal.set(0, mn ? my / mn : 0, geo.boundingBox.max.z + 0.02);
      this.flash.position.copy(this.muzzleLocal).add(new THREE.Vector3(0, 0, 0.12));
      this.glow.position.copy(this.flash.position);
      this.light.position.copy(this.flash.position);

      const mat = src.material;
      mat.envMapIntensity = 1.2;
      const sgIndex = mat.userData?.specGlossTexture;
      if (sgIndex !== undefined) {
        const sg = await gltf.parser.getDependency('texture', sgIndex);
        const img = sg.image;
        const cv = document.createElement('canvas');
        cv.width = img.width; cv.height = img.height;
        const g = cv.getContext('2d');
        g.drawImage(img, 0, 0);
        const data = g.getImageData(0, 0, cv.width, cv.height);
        const px = data.data;
        for (let i = 0; i < px.length; i += 4) {
          const spec = (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) / 255;
          const gloss = px[i + 3] / 255;
          px[i] = 0;
          px[i + 1] = Math.round((1 - gloss * 0.9) * 255);                       // шероховатость
          px[i + 2] = Math.round(Math.min(1, Math.max(0, (spec - 0.08) / 0.45)) * 255); // металл
          px[i + 3] = 255;
        }
        g.putImageData(data, 0, 0);
        const mr = new THREE.CanvasTexture(cv);
        mr.flipY = false;
        mat.roughnessMap = mat.metalnessMap = mr;
        mat.roughness = 1;
        mat.metalness = 1;
        sg.dispose();
        this.mrTex = mr;
      }
      mat.needsUpdate = true;

      // убираем процедурные детали, оставляя вспышку и свет
      [...this.gun.children].forEach((ch) => { if (ch !== this.flash && ch !== this.glow && ch !== this.light) this.gun.remove(ch); });
      this.model = new THREE.Mesh(geo, mat);
      this.gun.add(this.model);
      this.pump = new THREE.Group(); // у модели цевьё не отдельное — «передёргиваем» весь дробовик
      this.pumpHome = 0;
      this.localBox = geo.boundingBox.clone();
      this.modelMats = [mat];
    } catch (err) {
      console.warn('[shotgun] модель не загрузилась, остаётся процедурная', err);
    }
  }

  /** Поза «в руках» и место «в воздухе» задаёт сценарий (зависит от экрана). */
  setAnchors({ held, float }) {
    this.heldPos = held;
    this.floatPos = float;
  }

  appear() {
    if (this.state !== 'hidden') return;
    this.state = 'float';
    this.object.visible = true;
    this.appearK = 0;
    this.pos.copy(this.floatPos).add(_v.set(1.2, -2.2, -1.5));
  }

  hide() {
    if (this.state === 'hidden') return;
    this.state = 'hidden';
  }

  take() {
    this.state = 'held';
    this.pumpAction(0.1);
  }

  get held() { return this.state === 'held' || this.state === 'fire'; }

  /** Цель — мировая точка, куда смотрит ствол. */
  aimAt(v) { this.aim.copy(v); }

  /** Выстрел: отдача, вспышка, свет; через паузу — помпа и выброс гильзы. */
  fire() {
    if (this.state !== 'held') return false;
    this.state = 'fire';
    this.recoilV = 9;
    this.flashT = 0;
    this.flash.material.rotation = Math.random() * Math.PI;
    this.stage.shake(0.06);
    setTimeout(() => this.pumpAction(0), 260);
    setTimeout(() => { if (this.state === 'fire') this.state = 'held'; }, 820);
    return true;
  }

  pumpAction(delay) {
    this.stage.tweens.add({
      duration: 0.36, delay, ease: (t) => t,
      update: (_, k) => { this.pumpK = Math.sin(k * Math.PI); },
      complete: () => { this.pumpK = 0; },
    });
    setTimeout(() => { this.onPump?.(); this._eject(); }, (delay + 0.12) * 1000);
  }

  _eject() {
    const sh = this.shells[this.shellCursor];
    this.shellCursor = (this.shellCursor + 1) % this.shells.length;
    this.gun.updateMatrixWorld(true);
    sh.obj.position.copy(this.ejectPort).applyMatrix4(this.gun.matrixWorld);
    sh.obj.scale.setScalar(this.object.scale.x);
    const right = _v.set(1, 0, 0).applyQuaternion(this.object.quaternion);
    sh.vel.copy(right).multiplyScalar(2.6).add(new THREE.Vector3(0, 3.2, 0.6));
    sh.spin.set(Math.random() * 14, Math.random() * 14, Math.random() * 14);
    sh.life = 0;
    sh.obj.visible = true;
    this.stage.keepAlive++;
    sh.alive = true;
  }

  /** Экранный прямоугольник (для зоны «взять»). */
  screenRect() {
    if (!this.object.visible) return null;
    this.object.updateMatrixWorld(true);
    const b = this.localBox;
    let i = 0;
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) _corners[i++].set(x, y, z).applyMatrix4(this.gun.matrixWorld);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const out = { x: 0, y: 0 };
    for (const c of _corners) {
      this.stage.toScreen(c, out);
      minX = Math.min(minX, out.x); maxX = Math.max(maxX, out.x);
      minY = Math.min(minY, out.y); maxY = Math.max(maxY, out.y);
    }
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }

  muzzleWorld(out = new THREE.Vector3()) {
    return out.copy(this.muzzleLocal).applyMatrix4(this.gun.matrixWorld);
  }

  update(dt, t) {
    // гильзы живут своей жизнью, даже когда дробовик спрятан
    for (const sh of this.shells) {
      if (!sh.alive) continue;
      sh.life += dt;
      sh.vel.y -= 11 * dt;
      sh.obj.position.addScaledVector(sh.vel, dt);
      sh.obj.rotation.x += sh.spin.x * dt; sh.obj.rotation.y += sh.spin.y * dt; sh.obj.rotation.z += sh.spin.z * dt;
      if (sh.life > 1.2) { sh.alive = false; sh.obj.visible = false; this.stage.keepAlive = Math.max(0, this.stage.keepAlive - 1); }
    }
    if (!this.floatPos) return;

    const target = this.state === 'hidden' || this.away ? 0 : 1;
    this.present = damp(this.present, target, target ? 6 : 10, dt);
    this.object.visible = this.present > 0.01;
    if (!this.object.visible) return;

    const rm = this.stage.quality.reducedMotion;
    if (this.state === 'float') {
      this.appearK = Math.min(1, this.appearK + dt * 0.9);
      const e = ease.outCubic(this.appearK);
      _v.copy(this.floatPos).add(new THREE.Vector3(0, rm ? 0 : Math.sin(t * 1.5) * 0.06, 0));
      this.pos.lerp(_v, 1 - Math.exp(-5 * dt));
      // медленно вращается, показывая себя, и тянется дулом к центру сцены
      const spin = (rm ? 0 : t * 0.5) + (1 - e) * 4;
      _q.setFromEuler(new THREE.Euler(0.15 + Math.sin(t * 0.8) * 0.05, spin, -0.3));
      this.quat.slerp(_q, 1 - Math.exp(-6 * dt));
    } else {
      // в руках: снизу справа, ствол смотрит на цель
      this.pos.lerp(this.heldPos, 1 - Math.exp(-9 * dt));
      _m.lookAt(this.pos, this.aim, _up);
      _q.setFromRotationMatrix(_m);
      // lookAt направляет −Z на цель; модель смотрит стволом в +Z — разворачиваем
      _q.multiply(new THREE.Quaternion().setFromAxisAngle(_up, Math.PI));
      this.quat.slerp(_q, 1 - Math.exp(-(this.state === 'fire' ? 18 : 12) * dt));
    }

    // отдача: пружина
    this.recoilV += (-this.recoil * 120 - this.recoilV * 14) * dt;
    this.recoil += this.recoilV * dt;
    this.recoil = clamp(this.recoil, -0.2, 0.6);

    this.object.position.copy(this.pos);
    this.object.quaternion.copy(this.quat);
    // в воздухе дробовик крупнее — его надо заметить; в руках — как оружие от первого лица
    this.scaleK = damp(this.scaleK ?? 1.35, this.state === 'float' ? 1.35 : 1, 6, dt);
    this.object.scale.setScalar(this.k * this.scaleK * ease.outCubic(this.present));
    // отдача уводит назад и задирает ствол
    this.gun.position.set(0, 0, -this.recoil * 0.35);
    this.gun.rotation.set(-this.recoil * 0.55, 0, 0);
    this.pump.position.z = this.pumpHome - this.pumpK * 0.2;
    if (this.model) { this.model.position.z = -this.pumpK * 0.07; this.model.rotation.z = this.pumpK * 0.18; }

    // вспышка
    if (this.flashT < 1) {
      this.flashT = Math.min(1, this.flashT + dt / 0.12);
      const k = 1 - this.flashT;
      this.flash.material.opacity = k;
      this.flash.scale.setScalar(0.55 + (1 - k) * 0.4);
      this.glow.material.opacity = k * 0.9;
      this.glow.scale.setScalar(1.6);
      this.light.intensity = k * 40;
    } else {
      this.flash.material.opacity = 0;
      this.glow.material.opacity = 0;
      this.light.intensity = 0;
    }
  }

  dispose() {
    this.gun.traverse((o) => o.geometry?.dispose());
    this.materials.forEach((m) => m.dispose());
    this.woodTex.dispose();
    this.gripTex.dispose();
    this.flashTex.dispose();
    this.flash.material.dispose();
    this.glow.material.dispose();
    this.shellGeo.dispose();
    this.brassGeo.dispose();
    this.shells.forEach((s) => this.stage.scene.remove(s.obj));
    this.model?.geometry.dispose();
    this.modelMats?.forEach((m) => { m.map?.dispose(); m.normalMap?.dispose(); m.aoMap?.dispose(); m.dispose(); });
    this.mrTex?.dispose();
  }
}
