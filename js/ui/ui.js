import { CONFIG } from '../config.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => n.toLocaleString('ru-RU').replace(/ /g, ' ');
const pad = (n) => String(n).padStart(2, '0');

export function waLink(text) {
  return `https://wa.me/${CONFIG.contact.whatsappNumber}?text=${encodeURIComponent(text)}`;
}

/** Весь текст страницы — из CONFIG. */
export function renderContent() {
  const h = CONFIG.hero;
  // каждая строка фразы — в своей «маске», строки выезжают снизу по очереди
  $('#phrases').innerHTML = h.phrases.map((p, i) => `<p class="phrase${i ? '' : ' is-on'}">${p.big.split('<br>').map((l) => `<span class="ln"><span>${l}</span></span>`).join('')}</p>`).join('');
  $('#heroLead').textContent = h.lead;
  $('#heroActions').innerHTML = h.buttons.map((b) => b.action
    ? `<button type="button" class="btn btn--primary" data-${b.action}>${esc(b.label)} <span aria-hidden="true">→</span></button>`
    : `<a class="btn btn--glass" href="${b.href}">${esc(b.label)}</a>`).join('');

  const words = ['Дизайн', '<em>разработка</em>', '3D и интерактив', '<em>анимации</em>', 'CRM', '<em>поддержка</em>'];
  const row = `<span>${words.map((w) => `${w}<b></b>`).join('')}</span>`;
  $('#marquee').innerHTML = row + row;

  // Цены: три пакета + конструктор + сроки
  const tiers = CONFIG.tiers.map((t, i) => `
    <article class="card tier${t.featured ? ' tier--featured' : ''} reveal" style="--d:${i * 0.08}">
      <div class="tier__top"><span class="tier__name"><b>${pad(i + 1)}</b>${esc(t.name)}</span>${t.featured ? '<span class="tier__badge">Чаще выбирают</span>' : ''}</div>
      <p class="tier__price"><span data-count="${t.price}">${fmt(t.price)}</span><small>₸</small></p>
      <h3 class="tier__title">${esc(t.title)}</h3>
      <ul class="tier__list">${t.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>
      <a class="btn ${t.featured ? 'btn--primary' : 'btn--glass'}" data-tier="${t.id}" target="_blank" rel="noopener">Заказать <span aria-hidden="true">↗</span></a>
    </article>`).join('');
  const steps = CONFIG.builder.steps.slice(0, 6).map((s, i) => `<li><b>${pad(i + 1)}</b>${esc(s.title)}</li>`).join('');
  $('#tiers').innerHTML = tiers + `
    <article class="card cta-card reveal">
      <div>
        <p class="eyebrow"><i></i>Конструктор</p>
        <h3 style="margin-top:18px">Не подошёл пакет?<br>Соберите <em>свой</em> сайт.</h3>
        <p>Тип, стиль, функции, цвета, сервер и CRM — пример меняется на глазах, а цена считается сразу.</p>
        <button class="btn btn--primary" type="button" data-builder>Открыть конструктор <span aria-hidden="true">→</span></button>
      </div>
      <ol class="cta-card__steps">${steps}</ol>
    </article>
    <article class="card info-card reveal" style="--d:.08">
      <p class="eyebrow"><i></i>Сроки</p>
      <p class="info-card__num">3–14<small>дней</small></p>
      <p>От лендинга за несколько дней до многостраничного сайта с CRM — за две недели. Правки до запуска включены.</p>
    </article>`;
  $('#tiers').querySelectorAll('[data-tier]').forEach((a) => {
    const t = CONFIG.tiers.find((x) => x.id === a.dataset.tier);
    a.href = waLink(`Здравствуйте! Интересует пакет «${t.name}» за ${fmt(t.price)} ₸: ${t.title.toLowerCase()}.`);
  });

  // Работы: превью-картинки грузятся, только когда до них долистали
  $('#worksList').innerHTML = CONFIG.works.map((w, i) => `
    <article class="card work reveal">
      <a class="work__media" href="${w.url}" target="_blank" rel="noopener" aria-label="Открыть ${esc(w.title)}" tabindex="-1">
        <div class="work__bar"><i></i><i></i><i></i><span>${esc(new URL(w.url).host)}</span></div>
        <img data-src="${w.image}" alt="Главная страница сайта ${esc(w.title)}" width="1280" height="800" decoding="async">
      </a>
      <div class="work__body">
        <span class="work__num">${pad(i + 1)} / ${pad(CONFIG.works.length)}</span>
        <h3 class="work__title">${esc(w.title)}</h3>
        <span class="work__cat">${esc(w.category)}</span>
        <p class="work__text">${esc(w.text)}</p>
        <a class="btn btn--glass" href="${w.url}" target="_blank" rel="noopener">Открыть сайт <span aria-hidden="true">↗</span></a>
      </div>
    </article>`).join('');

  $('#waBtn').href = waLink('Здравствуйте! Хочу обсудить сайт.');
  $('#waPhone').textContent = `WhatsApp · ${CONFIG.contact.whatsapp}`;
  $('#year').textContent = new Date().getFullYear();
  $('#credits').innerHTML = '3D: ' + CONFIG.credits.map((c) => `<a href="${c.url}" target="_blank" rel="noopener">${esc(c.title)}</a> — ${esc(c.author)}`).join(', ') + ' · CC BY 4.0';
}

