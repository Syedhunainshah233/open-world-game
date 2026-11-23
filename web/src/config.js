// City layout: N x N blocks separated by roads. Road centre lines sit at roadAt(i), i = 0..N.
export const N = 8;
export const BLOCK = 56;
export const ROAD = 14;
export const P = BLOCK + ROAD; // distance between road centre lines
export const HALF = (N * P) / 2; // 280
export const LANE = 3.4; // lane offset from road centre (Pakistan drives on the left)
export const SIDE = 4; // sidewalk width inside each block
export const SAND_Z = HALF + ROAD / 2; // beach starts south of the last road
export const SEA_Z = HALF + 44; // water starts here
export const BOUNDS = { minX: -HALF - 14, maxX: HALF + 14, minZ: -HALF - 14, maxZ: SEA_Z - 3 };
export const roadAt = (i) => i * P - HALF;

// 0:+x 1:+z 2:-x 3:-z
export const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];

export function districtAt(x, z) {
  if (z > HALF - P + ROAD / 2) return 'Clifton';
  if (Math.abs(x) < P && Math.abs(z) < P) return 'Saddar';
  if (x < 0 && z < 0) return 'Nazimabad';
  if (x >= 0 && z < 0) return 'Gulshan';
  if (x < 0) return 'Lyari';
  return 'Defence';
}

export const NPC_LINES = [
  'Assalam o Alaikum bhai!',
  'Bhai, aaj garmi bohat hai.',
  'Gari aaram se chalao yaar!',
  'Chai piyoge? Kadak wali?',
  'Saddar ka rasta kidhar hai?',
  'Burns Road ki nihari khaani hai!',
  'Mohalle mein gundon ne tang kiya hua hai.',
  'Karachi ki baat hi alag hai!',
  'Bhai, light phir chali gayi.',
  'Clifton ka beach bohat acha hai.',
  'Kya scene hai boss?',
  'Mera rickshaw kisi ne dekha?',
  'Aaj match hai, jaldi ghar jaana hai.',
  'Ammi ne dahi mangwaya hai.',
  'Oye! Dhyan se chalo!',
];

// fov = camera field of view in scope (smaller = more zoom). spread = random aim error in radians when not scoped.
export const GUNS = {
  pistol: { name: 'Pistol', price: 0, dmg: 34, rate: 0.3, range: 50, spread: 0.03, pellets: 1, mag: 12, reload: 1.2, fov: 42, zoom: '1.5x', auto: false },
  deagle: { name: 'Golden Eagle', price: 10, dmg: 60, rate: 0.5, range: 60, spread: 0.025, pellets: 1, mag: 7, reload: 1.4, fov: 38, zoom: '1.6x', auto: false },
  uzi: { name: 'Uzi', price: 10, dmg: 16, rate: 0.07, range: 40, spread: 0.06, pellets: 1, mag: 32, reload: 1.6, fov: 45, zoom: '1.4x', auto: true },
  rifle: { name: 'AK Rifle', price: 10, dmg: 25, rate: 0.1, range: 80, spread: 0.045, pellets: 1, mag: 30, reload: 1.9, fov: 28, zoom: '2x', auto: true },
  shotgun: { name: 'Shotgun', price: 10, dmg: 20, rate: 0.85, range: 26, spread: 0.1, pellets: 6, mag: 6, reload: 2.3, fov: 50, zoom: '1.2x', auto: false },
  sniper: { name: 'Sniper', price: 10, dmg: 110, rate: 1.1, range: 180, spread: 0.08, pellets: 1, mag: 5, reload: 2.6, fov: 11, zoom: '6x', auto: false },
};
export const GUN_ORDER = ['pistol', 'deagle', 'uzi', 'rifle', 'shotgun', 'sniper'];
// Guns are bought with diamonds. Every rewarded ad gives 1 diamond.
export const DIAMONDS_PER_AD = 1;

