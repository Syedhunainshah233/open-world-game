import { GUNS, CARS, CHARACTERS, GUN_ORDER, CAR_ORDER, CHAR_ORDER, STORY, REWARDED_COINS, HEALTH_KIT_PRICE } from './config.js';
import { formatTime, clamp } from './util.js';

const $ = (id) => document.getElementById(id);
const ARC = 125.7;

export class UI {
  constructor(game) {
    this.game = game;
    this.input = { jx: 0, jy: 0, fire: false, camDX: 0, camDY: 0, keys: new Set() };
    this.screen = 'loading';
    this.mapCtx = $('map').getContext('2d');
    this.toastT = 0;
    this.shopTab = 'chars';
    this.rewardPoll = 0;
    this.fireIds = new Set();
    this.bindControls();
    this.bindMenus();
  }

  // ---------- screens ----------
  show(name) {
    this.screen = name;
    for (const id of ['menu', 'pause', 'shop', 'settings']) $(id).classList.toggle('hide', id !== name);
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
    this.input.camDY = 0;
    this.fireIds.clear();
    $('joyBase').classList.add('hide');
    $('joyHint').classList.remove('hide');
    this.joyId = null;
    this.camId = null;
    $('btnFire').classList.remove('on');
    $('btnFireL').classList.remove('on');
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

  hitmark(kill, head) {
    const h = $('hitm');
    h.className = '';
    void h.offsetWidth; // restart the animation
    h.className = 'on' + (kill ? ' kill' : head ? ' head' : '');
  }

  flashDamage() {
    const d = $('dmg');
    d.classList.add('on');
    clearTimeout(this.dmgT);
    this.dmgT = setTimeout(() => d.classList.remove('on'), 60);
  }

  // ---------- controls ----------
  bindControls() {
    const zone = $('joyZone');
    const base = $('joyBase');
    const knob = $('joyKnob');
    const R = 52;
    zone.addEventListener('pointerdown', (e) => {
      if (this.joyId != null) return;
      this.joyId = e.pointerId;
      zone.setPointerCapture(e.pointerId);
      this.joyX = e.clientX;
      this.joyY = e.clientY;
      const r = zone.getBoundingClientRect();
      base.style.left = e.clientX - r.left + 'px';
      base.style.top = e.clientY - r.top + 'px';
      knob.style.transform = 'translate(0,0)';
      base.classList.remove('hide');
      $('joyHint').classList.add('hide');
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
      $('joyHint').classList.remove('hide');
    };
    zone.addEventListener('pointerup', joyEnd);
    zone.addEventListener('pointercancel', joyEnd);

    // Swipe anywhere on the 3D view to look/aim (left-right and up-down)
    const cv = $('c');
    cv.addEventListener('pointerdown', (e) => {
      this.game.audio.unlock();
      if (this.screen !== 'play' || this.camId != null) return;
      this.camId = e.pointerId;
      this.camX = e.clientX;
      this.camY = e.clientY;
      cv.setPointerCapture(e.pointerId);
    });
    cv.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.camId) return;
      this.input.camDX += e.clientX - this.camX;
      this.input.camDY += e.clientY - this.camY;
      this.camX = e.clientX;
      this.camY = e.clientY;
    });
    const camEnd = (e) => {
      if (e.pointerId === this.camId) this.camId = null;
    };
    cv.addEventListener('pointerup', camEnd);
    cv.addEventListener('pointercancel', camEnd);

    // Fire buttons: hold to shoot, and drag the finger on them to aim at the same time (like PUBG)
    for (const id of ['btnFire', 'btnFireL']) {
      const el = $(id);
      const last = {};
      el.addEventListener('pointerdown', (e) => {
        this.fireIds.add(e.pointerId);
        last[e.pointerId] = [e.clientX, e.clientY];
        this.input.fire = true;
        el.classList.add('on');
        el.setPointerCapture(e.pointerId);
        this.game.audio.unlock();
        e.preventDefault();
      });
      el.addEventListener('pointermove', (e) => {
        const l = last[e.pointerId];
        if (!l) return;
        this.input.camDX += e.clientX - l[0];
        this.input.camDY += e.clientY - l[1];
        last[e.pointerId] = [e.clientX, e.clientY];
      });
      const end = (e) => {
        delete last[e.pointerId];
        this.fireIds.delete(e.pointerId);
        this.input.fire = this.fireIds.size > 0;
        el.classList.remove('on');
      };
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
    }

