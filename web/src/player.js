import { createPerson, walkAnim, setGun, blobShadow } from './models.js';
import { CHARACTERS } from './config.js';
import { angleDiff, clamp } from './util.js';

export class Player {
  constructor(scene, charId, gun) {
    this.gun = gun || 'pistol';
    this.scene = scene;
    this.heading = 0;
    this.speed = 0;
    this.phase = 0;
    this.car = null;
    this.health = 100;
    this.lastHurt = -99;
    this.lastShot = -99;
    this.time = 0;
    this.setCharacter(charId);
  }

  setCharacter(id) {
    const c = CHARACTERS[id] || CHARACTERS.bhai;
    const old = this.group;
    this.charId = CHARACTERS[id] ? id : 'bhai';
    this.p = createPerson({ ...c.look, gun: this.gun });
    this.group = this.p.group;
    this.group.add(blobShadow(0.5, 0.5));
    if (old) {
      this.group.position.copy(old.position);
      this.group.rotation.y = old.rotation.y;
      this.group.visible = old.visible;
      this.scene.remove(old);
    }
    this.pos = this.group.position;
    this.scene.add(this.group);
  }

  get x() {
    return this.car ? this.car.pos.x : this.pos.x;
  }

  get z() {
    return this.car ? this.car.pos.z : this.pos.z;
  }

  update(dt, move, world) {
    this.time += dt;
    if (!this.car && !this.dead) {
      const mag = Math.min(1, Math.hypot(move.x, move.z));
      const sp = mag < 0.08 ? 0 : mag > 0.85 ? 7.5 : 4.5 * mag + 1;
      this.speed = sp;
      if (sp > 0) {
        const nx = move.x / mag;
        const nz = move.z / mag;
        this.pos.x += nx * sp * dt;
        this.pos.z += nz * sp * dt;
        if (!this.lockHeading) {
          const target = Math.atan2(nx, nz);
          this.heading += clamp(angleDiff(this.heading, target), -12 * dt, 12 * dt);
        }
      }
      world.collide(this.pos, 0.45);
      this.group.rotation.y = this.heading;
      this.phase += dt * sp * 1.9;
      this.p.aim = this.time - this.lastShot < 1.2 || this.lockHeading ? 1 : 0;
      walkAnim(this.p, this.phase, Math.min(1, sp / 4));
    }
    if (this.time - this.lastHurt > 5 && this.health < 100) this.health = Math.min(100, this.health + 5 * dt);
  }

  setGun(gun) {
    this.gun = gun;
    setGun(this.p, gun);
  }

  hurt(n) {
    this.health = Math.max(0, this.health - n);
    this.lastHurt = this.time;
  }
}
