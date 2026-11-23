import * as THREE from 'three';
import { box, merge, paint } from './util.js';

const shadowGeo = new THREE.CircleGeometry(1, 16);
shadowGeo.rotateX(-Math.PI / 2);
const shadowMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.28, depthWrite: false });
export function blobShadow(sx, sz) {
  const m = new THREE.Mesh(shadowGeo, shadowMat);
  m.scale.set(sx, 1, sz);
  m.position.y = 0.04;
  m.renderOrder = 1;
  return m;
}

export const vcMat = new THREE.MeshLambertMaterial({ vertexColors: true });

function cyl(rt, rb, h, seg, color, x, y, z, rotZ = 0) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  if (rotZ) g.rotateZ(rotZ);
  g.translate(x, y, z);
  return paint(g, color);
}

function shadowed(mesh) {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

// ---------------- vehicles ----------------
const CAR_DIMS = {
  small: { W: 1.7, L: 3.8, H: 0.75, cabH: 0.68, cabL: 1.9 },
  sedan: { W: 1.9, L: 4.5, H: 0.8, cabH: 0.72, cabL: 2.3 },
  sports: { W: 2.0, L: 4.4, H: 0.6, cabH: 0.52, cabL: 1.8 },
  rickshaw: { W: 1.4, L: 2.9, H: 0.9, cabH: 0.9, cabL: 1.9 },
  bus: { W: 2.5, L: 9.5, H: 2.6, cabH: 0, cabL: 0 },
};
const carCache = new Map();

function wheel(x, z, r, w) {
  return cyl(r, r, w, 10, '#1b1b1b', x, r, z, Math.PI / 2);
}

function carGeometry(type, color) {
  const key = type + color;
  if (carCache.has(key)) return carCache.get(key);
  const d = CAR_DIMS[type] || CAR_DIMS.sedan;
  let parts;
  if (type === 'rickshaw') {
    parts = [
      box(1.3, 0.55, 2.6, '#1f7a3a', 0, 0.62, -0.05),
      box(1.36, 0.08, 2.0, '#f2c200', 0, 0.92, -0.3),
      box(1.4, 0.95, 0.08, '#111111', 0, 1.4, -1.3),
      box(1.4, 0.08, 2.1, '#111111', 0, 1.88, -0.35),
      box(0.08, 0.95, 0.08, '#111111', 0.66, 1.4, 0.6),
      box(0.08, 0.95, 0.08, '#111111', -0.66, 1.4, 0.6),
      box(1.2, 0.7, 0.06, '#9fc4d8', 0, 1.3, 0.62),
      box(0.3, 0.16, 0.06, '#fff3b0', 0, 0.75, 1.27),
      box(1.0, 0.3, 0.6, '#2d2d2d', 0, 0.95, -0.85),
      wheel(0, 1.05, 0.3, 0.2),
      wheel(0.62, -0.9, 0.3, 0.2),
      wheel(-0.62, -0.9, 0.3, 0.2),
    ];
  } else if (type === 'bus') {
    const stripes = ['#e6194b', '#3cb44b', '#ffe119', '#4363d8', '#f58231', '#911eb4'];
    parts = [box(d.W, d.H, d.L, color, 0, 0.45 + d.H / 2, 0)];
    stripes.forEach((c, i) => parts.push(box(d.W + 0.04, 0.12, d.L * 0.98, c, 0, 0.7 + i * 0.14, 0)));
    parts.push(box(d.W + 0.05, 0.7, d.L * 0.8, '#22303d', 0, 2.25, -0.3));
    parts.push(box(d.W * 0.9, 0.9, 0.06, '#22303d', 0, 2.2, d.L / 2 + 0.01));
    parts.push(box(d.W + 0.2, 0.35, d.L * 0.9, '#d9342b', 0, 3.2, 0));
    parts.push(box(0.4, 0.2, 0.06, '#fff3b0', 0.8, 1.1, d.L / 2 + 0.02));
    parts.push(box(0.4, 0.2, 0.06, '#fff3b0', -0.8, 1.1, d.L / 2 + 0.02));
    for (const sx of [-1, 1]) for (const z of [-3.2, 3.0]) parts.push(wheel(sx * (d.W / 2 - 0.1), z, 0.5, 0.35));
  } else {
    const base = 0.35;
    parts = [
      box(d.W, d.H, d.L, color, 0, base + d.H / 2, 0),
      box(d.W * 0.86, d.cabH, d.cabL, '#22303d', 0, base + d.H + d.cabH / 2, -d.L * 0.06),
      box(d.W * 0.9, 0.08, d.cabL * 0.92, color, 0, base + d.H + d.cabH + 0.04, -d.L * 0.06),
      box(d.W * 1.02, 0.22, 0.24, '#2d2d2d', 0, base + 0.12, d.L / 2),
      box(d.W * 1.02, 0.22, 0.24, '#2d2d2d', 0, base + 0.12, -d.L / 2),
      box(0.36, 0.18, 0.06, '#fff3b0', d.W * 0.32, base + d.H * 0.62, d.L / 2 + 0.02),
      box(0.36, 0.18, 0.06, '#fff3b0', -d.W * 0.32, base + d.H * 0.62, d.L / 2 + 0.02),
      box(0.36, 0.16, 0.06, '#c0392b', d.W * 0.32, base + d.H * 0.62, -d.L / 2 - 0.02),
      box(0.36, 0.16, 0.06, '#c0392b', -d.W * 0.32, base + d.H * 0.62, -d.L / 2 - 0.02),
      box(d.W * 0.5, 0.06, 0.04, '#bbbbbb', 0, base + d.H * 0.35, d.L / 2 + 0.13),
    ];
    if (type === 'sports') parts.push(box(d.W * 0.9, 0.06, 0.35, '#111111', 0, base + d.H + 0.25, -d.L / 2 + 0.2));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(wheel(sx * (d.W / 2 - 0.08), sz * d.L * 0.31, 0.38, 0.3));
  }
  const g = merge(parts);
  carCache.set(key, g);
  return g;
}

export function carDims(type) {
  return CAR_DIMS[type] || CAR_DIMS.sedan;
}

export function createCarMesh(type, color) {
  const d = carDims(type);
  const group = new THREE.Group();
  group.add(shadowed(new THREE.Mesh(carGeometry(type, color), vcMat)));
  return { group, length: d.L, width: d.W };
}

// ---------------- people ----------------
// A look: { outfit: 'tshirt'|'shirt'|'kameez'|'jacket'|'suit'|'dupatta', shirt, pants, skin, hair, jacket, vest, tie, scarf,
//           beard, shades, cap: 'topi'|'pakol'|'bandana'|'cap'|null, longHair, gun }
const bodyCache = new Map();
const legCache = new Map();
const armCache = new Map();

function bodyGeometry(o) {
  const key = JSON.stringify(o);
  if (bodyCache.has(key)) return bodyCache.get(key);
  const top = o.jacket || o.shirt;
  const p = [];
  // hips + torso
  p.push(box(0.5, 0.14, 0.28, o.pants, 0, 0.9, 0));
  p.push(box(0.54, 0.6, 0.3, o.shirt, 0, 1.24, 0));
  p.push(box(0.6, 0.12, 0.32, top, 0, 1.5, 0)); // shoulders
  if (o.outfit === 'kameez' || o.outfit === 'dupatta') {
    p.push(box(0.58, 0.45, 0.34, o.shirt, 0, 0.78, 0)); // long kameez
  }
  if (o.outfit === 'jacket' || o.outfit === 'suit') {
    p.push(box(0.2, 0.64, 0.34, o.jacket, 0.18, 1.2, 0));
    p.push(box(0.2, 0.64, 0.34, o.jacket, -0.18, 1.2, 0));
    p.push(box(0.56, 0.64, 0.06, o.jacket, 0, 1.2, -0.15));
  }
  if (o.outfit === 'suit' && o.tie) p.push(box(0.08, 0.42, 0.02, o.tie, 0, 1.28, 0.165));
  if (o.vest) {
    p.push(box(0.2, 0.56, 0.33, o.vest, 0.17, 1.22, 0));
    p.push(box(0.2, 0.56, 0.33, o.vest, -0.17, 1.22, 0));
    p.push(box(0.56, 0.56, 0.05, o.vest, 0, 1.22, -0.15));
  }
  if (o.outfit === 'dupatta' && o.scarf) {
    p.push(box(0.62, 0.1, 0.36, o.scarf, 0, 1.52, 0));
    p.push(box(0.12, 0.7, 0.05, o.scarf, 0.2, 1.15, 0.17));
  }
  // neck + head
  p.push(box(0.14, 0.1, 0.14, o.skin, 0, 1.6, 0));
  p.push(box(0.32, 0.34, 0.32, o.skin, 0, 1.8, 0));
  p.push(box(0.06, 0.08, 0.04, o.skin, 0, 1.78, 0.17)); // nose
  if (o.shades) p.push(box(0.3, 0.07, 0.03, '#0d0d0d', 0, 1.85, 0.165));
  else {
    p.push(box(0.07, 0.05, 0.02, '#1b1b1b', 0.075, 1.85, 0.163));
    p.push(box(0.07, 0.05, 0.02, '#1b1b1b', -0.075, 1.85, 0.163));
  }
  if (o.beard) p.push(box(0.3, 0.12, 0.06, o.hair, 0, 1.68, 0.15));
  // hair / headwear
  if (o.cap === 'topi') p.push(cyl(0.17, 0.17, 0.12, 10, '#f5f5f5', 0, 2.02, 0));
  else if (o.cap === 'pakol') p.push(cyl(0.21, 0.19, 0.12, 10, '#8a6a4a', 0, 2.02, 0));
  else if (o.cap === 'bandana') {
    p.push(box(0.34, 0.1, 0.34, '#b3001b', 0, 1.99, 0));
    p.push(box(0.33, 0.14, 0.04, '#b3001b', 0, 1.7, 0.16));
  } else if (o.cap === 'cap') {
    p.push(box(0.34, 0.1, 0.34, o.capColor || '#1f3864', 0, 2.0, 0));
    p.push(box(0.3, 0.03, 0.18, o.capColor || '#1f3864', 0, 1.96, 0.23));
  } else p.push(box(0.34, 0.1, 0.34, o.hair, 0, 2.0, 0));
  if (o.longHair) p.push(box(0.34, 0.42, 0.08, o.hair, 0, 1.76, -0.17));
  const g = merge(p);
  bodyCache.set(key, g);
  return g;
}

function legGeometry(pants) {
  if (legCache.has(pants)) return legCache.get(pants);
  const g = merge([box(0.2, 0.8, 0.24, pants, 0, -0.4, 0), box(0.22, 0.1, 0.32, '#1e1e1e', 0, -0.85, 0.04)]);
  legCache.set(pants, g);
  return g;
}

// gun: null | 'pistol' | 'rifle' | 'shotgun' | 'sniper' | true (= pistol). The gun points along -y (down the arm).
function armGeometry(sleeve, skin, gun) {
  if (gun === true) gun = 'pistol';
  const key = sleeve + skin + (gun || '');
  if (armCache.has(key)) return armCache.get(key);
  const p = [box(0.14, 0.5, 0.16, sleeve, 0, -0.25, 0), box(0.13, 0.13, 0.15, skin, 0, -0.56, 0)];
  if (gun) {
    const L = gun === 'rifle' ? 0.9 : gun === 'sniper' ? 1.15 : gun === 'shotgun' ? 0.8 : gun === 'uzi' ? 0.5 : gun === 'deagle' ? 0.46 : 0.4;
    p.push(box(0.09, L, 0.12, gun === 'deagle' ? '#d4af37' : '#1c1c1c', 0, -0.58 - L / 2, 0.04));
    if (gun === 'uzi') p.push(box(0.07, 0.08, 0.26, '#2a2a2a', 0, -0.78, 0.14));
    p.push(box(0.08, 0.1, 0.2, '#2a2a2a', 0, -0.6, -0.05));
    if (gun === 'rifle') p.push(box(0.08, 0.14, 0.22, '#3b2a1a', 0, -0.9, -0.1), box(0.07, 0.3, 0.1, '#5a3a1e', 0, -0.4, 0.04));
    if (gun === 'sniper') p.push(box(0.07, 0.34, 0.08, '#0b0b0b', 0, -0.85, 0.14), box(0.08, 0.3, 0.12, '#4b5320', 0, -0.4, 0.04));
    if (gun === 'shotgun') p.push(box(0.1, 0.34, 0.12, '#5a3a1e', 0, -0.95, 0.06));
  }
  const g = merge(p);
  armCache.set(key, g);
  return g;
}

export function setGun(p, gun) {
  p.armR.geometry = armGeometry(p.sleeve, p.skin, gun);
}

export function createPerson(o, opts = {}) {
  const group = new THREE.Group();
  const inner = new THREE.Group();
  group.add(inner);
  const cast = opts.shadow !== false;
  const mk = (geo) => {
    const m = new THREE.Mesh(geo, vcMat);
    m.castShadow = cast;
    return m;
  };
  inner.add(mk(bodyGeometry(o)));
  const legL = mk(legGeometry(o.pants));
  const legR = mk(legGeometry(o.pants));
  legL.position.set(0.12, 0.9, 0);
  legR.position.set(-0.12, 0.9, 0);
  const sleeve = o.jacket || o.shirt;
  const armL = mk(armGeometry(sleeve, o.skin, false));
  const armR = mk(armGeometry(sleeve, o.skin, o.gun || null));
  armL.position.set(0.36, 1.48, 0);
  armR.position.set(-0.36, 1.48, 0);
  inner.add(legL, legR, armL, armR);
  if (opts.scale) inner.scale.setScalar(opts.scale);
  return { group, inner, legL, legR, armL, armR, aim: 0, pitch: 0, sleeve, skin: o.skin };
}

// Walk cycle. When p.aim is set the gun arm points forward (tilted by p.pitch, positive = down)
// and the other arm supports it.
export function walkAnim(p, phase, amount) {
  const a = Math.sin(phase) * 0.7 * amount;
  p.legL.rotation.x = a;
  p.legR.rotation.x = -a;
  if (p.aim > 0) {
    const ax = -Math.PI / 2 + (p.pitch || 0);
    p.armR.rotation.x = ax;
    p.armL.rotation.x = ax + 0.25;
    p.armL.rotation.z = 0.6;
  } else {
    p.armR.rotation.x = a * 0.8;
    p.armL.rotation.x = -a * 0.8;
    p.armL.rotation.z = 0;
  }
}

// Where the gun muzzle is in world space for a person at (x, y, z) facing heading.
export function muzzle(pos, heading, scale = 1) {
  const lx = -0.36 * scale;
  const lz = 1.05 * scale;
  return {
    x: pos.x + lx * Math.cos(heading) + lz * Math.sin(heading),
    y: pos.y + 1.45 * scale,
    z: pos.z - lx * Math.sin(heading) + lz * Math.cos(heading),
  };
}

export const SKINS = ['#c68b59', '#e0ac69', '#8d5524', '#d9a066', '#b5794b', '#f1c27d'];
export const HAIRS = ['#1b1b1b', '#2b1d14', '#3a2a1a', '#111111', '#6b6b6b'];
const SHIRTS = ['#2e75b6', '#c55a11', '#70ad47', '#7030a0', '#e6e6e6', '#ffc000', '#1f7a6d', '#c0504d', '#5b9bd5', '#a5a5a5', '#f4b183', '#2f2f2f'];
const KAMEEZ = ['#ece6d4', '#d9d2bf', '#8aa3b8', '#6b7a55', '#c9b18a', '#f2f2f2', '#5a6b8a', '#9c7b5a'];
const WOMEN = ['#c2185b', '#7b1fa2', '#00897b', '#f57c00', '#1565c0', '#ad1457', '#558b2f'];
const PANTS = ['#404040', '#2f5597', '#3b2f2f', '#595959', '#1f3864', '#4b4b4b'];
const pk = (a) => a[Math.floor(Math.random() * a.length)];

// Random everyday Karachi citizen.
export function randomCitizen() {
  const skin = pk(SKINS);
  const r = Math.random();
  if (r < 0.32) {
    const c = pk(KAMEEZ);
    return { outfit: 'kameez', shirt: c, pants: c, skin, hair: pk(HAIRS), beard: Math.random() < 0.5, cap: Math.random() < 0.25 ? 'topi' : null, vest: Math.random() < 0.25 ? '#2b2b2b' : null };
  }
  if (r < 0.5) {
    const c = pk(WOMEN);
    return { outfit: 'dupatta', shirt: c, pants: c, scarf: pk(['#ffffff', '#ffd54f', '#f8bbd0', '#b2dfdb', '#222222']), skin, hair: '#1b1b1b', longHair: true };
  }
  if (r < 0.75) return { outfit: 'tshirt', shirt: pk(SHIRTS), pants: pk(PANTS), skin, hair: pk(HAIRS), cap: Math.random() < 0.2 ? 'cap' : null, capColor: pk(SHIRTS) };
  if (r < 0.9) return { outfit: 'shirt', shirt: pk(['#ffffff', '#cfe2f3', '#f2f2f2', '#d9ead3']), pants: pk(PANTS), skin, hair: pk(HAIRS), beard: Math.random() < 0.3 };
  return { outfit: 'jacket', shirt: pk(SHIRTS), jacket: pk(['#3b3b3b', '#5a3420', '#1f3864']), pants: pk(PANTS), skin, hair: pk(HAIRS) };
}

export function gangsterLook(boss) {
  if (boss) return { outfit: 'suit', shirt: '#111111', jacket: '#8b1e1e', pants: '#1b1b1b', tie: '#ffc61a', skin: pk(SKINS), hair: '#111111', shades: true, beard: true, gun: true };
  return { outfit: pk(['jacket', 'tshirt']), shirt: pk(['#1f1f1f', '#3b1f1f', '#26303b']), jacket: '#1b1b1b', pants: '#2b2b2b', skin: pk(SKINS), hair: '#111111', cap: 'bandana', shades: Math.random() < 0.5, gun: true };
}
