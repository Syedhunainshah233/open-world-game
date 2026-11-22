import * as THREE from 'three';
import { N, CARS, GUNS, GUN_ORDER, TRAFFIC_COLORS, TRAFFIC_STATS, NPC_LINES, REWARDED_COINS, HOSPITAL_FEE, HEALTH_KIT_PRICE } from './config.js';
import { World } from './world.js';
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

const SKY = '#9fd6f4';
const POLICY_URL = 'https://syedhunainshah233.github.io/karachi-mafia/privacy.html';
const INTERSTITIAL_GAP = 90; // seconds between full-screen ads we trigger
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
    this.camYaw = Math.PI / 2;
    this.lastDragT = -9;
    this.menuAngle = 0;
    this.talk = null;
    this.talkScan = 0;
    this.recycleT = 0;
    this.lastMissionReward = 0;
    this.scope = false;
    this.crowdT = 0;

    const canvas = document.getElementById('c');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(SKY);
    this.scene.fog = new THREE.Fog(SKY, 50, 190);
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.5, 240);
    this.scene.add(new THREE.HemisphereLight('#e8f4ff', '#5d6b4a', 1.7));
    const sun = new THREE.DirectionalLight('#fff1d6', 1.5);
    sun.position.set(60, 100, 35);
    this.scene.add(sun);

    this.world = new World(this.scene);
    this.player = new Player(this.scene);
    this.cars = [];
    this.peds = [];
    this.enemies = [];
    this.combat = new Combat(this);
    this.missions = new Missions(this);
    this.ui = new UI(this);

    this.spawnTraffic(28);
    this.spawnPeds(60);
    this.placeAtStart();
    this.applyGfx();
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
      const car = new Car(this, pick(['small', 'sedan', 'sedan', 'small', 'sports']), pick(TRAFFIC_COLORS), TRAFFIC_STATS);
      this.placeTraffic(car, 0, Infinity);
      this.cars.push(car);
    }
  }

  placeTraffic(car, minD, maxD) {
    for (let tries = 0; tries < 60; tries++) {
      const i = Math.floor(Math.random() * (N + 1));
      const j = Math.floor(Math.random() * (N + 1));
      car.setAI(i, j, Math.floor(Math.random() * 4));
      const d = dist(car.pos.x, car.pos.z, this.player.x, this.player.z);
      const clear = this.cars.every((c) => c === car || dist(c.pos.x, c.pos.z, car.pos.x, car.pos.z) > 10);
      if (d > minD && d < maxD && clear) return;
    }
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
      p.group.visible = dist(p.pos.x, p.pos.z, px, pz) < 110;
    }
    for (const c of this.cars) {
      if (!c.ai || c.thief) continue;
      if (dist(c.pos.x, c.pos.z, px, pz) > 200) this.placeTraffic(c, 70, 160);
    }
  }

  spawnPeds(n) {
    const blocks = this.world.blocks.filter((b) => b.type !== 'monument');
    for (let k = 0; k < n; k++) this.peds.push(new Ped(this, blocks[Math.floor(Math.random() * blocks.length)]));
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
  }

  applyGfx() {
    const high = save.gfx === 'high';
    const dpr = window.devicePixelRatio || 1;
    this.renderer.setPixelRatio(high ? Math.min(dpr, 1.75) : Math.min(dpr, 1));
    this.scene.fog.near = high ? 80 : 50;
    this.scene.fog.far = high ? 300 : 190;
    this.camera.far = high ? 320 : 210;
    this.camera.updateProjectionMatrix();
    this.resize();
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
    this.ui.toast(this.player.car ? 'Chalo!' : 'Peela nishan dhoondo, mission wahan hai');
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
    if (ui.screen === 'play') this.pause();
    else if (ui.screen === 'pause') this.resume();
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
  toggleGfx() {
    save.gfx = save.gfx === 'high' ? 'low' : 'high';
    persist();
    this.applyGfx();
    this.ui.refreshSettings();
  }

  toggleSound() {
    save.sound = !save.sound;
    persist();
    this.audio.setEnabled(save.sound);
    this.ui.refreshSettings();
  }

  buyCar(id) {
    const c = CARS[id];
    if (save.cars.includes(id) || save.coins < c.price) return;
    save.coins -= c.price;
    save.cars.push(id);
    save.car = id;
    persist();
    this.audio.coin();
    this.toast(c.name + ' aap ki ho gayi!');
    this.ui.renderShop();
  }

  selectCar(id) {
    if (!save.cars.includes(id)) return;
    save.car = id;
    persist();
    this.ui.renderShop();
  }

  buyGun(id) {
    const gn = GUNS[id];
    if (save.guns.includes(id) || save.coins < gn.price) return;
    save.coins -= gn.price;
    save.guns.push(id);
    save.gun = id;
    persist();
    this.audio.coin();
    this.toast(gn.name + ' khareed li!');
    this.ui.renderShop();
  }

  selectGun(id) {
    if (!save.guns.includes(id)) return;
    save.gun = id;
    persist();
    this.ui.renderShop();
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
    save.gun = owned[(i + 1) % owned.length];
    persist();
    this.toast(GUNS[save.gun].name);
  }

  horn() {
    this.audio.horn();
  }

  toggleScope() {
    if (this.player.car || this.player.dead) return;
    this.setScope(!this.scope);
  }

  setScope(on) {
    this.scope = !!on;
    this.camera.fov = this.scope ? 34 : 62;
    this.camera.updateProjectionMatrix();
    if (this.scope) this.player.heading = this.camYaw;
    if (!this.player.car) this.player.group.visible = !this.scope;
    this.ui.setScope(this.scope);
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
      this.audio.stopEngine();
      return;
    }
    const c = this.nearCar();
    if (!c) {
      this.toast('Koi car paas nahi');
      return;
    }
    if (this.scope) this.setScope(false);
    c.ai = false;
    c.speed = 0;
    c.lastUsed = this.time;
    pl.car = c;
    pl.group.visible = false;
    this.lastDragT = -9;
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
    native.vibrate(40);
    if (pl.health <= 0) this.die();
  }

  onEnemyDown() {
    save.coins += 15;
    persist();
    this.audio.coin();
  }

  die() {
    const pl = this.player;
    pl.dead = true;
    if (this.scope) this.setScope(false);
    if (pl.car) {
      const c = pl.car;
      c.park();
      pl.pos.set(c.pos.x + Math.cos(c.heading) * 2, 0, c.pos.z - Math.sin(c.heading) * 2);
      this.world.collide(pl.pos, 0.45);
      pl.car = null;
      pl.group.visible = true;
      this.audio.stopEngine();
    }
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
    if (hospital) {
      save.coins = Math.max(0, save.coins - HOSPITAL_FEE);
      persist();
      this.placeAtStart();
      for (const e of this.enemies) e.remove();
      this.enemies = [];
      this.toast('Hospital se chhutti mil gayi');
    } else this.toast('Wapas aa gaye!');
  }

  // ---------- missions ----------
  showMissionOffer(d) {
    this.dialog({
      title: d.title,
      text: d.intro,
      extra: '<div class="coins" style="justify-content:center;margin-bottom:12px"><span class="coin"></span>Inaam: ' + d.reward + ' coins</div>',
      buttons: [
        { label: 'Shuru karo', cls: 'green', cb: () => this.missions.start(d.type) },
        { label: 'Baad mein', cls: 'sec' },
      ],
      back: () => {},
    });
  }

  onMissionComplete(title, reward) {
    save.coins += reward;
    save.missions += 1;
    persist();
    this.lastMissionReward = reward;
    this.audio.success();
    if (native.isRewardedInterstitialReady()) {
      // Rewarded interstitial needs an intro screen the player can opt out of.
      let n = 5;
      this.dialog({
        title: 'Shabash! Mission mukammal',
        text: title + ': +' + reward + ' coins. Ek chhota sa ad dekho aur coins double karo!',
        extra: '<div class="muted">Ad shuru hoga</div><div class="count" id="riCount">5</div>',
        buttons: [{ label: 'Nahi shukriya', cls: 'sec', cb: () => {} }],
        back: () => {},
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
        text: title + ': +' + reward + ' coins',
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
    if (playing) this.controlPlayer(dt);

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
      this.menuAngle += dt * 0.06;
      const r = 150;
      this.camera.position.set(Math.cos(this.menuAngle) * r, 70, Math.sin(this.menuAngle) * r);
      this.camera.lookAt(0, 0, 0);
      ui.bubble(null);
    }
  }

  controlPlayer(dt) {
    const pl = this.player;
    const ui = this.ui;
    const st = ui.stick();
    if (ui.input.camDX) {
      this.camYaw -= ui.input.camDX * (this.scope ? 0.0028 : 0.0065);
      ui.input.camDX = 0;
      this.lastDragT = this.time;
    }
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
      const k = this.scope ? 0.45 : 1;
      const move = { x: (fx * st.y - fz * st.x) * k, z: (fz * st.y + fx * st.x) * k };
      pl.update(dt, move, this.world);
      if (this.scope) {
        pl.heading = this.camYaw;
        pl.group.rotation.y = this.camYaw;
      }
      // cars are solid when walking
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
        if (p.state === 'down') continue;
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
      if (c.ai || c.thief || c.owned || c === this.player.car) continue;
      if (dist(c.pos.x, c.pos.z, this.player.x, this.player.z) > 150) this.placeTraffic(c, 70, 160);
    }
  }

  updateTalk(dt) {
    const pl = this.player;
    if (this.talk) {
      this.talk.t -= dt;
      const p = this.talk.ped;
      if (this.talk.t <= 0 || dist(p.pos.x, p.pos.z, pl.x, pl.z) > 12) {
        this.talk = null;
        this.ui.bubble(null);
      } else {
        const v = new THREE.Vector3(p.pos.x, p.pos.y + 2.3, p.pos.z).project(this.camera);
        if (v.z > 1) this.ui.bubble(null);
        else this.ui.bubble(this.talk.text, ((v.x + 1) / 2) * window.innerWidth, ((1 - v.y) / 2) * window.innerHeight);
      }
      return;
    }
    this.talkScan -= dt;
    if (this.talkScan > 0 || pl.car || pl.dead) return;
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
    if (car && this.time - this.lastDragT > 1.2 && Math.abs(car.speed) > 1) {
      const target = car.speed < -1 ? car.heading + Math.PI : car.heading;
      this.camYaw += angleDiff(this.camYaw, target) * Math.min(1, dt * 2.2);
    }
    if (this.scope && !car) {
      const fx = Math.sin(this.camYaw);
      const fz = Math.cos(this.camYaw);
      const hy = pl.pos.y + 1.65;
      this.camera.position.set(pl.pos.x - fx * 0.2, hy, pl.pos.z - fz * 0.2);
      this.camera.lookAt(pl.pos.x + fx * 40, hy - 0.45, pl.pos.z + fz * 40);
      return;
    }
    const tx = pl.x;
    const tz = pl.z;
    const ty = car ? 1.4 : pl.pos.y + 1.6;
    const distBack = car ? 10.5 : 6.5;
    const height = car ? 4.6 : 3.2;
    const fx = Math.sin(this.camYaw);
    const fz = Math.cos(this.camYaw);
    let cx = tx - fx * distBack;
    let cz = tz - fz * distBack;
    const frac = this.world.cameraClip(tx, tz, cx, cz);
    const d = clamp(distBack * frac - 0.6, 2.2, distBack);
    cx = tx - fx * d;
    cz = tz - fz * d;
    this.camera.position.set(cx, ty + height * (d / distBack) + 0.4, cz);
    this.camera.lookAt(tx + fx * 2, ty, tz + fz * 2);
  }
}

function boot() {
  try {
    new Game();
    document.getElementById('loading').classList.add('hide');
  } catch (e) {
    console.error(e);
    const l = document.getElementById('loading');
    l.innerHTML = '<div style="padding:20px;text-align:center">Game shuru nahi ho saki. Phone WebGL support nahi karta.<br><small>' + String(e && e.message) + '</small></div>';
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
