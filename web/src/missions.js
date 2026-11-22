import * as THREE from 'three';
import { districtAt, DIRS, N, roadAt, STORY, difficulty, ROAD } from './config.js';
import { Car } from './vehicles.js';
import { Enemy } from './people.js';
import { createPerson, randomCitizen } from './models.js';
import { pick, rand, dist } from './util.js';

const SIDE_TYPES = ['parcel', 'taxi', 'race', 'gang', 'chase', 'steal', 'survive', 'sniper', 'boss'];
const BASE_REWARD = { parcel: 150, taxi: 200, race: 250, gang: 300, chase: 300, steal: 350, survive: 380, sniper: 400, boss: 500 };
const SIDE_TEXT = {
  parcel: ['Parcel Delivery', 'Chacha Rafiq ka parcel utha kar doosre mohalle ki dukaan tak pohnchao. Waqt kam hai!'],
  taxi: ['Taxi Service', 'Ek sahib ko jaldi pohnchna hai. Koi car lo, unhe uthao aur waqt par chhoro.'],
  race: ['Gali Race', 'Mohalle ke larkon ka challenge! Car lo aur saare checkpoints waqt se pehle paar karo.'],
  gang: ['Gunde Bhagao', 'Dukaan waalon ko gundon ne tang kiya hua hai. Wahan jao aur unhe sabaq sikhao!'],
  chase: ['Chor Pakro', 'Ek chor car chura kar bhaag raha hai! Peecha karo aur paas reh kar pakro.'],
  steal: ['Gari Churao', 'Gang ki car mohalle mein khari hai. Pehra dene walon ko hatao, car utha kar garage pohnchao.'],
  survive: ['Zinda Raho', 'Gang ne mohalle par hamla kar diya hai. Jab tak waqt khatam na ho, zinda raho!'],
  sniper: ['Door Ka Nishana', 'Gang ke 3 aadmi door khare hain. Paas mat jana! Scope (AIM) laga kar door se nishana lagao.'],
  boss: ['Boss Ka Khatma', 'Gang ka ek boss apne aadmiyon ke saath chhupa hai. Usay khatam karo.'],
};

function makeMarker(color) {
  const g = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 2.2, 24, 1, true), ringMat);
  ring.position.y = 1.1;
  const beamMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, depthWrite: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 70, 8, 1, true), beamMat);
  beam.position.y = 35;
  g.add(ring, beam);
  g.visible = false;
  g.userData.mats = [ringMat, beamMat];
  g.userData.color = color;
  return g;
}

export class Missions {
  constructor(game) {
    this.game = game;
    this.active = null;
    this.offers = [];
    this.sideCd = 3;
    this.lastType = null;
    this.storyMarker = makeMarker('#ff9f1c');
    this.sideMarker = makeMarker('#ffd21f');
    this.goalMarker = makeMarker('#34d27b');
    game.scene.add(this.storyMarker, this.sideMarker, this.goalMarker);
    this.t = 0;
  }

  get save() {
    return this.game.save;
  }

  sideLevel() {
    return Math.min(30, Math.floor(this.save.missions / 2) + Math.floor(this.save.story / 2));
  }

  // ---------- offers ----------
  describe(offer) {
    let title;
    let intro;
    let level;
    if (offer.kind === 'story') {
      const s = STORY[offer.index];
      title = 'Story ' + (offer.index + 1) + '/' + STORY.length + ': ' + s[1];
      intro = s[2];
      level = offer.index;
    } else {
      [title, intro] = SIDE_TEXT[offer.type];
      level = this.sideLevel();
    }
    const mult = offer.kind === 'story' ? 1.5 : 1;
    const reward = Math.round((BASE_REWARD[offer.type] * (1 + level * 0.12) * mult) / 10) * 10;
    const xp = Math.round(reward / 3);
    const stars = Math.min(5, 1 + Math.floor(level / 5));
    return { ...offer, title, intro, level, reward, xp, stars };
  }

