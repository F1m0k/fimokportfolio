import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CONFIG } from '../config.js';
import { getGlowTexture, additive } from '../core/assets.js';
import { damp, ease } from '../utils/math.js';

const FONT = "'Inter Tight', 'Helvetica Neue', Arial, sans-serif";
const INK = '#1d1a15';

/**
 * Текстура ящика: крафт-бумага и доски — в той же рисованной манере, что и вышка.
 * Одна на все коробки.
 */
function makeBodyTexture() {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d');
  g.fillStyle = '#c3a77c';
  g.fillRect(0, 0, s, s);
  // волокна бумаги
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = Math.random() > 0.5 ? 'rgba(255,240,210,0.07)' : 'rgba(60,40,20,0.07)';
    const x = Math.random() * s, y = Math.random() * s;
    g.fillRect(x, y, 1 + Math.random() * 14, 1);
  }
  // доски
  const planks = 4;
  for (let i = 1; i < planks; i++) {
    const y = (s / planks) * i;
    g.fillStyle = 'rgba(40,26,12,0.35)';
    g.fillRect(0, y - 2, s, 4);
    g.fillStyle = 'rgba(255,235,200,0.18)';
    g.fillRect(0, y + 2, s, 2);
  }
  // гвозди
  g.fillStyle = 'rgba(30,22,14,0.7)';
  for (let i = 0; i < planks; i++) {
    const y = (s / planks) * i + s / planks / 2;
    [36, s - 36].forEach((x) => { g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill(); });
  }
  // затемнённые края и уголки-накладки
  const edge = g.createRadialGradient(s / 2, s / 2, s * 0.32, s / 2, s / 2, s * 0.74);
  edge.addColorStop(0, 'rgba(0,0,0,0)');
  edge.addColorStop(1, 'rgba(50,30,10,0.45)');
  g.fillStyle = edge;
  g.fillRect(0, 0, s, s);
  g.strokeStyle = INK;
  g.lineWidth = 14;
  g.strokeRect(7, 7, s - 14, s - 14);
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

