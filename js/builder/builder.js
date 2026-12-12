import { CONFIG } from '../config.js';

const fmt = (n) => n.toLocaleString('ru-RU').replace(/ /g, ' ') + ' ₸';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * Конструктор сайта: шаги → живой пример → калькулятор → итог в WhatsApp.
 * Шаги, варианты и цены берутся из CONFIG.builder.
 */
export class Builder {
  constructor({ root, audio, stage, quality, onOpen, onClose }) {
    this.onOpen = onOpen;
    this.onClose = onClose;
    this.root = root;
    this.audio = audio;
    this.stage = stage;
    this.quality = quality;
    this.steps = CONFIG.builder.steps;
    this.i = 0;
    this.sel = { type: 'one', style: 'minimal', features: new Set(), palette: 'navy', server: 'basic', crm: 'none' };
    this.serverManual = false;
    this.visited = new Set([0]);

    this.shell = root.querySelector('.builder__shell');
    this.stepsEl = root.querySelector('#steps');
    this.panel = root.querySelector('#panel');
    this.mock = root.querySelector('#mock');
    this.onceEl = root.querySelector('#totalOnce');
    this.monthEl = root.querySelector('#totalMonth');
    this.prev = root.querySelector('#prevBtn');
    this.next = root.querySelector('#nextBtn');

    this._buildMock();
    this._renderSteps();
    this.prev.addEventListener('click', () => this.go(this.i - 1));
    this.next.addEventListener('click', () => (this.i === this.steps.length - 1 ? this.send() : this.go(this.i + 1)));
    root.querySelector('[data-close]').addEventListener('click', () => this.close());
    this._onKey = (e) => { if (this.isOpen && e.key === 'Escape') this.close(); };
    document.addEventListener('keydown', this._onKey);
    this.mock.addEventListener('pointermove', (e) => {
      const r = this.mock.getBoundingClientRect();
      this.dot.style.left = `${e.clientX - r.left - 13}px`;
      this.dot.style.top = `${e.clientY - r.top - 13}px`;
    });
  }

  /* ---------- открыть / закрыть ---------- */

  open() {
    if (this.isOpen) return;
    this.isOpen = true;
    this._lastFocus = document.activeElement;
    document.documentElement.classList.add('lock');
    this.root.setAttribute('aria-hidden', 'false');
    this.root.classList.add('is-open');
    this.stage && (this.stage.panelOpen = true);
    this.onOpen?.();
    this.audio.chord();
    this.go(this.i, true);
    setTimeout(() => this.shell.focus({ preventScroll: true }), 50);
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.audio.step(-1);
    this.root.classList.remove('is-open');
    this.root.setAttribute('aria-hidden', 'true');
    document.documentElement.classList.remove('lock');
    this._dropModel();
    if (this.stage) { this.stage.panelOpen = false; this.stage.wake(); }
    this.onClose?.();
    this._lastFocus?.focus?.({ preventScroll: true });
  }

  /* ---------- шаги ---------- */

