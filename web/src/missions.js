import * as THREE from 'three';
import { districtAt, DIRS, N, roadAt } from './config.js';
import { Car } from './vehicles.js';
import { Enemy } from './people.js';
import { createPerson, SKINS } from './models.js';
import { pick, rand, dist } from './util.js';

const TYPES = ['parcel', 'taxi', 'race', 'gang', 'chase'];
const BASE_REWARD = { parcel: 150, taxi: 200, race: 250, gang: 300, chase: 300 };

function makeMarker(color) {
  const g = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 2.2, 20, 1, true), ringMat);
  ring.position.y = 1.1;
  const beamMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, depthWrite: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 70, 8, 1, true), beamMat);
  beam.position.y = 35;
  g.add(ring, beam);
  g.visible = false;
  g.userData.mats = [ringMat, beamMat];
  return g;
}

export class Missions {
  constructor(game) {
    this.game = game;
    this.active = null;
    this.offer = null;
    this.offerCd = 3;
    this.lastType = null;
    this.offerMarker = makeMarker('#ffd21f');
    this.goalMarker = makeMarker('#34d27b');
    game.scene.add(this.offerMarker, this.goalMarker);
    this.t = 0;
  }

  describe(type) {
    const lvl = Math.min(20, this.game.save.missions);
    const reward = Math.round((BASE_REWARD[type] * (1 + lvl * 0.1)) / 10) * 10;
    const o = this.offer || { x: 0, z: 0 };
    const area = districtAt(o.x, o.z);
    const texts = {
      parcel: ['Parcel Delivery', 'Chacha Rafiq ka parcel utha kar doosre mohalle ki dukaan tak pohnchao. Waqt kam hai, jaldi karna!'],
      taxi: ['Taxi Service', 'Ek sahib ko jaldi pohnchna hai. Koi car lo, unhe uthao aur waqt par manzil tak chhoro.'],
      race: ['Gali Race', 'Mohalle ke larkon ne challenge kiya hai! Car lo aur 5 checkpoints waqt se pehle paar karo.'],
      gang: ['Gunde Bhagao', 'Dukaan waalon ko gundon ne tang kiya hua hai. Wahan jao aur unhe sabaq sikhao!'],
      chase: ['Chor Pakro', 'Ek chor ne ' + area + ' se car chura li hai! Uska peecha karo aur paas reh kar pakro.'],
    };
    return { type, title: texts[type][0], intro: texts[type][1], reward };
  }

  newOffer() {
    const g = this.game;
    let type = pick(TYPES);
    if (type === this.lastType) type = TYPES[(TYPES.indexOf(type) + 1) % TYPES.length];
    if (g.save.missions === 0) type = 'parcel';
    const p = g.world.sidewalkPointNear(g.player.x, g.player.z, 35, 110);
    this.offer = { type, x: p.x, z: p.z, shown: false };
    this.offerMarker.position.set(p.x, 0.25, p.z);
    this.offerMarker.visible = true;
  }

  clearOffer() {
    this.offer = null;
    this.offerMarker.visible = false;
  }

  // Called by the game when the player accepts the offer dialog.
  start(type) {
    const g = this.game;
    this.clearOffer();
    this.lastType = type;
    const d = this.describe(type);
    this.active = { type, title: d.title, reward: d.reward, stage: 0, timer: null, objective: '', target: null, catch: 0, extras: [] };
    const m = this.active;
    const px = g.player.x;
    const pz = g.player.z;
    if (type === 'parcel') {
      m.a = g.world.sidewalkPointNear(px, pz, 25, 80);
      m.b = g.world.sidewalkPointNear(m.a.x, m.a.z, 120, 240);
      this.goal(m.a, 'Parcel uthao (hara nishan)');
    } else if (type === 'gang') {
      m.a = g.world.sidewalkPointNear(px, pz, 60, 140);
      this.goal(m.a, districtAt(m.a.x, m.a.z) + ' jao, gunde wahan hain');
    } else if (type === 'chase') {
      this.spawnThief();
      m.timer = 100;
      m.objective = 'Chor ki car ka peecha karo! Paas reh kar pakro';
    }
    // taxi and race begin with "get a car"
    this.refreshUI();
  }

  goal(p, text) {
    const m = this.active;
    m.target = { x: p.x, z: p.z };
    m.objective = text;
    this.goalMarker.position.set(p.x, 0.25, p.z);
    this.goalMarker.visible = true;
  }

