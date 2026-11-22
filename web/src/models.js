import * as THREE from 'three';
import { box, merge, paint } from './util.js';

export const vcMat = new THREE.MeshLambertMaterial({ vertexColors: true });
const shadowGeo = new THREE.CircleGeometry(1, 14);
shadowGeo.rotateX(-Math.PI / 2);
const shadowMat = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.28, depthWrite: false });

export function blobShadow(sx, sz) {
  const m = new THREE.Mesh(shadowGeo, shadowMat);
  m.scale.set(sx, 1, sz);
  m.position.y = 0.04;
  m.renderOrder = 1;
  return m;
}

const CAR_DIMS = {
  small: { W: 1.7, L: 3.8, H: 0.75, cabH: 0.68, cabL: 1.9 },
  sedan: { W: 1.9, L: 4.5, H: 0.8, cabH: 0.72, cabL: 2.3 },
  sports: { W: 2.0, L: 4.4, H: 0.6, cabH: 0.52, cabL: 1.8 },
};
const carCache = new Map();

function carGeometry(type, color) {
  const key = type + color;
  if (carCache.has(key)) return carCache.get(key);
  const d = CAR_DIMS[type] || CAR_DIMS.sedan;
  const base = 0.35;
  const parts = [
    box(d.W, d.H, d.L, color, 0, base + d.H / 2, 0),
    box(d.W * 0.86, d.cabH, d.cabL, '#22303d', 0, base + d.H + d.cabH / 2, -d.L * 0.06),
    box(d.W * 0.9, 0.08, d.cabL * 0.92, color, 0, base + d.H + d.cabH + 0.04, -d.L * 0.06),
    box(d.W * 1.02, 0.22, 0.24, '#2d2d2d', 0, base + 0.12, d.L / 2),
    box(d.W * 1.02, 0.22, 0.24, '#2d2d2d', 0, base + 0.12, -d.L / 2),
    box(0.36, 0.18, 0.06, '#fff3b0', d.W * 0.32, base + d.H * 0.62, d.L / 2 + 0.02),
    box(0.36, 0.18, 0.06, '#fff3b0', -d.W * 0.32, base + d.H * 0.62, d.L / 2 + 0.02),
    box(0.36, 0.16, 0.06, '#c0392b', d.W * 0.32, base + d.H * 0.62, -d.L / 2 - 0.02),
    box(0.36, 0.16, 0.06, '#c0392b', -d.W * 0.32, base + d.H * 0.62, -d.L / 2 - 0.02),
  ];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const w = new THREE.CylinderGeometry(0.38, 0.38, 0.3, 8);
      w.rotateZ(Math.PI / 2);
      w.translate(sx * (d.W / 2 - 0.08), 0.38, sz * d.L * 0.31);
      parts.push(paint(w, '#1b1b1b'));
    }
  }
  const g = merge(parts);
  carCache.set(key, g);
  return g;
}

export function createCarMesh(type, color) {
  const d = CAR_DIMS[type] || CAR_DIMS.sedan;
  const group = new THREE.Group();
  group.add(new THREE.Mesh(carGeometry(type, color), vcMat));
  group.add(blobShadow(d.W * 0.75, d.L * 0.6));
  return { group, length: d.L, width: d.W };
}

const bodyCache = new Map();
const legCache = new Map();

function bodyGeometry(o) {
  const key = [o.shirt, o.skin, o.hair, o.gun ? 1 : 0, o.pants].join('|');
  if (bodyCache.has(key)) return bodyCache.get(key);
  const parts = [
    box(0.56, 0.12, 0.3, o.pants, 0, 0.86, 0),
    box(0.56, 0.62, 0.32, o.shirt, 0, 1.23, 0),
    box(0.34, 0.36, 0.34, o.skin, 0, 1.73, 0),
    box(0.36, 0.12, 0.36, o.hair, 0, 1.93, 0),
    box(0.1, 0.06, 0.02, '#1b1b1b', 0.08, 1.76, 0.175),
    box(0.1, 0.06, 0.02, '#1b1b1b', -0.08, 1.76, 0.175),
    box(0.15, 0.6, 0.18, o.shirt, 0.37, 1.22, 0),
    box(0.15, 0.6, 0.18, o.shirt, -0.37, 1.22, 0),
    box(0.15, 0.12, 0.18, o.skin, 0.37, 0.86, 0),
    box(0.15, 0.12, 0.18, o.skin, -0.37, 0.86, 0),
  ];
  if (o.gun) parts.push(box(0.1, 0.13, 0.46, '#202020', 0.37, 0.92, 0.22));
  const g = merge(parts);
  bodyCache.set(key, g);
  return g;
}

function legGeometry(pants) {
  if (legCache.has(pants)) return legCache.get(pants);
  const g = merge([box(0.22, 0.78, 0.26, pants, 0, -0.39, 0), box(0.24, 0.1, 0.32, '#222222', 0, -0.82, 0.03)]);
  legCache.set(pants, g);
  return g;
}

export function createPerson(o) {
  const group = new THREE.Group();
  const inner = new THREE.Group();
  group.add(inner);
  inner.add(new THREE.Mesh(bodyGeometry(o), vcMat));
  const legL = new THREE.Mesh(legGeometry(o.pants), vcMat);
  const legR = new THREE.Mesh(legGeometry(o.pants), vcMat);
  legL.position.set(0.13, 0.86, 0);
  legR.position.set(-0.13, 0.86, 0);
  inner.add(legL, legR);
  return { group, inner, legL, legR };
}

export const SKINS = ['#c68b59', '#e0ac69', '#8d5524', '#d9a066', '#b5794b', '#f1c27d'];
export const HAIRS = ['#1b1b1b', '#2b1d14', '#3a2a1a', '#111111', '#6b6b6b'];
export const SHIRTS = ['#2e75b6', '#c55a11', '#70ad47', '#7030a0', '#e6e6e6', '#ffc000', '#1f7a6d', '#c0504d', '#5b9bd5', '#a5a5a5', '#f4b183'];
export const PANTS = ['#404040', '#2f5597', '#3b2f2f', '#595959', '#e7e6e6', '#1f3864'];

export function walkAnim(p, phase, amount) {
  const a = Math.sin(phase) * 0.7 * amount;
  p.legL.rotation.x = a;
  p.legR.rotation.x = -a;
}
