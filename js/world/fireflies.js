import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { additive, getGlowTexture } from '../core/assets.js';

/**
 * Рой светлячков внизу первого экрана.
 *
 * Каждый светлячок — настоящий маленький гранёный кристалл (instancing, один draw call),
 * который вращается вокруг своей оси и ловит свет бликами, плюс мягкий ореол (Points).
 *
 * Физика (CPU, лёгкая): рядом с курсором светлячки разлетаются от центра,
 * собираются в плотное кольцо и кружат по нему; без курсора — пружиной возвращаются домой.
 */

const WANDER = /* glsl */ `
  vec3 wander(vec3 p, vec4 s, float time, float motion) {
    float t = time * (0.25 + s.y * 0.5) * motion;
    p.x += sin(t * 1.3 + s.x * 6.283) * 0.16 + sin(t * 0.61 + s.z * 12.0) * 0.1;
    p.y += sin(t * 1.07 + s.z * 6.283) * 0.12 + cos(t * 0.47 + s.x * 9.0) * 0.08;
    p.z += cos(t * 0.83 + s.w * 6.283) * 0.14;
    return p;
  }
`;

export class Fireflies {
  /**
   * opts: section — ключ видимости в stage.visible; colors: [основной, светлый]; fill — частицы по всей высоте секции, а не роем снизу.
   */
  constructor(stage, input, heroEl, opts = {}) {
    this.section = opts.section || 'hero';
    this.fill = !!opts.fill;
    const colA = opts.colors?.[0] || CONFIG.colors.gold, colB = opts.colors?.[1] || CONFIG.colors.softGold;
    this.stage = stage;
    this.input = input;
    this.heroEl = heroEl;
    const q = stage.quality;
    this.cfg = CONFIG.scene.fireflies;
    this.count = this.cfg.count[q.tier];
    const n = this.count;

    this.base = new Float32Array(n * 3);
    this.offset = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.seed = new Float32Array(n * 4);
    for (let i = 0; i < n * 4; i++) this.seed[i] = Math.random();
    // большинство кружит в одну сторону, часть — навстречу: живее
    this.dirSign = new Float32Array(n);
    for (let i = 0; i < n; i++) this.dirSign[i] = Math.random() < 0.82 ? 1 : -1;

    const center = new THREE.Vector3();
    this.cursor = { x: 0, y: -100, w: 0 };

    this.uniforms = {
      uTime: { value: 0 },
      uMotion: { value: q.reducedMotion ? 0.5 : 1 }, // фоновое парение тише при «уменьшить движение»
      uSize: { value: this.cfg.size },
      uScale: { value: 1 },
      uPixelRatio: { value: stage.dpr },
      uLight: { value: new THREE.Vector3(-0.6, 0.75, 0.35).normalize() },
      uGold: { value: new THREE.Color(colA) },
      uSoft: { value: new THREE.Color(colB) },
    };

    // --- кристаллы: вытянутый октаэдр, instancing
    const shard = new THREE.OctahedronGeometry(1, 0);
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', shard.getAttribute('position'));
    geo.setAttribute('normal', shard.getAttribute('normal'));
    geo.instanceCount = n;
    this.aBase = new THREE.InstancedBufferAttribute(this.base, 3);
    this.aOffset = new THREE.InstancedBufferAttribute(this.offset, 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aBase', this.aBase);
    geo.setAttribute('aOffset', this.aOffset);
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(this.seed, 4));
    geo.boundingSphere = new THREE.Sphere(center, 1e4);
    this.crystalGeo = geo;

    this.crystalMat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        attribute vec3 aBase;
        attribute vec3 aOffset;
        attribute vec4 aSeed;
        uniform float uTime, uMotion, uSize;
        varying vec3 vN;
        varying vec3 vView;
        varying vec4 vSeed;
        varying float vStir;
        ${WANDER}
        mat3 rotAxis(vec3 a, float ang) {
          a = normalize(a); float s = sin(ang), c = cos(ang), oc = 1.0 - c;
          return mat3(oc*a.x*a.x + c, oc*a.x*a.y + a.z*s, oc*a.z*a.x - a.y*s,
                      oc*a.x*a.y - a.z*s, oc*a.y*a.y + c, oc*a.y*a.z + a.x*s,
                      oc*a.z*a.x + a.y*s, oc*a.y*a.z - a.x*s, oc*a.z*a.z + c);
        }
        void main() {
          float stir = clamp(length(aOffset) * 0.7, 0.0, 1.0);
          vec3 axis = vec3(aSeed.x - 0.5, aSeed.y - 0.45, aSeed.z - 0.5);
          // вращение: потревоженные крутятся быстрее
          float ang = uTime * (0.7 + aSeed.w * 2.4) * uMotion * (1.0 + stir * 2.5) + aSeed.x * 6.283;
          mat3 R = rotAxis(axis, ang);
          float size = uSize * (0.45 + pow(aSeed.y, 2.0) * 1.7);
          vec3 local = R * (position * vec3(0.7, 1.0 + aSeed.z * 1.1, 0.7) * size);
          vec3 world = wander(aBase, aSeed, uTime, uMotion) + aOffset + local;
          vec4 mv = viewMatrix * vec4(world, 1.0);
          vN = normalize(mat3(viewMatrix) * (R * normal));
          vView = -mv.xyz;
          vSeed = aSeed;
          vStir = stir;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uLight, uGold, uSoft;
        uniform float uTime;
        varying vec3 vN;
        varying vec3 vView;
        varying vec4 vSeed;
        varying float vStir;
        void main() {
          vec3 n = normalize(vN);
          vec3 v = normalize(vView);
          vec3 l = normalize((viewMatrix * vec4(uLight, 0.0)).xyz);
          float diff = max(dot(n, l), 0.0);
          float spec = pow(max(dot(reflect(-l, n), v), 0.0), 28.0);
          float rim = pow(1.0 - max(dot(n, v), 0.0), 2.0);
          float pulse = 0.65 + 0.35 * sin(uTime * (1.0 + vSeed.z * 2.5) + vSeed.x * 40.0);
          vec3 base = mix(uGold, uSoft, vSeed.x * 0.7);
          vec3 col = base * (0.55 * pulse + 0.5 * diff)      // внутреннее свечение + свет
                   + uSoft * rim * 0.6
                   + vec3(1.0, 0.95, 0.82) * spec * 2.2;     // блик при повороте грани
          col *= 1.0 + vStir * 0.6;
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
    });
    this.crystals = new THREE.Mesh(geo, this.crystalMat);
    this.crystals.frustumCulled = false;

    // --- ореолы: те же данные, мягкое свечение вокруг каждого кристалла
    const hg = new THREE.BufferGeometry();
    hg.setAttribute('position', new THREE.BufferAttribute(this.base, 3));
    this.hOffset = new THREE.BufferAttribute(this.offset, 3).setUsage(THREE.DynamicDrawUsage);
    hg.setAttribute('aOffset', this.hOffset);
    hg.setAttribute('aSeed', new THREE.BufferAttribute(this.seed, 4));
    hg.boundingSphere = new THREE.Sphere(center, 1e4);
    this.haloGeo = hg;
    this.haloMat = additive(new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        attribute vec3 aOffset;
        uniform float uTime, uMotion, uSize, uScale, uPixelRatio;
        varying float vAlpha;
        varying float vHue;
        ${WANDER}
        void main() {
          vec3 p = wander(position, aSeed, uTime, uMotion) + aOffset;
          vec4 mv = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float size = uSize * (0.45 + pow(aSeed.y, 2.0) * 1.7) * 16.0;
          gl_PointSize = size * uScale * uPixelRatio / -mv.z;
          float stir = clamp(length(aOffset) * 0.7, 0.0, 1.0);
          float tw = 0.55 + 0.45 * sin(uTime * (0.9 + aSeed.z * 2.4) + aSeed.x * 40.0);
          vAlpha = tw * (0.45 + 0.45 * aSeed.z) * (1.0 + stir * 0.8);
          vHue = aSeed.x;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uGold, uSoft;
        varying float vAlpha;
        varying float vHue;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          if (d > 1.0) discard;
          float halo = pow(1.0 - d, 3.0);
          vec3 col = mix(uGold, uSoft, vHue * 0.5);
          gl_FragColor = vec4(col * (halo * 1.2 + pow(halo, 6.0) * 2.0), halo * vAlpha);
          #include <colorspace_fragment>
        }
      `,
    }));
    this.halos = new THREE.Points(hg, this.haloMat);
    this.halos.frustumCulled = false;
    this.halos.renderOrder = 1;

    // --- свет роя: тёплое пятно на траве и «лампа» вокруг кольца у курсора
    this.groundGlow = new THREE.Sprite(additive(new THREE.SpriteMaterial({
      map: getGlowTexture(), color: new THREE.Color(colA), opacity: 0.16,
    })));
    this.ringGlow = new THREE.Sprite(additive(new THREE.SpriteMaterial({
      map: getGlowTexture(), color: new THREE.Color(colB), opacity: 0,
    })));
    this.groundGlow.renderOrder = -1;
    this.ringGlow.renderOrder = -1;

    this.object = new THREE.Group();
    this.object.add(this.groundGlow, this.ringGlow, this.crystals, this.halos);
    this._settled = false;
    this.layout();
  }

  layout() {
    const st = this.stage;
    const heroBottom = this.heroEl.offsetTop + this.heroEl.offsetHeight;
    const yBottom = st.pageToWorldY(heroBottom);
    const band = this.fill ? this.heroEl.offsetHeight * st.wpp : st.visH0 * (st.portrait ? 0.22 : 0.26);
    for (let i = 0; i < this.count; i++) {
      const z = -2.5 + Math.random() * 5;
      const vis = st.visibleAt(z);
      // рой: плотнее к низу и к центру, но по всей ширине
      const g = (Math.random() + Math.random() + Math.random()) / 3 - 0.5;
      const spread = this.fill ? Math.random() - 0.5 : Math.random() < 0.7 ? g * 1.6 : Math.random() - 0.5;
      this.base[i * 3] = spread * vis.w * 1.02;
      this.base[i * 3 + 1] = this.fill ? yBottom + Math.random() * band : yBottom + 0.05 + Math.pow(Math.random(), 2.3) * band * (1 - Math.abs(spread) * 0.6);
      this.base[i * 3 + 2] = z;
    }
    this.aBase.needsUpdate = true;
    this.haloGeo.attributes.position.needsUpdate = true;
    this.uniforms.uScale.value = st.viewH / (2 * Math.tan(THREE.MathUtils.degToRad(st.camera.fov / 2)));

    this.groundGlow.visible = !this.fill;
    this.groundGlow.position.set(0, yBottom + band * 0.15, -2);
    this.groundGlow.scale.set(st.visW0 * 1.4, band * 1.6, 1);
  }

  resize() { this.layout(); }

  update(dt, t) {
    if (!this.stage.visible[this.section]) return;
    const st = this.stage;
    const u = this.uniforms;
    u.uTime.value = t;
    u.uPixelRatio.value = st.dpr;

    const v = this.input.get();
    // реакция на курсор/палец — это действие пользователя, поэтому работает всегда
    const active = v.active;
    const cfg = this.cfg;
    const camZ = CONFIG.scene.cameraZ;
    const camX = st.camera.position.x, camY = st.camera.position.y;
    const hx = v.rx * st.visW0 * 0.5, hy = v.ry * st.visH0 * 0.5; // курсор на z = 0 относительно камеры

    const n = this.count;
    const b = this.base, o = this.offset, vel = this.vel, s = this.seed, sg = this.dirSign;
    const damp = Math.exp(-cfg.damping * dt);
    let energy = 0, captured = 0;

    for (let i = 0; i < n; i++) {
      const i3 = i * 3, i4 = i * 4;
      const x = b[i3] + o[i3], y = b[i3 + 1] + o[i3 + 1], z = b[i3 + 2] + o[i3 + 2];
      let w = 0, fx = 0, fy = 0, fz = 0;

      if (active) {
        // курсор, спроецированный на глубину частицы: кольцо совпадает с курсором на экране
        const zf = (camZ - z) / camZ;
        const cx = camX + hx * zf, cy = camY + hy * zf;
        const dx = x - cx, dy = y - cy;
        const dist = Math.sqrt(dx * dx + dy * dy) + 1e-4;
        const cap = cfg.captureRadius * zf;
        if (dist < cap) {
          w = Math.min(1, (1 - dist / cap) / 0.45); // плато у центра, мягкий край
          const nx = dx / dist, ny = dy / dist;
          const r0 = cfg.ringRadius * zf * (0.82 + s[i4 + 1] * 0.36);
          // радиальная пружина к кольцу: изнутри — разлёт, снаружи — притяжение
          const radial = (r0 - dist) * cfg.ring * w;
          fx += nx * radial;
          fy += ny * radial;
          // кружение по кольцу
          const orb = cfg.orbit * w * sg[i] * (0.7 + s[i4 + 2] * 0.6);
          fx += -ny * orb;
          fy += nx * orb;
          // кольцо собирается ближе к одной глубине — выглядит плотнее
          fz += (0.4 - z) * cfg.ring * 0.15 * w;
          captured += w;
        }
      }
      const home = cfg.spring * (1 - w * 0.88);
      fx -= o[i3] * home;
      fy -= o[i3 + 1] * home;
      fz -= o[i3 + 2] * home;

      vel[i3] = (vel[i3] + fx * dt) * damp;
      vel[i3 + 1] = (vel[i3 + 1] + fy * dt) * damp;
      vel[i3 + 2] = (vel[i3 + 2] + fz * dt) * damp;
      o[i3] += vel[i3] * dt;
      o[i3 + 1] += vel[i3 + 1] * dt;
      o[i3 + 2] += vel[i3 + 2] * dt;
      energy += Math.abs(vel[i3]) + Math.abs(vel[i3 + 1]) + Math.abs(o[i3]) + Math.abs(o[i3 + 1]);
    }

    // свет кольца: чем больше светлячков собралось, тем ярче пятно вокруг курсора
    const target = Math.min(1, captured / 40);
    this.cursor.w += (target - this.cursor.w) * (1 - Math.exp(-4 * dt));
    if (active) { this.cursor.x = camX + hx; this.cursor.y = camY + hy; }
    this.ringGlow.position.set(this.cursor.x, this.cursor.y, 0.2);
    this.ringGlow.scale.setScalar(cfg.ringRadius * 4.2);
    this.ringGlow.material.opacity = this.cursor.w * 0.32;
    this.ringGlow.visible = this.cursor.w > 0.01;
    this.groundGlow.material.opacity = 0.16 + Math.sin(t * 0.7) * 0.03;

    // когда рой успокоился — не гоняем данные на GPU
    const settled = energy < n * 0.0005;
    if (!settled || !this._settled) {
      this.aOffset.needsUpdate = true;
      this.hOffset.needsUpdate = true;
    }
    this._settled = settled;
  }

  dispose() {
    this.crystalGeo.dispose();
    this.crystalMat.dispose();
    this.haloGeo.dispose();
    this.haloMat.dispose();
    this.groundGlow.material.dispose();
    this.ringGlow.material.dispose();
  }
}