  spawnThief() {
    const g = this.game;
    const m = this.active;
    let best = null;
    for (let k = 0; k < 40; k++) {
      const i = Math.floor(Math.random() * (N + 1));
      const j = Math.floor(Math.random() * (N + 1));
      const d = dist(roadAt(i), roadAt(j), g.player.x, g.player.z);
      if (d > 55 && d < 110) {
        best = { i, j };
        break;
      }
      if (!best || Math.abs(d - 80) < Math.abs(dist(roadAt(best.i), roadAt(best.j), g.player.x, g.player.z) - 80)) best = { i, j };
    }
    const car = new Car(g, 'sedan', '#8b1e1e', { max: 30, acc: 14 });
    car.thief = true;
    car.setAI(best.i, best.j, Math.floor(Math.random() * 4));
    g.cars.push(car);
    m.thief = car;
  }

  buildRace() {
    const g = this.game;
    const m = this.active;
    const car = g.player.car;
    let { i, j } = g.world.nearestInter(car.pos.x, car.pos.z);
    let dir = -1;
    const cps = [];
    let total = dist(roadAt(i), roadAt(j), car.pos.x, car.pos.z);
    let px = roadAt(i);
    let pz = roadAt(j);
    for (let k = 0; k < 5; k++) {
      let opts = g.world.validDirs(i, j).filter((d) => dir < 0 || d !== (dir + 2) % 4);
      if (!opts.length) opts = g.world.validDirs(i, j);
      dir = pick(opts);
      const steps = 1 + (Math.random() < 0.5 ? 1 : 0);
      for (let s = 0; s < steps; s++) {
        const ni = i + DIRS[dir][0];
        const nj = j + DIRS[dir][1];
        if (ni < 0 || ni > N || nj < 0 || nj > N) break;
        i = ni;
        j = nj;
      }
      const x = roadAt(i);
      const z = roadAt(j);
      total += dist(x, z, px, pz);
      px = x;
      pz = z;
      cps.push({ x, z });
    }
    m.cps = cps;
    m.cp = 0;
    m.timer = Math.round(total / 15 + 14);
    this.goal(cps[0], 'Checkpoint 1/5');
    this.goalMarker.userData.mats.forEach((mt) => mt.color.set('#3fa9f5'));
  }

  spawnPassenger(p) {
    const g = this.game;
    const per = createPerson({ shirt: '#e6e6e6', pants: '#595959', skin: pick(SKINS), hair: '#6b6b6b', gun: false });
    per.group.position.set(p.x, 0.25, p.z);
    g.scene.add(per.group);
    return per.group;
  }

