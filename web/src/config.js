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

export const GUNS = {
  pistol: { name: 'Pistol', price: 0, dmg: 34, rate: 0.38, range: 34, acc: 0.85, pellets: 1 },
  rifle: { name: 'Rifle', price: 1500, dmg: 24, rate: 0.12, range: 44, acc: 0.8, pellets: 1 },
  shotgun: { name: 'Shotgun', price: 3000, dmg: 30, rate: 0.85, range: 20, acc: 0.9, pellets: 4 },
};
export const GUN_ORDER = ['pistol', 'rifle', 'shotgun'];

export const CARS = {
  mehran: { name: 'Mehran', price: 0, type: 'small', color: '#f2f2f2', max: 24, acc: 11 },
  cultus: { name: 'Cultus', price: 800, type: 'small', color: '#2e75b6', max: 28, acc: 13 },
  corolla: { name: 'Corolla', price: 2000, type: 'sedan', color: '#3a3a3a', max: 33, acc: 15 },
  sports: { name: 'Sports Car', price: 5000, type: 'sports', color: '#d9342b', max: 42, acc: 20 },
};
export const CAR_ORDER = ['mehran', 'cultus', 'corolla', 'sports'];

export const TRAFFIC_COLORS = ['#f2f2f2', '#c0c0c0', '#2e75b6', '#3a3a3a', '#8b1e1e', '#e6b800', '#2f6b3a', '#7a4fa0', '#d0d0d0', '#1d3557'];
export const TRAFFIC_STATS = { max: 26, acc: 12 };

export const REWARDED_COINS = 500;
export const HOSPITAL_FEE = 50;
export const HEALTH_KIT_PRICE = 100;
