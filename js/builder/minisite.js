/**
 * Живое превью в конструкторе — не схема, а настоящий мини-сайт.
 * Вёрстка «реального» размера (1120px на компьютере, 390px на телефоне)
 * уменьшается под окно превью. Каждый выбор в конструкторе меняет сайт:
 * тип — страницы и каталог, стиль — всю вёрстку, функции — стекло,
 * анимации и интерактив, палитра — цвета, сервер — скорость, CRM — формы и панель.
 */

const ICON = {
  plan: '<path d="M4 4h16v16H4zM4 12h9M13 4v16"/>',
  hammer: '<path d="M14 6l4 4M4 20l9-9M12 4l8 8-3 3-8-8z"/>',
  sofa: '<path d="M4 11V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3M3 11h18v6H3zM6 17v2M18 17v2"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
};
const svg = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;

const SERVICES = [
  ['plan', 'Дизайн-проект', 'Планировки, 3D-визуализации и рабочие чертежи для бригады.', 'от 9 000 ₸/м²'],
  ['hammer', 'Ремонт под ключ', 'Своя бригада, сроки и смета закреплены в договоре.', 'от 45 000 ₸/м²'],
  ['sofa', 'Комплектация', 'Мебель и свет со скидками партнёров до 20%.', '5% от бюджета'],
  ['eye', 'Авторский надзор', 'Выезжаем на объект и следим, чтобы всё было по проекту.', '90 000 ₸/мес'],
];
const PROJECTS = [
  ['ЖК «Есиль»', 'Квартира · 86 м²'], ['Дом в Косшы', 'Дом · 210 м²'], ['Офис Qazaq Soft', 'Офис · 340 м²'],
  ['ЖК «Highvill»', 'Квартира · 120 м²'], ['Кофейня «Тёплая»', 'Коммерция · 64 м²'], ['Пентхаус «Нура»', 'Квартира · 180 м²'],
];
const LEADS = ['Айгерим · 86 м²', 'Даурен · дом 210 м²', 'Мадина · офис', 'Артём · 2-комн.', 'Жанна · кофейня'];
const PAGES = [['Главная', 'top'], ['Проекты', 'catalog'], ['Услуги', 'services'], ['Блог', 'review'], ['Контакты', 'contact']];