  update(dt) {
    const g = this.game;
    this.t += dt;
    const px = g.player.x;
    const pz = g.player.z;
    const pl = g.player;

    if (!this.active) {
      if (!this.offer) {
        this.offerCd -= dt;
        if (this.offerCd <= 0) this.newOffer();
        return;
      }
      this.offerMarker.children[0].rotation.y += dt;
      const d = dist(px, pz, this.offer.x, this.offer.z);
      if (d < 3.2 && !this.offer.shown && !pl.dead) {
        this.offer.shown = true;
        g.showMissionOffer(this.describe(this.offer.type));
      } else if (d > 7) this.offer.shown = false;
      return;
    }

    const m = this.active;
    this.goalMarker.children[0].rotation.y += dt;
    if (m.timer !== null) {
      m.timer -= dt;
      if (m.timer <= 0) {
        this.fail('Waqt khatam ho gaya!');
        return;
      }
    }
    const near = (p, r) => dist(px, pz, p.x, p.z) < r;
    const car = pl.car;

    switch (m.type) {
      case 'parcel':
        if (m.stage === 0 && near(m.a, 3.5)) {
          m.stage = 1;
          m.timer = Math.round(dist(m.a.x, m.a.z, m.b.x, m.b.z) / 7 + 40);
          g.toast('Parcel utha liya!');
          g.audio.coin();
          this.goal(m.b, 'Parcel ' + districtAt(m.b.x, m.b.z) + ' ki dukaan tak pohnchao');
        } else if (m.stage === 1 && near(m.b, car ? 6 : 3.5)) {
          this.complete();
          return;
        }
        break;
      case 'taxi':
        if (m.stage === 0) {
          m.objective = 'Pehle koi car lo: car ke paas ja kar Car button dabao';
          if (car) {
            m.stage = 1;
            m.a = g.world.sidewalkPointNear(px, pz, 40, 110);
            m.pass = this.spawnPassenger(m.a);
            m.extras.push(m.pass);
            this.goal(m.a, 'Passenger ko uthao (car rok kar)');
          }
        } else if (m.stage === 1) {
          if (!car) m.objective = 'Car mein wapas baitho!';
          else {
            m.objective = 'Passenger ko uthao (car rok kar)';
            if (near(m.a, 7) && Math.abs(car.speed) < 4) {
              m.pass.visible = false;
              m.stage = 2;
              m.b = g.world.sidewalkPointNear(px, pz, 150, 300);
              m.timer = Math.round(dist(px, pz, m.b.x, m.b.z) / 11 + 35);
              g.toast('Passenger baith gaya!');
              this.goal(m.b, 'Passenger ko ' + districtAt(m.b.x, m.b.z) + ' chhoro');
            }
          }
        } else if (m.stage === 2) {
          if (!car) m.objective = 'Car mein wapas baitho!';
          else {
            m.objective = 'Passenger ko ' + districtAt(m.b.x, m.b.z) + ' chhoro';
            if (near(m.b, 7) && Math.abs(car.speed) < 4) {
              m.pass.position.set(m.b.x, 0.25, m.b.z);
              m.pass.visible = true;
              this.complete();
              return;
            }
          }
        }
        break;
      case 'race':
        if (m.stage === 0) {
          m.objective = 'Pehle koi car lo: car ke paas ja kar Car button dabao';
          if (car) {
            m.stage = 1;
            this.buildRace();
          }
        } else {
          if (!car) m.objective = 'Car mein wapas baitho!';
          else m.objective = 'Checkpoint ' + (m.cp + 1) + '/5';
          if (near(m.cps[m.cp], 8)) {
            m.cp++;
            g.audio.coin();
            if (m.cp >= m.cps.length) {
              this.complete();
              return;
            }
            this.goal(m.cps[m.cp], 'Checkpoint ' + (m.cp + 1) + '/5');
          }
        }
        break;
      case 'gang':
        if (m.stage === 0 && near(m.a, 22)) {
          m.stage = 1;
          const n = 3 + Math.min(3, Math.floor(g.save.missions / 3));
          m.enemies = [];
          for (let k = 0; k < n; k++) {
            const a = (k / n) * Math.PI * 2 + rand(-0.3, 0.3);
            const r = rand(8, 15);
            const pos = { x: m.a.x + Math.cos(a) * r, z: m.a.z + Math.sin(a) * r };
            g.world.collide(pos, 0.6);
            const e = new Enemy(g, pos.x, pos.z);
            e.pos.y = g.world.groundY(pos.x, pos.z);
            g.enemies.push(e);
            m.enemies.push(e);
          }
          this.goalMarker.visible = false;
          m.target = null;
          g.toast('Gunde aa gaye! Fire button dabao');
        }
        if (m.stage === 1) {
          const left = m.enemies.filter((e) => e.alive).length;
          m.objective = 'Gunde baqi: ' + left;
          if (left === 0) {
            this.complete();
            return;
          }
        }
        break;
      case 'chase': {
        const t = m.thief;
        m.target = { x: t.pos.x, z: t.pos.z };
        this.goalMarker.position.set(t.pos.x, 0, t.pos.z);
        this.goalMarker.visible = true;
        const d = dist(px, pz, t.pos.x, t.pos.z);
        if (d < 9) m.catch += dt / 2.5;
        else m.catch = Math.max(0, m.catch - dt * 0.12);
        if (m.catch >= 1) {
          t.thief = false;
          t.park();
          g.toast('Chor pakra gaya!');
          this.complete();
          return;
        }
        break;
      }
    }
    this.refreshUI();
  }

  refreshUI() {
    const m = this.active;
    if (!m) {
      this.game.ui.setMission(null);
      return;
    }
    this.game.ui.setMission({ title: m.title, objective: m.objective, timer: m.timer, catch: m.type === 'chase' ? m.catch : null });
  }

  cleanup(success) {
    const g = this.game;
    const m = this.active;
    if (!m) return;
    for (const o of m.extras) {
      setTimeout(() => g.scene.remove(o), success ? 4000 : 0);
    }
    if (m.enemies) for (const e of m.enemies) if (e.alive) e.remove();
    g.enemies = g.enemies.filter((e) => !e.gone);
    if (m.thief && m.thief.thief) g.removeCar(m.thief);
    this.goalMarker.visible = false;
    this.goalMarker.userData.mats.forEach((mt) => mt.color.set('#34d27b'));
    this.active = null;
    this.offerCd = 5;
    this.refreshUI();
  }

  complete() {
    const reward = this.active.reward;
    const title = this.active.title;
    this.cleanup(true);
    this.game.onMissionComplete(title, reward);
  }

  fail(reason) {
    if (!this.active) return;
    const title = this.active.title;
    this.cleanup(false);
    this.game.onMissionFail(title, reason);
  }

  // Minimap points of interest
  poi() {
    const out = [];
    if (this.offer) out.push({ x: this.offer.x, z: this.offer.z, c: '#ffd21f', r: 4 });
    if (this.active && this.active.target) out.push({ x: this.active.target.x, z: this.active.target.z, c: this.active.type === 'race' ? '#3fa9f5' : '#34d27b', r: 4 });
    return out;
  }
}