  _renderSteps() {
    this.stepsEl.innerHTML = this.steps.map((s, i) => `<li><button type="button" data-i="${i}"><b>${String(i + 1).padStart(2, '0')}</b>${esc(s.title)}</button></li>`).join('');
    this.stepsEl.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (b) this.go(+b.dataset.i);
    });
  }

  go(i, silent = false) {
    i = Math.max(0, Math.min(this.steps.length - 1, i));
    if (!silent && i !== this.i) this.audio.step(i > this.i ? 1 : -1);
    this.i = i;
    this.visited.add(i);
    [...this.stepsEl.querySelectorAll('button')].forEach((b, k) => {
      b.classList.toggle('is-on', k === i);
      b.classList.toggle('is-done', this.visited.has(k) && k !== i);
    });
    this.stepsEl.querySelector('.is-on')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    this.prev.disabled = i === 0;
    this.next.textContent = i === this.steps.length - 1 ? (window.innerWidth < 500 ? 'В WhatsApp ↗' : 'Отправить в WhatsApp ↗') : 'Дальше';
    this._renderPanel();
    this._update();
  }

  _price(o, monthly) {
    if (!o.price) return monthly ? 'бесплатно' : 'включено';
    return '+' + fmt(o.price) + (monthly ? ' / мес' : '');
  }

  _recommendedServer() {
    return this.sel.type === 'multi' || this.sel.crm !== 'none' || this.sel.features.has('interactive') ? 'pro' : 'basic';
  }

  _renderPanel() {
    const s = this.steps[this.i];
    this._dropModel();
    if (s.type === 'summary') { this._renderSummary(); return; }
    const rec = s.id === 'server' ? this._recommendedServer() : null;
    let sub = s.note ? esc(s.note) : '';
    if (s.noteLink) sub = `<a href="${esc(s.noteLink)}" target="_blank" rel="noopener">${esc(s.note)}</a> · цены за месяц`;
    else if (s.monthly) sub = (sub ? sub + ' · ' : '') + 'оплата в месяц';
    if (s.type === 'many') sub = 'Можно выбрать несколько или ничего';
    if (s.id === 'server') sub = 'Рекомендуем исходя из ваших выборов, но можно выбрать вручную · оплата в месяц';
    this.panel.innerHTML = `
      <p class="step__count">Шаг ${this.i + 1} из ${this.steps.length}</p>
      <h2 class="step__title">${esc(s.title)}</h2>
      ${sub ? `<p class="step__sub">${sub}</p>` : ''}
      <div class="options">${s.options.map((o) => {
        const on = s.type === 'many' ? this.sel.features.has(o.id) : this.sel[s.id] === o.id;
        return `<button type="button" class="opt${on ? ' is-on' : ''}" data-id="${o.id}" aria-pressed="${on}">
          ${o.colors ? `<span class="swatch">${o.colors.map((c) => `<i style="background:${c}"></i>`).join('')}</span>` : ''}
          ${rec === o.id ? '<span class="opt__badge">Рекомендуется</span>' : ''}
          <span class="opt__label">${esc(o.label)}</span>
          ${o.note ? `<span class="opt__note">${esc(o.note)}</span>` : ''}
          <span class="opt__price">${o.colors ? '60 / 30 / 10' : this._price(o, s.monthly)}</span>
          <span class="opt__check" aria-hidden="true"></span>
        </button>`;
      }).join('')}</div>`;
    this.panel.querySelectorAll('.opt').forEach((b) => {
      b.addEventListener('click', () => this._pick(s, b.dataset.id));
      b.addEventListener('pointerenter', () => this.audio.tick());
    });
    this.panel.scrollTop = 0;
    this.root.querySelector('.builder__body').scrollTop = 0;
  }

  _pick(s, id) {
    if (s.type === 'many') {
      const on = !this.sel.features.has(id);
      on ? this.sel.features.add(id) : this.sel.features.delete(id);
      this.audio.select(on);
    } else {
      this.sel[s.id] = id;
      if (s.id === 'server') this.serverManual = true;
      this.audio.select(true);
    }
    if (!this.serverManual) this.sel.server = this._recommendedServer();
    this._renderPanel();
    this._update();
  }

  /* ---------- расчёт ---------- */

  _calc() {
    if (!this.serverManual) this.sel.server = this._recommendedServer();
    const get = (stepId, id) => this.steps.find((x) => x.id === stepId).options.find((o) => o.id === id);
    const rows = [];
    const type = get('type', this.sel.type);
    const style = get('style', this.sel.style);
    rows.push([type.label, type.price], [`Стиль: ${style.label}`, style.price]);
    this.sel.features.forEach((f) => { const o = get('features', f); rows.push([o.label, o.price]); });
    const once = rows.reduce((a, r) => a + r[1], 0);
    const server = get('server', this.sel.server);
    const crm = get('crm', this.sel.crm);
    const monthRows = [[`Сервер: ${server.label}`, server.price]];
    if (crm.price) monthRows.push([`CRM: ${crm.label}`, crm.price]);
    const month = monthRows.reduce((a, r) => a + r[1], 0);
    return { rows, monthRows, once, month, palette: get('palette', this.sel.palette) };
  }

  _update() {
    const c = this._calc();
    this._animateNumber(this.onceEl, c.once);
    this._animateNumber(this.monthEl, c.month);
    // пример сайта меняется вместе с выбором
    const m = this.mock;
    m.dataset.type = this.sel.type;
    m.dataset.style = this.sel.style;
    ['glass', 'scroll', 'interactive'].forEach((f) => m.classList.toggle('f-' + f, this.sel.features.has(f)));
    const [c60, c30, c10] = c.palette.colors;
    m.style.setProperty('--c60', c60);
    m.style.setProperty('--c30', c30);
    m.style.setProperty('--c10', c10);
  }

  _animateNumber(el, to) {
    const from = +(el.dataset.v || 0);
    el.dataset.v = to;
    if (from === to) { el.textContent = fmt(to); return; }
    const t0 = performance.now();
    const run = (now) => {
      const k = Math.min(1, (now - t0) / 450);
      const e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(Math.round(from + (to - from) * e));
      if (k < 1) requestAnimationFrame(run);
    };
    requestAnimationFrame(run);
  }

  _buildMock() {
    this.mock.innerHTML = `
      <div class="mock__bar"><i></i><i></i><i></i></div>
      <div class="mock__nav"><span class="mock__logo">Brand</span><span class="mock__links"><span></span><span></span><span></span></span><span class="mock__btn">Заказать</span></div>
      <div class="mock__hero"><div class="mock__h">Ваш сайт,<br><em>ваш стиль.</em></div><div class="mock__p"></div><div class="mock__p"></div></div>
      <div class="mock__grid"><div class="mock__tile"></div><div class="mock__tile"></div><div class="mock__tile"></div><div class="mock__tile"></div><div class="mock__tile"></div></div>
      <div class="mock__pages"><span>Главная</span><span>Услуги</span><span>Каталог</span><span>Контакты</span></div>
      <span class="mock__dot"></span>`;
    this.dot = this.mock.querySelector('.mock__dot');
  }

  /* ---------- итог ---------- */

  _renderSummary() {
    const c = this._calc();
    const crmStep = this.steps.find((s) => s.id === 'crm');
    this.panel.innerHTML = `
      <p class="step__count">Итог · калькулятор</p>
      <h2 class="step__title">Ваш сайт<br>готов к <em>запуску.</em></h2>
      <div class="summary">
        <div class="summary__model" id="calcModel"></div>
        <ul class="summary__rows">
          ${c.rows.map((r) => `<li><span>${esc(r[0])}</span><span>${r[1] ? fmt(r[1]) : 'включено'}</span></li>`).join('')}
          <li><span>Цвета: ${esc(c.palette.label)} (60/30/10)</span><span>включено</span></li>
          ${c.monthRows.map((r) => `<li><span>${esc(r[0])}</span><span>${fmt(r[1])} / мес</span></li>`).join('')}
        </ul>
        <div class="summary__total">
          <div><span>Разработка, разово</span><b>${fmt(c.once)}</b></div>
          <div><span>Поддержка, в месяц</span><b>${fmt(c.month)}</b></div>
        </div>
        <p class="summary__note">CRM: <a href="${esc(crmStep.noteLink)}" target="_blank" rel="noopener">цены берутся из amoCRM</a>. Итог — ориентир, точную смету пришлю в WhatsApp.</p>
      </div>`;
    this.audio.chord();
    const host = this.panel.querySelector('#calcModel');
    const token = (this._token = (this._token || 0) + 1);
    import('./calcModel.js').then(({ CalcModel }) => {
      if (token !== this._token || !host.isConnected) return; // успели уйти с шага
      this.model = new CalcModel(host, this.quality.reducedMotion);
    });
  }

  _dropModel() {
    this._token = (this._token || 0) + 1;
    this.model?.dispose();
    this.model = null;
  }

  send() {
    const c = this._calc();
    const lines = [
      'Здравствуйте! Хочу сайт, собрал его в конструкторе:',
      ...c.rows.map((r) => `• ${r[0]} — ${r[1] ? fmt(r[1]) : 'включено'}`),
      `• Цвета: ${c.palette.label} (${c.palette.colors.join(' / ')})`,
      ...c.monthRows.map((r) => `• ${r[0]} — ${fmt(r[1])}/мес`),
      '',
      `Итого разово: ${fmt(c.once)}`,
      `В месяц: ${fmt(c.month)}`,
    ];
    this.audio.click();
    window.open(`https://wa.me/${CONFIG.contact.whatsappNumber}?text=${encodeURIComponent(lines.join('\n'))}`, '_blank', 'noopener');
  }

  dispose() {
    document.removeEventListener('keydown', this._onKey);
    this._dropModel();
  }
}
