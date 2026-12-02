import { CONFIG } from '../config.js';

const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, html) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html != null) n.innerHTML = html;
  return n;
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n, l = 2) => String(n).padStart(l, '0');

/** Заполняет страницу текстами из CONFIG. */
export function renderContent() {
  const C = CONFIG;

  // HERO
  const title = $('#heroTitle');
  title.innerHTML = '';
  C.hero.titleLines.forEach((l, i) => {
    const line = el('span', 'line');
    const inner = el('span', null, esc(l));
    inner.style.setProperty('--i', i);
    line.appendChild(inner);
    title.appendChild(line);
  });
  const acc = el('span', 'line');
  const accInner = el('span', null, `<em>${esc(C.hero.titleAccent)}</em>`);
  accInner.style.setProperty('--i', C.hero.titleLines.length);
  acc.appendChild(accInner);
  title.appendChild(acc);
  title.setAttribute('aria-label', [...C.hero.titleLines, C.hero.titleAccent].join(' '));
  $('#heroSub').textContent = C.hero.subtitle;
  $('#ctaProjects .btn__label').textContent = C.hero.cta;
  $('#ctaContact .btn__label').textContent = C.hero.ctaSecondary;
  const facts = $('#heroFacts');
  facts.innerHTML = C.hero.facts.map((f) => `<div><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`).join('');

  // ВЫШКА: главы и правый индекс
  const ch = $('#chapters');
  ch.innerHTML = '';
  const idx = $('#towerIndex');
  idx.innerHTML = '';
  C.tower.chapters.forEach((c, i) => {
    const node = el('article', 'chapter');
    let html = `<p class="chapter__num"><b>${pad(i + 1)}</b>${esc(c.eyebrow)}</p><h3 class="chapter__title">${c.title}</h3>`;
    if (c.text) html += `<p class="chapter__text">${esc(c.text)}</p>`;
    if (c.specs) html += `<dl class="specs">${c.specs.map((s) => `<div><dt>${esc(s.label)}</dt><dd>${esc(s.value)}</dd></div>`).join('')}</dl>`;
    node.innerHTML = html;
    ch.appendChild(node);
    const li = el('li', null, `<span>${esc(c.eyebrow)}</span>${pad(i + 1, 3)}`);
    idx.appendChild(li);
  });

  // Список проектов (дублирует коробки: доступность, SEO, телефоны без WebGL)
  $('#plistTitle').textContent = C.list.title;
  const list = $('#plist');
  list.innerHTML = '';
  C.projects.forEach((p, i) => {
    const li = el('li', 'plist__item reveal');
    li.style.setProperty('--d', (i * 0.08).toFixed(2));
    li.innerHTML = `
      <a href="${esc(p.url)}" target="_blank" rel="noopener">
        <span class="plist__num">${pad(i + 1, 3)}</span>
        <span class="plist__title">${esc(p.title)}</span>
        <span class="plist__cat">${esc(p.category)}</span>
        <span class="plist__arrow" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 17 17 7M9 7h8v8"/></svg></span>
      </a>`;
    list.appendChild(li);
  });

  // CONTACT
  const K = C.contact;
  $('#contactEyebrow').textContent = K.eyebrow;
  $('#contactTitle').innerHTML = K.title;
  $('#contactText').textContent = K.text;
  const btn = $('#contactBtn');
  btn.href = K.whatsappUrl;
  btn.querySelector('.btn__label').textContent = K.button;
  const phone = $('#contactPhone');
  phone.href = K.whatsappUrl;
  phone.textContent = K.whatsapp;

  // FOOTER
  $('#year').textContent = new Date().getFullYear();
  $('#credits').innerHTML = '3D-модель вышки: ' + C.credits
    .map((c) => `<a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.title)}</a> (${esc(c.author)})`)
    .join(', ') + ', лицензия CC BY 4.0';
}

/** Появление блоков при прокрутке. */
export function initReveal() {
  const items = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) { items.forEach((i) => i.classList.add('is-in')); return; }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
  items.forEach((i) => io.observe(i));
}

/**
 * Прокрутка: шапка, затемнение фона, рейка слева и активный пункт меню.
 * Всё в одном rAF, без чтения layout на каждом событии.
 */
export function initScrollUI() {
  const root = document.documentElement;
  const header = $('#header');
  const railNum = $('#railNum');
  const navLinks = [...document.querySelectorAll('.nav a')];
  const sections = ['#top', '#tower', '#projects', '#contact'].map((s) => $(s));
  let marks = [];
  const measure = () => { marks = sections.map((s) => s.offsetTop); };
  measure();
  window.addEventListener('resize', measure);
  window.addEventListener('load', measure);

  let last = window.scrollY;
  let ticking = false;
  let active = -1;
  const update = () => {
    ticking = false;
    const y = window.scrollY;
    const vh = window.innerHeight;
    const max = Math.max(1, document.documentElement.scrollHeight - vh);
    header.classList.toggle('is-scrolled', y > 40);
    header.classList.toggle('is-hidden', y > last + 4 && y > vh * 0.6);
    if (y < last - 4) header.classList.remove('is-hidden');
    last = y;
    root.style.setProperty('--page-p', (y / max).toFixed(4));
    // фото героя приглушается за пределами первого экрана и сцены вышки
    const towerEnd = marks[1] + sections[1].offsetHeight - vh;
    const dim = y < towerEnd ? 0 : Math.min(1, (y - towerEnd) / (vh * 0.8));
    root.style.setProperty('--bg-dim', dim.toFixed(3));
    let a = 0;
    marks.forEach((m, i) => { if (y >= m - vh * 0.4) a = i; });
    if (a !== active) {
      active = a;
      railNum.textContent = String(a + 1).padStart(2, '0');
      navLinks.forEach((l, i) => l.classList.toggle('is-active', i === a));
    }
  };
  window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  update();
  return { measure };
}

/** Плавная прокрутка якорей. */
export function initAnchors(audio) {
  document.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const id = a.getAttribute('href');
      const target = id === '#top' ? document.body : document.querySelector(id);
      if (!target) return;
      e.preventDefault();
      audio?.play('click', { volume: 0.4 });
      const y = id === '#top' ? 0 : target.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top: y, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
  });
}

export function initSoundToggle(audio) {
  const btn = $('#soundBtn');
  const sync = () => {
    btn.setAttribute('aria-pressed', String(audio.enabled));
    btn.setAttribute('aria-label', audio.enabled ? 'Звук включён' : 'Звук выключен');
  };
  sync();
  btn.addEventListener('click', () => {
    audio.setEnabled(!audio.enabled);
    sync();
    audio.play('click', { volume: 0.4 });
  });
}

export function initMotionToggle(input) {
  const btn = $('#motionBtn');
  if (!input.supportsGyro) return;
  btn.hidden = false;
  btn.setAttribute('aria-pressed', 'false');
  btn.setAttribute('aria-label', 'Управлять сценой наклоном телефона');
  btn.addEventListener('click', async () => {
    if (input.gyro.active) {
      input.disableGyro();
      btn.setAttribute('aria-pressed', 'false');
      return;
    }
    const ok = await input.enableGyro();
    btn.setAttribute('aria-pressed', String(ok));
    if (!ok) btn.hidden = true;
  });
}
