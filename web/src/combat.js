import * as THREE from 'three';
import { GUNS } from './config.js';
import { angleDiff } from './util.js';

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

  // Player fires the selected gun. Auto-aims at the best enemy in front of the camera.
  fire() {
    const g = this.game;
    const pl = g.player;
    if (pl.car || pl.dead || this.cool > 0) return;
    const gun = GUNS[g.save.gun] || GUNS.pistol;
    this.cool = gun.rate;
    const camYaw = g.camYaw;
    let best = null;
    let bestScore = Infinity;
    for (const e of g.enemies) {
      if (!e.alive) continue;
      const dx = e.pos.x - pl.pos.x;
      const dz = e.pos.z - pl.pos.z;
      const d = Math.hypot(dx, dz);
      if (d > gun.range) continue;
      const a = Math.abs(angleDiff(camYaw, Math.atan2(dx, dz)));
      const a2 = Math.abs(angleDiff(pl.heading, Math.atan2(dx, dz)));
      const ang = Math.min(a, a2);
      if (ang > 1.0) continue;
      const score = d + ang * 25;
      if (score < bestScore) {
        bestScore = score;
        best = e;
      }
    }
    let aim = pl.heading;
    if (best) aim = Math.atan2(best.pos.x - pl.pos.x, best.pos.z - pl.pos.z);
    else if (Math.abs(angleDiff(pl.heading, camYaw)) < 2.2) aim = camYaw;
    pl.heading = aim;
    pl.group.rotation.y = aim;

    const mx = pl.pos.x + Math.sin(aim) * 0.6 + Math.cos(aim) * 0.37;
    const mz = pl.pos.z + Math.cos(aim) * 0.6 - Math.sin(aim) * 0.37;
    const my = pl.pos.y + 0.95;
    this.flash.position.set(mx, my, mz);
    this.flash.visible = true;
    this.flashLife = 0.05;
    g.audio.shot(g.save.gun);

    for (let k = 0; k < gun.pellets; k++) {
      const spread = gun.pellets > 1 ? (k - (gun.pellets - 1) / 2) * 0.06 : 0;
      if (best && Math.random() < gun.acc) {
        this.tracer(mx, my, mz, best.pos.x, best.pos.y + 1.2 + spread * 4, best.pos.z, false);
        best.damage(gun.dmg);
      } else {
        const a = aim + spread + (Math.random() - 0.5) * 0.08;
        this.tracer(mx, my, mz, mx + Math.sin(a) * gun.range, my, mz + Math.cos(a) * gun.range, false);
      }
    }
    // Gunfire scares people nearby
    for (const p of g.peds) {
      if (Math.hypot(p.pos.x - pl.pos.x, p.pos.z - pl.pos.z) < 30) p.flee();
    }
  }

  enemyShoot(e, d) {
    const g = this.game;
    const pl = g.player;
    const a = e.heading;
    const mx = e.pos.x + Math.sin(a) * 0.6 + Math.cos(a) * 0.37;
    const mz = e.pos.z + Math.cos(a) * 0.6 - Math.sin(a) * 0.37;
    const my = e.pos.y + 0.95;
    const hit = Math.random() < (d < 15 ? 0.42 : 0.28);
    const tx = pl.x + (hit ? 0 : (Math.random() - 0.5) * 3);
    const tz = pl.z + (hit ? 0 : (Math.random() - 0.5) * 3);
    this.tracer(mx, my, mz, tx, 1.2, tz, true);
    g.audio.shot('pistol', true);
    if (hit) g.damagePlayer(pl.car ? 4 : 8);
  }
}
