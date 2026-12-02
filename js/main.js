import * as THREE from 'three';
import { CONFIG } from './config.js';
import { detectQuality } from './core/quality.js';
import { Stage } from './core/stage.js';
import { Input } from './core/input.js';
import { Moon } from './world/moon.js';
import { Fireflies } from './world/fireflies.js';
import { Tower } from './world/tower.js';
import { Shotgun } from './world/shotgun.js';
import { Boxes } from './world/boxes.js';
import { Effects } from './world/effects.js';
import { TowerExperience } from './experience/tower.js';
import { Audio } from './audio/audio.js';
import { Panel } from './ui/panel.js';
import { renderContent, initReveal, initScrollUI, initAnchors, initSoundToggle, initMotionToggle } from './ui/ui.js';

const $ = (s) => document.querySelector(s);
const root = document.documentElement;
const body = document.body;

renderContent();
const scrollUI = initScrollUI();

const quality = detectQuality();
root.dataset.quality = quality.tier;
if (quality.reducedMotion) root.classList.add('reduced-motion');

const audio = new Audio();
initSoundToggle(audio);
initAnchors(audio);

const heroEl = $('#top');
const towerEl = $('#tower');
const loaderBar = $('.loader__bar i');
const setProgress = (k) => { loaderBar.style.transform = `scaleX(${Math.max(0.08, Math.min(1, k))})`; };
setProgress(0.1);

const fontsReady = (document.fonts?.ready || Promise.resolve()).then(() => Promise.all([
  document.fonts.load("600 40px 'Inter Tight'"),
  document.fonts.load("700 40px 'Inter Tight'"),
  document.fonts.load("italic 400 40px 'Playfair Display'"),
]).catch(() => {}));

function reveal() {
  body.classList.remove('is-loading');
  requestAnimationFrame(() => body.classList.add('is-ready'));
  initReveal();
}

function scrollToTower() {
  const y = towerEl.offsetTop;
  window.scrollTo({ top: y, behavior: quality.reducedMotion ? 'auto' : 'smooth' });
}
$('#ctaProjects').addEventListener('click', () => {
  audio.play('click', { volume: 0.45 });
  if (root.classList.contains('no-webgl')) document.querySelector('#projects').scrollIntoView({ behavior: 'smooth' });
  else scrollToTower();
});

function fallback(reason) {
  console.warn('[fimok] WebGL недоступен, включаю упрощённую версию:', reason);
  root.classList.add('no-webgl');
  fontsReady.then(reveal);
}

let stage = null;
try {
  stage = new Stage($('#stage'), quality);
} catch (err) {
  fallback(err);
}

if (stage) boot(stage);

async function boot(stage) {
  stage.renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); fallback('context lost'); });

  // --- свет. Один источник «луны» слева сверху для всей сцены, тёплая подсветка снизу —
  // как от светлячков, и туман цвета дымки на обоях: фото и 3D становятся одним кадром.
  const scene = stage.scene;
  scene.fog = new THREE.Fog(new THREE.Color(CONFIG.scene.tower.fog), 11, 30);
  scene.add(new THREE.HemisphereLight(0xc9d2de, 0x2a2318, 0.55));
  const key = new THREE.DirectionalLight(0xe8eef8, 2.1);
  key.position.set(-6, 5, 4);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xaebbd0, 1.2);
  rim.position.set(6, 3, -6);
  scene.add(rim);
  const warm = new THREE.DirectionalLight(0xd6a84f, 0.45);
  warm.position.set(2, -5, 5);
  scene.add(warm);

  const input = new Input(stage);
  stage.add(input);
  initMotionToggle(input);

  const moon = new Moon(stage, input);
  stage.add(moon);
  const fireflies = new Fireflies(stage, input, heroEl);
  stage.add(fireflies);

  const tower = new Tower(stage);
  stage.add(tower);
  const boxes = new Boxes(stage, CONFIG.projects);
  stage.add(boxes);
  const shotgun = new Shotgun(stage);
  stage.add(shotgun);
  const effects = new Effects(stage, boxes.debrisMat);
  stage.add(effects);

  let experience;
  const panel = new Panel($('#panel'), {
    allowPreview: quality.preview,
    audio,
    onClose: () => experience?.onPanelClose(),
  });
  experience = new TowerExperience({
    stage, tower, boxes, shotgun, effects, audio, panel,
    sectionEl: towerEl, chaptersEl: $('#chapters'), indexEl: $('#towerIndex'),
    hintEl: $('#towerHint'), takeBtn: $('#takeBtn'), grabZone: $('#grabZone'),
    keysEl: $('#boxKeys'), reticleEl: $('#reticle'),
  });
  stage.add(experience);

  const relayout = () => {
    experience.measure();
    fireflies.layout();
    moon.resize();
    scrollUI.measure();
  };

  // --- видимость секций: рендерим и обновляем только то, что на экране
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.target === heroEl) {
        stage.visible.hero = e.isIntersecting;
        fireflies.object.visible = e.isIntersecting;
        if (moon.mesh) moon.object.visible = e.isIntersecting;
      }
      if (e.target === towerEl) stage.visible.tower = e.isIntersecting;
    }
    stage.wake();
  }, { threshold: 0 });
  io.observe(heroEl);
  io.observe(towerEl);

  // --- загрузка: Луна запекается сразу, вышка догружается в фоне
  moon.build();
  setProgress(0.55);
  await Promise.race([fontsReady, new Promise((r) => setTimeout(r, 3000))]);
  setProgress(1);
  boxes.refreshLabels();
  relayout();
  stage.wake();
  setTimeout(reveal, 180);

  const later = window.requestIdleCallback || ((fn) => setTimeout(fn, 400));
  later(() => {
    audio.prefetch();
    shotgun.loadModel().then(() => stage.wake());
    tower.load().then(() => {
      // скомпилировать шейдеры заранее, чтобы при входе в секцию не было рывка
      tower.object.visible = true;
      boxes.object.visible = true;
      stage.renderer.compile(scene, stage.camera);
      stage.wake();
    });
  });

  fontsReady.then(() => { boxes.refreshLabels(); relayout(); });
  window.addEventListener('load', relayout);

  window.addEventListener('pagehide', (e) => { if (!e.persisted) { stage.dispose(); audio.dispose(); panel.dispose(); } });
  if (new URLSearchParams(location.search).has('debug')) window.__fimok = { stage, moon, tower, boxes, shotgun, experience, quality, fireflies };
}
