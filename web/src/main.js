import * as THREE from 'three';
import {
  N, CARS, GUNS, GUN_ORDER, DIAMONDS_PER_AD, CHARACTERS, STORY, rankOf, TRAFFIC_COLORS, TRAFFIC_STATS, NPC_LINES,
  REWARDED_COINS, HOSPITAL_FEE, HEALTH_KIT_PRICE,
} from './config.js';
import { World, makeSky } from './world.js';
import { Player } from './player.js';
import { Car } from './vehicles.js';
import { Ped } from './people.js';
import { Combat } from './combat.js';
import { Missions } from './missions.js';
import { UI } from './ui.js';
import { Audio } from './audio.js';
import { native } from './bridge.js';
import { save, persist } from './save.js';
import { angleDiff, dist, pick, clamp } from './util.js';

const FOG = '#d6e9f5';
const POLICY_URL = 'https://syedhunainshah233.github.io/karachi-mafia/privacy.html';
const INTERSTITIAL_GAP = 25; // minimum seconds between two full-screen ads
const BASE_FOV = 60;
const now = () => performance.now() / 1000;

class Game {
  constructor() {
    this.save = save;
    this.native = native;
    this.audio = new Audio();
    this.audio.setEnabled(save.sound);
    this.time = 0;
    this.lastRewardAt = -999;
    this.lastAdAt = now();
    this.adBusy = false;
    this.camYaw = 0;
    this.camPitch = 0.12;
    this.lastDragT = -9;
    this.menuAngle = 0;
    this.talk = null;
    this.talkScan = 0;
    this.recycleT = 0;
    this.crowdT = 0;
    this.lastMissionReward = 0;
    this.scope = false;
    this.perf = { level: 0, frames: 0, time: 0 };

    const canvas = document.getElementById('c');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(FOG);
    this.scene.fog = new THREE.Fog(FOG, 110, 430);
    this.camera = new THREE.PerspectiveCamera(BASE_FOV, 1, 0.3, 1000);
    this.sky = makeSky();
    this.scene.add(this.sky);
    this.scene.add(new THREE.HemisphereLight('#e3f2ff', '#6b5a44', 1.25));
    this.sun = new THREE.DirectionalLight('#fff1d6', 2.3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -70;
    sc.right = 70;
    sc.top = 70;
    sc.bottom = -70;
    sc.near = 1;
    sc.far = 260;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun, this.sun.target);

    this.world = new World(this.scene);
    this.player = new Player(this.scene, save.char, save.gun);
    this.cars = [];
    this.peds = [];
    this.enemies = [];
    this.combat = new Combat(this);
    this.missions = new Missions(this);
    this.ui = new UI(this);

    this.spawnTraffic(28);
    this.spawnPeds(60);
    this.placeAtStart();
    this.applyQuality();
    this.bindNative();

    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => (document.hidden ? this.onAppPause() : this.onAppResume()));
    this.resize();
    this.last = performance.now();
    requestAnimationFrame((t) => this.loop(t));
    this.ui.show('menu');
    window.__km = this;
  }

  // ---------- setup ----------
  spawnTraffic(n) {
    for (let k = 0; k < n; k++) {
      const type = pick(['small', 'sedan', 'sedan', 'small', 'sports', 'rickshaw', 'rickshaw', 'bus']);
      const color = type === 'bus' ? pick(['#f2c200', '#e85d04', '#2e75b6']) : pick(TRAFFIC_COLORS);
      const stats = type === 'bus' ? { max: 16, acc: 6 } : type === 'rickshaw' ? { max: 18, acc: 8 } : TRAFFIC_STATS;
      const car = new Car(this, type, color, stats);
      this.placeTraffic(car, 0, Infinity);
      if (type === 'bus') car.cruise = 7;
      if (type === 'rickshaw') car.cruise = 8;
      this.cars.push(car);
    }
  }

  placeTraffic(car, minD, maxD) {
    for (let tries = 0; tries < 60; tries++) {
      const i = Math.floor(Math.random() * (N + 1));
      const j = Math.floor(Math.random() * (N + 1));
      car.setAI(i, j, Math.floor(Math.random() * 4));
      const d = dist(car.pos.x, car.pos.z, this.player.x, this.player.z);
      const clear = this.cars.every((c) => c === car || dist(c.pos.x, c.pos.z, car.pos.x, car.pos.z) > 12);
      if (d > minD && d < maxD && clear) return;
    }
  }

  spawnPeds(n) {
    const blocks = this.world.blocks.filter((b) => b.type !== 'monument');
    for (let k = 0; k < n; k++) this.peds.push(new Ped(this, blocks[Math.floor(Math.random() * blocks.length)]));
  }

  // Put a person on a sidewalk block near the player (but not right next to them).
  respawnPed(p) {
    const blocks = this.world.blocks.filter((b) => {
      if (b.type === 'monument') return false;
      const d = dist(b.cx, b.cz, this.player.x, this.player.z);
      return d > 45 && d < 130;
    });
    const list = blocks.length ? blocks : this.world.blocks;
    p.reset(list[Math.floor(Math.random() * list.length)]);
  }

  // Keep the streets around the player busy: move far-away people and cars closer.
  manageCrowd(dt) {
    this.crowdT -= dt;
    if (this.crowdT > 0) return;
    this.crowdT = 1;
    const px = this.player.x;
    const pz = this.player.z;
    for (const p of this.peds) {
      const d = dist(p.pos.x, p.pos.z, px, pz);
      if (d > 150 && p.state !== 'dead') this.respawnPed(p);
      p.group.visible = dist(p.pos.x, p.pos.z, px, pz) < 120;
    }
    for (const c of this.cars) {
      if (!c.ai || c.thief) continue;
      if (dist(c.pos.x, c.pos.z, px, pz) > 210) this.placeTraffic(c, 70, 170);
    }
  }

  startSpot() {
    const b = this.world.blocks[3 * N + 3];
    return { x: b.x1 - 2, z: b.cz };
  }

  placeAtStart() {
    const s = this.startSpot();
    this.player.pos.set(s.x, 0.25, s.z);
    this.player.heading = 0;
    this.player.group.rotation.y = 0;
    this.camYaw = 0;
    this.camPitch = 0.12;
  }

  // Ultra by default. If the phone can't keep up, quality is lowered step by step without asking.
  applyQuality() {
    const lvl = this.perf.level;
    const dpr = window.devicePixelRatio || 1;
    const ratio = [Math.min(dpr, 2), Math.min(dpr, 1.5), Math.min(dpr, 1.2), 1][lvl];
    this.renderer.setPixelRatio(ratio);
    const shadows = lvl < 3;
    this.renderer.shadowMap.enabled = shadows;
    this.sun.castShadow = shadows;
    const size = lvl >= 2 ? 1024 : 2048;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      if (this.sun.shadow.map) {
        this.sun.shadow.map.dispose();
        this.sun.shadow.map = null;
      }
    }
    this.scene.fog.far = lvl >= 3 ? 300 : 430;
    this.resize();
  }

  watchPerf(dt) {
    const p = this.perf;
    if (p.level >= 3) return;
    p.frames += 1;
    p.time += dt;
    if (p.time >= 4) {
      const fps = p.frames / p.time;
      p.frames = 0;
      p.time = 0;
      if (fps < 27) {
        p.level += 1;
        this.applyQuality();
      }
    }
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  bindNative() {
    window.KM = {
      onReward: (tag, earned) => this.onReward(tag, earned),
      onAdClosed: () => this.onAdClosed(),
      onSignIn: (json, err) => this.onSignIn(json, err),
      onBack: () => this.onBack(),
      onPause: () => this.onAppPause(),
      onResume: () => this.onAppResume(),
    };
  }

  get rank() {
    return rankOf(save.xp);
  }

  // ---------- screens / flow ----------
  onScreen(name) {
    if (name === 'loading') return;
    native.showBanner(true);
    native.showNative(name === 'menu' || name === 'pause' || name === 'shop');
    if (name !== 'play') {
      this.audio.stopEngine();
      if (this.scope) this.setScope(false);
    }
  }

  play() {
    document.getElementById('loading').classList.add('hide');
    this.ui.show('play');
    this.ui.toast(this.missions.active ? this.missions.active.title : 'Narangi = Story · Peela = Side job');
  }

  playStory() {
    if (save.story >= STORY.length) {
      this.toast('Story mukammal! Side jobs khelo');
      this.play();
      return;
    }
    if (!this.missions.active) this.missions.startStory();
    this.play();
  }

  pause() {
    if (this.ui.screen === 'play' && !this.ui.dialogOpen) this.ui.show('pause');
  }

  resume() {
    this.ui.show('play');
  }

  toMenu() {
    if (this.missions.active) this.missions.cleanup(false);
    this.ui.show('menu');
  }

  onBack() {
    const ui = this.ui;
    if (ui.dialogOpen) {
      if (ui.dialogBack) {
        const fn = ui.dialogBack;
        ui.closeDialog();
        fn();
      }
      return;
    }
    if (this.adBusy) return;
    if (ui.screen === 'play') {
      if (this.scope) this.setScope(false);
      else this.pause();
    } else if (ui.screen === 'pause') this.resume();
    else if (ui.screen === 'shop' || ui.screen === 'settings') ui.show(ui.backTo || 'menu');
    else if (ui.screen === 'menu') {
      this.dialog({
        title: 'Game band karein?',
        text: 'Kya aap Karachi Mafia band karna chahte hain?',
        buttons: [
          { label: 'Haan, band karo', cls: 'sec', cb: () => native.exitApp() },
          { label: 'Nahi, khelna hai', cls: 'green', cb: () => {} },
        ],
        back: () => {},
      });
    }
  }

  dialog(opts) {
    this.ui.dialog(opts);
    this.ui.dialogBack = opts.back || null;
  }

  onAppPause() {
    if (this.adBusy) return;
    this.audio.setMuted(true);
    this.pause();
  }

  onAppResume() {
    this.audio.setMuted(false);
  }

  toast(t) {
    this.ui.toast(t);
  }

  // ---------- ads ----------
  maybeInterstitial() {
    if (now() - this.lastAdAt < INTERSTITIAL_GAP) return;
    if (!native.canShowInterstitial()) return;
    this.adBusy = true;
    if (!native.showInterstitial()) this.adBusy = false;
  }

  onAdClosed() {
    this.adBusy = false;
    this.lastAdAt = now();
  }

  watchRewarded(tag) {
    if (this.adBusy) return;
    const notReady = () => {
      this.toast('Ad abhi tayyar nahi, thori der baad');
      if (tag === 'revive') this.showDeath();
    };
    if (!native.isRewardedReady()) {
      notReady();
      return;
    }
    this.adBusy = true;
    if (!native.showRewarded(tag)) {
      this.adBusy = false;
      notReady();
    }
  }

  onReward(tag, earned) {
    this.adBusy = false;
    this.lastAdAt = now();
    if (tag === 'coins') {
      if (earned) {
        save.coins += REWARDED_COINS;
        persist();
        this.lastRewardAt = this.time;
        this.audio.coin();
        this.toast('+' + REWARDED_COINS + ' coins mil gaye!');
        if (this.ui.screen === 'shop') this.ui.renderShop();
        if (this.ui.screen === 'menu') this.ui.refreshMenu();
      }
    } else if (tag === 'diamond') {
      if (earned) {
        save.diamonds += DIAMONDS_PER_AD;
        persist();
        this.audio.coin();
        this.toast('+' + DIAMONDS_PER_AD + ' Diamond! (' + save.diamonds + ')');
        if (this.ui.screen === 'shop') this.ui.renderShop();
        if (this.ui.screen === 'menu') this.ui.refreshMenu();
      }
    } else if (tag === 'revive') {
      if (earned) this.revive(false);
      else this.showDeath();
    } else if (tag === 'double') {
      if (earned) {
        save.coins += this.lastMissionReward;
        persist();
        this.audio.coin();
        this.toast('Double coins! +' + this.lastMissionReward);
      }
    }
  }

  // ---------- login ----------
  signIn() {
    native.signIn();
  }

  onSignIn(json, err) {
    if (json) {
      try {
        const u = JSON.parse(json);
        save.user = { name: u.name || '', email: u.email || '', photo: u.photo || '' };
        persist();
        this.toast('Khush aamdeed, ' + (save.user.name || 'Player') + '!');
      } catch (e) {
        /* ignore bad data */
      }
    } else if (err) {
      this.dialog({ title: 'Login nahi ho saka', text: String(err), buttons: [{ label: 'Theek hai', cls: 'sec' }], back: () => {} });
    }
    if (this.ui.screen === 'menu') this.ui.refreshMenu();
    if (this.ui.screen === 'settings') this.ui.refreshSettings();
  }

  signOut() {
    native.signOut();
    save.user = null;
    persist();
    this.ui.refreshSettings();
    this.toast('Logout ho gaya');
  }

  openPolicy() {
    native.openUrl(POLICY_URL);
  }

  // ---------- settings & shop ----------
  cycleSens() {
    const opts = [0.6, 1, 1.4, 1.8];
    const i = opts.findIndex((v) => Math.abs(v - save.sens) < 0.05);
    save.sens = opts[(i + 1) % opts.length];
    persist();
    this.ui.refreshSettings();
  }

  toggleSound() {
    save.sound = !save.sound;
    persist();
    this.audio.setEnabled(save.sound);
    this.ui.refreshSettings();
  }

  buy(list, id, price, onOwned) {
    if (save[list].includes(id) || save.coins < price) return false;
    save.coins -= price;
    save[list].push(id);
    onOwned();
    persist();
    this.audio.coin();
    this.ui.renderShop();
    return true;
  }

  buyCar(id) {
    if (this.buy('cars', id, CARS[id].price, () => (save.car = id))) this.toast(CARS[id].name + ' aap ki ho gayi!');
  }

  selectCar(id) {
    if (!save.cars.includes(id)) return;
    save.car = id;
    persist();
    this.ui.renderShop();
  }

  // Guns cost diamonds (earned by watching rewarded ads)
  buyGun(id) {
    const price = GUNS[id].price;
    if (save.guns.includes(id)) return;
    if (save.diamonds < price) {
      this.watchRewarded('diamond');
      return;
    }
    save.diamonds -= price;
    save.guns.push(id);
    this.equipGun(id);
    persist();
    this.audio.coin();
    this.toast(GUNS[id].name + ' aap ki ho gayi!');
    this.ui.renderShop();
  }

  selectGun(id) {
    if (!save.guns.includes(id)) return;
    this.equipGun(id);
    persist();
    this.ui.renderShop();
  }

  equipGun(id) {
    save.gun = id;
    this.combat.cancelReload();
    this.player.setGun(id);
    if (this.scope) this.setScope(true);
  }

  buyChar(id) {
    if (this.buy('chars', id, CHARACTERS[id].price, () => this.equipChar(id))) this.toast(CHARACTERS[id].name + ' unlock!');
  }

  selectChar(id) {
    if (!save.chars.includes(id)) return;
    this.equipChar(id);
    persist();
    this.ui.renderShop();
  }

  equipChar(id) {
    save.char = id;
    const vis = this.player.group.visible;
    this.player.setCharacter(id);
    this.player.group.visible = vis;
  }

  buyHealth() {
    if (save.coins < HEALTH_KIT_PRICE || this.player.health >= 100) return;
    save.coins -= HEALTH_KIT_PRICE;
    this.player.health = 100;
    persist();
    this.audio.coin();
    this.toast('Health poori!');
    this.ui.renderShop();
  }

  nextGun() {
    if (this.player.car) return;
    const owned = GUN_ORDER.filter((g) => save.guns.includes(g));
    const i = owned.indexOf(save.gun);
    this.equipGun(owned[(i + 1) % owned.length]);
    persist();
    this.toast(GUNS[save.gun].name);
  }

  reload() {
    this.combat.reload();
  }

  horn() {
    this.audio.horn();
    for (const p of this.peds) if (dist(p.pos.x, p.pos.z, this.player.x, this.player.z) < 10) p.flee();
  }

  toggleScope() {
    if (this.player.car || this.player.dead) return;
    this.setScope(!this.scope);
  }

  setScope(on) {
    this.scope = !!on;
    const gun = GUNS[save.gun] || GUNS.pistol;
    this.camera.fov = this.scope ? gun.fov : BASE_FOV;
    this.camera.updateProjectionMatrix();
    if (this.scope) {
      this.player.heading = this.camYaw;
      this.player.p.aim = 1;
    }
    if (!this.player.car) this.player.group.visible = !this.scope;
    this.ui.setScope(this.scope, save.gun);
  }

  // ---------- cars ----------
  nearCar() {
    if (this.player.car) return null;
    let best = null;
    let bd = 4.8;
    for (const c of this.cars) {
      if (c.thief) continue;
      const d = dist(c.pos.x, c.pos.z, this.player.pos.x, this.player.pos.z);
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    return best;
  }

  toggleCar() {
    const pl = this.player;
    if (pl.dead) return;
    if (pl.car) {
      const c = pl.car;
      if (Math.abs(c.speed) > 12) {
        this.toast('Pehle car dheemi karo');
        return;
      }
      c.park();
      const lx = Math.cos(c.heading);
      const lz = -Math.sin(c.heading);
      pl.pos.set(c.pos.x + lx * (c.width / 2 + 0.9), 0, c.pos.z + lz * (c.width / 2 + 0.9));
      this.world.collide(pl.pos, 0.45);
      pl.pos.y = this.world.groundY(pl.pos.x, pl.pos.z);
      pl.heading = c.heading;
      pl.group.rotation.y = pl.heading;
      pl.group.visible = true;
      pl.car = null;
      c.lastUsed = this.time;
      this.camPitch = 0.12;
      this.audio.stopEngine();
      return;
    }
    const c = this.nearCar();
    if (!c) {
      this.toast('Koi car paas nahi');
      return;
    }
    if (this.scope) this.setScope(false);
    this.combat.cancelReload();
    c.ai = false;
    c.speed = 0;
    c.lastUsed = this.time;
    pl.car = c;
    pl.group.visible = false;
    this.lastDragT = -9;
    this.camPitch = 0.22;
  }

  callMyCar() {
    const pl = this.player;
    if (pl.car) {
      this.toast('Aap pehle se car mein hain');
      this.resume();
      return;
    }
    const old = this.cars.find((c) => c.owned);
    if (old) this.removeCar(old);
    const spec = CARS[save.car] || CARS.mehran;
    const car = new Car(this, spec.type, spec.color, spec);
    car.owned = true;
    const s = this.world.roadSpot(pl.pos.x, pl.pos.z);
    car.pos.set(s.x, 0, s.z);
    car.heading = s.heading;
    car.group.rotation.y = s.heading;
    car.park();
    this.cars.push(car);
    this.resume();
    this.toast(spec.name + ' sadak par aa gayi!');
  }

  removeCar(car) {
    if (this.player.car === car) return;
    this.scene.remove(car.group);
    this.cars = this.cars.filter((c) => c !== car);
  }

  onCarCrash(speed) {
    this.audio.hit();
    native.vibrate(30);
    if (speed > 20) this.player.hurt(4);
  }

  // ---------- combat & health ----------
  damagePlayer(n) {
    const pl = this.player;
    if (pl.dead) return;
    pl.hurt(n);
    this.audio.hit();
    this.ui.flashDamage();
    native.vibrate(40);
    if (pl.health <= 0) this.die();
  }

  onHit(killed, head, enemy) {
    this.ui.hitmark(killed, head);
    this.audio.hitmark(killed);
    if (killed && !enemy) this.toast('Aam shehri! Is ka koi inaam nahi');
  }

  onEnemyDown(e) {
    const bonus = e && e.boss ? 100 : 15;
    save.coins += bonus;
    save.xp += e && e.boss ? 25 : 4;
    persist();
    this.audio.coin();
  }

  die() {
    const pl = this.player;
    pl.dead = true;
    if (this.scope) this.setScope(false);
    this.combat.cancelReload();
    if (pl.car) {
      const c = pl.car;
      c.park();
      pl.pos.set(c.pos.x + Math.cos(c.heading) * 2, 0, c.pos.z - Math.sin(c.heading) * 2);
      this.world.collide(pl.pos, 0.45);
      pl.car = null;
      this.audio.stopEngine();
    }
    pl.group.visible = true;
    pl.p.inner.rotation.x = -Math.PI / 2;
    pl.p.inner.position.y = 0.2;
    this.missionLostByDeath = !!this.missions.active;
    if (this.missions.active) this.missions.cleanup(false);
    this.audio.fail();
    this.showDeath();
  }

  showDeath() {
    const buttons = [];
    if (native.isRewardedReady()) buttons.push({ label: 'Ad dekh kar yahin uth jao', cls: 'green', cb: () => this.watchRewarded('revive') });
    buttons.push({ label: 'Hospital se shuru karo (-' + HOSPITAL_FEE + ' coins)', cls: 'sec', cb: () => this.revive(true) });
    this.dialog({
      title: 'Aap zakhmi ho kar gir gaye!',
      text: this.missionLostByDeath ? 'Mission fail ho gaya. Ab kya karna hai?' : 'Ab kya karna hai?',
      buttons,
      back: () => this.revive(true),
    });
  }

  revive(hospital) {
    const pl = this.player;
    pl.dead = false;
    pl.health = 100;
    pl.p.inner.rotation.x = 0;
    pl.p.inner.position.y = 0;
    this.combat.ammo = {};
    if (hospital) {
      save.coins = Math.max(0, save.coins - HOSPITAL_FEE);
      persist();
      this.placeAtStart();
      for (const e of this.enemies) e.remove();
      this.enemies = [];
      this.toast('Hospital se chhutti mil gayi');
      this.maybeInterstitial();
    } else this.toast('Wapas aa gaye!');
  }

  // ---------- missions ----------
  showMissionOffer(d) {
    const stars = '★'.repeat(d.stars) + '☆'.repeat(5 - d.stars);
    this.dialog({
      title: d.title,
      text: d.intro,
      extra: '<div class="offer-meta"><span class="stars">' + stars + '</span><span class="pill gold"><i class="coin"></i>' + d.reward + '</span><span class="pill">+' + d.xp + ' XP</span></div>',
      buttons: [
        { label: 'Shuru karo', cls: 'green', cb: () => this.missions.start(d) },
        { label: 'Baad mein', cls: 'sec' },
      ],
      back: () => {},
    });
  }

  onMissionComplete(info) {
    const before = this.rank.level;
    save.coins += info.reward;
    save.xp += info.xp;
    if (info.story) save.story = Math.max(save.story, info.index + 1);
    else save.missions += 1;
    persist();
    this.lastMissionReward = info.reward;
    this.audio.success();
    const after = this.rank;
    const rankLine = after.level > before ? ' Naya rank: ' + after.name + '!' : '';
    const done = info.story && save.story >= STORY.length;
    const text = info.title + ': +' + info.reward + ' coins, +' + info.xp + ' XP.' + rankLine + (done ? ' Aap Karachi ke asli Bhai ban gaye!' : '');
    if (native.isRewardedInterstitialReady()) {
      // Rewarded interstitial needs an intro screen the player can opt out of.
      let n = 5;
      this.dialog({
        title: 'Shabash! Mission mukammal',
        text: text + ' Chhota sa ad dekho aur coins double karo!',
        extra: '<div class="muted">Ad shuru hoga</div><div class="count" id="riCount">5</div>',
        buttons: [{ label: 'Nahi shukriya', cls: 'sec', cb: () => this.maybeInterstitial() }],
        back: () => this.maybeInterstitial(),
      });
      this.ui.countTimer = setInterval(() => {
        n -= 1;
        const el = document.getElementById('riCount');
        if (el) el.textContent = String(n);
        if (n <= 0) {
          this.ui.closeDialog();
          this.adBusy = true;
          if (!native.showRewardedInterstitial('double')) this.adBusy = false;
        }
      }, 1000);
    } else {
      this.dialog({
        title: 'Shabash! Mission mukammal',
        text,
        buttons: [{ label: 'Aage chalo', cls: 'green', cb: () => this.maybeInterstitial() }],
        back: () => this.maybeInterstitial(),
      });
    }
  }

  onMissionFail(title, reason) {
    this.audio.fail();
    this.dialog({
      title: 'Mission fail',
      text: title + ': ' + reason,
      buttons: [{ label: 'Theek hai', cls: 'sec', cb: () => this.maybeInterstitial() }],
      back: () => this.maybeInterstitial(),
    });
  }

  // ---------- main loop ----------
  loop(t) {
    requestAnimationFrame((tt) => this.loop(tt));
    const dt = Math.min(0.05, Math.max(0, (t - this.last) / 1000));
    this.last = t;
    try {
      this.update(dt);
    } catch (e) {
      console.error(e);
    }
    this.sky.position.copy(this.camera.position);
    this.renderer.render(this.scene, this.camera);
  }

  update(dt) {
    const ui = this.ui;
    const playing = ui.screen === 'play' && !ui.dialogOpen && !this.adBusy;
    const ambient = ui.screen === 'menu';
    if (!playing && !ambient) {
      this.audio.stopEngine();
      return;
    }
    this.time += dt;
    this.world.update(dt);
    if (playing) {
      this.controlPlayer(dt);
      this.watchPerf(dt);
    }

    const obstacles = this.cars.map((c) => ({ x: c.pos.x, z: c.pos.z, car: c, isPlayer: c === this.player.car }));
    if (!this.player.car) obstacles.push({ x: this.player.pos.x, z: this.player.pos.z, car: null, isPlayer: true });
    for (const c of this.cars) if (c.ai) c.updateAI(dt, obstacles);
    for (const p of this.peds) p.update(dt);

    if (playing) {
      for (const e of this.enemies) e.update(dt);
      this.enemies = this.enemies.filter((e) => !e.gone);
      this.combat.update(dt);
      this.missions.update(dt);
      this.recycleCars(dt);
      this.manageCrowd(dt);
      this.updateTalk(dt);
      this.updateCamera(dt);
      ui.updateHUD(dt);
      if (this.player.car && save.sound) this.audio.engineUpdate(this.player.car.speed);
      else this.audio.stopEngine();
    } else {
      this.menuCamera(dt);
      ui.bubble(null);
    }
    this.updateSun();
  }

  updateSun() {
    const x = this.camera.position.x;
    const z = this.camera.position.z;
    this.sun.position.set(x + 60, 110, z + 45);
    this.sun.target.position.set(x, 0, z);
  }

  // Main menu: slow orbit close to the player so the selected character is visible.
  menuCamera(dt) {
    this.menuAngle += dt * 0.12;
    const pl = this.player;
    const r = 6.5;
    const tx = pl.pos.x;
    const tz = pl.pos.z;
    this.camera.fov = BASE_FOV;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(tx + Math.sin(this.menuAngle) * r - 2.5, 2.4, tz + Math.cos(this.menuAngle) * r);
    this.camera.lookAt(tx - 2.2, 1.3, tz);
    pl.p.aim = 0;
  }

  controlPlayer(dt) {
    const pl = this.player;
    const ui = this.ui;
    const st = ui.stick();
    const k = 0.0055 * save.sens * (this.scope ? this.camera.fov / BASE_FOV : 1);
    if (ui.input.camDX || ui.input.camDY) {
      this.camYaw -= ui.input.camDX * k;
      this.camPitch += ui.input.camDY * k;
      ui.input.camDX = 0;
      ui.input.camDY = 0;
      this.lastDragT = this.time;
    }
    this.camPitch = clamp(this.camPitch, -0.75, pl.car ? 0.6 : 0.85);
    if (pl.dead) return;
    if (pl.car) {
      const car = pl.car;
      car.updateDrive(dt, { throttle: st.y, steer: st.x }, this.world);
      car.pos.y = this.world.groundY(car.pos.x, car.pos.z);
      pl.update(dt, { x: 0, z: 0 }, this.world);
      this.carContacts(car);
      pl.pos.set(car.pos.x, 0, car.pos.z);
    } else {
      const fx = Math.sin(this.camYaw);
      const fz = Math.cos(this.camYaw);
      const slow = this.scope ? 0.45 : 1;
      const move = { x: (fx * st.y - fz * st.x) * slow, z: (fz * st.y + fx * st.x) * slow };
      pl.lockHeading = this.scope || ui.input.fire;
      if (pl.lockHeading) {
        pl.heading = this.camYaw;
        pl.p.pitch = this.camPitch * 0.8;
      }
      pl.update(dt, move, this.world);
      for (const c of this.cars) {
        const d = dist(c.pos.x, c.pos.z, pl.pos.x, pl.pos.z);
        const min = c.width * 0.5 + 0.5;
        if (d < min && d > 1e-4) {
          pl.pos.x = c.pos.x + ((pl.pos.x - c.pos.x) / d) * min;
          pl.pos.z = c.pos.z + ((pl.pos.z - c.pos.z) / d) * min;
          if (c.ai && c.speed > 5) this.damagePlayer(6);
        }
      }
      this.world.collide(pl.pos, 0.45);
      pl.pos.y = this.world.groundY(pl.pos.x, pl.pos.z);
      if (ui.input.fire) this.combat.fire();
    }
  }

  carContacts(car) {
    const sp = Math.abs(car.speed);
    for (const c of this.cars) {
      if (c === car) continue;
      const d = dist(c.pos.x, c.pos.z, car.pos.x, car.pos.z);
      const min = (car.radius + c.radius) * 0.72;
      if (d < min && d > 1e-4) {
        const nx = (car.pos.x - c.pos.x) / d;
        const nz = (car.pos.z - c.pos.z) / d;
        car.pos.x += nx * (min - d);
        car.pos.z += nz * (min - d);
        if (sp > 6) this.onCarCrash(sp);
        car.speed *= 0.4;
        if (c.ai) c.speed = 0;
      }
    }
    if (sp > 3) {
      for (const p of this.peds) {
        if (p.state === 'down' || p.state === 'dead' || !p.group.visible) continue;
        if (dist(p.pos.x, p.pos.z, car.pos.x, car.pos.z) < car.radius * 0.7 + 0.4) {
          p.knock();
          car.speed *= 0.85;
        }
      }
      for (const e of this.enemies) {
        if (!e.alive) continue;
        if (dist(e.pos.x, e.pos.z, car.pos.x, car.pos.z) < car.radius * 0.7 + 0.4 && sp > 6) e.damage(70);
      }
    }
  }

  recycleCars(dt) {
    this.recycleT -= dt;
    if (this.recycleT > 0) return;
    this.recycleT = 2;
    for (const c of this.cars) {
      if (c.ai || c.thief || c.owned || c.mission || c === this.player.car) continue;
      if (dist(c.pos.x, c.pos.z, this.player.x, this.player.z) > 150) this.placeTraffic(c, 70, 170);
    }
  }

  updateTalk(dt) {
    const pl = this.player;
    if (this.talk) {
      this.talk.t -= dt;
      const p = this.talk.ped;
      if (this.talk.t <= 0 || p.state === 'dead' || dist(p.pos.x, p.pos.z, pl.x, pl.z) > 12) {
        this.talk = null;
        this.ui.bubble(null);
      } else {
        const v = new THREE.Vector3(p.pos.x, p.pos.y + 2.4, p.pos.z).project(this.camera);
        if (v.z > 1) this.ui.bubble(null);
        else this.ui.bubble(this.talk.text, ((v.x + 1) / 2) * window.innerWidth, ((1 - v.y) / 2) * window.innerHeight);
      }
      return;
    }
    this.talkScan -= dt;
    if (this.talkScan > 0 || pl.car || pl.dead || this.scope) return;
    this.talkScan = 0.5;
    for (const p of this.peds) {
      if (p.talkCd > 0) continue;
      if (dist(p.pos.x, p.pos.z, pl.pos.x, pl.pos.z) < 4.5 && p.talkTo(pl.pos.x, pl.pos.z)) {
        p.talkCd = 25;
        this.talk = { ped: p, t: 3, text: pick(NPC_LINES) };
        break;
      }
    }
  }

  updateCamera(dt) {
    const pl = this.player;
    const car = pl.car;
    const cam = this.camera;
    if (car && this.time - this.lastDragT > 1.2 && Math.abs(car.speed) > 1) {
      const target = car.speed < -1 ? car.heading + Math.PI : car.heading;
      this.camYaw += angleDiff(this.camYaw, target) * Math.min(1, dt * 2.2);
      this.camPitch += (0.22 - this.camPitch) * Math.min(1, dt * 1.5);
    }
    const yaw = this.camYaw;
    const pitch = this.camPitch;
    const cp = Math.cos(pitch);
    const fx = Math.sin(yaw) * cp;
    const fy = -Math.sin(pitch);
    const fz = Math.cos(yaw) * cp;
    if (!car && this.scope) {
      // first-person through the scope
      const ex = pl.pos.x + Math.sin(yaw) * 0.25;
      const ez = pl.pos.z + Math.cos(yaw) * 0.25;
      cam.position.set(ex, pl.pos.y + 1.7, ez);
      cam.lookAt(ex + fx, pl.pos.y + 1.7 + fy, ez + fz);
      return;
    }
    // over-the-shoulder (on foot) or chase camera (car)
    const rx = -Math.cos(yaw);
    const rz = Math.sin(yaw);
    const side = car ? 0 : 0.75;
    const px = pl.x + rx * side;
    const pz = pl.z + rz * side;
    const py = car ? 2.2 : pl.pos.y + 1.65;
    const back = car ? 9 : 3.8;
    let cx = px - fx * back;
    let cz = pz - fz * back;
    const frac = this.world.cameraClip(px, pz, cx, cz);
    const d = clamp(back * frac - 0.35, 1.2, back);
    cx = px - fx * d;
    cz = pz - fz * d;
    const cy = Math.max(0.5, py - fy * d + (car ? 1.2 : 0.15));
    cam.position.set(cx, cy, cz);
    cam.lookAt(cx + fx * 10, cy + fy * 10, cz + fz * 10);
  }
}

function boot() {
  try {
    new Game();
    // keep the logo splash on screen a moment
    setTimeout(() => document.getElementById('loading').classList.add('hide'), 1200);
  } catch (e) {
    console.error(e);
    const l = document.getElementById('loading');
    l.innerHTML = '<div style="padding:20px;text-align:center">Game shuru nahi ho saki. Phone WebGL support nahi karta.<br><small>' + String(e && e.message) + '</small></div>';
  }
}

// Let the logo splash paint first, then build the city.
const start = () => setTimeout(boot, 80);
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();