export const RANKS = [
  { xp: 0, name: 'Naya Larka' },
  { xp: 150, name: 'Gali ka Shaheen' },
  { xp: 450, name: 'Mohalla Boss' },
  { xp: 900, name: 'Area Don' },
  { xp: 1600, name: 'Shehar ka Sher' },
  { xp: 2600, name: 'Karachi King' },
];
export function rankOf(xp) {
  let i = 0;
  for (let k = 0; k < RANKS.length; k++) if (xp >= RANKS[k].xp) i = k;
  const next = RANKS[i + 1];
  return { level: i + 1, name: RANKS[i].name, progress: next ? (xp - RANKS[i].xp) / (next.xp - RANKS[i].xp) : 1 };
}

export const CARS = {
  mehran: { name: 'Mehran', price: 0, type: 'small', color: '#f2f2f2', max: 24, acc: 11 },
  cultus: { name: 'Cultus', price: 800, type: 'small', color: '#2e75b6', max: 28, acc: 13 },
  corolla: { name: 'Corolla', price: 2000, type: 'sedan', color: '#3a3a3a', max: 33, acc: 15 },
  sports: { name: 'Sports Car', price: 5000, type: 'sports', color: '#d9342b', max: 44, acc: 21 },
};
export const CAR_ORDER = ['mehran', 'cultus', 'corolla', 'sports'];

export const TRAFFIC_COLORS = ['#f2f2f2', '#c0c0c0', '#2e75b6', '#3a3a3a', '#8b1e1e', '#e6b800', '#2f6b3a', '#7a4fa0', '#d0d0d0', '#1d3557'];
export const TRAFFIC_STATS = { max: 26, acc: 12 };

export const REWARDED_COINS = 500;
export const HOSPITAL_FEE = 50;
export const HEALTH_KIT_PRICE = 100;

// ---------- Playable characters ----------
export const CHARACTERS = {
  bhai: { name: 'Bhai Jaan', price: 0, desc: 'Mohalle ka sher', look: { outfit: 'jacket', shirt: '#2e75b6', jacket: '#262a33', pants: '#2b2b2b', skin: '#c68b59', hair: '#111111', beard: true } },
  sultan: { name: 'Sultan', price: 1200, desc: 'Shalwar kameez aur waistcoat', look: { outfit: 'kameez', shirt: '#ece6d4', vest: '#3b2f2f', pants: '#ece6d4', skin: '#b5794b', hair: '#1b1b1b', beard: true, cap: 'topi' } },
  raja: { name: 'Raja', price: 2500, desc: 'Leather jacket, kaala chashma', look: { outfit: 'jacket', shirt: '#c0504d', jacket: '#5a3420', pants: '#1f3864', skin: '#e0ac69', hair: '#2b1d14', shades: true } },
  khan: { name: 'Khan Sahab', price: 4000, desc: 'Peshawari andaaz', look: { outfit: 'kameez', shirt: '#6b7a55', vest: '#1f1f1f', pants: '#6b7a55', skin: '#d9a066', hair: '#111111', beard: true, cap: 'pakol' } },
  don: { name: 'Don', price: 8000, desc: 'Safaid suit, asli boss', look: { outfit: 'suit', shirt: '#ffffff', jacket: '#f2f0ea', pants: '#f2f0ea', tie: '#8b1e1e', skin: '#c68b59', hair: '#111111', shades: true } },
};
export const CHAR_ORDER = ['bhai', 'sultan', 'raja', 'khan', 'don'];

