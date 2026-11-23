const KEY = 'km_save_v1';

const DEFAULTS = {
  coins: 200,
  diamonds: 0,
  guns: ['pistol'],
  gun: 'pistol',
  cars: ['mehran'],
  car: 'mehran',
  missions: 0,
  story: 0,
  xp: 0,
  chars: ['bhai'],
  char: 'bhai',
  sens: 1,
  sound: true,
  user: null,
};

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    const d = JSON.parse(raw);
    const s = { ...DEFAULTS, ...d };
    if (!Array.isArray(s.guns) || !s.guns.length) s.guns = ['pistol'];
    if (!Array.isArray(s.cars) || !s.cars.length) s.cars = ['mehran'];
    if (!s.guns.includes(s.gun)) s.gun = s.guns[0];
    if (!s.cars.includes(s.car)) s.car = s.cars[0];
    if (!Array.isArray(s.chars) || !s.chars.length) s.chars = ['bhai'];
    if (!s.chars.includes(s.char)) s.char = s.chars[0];
    s.story = Math.max(0, Math.floor(Number(s.story) || 0));
    s.xp = Math.max(0, Math.floor(Number(s.xp) || 0));
    s.sens = Math.min(2, Math.max(0.4, Number(s.sens) || 1));
    delete s.gfx;
    s.coins = Math.max(0, Math.floor(Number(s.coins) || 0));
    s.diamonds = Math.max(0, Math.floor(Number(s.diamonds) || 0));
    return s;
  } catch (e) {
    return { ...DEFAULTS };
  }
}

export const save = load();

export function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch (e) {
    /* storage full or disabled: keep playing */
  }
}
