/**
 * FIMOK — единый конфиг сайта.
 * Тексты, проекты, контакты, цвета и параметры сцены меняются здесь.
 * Логика не завязана на количество проектов: сколько объектов в `projects`,
 * столько коробок вылетит из вышки.
 */

export const CONFIG = {
  brand: 'FIMOK',

  colors: {
    bg: '#08090B',
    gold: '#D6A84F',
    softGold: '#F1D18B',
    text: '#F2F2F2',
    kraft: '#C9B28A',
    ink: '#1A1712',
  },

  hero: {
    index: '01',
    titleLines: ['Добро пожаловать', 'в мое портфолио'],
    titleAccent: '(by Fimok!)',
    subtitle: 'Создаю. Экспериментирую. Развиваюсь.',
    cta: 'Просмотреть проекты',
    ctaSecondary: 'Связаться',
    // короткие факты под заголовком — только правда
    facts: [
      { label: 'Проекты', value: '03' },
      { label: 'Фокус', value: 'WebGL · UI' },
      { label: 'Связь', value: 'WhatsApp' },
    ],
  },

  /**
   * Вышка: секция закрепляется, а прокрутка двигает сцену.
   * Главы биографии сменяют друг друга, пока вышка крутится.
   * from/to — доля прокрутки секции (0…1), когда глава видна.
   */
  tower: {
    index: '02',
    label: 'Вышка',
    chapters: [
      {
        from: 0.0, to: 0.17,
        eyebrow: 'Вышка',
        title: 'Отсюда видно<br><em>всё, что я сделал.</em>',
        text: 'Листайте вниз: вышка повернётся, а из неё вылетят мои проекты.',
      },
      {
        from: 0.19, to: 0.38,
        eyebrow: 'Кто я',
        title: 'Я Fimok.',
        text: 'Проектирую и собираю сайты целиком: от первой идеи и визуального стиля до анимаций, 3D и финальной оптимизации.',
      },
      {
        from: 0.4, to: 0.59,
        eyebrow: 'Что делаю',
        title: 'Интерфейсы,<br>которые <em>живут.</em>',
        specs: [
          { label: 'Дизайн', value: 'Стиль, типографика, композиция' },
          { label: 'Фронтенд', value: 'Адаптивная вёрстка и логика' },
          { label: '3D', value: 'Three.js и WebGL-сцены' },
          { label: 'Моушн', value: 'Анимации и звук' },
        ],
      },
      {
        from: 0.61, to: 0.78,
        eyebrow: 'Подход',
        title: 'Точность.<br>Скорость.<br><em>Характер.</em>',
        text: 'Каждая анимация на своём месте, сайт летает на телефоне, а у проекта есть лицо, а не шаблон.',
      },
      {
        from: 0.8, to: 1.2, // последняя глава видна до конца секции
        eyebrow: 'Проекты',
        title: 'Возьми дробовик.<br><em>Открой проект.</em>',
        hint: true,
      },
    ],
    hints: {
      takeMouse: 'Кликните по дробовику, чтобы взять его',
      takeTouch: 'Коснитесь дробовика, чтобы взять его',
      aimMouse: 'Наведите на коробку и стреляйте',
      aimTouch: 'Коснитесь коробки, чтобы выстрелить',
    },
    takeButton: 'Взять дробовик',
  },

  list: {
    index: '03',
    title: 'Проекты списком',
  },

  /**
   * Проекты. Добавляйте и удаляйте объекты — всё остальное подстроится.
   * accent — цвет акцента на обложке проекта.
   */
  projects: [
    {
      id: 'coffeeshka',
      title: 'Coffeeшка',
      category: 'Лендинг · Кофейня',
      description:
        'Сайт экспресс-кофейни в Акмоле, в 15 минутах от Астаны: меню напитков, bubble tea и матча, хот-доги, отзывы и как доехать.',
      url: 'https://coruscating-swan-53e7c9.netlify.app',
      accent: '#C8814A',
    },
    {
      id: 'clean-your-mac',
      title: 'Clean Your Mac',
      category: 'Продукт · macOS',
      description:
        'Лендинг нативной утилиты для ухода за Mac: память, процессы, безопасная очистка с возвратом из Корзины, проверка безопасности и режим очистки клавиатуры.',
      url: 'https://f1m0k.github.io/cleanyourmac/',
      accent: '#5AA2FF',
    },
    {
      id: 'ps-family',
      title: 'PS Vita & PSP Family',
      category: 'Сайт сообщества',
      description:
        'Сайт Telegram-паблика о PSP и PS Vita: игры, прошивки, темы, правила, администрация и ответы на частые вопросы.',
      url: 'https://psvitapspfamily.netlify.app',
      accent: '#2F7BFF',
    },
  ],

  contact: {
    index: '04',
    eyebrow: 'Связь',
    title: 'Есть идея?<br><em>Напишите.</em>',
    text: 'Отвечаю в WhatsApp. Расскажите о задаче, и обсудим, как её сделать.',
    whatsapp: '+7 708 982 1841',
    whatsappUrl: 'https://wa.me/77089821841',
    button: 'Написать в WhatsApp',
  },

  credits: [
    {
      title: 'Jolly the Shotgun',
      author: 'tsabszy',
      url: 'https://sketchfab.com/3d-models/jolly-the-shotgun-low-poly-3d-coat-texture-test-7cbc0a5c8e35414a8388b5a1b3a5d5c9',
    },
    {
      title: 'Firewatch',
      author: 'jdinutella',
      url: 'https://sketchfab.com/3d-models/firewatch-520ebedc45d947e0b137b371f4412d57',
    },
  ],

  assets: {
    tower: 'assets/models/tower.glb',
    shotgun: 'assets/models/shotgun.glb',
    sounds: {
      click: 'assets/audio/click.m4a',
      appear: 'assets/audio/blade-appear.m4a',
      grab: 'assets/audio/grab.mp3',
      shot: 'assets/audio/shotgun.mp3',
      hit: 'assets/audio/hit.mp3',
      break: 'assets/audio/break.mp3',
    },
  },

  /** Параметры сцены. Значения в мировых единицах three.js. */
  scene: {
    fov: 35,
    cameraZ: 10,
    moon: {
      depth: -3.5,
      maxTilt: 0.32,
      follow: 2.4,
      spin: 0.035,
    },
    fireflies: {
      count: { high: 640, medium: 440, low: 140 },
      size: 0.02,
      captureRadius: 2.6,
      ringRadius: 0.95,
      ring: 20,
      orbit: 3.2,
      spring: 5,
      damping: 3.4,
    },
    tower: {
      height: 5.2,        // высота вышки в кадре крупного плана (мировые единицы)
      turns: 0.85,        // сколько оборотов делает вышка за главы биографии
      sideAngle: -0.55,   // финальный ракурс «сбоку»
      fog: '#3b3f3c',     // цвет тумана — совпадает с дымкой на обоях
    },
    shotgun: {
      length: 2.1,        // длина дробовика в руках
      flipUp: false,      // перевернуть модель, если прицел оказался снизу
    },
    boxes: {
      size: 0.95,
      gap: 0.55,
    },
    debris: { high: 26, medium: 18, low: 10 },
    sparks: { high: 110, medium: 70, low: 36 },
  },

  /** Уровни качества. Выбираются автоматически, понижаются при просадке FPS. */
  quality: {
    high: { maxDpr: 2, antialias: true, preview: true },
    medium: { maxDpr: 1.5, antialias: true, preview: true },
    low: { maxDpr: 1.35, antialias: true, preview: false },
  },
};