    const tap = (id, fn) => $(id).addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.game.audio.unlock();
      fn();
    });
    tap('btnCar', () => this.game.toggleCar());
    tap('btnHorn', () => this.game.horn());
    tap('btnPause', () => this.game.pause());
    tap('btnAim', () => this.game.toggleScope());
    tap('btnReload', () => this.game.reload());
    tap('weapon', () => this.game.nextGun());
    $('rewardBtn').addEventListener('click', () => this.game.watchRewarded('coins'));
    $('diaBtn').addEventListener('click', () => this.game.watchRewarded('diamond'));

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
      else if (k === 'r') this.game.reload();
      else if (k === 'c' || k === 'z') this.game.toggleScope();
      else if (k === 'escape' || k === 'p') this.game.onBack();
      else if (k === ' ') this.input.fire = true;
    });
    window.addEventListener('keyup', (e) => {
      const k = e.key.toLowerCase();
      this.input.keys.delete(k);
      if (k === ' ') this.input.fire = this.fireIds.size > 0;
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
    click('mStory', () => g.playStory());
    click('mPlay', () => g.play());
    click('mShop', () => this.openShop('menu'));
    click('mSettings', () => this.openSettings('menu'));
    click('mLogin', () => g.signIn());
    click('mDia', () => g.watchRewarded('diamond'));
    click('pResume', () => g.resume());
    click('pCar', () => g.callMyCar());
    click('pShop', () => this.openShop('pause'));
    click('pSettings', () => this.openSettings('pause'));
    click('pMenu', () => g.toMenu());
    click('shopBack', () => this.show(this.backTo || 'menu'));
    click('setBack', () => this.show(this.backTo || 'menu'));
    click('sSens', () => g.cycleSens());
    click('sSound', () => g.toggleSound());
    click('sPrivacyOpt', () => g.native.showPrivacyOptions());
    click('sPolicy', () => g.openPolicy());
    click('sLogout', () => g.signOut());
    for (const b of document.querySelectorAll('.tab')) {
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

  setAvatar(el) {
    const u = this.game.save.user;
    el.innerHTML = '';
    if (u && u.photo) {
      const img = document.createElement('img');
      img.src = u.photo;
      img.onerror = () => {
        img.remove();
        el.textContent = (u.name || 'K')[0].toUpperCase();
      };
      el.appendChild(img);
    } else el.textContent = ((u && u.name) || CHARACTERS[this.game.save.char].name || 'K')[0].toUpperCase();
  }

  refreshMenu() {
    const g = this.game;
    const s = g.save;
    for (const el of document.querySelectorAll('.coinAll')) el.textContent = s.coins;
    for (const el of document.querySelectorAll('.diaAll')) el.textContent = s.diamonds;
    const u = s.user;
    $('mName').textContent = (u && u.name) || CHARACTERS[s.char].name;
    const r = g.rank;
    $('mRank').textContent = 'Rank ' + r.level + ' · ' + r.name;
    $('mXp').style.width = Math.round(r.progress * 100) + '%';
    this.setAvatar($('mAva'));
    this.setAvatar($('hudAva'));
    $('mLogin').classList.toggle('hide', !!u);
    const st = Math.min(s.story, STORY.length);
    $('mStoryTxt').textContent = st >= STORY.length ? 'Story mukammal! Aap Karachi ke Bhai hain' : 'Level ' + (st + 1) + '/' + STORY.length + ' · ' + STORY[st][1];
    $('mStoryBar').style.width = Math.round((st / STORY.length) * 100) + '%';
  }

  refreshSettings() {
    const s = this.game.save;
    const names = { 0.6: 'Slow', 1: 'Normal', 1.4: 'Fast', 1.8: 'Very fast' };
    $('sSens').textContent = 'Aim sensitivity: ' + (names[s.sens] || 'Normal');
    $('sSound').textContent = 'Sound: ' + (s.sound ? 'On' : 'Off');
    $('sLogout').classList.toggle('hide', !s.user);
    $('sPrivacyOpt').classList.toggle('hide', !this.game.native.isPrivacyOptionsRequired());
  }

  renderShop() {
    const g = this.game;
    const s = g.save;
    for (const el of document.querySelectorAll('.coinAll')) el.textContent = s.coins;
    for (const el of document.querySelectorAll('.diaAll')) el.textContent = s.diamonds;
    for (const b of document.querySelectorAll('.tab')) b.classList.toggle('on', b.dataset.tab === this.shopTab);
    const list = $('shopList');
    list.innerHTML = '';
    const card = ({ name, desc, prev, bars, owned, selected, price, onBuy, onSelect, label, disabled, cls, gem }) => {
      const d = document.createElement('div');
      d.className = 'card' + (selected ? ' sel' : '');
      if (prev) {
        const p = document.createElement('div');
        p.className = 'prev';
        p.innerHTML = prev;
        d.appendChild(p);
      }
      const n = document.createElement('div');
      n.className = 'nm';
      n.textContent = name;
      d.appendChild(n);
      if (desc != null) {
        const ds = document.createElement('div');
        ds.className = 'ds';
        ds.textContent = desc;
        d.appendChild(ds);
      }
      if (bars) {
        const b = document.createElement('div');
        b.className = 'bars';
        b.innerHTML = bars.map(([k, v]) => '<div class="bar"><span>' + k + '</span><b><i style="width:' + Math.round(clamp(v, 0.05, 1) * 100) + '%"></i></b></div>').join('');
        d.appendChild(b);
      }
      const btn = document.createElement('button');
      if (label) {
        btn.className = 'btn ' + (cls || 'green');
        btn.textContent = label;
        btn.disabled = !!disabled;
        btn.addEventListener('click', () => {
          g.audio.click();
          onBuy();
        });
      } else if (owned) {
        btn.className = 'btn ' + (selected ? 'sec' : 'green');
        btn.textContent = selected ? 'Selected' : 'Select';
        btn.disabled = selected;
        btn.addEventListener('click', () => {
          g.audio.click();
          onSelect();
        });
      } else if (gem) {
        btn.className = 'btn';
        if (s.diamonds >= price) btn.innerHTML = '<span class="gem"></span>' + price + ' Diamonds';
        else {
          btn.className = 'btn green';
          btn.innerHTML = '<span class="gem"></span>' + s.diamonds + '/' + price + ' · Ad dekho';
          btn.disabled = !g.native.isRewardedReady();
        }
        btn.addEventListener('click', () => {
          g.audio.click();
          onBuy();
        });
      } else {
        btn.className = 'btn';
        btn.innerHTML = '<span class="coin"></span>' + price;
        btn.disabled = s.coins < price;
        btn.addEventListener('click', () => {
          g.audio.click();
          onBuy();
        });
      }
      d.appendChild(btn);
      list.appendChild(d);
    };

    if (this.shopTab === 'chars') {
      for (const id of CHAR_ORDER) {
        const c = CHARACTERS[id];
        const L = c.look;
        const hat = L.cap ? '<div class="hat" style="background:' + (L.cap === 'topi' ? '#f5f5f5' : L.cap === 'pakol' ? '#8a6a4a' : L.capColor || '#1f3864') + '"></div>' : '';
        card({
          name: c.name, desc: c.desc,
          prev: hat + '<div class="head" style="background:' + L.skin + '"></div><div class="body" style="background:' + (L.jacket || L.vest || L.shirt) + '"></div>',
          owned: s.chars.includes(id), selected: s.char === id, price: c.price,
          onBuy: () => g.buyChar(id), onSelect: () => g.selectChar(id),
        });
      }
    } else if (this.shopTab === 'guns') {
      for (const id of GUN_ORDER) {
        const gn = GUNS[id];
        const w = { pistol: 36, deagle: 44, uzi: 48, rifle: 80, shotgun: 70, sniper: 96 }[id];
        card({
          name: gn.name, desc: 'Scope ' + gn.zoom + ' · Magazine ' + gn.mag, gem: true,
          prev: '<div class="gunb" style="width:' + w + 'px' + (id === 'deagle' ? ';background:#d4af37' : '') + '"></div>',
          bars: [['Damage', (gn.dmg * gn.pellets) / 120], ['Range', gn.range / 180], ['Speed', 0.12 / gn.rate + 0.1]],
          owned: s.guns.includes(id), selected: s.gun === id, price: gn.price,
          onBuy: () => g.buyGun(id), onSelect: () => g.selectGun(id),
        });
      }
    } else if (this.shopTab === 'cars') {
      for (const id of CAR_ORDER) {
        const c = CARS[id];
        card({
          name: c.name, desc: 'Top speed ' + Math.round(c.max * 3.6) + ' km/h',
          prev: '<div class="carb" style="background:' + c.color + '"></div>',
          bars: [['Speed', c.max / 46], ['Power', c.acc / 22]],
          owned: s.cars.includes(id), selected: s.car === id, price: c.price,
          onBuy: () => g.buyCar(id), onSelect: () => g.selectCar(id),
        });
      }
    } else {
      card({ name: 'Free diamond', desc: 'Har ad = 1 diamond. 10 diamond = 1 gun', label: 'Ad dekho +1', disabled: !g.native.isRewardedReady(), onBuy: () => g.watchRewarded('diamond') });
      card({ name: 'Free coins', desc: 'Chhota sa ad dekho, ' + REWARDED_COINS + ' coins lo', label: 'Ad dekho', disabled: !g.native.isRewardedReady(), onBuy: () => g.watchRewarded('coins') });
      card({ name: 'Health kit', desc: 'Health poori karo', label: HEALTH_KIT_PRICE + ' coins', cls: '', disabled: s.coins < HEALTH_KIT_PRICE || g.player.health >= 100, onBuy: () => g.buyHealth() });
    }
  }

  // ---------- HUD ----------
  setMission(m) {
    const box = $('mission');
    box.classList.toggle('hide', !m);
    if (!m) return;
    box.classList.toggle('story', !!m.story);
    $('mTitle').textContent = m.title;
    $('mObj').textContent = m.objective;
    $('mTime').textContent = m.timer != null ? formatTime(m.timer) : '';
    $('mTime').style.color = m.timer != null && m.timer < 15 ? '#ff6b6b' : '#fff';
    $('catch').classList.toggle('hide', m.catch == null);
    if (m.catch != null) $('catch').firstElementChild.style.width = Math.round(clamp(m.catch, 0, 1) * 100) + '%';
  }

  setScope(on, gunId) {
    const sc = $('scope');
    sc.classList.toggle('hide', !on);
    sc.classList.toggle('red', gunId !== 'sniper');
    $('zoomTxt').textContent = on ? GUNS[gunId].zoom : '';
    $('btnAim').classList.toggle('on', on);
    $('cross').classList.toggle('hide', on && gunId === 'sniper');
  }

  updateHUD(dt) {
    const g = this.game;
    const pl = g.player;
    const hp = Math.round(pl.health);
    $('hpTxt').textContent = hp;
    const arc = $('hpArc');
    arc.setAttribute('stroke-dashoffset', String(ARC * (1 - hp / 100)));
    arc.setAttribute('stroke', hp > 60 ? '#2fd27b' : hp > 30 ? '#ffc61a' : '#ff3b47');
    $('coinTxt').textContent = g.save.coins;
    const gunId = g.save.gun;
    const gun = GUNS[gunId];
    $('gunTxt').textContent = gun.name;
    const c = g.combat;
    $('ammoTxt').innerHTML = (c.reloading > 0 ? '--' : c.ammoOf(gunId)) + '<small>/' + gun.mag + '</small>';
    $('rlBar').style.width = c.reloading > 0 ? Math.round((1 - c.reloading / gun.reload) * 100) + '%' : '0%';
    const car = pl.car;
    $('speed').classList.toggle('hide', !car);
    if (car) $('spdTxt').textContent = Math.round(Math.abs(car.speed) * 3.6);
    for (const id of ['btnFire', 'btnFireL', 'btnAim', 'btnReload', 'weapon']) $(id).classList.toggle('hide', !!car);
    $('cross').classList.toggle('hide', !!car || (g.scope && gunId === 'sniper'));
    $('btnHorn').classList.toggle('hide', !car);
    const near = !car && g.nearCar();
    $('carLbl').textContent = car ? 'UTRO' : near ? 'BAITHO' : 'CAR';
    $('btnCar').classList.toggle('near', !!near);
    $('btnCar').style.opacity = car || near ? '1' : '0.4';
    if (this.toastT > 0) {
      this.toastT -= dt;
      if (this.toastT <= 0) $('toast').classList.remove('on');
    }
    this.rewardPoll -= dt;
    if (this.rewardPoll <= 0) {
      this.rewardPoll = 1;
      const ready = g.native.isRewardedReady();
      $('rewardBtn').classList.toggle('hide', !(ready && g.time - g.lastRewardAt > 45));
      $('diaBtn').classList.toggle('hide', !ready);
      $('diaTxt').textContent = g.save.diamonds;
    }
    this.drawMap();
  }

  drawMap() {
    const g = this.game;
    const ctx = this.mapCtx;
    const w = g.world;
    const S = 120;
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
    // north marker on the rim
    const [nx, ny] = toScreen(px, pz - 1000, 50);
    ctx.fillStyle = '#ffc61a';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', nx, ny);
    for (const e of g.enemies) {
      if (!e.alive) continue;
      const [sx, sy, d] = toScreen(e.pos.x, e.pos.z, 0);
      if (d < 58) {
        ctx.fillStyle = e.boss ? '#ff00aa' : '#ff3b3b';
        ctx.beginPath();
        ctx.arc(sx, sy, e.boss ? 4.5 : 3, 0, Math.PI * 2);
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
    ctx.moveTo(8, 0);
    ctx.lineTo(-5, -5.5);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-5, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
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
