/**
 * Окно проекта. Превью — живой сайт в iframe (масштабированный),
 * под ним обложка, которая видна, пока сайт грузится (и всегда на слабых устройствах).
 * iframe создаётся при открытии и удаляется при закрытии, чтобы не держать память.
 */
export class Panel {
  constructor(root, { allowPreview, onClose, audio }) {
    this.root = root;
    this.card = root.querySelector('.panel__card');
    this.cover = root.querySelector('#panelCover');
    this.preview = root.querySelector('#panelPreview');
    this.host = root.querySelector('#panelHost');
    this.idx = root.querySelector('#panelIndex');
    this.cat = root.querySelector('#panelCategory');
    this.title = root.querySelector('#panelTitle');
    this.desc = root.querySelector('#panelDesc');
    this.link = root.querySelector('#panelLink');
    this.allowPreview = allowPreview;
    this.onClose = onClose;
    this.audio = audio;
    this.isOpen = false;

    root.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', () => this.close()));
    this._onKey = (e) => {
      if (!this.isOpen) return;
      if (e.key === 'Escape') this.close();
      if (e.key === 'Tab') this._trap(e);
    };
    document.addEventListener('keydown', this._onKey);
    this.link.addEventListener('click', () => this.audio?.play('click', { volume: 0.5 }));

    this._ro = new ResizeObserver(() => this._fit());
    this._ro.observe(this.preview);
  }

  open(project, index, total) {
    const host = new URL(project.url).host;
    this.root.style.setProperty('--accent', project.accent || '#D6A84F');
    this.cover.style.setProperty('--accent', project.accent || '#D6A84F');
    this.cover.innerHTML = '';
    const num = document.createElement('span');
    num.className = 'cover__num';
    num.textContent = String(index + 1).padStart(2, '0');
    const h = document.createElement('span');
    h.className = 'cover__host';
    h.textContent = host;
    this.cover.append(num, h);

    this.idx.textContent = `${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
    this.cat.textContent = project.category;
    this.title.textContent = project.title;
    this.desc.textContent = project.description;
    this.link.href = project.url;
    this.host.textContent = host;
    this.host.hidden = !this.allowPreview;

    this.preview.classList.remove('is-loaded');
    this.preview.innerHTML = '';
    if (this.allowPreview) {
      const f = document.createElement('iframe');
      f.title = `Превью: ${project.title}`;
      f.loading = 'lazy';
      f.tabIndex = -1;
      f.setAttribute('aria-hidden', 'true');
      f.referrerPolicy = 'no-referrer';
      f.addEventListener('load', () => setTimeout(() => this.preview.classList.add('is-loaded'), 350), { once: true });
      // даём анимации окна отыграть, потом грузим сайт
      this._loadT = setTimeout(() => { f.src = project.url; }, 420);
      this.preview.appendChild(f);
      this._fit();
    }

    this._lastFocus = document.activeElement;
    this.isOpen = true;
    document.documentElement.classList.add('lock');
    this.root.setAttribute('aria-hidden', 'false');
    this.root.classList.add('is-open');
    requestAnimationFrame(() => this.card.focus({ preventScroll: true }));
  }

  _fit() {
    const f = this.preview.querySelector('iframe');
    if (!f) return;
    const w = this.preview.clientWidth;
    const h = this.preview.clientHeight;
    const s = w / 1440;
    f.style.transform = `scale(${s})`;
    f.style.height = Math.ceil(h / s) + 'px';
  }

  _trap(e) {
    const items = [...this.card.querySelectorAll('a[href], button')].filter((el) => !el.hidden);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    clearTimeout(this._loadT);
    this.audio?.play('grab', { volume: 0.35, rate: 1.15 });
    this.root.classList.remove('is-open');
    this.root.setAttribute('aria-hidden', 'true');
    document.documentElement.classList.remove('lock');
    setTimeout(() => {
      if (!this.isOpen) { this.preview.innerHTML = ''; this.preview.classList.remove('is-loaded'); }
    }, 650);
    this._lastFocus?.focus?.({ preventScroll: true });
    this.onClose?.();
  }

  dispose() {
    document.removeEventListener('keydown', this._onKey);
    this._ro.disconnect();
  }
}
