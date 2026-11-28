import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { getGlowTexture, additive } from '../core/assets.js';
import { damp, clamp } from '../utils/math.js';

/**
 * Процедурная реалистичная Луна.
 * Поверхность (альбедо + рельеф кратеров) один раз «запекается» на GPU
 * в равнопромежуточные текстуры; в кадре — обычный дешёвый материал с bumpMap.
 */

const BAKE_FRAG = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uMode; // 0 — альбедо, 1 — высота
  #define PI 3.14159265

  vec3 hash3(vec3 p) {
    p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)));
    return fract(sin(p) * 43758.5453123);
  }
  float hash1(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x) {
    vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash1(i), hash1(i + vec3(1,0,0)), f.x), mix(hash1(i + vec3(0,1,0)), hash1(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash1(i + vec3(0,0,1)), hash1(i + vec3(1,0,1)), f.x), mix(hash1(i + vec3(0,1,1)), hash1(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 6; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }

  // поле кратеров: x — рельеф, y — яркость выбросов (свежие кратеры светлее)
  vec2 craters(vec3 p, float scale, float density, float seed) {
    p = p * scale + seed;
    vec3 i = floor(p); vec3 f = fract(p);
    float h = 0.0; float bright = 0.0;
    for (int x = -1; x <= 1; x++)
    for (int y = -1; y <= 1; y++)
    for (int z = -1; z <= 1; z++) {
      vec3 g = vec3(float(x), float(y), float(z));
      vec3 o = hash3(i + g);
      if (o.z > density) continue;
      vec3 r = g + o * 0.8 + 0.1 - f;
      float rad = mix(0.12, 0.46, o.x * o.x);
      float t = length(r) / rad;
      if (t > 2.2) continue;
      float bowl = t < 1.0 ? (t * t - 1.0) * (1.0 - 0.35 * smoothstep(0.0, 0.35, 0.35 - t)) : 0.0;
      float rim = exp(-pow((t - 1.0) * 3.6, 2.0)) * 0.42;
      float ejecta = t > 1.0 ? exp(-(t - 1.0) * 3.0) * 0.12 : 0.0;
      float fresh = step(0.82, o.y);
      h += (bowl * 0.75 + rim + ejecta * 0.3) * rad;
      bright += fresh * (exp(-pow((t - 1.0) * 2.2, 2.0)) * 0.6 + (t < 1.0 ? 0.25 : 0.0));
    }
    return vec2(h, bright);
  }

  void main() {
    float lon = (vUv.x - 0.5) * 2.0 * PI;
    float lat = (vUv.y - 0.5) * PI;
    vec3 d = vec3(cos(lat) * sin(lon), sin(lat), cos(lat) * cos(lon));

    float seas = fbm(d * 1.25 + vec3(2.3, 0.7, 5.1));
    float maria = smoothstep(0.5, 0.6, seas);
    float detail = fbm(d * 9.0);

    vec2 c1 = craters(d, 3.0, 0.55, 1.7);
    vec2 c2 = craters(d, 7.0, 0.6, 9.3);
    vec2 c3 = craters(d, 16.0, 0.7, 23.1);
    vec2 c4 = craters(d, 38.0, 0.75, 41.7);
    // в морях кратеров меньше (лава их «затопила»)
    float flood = 1.0 - maria * 0.75;
    float h = (c1.x * 1.0 + c2.x * 0.7 + c3.x * 0.45 + c4.x * 0.25) * flood - maria * 0.08 + detail * 0.05;
    float bright = (c1.y + c2.y * 0.8 + c3.y * 0.5) * flood;

    if (uMode < 0.5) {
      vec3 highland = vec3(0.58, 0.57, 0.55);
      vec3 sea = vec3(0.2, 0.205, 0.215);
      vec3 col = mix(highland, sea, maria * 0.92);
      col *= 0.8 + 0.35 * detail;
      col += bright * 0.16;
      col *= 0.92 + clamp(h * 1.4, -0.12, 0.12);
      gl_FragColor = vec4(col, 1.0);
    } else {
      float v = clamp(0.5 + h * 1.1, 0.0, 1.0);
      gl_FragColor = vec4(v, v, v, 1.0);
    }
  }
`;

function bakeTextures(renderer, width) {
  const height = width / 2;
  const make = () => {
    const rt = new THREE.WebGLRenderTarget(width, height, {
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping,
    });
    rt.texture.anisotropy = 4;
    return rt;
  };
  const albedo = make();
  const heightRT = make();
  const mat = new THREE.ShaderMaterial({
    uniforms: { uMode: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: BAKE_FRAG,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const prevTarget = renderer.getRenderTarget();
  const prevTone = renderer.toneMapping;
  renderer.toneMapping = THREE.NoToneMapping;
  mat.uniforms.uMode.value = 0;
  renderer.setRenderTarget(albedo);
  renderer.render(scene, cam);
  mat.uniforms.uMode.value = 1;
  renderer.setRenderTarget(heightRT);
  renderer.render(scene, cam);
  renderer.setRenderTarget(prevTarget);
  renderer.toneMapping = prevTone;

  quad.geometry.dispose();
  mat.dispose();
  return { albedo, height: heightRT };
}

export class Moon {
  constructor(stage, input) {
    this.stage = stage;
    this.input = input;
    this.cfg = CONFIG.scene.moon;

    this.object = new THREE.Group();
    this.tilt = new THREE.Group();
    this.spin = new THREE.Group();
    this.object.add(this.tilt);
    this.tilt.add(this.spin);
    this.object.visible = false;

    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: getGlowTexture(), color: new THREE.Color('#d9c7a0'), transparent: true, opacity: 0, depthWrite: false,
    }));
    glow.position.z = -0.6;
    glow.renderOrder = -1;
    additive(glow.material);
    this.glow = glow;
    this.object.add(glow);

    // широкий холодный ореол: лунный свет, подсвечивающий облака на фото
    const haze = new THREE.Sprite(additive(new THREE.SpriteMaterial({
      map: getGlowTexture(), color: new THREE.Color('#c9d0da'), opacity: 0,
    })));
    haze.position.z = -1.2;
    haze.renderOrder = -2;
    this.haze = haze;
    this.object.add(haze);

    this.rot = { x: 0, y: 0 };
    this.intro = 0;
    this.radius = 1;
  }

  /** Синхронно: запекание занимает доли секунды на GPU. */
  build() {
    const q = this.stage.quality;
    const size = q.tier === 'high' ? 2048 : 1024;
    this.maps = bakeTextures(this.stage.renderer, size);

    const seg = q.tier === 'low' ? 96 : 160;
    this.geometry = new THREE.SphereGeometry(1, seg, seg / 2);
    // Собственное освещение Луны: независимо от света сцены (он настроен под клинок и коробки)
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.maps.albedo.texture },
        uHeight: { value: this.maps.height.texture },
        uLight: { value: new THREE.Vector3(-1, 0.38, 0.08).normalize() },
        uBump: { value: 0.035 },
        uRim: { value: new THREE.Color('#e8c98a') },
      },
      vertexShader: /* glsl */ `
        uniform vec3 uLight;
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        varying vec3 vLight;
        void main() {
          vUv = uv;
          vNormal = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = mv.xyz;
          vLight = normalize((viewMatrix * vec4(uLight, 0.0)).xyz);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap, uHeight;
        uniform float uBump;
        uniform vec3 uRim;
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        varying vec3 vLight;

        vec3 bumpNormal(vec3 n) {
          vec2 dSTdx = dFdx(vUv), dSTdy = dFdy(vUv);
          float h = texture2D(uHeight, vUv).x;
          float dBx = texture2D(uHeight, vUv + dSTdx).x - h;
          float dBy = texture2D(uHeight, vUv + dSTdy).x - h;
          vec3 sx = dFdx(vViewPos), sy = dFdy(vViewPos);
          vec3 r1 = cross(sy, n), r2 = cross(n, sx);
          float det = dot(sx, r1);
          vec3 grad = sign(det) * (dBx * r1 + dBy * r2) * uBump;
          return normalize(abs(det) * n - grad);
        }

        void main() {
          vec3 n = normalize(vNormal);
          vec3 nb = bumpNormal(n);
          vec3 albedo = texture2D(uMap, vUv).rgb;
          float ndl = dot(nb, vLight);
          // мягкий терминатор + лёгкий «лунный» обратный рассеянный свет
          float diff = smoothstep(-0.06, 0.45, ndl) * (0.4 + 0.6 * max(ndl, 0.0));
          vec3 col = albedo * diff * 1.85;
          col += albedo * vec3(0.022, 0.026, 0.034);                // пепельный свет
          float fres = pow(1.0 - max(dot(n, normalize(-vViewPos)), 0.0), 3.0);
          col += uRim * fres * (0.025 + 0.25 * smoothstep(-0.1, 0.6, dot(n, vLight)));
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.spin.add(this.mesh);
    this.spin.rotation.set(0.25, -1.9, 0.08);
    this.layout();
    this.object.visible = true;
  }

  layout() {
    const st = this.stage;
    const z = this.cfg.depth;
    const vis = st.visibleAt(z);
    let r, x, fy;
    if (st.portrait) {
      r = Math.min(vis.w * 0.27, vis.h * 0.15);
      x = 0;
      fy = st.compact ? 0.24 : 0.26;
    } else {
      r = Math.min(vis.h * 0.21, vis.w * 0.14);
      x = vis.w / 2 - r - vis.w * 0.1;
      fy = 0.31; // высоко в небе над холмом с фото
    }
    this.radius = r;
    this.base = new THREE.Vector3(x, (0.5 - fy) * vis.h, z);
    this.object.position.copy(this.base);
    this.tilt.scale.setScalar(r);
    this.glow.scale.setScalar(r * 4.2);
    this.haze.scale.setScalar(r * 11);
  }

  resize() { if (this.mesh) this.layout(); }

  update(dt, t) {
    if (!this.mesh || !this.stage.visible.hero) return;
    const cfg = this.cfg;
    const rm = this.stage.quality.reducedMotion;
    const inp = this.input.get();

    const maxT = rm ? cfg.maxTilt * 0.4 : cfg.maxTilt;
    const tx = clamp(-inp.y, -1, 1) * maxT * 0.75;
    const ty = clamp(inp.x, -1, 1) * maxT;
    this.rot.x = damp(this.rot.x, tx, cfg.follow, dt);
    this.rot.y = damp(this.rot.y, ty, cfg.follow, dt);
    this.tilt.rotation.set(this.rot.x, this.rot.y, 0);
    this.spin.rotation.y += cfg.spin * dt * (rm ? 0.3 : 1);

    this.intro = Math.min(1, this.intro + dt * 0.5);
    const k = 1 - Math.pow(1 - this.intro, 3);
    const bob = rm ? 0 : Math.sin(t * 0.45) * 0.06;
    this.object.position.set(
      this.base.x + this.rot.y * 0.25,
      this.base.y + bob - (1 - k) * 0.35,
      this.base.z,
    );
    this.tilt.scale.setScalar(this.radius * (0.94 + 0.06 * k));
    this.glow.material.opacity = 0.18 * k;
    // ореол чуть «дышит», как свет сквозь облака
    this.haze.material.opacity = (0.075 + Math.sin(t * 0.23) * 0.015) * k;
  }

  dispose() {
    this.geometry?.dispose();
    this.material?.dispose();
    this.maps?.albedo.dispose();
    this.maps?.height.dispose();
    this.glow.material.dispose();
    this.haze.material.dispose();
  }
}
