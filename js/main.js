import * as THREE from 'three';
import { CONFIG } from './config.js';
import { detectQuality } from './core/quality.js';
import { Stage } from './core/stage.js';
import { Input } from './core/input.js';
import { Bust } from './world/bust.js';
import { Audio } from './audio/audio.js';
import {
  renderContent, initReveal, initHeroScroll, initLazyImages, initCardLight, initHeader,
  initSoundToggle, initUISounds, initMarquee,
} from './ui/ui.js';
// Луна (./world/moon.js) пока не используется — оставлена для будущих разделов.

const $ = (s) => document.querySelector(s);
const root = document.documentElement;
const body = document.body;
const params = new URLSearchParams(location.search);

renderContent();

const quality = detectQuality();
root.dataset.quality = quality.tier;
if (quality.reducedMotion) root.classList.add('reduced-motion');
if (params.get('motion') === 'full') root.classList.add('motion-full');

const audio = new Audio();
initSoundToggle(audio);
initUISounds(audio);
initHeader();
initCardLight();
initLazyImages();
initMarquee(quality.reducedMotion);

const heroEl = $('#top');
const pricesEl = $('#prices');
initHeroScroll(heroEl);

/* ---------- Плавная прокрутка (только мышь/трекпад, без «уменьшения движения») ---------- */
let lenis = null;
function scrollToEl(el) {
  if (lenis) lenis.scrollTo(el, { duration: 1.4 });
  else el.scrollIntoView({ behavior: quality.reducedMotion ? 'auto' : 'smooth' });
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a) return;
  const id = a.getAttribute('href');
  const el = id === '#top' ? heroEl : id.length > 1 && document.querySelector(id);
  if (!el) return;
  e.preventDefault();
  if (id === '#top') { lenis ? lenis.scrollTo(0, { duration: 1.4 }) : window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  scrollToEl(el);
});
async function initSmoothScroll() {
  if (quality.reducedMotion || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  try {
    const { default: Lenis } = await import('https://cdn.jsdelivr.net/npm/lenis@1.1.13/dist/lenis.mjs');
    lenis = new Lenis({ lerp: 0.11, wheelMultiplier: 0.95 });
    const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
  } catch (err) {
    console.warn('[fimok] плавная прокрутка недоступна', err);
  }
}

/* ---------- Конструктор: код подгружается при первом намерении открыть ---------- */
let builderPromise = null;
let stage = null;
function getBuilder() {
  builderPromise ||= import('./builder/builder.js').then(async ({ Builder, cssReady }) => { await cssReady; return new Builder({
    root: $('#builder'), audio, stage, quality,
    onOpen: () => lenis?.stop(), onClose: () => lenis?.start(),
  }); });
  return builderPromise;
}
document.addEventListener('pointerover', (e) => { if (e.target.closest?.('[data-builder]')) getBuilder(); }, { passive: true });
document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-builder]')) return;
  e.preventDefault();
  getBuilder().then((b) => b.open());
});

/* ---------- Загрузка: показываем страницу, как только готов шрифт ---------- */
const fontsReady = (document.fonts?.ready || Promise.resolve()).then(() => Promise.all([
  document.fonts.load("600 40px 'Inter Tight'"),
  document.fonts.load("italic 500 40px 'Cormorant Garamond'"),
]).catch(() => {}));

let revealed = false;
function reveal() {
  if (revealed) return;
  revealed = true;
  body.classList.remove('is-loading');
  requestAnimationFrame(() => body.classList.add('is-ready'));
  initReveal(quality.reducedMotion);
  initSmoothScroll();
  if (location.hash === '#builder') getBuilder().then((b) => b.open());
}
Promise.race([fontsReady, new Promise((r) => setTimeout(r, 1500))]).then(reveal);

try {
  stage = new Stage($('#stage'), quality);
} catch (err) {
  console.warn('[fimok] WebGL недоступен, работаю без 3D:', err);
  root.classList.add('no-webgl');
}
if (stage) boot(stage);

function boot(stage) {
  stage.renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); root.classList.add('no-webgl'); });

  // Свет: холодный ключ сверху слева, сапфировый контровой справа сзади,
  // бледно-голубой контровой слева и «фонарик» у курсора (в Bust)
  const scene = stage.scene;
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x0e1726, 0.18));
  const key = new THREE.DirectionalLight(0xfff8f0, 2.7);
  key.position.set(-5, 6, 4);
  const rim = new THREE.DirectionalLight(new THREE.Color(CONFIG.colors.accent), 7);
  rim.position.set(4.5, 2.5, -5);
  const rim2 = new THREE.DirectionalLight(new THREE.Color(CONFIG.colors.accentSoft), 1.4);
  rim2.position.set(-5, 1.5, -4);
  scene.add(key, rim, rim2);

  const input = new Input(stage);
  stage.add(input);

  const bust = new Bust(stage, input, $('#bustAnchor'));
  stage.add(bust);
  bust.load();

  // Частицы на блоке цен создаются, только когда до него почти долистали
  let particles = null;
  const relayout = () => particles?.layout();
  const near = new IntersectionObserver(async (entries) => {
    if (!entries.some((e) => e.isIntersecting) || particles) return;
    near.disconnect();
    const { Fireflies } = await import('./world/fireflies.js');
    particles = new Fireflies(stage, input, pricesEl, { section: 'prices', fill: true, colors: [CONFIG.colors.accent, CONFIG.colors.accentSoft] });
    particles.object.visible = stage.visible.prices;
    stage.add(particles);
    new ResizeObserver(relayout).observe(pricesEl);
    stage.wake();
  }, { rootMargin: '900px 0px' });
  near.observe(pricesEl);

  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.target === heroEl) { stage.visible.hero = e.isIntersecting; bust.object.visible = e.isIntersecting && bust.ready; }
      if (e.target === pricesEl) { stage.visible.prices = e.isIntersecting; if (particles) particles.object.visible = e.isIntersecting; }
    }
    stage.wake();
  }, { threshold: 0 });
  io.observe(heroEl);
  io.observe(pricesEl);

  stage.wake();
  fontsReady.then(relayout);
  window.addEventListener('load', relayout);

  window.addEventListener('pagehide', (e) => { if (!e.persisted) { stage.dispose(); audio.dispose(); } });
  if (params.has('debug')) window.__fimok = { stage, bust, get particles() { return particles; }, getBuilder, quality };
}

/* ---------- Кэш: сервис-воркер хранит модель, шрифты и библиотеки между визитами ---------- */
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
