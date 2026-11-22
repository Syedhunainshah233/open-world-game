import * as THREE from 'three';
import { N, BLOCK, ROAD, P, HALF, SIDE, SAND_Z, SEA_Z, BOUNDS, LANE, DIRS, roadAt } from './config.js';
import { mulberry32, clamp } from './util.js';

const TALL_COLORS = ['#9fb4c7', '#c9c3b5', '#8aa0b3', '#d6cfc2', '#b7a99a', '#7f95a8', '#c4b49c', '#a3a8b0'];
const SHOP_COLORS = ['#f4b183', '#f7e08a', '#a9d18e', '#9dc3e6', '#f8cbad', '#e2a0c8', '#ffd966', '#c5e0b4'];
const AWNING_COLORS = ['#c0504d', '#2e75b6', '#70ad47', '#7030a0', '#ed7d31', '#1f7a6d'];
const HOUSE_COLORS = ['#f2e6d0', '#f4d6b8', '#e8d9c5', '#d9e4ea', '#f1e2a4', '#e9c9c0', '#dfe8cf'];
const ROOF_COLORS = ['#c0504d', '#9e3b38', '#5b7fa6', '#8064a2', '#7a5230', '#4f6d3a'];
const TREE_COLORS = ['#4caf50', '#3e8e41', '#5aa64a', '#2f7d32', '#6abf4b'];

function waterTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#2f86c0';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * 128;
    const y = Math.random() * 128;
    g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.18)' : 'rgba(10,60,110,0.25)';
    g.fillRect(x, y, 6 + Math.random() * 10, 1.5);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(60, 22);
  return t;
}

const BOARD_TEXTS = [
  ['KARACHI MAFIA', '#ffc61a', '#1a0b33'],
  ['BURNS ROAD NIHARI', '#ffffff', '#b3261e'],
  ['CHAI DHABA', '#1a0f00', '#ffc61a'],
  ['BIRYANI HOUSE', '#ffffff', '#1f7a3a'],
  ['CLIFTON MALL', '#ffffff', '#1565c0'],
  ['PAAN SHOP', '#ffffff', '#6a1b9a'],
];

function boardTexture([text, fg, bg]) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, 256, 96);
  g.strokeStyle = fg;
  g.lineWidth = 6;
  g.strokeRect(6, 6, 244, 84);
  g.fillStyle = fg;
  g.font = 'bold 30px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 128, 50, 230);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function makeSky() {
  const geo = new THREE.SphereGeometry(900, 24, 12);
  const top = new THREE.Color('#3f86d6');
  const mid = new THREE.Color('#9fd2f2');
  const bottom = new THREE.Color('#e9f4fb');
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const h = pos.getY(i) / 900;
    if (h > 0.08) c.copy(mid).lerp(top, Math.min(1, (h - 0.08) / 0.6));
    else c.copy(bottom).lerp(mid, Math.max(0, (h + 0.05) / 0.13));
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const sky = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -1;
  const sun = new THREE.Mesh(new THREE.CircleGeometry(30, 24), new THREE.MeshBasicMaterial({ color: '#fff6d8', fog: false, depthWrite: false }));
  sun.position.set(380, 420, 260);
  sun.lookAt(0, 0, 0);
  sky.add(sun);
  return sky;
}

function windowTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 64, 128);
  g.fillStyle = '#5f7590';
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 8; row++) {
      g.fillRect(6 + col * 14, 8 + row * 14.5, 9, 9);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Unit box with its base on y = 0. The roof and floor faces sample a plain wall pixel.
function unitBox(roofUV) {
  const g = new THREE.BoxGeometry(1, 1, 1);
  g.translate(0, 0.5, 0);
  if (roofUV) {
    const uv = g.attributes.uv;
    for (let i = 8; i < 16; i++) uv.setXY(i, 0.02, 0.02);
    uv.needsUpdate = true;
  }
  return g;
}

function instanced(geo, mat, items, apply, cast = true, receive = true) {
  if (!items.length) return new THREE.Group();
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const col = new THREE.Color();
  items.forEach((it, i) => {
    apply(it, pos, scl);
    m.compose(pos, q, scl);
    mesh.setMatrixAt(i, m);
    if (it.color) mesh.setColorAt(i, col.set(it.color));
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  mesh.computeBoundingSphere();
  return mesh;
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.rng = mulberry32(20261122);
    this.blocks = [];
    this.grid = [];
    for (let i = 0; i < N * N; i++) this.grid.push([]);
    this.solids = [];
    this.build();
    this.buildMinimap();
  }

  blockIndex(v) {
    return clamp(Math.floor((v + HALF) / P), 0, N - 1);
  }

  addSolid(minX, maxX, minZ, maxZ, h) {
    const s = { minX, maxX, minZ, maxZ, h };
    const bi = this.blockIndex((minX + maxX) / 2);
    const bj = this.blockIndex((minZ + maxZ) / 2);
    this.grid[bj * N + bi].push(s);
    this.solids.push(s);
  }

  build() {
    const rng = this.rng;
    const r = (a, b) => a + rng() * (b - a);
    const pickR = (arr) => arr[Math.floor(rng() * arr.length)];
    const scene = this.scene;

    // Ground layers
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), new THREE.MeshLambertMaterial({ color: '#6f9250' }));
    grass.rotation.x = -Math.PI / 2;
    grass.position.y = -0.06;
    scene.add(grass);

    const cityW = HALF * 2 + 28;
    const asphalt = new THREE.Mesh(new THREE.PlaneGeometry(cityW, SAND_Z + HALF + 14), new THREE.MeshLambertMaterial({ color: '#4a4b50' }));
    asphalt.rotation.x = -Math.PI / 2;
    asphalt.position.set(0, 0, (SAND_Z - HALF - 14) / 2);
    asphalt.receiveShadow = true;
    scene.add(asphalt);

    const sand = new THREE.Mesh(new THREE.PlaneGeometry(cityW + 400, SEA_Z - SAND_Z), new THREE.MeshLambertMaterial({ color: '#e3d2a2' }));
    sand.rotation.x = -Math.PI / 2;
    sand.position.set(0, 0.01, (SAND_Z + SEA_Z) / 2);
    sand.receiveShadow = true;
    scene.add(sand);

    this.seaTex = waterTexture();
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(2400, 900), new THREE.MeshLambertMaterial({ color: '#ffffff', map: this.seaTex }));
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(0, 0.0, SEA_Z + 450);
    scene.add(sea);
    this.sea = sea;

    // Lane dashes
    const dashes = [];
    for (let k = 0; k <= N; k++) {
      const c = roadAt(k);
      for (let s = 0; s < N; s++) {
        const a = roadAt(s) + ROAD / 2 + 2;
        const b = roadAt(s + 1) - ROAD / 2 - 2;
        for (let t = a; t + 3 <= b; t += 6.5) {
          dashes.push({ x: c, z: t + 1.5, w: 0.25, d: 3 });
          dashes.push({ x: t + 1.5, z: c, w: 3, d: 0.25 });
        }
      }
    }
    const dashGeo = new THREE.PlaneGeometry(1, 1);
    dashGeo.rotateX(-Math.PI / 2);
    // Zebra crossings at every intersection
    for (let a = 0; a <= N; a++) {
      for (let b = 0; b <= N; b++) {
        const cx = roadAt(a);
        const cz = roadAt(b);
        for (let k = -2; k <= 2; k++) {
          const o = k * 2.4;
          for (const sgn of [-1, 1]) {
            dashes.push({ x: cx + o, z: cz + sgn * (ROAD / 2 + 1.8), w: 1.2, d: 3 });
            dashes.push({ x: cx + sgn * (ROAD / 2 + 1.8), z: cz + o, w: 3, d: 1.2 });
          }
        }
      }
    }
    scene.add(instanced(dashGeo, new THREE.MeshLambertMaterial({ color: '#ecece4' }), dashes, (it, p, s) => {
      p.set(it.x, 0.02, it.z);
      s.set(it.w, 1, it.d);
    }, false, true));

    const slabs = [];
    const lots = [];
    const tall = [];
    const plain = [];
    const roofs = [];
    const trees = [];
    const domes = [];
    const tanks = [];
    const acs = [];
    const boards = [];

    const tree = (x, z, s = 1) => {
      trees.push({ x, z, s, color: pickR(TREE_COLORS) });
      this.addSolid(x - 0.4, x + 0.4, z - 0.4, z + 0.4, 6);
    };

    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const x0 = roadAt(i) + ROAD / 2;
        const x1 = roadAt(i + 1) - ROAD / 2;
        const z0 = roadAt(j) + ROAD / 2;
        const z1 = roadAt(j + 1) - ROAD / 2;
        const cx = (x0 + x1) / 2;
        const cz = (z0 + z1) / 2;
        const d = Math.hypot(i - 3.5, j - 3.5);
        let type;
        if (i === 3 && j === 4) type = 'monument';
        else if (j === N - 1) type = 'villa';
        else if (d < 1.6) type = 'downtown';
        else if (d < 2.6) type = rng() < 0.5 ? 'shops' : 'downtown';
        else if ((i === 1 && j === 1) || (i === 6 && j === 2)) type = 'park';
        else type = rng() < 0.38 ? 'shops' : 'houses';

        const block = { i, j, x0, x1, z0, z1, cx, cz, type };
        this.blocks.push(block);
        slabs.push({ x: cx, z: cz });
        const green = type === 'houses' || type === 'park' || type === 'monument' || type === 'villa';
        lots.push({ x: cx, z: cz, color: green ? (type === 'park' || type === 'monument' ? '#64a346' : '#7fb069') : '#8d8a85' });

        const ix0 = x0 + SIDE;
        const iz0 = z0 + SIDE;
        const inner = BLOCK - SIDE * 2; // 48

        if (type === 'downtown') {
          const L = inner / 2;
          for (let a = 0; a < 2; a++) {
            for (let b = 0; b < 2; b++) {
              const w = L - r(2, 5);
              const dd = L - r(2, 5);
              const h = r(16, 52) * (d < 1 ? 1.15 : 1);
              const x = ix0 + L * (a + 0.5);
              const z = iz0 + L * (b + 0.5);
              tall.push({ x, z, w, d: dd, h, color: pickR(TALL_COLORS) });
              tanks.push({ x: x + w * 0.25, y: 0.25 + h, z: z - dd * 0.2 });
              acs.push({ x: x - w * 0.25, y: 0.25 + h, z: z + dd * 0.2 });
              if (rng() < 0.18) boards.push({ x, y: 0.25 + h, z, rot: rng() < 0.5 ? 0 : Math.PI / 2 });
              this.addSolid(x - w / 2, x + w / 2, z - dd / 2, z + dd / 2, h);
            }
          }
        } else if (type === 'shops') {
          const Lx = inner / 3;
          for (let a = 0; a < 3; a++) {
            for (let b = 0; b < 2; b++) {
              const w = Lx - 2.5;
              const dd = 13;
              const h = r(6, 11);
              const x = ix0 + Lx * (a + 0.5);
              const front = b === 0 ? -1 : 1; // shop front faces the road
              const z = b === 0 ? iz0 + dd / 2 + 1 : iz0 + inner - dd / 2 - 1;
              plain.push({ x, y: 0.25, z, w, h, d: dd, color: pickR(SHOP_COLORS) });
              tanks.push({ x: x + w * 0.25, y: 0.25 + h, z });
              plain.push({ x, y: 3.1, z: z + front * (dd / 2 + 1), w: w - 0.6, h: 0.3, d: 2, color: pickR(AWNING_COLORS) });
              this.addSolid(x - w / 2, x + w / 2, z - dd / 2, z + dd / 2, h);
            }
          }
          tree(cx - 12, cz, 0.9);
          tree(cx + 12, cz, 0.9);
        } else if (type === 'houses') {
          const L = inner / 3;
          for (let a = 0; a < 3; a++) {
            for (let b = 0; b < 3; b++) {
              const x = ix0 + L * (a + 0.5);
              const z = iz0 + L * (b + 0.5);
              if (a === 1 && b === 1) {
                tree(x, z, 1.2);
                continue;
              }
              const w = r(9, 11.5);
              const h = r(4.5, 7);
              plain.push({ x, y: 0.25, z, w, h, d: w, color: pickR(HOUSE_COLORS) });
              if (rng() < 0.55) {
                roofs.push({ x, y: 0.25 + h, z, r: w * 0.76, h: 3, color: pickR(ROOF_COLORS) });
              } else {
                // flat Karachi-style roof with a parapet and a black water tank
                plain.push({ x, y: 0.25 + h, z, w: w + 0.3, h: 0.6, d: w + 0.3, color: '#d8d2c4' });
                tanks.push({ x: x + w * 0.2, y: 0.85 + h, z: z + w * 0.2 });
              }
              this.addSolid(x - w / 2, x + w / 2, z - w / 2, z + w / 2, h + 3);
              if (rng() < 0.4) tree(x + (rng() < 0.5 ? -1 : 1) * (w / 2 + 1.6), z + (rng() < 0.5 ? -1 : 1) * 4, 0.8);
            }
          }
        } else if (type === 'villa') {
          const L = inner / 2;
          for (let a = 0; a < 2; a++) {
            for (let b = 0; b < 2; b++) {
              const x = ix0 + L * (a + 0.5);
              const z = iz0 + L * (b + 0.5);
              const w = r(14, 17);
              const dd = r(11, 14);
              const h = r(6.5, 8.5);
              plain.push({ x, y: 0.25, z, w, h, d: dd, color: pickR(HOUSE_COLORS) });
              plain.push({ x: x - w * 0.18, y: 0.25 + h, z, w: w * 0.5, h: 3, d: dd * 0.6, color: '#ffffff' });
              this.addSolid(x - w / 2, x + w / 2, z - dd / 2, z + dd / 2, h + 3);
              tree(x + w / 2 + 2.5, z + dd / 2 + 2, 1.1);
            }
          }
        } else if (type === 'park') {
          for (let k = 0; k < 16; k++) tree(r(ix0 + 3, ix0 + inner - 3), r(iz0 + 3, iz0 + inner - 3), r(0.9, 1.4));
        } else if (type === 'monument') {
          plain.push({ x: cx, y: 0.25, z: cz, w: 24, h: 1.6, d: 24, color: '#e6e0d0' });
          plain.push({ x: cx, y: 1.85, z: cz, w: 15, h: 9, d: 15, color: '#f2efe6' });
          plain.push({ x: cx, y: 1.85, z: cz - 7.6, w: 5, h: 7, d: 0.4, color: '#7a6a55' });
          domes.push({ x: cx, y: 10.85, z: cz, r: 6.2 });
          this.addSolid(cx - 12, cx + 12, cz - 12, cz + 12, 16);
          for (const [tx, tz] of [[-19, -19], [19, -19], [-19, 19], [19, 19], [0, -19], [0, 19], [-19, 0], [19, 0]]) tree(cx + tx, cz + tz, 1.1);
        }
      }
    }

    // Street lamps along every road, on the sidewalk edge
    const lamps = [];
    for (let k = 0; k <= N; k++) {
      const c = roadAt(k);
      for (let sgi = 0; sgi < N; sgi++) {
        const mid = (roadAt(sgi) + roadAt(sgi + 1)) / 2;
        for (const off of [-14, 14]) {
          lamps.push({ x: c + ROAD / 2 + 0.6, z: mid + off, rot: -Math.PI / 2 });
          lamps.push({ x: mid + off, z: c - ROAD / 2 - 0.6, rot: 0 });
        }
      }
    }
    const poleGeo = new THREE.CylinderGeometry(0.09, 0.12, 6, 6);
    poleGeo.translate(0, 3, 0);
    scene.add(instanced(poleGeo, new THREE.MeshLambertMaterial({ color: '#4a4f57' }), lamps, (it, p, s) => { p.set(it.x, 0.25, it.z); s.set(1, 1, 1); }, true, false));
    const headGeo = new THREE.BoxGeometry(0.5, 0.18, 1.4);
    headGeo.translate(0, 6, 0.55);
    const headMesh = new THREE.InstancedMesh(headGeo, new THREE.MeshBasicMaterial({ color: '#fff1c4' }), lamps.length);
    const mtx = new THREE.Matrix4();
    lamps.forEach((it, i) => {
      mtx.makeRotationY(it.rot);
      mtx.setPosition(it.x, 0.25, it.z);
      headMesh.setMatrixAt(i, mtx);
    });
    headMesh.instanceMatrix.needsUpdate = true;
    headMesh.computeBoundingSphere();
    scene.add(headMesh);
    for (const l of lamps) this.addSolid(l.x - 0.15, l.x + 0.15, l.z - 0.15, l.z + 0.15, 6);

    // Palm-ish trees along the beach
    for (let x = -HALF; x <= HALF; x += 22) tree(x + r(-4, 4), SAND_Z + r(6, 14), r(1, 1.3));

    const slabGeo = new THREE.BoxGeometry(BLOCK, 0.25, BLOCK);
    slabGeo.translate(0, 0.125, 0);
    scene.add(instanced(slabGeo, new THREE.MeshLambertMaterial({ color: '#b9b5ab' }), slabs, (it, p, s) => { p.set(it.x, 0, it.z); s.set(1, 1, 1); }));

    const lotGeo = new THREE.PlaneGeometry(BLOCK - SIDE * 2, BLOCK - SIDE * 2);
    lotGeo.rotateX(-Math.PI / 2);
    scene.add(instanced(lotGeo, new THREE.MeshLambertMaterial({ color: '#ffffff' }), lots, (it, p, s) => { p.set(it.x, 0.26, it.z); s.set(1, 1, 1); }));

    scene.add(instanced(unitBox(true), new THREE.MeshLambertMaterial({ map: windowTexture() }), tall, (it, p, s) => { p.set(it.x, 0.25, it.z); s.set(it.w, it.h, it.d); }));
    scene.add(instanced(unitBox(false), new THREE.MeshLambertMaterial({ color: '#ffffff' }), plain, (it, p, s) => { p.set(it.x, it.y, it.z); s.set(it.w, it.h, it.d); }));

    const roofGeo = new THREE.ConeGeometry(1, 1, 4);
    roofGeo.rotateY(Math.PI / 4);
    roofGeo.translate(0, 0.5, 0);
    scene.add(instanced(roofGeo, new THREE.MeshLambertMaterial({ color: '#ffffff' }), roofs, (it, p, s) => { p.set(it.x, it.y, it.z); s.set(it.r, it.h, it.r); }));

    const tankGeo = new THREE.CylinderGeometry(0.9, 0.9, 1.6, 10);
    tankGeo.translate(0, 0.8, 0);
    scene.add(instanced(tankGeo, new THREE.MeshLambertMaterial({ color: '#2a2a2a' }), tanks, (it, p, s) => { p.set(it.x, it.y, it.z); s.set(1, 1, 1); }));
    const acGeo = new THREE.BoxGeometry(1.6, 1, 1.2);
    acGeo.translate(0, 0.5, 0);
    scene.add(instanced(acGeo, new THREE.MeshLambertMaterial({ color: '#c9c9c9' }), acs, (it, p, s) => { p.set(it.x, it.y, it.z); s.set(1, 1, 1); }));
    this.addBillboards(boards);

    const domeGeo = new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    scene.add(instanced(domeGeo, new THREE.MeshLambertMaterial({ color: '#f7f5ee' }), domes, (it, p, s) => { p.set(it.x, it.y, it.z); s.set(it.r, it.r * 0.9, it.r); }));

    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.32, 1, 5);
    trunkGeo.translate(0, 0.5, 0);
    scene.add(instanced(trunkGeo, new THREE.MeshLambertMaterial({ color: '#7a4a2a' }), trees.map((t) => ({ ...t, color: null })), (it, p, s) => { p.set(it.x, 0.25, it.z); s.set(it.s, 2.4 * it.s, it.s); }));
    const leafGeo = new THREE.IcosahedronGeometry(1, 0);
    scene.add(instanced(leafGeo, new THREE.MeshLambertMaterial({ color: '#ffffff' }), trees, (it, p, s) => { p.set(it.x, 0.25 + 3.2 * it.s, it.z); s.set(1.7 * it.s, 1.9 * it.s, 1.7 * it.s); }));
  }

  addBillboards(boards) {
    const mats = BOARD_TEXTS.map((t) => new THREE.MeshLambertMaterial({ map: boardTexture(t) }));
    const frame = new THREE.MeshLambertMaterial({ color: '#3a3a3a' });
    const boardGeo = new THREE.BoxGeometry(9, 3.4, 0.25);
    boardGeo.translate(0, 4.6, 0);
    const legGeo = new THREE.BoxGeometry(0.25, 3, 0.25);
    legGeo.translate(0, 1.5, 0);
    boards.forEach((b, i) => {
      const g = new THREE.Group();
      const face = new THREE.Mesh(boardGeo, [frame, frame, frame, frame, mats[i % mats.length], mats[(i + 1) % mats.length]]);
      face.castShadow = true;
      g.add(face);
      for (const x of [-3, 3]) {
        const l = new THREE.Mesh(legGeo, frame);
        l.position.x = x;
        g.add(l);
      }
      g.position.set(b.x, b.y, b.z);
      g.rotation.y = b.rot;
      this.scene.add(g);
    });
  }

  update(dt) {
    if (this.seaTex) this.seaTex.offset.x = (this.seaTex.offset.x + dt * 0.01) % 1;
  }

  // Push a circle (obj.x, obj.z, radius) out of solids and keep it inside the world. Returns true on contact.
  collide(obj, rad) {
    let hit = false;
    const bi = this.blockIndex(obj.x);
    const bj = this.blockIndex(obj.z);
    for (let dj = -1; dj <= 1; dj++) {
      const j = bj + dj;
      if (j < 0 || j >= N) continue;
      for (let di = -1; di <= 1; di++) {
        const i = bi + di;
        if (i < 0 || i >= N) continue;
        const list = this.grid[j * N + i];
        for (let k = 0; k < list.length; k++) {
          const b = list[k];
          const cx = clamp(obj.x, b.minX, b.maxX);
          const cz = clamp(obj.z, b.minZ, b.maxZ);
          const dx = obj.x - cx;
          const dz = obj.z - cz;
          const d2 = dx * dx + dz * dz;
          if (d2 >= rad * rad) continue;
          hit = true;
          if (d2 > 1e-8) {
            const d = Math.sqrt(d2);
            obj.x += (dx / d) * (rad - d);
            obj.z += (dz / d) * (rad - d);
          } else {
            const l = obj.x - b.minX;
            const rr = b.maxX - obj.x;
            const t = obj.z - b.minZ;
            const bt = b.maxZ - obj.z;
            const m = Math.min(l, rr, t, bt);
            if (m === l) obj.x = b.minX - rad;
            else if (m === rr) obj.x = b.maxX + rad;
            else if (m === t) obj.z = b.minZ - rad;
            else obj.z = b.maxZ + rad;
          }
        }
      }
    }
    if (obj.x < BOUNDS.minX) { obj.x = BOUNDS.minX; hit = true; }
    if (obj.x > BOUNDS.maxX) { obj.x = BOUNDS.maxX; hit = true; }
    if (obj.z < BOUNDS.minZ) { obj.z = BOUNDS.minZ; hit = true; }
    if (obj.z > BOUNDS.maxZ) { obj.z = BOUNDS.maxZ; hit = true; }
    return hit;
  }

  // Fraction (0..1) of the segment target->camera that is free of tall solids.
  cameraClip(tx, tz, cx, cz) {
    let best = 1;
    const dx = cx - tx;
    const dz = cz - tz;
    const bi = this.blockIndex(tx);
    const bj = this.blockIndex(tz);
    for (let j = Math.max(0, bj - 1); j <= Math.min(N - 1, bj + 1); j++) {
      for (let i = Math.max(0, bi - 1); i <= Math.min(N - 1, bi + 1); i++) {
        for (const b of this.grid[j * N + i]) {
          if (b.h < 3) continue;
          let t0 = 0;
          let t1 = 1;
          let ok = true;
          for (const [p, d, mn, mx] of [[tx, dx, b.minX, b.maxX], [tz, dz, b.minZ, b.maxZ]]) {
            if (Math.abs(d) < 1e-6) {
              if (p < mn || p > mx) { ok = false; break; }
            } else {
              let a = (mn - p) / d;
              let c = (mx - p) / d;
              if (a > c) [a, c] = [c, a];
              t0 = Math.max(t0, a);
              t1 = Math.min(t1, c);
              if (t0 > t1) { ok = false; break; }
            }
          }
          if (ok && t0 < best) best = t0;
        }
      }
    }
    return best;
  }

  groundY(x, z) {
    const b = this.blocks[this.blockIndex(z) * N + this.blockIndex(x)];
    return x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 ? 0.25 : 0;
  }

  inter(i, j) {
    return { x: roadAt(i), z: roadAt(j) };
  }

  nearestInter(x, z) {
    return {
      i: clamp(Math.round((x + HALF) / P), 0, N),
      j: clamp(Math.round((z + HALF) / P), 0, N),
    };
  }

  validDirs(i, j) {
    const out = [];
    for (let d = 0; d < 4; d++) {
      const ni = i + DIRS[d][0];
      const nj = j + DIRS[d][1];
      if (ni >= 0 && ni <= N && nj >= 0 && nj <= N) out.push(d);
    }
    return out;
  }

  // A point in the left lane of the nearest road, with a heading along the road.
  roadSpot(x, z) {
    const ri = clamp(Math.round((x + HALF) / P), 0, N);
    const rj = clamp(Math.round((z + HALF) / P), 0, N);
    const vx = roadAt(ri);
    const hz = roadAt(rj);
    const lim = (v) => clamp(v, -HALF, HALF);
    if (Math.abs(x - vx) < Math.abs(z - hz)) {
      // vertical road, drive +z on its left side (x + LANE)
      return { x: vx + LANE, z: lim(z), heading: 0 };
    }
    return { x: lim(x), z: hz - LANE, heading: Math.PI / 2 };
  }

  sidewalkPoint(rnd = Math.random) {
    const b = this.blocks[Math.floor(rnd() * this.blocks.length)];
    const side = Math.floor(rnd() * 4);
    const t = 0.15 + rnd() * 0.7;
    const inset = 2;
    if (side === 0) return { x: b.x0 + (b.x1 - b.x0) * t, z: b.z0 + inset, block: b };
    if (side === 1) return { x: b.x1 - inset, z: b.z0 + (b.z1 - b.z0) * t, block: b };
    if (side === 2) return { x: b.x0 + (b.x1 - b.x0) * t, z: b.z1 - inset, block: b };
    return { x: b.x0 + inset, z: b.z0 + (b.z1 - b.z0) * t, block: b };
  }

  sidewalkPointNear(x, z, minD, maxD) {
    let best = null;
    for (let k = 0; k < 60; k++) {
      const p = this.sidewalkPoint();
      const d = Math.hypot(p.x - x, p.z - z);
      if (d >= minD && d <= maxD) return p;
      if (!best || Math.abs(d - (minD + maxD) / 2) < Math.abs(best.d - (minD + maxD) / 2)) best = { ...p, d };
    }
    return best;
  }

  buildMinimap() {
    const S = 2; // px per metre / 2
    const W = Math.ceil((HALF * 2 + 40) / S);
    const H = Math.ceil((SEA_Z + 30 + HALF + 20) / S);
    this.mapOrigin = { x: -HALF - 20, z: -HALF - 20, s: S };
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    const X = (x) => (x - this.mapOrigin.x) / S;
    const Z = (z) => (z - this.mapOrigin.z) / S;
    g.fillStyle = '#5d7d43';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#3d3e42';
    g.fillRect(X(-HALF - 14), Z(-HALF - 14), (HALF * 2 + 28) / S, (SAND_Z + HALF + 14) / S);
    g.fillStyle = '#d8c48f';
    g.fillRect(0, Z(SAND_Z), W, (SEA_Z - SAND_Z) / S);
    g.fillStyle = '#2f7fb5';
    g.fillRect(0, Z(SEA_Z), W, H);
    for (const b of this.blocks) {
      g.fillStyle = b.type === 'park' || b.type === 'monument' ? '#5f9a43' : b.type === 'houses' || b.type === 'villa' ? '#83a86a' : '#8f8c86';
      g.fillRect(X(b.x0), Z(b.z0), BLOCK / S, BLOCK / S);
    }
    g.fillStyle = '#5a554f';
    for (const s of this.solids) {
      if (s.maxX - s.minX < 2) continue;
      g.fillRect(X(s.minX), Z(s.minZ), (s.maxX - s.minX) / S, (s.maxZ - s.minZ) / S);
    }
    this.minimapImage = c;
  }
}
