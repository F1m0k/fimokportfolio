import * as THREE from 'three';
import { CONFIG } from './config.js';
import { detectQuality } from './core/quality.js';
import { Stage } from './core/stage.js';
import { Input } from './core/input.js';
import { Moon } from './world/moon.js';
import { Fireflies } from './world/fireflies.js';
import { Blade } from './world/blade.js';
import { Boxes } from './world/boxes.js';
import { Effects } from './world/effects.js';
import { ProjectsExperience } from './experience/projects.js';
import { Audio } from './audio/audio.js';
import { Panel } from './ui/panel.js';
import { renderContent, initReveal, initHeader, initAnchors, initSoundToggle, initMotionToggle } from './ui/ui.js';

const $ = (s) => document.querySelector(s);
const root = document.documentElement;
const body = document.body;

renderContent();
initHeader();

const quality = detectQuality();
root.dataset.quality = quality.tier;
if (quality.reducedMotion) root.classList.add('reduced-motion');

const audio = new Audio();
initSoundToggle(audio);
initAnchors(audio);

const heroEl = $('#top');
const arenaEl = $('#projects');
const loaderBar = $('.loader__bar i');
const setProgress = (k) => { loaderBar.style.transform = `scaleX(${Math.max(0.08, Math.min(1, k))})`; };
setProgress(0.1);

const fontsReady = (document.fonts?.ready || Promise.resolve()).then(() => Promise.all([
  document.fonts.load("300 40px 'Cormorant Garamond'"),
  document.fonts.load("italic 400 40px 'Cormorant Garamond'"), document.fonts.load("500 40px 'Cormorant Garamond'"),
  document.fonts.load("600 20px 'Manrope'"),
]).catch(() => {}));

function reveal() {
  body.classList.remove('is-loading');
  requestAnimationFrame(() => body.classList.add('is-ready'));
  initReveal();
}

function fallback(reason) {
  console.warn('[fimok] WebGL недоступен, включаю упрощённую версию:', reason);
  root.classList.add('no-webgl');
  $('#ctaProjects').addEventListener('click', () => {
    audio.play('click', { volume: 0.4 });
    document.querySelector('.plist').scrollIntoView({ behavior: 'smooth' });
  });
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

  // --- свет: тёплый ключевой слева сверху, холодный контровой справа
  const scene = stage.scene;
  scene.add(new THREE.AmbientLight(0x9aa0aa, 0.06));
  const key = new THREE.DirectionalLight(0xfff1dc, 2.9);
  key.position.set(-7, 3, 2.5);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xaebbd0, 1.1);
  rim.position.set(6, 2, -5);
  scene.add(rim);
  const fill = new THREE.DirectionalLight(0xd6a84f, 0.22);
  fill.position.set(3, -4, 6);
  scene.add(fill);

  const input = new Input(stage);
  stage.add(input);
  initMotionToggle(input);

  const moon = new Moon(stage, input);
  stage.add(moon);
  const fireflies = new Fireflies(stage, input, heroEl);
  stage.add(fireflies);

  const blade = new Blade(stage);
  stage.add(blade);
  const boxes = new Boxes(stage, arenaEl, CONFIG.projects);
  stage.add(boxes);
  scene.add(boxes.lights);
  const effects = new Effects(stage, boxes.debrisMat);
  stage.add(effects);

  let experience;
  const panel = new Panel($('#panel'), {
    allowPreview: quality.preview,
    audio,
    onClose: () => experience?.onPanelClose(),
  });
  experience = new ProjectsExperience({
    stage, blade, boxes, effects, audio, panel, arenaEl,
    grabZone: $('#grabZone'), hintEl: $('#arenaHint'), takeBtn: $('#takeBtn'), keysEl: $('#boxKeys'),
  });
  stage.add(experience);

  const relayout = () => {
    blade.setArena(arenaEl);
    boxes.layout();
    fireflies.layout();
    moon.resize();
  };
  // Stage вызывает resize() у каждого модуля; клинку нужна секция
  blade.resize = () => blade.setArena(arenaEl);
  relayout();

  // --- видимость секций: рендерим только то, что на экране
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.target === heroEl) stage.visible.hero = e.isIntersecting;
      if (e.target === arenaEl) {
        stage.visible.arena = e.isIntersecting;
        if (e.intersectionRatio >= 0.45 && body.classList.contains('is-ready')) experience.start();
      }
    }
    stage.wake();
  }, { threshold: [0, 0.45] });
  io.observe(heroEl);
  io.observe(arenaEl);

  // --- кнопка «Просмотреть проекты»
  $('#ctaProjects').addEventListener('click', () => {
    audio.play('click', { volume: 0.45 });
    const y = arenaEl.getBoundingClientRect().top + window.scrollY;
    const smooth = !quality.reducedMotion;
    window.scrollTo({ top: y, behavior: smooth ? 'smooth' : 'auto' });
    const go = () => experience.start();
    if (!smooth) go();
    else if ('onscrollend' in window) {
      window.addEventListener('scrollend', go, { once: true });
      setTimeout(go, 1400);
    } else setTimeout(go, 900);
  });

  // --- загрузка: Луна запекается сразу, клинок догружается в фоне
  moon.build();
  setProgress(0.55);
  await Promise.race([fontsReady, new Promise((r) => setTimeout(r, 3000))]);
  setProgress(1);
  boxes.refreshLabels();
  relayout();
  stage.wake();
  setTimeout(reveal, 180);

  const later = window.requestIdleCallback || ((fn) => setTimeout(fn, 600));
  later(() => {
    audio.prefetch();
    blade.load()
      .then(() => {
        blade.setArena(arenaEl);
        // если пользователь уже долистал до проектов, пока клинок грузился
        if (experience.pending) experience.start();
      })
      .catch((err) => {
        console.warn('[blade] модель не загрузилась', err);
        blade.failed = true;
        if (experience.pending) experience.start();
      });
  });

  fontsReady.then(() => { boxes.refreshLabels(); relayout(); });

  // ресурсы освобождаются при уходе со страницы
  window.addEventListener('pagehide', (e) => { if (!e.persisted) { stage.dispose(); audio.dispose(); panel.dispose(); } });

  // для отладки производительности: ?debug
  if (new URLSearchParams(location.search).has('debug')) window.__fimok = { stage, moon, blade, boxes, experience, quality };
}
