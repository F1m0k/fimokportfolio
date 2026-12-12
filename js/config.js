/**
 * FIMOK — единый конфиг сайта: тексты, услуги, цены конструктора, проекты, контакты.
 * Цены — в тенге, числами: всё считается автоматически.
 */

export const CONFIG = {
  brand: 'FIMOK',

  // Палитра «Полночь», 60 / 30 / 10: глубокий синий — основа, холодный белый — контент, сапфир — акцент
  colors: {
    bg: '#0E1726',
    text: '#E9EEF5',
    accent: '#5B8CFF',
    accentSoft: '#A9C1FF',
  },

  contact: {
    whatsapp: '+7 708 982 1841',
    whatsappNumber: '77089821841',
  },

  hero: {
    phrases: [
      { big: 'Привет,<br>я <em>Fimok.</em>' },
      { big: 'Делаю сайты,<br>которые <em>продают.</em>' },
      { big: 'Дизайн, код,<br>3D и <em>CRM.</em>' },
    ],
    lead: 'Проектирую и разрабатываю сайты под ключ: от лендинга с кнопкой WhatsApp до многостраничника с CRM.',
    buttons: [
      { label: 'Мои работы', href: '#works' },
      { label: 'Цены', href: '#prices' },
      { label: 'Собрать сайт', action: 'builder', accent: true },
    ],
  },

  /** Готовые пакеты на главной. featured — выделенный. */
  tiers: [
    {
      id: 'start',
      name: 'Старт',
      price: 23000,
      title: 'Информативный одностраничный сайт',
      points: ['Красивая одностраничная вёрстка', 'Кнопки WhatsApp и Telegram', 'Адаптив под телефоны', 'Запуск за несколько дней'],
    },
    {
      id: 'premium',
      name: 'Премиум',
      price: 55000,
      featured: true,
      title: 'Премиальный одностраничник с конструктором и интерактивом',
      points: ['Всё из «Старта»', 'Конструктор/калькулятор для клиента', 'Интерактив и анимации', 'Уникальный визуальный стиль'],
    },
    {
      id: 'business',
      name: 'Бизнес',
      price: 125000,
      title: 'Премиальный многостраничный сайт с базовой CRM',
      points: ['Несколько страниц и разделов', 'Базовая CRM: заявки в одном месте', 'Интерактив и анимации', 'Структура под рост бизнеса'],
    },
  ],

  /** Конструктор: шаги, варианты и цены. type: one — один вариант, many — несколько. */
  builder: {
    steps: [
      {
        id: 'type', title: 'Тип сайта', type: 'one',
        options: [
          { id: 'one', label: 'Одностраничный', note: 'Лендинг: всё на одной странице', price: 18000 },
          { id: 'multi', label: 'Многостраничный', note: 'Разделы, каталог, отдельные страницы', price: 50000 },
        ],
      },
      {
        id: 'style', title: 'Стиль', type: 'one',
        options: [
          { id: 'minimal', label: 'Минимализм', note: 'Воздух, типографика, ничего лишнего', price: 7000 },
          { id: 'bento', label: 'Бенто', note: 'Сетка карточек, как в Apple', price: 10000 },
          { id: 'swiss', label: 'Швейцарский', note: 'Строгая сетка и крупный шрифт', price: 5000 },
          { id: 'flat', label: 'Флэт', note: 'Плоские цвета и формы', price: 7000 },
        ],
      },
      {
        id: 'features', title: 'Дизайн-функции', type: 'many',
        options: [
          { id: 'glass', label: 'Жидкое стекло', note: 'Полупрозрачные панели с размытием', price: 5000 },
          { id: 'scroll', label: 'Анимация при скролле', note: 'Блоки появляются и движутся', price: 7000 },
          { id: 'interactive', label: 'Интерактив', note: 'Реакция на курсор, 3D, игры', price: 10000 },
        ],
      },
      {
        id: 'palette', title: 'Цвета', type: 'one',
        note: 'Палитры собраны по правилу 60 / 30 / 10',
        options: [
          { id: 'navy', label: 'Полночь', colors: ['#0E1726', '#E9EEF5', '#5B8CFF'], price: 0 },
          { id: 'obsidian', label: 'Обсидиан', colors: ['#0A0A0A', '#EDEDEA', '#C8FF3E'], price: 0 },
          { id: 'ivory', label: 'Слоновая кость', colors: ['#F4F1EA', '#1A1A1A', '#B08D57'], price: 0 },
          { id: 'forest', label: 'Лес', colors: ['#0F1A14', '#E8EDE6', '#9BD06B'], price: 0 },
          { id: 'bordeaux', label: 'Бордо', colors: ['#1A0F12', '#F1E9E4', '#C0443B'], price: 0 },
          { id: 'sand', label: 'Песок', colors: ['#EDE6DA', '#2B2622', '#D46A3A'], price: 0 },
        ],
      },
      {
        id: 'server', title: 'Сервер', type: 'one', monthly: true,
        options: [
          { id: 'basic', label: 'Обычный', note: 'Для лендингов и визиток', price: 3000 },
          { id: 'pro', label: 'Профессиональный', note: 'Для нагрузки, CRM и многостраничников', price: 10000 },
        ],
      },
      {
        id: 'crm', title: 'CRM', type: 'one', monthly: true,
        note: 'Цены берутся из amoCRM',
        noteLink: 'https://www.amocrm.ru/prices',
        options: [
          { id: 'none', label: 'Без CRM', note: 'Заявки приходят в мессенджер', price: 0 },
          { id: 'base', label: 'Базовый', note: 'Сделки и контакты', price: 5199 },
          { id: 'advanced', label: 'Расширенный', note: 'Воронки и автоматизация', price: 9899 },
          { id: 'professional', label: 'Профессиональный', note: 'Аналитика и роли', price: 15099 },
        ],
      },
      { id: 'summary', title: 'Итог', type: 'summary' },
    ],
  },

  works: [
    {
      title: 'Coffeeшка',
      category: 'Лендинг · Кофейня',
      text: 'Сайт экспресс-кофейни в Акмоле: меню, bubble tea и матча, отзывы и как доехать.',
      image: 'assets/img/works/w1.jpg',
      url: 'https://coruscating-swan-53e7c9.netlify.app',
    },
    {
      title: 'Clean Your Mac',
      category: 'Продукт · macOS',
      text: 'Лендинг утилиты для ухода за Mac: очистка, процессы и проверка безопасности.',
      image: 'assets/img/works/w2.jpg',
      url: 'https://f1m0k.github.io/cleanyourmac/',
    },
    {
      title: 'PS Vita & PSP Family',
      category: 'Сайт сообщества',
      text: 'Сайт Telegram-паблика о PSP и PS Vita: игры, прошивки, правила и FAQ.',
      image: 'assets/img/works/w3.jpg',
      url: 'https://psvitapspfamily.netlify.app',
    },
  ],

  credits: [
    { title: 'Zeus', author: 'LZ Creation', url: 'https://sketchfab.com/3d-models/zeus-782f99eadca041b8b52d9e0a2c6f4e3f' },
    { title: 'MOON model', author: 'CookieDough', url: 'https://sketchfab.com/3d-models/moon-model-c26ae86c07404779a54f3621170714bf' },
  ],

  assets: {
    bust: 'assets/models/bust.glb',
    crescent: 'assets/models/crescent.glb',
  },

  scene: {
    fov: 35,
    cameraZ: 10,
    // Луна пока спрятана: модуль и настройки сохранены, вернём её в будущих разделах
    moon: { depth: -3.5, maxTilt: 0.32, follow: 2.4, spin: 0.035 },
    fireflies: {
      count: { high: 320, medium: 220, low: 110 },
      size: 0.014,
      captureRadius: 2.4,
      ringRadius: 0.9,
      ring: 18,
      orbit: 3,
      spring: 5,
      damping: 3.4,
    },
    bust: {
      maxYaw: 0.7,    // насколько статуя поворачивается за курсором (рад)
      maxPitch: 0.24,
      follow: 2.6,
      yaw: -1.57,        // модель смотрит на зрителя
      frameTop: 0.56,    // доли высоты исходной статуи от её центра: чуть выше макушки
      frameBottom: -0.06, // пояс
      pivot: 0.36,        // шея: вокруг неё статуя поворачивается к курсору
      sourceHeight: 30.33, // высота исходной статуи в единицах модели (ноги и постамент обрезаны в файле)
    },
  },

  quality: {
    high: { maxDpr: 2, antialias: true },
    medium: { maxDpr: 1.5, antialias: true },
    low: { maxDpr: 1.35, antialias: true },
  },
};