  placeOffer(kind) {
    const g = this.game;
    let type;
    let index;
    if (kind === 'story') {
      index = this.save.story;
      if (index >= STORY.length) return;
      type = STORY[index][0];
    } else {
      const lvl = this.sideLevel();
      const allowed = SIDE_TYPES.filter((t) => (t === 'boss' ? lvl >= 4 : t === 'sniper' ? lvl >= 2 : t === 'survive' ? lvl >= 2 : true));
      type = pick(allowed);
      if (type === this.lastType) type = allowed[(allowed.indexOf(type) + 1) % allowed.length];
    }
    const p = g.world.sidewalkPointNear(g.player.x, g.player.z, kind === 'story' ? 45 : 35, kind === 'story' ? 130 : 110);
    const offer = { kind, type, index, x: p.x, z: p.z, shown: false };
    this.offers = this.offers.filter((o) => o.kind !== kind);
    this.offers.push(offer);
    const mk = kind === 'story' ? this.storyMarker : this.sideMarker;
    mk.position.set(p.x, 0.25, p.z);
    mk.visible = true;
  }

  clearOffers() {
    this.offers = [];
    this.storyMarker.visible = false;
    this.sideMarker.visible = false;
  }

  // Start directly (used by the menu "Story" button and tests)
  startStory() {
    if (this.save.story >= STORY.length) return false;
    this.start({ kind: 'story', type: STORY[this.save.story][0], index: this.save.story, x: this.game.player.x, z: this.game.player.z });
    return true;
  }

  startSide(type) {
    this.start({ kind: 'side', type, x: this.game.player.x, z: this.game.player.z });
  }

  start(offer) {
    const g = this.game;
    const d = this.describe(offer);
    this.clearOffers();
    this.lastType = d.type;
    const diff = difficulty(d.level);
    this.active = { ...d, diff, stage: 0, timer: null, objective: '', target: null, catch: 0, extras: [], enemies: [], timerWins: false };
    const m = this.active;
    const px = g.player.x;
    const pz = g.player.z;
    switch (m.type) {
      case 'parcel':
        m.a = g.world.sidewalkPointNear(px, pz, 25, 80);
        m.b = g.world.sidewalkPointNear(m.a.x, m.a.z, 130, 260);
        this.goal(m.a, 'Parcel uthao (hara nishan)');
        break;
      case 'gang':
      case 'survive':
      case 'boss':
        m.a = g.world.sidewalkPointNear(px, pz, 60, 140);
        this.goal(m.a, districtAt(m.a.x, m.a.z) + ' jao' + (m.type === 'boss' ? ', boss wahan chhupa hai' : ', gunde wahan hain'));
        break;
      case 'sniper': {
        // vantage point = an intersection with a long straight road in front of it
        let best = null;
        for (let k = 0; k < 80; k++) {
          const i = Math.floor(Math.random() * (N + 1));
          const j = Math.floor(Math.random() * (N + 1));
          const d = dist(roadAt(i), roadAt(j), px, pz);
          const dirs = g.world.validDirs(i, j);
          if (d > 45 && d < 140) {
            best = { i, j, dir: pick(dirs) };
            break;
          }
          if (!best) best = { i, j, dir: pick(dirs) };
        }
        m.a = { x: roadAt(best.i), z: roadAt(best.j) };
        m.dir = DIRS[best.dir];
        this.goal(m.a, 'Nishane ki jagah (chauraha) par jao');
        break;
      }
      case 'chase':
        this.spawnThief();
        m.timer = Math.round(110 * diff.timer);
        m.objective = 'Chor ki car ka peecha karo! Paas reh kar pakro';
        break;
      case 'steal':
        this.spawnStealCar();
        break;
      default:
        break; // taxi and race begin with "get a car"
    }
    this.refreshUI();
  }

  goal(p, text) {
    const m = this.active;
    m.target = { x: p.x, z: p.z };
    m.objective = text;
    this.goalMarker.position.set(p.x, 0.25, p.z);
    this.goalMarker.visible = true;
  }

