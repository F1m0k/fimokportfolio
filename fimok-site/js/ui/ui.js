import { CONFIG } from '../config.js';

const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, html) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html != null) n.innerHTML = html;
  return n;
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Заполняет страницу текстами из CONFIG. */
export function renderContent() {
  const C = CONFIG;

  // HERO
  const title = $('#heroTitle');
  title.innerHTML = '';
  const lines = [...C.hero.titleLines];
  lines.forEach((l, i) => {
    const line = el('span', 'line');
    const inner = el('span', null, esc(l));
    inner.style.setProperty('--i', i);
    line.appendChild(inner);
    title.appendChild(line);
  });
  const acc = el('span', 'line');
  const accInner = el('span', 'accent gold-text', esc(C.hero.titleAccent));
  accInner.style.setProperty('--i', lines.length);
  acc.appendChild(accInner);
  title.appendChild(acc);
  title.setAttribute('aria-label', [...lines, C.hero.titleAccent].join(' '));
  $('#heroSub').textContent = C.hero.subtitle;
  $('#ctaProjects .cta__label').textContent = C.hero.cta;

  // ARENA
  $('#arenaEyebrow').textContent = C.arena.eyebrow;
  $('#arenaTitle').innerHTML = C.arena.title;
  $('#plistTitle').textContent = C.arena.listTitle;

  // Список проектов (дублирует коробки: доступность, SEO, fallback)
  const list = $('#plist');
  list.innerHTML = '';
  C.projects.forEach((p, i) => {
    const li = el('li', 'plist__item reveal');
    li.style.setProperty('--d', (i * 0.08).toFixed(2));
    li.innerHTML = `
      <a href="${esc(p.url)}" target="_blank" rel="noopener">
        <span class="plist__num">${String(i + 1).padStart(2, '0')}</span>
        <span class="plist__title">${esc(p.title)}</span>
        <span class="plist__cat">${esc(p.category)}</span>
        <span class="plist__arrow" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 17 17 7M9 7h8v8"/></svg></span>
      </a>`;
    list.appendChild(li);
  });

  // ABOUT
  const A = C.about;
  $('#aboutEyebrow').textContent = A.eyebrow;
  $('#aboutStatement').innerHTML = A.statement.replace('<em>', '<em class="gold-text">');
  const text = $('#aboutText');
  text.innerHTML = '';
  A.text.forEach((t, i) => {
    const p = el('p', 'reveal', esc(t));
    p.style.setProperty('--d', (0.1 + i * 0.1).toFixed(2));
    text.appendChild(p);
  });
  const dis = $('#disciplines');
  dis.innerHTML = '';
  A.disciplines.forEach((d, i) => {
    const li = el('li', 'reveal', `<b>${esc(d.title)}</b><span>${esc(d.note)}</span>`);
    li.style.setProperty('--d', (i * 0.08).toFixed(2));
    dis.appendChild(li);
  });
  const pr = $('#principles');
  pr.innerHTML = '';
  A.principles.forEach((p, i) => {
    const li = el('li', 'reveal', `<h3>${esc(p.title)}</h3><p>${esc(p.text)}</p>`);
    li.style.setProperty('--d', (i * 0.1).toFixed(2));
    pr.appendChild(li);
  });

  // CONTACT
  const K = C.contact;
  $('#contactEyebrow').textContent = K.eyebrow;
  $('#contactTitle').innerHTML = K.title.replace('<em>', '<em class="gold-text">');
  $('#contactText').textContent = K.text;
  const btn = $('#contactBtn');
  btn.href = K.whatsappUrl;
  btn.querySelector('.cta__label').textContent = K.button;
  const phone = $('#contactPhone');
  phone.href = K.whatsappUrl;
  phone.textContent = K.whatsapp;

  // FOOTER
  $('#year').textContent = new Date().getFullYear();
  $('#credits').innerHTML = '3D-модель клинка: ' + C.credits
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

/** Шапка: фон после прокрутки, прячется при скролле вниз. */
export function initHeader() {
  const header = $('#header');
  let last = window.scrollY;
  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const y = window.scrollY;
      // фото приглушается после первого экрана, чтобы не спорить с контентом
      document.documentElement.style.setProperty('--bg-dim', Math.min(1, Math.max(0, (y - window.innerHeight * 0.35) / (window.innerHeight * 0.9))).toFixed(3));
      header.classList.toggle('is-scrolled', y > 40);
      header.classList.toggle('is-hidden', y > last + 4 && y > window.innerHeight * 0.6);
      if (y < last - 4) header.classList.remove('is-hidden');
      last = y;
      ticking = false;
    });
  };
  window.addEventListener('scroll', onScroll, { passive: true });
}

/** Плавная прокрутка якорей с учётом шапки. */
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
