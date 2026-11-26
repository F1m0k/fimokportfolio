/**
 * FIMOK — единый конфиг сайта.
 * Здесь меняются тексты, проекты, контакты, цвета и параметры сцены.
 * Логика нигде не завязана на количество проектов: сколько объектов
 * в массиве `projects`, столько коробок появится в сцене.
 */

export const CONFIG = {
  brand: 'FIMOK',

  colors: {
    bg: '#08090B',
    secondary: '#111317',
    metallic: '#252930',
    lightMetallic: '#858B94',
    gold: '#D6A84F',
    softGold: '#F1D18B',
    text: '#F2F2F2',
  },

  hero: {
    titleLines: ['Добро пожаловать', 'в мое портфолио'],
    titleAccent: '(by Fimok!)',
    subtitle: 'Создаю. Экспериментирую. Развиваюсь.',
    cta: 'Просмотреть проекты',
  },

  arena: {
    eyebrow: 'Проекты',
    title: 'Возьми клинок.<br><em>Открой проект.</em>',
    hints: {
      waitMouse: 'Зажмите клинок и потяните',
      waitTouch: 'Коснитесь клинка и проведите пальцем',
      armedMouse: 'Ударьте по коробке: внутри проект',
      armedTouch: 'Коснитесь коробки: внутри проект',
    },
    takeButton: 'Взять клинок',
    listTitle: 'Или просто списком',
  },

  /**
   * Проекты. Добавляйте и удаляйте объекты, всё остальное подстроится.
   * accent: цвет акцента на обложке проекта.
   */
  projects: [
    {
      id: 'founders-pc',
      title: 'Founders PC',
      category: 'E-commerce · 3D',
      description:
        'Магазин кастомных игровых компьютеров в Астане. Готовые сборки, конфигуратор, рассрочка и Trade-In. На первом экране корпус ПК, который можно покрутить.',
      url: 'https://thriving-peony-57c940.netlify.app',
      accent: '#D6A84F',
    },
    {
      id: 'gstore',
      title: 'GStore',
      category: 'E-commerce',
      description:
        'Магазин цифровых игр для PlayStation. Каталог, топ недели, корзина и система уровней, которая открывает скидки.',
      url: 'https://incandescent-phoenix-d40846.netlify.app',
      accent: '#FD5E1D',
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

  about: {
    eyebrow: 'Обо мне',
    statement: 'Делаю сайты, которые хочется <em>трогать</em>, а не просто листать.',
    text: [
      'Я Fimok. Проектирую и собираю сайты целиком: от первой идеи и визуального стиля до анимаций, 3D и финальной оптимизации.',
      'Мне важно, чтобы интерфейс ощущался живым: отвечал на движение, звучал, где это уместно, и при этом быстро работал на телефоне.',
    ],
    disciplines: [
      { title: 'Дизайн интерфейсов', note: 'Стиль, типографика, композиция' },
      { title: 'Фронтенд', note: 'Адаптивная вёрстка и логика' },
      { title: '3D и WebGL', note: 'Three.js, интерактивные сцены' },
      { title: 'Моушн и звук', note: 'Анимации, микровзаимодействия' },
    ],
    principles: [
      { title: 'Точность', text: 'Каждый отступ и каждая анимация на своём месте.' },
      { title: 'Скорость', text: 'Красиво не значит тяжело. Сайт должен летать.' },
      { title: 'Характер', text: 'У проекта должно быть лицо, а не шаблон.' },
    ],
  },

  contact: {
    eyebrow: 'Связь',
    title: 'Есть идея?<br><em>Напишите.</em>',
    text: 'Отвечаю в WhatsApp. Расскажите о задаче, и обсудим, как её сделать.',
    whatsapp: '+7 708 982 1841',
    whatsappUrl: 'https://wa.me/77089821841',
    button: 'Написать в WhatsApp',
  },

  credits: [
    {
      title: 'Blades of chaos',
      author: 'caceresisaac',
      url: 'https://sketchfab.com/3d-models/blades-of-chaos-32d09e95da844b70b47fa5dd78fe6ad8',
    },
  ],

  assets: {
    blade: 'assets/models/blade.glb',
    sounds: {
      click: 'assets/audio/click.m4a',
      bladeAppear: 'assets/audio/blade-appear.m4a',
      grab: 'assets/audio/grab.mp3',
      swing: 'assets/audio/swing.m4a',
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
      maxTilt: 0.32, // предельный угол поворота к курсору (рад)
      follow: 2.4, // скорость догоняния (больше = быстрее)
      spin: 0.035, // собственное вращение (рад/с)
    },
    fireflies: {
      count: { high: 640, medium: 440, low: 140 },
      size: 0.02,        // базовый размер кристалла (мировые единицы)
      captureRadius: 2.6, // в этом радиусе светлячки «замечают» курсор
      ringRadius: 0.95,  // радиус кольца вокруг курсора
      ring: 20,          // сила, с которой их тянет на кольцо
      orbit: 3.2,        // скорость кружения по кольцу
      spring: 5,         // как быстро возвращаются домой, когда курсора нет
      damping: 3.4,      // гашение скорости
    },
    blade: {
      height: 2.7, // высота клинка в покое
      modelRotation: [0, 0, Math.PI], // поворот исходной модели: остриём вверх
      wieldScale: 0.46, // масштаб, когда клинок «в руке»
      appearDuration: 1.5,
    },
    boxes: {
      size: 1.05,
      maxPerRow: 5,
      gap: 0.75,
    },
    debris: { high: 26, medium: 18, low: 10 },
    sparks: { high: 90, medium: 60, low: 32 },
  },

  /** Уровни качества. Выбираются автоматически, понижаются при просадке FPS. */
  quality: {
    high: { maxDpr: 2, antialias: true, preview: true },
    medium: { maxDpr: 1.5, antialias: true, preview: true },
    low: { maxDpr: 1.5, antialias: true, preview: false },
  },
};
