import { createCarMesh } from './models.js';
import { DIRS, LANE, roadAt, N } from './config.js';
import { angleDiff, clamp } from './util.js';

const dirAngle = (d) => Math.atan2(DIRS[d][0], DIRS[d][1]);

export class Car {
  constructor(game, type, color, stats) {
    this.game = game;
    const m = createCarMesh(type, color);
    this.group = m.group;
    this.length = m.length;
    this.width = m.width;
    this.radius = m.length * 0.46;
    this.pos = this.group.position;
    game.scene.add(this.group);
    this.heading = 0;
    this.speed = 0;
    this.max = stats.max;
    this.accel = stats.acc;
    this.ai = false;
    this.blockedT = 0;
    this.ghostT = 0;
    this.cruise = 10;
    this.thief = false;
    this.owned = false;
    this.lastUsed = 0;
  }

  get fx() {
    return Math.sin(this.heading);
  }

  get fz() {
    return Math.cos(this.heading);
  }

  setAI(i, j, dir) {
    const dirs = this.game.world.validDirs(i, j);
    if (!dirs.includes(dir)) dir = dirs[Math.floor(Math.random() * dirs.length)];
    this.ai = true;
    this.dir = dir;
    this.ti = i + DIRS[dir][0];
    this.tj = j + DIRS[dir][1];
    const [fx, fz] = DIRS[dir];
    this.pos.x = roadAt(i) + fz * LANE;
    this.pos.z = roadAt(j) - fx * LANE;
    this.heading = dirAngle(dir);
    this.speed = 0;
    this.cruise = this.thief ? 17 : 8.5 + Math.random() * 4;
    this.group.rotation.y = this.heading;
  }

  target() {
    const [fx, fz] = DIRS[this.dir];
    return { x: roadAt(this.ti) + fz * LANE, z: roadAt(this.tj) - fx * LANE };
  }

  pickNext() {
    const i = this.ti;
    const j = this.tj;
    let opts = this.game.world.validDirs(i, j).filter((d) => d !== (this.dir + 2) % 4);
    if (!opts.length) opts = [(this.dir + 2) % 4];
    // prefer going straight a bit
    if (!(opts.includes(this.dir) && Math.random() < 0.4)) this.dir = opts[Math.floor(Math.random() * opts.length)];
    this.ti = clamp(i + DIRS[this.dir][0], 0, N);
    this.tj = clamp(j + DIRS[this.dir][1], 0, N);
  }

  updateAI(dt, obstacles) {
    let t = this.target();
    if (Math.hypot(t.x - this.pos.x, t.z - this.pos.z) < 3.5) {
      this.pickNext();
      t = this.target();
    }
    const want = Math.atan2(t.x - this.pos.x, t.z - this.pos.z);
    const ang = angleDiff(this.heading, want);
    let desired = this.cruise;
    if (Math.abs(ang) > 0.35) desired = Math.min(desired, 6);

    let blocked = false;
    if (this.ghostT > 0) this.ghostT -= dt;
    const fx = this.fx;
    const fz = this.fz;
    for (const o of obstacles) {
      if (o.car === this) continue;
      if (this.ghostT > 0 && !o.isPlayer) continue;
      if (this.thief && !o.isPlayer) continue;
      const rx = o.x - this.pos.x;
      const rz = o.z - this.pos.z;
      const ahead = rx * fx + rz * fz;
      if (ahead <= 0 || ahead > 9 + this.speed * 0.4) continue;
      const lat = Math.abs(rx * fz - rz * fx);
      if (lat < 2.4) {
        blocked = true;
        break;
      }
    }
    if (blocked && !this.thief) {
      desired = 0;
      this.blockedT += dt;
      if (this.blockedT > 3.5) {
        this.ghostT = 2.5;
        this.blockedT = 0;
      }
    } else this.blockedT = 0;

    const acc = desired > this.speed ? 6 : 16;
    this.speed += clamp(desired - this.speed, -acc * dt, acc * dt);
    if (this.speed > 0.3) this.heading += clamp(ang, -1.9 * dt, 1.9 * dt);
    this.pos.x += Math.sin(this.heading) * this.speed * dt;
    this.pos.z += Math.cos(this.heading) * this.speed * dt;
    this.group.rotation.y = this.heading;
  }

  updateDrive(dt, input, world) {
    const t = input.throttle;
    const s = input.steer;
    if (t > 0.05) {
      if (this.speed < -0.5) this.speed += 28 * t * dt;
      else this.speed += this.accel * t * dt;
    } else if (t < -0.05) {
      if (this.speed > 0.5) this.speed -= 28 * -t * dt;
      else this.speed -= this.accel * 0.7 * -t * dt;
    } else {
      this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), 5 * dt);
    }
    this.speed = clamp(this.speed, -9, this.max);
    const grip = clamp(Math.abs(this.speed) / 7, 0, 1);
    this.heading -= s * 1.9 * grip * Math.sign(this.speed) * dt;
    this.pos.x += Math.sin(this.heading) * this.speed * dt;
    this.pos.z += Math.cos(this.heading) * this.speed * dt;
    const before = Math.abs(this.speed);
    if (world.collide(this.pos, this.radius * 0.85)) {
      if (before > 6) this.game.onCarCrash(before);
      this.speed *= -0.25;
    }
    this.group.rotation.y = this.heading;
  }

  park() {
    this.ai = false;
    this.speed = 0;
  }
}
