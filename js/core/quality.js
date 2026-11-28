import { CONFIG } from '../config.js';

/**
 * Определение уровня графики: high / medium / low.
 * Дальше Stage может понизить разрешение рендера при просадке FPS.
 */
export function detectQuality() {
  const params = new URLSearchParams(location.search);
  const forced = params.get('quality');

  const coarse = matchMedia('(pointer: coarse)').matches;
  const ua = navigator.userAgent;
  const mobile = coarse || /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  const cores = navigator.hardwareConcurrency || 4;
  const memory = navigator.deviceMemory || 8;
  // ?motion=full — принудительно полная анимация (для проверки), иначе уважаем настройку системы
  const reducedMotion = params.get('motion') === 'full' ? false : matchMedia('(prefers-reduced-motion: reduce)').matches;

  let tier = 'medium';
  if (mobile) tier = 'low';
  else if (cores >= 8 && memory >= 8) tier = 'high';
  else if (cores <= 2 || memory <= 2) tier = 'low';

  if (forced && CONFIG.quality[forced]) tier = forced;

  return {
    tier,
    mobile,
    coarse,
    reducedMotion,
    ...CONFIG.quality[tier],
  };
}
