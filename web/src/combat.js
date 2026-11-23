import * as THREE from 'three';
import { GUNS, N } from './config.js';
import { muzzle } from './models.js';

const tracerMat = new THREE.LineBasicMaterial({ color: '#ffe066', transparent: true, opacity: 0.95 });
const enemyTracerMat = new THREE.LineBasicMaterial({ color: '#ff7a4d', transparent: true, opacity: 0.9 });
const flashGeo = new THREE.SphereGeometry(0.16, 6, 4);
const flashMat = new THREE.MeshBasicMaterial({ color: '#fff2a8' });
const RECOIL = { pistol: 0.018, deagle: 0.035, uzi: 0.007, rifle: 0.009, shotgun: 0.045, sniper: 0.07 };

const _o = new THREE.Vector3();
const _d = new THREE.Vector3();
const _v = new THREE.Vector3();

export class Combat {
  constructor(game) {
    this.game = game;
    this.cool = 0;
    this.ammo = {};
    this.reloading = 0;
    this.reloadGun = null;
    this.tracers = [];
    for (let i = 0; i < 16; i++) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      const line = new THREE.Line(geo, tracerMat);
      line.visible = false;
      line.frustumCulled = false;
      game.scene.add(line);
      this.tracers.push({ line, life: 0 });
    }
    this.flash = new THREE.Mesh(flashGeo, flashMat);
    this.flash.visible = false;
    game.scene.add(this.flash);
    this.flashLife = 0;
  }

  ammoOf(gun) {
    if (this.ammo[gun] == null) this.ammo[gun] = GUNS[gun].mag;
    return this.ammo[gun];
  }

  reload() {
    const gun = this.game.save.gun;
    if (this.reloading > 0 || this.ammoOf(gun) >= GUNS[gun].mag || this.game.player.car) return;
    this.reloading = GUNS[gun].reload;
    this.reloadGun = gun;
    this.game.audio.reload();
  }

  cancelReload() {
    this.reloading = 0;
    this.reloadGun = null;
  }

  tracer(ax, ay, az, bx, by, bz, enemy) {
    const t = this.tracers.find((x) => x.life <= 0) || this.tracers[0];
    const a = t.line.geometry.attributes.position;
    a.setXYZ(0, ax, ay, az);
    a.setXYZ(1, bx, by, bz);
    a.needsUpdate = true;
    t.line.material = enemy ? enemyTracerMat : tracerMat;
    t.line.visible = true;
    t.life = 0.07;
  }

  update(dt) {
    if (this.cool > 0) this.cool -= dt;
    if (this.reloading > 0) {
      this.reloading -= dt;
      if (this.reloading <= 0) {
        this.ammo[this.reloadGun] = GUNS[this.reloadGun].mag;
        this.reloadGun = null;
        this.reloading = 0;
      }
    }
    for (const t of this.tracers) {
      if (t.life > 0) {
        t.life -= dt;
        if (t.life <= 0) t.line.visible = false;
      }
    }
    if (this.flashLife > 0) {
      this.flashLife -= dt;
      if (this.flashLife <= 0) this.flash.visible = false;
    }
  }

  targets() {
    const g = this.game;
    const out = [];
    for (const e of g.enemies) if (e.alive) out.push(e);
    for (const p of g.peds) if (p.alive && p.group.visible && p.state !== 'down') out.push(p);
    return out;
  }

  // First person/enemy hit by the ray (people are upright cylinders). Returns { o, t, head } or null.
  rayPeople(o, d, tMin, tMax) {
    let best = null;
    const a = d.x * d.x + d.z * d.z;
    if (a < 1e-6) return null;
    for (const p of this.targets()) {
      const s = p.scale || 1;
      const r = 0.42 * s;
      const ox = o.x - p.pos.x;
      const oz = o.z - p.pos.z;
      const b = 2 * (ox * d.x + oz * d.z);
      const c = ox * ox + oz * oz - r * r;
      const disc = b * b - 4 * a * c;
      if (disc < 0) continue;
      const sq = Math.sqrt(disc);
      const base = p.pos.y;
      const top = base + 2.05 * s;
      for (const t of [(-b - sq) / (2 * a), (-b + sq) / (2 * a)]) {
        if (t < tMin || t > tMax || (best && t >= best.t)) continue;
        const y = o.y + d.y * t;
        if (y < base || y > top) continue;
        best = { o: p, t, head: y > base + 1.62 * s };
        break;
      }
    }
    return best;
  }

  // Distance along the ray to the ground or the first building (Infinity if none within tMax).
  rayWorld(o, d, tMax) {
    let best = Infinity;
    if (d.y < -1e-4) best = -o.y / d.y;
    const w = this.game.world;
    const seen = new Set();
    const steps = Math.ceil(tMax / 30);
    for (let k = 0; k <= steps; k++) {
      const px = o.x + d.x * Math.min(tMax, k * 30);
      const pz = o.z + d.z * Math.min(tMax, k * 30);
      const bi = w.blockIndex(px);
      const bj = w.blockIndex(pz);
      for (let j = Math.max(0, bj - 1); j <= Math.min(N - 1, bj + 1); j++) {
        for (let i = Math.max(0, bi - 1); i <= Math.min(N - 1, bi + 1); i++) {
          const key = j * N + i;
          if (seen.has(key)) continue;
          seen.add(key);
          for (const s of w.grid[key]) {
            let t0 = 0;
            let t1 = tMax;
            let ok = true;
            const axes = [[o.x, d.x, s.minX, s.maxX], [o.y, d.y, 0, s.h + 0.25], [o.z, d.z, s.minZ, s.maxZ]];
            for (const [oo, dd, mn, mx] of axes) {
              if (Math.abs(dd) < 1e-8) {
                if (oo < mn || oo > mx) {
                  ok = false;
                  break;
                }
              } else {
                let a = (mn - oo) / dd;
                let b = (mx - oo) / dd;
                if (a > b) [a, b] = [b, a];
                if (a > t0) t0 = a;
                if (b < t1) t1 = b;
                if (t0 > t1) {
                  ok = false;
                  break;
                }
              }
            }
            if (ok && t0 < best) best = t0;
          }
        }
      }
    }
    return best;
  }

  // Small aim assist: if a target is very close to the crosshair, bend the shot onto its chest.
  assist(o, d, tMin, range, maxAngle) {
    let best = null;
    let bestA = maxAngle;
    for (const p of this.targets()) {
      const cy = p.pos.y + 1.25 * (p.scale || 1);
      _v.set(p.pos.x - o.x, cy - o.y, p.pos.z - o.z);
      const len = _v.length();
      if (len < tMin || len > range) continue;
      _v.divideScalar(len);
      const ang = Math.acos(Math.max(-1, Math.min(1, _v.dot(d))));
      if (ang < bestA && this.rayWorld(o, _v, len) > len) {
        bestA = ang;
        best = _v.clone();
      }
    }
    return best;
  }

  // Player fires the selected gun along the crosshair (centre of the screen).
  fire() {
    const g = this.game;
    const pl = g.player;
    if (pl.car || pl.dead || this.cool > 0 || this.reloading > 0) return;
    const gunId = g.save.gun;
    const gun = GUNS[gunId] || GUNS.pistol;
    if (this.ammoOf(gunId) <= 0) {
      this.reload();
      return;
    }
    this.cool = gun.rate;
    this.ammo[gunId] -= 1;
    const scope = g.scope;

    pl.heading = g.camYaw;
    pl.group.rotation.y = g.camYaw;
    pl.lastShot = pl.time;
    pl.p.aim = 1;
    pl.p.pitch = g.camPitch * 0.8;

    const cam = g.camera;
    cam.updateMatrixWorld();
    _o.copy(cam.position);
    _d.set(0, 0, -1).applyQuaternion(cam.quaternion).normalize();
    // ignore anything between the camera and the player
    const tMin = Math.max(0.2, _v.set(pl.pos.x - _o.x, pl.pos.y + 1.4 - _o.y, pl.pos.z - _o.z).dot(_d) + 0.4);
    const range = gun.range;
    const helped = this.assist(_o, _d, tMin, range, scope ? 0.022 : 0.06);
    if (helped) _d.copy(helped);

    const m = muzzle(pl.pos, pl.heading);
    this.flash.position.set(m.x, m.y, m.z);
    this.flash.visible = !scope;
    this.flashLife = 0.05;
    g.audio.shot(gunId);

    const spread = scope ? gun.spread * 0.12 : gun.spread;
    const dir = new THREE.Vector3();
    for (let k = 0; k < gun.pellets; k++) {
      dir.copy(_d);
      if (k > 0 || !helped) {
        dir.x += (Math.random() - 0.5) * spread * 2;
        dir.y += (Math.random() - 0.5) * spread * 2;
        dir.z += (Math.random() - 0.5) * spread * 2;
        dir.normalize();
      }
      const tw = this.rayWorld(_o, dir, range);
      const hit = this.rayPeople(_o, dir, tMin, Math.min(range, tw));
      if (hit) {
        const x = _o.x + dir.x * hit.t;
        const y = _o.y + dir.y * hit.t;
        const z = _o.z + dir.z * hit.t;
        this.tracer(m.x, m.y, m.z, x, y, z, false);
        const wasAlive = hit.o.alive;
        hit.o.damage(gun.dmg * (hit.head ? 2 : 1));
        g.onHit(wasAlive && !hit.o.alive, hit.head, !!hit.o.maxHealth);
      } else {
        const len = Math.min(range, tw);
        this.tracer(m.x, m.y, m.z, _o.x + dir.x * len, _o.y + dir.y * len, _o.z + dir.z * len, false);
      }
    }
    // recoil kick
    const r = RECOIL[gunId] || 0.015;
    g.camPitch -= r;
    g.camYaw += (Math.random() - 0.5) * r * 0.6;

    for (const p of g.peds) {
      if (Math.hypot(p.pos.x - pl.pos.x, p.pos.z - pl.pos.z) < 35) p.flee();
    }
    for (const e of g.enemies) if (e.idle && Math.hypot(e.pos.x - pl.pos.x, e.pos.z - pl.pos.z) < 30) e.alert();
    if (this.ammo[gunId] <= 0) this.reload();
  }

  enemyShoot(e, d) {
    const g = this.game;
    const pl = g.player;
    const m = muzzle(e.pos, e.heading, e.scale);
    _o.set(m.x, m.y, m.z);
    _d.set(pl.x - m.x, 1.3 - m.y, pl.z - m.z);
    const len = _d.length();
    _d.divideScalar(len);
    if (this.rayWorld(_o, _d, len) < len - 0.5) return; // wall in the way
    const moving = pl.car ? Math.min(1, Math.abs(pl.car.speed) / 20) : Math.min(1, pl.speed / 7);
    const chance = Math.min(0.85, e.acc * (d < 15 ? 1.35 : 1) * (1 - moving * 0.45));
    const hit = Math.random() < chance;
    const tx = pl.x + (hit ? 0 : (Math.random() - 0.5) * 3);
    const tz = pl.z + (hit ? 0 : (Math.random() - 0.5) * 3);
    this.tracer(m.x, m.y, m.z, tx, 1.2, tz, true);
    g.audio.shot('pistol', true);
    if (hit) g.damagePlayer(pl.car ? e.dmg * 0.5 : e.dmg);
  }
}
