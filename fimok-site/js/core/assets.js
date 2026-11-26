import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
const cache = new Map();

export function loadGLTF(url) {
  if (!cache.has(url)) {
    cache.set(url, new Promise((resolve, reject) => {
      loader.load(url, resolve, undefined, reject);
    }));
  }
  return cache.get(url);
}

/**
 * Аддитивное свечение поверх прозрачного канваса.
 * Цвет складывается (src·a + dst), а альфа накапливается как при обычном наложении
 * (a + dstA·(1−a)). Так пиксели остаются корректными для премультиплицированного
 * композитинга: над 3D-объектами свет складывается, над CSS-фоном — мягко светится,
 * без резких границ и без «пропадания» свечения.
 */
export function additive(material) {
  material.blending = THREE.CustomBlending;
  material.blendEquation = THREE.AddEquation;
  material.blendSrc = THREE.SrcAlphaFactor;
  material.blendDst = THREE.OneFactor;
  material.blendSrcAlpha = THREE.OneFactor;
  material.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  material.transparent = true;
  material.depthWrite = false;
  return material;
}

let glowTex = null;
/** Мягкое радиальное пятно для свечений и вспышек (одна текстура на всё). */
export function getGlowTexture() {
  if (glowTex) return glowTex;
  const s = 128;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  // экспоненциальный спад: без видимой границы пятна
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const a = Math.exp(-t * t * 7) * (1 - t);
    grd.addColorStop(t, `rgba(255,255,255,${a.toFixed(4)})`);
  }
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
  glowTex = new THREE.CanvasTexture(c);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}

/** Центрирует геометрию модели и приводит её к нужному размеру по максимальной оси. */
export function normalizeModel(root, targetSize) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const scale = targetSize / Math.max(size.x, size.y, size.z);
  const pivot = new THREE.Group();
  root.position.sub(center);
  pivot.add(root);
  pivot.scale.setScalar(scale);
  return { pivot, size: size.multiplyScalar(scale) };
}
