import * as THREE from 'three';
import { GUNS } from './config.js';
import { angleDiff } from './util.js';
import { muzzle } from './models.js';

const tracerMat = new THREE.LineBasicMaterial({ color: '#ffe066', transparent: true, opacity: 0.9 });
const enemyTracerMat = new THREE.LineBasicMaterial({ color: '#ff7a4d', transparent: true, opacity: 0.9 });
const flashGeo = new THREE.SphereGeometry(0.18, 6, 4);
const flashMat = new THREE.MeshBasicMaterial({ color: '#fff2a8' });

export class Combat {
  constructor(game) {
    this.game = game;
    this.cool = 0;
    this.tracers = [];
    for (let i = 0; i < 12; i++) {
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

  // True if no building blocks the straight line between two points.
  clear(ax, az, bx, bz) {
    return this.game.world.cameraClip(ax, az, bx, bz) >= 0.999;
  }

  targets() {
    const g = this.game;
    const out = [];
    for (const e of g.enemies) if (e.alive) out.push({ o: e, enemy: true });
    for (const p of g.peds) if (p.alive && p.group.visible) out.push({ o: p, enemy: false });
    return out;
  }

  // Normal mode: auto-aim at the best target in front (gunde first, then people).
  pickAuto(gun) {
    const g = this.game;
    const pl = g.player;
    let best = null;
    let bestScore = Infinity;
    for (const t of this.targets()) {
      const dx = t.o.pos.x - pl.pos.x;
      const dz = t.o.pos.z - pl.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > gun.range || d < 0.3) continue;
      const a = Math.atan2(dx, dz);
      const ang = Math.min(Math.abs(angleDiff(g.camYaw, a)), Math.abs(angleDiff(pl.heading, a)));
      if (ang > (t.enemy ? 1.0 : 0.45)) continue;
      if (!this.clear(pl.pos.x, pl.pos.z, t.o.pos.x, t.o.pos.z)) continue;
      const score = d + ang * 25 + (t.enemy ? 0 : 20);
      if (score < bestScore) {
        bestScore = score;
        best = t.o;
      }
    }
    return best;
  }

  // Scope mode: exact straight line from the player along the camera direction.
  pickRay(yaw, range) {
    const g = this.game;
    const pl = g.player;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    let best = null;
    let bestAlong = Infinity;
    for (const t of this.targets()) {
      const rx = t.o.pos.x - pl.pos.x;
      const rz = t.o.pos.z - pl.pos.z;
      const along = rx * fx + rz * fz;
      if (along < 0.3 || along > range) continue;
      const perp = Math.abs(rx * fz - rz * fx);
      if (perp > 0.5) continue;
      if (along < bestAlong && this.clear(pl.pos.x, pl.pos.z, t.o.pos.x, t.o.pos.z)) {
        bestAlong = along;
        best = t.o;
      }
    }
    return best;
  }

  // Player fires the selected gun.
  fire() {
    const g = this.game;
    const pl = g.player;
    if (pl.car || pl.dead || this.cool > 0) return;
    const gun = GUNS[g.save.gun] || GUNS.pistol;
    this.cool = gun.rate;
    const scope = g.scope;
    const range = scope ? gun.range * 1.6 : gun.range;
    let best = scope ? this.pickRay(g.camYaw, range) : this.pickAuto(gun);
    let aim = scope ? g.camYaw : pl.heading;
    if (best && !scope) aim = Math.atan2(best.pos.x - pl.pos.x, best.pos.z - pl.pos.z);
    else if (!scope && Math.abs(angleDiff(pl.heading, g.camYaw)) < 2.2) aim = g.camYaw;
    pl.heading = aim;
    pl.group.rotation.y = aim;
    pl.lastShot = pl.time;
    pl.p.aim = 1;

    const mz0 = muzzle(pl.pos, aim);
    const mx = mz0.x;
    const my = mz0.y;
    const mz = mz0.z;
    this.flash.position.set(mx, my, mz);
    this.flash.visible = true;
    this.flashLife = 0.05;
    g.audio.shot(g.save.gun);

    const acc = scope ? 1 : gun.acc;
    for (let k = 0; k < gun.pellets; k++) {
      const spread = gun.pellets > 1 ? (k - (gun.pellets - 1) / 2) * 0.06 : 0;
      if (best && best.alive && Math.random() < acc) {
        this.tracer(mx, my, mz, best.pos.x, best.pos.y + 1.2 + spread * 4, best.pos.z, false);
        best.damage(gun.dmg);
        g.onHit(!best.alive);
      } else {
        const a = aim + spread + (scope ? 0 : (Math.random() - 0.5) * 0.08);
        let len = range;
        const frac = g.world.cameraClip(mx, mz, mx + Math.sin(a) * range, mz + Math.cos(a) * range);
        if (frac < 1) len = range * frac;
        this.tracer(mx, my, mz, mx + Math.sin(a) * len, my, mz + Math.cos(a) * len, false);
      }
    }
    // Gunfire scares people nearby
    for (const p of g.peds) {
      if (Math.hypot(p.pos.x - pl.pos.x, p.pos.z - pl.pos.z) < 35) p.flee();
    }
  }

  enemyShoot(e, d) {
    const g = this.game;
    const pl = g.player;
    const m = muzzle(e.pos, e.heading, e.scale);
    if (!this.clear(e.pos.x, e.pos.z, pl.x, pl.z)) return;
    const chance = Math.min(0.8, e.acc * (d < 15 ? 1.4 : 1) * (g.scope ? 1.1 : 1));
    const hit = Math.random() < chance;
    const tx = pl.x + (hit ? 0 : (Math.random() - 0.5) * 3);
    const tz = pl.z + (hit ? 0 : (Math.random() - 0.5) * 3);
    this.tracer(m.x, m.y, m.z, tx, 1.2, tz, true);
    g.audio.shot('pistol', true);
    if (hit) g.damagePlayer(pl.car ? e.dmg * 0.5 : e.dmg);
  }
}