/** Табличка на лицевой стороне: напечатанная чернилами маркировка проекта. */
function drawLabel(canvas, project, index, total, opened) {
  const s = canvas.width;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, s, s);
  const pad = 58;

  // бумажная наклейка
  g.fillStyle = 'rgba(238,226,200,0.94)';
  g.fillRect(pad - 18, pad - 18, s - (pad - 18) * 2, s - (pad - 18) * 2);
  g.strokeStyle = INK;
  g.lineWidth = 3;
  g.strokeRect(pad - 8, pad - 8, s - (pad - 8) * 2, s - (pad - 8) * 2);

  g.fillStyle = INK;
  g.textBaseline = 'top';
  g.font = `700 112px ${FONT}`;
  g.fillText(String(index + 1).padStart(2, '0'), pad + 6, pad + 2);
  g.font = `600 18px ${FONT}`;
  g.fillText(`/ ${String(total).padStart(2, '0')}`, pad + 150, pad + 22);
  g.fillText('FIMOK — PROJECT', pad + 150, pad + 48);

  // полоса
  g.fillRect(pad + 6, pad + 138, s - pad * 2 - 12, 3);

  g.font = `700 46px ${FONT}`;
  const lines = wrapLines(g, project.title, s - pad * 2 - 20).slice(0, 3);
  lines.forEach((l, i) => g.fillText(l, pad + 6, pad + 162 + i * 50));

  g.font = `600 17px ${FONT}`;
  g.fillText(project.category.toUpperCase(), pad + 6, s - pad - 30);
  // стрелки «верх» как на транспортных ящиках
  g.lineWidth = 3;
  g.strokeStyle = INK;
  const ax = s - pad - 44, ay = s - pad - 40;
  [0, 20].forEach((dx) => { g.beginPath(); g.moveTo(ax + dx, ay + 26); g.lineTo(ax + dx, ay); g.moveTo(ax + dx - 8, ay + 9); g.lineTo(ax + dx, ay); g.lineTo(ax + dx + 8, ay + 9); g.stroke(); });

  if (opened) {
    // резиновый штамп
    g.save();
    g.translate(s * 0.62, s * 0.3);
    g.rotate(-0.22);
    g.strokeStyle = 'rgba(150,40,28,0.85)';
    g.fillStyle = 'rgba(150,40,28,0.85)';
    g.lineWidth = 5;
    g.strokeRect(-104, -30, 208, 60);
    g.font = `700 30px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('ОТКРЫТО', 0, 2);
    g.restore();
  }
}

/**
 * Коробки проектов. Количество = длина массива CONFIG.projects.
 * Где коробка находится, решает сценарий вышки (она вылетает из вышки и кружит);
 * здесь — внешний вид, наведение, разрушение и возвращение.
 */
export class Boxes {
  constructor(stage, projects) {
    this.stage = stage;
    this.projects = projects;
    this.object = new THREE.Group();

    this.bodyTex = makeBodyTexture();
    this.bodyMat = new THREE.MeshStandardMaterial({ map: this.bodyTex, roughness: 0.92, metalness: 0, envMapIntensity: 0.35 });
    this.debrisMat = this.bodyMat;
    this.geometry = new RoundedBoxGeometry(1, 1, 1, 3, 0.05);
    this.labelGeo = new THREE.PlaneGeometry(0.9, 0.9);
    this.glowGeo = new THREE.PlaneGeometry(1, 1);
    this.glowMat = additive(new THREE.MeshBasicMaterial({ map: getGlowTexture(), color: new THREE.Color(CONFIG.colors.gold), opacity: 0 }));

    this.items = projects.map((p, i) => this._makeBox(p, i));
    this.items.forEach((b) => this.object.add(b.root));
    this.hovered = null;
    this.size = CONFIG.scene.boxes.size;
  }

  _makeBox(project, index) {
    const root = new THREE.Group();
    root.visible = false;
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
    const labelMat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.85, metalness: 0 });
    const label = new THREE.Mesh(this.labelGeo, labelMat);
    label.position.z = 0.503;
    pivot.add(label);

    const glow = new THREE.Mesh(this.glowGeo, this.glowMat.clone());
    glow.position.z = -0.6;
    glow.renderOrder = -1;
    root.add(glow);

    body.userData.boxIndex = index;
    return {
      project, index, root, pivot, body, label, labelMat, tex, canvas, glow,
      state: 'hidden', hover: 0, phase: index * 1.7, opened: false, spawn: 1,
      home: new THREE.Vector3(), size: 1, presence: 0,
    };
  }

  /** Перерисовать таблички, когда шрифты точно загружены. */
  refreshLabels() {
    this.items.forEach((b) => { drawLabel(b.canvas, b.project, b.index, this.projects.length, b.opened); b.tex.needsUpdate = true; });
  }

  /** Сценарий задаёт позу коробки: позиция, размер, «присутствие» 0…1 и можно ли по ней стрелять. */
  place(b, pos, size, presence, shootable) {
    b.home.copy(pos);
    b.size = size;
    b.presence = presence;
    if (b.state === 'broken' || b.state === 'respawning') return;
    b.state = presence <= 0.001 ? 'hidden' : shootable ? 'idle' : 'flying';
  }

  pick() {
    const meshes = this.items.filter((b) => b.state === 'idle' && b.root.visible).map((b) => b.body);
    if (!meshes.length) return null;
    const hit = this.stage.raycast(meshes, false)[0];
    return hit ? this.items[hit.object.userData.boxIndex] : null;
  }

  setHovered(box) { this.hovered = box; }

  worldCenter(b, target = new THREE.Vector3()) {
    return target.copy(b.home);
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
    b.spawn = 0;
    this.stage.tweens.add({
      duration: 0.8, ease: (t) => t,
      update: (_, k) => { b.spawn = k; },
      complete: () => { b.state = 'idle'; b.spawn = 1; },
    });
  }

  update(dt, t) {
    const rm = this.stage.quality.reducedMotion;
    for (const b of this.items) {
      const show = b.state !== 'hidden' && b.state !== 'broken' && b.presence > 0.001;
      b.root.visible = show;
      if (!show) continue;
      const s = b.size;
      b.hover = damp(b.hover, this.hovered === b && b.state === 'idle' ? 1 : 0, 10, dt);
      const spawn = b.state === 'respawning' ? ease.outBack(b.spawn, 1.6) : 1;
      const sc = s * Math.max(0.0001, ease.outCubic(b.presence) * spawn);
      const float = rm ? 0 : Math.sin(t * 1.1 + b.phase) * s * 0.05;
      b.root.position.copy(b.home);
      b.pivot.position.y = float + b.hover * s * 0.1;
      // в полёте коробки кувыркаются, в покое — лишь покачиваются
      const tumble = b.state === 'flying' ? (1 - b.presence) * 3 : 0;
      b.pivot.rotation.set(
        Math.sin(t * 0.7 + b.phase) * 0.05 + tumble,
        Math.sin(t * 0.5 + b.phase) * 0.14 + b.hover * 0.18 + tumble * 1.3,
        Math.sin(t * 0.6 + b.phase * 2) * 0.04,
      );
      b.pivot.scale.setScalar(sc);
      b.glow.scale.setScalar(s * 2.6);
      b.glow.material.opacity = (0.06 + b.hover * 0.32) * b.presence;
    }
  }

  dispose() {
    this.items.forEach((b) => { b.tex.dispose(); b.labelMat.dispose(); b.glow.material.dispose(); });
    this.geometry.dispose();
    this.labelGeo.dispose();
    this.glowGeo.dispose();
    this.glowMat.dispose();
    this.bodyMat.dispose();
    this.bodyTex.dispose();
  }
}
