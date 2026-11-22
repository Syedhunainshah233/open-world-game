import { createPerson, walkAnim, blobShadow } from './models.js';
import { angleDiff, clamp } from './util.js';

export class Player {
  constructor(scene) {
    this.p = createPerson({ shirt: '#1f4e79', pants: '#262626', skin: '#c68b59', hair: '#111111', gun: true });
    this.group = this.p.group;
    this.group.add(blobShadow(0.55, 0.55));
    this.pos = this.group.position;
    scene.add(this.group);
    this.heading = 0;
    this.speed = 0;
    this.phase = 0;
    this.car = null;
    this.health = 100;
    this.lastHurt = -99;
    this.time = 0;
  }

  get x() {
    return this.car ? this.car.pos.x : this.pos.x;
  }

  get z() {
    return this.car ? this.car.pos.z : this.pos.z;
  }

  update(dt, move, world) {
    this.time += dt;
    if (!this.car) {
      const mag = Math.min(1, Math.hypot(move.x, move.z));
      const sp = mag < 0.08 ? 0 : mag > 0.85 ? 7.5 : 4.5 * mag + 1;
      this.speed = sp;
      if (sp > 0) {
        const nx = move.x / mag;
        const nz = move.z / mag;
        this.pos.x += nx * sp * dt;
        this.pos.z += nz * sp * dt;
        const target = Math.atan2(nx, nz);
        const d = angleDiff(this.heading, target);
        this.heading += clamp(d, -12 * dt, 12 * dt);
      }
      world.collide(this.pos, 0.45);
      this.group.rotation.y = this.heading;
      this.phase += dt * sp * 1.9;
      walkAnim(this.p, this.phase, Math.min(1, sp / 4));
    }
    if (this.time - this.lastHurt > 5 && this.health < 100) this.health = Math.min(100, this.health + 5 * dt);
  }

  hurt(n) {
    this.health = Math.max(0, this.health - n);
    this.lastHurt = this.time;
  }
}
