import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CONFIG } from '../config.js';
import { getGlowTexture, additive } from '../core/assets.js';
import { damp, ease, rand } from '../utils/math.js';

const FONT_D = "'Cormorant Garamond', serif";
const FONT_B = "'Manrope', sans-serif";

/** Текстура корпуса: тёмный графит, фаска-рамка, золотые уголки. Одна на все коробки. */
function makeBodyTexture() {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, s, s);
  grd.addColorStop(0, '#2b3038');
  grd.addColorStop(0.5, '#1a1d22');
  grd.addColorStop(1, '#121418');
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
  // шлифовка металла
  g.globalAlpha = 0.05;
  for (let i = 0; i < 900; i++) {
    g.fillStyle = Math.random() > 0.5 ? '#ffffff' : '#000000';
    g.fillRect(0, Math.random() * s, s, Math.random() * 1.4);
  }
  g.globalAlpha = 1;
  // утопленная панель
  const m = 46;
  g.strokeStyle = 'rgba(0,0,0,0.55)';
  g.lineWidth = 6;
  g.strokeRect(m, m, s - m * 2, s - m * 2);
  g.strokeStyle = 'rgba(255,255,255,0.08)';
  g.lineWidth = 2;
  g.strokeRect(m + 4, m + 4, s - (m + 4) * 2, s - (m + 4) * 2);
  // золотые уголки
  g.strokeStyle = '#D6A84F';
  g.lineWidth = 5;
  const L = 64, o = 22;
  [[o, o, 1, 1], [s - o, o, -1, 1], [o, s - o, 1, -1], [s - o, s - o, -1, -1]].forEach(([x, y, dx, dy]) => {
    g.beginPath();
    g.moveTo(x, y + dy * L);
    g.lineTo(x, y);
    g.lineTo(x + dx * L, y);
    g.stroke();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function wrapLines(g, text, maxW) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (g.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

/** Табличка на лицевой стороне: номер, название, категория. */
function drawLabel(canvas, project, index, total, opened) {
  const s = canvas.width;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, s, s);

  const pad = 64;
  g.fillStyle = 'rgba(8,9,11,0.55)';
  g.fillRect(pad - 12, pad - 12, s - (pad - 12) * 2, s - (pad - 12) * 2);
  g.strokeStyle = 'rgba(214,168,79,0.55)';
  g.lineWidth = 2;
  g.strokeRect(pad - 12, pad - 12, s - (pad - 12) * 2, s - (pad - 12) * 2);

  g.fillStyle = '#F1D18B';
  g.font = `italic 400 78px ${FONT_D}`;
  g.textBaseline = 'top';
  g.fillText(String(index + 1).padStart(2, '0'), pad + 8, pad + 10);
  g.fillStyle = 'rgba(133,139,148,0.9)';
  g.font = `500 20px ${FONT_B}`;
  g.fillText('/ ' + String(total).padStart(2, '0'), pad + 100, pad + 44);

  if (opened) {
    g.fillStyle = 'rgba(214,168,79,0.16)';
    const tw = 132, th = 38, tx = s - pad - tw - 4, ty = pad + 12;
    g.beginPath();
    g.roundRect(tx, ty, tw, th, 19);
    g.fill();
    g.fillStyle = '#F1D18B';
    g.font = `600 17px ${FONT_B}`;
    g.textBaseline = 'middle';
    g.fillText('ОТКРЫТО', tx + 26, ty + th / 2 + 1);
    g.textBaseline = 'top';
  }

  g.fillStyle = '#F2F2F2';
  g.font = `500 54px ${FONT_D}`;
  const lines = wrapLines(g, project.title, s - pad * 2 - 16).slice(0, 3);
  const lh = 54;
  const baseY = s - pad - 52 - lines.length * lh;
  lines.forEach((l, i) => g.fillText(l, pad + 8, baseY + i * lh));

  g.fillStyle = 'rgba(214,168,79,0.95)';
  g.fillRect(pad + 8, s - pad - 40, 34, 2);
  g.fillStyle = 'rgba(178,184,192,0.95)';
  g.font = `600 19px ${FONT_B}`;
  g.fillText(project.category.toUpperCase(), pad + 54, s - pad - 50);
}

/**
 * Коробки проектов. Количество = длина массива CONFIG.projects.
 */
export class Boxes {
  constructor(stage, arenaEl, projects) {
    this.stage = stage;
    this.arenaEl = arenaEl;
    this.projects = projects;
    this.cfg = CONFIG.scene.boxes;
    this.object = new THREE.Group();
    this.object.visible = false;

    // свет арены: тёплый прожектор сверху и холодный контровой сзади — объём и силуэт коробок
    this.spot = new THREE.SpotLight(0xffdcaa, 0, 0, 0.62, 0.85, 0);
    this.spotTarget = new THREE.Object3D();
    this.spot.target = this.spotTarget;
    this.back = new THREE.PointLight(0xb8c6dc, 0, 9, 1.4);
    // свет живёт в сцене всегда (с нулевой яркостью): число источников не меняется,
    // и шейдеры не перекомпилируются в момент появления коробок
    this.lights = new THREE.Group();
    this.lights.add(this.spot, this.spotTarget, this.back);
    this.lightK = 0;

    this.bodyTex = makeBodyTexture();
    this.bodyMat = new THREE.MeshStandardMaterial({
      map: this.bodyTex, color: 0xffffff, metalness: 0.62, roughness: 0.38, envMapIntensity: 0.9,
    });
    this.debrisMat = this.bodyMat;
    this.geometry = new RoundedBoxGeometry(1, 1, 1, 4, 0.07);
    this.labelGeo = new THREE.PlaneGeometry(0.86, 0.86);
    this.shadowGeo = new THREE.PlaneGeometry(1, 1);
    this.shadowMat = new THREE.MeshBasicMaterial({
      map: getGlowTexture(), color: 0x000000, transparent: true, opacity: 0.85, depthWrite: false,
    });
    this.haloMat = new THREE.MeshBasicMaterial({
      map: getGlowTexture(), color: new THREE.Color(CONFIG.colors.gold), transparent: true, opacity: 0, depthWrite: false,
    });

    additive(this.haloMat);
    this.items = projects.map((p, i) => this._makeBox(p, i));
    this.items.forEach((b) => { b.root.visible = false; this.object.add(b.root); });
    this.hovered = null;
    this.layout();
  }

  _makeBox(project, index) {
    const root = new THREE.Group();
    const pivot = new THREE.Group();
    root.add(pivot);

    const body = new THREE.Mesh(this.geometry, this.bodyMat);
    pivot.add(body);

    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    drawLabel(canvas, project, index, this.projects.length, false);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const labelMat = new THREE.MeshStandardMaterial({
      map: tex, transparent: true, metalness: 0.2, roughness: 0.5,
      emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.32,
    });
    const label = new THREE.Mesh(this.labelGeo, labelMat);
    label.position.z = 0.502;
    pivot.add(label);

    const shadow = new THREE.Mesh(this.shadowGeo, this.shadowMat);
    shadow.renderOrder = -1;
    root.add(shadow);

    const halo = new THREE.Mesh(this.shadowGeo, this.haloMat.clone());
    halo.renderOrder = -1;
    root.add(halo);

    body.userData.boxIndex = index;
    return {
      project, index, root, pivot, body, label, labelMat, tex, canvas, shadow, halo,
      state: 'hidden', drop: 0, hover: 0, phase: rand(0, Math.PI * 2), opened: false,
      home: new THREE.Vector3(), size: 1,
    };
  }

  /** Перерисовать таблички, когда шрифты точно загружены. */
  refreshLabels() {
    this.items.forEach((b) => { drawLabel(b.canvas, b.project, b.index, this.projects.length, b.opened); b.tex.needsUpdate = true; });
  }

  layout() {
    const st = this.stage;
    const n = this.items.length;
    // на телефоне — по две крупные коробки в ряд (удобно попадать пальцем)
    const cols = Math.max(1, Math.min(n, st.portrait ? 2 : this.cfg.maxPerRow));
    const rows = Math.ceil(n / cols);
    const availW = st.visW0 * (st.portrait ? 0.86 : 0.78);
    const gapK = st.portrait ? 0.45 : this.cfg.gap;
    const maxRowH = st.visH0 * (rows > 1 ? 0.5 / rows : 0.32);
    const size = Math.min(this.cfg.size, availW / (cols + gapK * (cols - 1)), maxRowH);
    const rowH = size * (1 + gapK * 1.2);

    // если рядов много — увеличиваем высоту секции
    const extraPx = Math.max(0, rows - 2) * rowH / st.wpp;
    this.arenaEl.style.minHeight = extraPx ? `calc(100svh + ${Math.round(extraPx)}px)` : '';

    const top = this.arenaEl.offsetTop;
    const h = this.arenaEl.offsetHeight;
    const centerY = st.pageToWorldY(top + h * (st.portrait ? 0.56 : 0.6));
    this.centerY = centerY;
    this.size = size;
    this.spot.position.set(0, centerY + 5.5, 4.5);
    this.spotTarget.position.set(0, centerY - size * 0.3, 0);
    this.back.position.set(0, centerY + size * 0.9, -2.6);

    this.items.forEach((b, i) => {
      const r = Math.floor(i / cols);
      const inRow = Math.min(cols, n - r * cols);
      const c = i - r * cols;
      const x = (c - (inRow - 1) / 2) * size * (1 + gapK);
      const y = centerY + ((rows - 1) / 2 - r) * rowH;
      const nx = inRow > 1 ? x / ((inRow - 1) / 2 * size * (1 + gapK)) : 0;
      b.home.set(x, y, -Math.pow(Math.abs(nx), 2) * size * 0.5);
      b.size = size;
      b.root.position.copy(b.home);
      b.root.rotation.y = -nx * 0.2;
      b.pivot.scale.setScalar(size);
      b.shadow.position.set(0, -size * 0.58, -size * 0.3);
      b.shadow.scale.set(size * 1.9, size * 0.42, 1);
      b.halo.position.set(0, -size * 0.56, -size * 0.32);
      b.halo.scale.set(size * 2.4, size * 0.6, 1);
    });
    this.floorY = (i) => this.items[i].home.y - size * 0.5;
  }

  resize() { this.layout(); }

  /** Падение коробок с задержкой по очереди. */
  appear(audio) {
    this.object.visible = true;
    const st = this.stage;
    const rm = st.quality.reducedMotion;
    this.items.forEach((b, i) => {
      b.state = 'dropping';
      b.drop = 0;
      b.root.visible = true;
      const delay = i * 0.12 + 0.1;
      st.tweens.add({
        duration: rm ? 0.5 : 0.95, delay, ease: (t) => t,
        update: (_, k) => { b.drop = k; },
        complete: () => { b.state = 'idle'; },
      });
      audio?.thud({ delay: delay + (rm ? 0.3 : 0.55), volume: 0.28 });
    });
  }

  pick() {
    const meshes = this.items.filter((b) => b.state === 'idle').map((b) => b.body);
    if (!meshes.length) return null;
    const hit = this.stage.raycast(meshes, false)[0];
    return hit ? this.items[hit.object.userData.boxIndex] : null;
  }

  setHovered(box) { this.hovered = box; }

  worldCenter(b, target = new THREE.Vector3()) {
    return target.copy(b.home).add(new THREE.Vector3(0, 0, b.size * 0.1));
  }

  breakBox(b) {
    b.state = 'broken';
    b.root.visible = false;
  }

  respawn(b) {
    if (!b.opened) {
      b.opened = true;
      drawLabel(b.canvas, b.project, b.index, this.projects.length, true);
      b.tex.needsUpdate = true;
    }
    b.state = 'respawning';
    b.root.visible = true;
    b.drop = 1;
    b.spawn = 0;
    this.stage.tweens.add({
      duration: 0.8, ease: (t) => t,
      update: (_, k) => { b.spawn = k; },
      complete: () => { b.state = 'idle'; b.spawn = 1; },
    });
  }

  update(dt, t) {
    if (!this.object.visible || !this.stage.visible.arena) return;
    const rm = this.stage.quality.reducedMotion;
    this.lightK = damp(this.lightK, 1, 1.6, dt);
    this.spot.intensity = 2.4 * this.lightK * (0.94 + Math.sin(t * 0.9) * 0.06);
    this.back.intensity = 7 * this.lightK;
    for (const b of this.items) {
      if (b.state === 'hidden' || b.state === 'broken') continue;
      const s = b.size;
      const target = this.hovered === b && b.state === 'idle' ? 1 : 0;
      b.hover = damp(b.hover, target, 10, dt);

      let y = 0, sc = 1, rotX = 0;
      if (b.state === 'dropping') {
        const k = b.drop;
        // падение с отскоком
        const fall = k < 0.62 ? ease.inQuad(k / 0.62) : 1;
        const bounce = k >= 0.62 ? Math.sin(((k - 0.62) / 0.38) * Math.PI) * 0.14 * (1 - (k - 0.62) / 0.38) : 0;
        y = (1 - fall) * s * 4 + bounce * s;
        sc = rm ? k : 1;
        rotX = (1 - fall) * 0.6;
      }
      if (b.state === 'respawning') {
        sc = ease.outBack(b.spawn, 1.6);
      }
      const float = rm ? 0 : Math.sin(t * 1.1 + b.phase) * s * 0.035;
      b.pivot.position.y = y + float + b.hover * s * 0.12;
      b.pivot.rotation.set(rotX + Math.sin(t * 0.7 + b.phase) * 0.03, Math.sin(t * 0.5 + b.phase) * 0.06 + b.hover * 0.12, Math.sin(t * 0.6 + b.phase * 2) * 0.025);
      b.pivot.scale.setScalar(s * Math.max(0.0001, sc));
      b.labelMat.emissiveIntensity = 0.32 + b.hover * 0.35;
      const grounded = b.state === 'dropping' ? Math.min(1, b.drop / 0.62) : 1;
      b.shadow.material.opacity = 0.85;
      b.shadow.scale.set(s * 1.9 * (0.6 + 0.4 * grounded), s * 0.42 * (0.6 + 0.4 * grounded), 1);
      b.halo.material.opacity = (0.12 + b.hover * 0.35) * grounded * (b.state === 'respawning' ? b.spawn : 1);
    }
  }

  dispose() {
    this.items.forEach((b) => { b.tex.dispose(); b.labelMat.dispose(); b.halo.material.dispose(); });
    this.geometry.dispose();
    this.labelGeo.dispose();
    this.shadowGeo.dispose();
    this.shadowMat.dispose();
    this.haloMat.dispose();
    this.bodyMat.dispose();
    this.bodyTex.dispose();
  }
}
