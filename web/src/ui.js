import { GUNS, CARS, GUN_ORDER, CAR_ORDER, REWARDED_COINS, HEALTH_KIT_PRICE } from './config.js';
import { formatTime, clamp } from './util.js';

const $ = (id) => document.getElementById(id);

export class UI {
  constructor(game) {
    this.game = game;
    this.input = { jx: 0, jy: 0, fire: false, camDX: 0, keys: new Set() };
    this.screen = 'loading';
    this.mapCtx = $('map').getContext('2d');
    this.toastT = 0;
    this.shopTab = 'cars';
    this.rewardPoll = 0;
    this.bindControls();
    this.bindMenus();
  }

  // ---------- screens ----------
  show(name) {
    this.screen = name;
    for (const id of ['loading', 'menu', 'pause', 'shop', 'settings']) $(id).classList.toggle('hide', id !== name);
    $('hud').classList.toggle('hide', name !== 'play');
    if (name !== 'play') this.resetInput();
    if (name === 'menu') this.refreshMenu();
    if (name === 'shop') this.renderShop();
    if (name === 'settings') this.refreshSettings();
    this.game.onScreen(name);
  }

  resetInput() {
    this.input.jx = 0;
    this.input.jy = 0;
    this.input.fire = false;
    this.input.camDX = 0;
    $('joyBase').classList.add('hide');
    this.joyId = null;
    this.camId = null;
    $('btnFire').classList.remove('on');
  }

  dialog({ title, text, buttons = [], extra = '' }) {
    $('dTitle').textContent = title;
    $('dText').textContent = text;
    $('dExtra').innerHTML = extra;
    const box = $('dBtns');
    box.innerHTML = '';
    for (const b of buttons) {
      const el = document.createElement('button');
      el.className = 'btn ' + (b.cls || '');
      el.textContent = b.label;
      el.addEventListener('click', () => {
        this.game.audio.click();
        if (!b.keep) this.closeDialog();
        b.cb && b.cb();
      });
      box.appendChild(el);
    }
    $('dialog').classList.remove('hide');
    this.dialogOpen = true;
    this.resetInput();
  }

  closeDialog() {
    $('dialog').classList.add('hide');
    this.dialogOpen = false;
    if (this.countTimer) {
      clearInterval(this.countTimer);
      this.countTimer = null;
    }
  }

  toast(text) {
    const t = $('toast');
    t.textContent = text;
    t.classList.add('on');
    this.toastT = 2.2;
  }

  // ---------- controls ----------
  bindControls() {
    const zone = $('joyZone');
    const base = $('joyBase');
    const knob = $('joyKnob');
    const R = 50;
    zone.addEventListener('pointerdown', (e) => {
      if (this.joyId != null) return;
      this.joyId = e.pointerId;
      zone.setPointerCapture(e.pointerId);
      this.joyX = e.clientX;
      this.joyY = e.clientY;
      base.style.left = e.clientX + 'px';
      base.style.top = e.clientY - zone.getBoundingClientRect().top + 'px';
      knob.style.transform = 'translate(0,0)';
      base.classList.remove('hide');
      this.game.audio.unlock();
      e.preventDefault();
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joyId) return;
      let dx = e.clientX - this.joyX;
      let dy = e.clientY - this.joyY;
      const d = Math.hypot(dx, dy);
      if (d > R) {
        dx = (dx / d) * R;
        dy = (dy / d) * R;
      }
      knob.style.transform = `translate(${dx}px,${dy}px)`;
      this.input.jx = dx / R;
      this.input.jy = -dy / R;
    });
    const joyEnd = (e) => {
      if (e.pointerId !== this.joyId) return;
      this.joyId = null;
      this.input.jx = 0;
      this.input.jy = 0;
      base.classList.add('hide');
    };
    zone.addEventListener('pointerup', joyEnd);
    zone.addEventListener('pointercancel', joyEnd);