  enemyStats(extra = {}) {
    const d = this.active.diff;
    return { hp: d.hp, acc: d.acc, dmg: d.dmg, rate: d.rate, gun: this.active.level >= 6 && Math.random() < 0.5 ? 'rifle' : 'pistol', ...extra };
  }

  spawnEnemiesAround(cx, cz, n, rMin, rMax, extra) {
    const g = this.game;
    const out = [];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + rand(-0.4, 0.4);
      const r = rand(rMin, rMax);
      const pos = { x: cx + Math.cos(a) * r, z: cz + Math.sin(a) * r };
      g.world.collide(pos, 0.6);
      const e = new Enemy(g, pos.x, pos.z, this.enemyStats(extra));
      e.pos.y = g.world.groundY(pos.x, pos.z);
      g.enemies.push(e);
      this.active.enemies.push(e);
      out.push(e);
    }
    return out;
  }

  spawnThief() {
    const g = this.game;
    const m = this.active;
    let best = null;
    let bestErr = Infinity;
    for (let k = 0; k < 40; k++) {
      const i = Math.floor(Math.random() * (N + 1));
      const j = Math.floor(Math.random() * (N + 1));
      const err = Math.abs(dist(roadAt(i), roadAt(j), g.player.x, g.player.z) - 80);
      if (err < bestErr) {
        bestErr = err;
        best = { i, j };
      }
    }
    const car = new Car(g, 'sedan', '#8b1e1e', { max: 34, acc: 15 });
    car.thief = true;
    car.setAI(best.i, best.j, Math.floor(Math.random() * 4));
    car.cruise = m.diff.thief;
    g.cars.push(car);
    m.thief = car;
  }

  spawnStealCar() {
    const g = this.game;
    const m = this.active;
    const p = g.world.sidewalkPointNear(g.player.x, g.player.z, 60, 140);
    const s = g.world.roadSpot(p.x, p.z);
    const car = new Car(g, 'sports', '#ffc61a', { max: 42, acc: 20 });
    car.pos.set(s.x, 0, s.z);
    car.heading = s.heading;
    car.group.rotation.y = s.heading;
    car.park();
    car.mission = true;
    g.cars.push(car);
    m.car = car;
    this.spawnEnemiesAround(s.x, s.z, Math.max(2, m.diff.enemies - 1), 5, 10);
    this.goal(s, 'Peeli sports car tak pohncho (gunde pehra de rahe hain)');
  }

  update(dt) {
    const g = this.game;
    this.t += dt;
    const px = g.player.x;
    const pz = g.player.z;
    const pl = g.player;

    if (!this.active) {
      if (this.save.story < STORY.length && !this.offers.some((o) => o.kind === 'story')) this.placeOffer('story');
      if (!this.offers.some((o) => o.kind === 'side')) {
        this.sideCd -= dt;
        if (this.sideCd <= 0) this.placeOffer('side');
      }
      for (const mk of [this.storyMarker, this.sideMarker]) mk.children[0].rotation.y += dt;
      for (const o of this.offers) {
        const d = dist(px, pz, o.x, o.z);
        if (d < 3.4 && !o.shown && !pl.dead) {
          o.shown = true;
          g.showMissionOffer(this.describe(o));
          break;
        } else if (d > 7) o.shown = false;
      }
      return;
    }

    const m = this.active;
    this.goalMarker.children[0].rotation.y += dt;
    if (m.timer !== null) {
      m.timer -= dt;
      if (m.timer <= 0) {
        if (m.timerWins) this.complete();
        else this.fail('Waqt khatam ho gaya!');
        return;
      }
    }
    const near = (p, r) => dist(px, pz, p.x, p.z) < r;
    const car = pl.car;
    const T = m.diff.timer;

    switch (m.type) {
      case 'parcel':
        if (m.stage === 0 && near(m.a, 3.5)) {
          m.stage = 1;
          m.timer = Math.round((dist(m.a.x, m.a.z, m.b.x, m.b.z) / 7.5 + 35) * T);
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
            const per = createPerson(randomCitizen(), { shadow: false });
            per.group.position.set(m.a.x, 0.25, m.a.z);
            g.scene.add(per.group);
            m.pass = per.group;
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
              m.b = g.world.sidewalkPointNear(px, pz, 160, 320);
              m.timer = Math.round((dist(px, pz, m.b.x, m.b.z) / 12 + 30) * T);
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
      case 'race': {
        if (m.stage === 0) {
          m.objective = 'Pehle koi car lo: car ke paas ja kar Car button dabao';
          if (car) {
            m.stage = 1;
            this.buildRace();
          }
        } else {
          const n = m.cps.length;
          m.objective = car ? 'Checkpoint ' + (m.cp + 1) + '/' + n : 'Car mein wapas baitho!';
          if (near(m.cps[m.cp], 8)) {
            m.cp++;
            g.audio.coin();
            if (m.cp >= n) {
              this.complete();
              return;
            }
            this.goal(m.cps[m.cp], 'Checkpoint ' + (m.cp + 1) + '/' + n);
          }
        }
        break;
      }
      case 'gang':
        if (m.stage === 0 && near(m.a, 24)) {
          m.stage = 1;
          this.spawnEnemiesAround(m.a.x, m.a.z, m.diff.enemies, 8, 16);
          this.hideGoal();
          g.toast('Gunde aa gaye! Nishana lagao');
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
      case 'boss':
        if (m.stage === 0 && near(m.a, 26)) {
          m.stage = 1;
          const [boss] = this.spawnEnemiesAround(m.a.x, m.a.z, 1, 10, 14, { boss: true, hp: m.diff.bossHp, acc: Math.min(0.7, m.diff.acc + 0.1), dmg: m.diff.dmg * 1.4, gun: 'rifle', rate: m.diff.rate * 0.6 });
          m.boss = boss;
          this.spawnEnemiesAround(m.a.x, m.a.z, Math.max(2, m.diff.enemies - 2), 7, 15);
          this.hideGoal();
          g.toast('Boss aa gaya! Sar par nishana lagao');
        }
        if (m.stage === 1) {
          const hp = Math.max(0, Math.round((m.boss.health / m.boss.maxHealth) * 100));
          m.objective = 'Boss ki health: ' + hp + '%  ·  Gunde: ' + m.enemies.filter((e) => e.alive && e !== m.boss).length;
          m.target = m.boss.alive ? { x: m.boss.pos.x, z: m.boss.pos.z } : null;
          if (!m.boss.alive) {
            this.complete();
            return;
          }
        }
        break;
      case 'survive':
        if (m.stage === 0 && near(m.a, 24)) {
          m.stage = 1;
          m.timer = Math.round(m.diff.survive);
          m.timerWins = true;
          m.waveT = 0;
          this.hideGoal();
          g.toast('Hamla shuru! Zinda raho');
        }
        if (m.stage === 1) {
          m.objective = 'Zinda raho! Gunde: ' + m.enemies.filter((e) => e.alive).length;
          m.waveT -= dt;
          const alive = m.enemies.filter((e) => e.alive).length;
          if (m.waveT <= 0 && alive < m.diff.enemies + 2) {
            m.waveT = Math.max(6, 12 - m.level * 0.2);
            this.spawnEnemiesAround(px, pz, 2 + Math.floor(m.level / 6), 26, 36);
          }
        }
        break;
      case 'sniper':
        if (m.stage === 0 && near(m.a, 4)) {
          m.stage = 1;
          m.timer = Math.round(120 * T);
          // targets 45-65 m down the same straight road, on the sidewalks, standing still until alerted
          const [dx, dz] = m.dir;
          for (let k = 0; k < 3; k++) {
            const along = 45 + k * 10;
            const side = (k % 2 === 0 ? 1 : -1) * (ROAD / 2 + 1.5);
            const pos = { x: m.a.x + dx * along + dz * side, z: m.a.z + dz * along - dx * side };
            const e = new Enemy(g, pos.x, pos.z, this.enemyStats({ idle: true }));
            e.pos.y = g.world.groundY(pos.x, pos.z);
            g.enemies.push(e);
            m.enemies.push(e);
          }
          this.hideGoal();
          g.toast('AIM dabao aur door se nishana lagao!');
        }
        if (m.stage === 1) {
          const alive = m.enemies.filter((e) => e.alive);
          m.objective = 'Targets baqi: ' + alive.length + ' (paas mat jana)';
          if (alive.length === 0) {
            this.complete();
            return;
          }
          if (alive.some((e) => e.idle && dist(px, pz, e.pos.x, e.pos.z) < 22)) {
            this.fail('Target ne tumhe dekh liya aur bhaag gaya!');
            return;
          }
        }
        break;
      case 'steal': {
        const sc = m.car;
        if (m.stage === 0) {
          m.target = { x: sc.pos.x, z: sc.pos.z };
          this.goalMarker.position.set(sc.pos.x, 0, sc.pos.z);
          if (car === sc) {
            m.stage = 1;
            m.b = g.world.sidewalkPointNear(px, pz, 160, 320);
            m.timer = Math.round((dist(px, pz, m.b.x, m.b.z) / 13 + 30) * T);
            g.toast('Car mil gayi! Garage chalo');
            this.goal(m.b, 'Car garage (' + districtAt(m.b.x, m.b.z) + ') pohnchao');
          }
        } else {
          if (car !== sc) m.objective = 'Peeli car mein wapas baitho!';
          else {
            m.objective = 'Car garage (' + districtAt(m.b.x, m.b.z) + ') pohnchao';
            if (near(m.b, 7) && Math.abs(car.speed) < 5) {
              this.complete();
              return;
            }
          }
        }
        break;
      }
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

  hideGoal() {
    this.goalMarker.visible = false;
    if (this.active) this.active.target = null;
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
    const n = m.diff.checkpoints;
    for (let k = 0; k < n; k++) {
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
    m.timer = Math.round((total / 15 + 12) * m.diff.timer);
    this.goal(cps[0], 'Checkpoint 1/' + n);
    this.goalMarker.userData.mats.forEach((mt) => mt.color.set('#3fa9f5'));
  }

  refreshUI() {
    const m = this.active;
    if (!m) {
      this.game.ui.setMission(null);
      return;
    }
    this.game.ui.setMission({ title: m.title, objective: m.objective, timer: m.timer, catch: m.type === 'chase' ? m.catch : null, story: m.kind === 'story' });
  }

  cleanup(success) {
    const g = this.game;
    const m = this.active;
    if (!m) return;
    for (const o of m.extras) setTimeout(() => g.scene.remove(o), success ? 4000 : 0);
    for (const e of m.enemies) if (e.alive) e.remove();
    g.enemies = g.enemies.filter((e) => !e.gone);
    if (m.thief && m.thief.thief) g.removeCar(m.thief);
    if (m.car) {
      m.car.mission = false;
      if (!success && g.player.car !== m.car) g.removeCar(m.car);
    }
    this.goalMarker.visible = false;
    this.goalMarker.userData.mats.forEach((mt) => mt.color.set('#34d27b'));
    this.active = null;
    this.sideCd = 5;
    this.refreshUI();
  }

  complete() {
    const m = this.active;
    const info = { title: m.title, reward: m.reward, xp: m.xp, story: m.kind === 'story', index: m.index };
    this.cleanup(true);
    this.game.onMissionComplete(info);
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
    if (!this.active) {
      for (const o of this.offers) out.push({ x: o.x, z: o.z, c: o.kind === 'story' ? '#ff9f1c' : '#ffd21f', r: o.kind === 'story' ? 5 : 4 });
    } else if (this.active.target) {
      out.push({ x: this.active.target.x, z: this.active.target.z, c: this.active.type === 'race' ? '#3fa9f5' : '#34d27b', r: 4 });
    }
    return out;
  }
}