// ---------- Story mode: 25 levels, each harder than the last ----------
export const STORY = [
  ['parcel', 'Pehla Kaam', 'Bhai Jaan barson baad Karachi wapas aaye hain. Chacha Rafiq ka parcel pohncha kar shuruaat karo.'],
  ['taxi', 'Purana Yaar', 'Purane dost Guddu ko jaldi kahin pohnchna hai. Car lo aur usay waqt par chhoro.'],
  ['gang', 'Mohalle Ki Hifazat', 'Gunde dukaan waalon se bhatta le rahe hain. Mohalle ko unse azad karao!'],
  ['race', 'Gali Ka Badshah', 'Lyari ke larkon ne race ka challenge diya hai. Dikha do asli driver kaun hai.'],
  ['chase', 'Chor Ka Peecha', 'Kisi ne Chacha Rafiq ki car chura li! Peecha karo aur chor ko pakro.'],
  ['steal', 'Pehli Chori', 'Gang ki sports car mohalle mein khari hai. Utha kar garage pohnchao, gunde pehra de rahe hain.'],
  ['survive', 'Badla', 'Gang ko pata chal gaya ke tum kaun ho. Unhon ne hamla kar diya hai. Zinda raho!'],
  ['boss', 'Kaala Shera', 'Gang ka pehla boss Kaala Shera apne aadmiyon ke saath chhupa hai. Usay khatam karo.'],
  ['parcel', 'Khufia Parcel', 'Ek khufia parcel police se pehle pohnchana hai. Waqt bohat kam hai.'],
  ['gang', 'Saddar Ki Jung', 'Saddar ki market par gang ne qabza kar liya hai. Wapas lo!'],
  ['race', 'Clifton Race', 'Clifton ki sadkon par tez race. Zyada checkpoints, kam waqt.'],
  ['taxi', 'VIP Sawari', 'Ek VIP mehman ko gang se bacha kar pohnchana hai. Der na ho.'],
  ['chase', 'Bhagta Chor', 'Gang ka aadmi saboot le kar bhaag raha hai. Tez car hai, hoshiyar!'],
  ['survive', 'Raat Ka Hamla', 'Raat ko gang ne phir hamla kiya. Is baar zyada aadmi aur zyada hathiyar.'],
  ['boss', 'Guddu Gaddar', 'Purana yaar Guddu gang se mil gaya! Usay aur uske saathiyon ko sabaq sikhao.'],
  ['steal', 'Corolla Ka Kaam', 'Seth Jabbar ki Corolla mein raaz chhupe hain. Car utha kar garage le jao.'],
  ['gang', 'Defence Mein Gunde', 'Defence mein gang ka adda hai. Sab ko bhagao.'],
  ['race', 'Toofani Race', 'Shehar ki sab se mushkil race. Ek ghalti aur haar.'],
  ['survive', 'Ghera', 'Gang ne chaaron taraf se gher liya hai. Aakhri saans tak laro!'],
  ['boss', 'Seth Jabbar', 'Gang ka paisa Seth Jabbar ke paas hai. Uska khel khatam karo.'],
  ['chase', 'Aakhri Chor', 'Don ka khaas aadmi shehar chhor kar bhaag raha hai. Usay rok lo!'],
  ['gang', 'Lyari Ka Faisla', 'Lyari mein aakhri faisla. Don ke sab se khatarnak aadmi.'],
  ['steal', 'Don Ki Car', 'Don ki apni car churao. Pehra bohat sakht hai.'],
  ['survive', 'Aakhri Hamla', 'Don ki poori fauj aa rahi hai. Bas zinda reh jao.'],
  ['boss', 'Karachi Ka Don', 'Aakhri muqabla. Don ko khatam karo aur Karachi ke asli Bhai bano!'],
];

// Difficulty grows with the story level (0..24) or side-job level.
export function difficulty(level) {
  const l = Math.max(0, Math.min(30, level));
  return {
    enemies: Math.min(9, 3 + Math.floor(l / 3)),
    hp: 60 + l * 6,
    acc: Math.min(0.55, 0.26 + l * 0.012),
    dmg: 7 + l * 0.35,
    rate: Math.max(0.75, 1.7 - l * 0.035),
    timer: Math.max(0.7, 1 - l * 0.012),
    thief: 16 + l * 0.45,
    checkpoints: Math.min(9, 5 + Math.floor(l / 5)),
    survive: 40 + l * 2,
    bossHp: 260 + l * 25,
  };
}