    // Camera drag anywhere on the 3D view
    const cv = $('c');
    cv.addEventListener('pointerdown', (e) => {
      this.game.audio.unlock();
      if (this.screen !== 'play' || this.camId != null) return;
      this.camId = e.pointerId;
      this.camX = e.clientX;
      cv.setPointerCapture(e.pointerId);
    });
    cv.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.camId) return;
      this.input.camDX += e.clientX - this.camX;
      this.camX = e.clientX;
    });
    const camEnd = (e) => {
      if (e.pointerId === this.camId) this.camId = null;
    };
    cv.addEventListener('pointerup', camEnd);
    cv.addEventListener('pointercancel', camEnd);

    const fire = $('btnFire');
    fire.addEventListener('pointerdown', (e) => {
      this.input.fire = true;
      fire.classList.add('on');
      fire.setPointerCapture(e.pointerId);
      this.game.audio.unlock();
      e.preventDefault();
    });
    const fireEnd = () => {
      this.input.fire = false;
      fire.classList.remove('on');
    };
    fire.addEventListener('pointerup', fireEnd);
    fire.addEventListener('pointercancel', fireEnd);

    const tap = (id, fn) => $(id).addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.game.audio.unlock();
      fn();
    });
    tap('btnCar', () => this.game.toggleCar());
    tap('btnGun', () => this.game.nextGun());
    tap('btnHorn', () => this.game.horn());
    tap('btnAim', () => this.game.toggleScope());
    tap('btnPause', () => this.game.pause());
    $('rewardBtn').addEventListener('click', () => this.game.watchRewarded('coins'));

    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      this.input.keys.add(k);
      if (this.screen !== 'play' || this.dialogOpen) {
        if (k === 'escape') this.game.onBack();
        return;
      }
      if (k === 'f' || k === 'e') this.game.toggleCar();
      else if (k === 'q') this.game.nextGun();
      else if (k === 'h') this.game.horn();
      else if (k === 'r') this.game.toggleScope();
      else if (k === 'escape' || k === 'p') this.game.pause();
      else if (k === ' ') this.input.fire = true;
    });
    window.addEventListener('keyup', (e) => {
      const k = e.key.toLowerCase();
      this.input.keys.delete(k);
      if (k === ' ') this.input.fire = false;
    });
    window.addEventListener('blur', () => this.input.keys.clear());
  }

  // Joystick or keyboard, as {x: right, y: forward} in -1..1
  stick() {
    const k = this.input.keys;
    let x = this.input.jx;
    let y = this.input.jy;
    if (k.has('w') || k.has('arrowup')) y = 1;
    if (k.has('s') || k.has('arrowdown')) y = -1;
    if (k.has('a') || k.has('arrowleft')) x = -1;
    if (k.has('d') || k.has('arrowright')) x = 1;
    return { x, y };
  }

  bindMenus() {
    const g = this.game;
    const click = (id, fn) => $(id).addEventListener('click', () => {
      g.audio.unlock();
      g.audio.click();
      fn();
    });
    click('mPlay', () => g.play());
    click('mShop', () => this.openShop('menu'));
    click('mSettings', () => this.openSettings('menu'));
    click('mLogin', () => g.signIn());
    click('pResume', () => g.resume());
    click('pCar', () => g.callMyCar());
    click('pShop', () => this.openShop('pause'));
    click('pSettings', () => this.openSettings('pause'));
    click('pMenu', () => g.toMenu());
    click('shopBack', () => this.show(this.backTo || 'menu'));
    click('setBack', () => this.show(this.backTo || 'menu'));
    click('sGfx', () => g.toggleGfx());
    click('sSound', () => g.toggleSound());
    click('sPrivacyOpt', () => g.native.showPrivacyOptions());
    click('sPolicy', () => g.openPolicy());
    click('sLogout', () => g.signOut());
    for (const b of document.querySelectorAll('.tabs .btn')) {
      b.addEventListener('click', () => {
        g.audio.click();
        this.shopTab = b.dataset.tab;
        this.renderShop();
      });
    }
  }

  openShop(from) {
    this.backTo = from;
    this.show('shop');
  }

  openSettings(from) {
    this.backTo = from;
    this.show('settings');
  }

  refreshMenu() {
    const s = this.game.save;
    for (const el of document.querySelectorAll('.coinAll')) el.textContent = s.coins;
    $('mDone').textContent = s.missions ? 'Missions mukammal: ' + s.missions : '';
    const u = s.user;
    $('mLogin').classList.toggle('hide', !!u);
    const box = $('mUser');
    box.classList.toggle('hide', !u);
    if (u) {
      box.innerHTML = '';
      if (u.photo) {
        const img = document.createElement('img');
        img.src = u.photo;
        img.onerror = () => img.remove();
        box.appendChild(img);
      }
      const span = document.createElement('span');
      span.textContent = 'Salaam, ' + (u.name || u.email || 'Player') + '!';
      box.appendChild(span);
    }
  }

  refreshSettings() {
    const s = this.game.save;
    $('sGfx').textContent = 'Graphics: ' + (s.gfx === 'high' ? 'High' : 'Low');
    $('sSound').textContent = 'Sound: ' + (s.sound ? 'On' : 'Off');
    $('sLogout').classList.toggle('hide', !s.user);
    $('sPrivacyOpt').classList.toggle('hide', !this.game.native.isPrivacyOptionsRequired());
  }

  renderShop() {
    const g = this.game;
    const s = g.save;
    for (const el of document.querySelectorAll('.coinAll')) el.textContent = s.coins;
    for (const b of document.querySelectorAll('.tabs .btn')) b.classList.toggle('on', b.dataset.tab === this.shopTab);
    const list = $('shopList');
    list.innerHTML = '';
    const row = (name, sub, label, cls, disabled, cb) => {
      const d = document.createElement('div');
      d.className = 'item';
      const n = document.createElement('div');
      n.className = 'nm';
      n.textContent = name;
      const sm = document.createElement('small');
      sm.textContent = sub;
      n.appendChild(sm);
      const b = document.createElement('button');
      b.className = 'btn small ' + cls;
      b.textContent = label;
      b.disabled = !!disabled;
      b.addEventListener('click', () => {
        g.audio.click();
        cb();
      });
      d.append(n, b);
      list.appendChild(d);
    };
    if (this.shopTab === 'cars') {
      for (const id of CAR_ORDER) {
        const c = CARS[id];
        const owned = s.cars.includes(id);
        const sub = 'Top speed ' + Math.round(c.max * 3.6) + ' km/h';
        if (owned) row(c.name, sub, s.car === id ? 'Selected' : 'Select', 'green', s.car === id, () => g.selectCar(id));
        else row(c.name, sub, c.price + ' coins', '', s.coins < c.price, () => g.buyCar(id));
      }
    } else if (this.shopTab === 'guns') {
      for (const id of GUN_ORDER) {
        const gn = GUNS[id];
        const owned = s.guns.includes(id);
        const sub = 'Damage ' + gn.dmg * gn.pellets + ' · Range ' + gn.range + 'm';
        if (owned) row(gn.name, sub, s.gun === id ? 'Selected' : 'Select', 'green', s.gun === id, () => g.selectGun(id));
        else row(gn.name, sub, gn.price + ' coins', '', s.coins < gn.price, () => g.buyGun(id));
      }
    } else {
      row('Free coins', 'Chhota sa ad dekho, ' + REWARDED_COINS + ' coins lo', 'Ad dekho', 'green', !g.native.isRewardedReady(), () => g.watchRewarded('coins'));
      row('Health kit', 'Health poori karo', HEALTH_KIT_PRICE + ' coins', '', s.coins < HEALTH_KIT_PRICE || g.player.health >= 100, () => g.buyHealth());
    }
  }

  // ---------- HUD ----------
  setMission(m) {
    $('mission').classList.toggle('hide', !m);
    if (!m) return;
    $('mTitle').textContent = m.title;
    $('mObj').textContent = m.objective;
    $('mTime').textContent = m.timer != null ? formatTime(m.timer) : '';
    $('mTime').style.color = m.timer != null && m.timer < 15 ? '#ff6b6b' : '#fff';
    $('catch').classList.toggle('hide', m.catch == null);
    if (m.catch != null) $('catch').firstElementChild.style.width = Math.round(clamp(m.catch, 0, 1) * 100) + '%';
  }

  updateHUD(dt) {
    const g = this.game;
    const pl = g.player;
    $('hp').firstElementChild.style.width = Math.round(pl.health) + '%';
    $('coinTxt').textContent = g.save.coins;
    $('gunTxt').textContent = GUNS[g.save.gun].name;
    const car = pl.car;
    $('speed').classList.toggle('hide', !car);
    if (car) $('speed').textContent = Math.round(Math.abs(car.speed) * 3.6) + ' km/h';
    $('btnFire').classList.toggle('hide', !!car);
    $('btnGun').classList.toggle('hide', !!car);
    $('btnHorn').classList.toggle('hide', !car);
    $('btnAim').classList.toggle('hide', !!car);
    $('btnCar').textContent = car ? 'UTRO' : 'CAR';
    $('btnCar').style.opacity = car || g.nearCar() ? '1' : '0.45';
    if (this.toastT > 0) {
      this.toastT -= dt;
      if (this.toastT <= 0) $('toast').classList.remove('on');
    }
    this.rewardPoll -= dt;
    if (this.rewardPoll <= 0) {
      this.rewardPoll = 1;
      $('rewardBtn').classList.toggle('hide', !(g.native.isRewardedReady() && g.time - g.lastRewardAt > 45));
    }
    this.drawMap();
  }

  drawMap() {
    const g = this.game;
    const ctx = this.mapCtx;
    const w = g.world;
    const S = 118;
    const pxPerM = 0.66;
    const rot = Math.PI + g.camYaw;
    const px = g.player.x;
    const pz = g.player.z;
    ctx.save();
    ctx.fillStyle = '#2f7fb5';
    ctx.fillRect(0, 0, S, S);
    ctx.translate(S / 2, S / 2);
    ctx.rotate(rot);
    const k = pxPerM * w.mapOrigin.s;
    ctx.scale(k, k);
    ctx.drawImage(w.minimapImage, -(px - w.mapOrigin.x) / w.mapOrigin.s, -(pz - w.mapOrigin.z) / w.mapOrigin.s);
    ctx.restore();
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const toScreen = (x, z, clampR) => {
      const dx = (x - px) * pxPerM;
      const dz = (z - pz) * pxPerM;
      let sx = dx * cos - dz * sin;
      let sy = dx * sin + dz * cos;
      const d = Math.hypot(sx, sy);
      if (clampR && d > clampR) {
        sx = (sx / d) * clampR;
        sy = (sy / d) * clampR;
      }
      return [S / 2 + sx, S / 2 + sy, d];
    };
    for (const e of g.enemies) {
      if (!e.alive) continue;
      const [sx, sy, d] = toScreen(e.pos.x, e.pos.z, 0);
      if (d < 56) {
        ctx.fillStyle = '#ff3b3b';
        ctx.beginPath();
        ctx.arc(sx, sy, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (const p of g.missions.poi()) {
      const [sx, sy] = toScreen(p.x, p.z, 50);
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(sx, sy, p.r + 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.c;
      ctx.beginPath();
      ctx.arc(sx, sy, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    const h = g.player.car ? g.player.car.heading : g.player.heading;
    const fx = Math.sin(h);
    const fz = Math.cos(h);
    const ang = Math.atan2(fx * sin + fz * cos, fx * cos - fz * sin);
    ctx.save();
    ctx.translate(S / 2, S / 2);
    ctx.rotate(ang);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(-5, -5);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  setScope(on) {
    $('cross').classList.toggle('hide', !on);
    $('btnAim').textContent = on ? 'BAND' : 'AIM';
    $('btnAim').classList.toggle('on', on);
  }

  bubble(text, x, y) {
    const b = $('bubble');
    if (!text) {
      b.classList.add('hide');
      return;
    }
    b.textContent = text;
    b.style.left = x + 'px';
    b.style.top = y + 'px';
    b.classList.remove('hide');
  }
}
