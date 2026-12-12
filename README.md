# FIMOK — портфолио и конструктор сайтов

Статичный сайт без сборки: HTML + CSS + ES-модули, Three.js с CDN.

- `index.html` — разметка, `css/style.css` — стили, палитра «Полночь» (синий 60 / белый 30 / сапфир 10).
- `js/config.js` — все тексты, пакеты, цены конструктора, палитры, работы и контакты.
- `js/world/bust.js` — 3D-бюст на первом экране, следит за курсором.
- `js/world/fireflies.js` — частицы на блоке цен (подгружаются при подлёте к блоку, собираются в кольцо у курсора).
- `sw.js` — сервис-воркер: модель, картинки, шрифты и Three.js кэшируются в браузере. После замены модели/картинок поменяйте `VERSION`.
- `assets/models/bust.glb` — Зевс, обрезан ниже пояса и сжат (≈2 МБ в gzip).
- `js/world/moon.js` — луна, сейчас не используется (оставлена на будущее).
- `js/builder/` — конструктор: шаги, живой пример, калькулятор, итог в WhatsApp.
- `js/audio/audio.js` — мягкие синты интерфейса на Web Audio (без файлов).

Локально: `python3 serve.py` → http://localhost:5173 (`?debug`, `?motion=full`, `?quality=low|medium|high`).

3D: «Zeus» — LZ Creation, «MOON model» — CookieDough (Sketchfab, CC BY 4.0).
