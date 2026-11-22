import { createPerson, walkAnim, randomCitizen, gangsterLook, blobShadow } from './models.js';
import { pick, rand, angleDiff, clamp } from './util.js';

export class Ped {
  constructor(game, block) {
    this.game = game;
    this.p = createPerson(randomCitizen(), { shadow: false });
    this.group = this.p.group;
    this.group.add(blobShadow(0.45, 0.45));
    this.pos = this.group.position;
    game.scene.add(this.group);
    this.setBlock(block);
    this.base = rand(1.1, 1.7);
    this.state = 'walk';
    this.t = 0;
    this.phase = Math.random() * 6;
    this.talkCd = rand(2, 10);
    this.heading = 0;
    this.hp = 30;
  }

  get alive() {
    return this.state !== 'dead';
  }

  // Shot by the player. Civilians fall down and are later replaced by a new person elsewhere.
  damage(n) {
    if (this.state === 'dead') return;
    this.hp -= n;
    if (this.hp > 0) {
      this.flee();
      return;
    }
    this.state = 'dead';
    this.t = 7;
    this.game.audio.hit();
  }

  reset(b) {
    this.state = 'walk';
    this.hp = 30;
    this.p.inner.rotation.x = 0;
    this.p.inner.position.y = 0;
    this.group.visible = true;
    this.setBlock(b);
  }

  setBlock(b) {
    const s = 2;
    this.corners = [
      { x: b.x0 + s, z: b.z0 + s },
      { x: b.x1 - s, z: b.z0 + s },
      { x: b.x1 - s, z: b.z1 - s },
      { x: b.x0 + s, z: b.z1 - s },
    ];
    this.k = Math.floor(Math.random() * 4);
    this.sign = Math.random() < 0.5 ? 1 : -1;
    const a = this.corners[this.k];
    const c = this.corners[this.next()];
    const f = Math.random();
    this.pos.set(a.x + (c.x - a.x) * f, 0.25, a.z + (c.z - a.z) * f);
  }

  next() {
    return (this.k + (this.sign > 0 ? 1 : 3)) % 4;
  }

  knock() {
    if (this.state === 'down' || this.state === 'dead') return;
    this.state = 'down';
    this.t = 3.5;
    this.p.inner.rotation.x = -Math.PI / 2;
    this.p.inner.position.y = 0.2;
    this.game.audio.hit();
  }

  flee() {
    if (this.state === 'down' || this.state === 'dead') return;
    if (this.state !== 'flee') this.sign = Math.random() < 0.5 ? 1 : -1;
    this.state = 'flee';
    this.t = 4;
  }

  talkTo(px, pz) {
    if (this.state !== 'walk') return false;
    this.state = 'talk';
    this.t = 3;
    this.heading = Math.atan2(px - this.pos.x, pz - this.pos.z);
    this.group.rotation.y = this.heading;
    walkAnim(this.p, 0, 0);
    return true;
  }

  update(dt) {
    if (this.talkCd > 0) this.talkCd -= dt;
    if (this.state === 'dead') {
      this.t -= dt;
      this.p.inner.rotation.x = Math.max(-Math.PI / 2, this.p.inner.rotation.x - dt * 5);
      this.p.inner.position.y = 0.18 * Math.min(1, -this.p.inner.rotation.x / (Math.PI / 2));
      walkAnim(this.p, 0, 0);
      if (this.t <= 0) this.game.respawnPed(this);
      return;
    }
    if (this.state === 'down') {
      this.t -= dt;
      if (this.t <= 0) {
        this.state = 'walk';
        this.p.inner.rotation.x = 0;
        this.p.inner.position.y = 0;
      }
      return;
    }
    if (this.state === 'talk') {
      this.t -= dt;
      if (this.t <= 0) this.state = 'walk';
      return;
    }
    let sp = this.base;
    if (this.state === 'flee') {
      sp = 4.2;
      this.t -= dt;
      if (this.t <= 0) this.state = 'walk';
    }
    const c = this.corners[this.next()];
    const dx = c.x - this.pos.x;
    const dz = c.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.3) {
      this.k = this.next();
      if (Math.random() < 0.08) this.sign *= -1;
    } else {
      const step = Math.min(d, sp * dt);
      this.pos.x += (dx / d) * step;
      this.pos.z += (dz / d) * step;
      const want = Math.atan2(dx, dz);
      this.heading += clamp(angleDiff(this.heading, want), -8 * dt, 8 * dt);
      this.group.rotation.y = this.heading;
    }
    this.phase += dt * sp * 2.2;
    walkAnim(this.p, this.phase, Math.min(1, sp / 2.5));
  }
}