/** Ленивая подгрузка картинок работ — за 600px до экрана. */
export function initLazyImages() {
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      io.unobserve(e.target);
      const img = e.target;
      img.addEventListener('load', () => img.classList.add('is-loaded'), { once: true });
      img.src = img.dataset.src;
    }
  }, { rootMargin: '600px 0px' });
  document.querySelectorAll('img[data-src]').forEach((i) => io.observe(i));
}

/** Первый экран закреплён: фразы сменяются по мере прокрутки. */
export function initHeroScroll(heroEl) {
  const phrases = [...document.querySelectorAll('.phrase')];
  const bar = $('#heroBar');
  const count = $('#heroCount');
  let cur = 0, raf = 0;
  const update = () => {
    raf = 0;
    const range = heroEl.offsetHeight - window.innerHeight;
    const p = Math.min(1, Math.max(0, window.scrollY / Math.max(1, range)));
    bar.style.setProperty('--hero-p', p.toFixed(3));
    const idx = Math.min(phrases.length - 1, Math.floor(p * phrases.length * 0.999));
    if (idx === cur) return;
    cur = idx;
    phrases.forEach((el, i) => {
      el.classList.toggle('is-on', i === idx);
      el.classList.toggle('is-past', i < idx);
    });
    count.textContent = `${pad(idx + 1)} — ${pad(phrases.length)}`;
  };
  window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(update); }, { passive: true });
  update();
}

/** Появление блоков при прокрутке + счётчики цен. */
export function initReveal(reducedMotion) {
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.classList.add('is-in');
      io.unobserve(e.target);
      e.target.querySelectorAll('[data-count]').forEach((el) => countUp(el, +el.dataset.count, reducedMotion));
    }
  }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
  document.querySelectorAll('.reveal').forEach((el) => io.observe(el));
}

function countUp(el, to, instant) {
  if (instant) return;
  const t0 = performance.now(), dur = 1400;
  const step = (now) => {
    const k = Math.min(1, (now - t0) / dur);
    const e = 1 - Math.pow(1 - k, 4);
    el.textContent = fmt(Math.round((to * e) / 100) * 100);
    if (k < 1) requestAnimationFrame(step);
    else el.textContent = fmt(to);
  };
  requestAnimationFrame(step);
}

/** Свет за курсором внутри карточек. */
export function initCardLight() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  document.addEventListener('pointermove', (e) => {
    const c = e.target.closest?.('.card');
    if (!c) return;
    const r = c.getBoundingClientRect();
    c.style.setProperty('--mx', `${e.clientX - r.left}px`);
    c.style.setProperty('--my', `${e.clientY - r.top}px`);
  }, { passive: true });
}

/** Шапка прячется при прокрутке вниз и возвращается при прокрутке вверх. */
export function initHeader() {
  const el = $('#header');
  let last = window.scrollY, raf = 0;
  window.addEventListener('scroll', () => {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      const y = window.scrollY;
      if (Math.abs(y - last) < 6) return;
      el.classList.toggle('is-hidden', y > last && y > window.innerHeight * 0.8);
      last = y;
    });
  }, { passive: true });
}

export function initSoundToggle(audio) {
  const btn = $('#soundBtn');
  const sync = () => {
    btn.setAttribute('aria-pressed', String(audio.enabled));
    btn.setAttribute('aria-label', audio.enabled ? 'Звук включён' : 'Звук выключен');
  };
  sync();
  btn.addEventListener('click', () => { audio.setEnabled(!audio.enabled); sync(); audio.click(); });
}

/** Звуки интерфейса: мягкий тик на наведение, клик на нажатие. */
export function initUISounds(audio) {
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  document.addEventListener('pointerover', (e) => {
    if (!fine) return;
    const t = e.target.closest?.('.btn, .nav a, .icon-btn, .steps button');
    if (t && !t.contains(e.relatedTarget)) audio.tick();
  });
  document.addEventListener('click', (e) => {
    if (e.target.closest('.btn:not(#nextBtn):not(#prevBtn), .nav a, a[href^="#"]')) audio.click();
  });
}