export class MiniSite {
  constructor(host, { reducedMotion = false } = {}) {
    this.host = host;
    this.rm = reducedMotion;
    this.s = 1;
    this.W = 1120;
    this.active = false;
    this.pausedUntil = 0;
    this.state = {};
    host.innerHTML = this._html();
    this.vp = host.querySelector('.ms-vp');
    this.sizer = host.querySelector('.ms-sizer');
    this.page = host.querySelector('.ms');
    this.cursor = host.querySelector('.ms-cursor');
    this.toast = host.querySelector('.ms-toast');
    this.speed = host.querySelector('.ms-speed');
    this.url = host.querySelector('.ms-url b');

    this._fit = this._fit.bind(this);
    this._ro = new ResizeObserver(this._fit);
    this._ro.observe(this.vp);
    this._ro.observe(this.page);

    // появление блоков внутри превью (функция «Анимация при скролле»)
    this._io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && e.target.classList.add('is-in')),
      { root: this.vp, rootMargin: '0px 0px -6% 0px', threshold: 0.05 });
    this.page.querySelectorAll('.ms-r').forEach((el) => this._io.observe(el));

    // интерактив: курсор, наклон картинки в первом экране
    this.ptr = { x: 0.5, y: 0.4, has: false, t: 0 };
    this.vp.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = this.vp.getBoundingClientRect();
      this.ptr.x = (e.clientX - r.left) / r.width;
      this.ptr.y = (e.clientY - r.top) / r.height;
      this.ptr.has = true;
      this.ptr.t = performance.now();
    });
    this.vp.addEventListener('pointerleave', () => (this.ptr.has = false));
    const hold = () => (this.pausedUntil = performance.now() + 4000);
    this.vp.addEventListener('wheel', hold, { passive: true });
    this.vp.addEventListener('touchstart', hold, { passive: true });

    // вкладки страниц (многостраничный сайт) — переход к разделу
    host.querySelector('.ms-tabs').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      this._setTab(b.dataset.to);
      this.scrollTo(b.dataset.to);
    });

    this._toastI = 0;
    this._frame = this._frame.bind(this);
    this._last = 0;
    this._cx = 0.5; this._cy = 0.4;
  }

  /* ---------- разметка ---------- */

  _html() {
    const svcs = SERVICES.map(([ic, t, d, p], i) => `
      <article class="ms-card ms-glass ms-r" style="--i:${i}">
        <span class="ms-card__n">0${i + 1}</span>
        <span class="ms-card__ic">${svg(ic)}</span>
        <h4>${t}</h4><p>${d}</p><b>${p}</b>
        <span class="ms-card__go">→</span>
      </article>`).join('');
    const projects = PROJECTS.map(([t, m], i) => `
      <article class="ms-proj ms-r" style="--i:${i % 3}">
        <div class="ms-proj__img ms-proj__img--${i}"><i></i><i></i><i></i></div>
        <h5>${t}</h5><span>${m}</span>
      </article>`).join('');
    const tabs = PAGES.map(([t, id], i) => `<button type="button" data-to="${id}"${i ? '' : ' class="is-on"'}>${t}</button>`).join('');
    return `
      <div class="ms-chrome">
        <span class="ms-chrome__dots"><i></i><i></i><i></i></span>
        <span class="ms-url"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>nord-interior.kz<b></b></span>
        <span class="ms-speed"><i></i><span></span></span>
      </div>
      <div class="ms-tabs">${tabs}</div>
      <div class="ms-vp">
        <div class="ms-sizer">
          <div class="ms">
            <div class="ms-bg" aria-hidden="true"><i></i><i></i><i></i></div>
            <div class="ms-gridlines" aria-hidden="true">${'<i></i>'.repeat(12)}</div>
            <div class="ms__in">
              <header class="ms-nav ms-glass" data-sec="top">
                <span class="ms-logo">Nord<i></i></span>
                <nav class="ms-nav__links"><span>Проекты</span><span>Услуги</span><span>Цены</span><span class="ms-only-multi">Блог</span><span>Контакты</span></nav>
                <span class="ms-btn ms-btn--pri ms-btn--sm">Оставить заявку</span>
                <span class="ms-burger"><i></i><i></i></span>
              </header>

              <section class="ms-hero">
                <div class="ms-hero__copy ms-glass">
                  <span class="ms-eyebrow"><i></i>Студия интерьеров · Астана</span>
                  <h1>Интерьеры,<br>в которых <em>хочется жить.</em></h1>
                  <p class="ms-lead">Проектируем и ремонтируем квартиры, дома и офисы под ключ — с фиксированной сметой и сроками в договоре.</p>
                  <div class="ms-hero__btns"><span class="ms-btn ms-btn--pri">Рассчитать проект <b>→</b></span><span class="ms-btn ms-btn--ghost">Смотреть работы</span></div>
                  <div class="ms-stats">
                    <div class="ms-glass"><b>240+</b><span>проектов сдано</span></div>
                    <div class="ms-glass"><b>8 лет</b><span>на рынке</span></div>
                    <div class="ms-glass"><b>4.9★</b><span>212 отзывов</span></div>
                  </div>
                </div>
                <div class="ms-art">
                  <div class="ms-art__wall"></div>
                  <div class="ms-art__arch"><i></i></div>
                  <div class="ms-art__floor"></div>
                  <div class="ms-art__plant"><i></i><i></i><i></i><b></b></div>
                  <div class="ms-art__sofa"><i></i><i></i></div>
                  <div class="ms-art__lamp"><i></i></div>
                  <div class="ms-art__orb"></div>
                  <div class="ms-art__card ms-glass"><b>Проект «Есиль»</b><span>86 м² · сдан за 42 дня</span><em><i></i></em></div>
                  <div class="ms-art__chip ms-glass">★ 4.9 · 212 отзывов</div>
                </div>
              </section>

              <div class="ms-logos ms-r">
                <span class="ms-logos__t">Нам доверяют</span>
                <span class="w1">BI Group</span><span class="w2">Qazaq Soft</span><span class="w3">ARCH·LAB</span><span class="w4">Highvill</span><span class="w5">Тёплая</span>
              </div>

              <section class="ms-sec ms-svc" data-sec="services">
                <div class="ms-head ms-r"><div><span class="ms-kick">Услуги</span><h2>Всё для интерьера —<br>в <em>одних руках.</em></h2></div><p>От первого замера до последней лампочки: один договор, один менеджер и понятная смета.</p></div>
                <div class="ms-svc__list">${svcs}</div>
              </section>

              <section class="ms-sec ms-cat ms-only-multi" data-sec="catalog">
                <div class="ms-head ms-r"><div><span class="ms-kick">Проекты</span><h2>Каталог работ</h2></div>
                  <div class="ms-filter"><span class="is-on">Все</span><span>Квартиры</span><span>Дома</span><span>Офисы</span></div></div>
                <div class="ms-cat__grid">${projects}</div>
                <div class="ms-pager ms-r"><span class="is-on">1</span><span>2</span><span>3</span><span>→</span></div>
              </section>

              <section class="ms-sec ms-proc">
                <div class="ms-head ms-r"><div><span class="ms-kick">Как работаем</span><h2>Четыре шага до ключей</h2></div></div>
                <ol class="ms-proc__list">
                  <li class="ms-r" style="--i:0"><b>1</b><h5>Замер и бриф</h5><p>Приезжаем, слушаем, снимаем размеры.</p></li>
                  <li class="ms-r" style="--i:1"><b>2</b><h5>Дизайн-проект</h5><p>3D-визуализации и смета за 14 дней.</p></li>
                  <li class="ms-r" style="--i:2"><b>3</b><h5>Ремонт</h5><p>Фотоотчёт каждый вечер в WhatsApp.</p></li>
                  <li class="ms-r" style="--i:3"><b>4</b><h5>Сдача</h5><p>Клининг, расстановка, гарантия 2 года.</p></li>
                </ol>
              </section>

              <section class="ms-sec ms-rev" data-sec="review">
                <figure class="ms-rev__card ms-glass ms-r">
                  <span class="ms-rev__stars">★★★★★</span>
                  <blockquote>«Сделали квартиру за 42 дня, как и обещали. Смета не выросла ни на тенге — редкость для ремонта.»</blockquote>
                  <figcaption><i></i><b>Айгерим Садыкова</b><span>ЖК «Есиль», 86 м²</span></figcaption>
                </figure>
              </section>

              <section class="ms-sec ms-contact" data-sec="contact">
                <div class="ms-contact__copy ms-r">
                  <span class="ms-kick">Контакты</span>
                  <h2>Обсудим<br>ваш <em>проект?</em></h2>
                  <p>Ответим в течение 10 минут, приедем на замер бесплатно.</p>
                  <ul><li>+7 700 123 45 67</li><li>@nord.interior</li><li>Астана, Мангилик Ел, 55</li></ul>
                </div>
                <div class="ms-wa ms-glass ms-r">
                  <span class="ms-wa__ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.4-4A8 8 0 1 1 8 18.6z"/></svg></span>
                  <h4>Напишите в WhatsApp</h4>
                  <p>Пришлите планировку — назовём ориентир по цене сразу в чате.</p>
                  <span class="ms-btn ms-btn--pri ms-btn--wide">Написать в WhatsApp <b>→</b></span>
                </div>
                <form class="ms-form ms-glass ms-r" onsubmit="return false">
                  <h4>Заявка на расчёт</h4>
                  <label><span>Имя</span><i>Айгерим</i></label>
                  <label><span>Телефон</span><i>+7 700 ___ __ __</i></label>
                  <div class="ms-form__row"><label><span>Площадь</span><i>86 м²</i></label><label><span>Объект</span><i class="ms-sel">Квартира</i></label></div>
                  <span class="ms-check"><i></i>Согласен на обработку данных</span>
                  <span class="ms-btn ms-btn--pri ms-btn--wide">Отправить заявку <b>→</b></span>
                  <span class="ms-form__crm"><i></i>Заявка сразу попадает в amoCRM</span>
                </form>
              </section>

              <section class="ms-sec ms-crm">
                <div class="ms-head ms-r"><div><span class="ms-kick">amoCRM</span><h2>Заявки — в воронке, а не в чате</h2></div></div>
                <div class="ms-kanban ms-r">
                  <div><h6>Новые <b>3</b></h6><span>Айгерим · 86 м²</span><span>Даурен · дом</span><span>Мадина · офис</span></div>
                  <div><h6>Замер <b>2</b></h6><span>Артём · 2-комн.</span><span>Жанна · кофейня</span></div>
                  <div><h6>Договор <b>1</b></h6><span class="is-won">Нура · 180 м²</span></div>
                </div>
                <div class="ms-analytics ms-r">
                  <div class="ms-glass"><span>Заявки за месяц</span><b>148</b><em>+12%</em></div>
                  <div class="ms-glass"><span>Конверсия в договор</span><b>24%</b><em>+3%</em></div>
                  <div class="ms-glass ms-chart"><span>Выручка, млн ₸</span><p><i style="--h:.42"></i><i style="--h:.55"></i><i style="--h:.48"></i><i style="--h:.7"></i><i style="--h:.62"></i><i style="--h:.86"></i><i style="--h:1"></i></p></div>
                </div>
              </section>

              <footer class="ms-foot">
                <div class="ms-foot__top">
                  <div><span class="ms-logo">Nord<i></i></span><p>Интерьеры под ключ в Астане.</p></div>
                  <div class="ms-foot__cols">
                    <ul><li>Проекты</li><li>Квартиры</li><li>Дома</li><li>Офисы</li></ul>
                    <ul class="ms-only-multi"><li>Услуги</li><li>Дизайн</li><li>Ремонт</li><li>Надзор</li></ul>
                    <ul class="ms-only-multi"><li>Компания</li><li>Блог</li><li>Вакансии</li><li>Контакты</li></ul>
                  </div>
                </div>
                <p class="ms-foot__mark">NORD</p>
                <p class="ms-foot__copy"><span>© 2026 Nord Interior</span><span>Политика конфиденциальности</span></p>
              </footer>
            </div>
          </div>
        </div>
      </div>
      <span class="ms-cursor" aria-hidden="true"><i></i></span>
      <div class="ms-toast" aria-hidden="true"><i></i><span><b>Новая заявка</b><em>Айгерим · 86 м²</em></span><small>amoCRM</small></div>`;
  }

  /* ---------- масштаб ---------- */

  _fit() {
    const w = this.vp.clientWidth;
    if (!w) return;
    const W = w < 540 ? 390 : 1120;
    if (W !== this.W) { this.W = W; this.page.style.width = W + 'px'; }
    this.page.style.width = W + 'px';
    this.s = w / W;
    this.page.style.transform = `scale(${this.s})`;
    this.sizer.style.height = `${Math.ceil(this.page.offsetHeight * this.s)}px`;
  }

  /* ---------- обновление по выбору ---------- */

  update(sel, palette) {
    const p = this.page, prev = this.state;
    const swap = prev.style && (prev.style !== sel.style || prev.type !== sel.type);
    this.host.dataset.type = sel.type;
    p.dataset.type = sel.type;
    p.dataset.style = sel.style;
    p.dataset.crm = sel.crm;
    this.host.dataset.server = sel.server;
    ['glass', 'scroll', 'interactive'].forEach((f) => {
      p.classList.toggle('f-' + f, sel.features.has(f));
      this.host.classList.toggle('f-' + f, sel.features.has(f));
    });
    const [c60, c30, c10] = palette.colors;
    this.host.style.setProperty('--c60', c60);
    this.host.style.setProperty('--c30', c30);
    this.host.style.setProperty('--c10', c10);
    this.speed.lastElementChild.textContent = sel.server === 'pro' ? '0,3 с · Pro' : '1,1 с · Обычный';
    this.url.textContent = sel.type === 'multi' ? '/' : '';

    // включили анимацию при скролле — блоки ниже экрана снова «прячутся», чтобы появиться
    if (sel.features.has('scroll') && !prev.scroll) {
      const vb = this.vp.getBoundingClientRect().bottom;
      p.querySelectorAll('.ms-r').forEach((el) => { if (el.getBoundingClientRect().top > vb) el.classList.remove('is-in'); });
    }
    if (swap && !this.rm) {
      p.classList.remove('is-swap');
      void p.offsetWidth;
      p.classList.add('is-swap');
    }
    if (prev.server && prev.server !== sel.server) { this.speed.classList.remove('is-ping'); void this.speed.offsetWidth; this.speed.classList.add('is-ping'); }
    if (sel.crm !== 'none' && prev.crm !== sel.crm && prev.crm !== undefined) this._showToast();
    this.state = { style: sel.style, type: sel.type, scroll: sel.features.has('scroll'), crm: sel.crm, server: sel.server };
    requestAnimationFrame(this._fit);
  }

  /** Показать в превью раздел, к которому относится текущий шаг. */
  focusStep(stepId) {
    const map = { type: this.state.type === 'multi' ? 'catalog' : 'top', style: 'services', features: 'top', palette: 'top', server: 'top', crm: 'contact' };
    const to = map[stepId];
    if (!to) return;
    this.pausedUntil = performance.now() + 3500;
    this.scrollTo(to);
    if (stepId === 'server') { this.speed.classList.remove('is-ping'); void this.speed.offsetWidth; this.speed.classList.add('is-ping'); }
  }

  scrollTo(id) {
    const el = this.page.querySelector(`[data-sec="${id}"]`);
    if (!el) return;
    const top = id === 'top' ? 0 : Math.max(0, el.offsetTop * this.s - 6);
    this.vp.scrollTo({ top, behavior: this.rm ? 'auto' : 'smooth' });
    this._setTab(id);
  }

  _setTab(id) {
    this.host.querySelectorAll('.ms-tabs button').forEach((b) => b.classList.toggle('is-on', b.dataset.to === id));
  }

  _showToast() {
    this.toast.querySelector('em').textContent = LEADS[this._toastI++ % LEADS.length];
    this.toast.classList.remove('is-on');
    void this.toast.offsetWidth;
    this.toast.classList.add('is-on');
  }

  /* ---------- жизнь превью: автопрокрутка, курсор, заявки ---------- */

  start() {
    if (this.active) return;
    this.active = true;
    this._last = 0;
    this._fit();
    this._raf = requestAnimationFrame(this._frame);
    this._toastTimer = setInterval(() => { if (this.state.crm && this.state.crm !== 'none') this._showToast(); }, 6500);
  }

  stop() {
    this.active = false;
    cancelAnimationFrame(this._raf);
    clearInterval(this._toastTimer);
  }

  _frame(now) {
    if (!this.active) return;
    this._raf = requestAnimationFrame(this._frame);
    const dt = Math.min(0.05, (now - (this._last || now)) / 1000);
    this._last = now;
    const p = this.page;

    // автопрокрутка — только с функцией «Анимация при скролле»
    if (p.classList.contains('f-scroll') && !this.rm && now > this.pausedUntil) {
      const max = this.vp.scrollHeight - this.vp.clientHeight;
      if (this.vp.scrollTop >= max - 1) {
        this.pausedUntil = now + 1600;
        setTimeout(() => this.active && this.vp.scrollTo({ top: 0, behavior: 'smooth' }), 1200);
      } else {
        this._acc = (this._acc || 0) + 38 * dt;
        const step = Math.floor(this._acc);
        if (step) { this.vp.scrollTop += step; this._acc -= step; }
      }
    }

    // курсор и наклон: мышь — по-настоящему, без мыши — «демо» по кругу
    if (p.classList.contains('f-interactive')) {
      let tx = this.ptr.x, ty = this.ptr.y;
      if (!this.ptr.has || now - this.ptr.t > 2500) {
        const t = now / 1000;
        tx = 0.62 + Math.cos(t * 0.9) * 0.2;
        ty = 0.38 + Math.sin(t * 1.3) * 0.16;
      }
      const k = 1 - Math.pow(0.0005, dt);
      this._cx += (tx - this._cx) * k;
      this._cy += (ty - this._cy) * k;
      const w = this.vp.clientWidth, h = this.vp.clientHeight;
      this.cursor.style.transform = `translate3d(${(this._cx * w).toFixed(1)}px, ${(this._cy * h + this.vp.offsetTop).toFixed(1)}px, 0)`;
      p.style.setProperty('--px', ((this._cx - 0.5) * 2).toFixed(3));
      p.style.setProperty('--py', ((this._cy - 0.5) * 2).toFixed(3));
    }
  }

  dispose() {
    this.stop();
    this._ro.disconnect();
    this._io.disconnect();
  }
}