export class Enemy {
  // stats: { hp, acc, dmg, rate, boss }
  constructor(game, x, z, stats = {}) {
    this.game = game;
    this.boss = !!stats.boss;
    this.scale = this.boss ? 1.2 : 1;
    this.acc = stats.acc || 0.3;
    this.dmg = stats.dmg || 8;
    this.rate = stats.rate || 1.5;
    const look = gangsterLook(this.boss);
    look.gun = stats.gun || (this.boss ? 'rifle' : 'pistol');
    this.p = createPerson(look, { scale: this.scale });
    this.idle = !!stats.idle;
    this.strafe = Math.random() < 0.5 ? 1 : -1;
    this.strafeT = rand(1, 3);
    this.p.aim = 1;
    this.group = this.p.group;
    this.pos = this.group.position;
    this.pos.set(x, 0.25, z);
    game.scene.add(this.group);
    this.health = stats.hp || 60;
    this.maxHealth = this.health;
    this.alive = true;
    this.deadT = 0;
    this.shootT = rand(1, 2.2);
    this.phase = 0;
    this.heading = 0;
    this.flash = 0;
  }

  alert() {
    this.idle = false;
  }

  damage(n) {
    if (!this.alive) return;
    this.alert();
    this.health -= n;
    this.flash = 0.12;
    this.p.inner.position.x = 0.08;
    if (this.health <= 0) {
      this.alive = false;
      this.deadT = 2.4;
      this.game.onEnemyDown(this);
    }
  }

  update(dt) {
    const g = this.game;
    if (this.flash > 0) {
      this.flash -= dt;
      if (this.flash <= 0) this.p.inner.position.x = 0;
    }
    if (!this.alive) {
      this.deadT -= dt;
      this.p.inner.rotation.x = Math.max(-Math.PI / 2, this.p.inner.rotation.x - dt * 5);
      this.p.inner.position.y = 0.18 * Math.min(1, -this.p.inner.rotation.x / (Math.PI / 2));
      if (this.deadT <= 0) this.remove();
      return;
    }
    if (this.game.player.dead || this.idle) {
      walkAnim(this.p, 0, 0);
      return;
    }
    const px = g.player.x;
    const pz = g.player.z;
    const dx = px - this.pos.x;
    const dz = pz - this.pos.z;
    const d = Math.hypot(dx, dz);
    this.heading = Math.atan2(dx, dz);
    this.group.rotation.y = this.heading;
    let sp = 0;
    this.strafeT -= dt;
    if (this.strafeT <= 0) {
      this.strafeT = rand(1.2, 3);
      this.strafe = -this.strafe;
    }
    if (d < 90) {
      // close in to about 14 m, then side-step left and right while shooting
      let mx = 0;
      let mz = 0;
      if (d > 15) {
        mx += dx / d;
        mz += dz / d;
      } else if (d < 8) {
        mx -= dx / d;
        mz -= dz / d;
      }
      mx += (dz / d) * this.strafe * 0.7;
      mz += (-dx / d) * this.strafe * 0.7;
      const m = Math.hypot(mx, mz);
      if (m > 0.01) {
        sp = d > 15 ? 3.8 : 2.4;
        this.pos.x += (mx / m) * sp * dt;
        this.pos.z += (mz / m) * sp * dt;
        if (g.world.collide(this.pos, 0.45)) this.strafe = -this.strafe;
        this.pos.y = g.world.groundY(this.pos.x, this.pos.z);
      }
    }
    this.phase += dt * sp * 2;
    walkAnim(this.p, this.phase, sp > 0 ? 1 : 0);
    if (d < 40 && !g.player.dead) {
      this.shootT -= dt;
      if (this.shootT <= 0) {
        this.shootT = rand(this.rate * 0.75, this.rate * 1.25);
        g.combat.enemyShoot(this, d);
      }
    }
  }

  remove() {
    this.game.scene.remove(this.group);
    this.gone = true;
  }
}
