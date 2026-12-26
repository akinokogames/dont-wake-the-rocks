import * as Phaser from 'phaser';
import { Sim, type GameEvent, type Monster, type Ship } from './sim.ts';
import { LAMPS, SS, makeTextures } from './art.ts';
import { sound } from './audio.ts';
import { ui } from './ui.ts';
import { save, storeSave, sendScore, gameReady, inPlayables, onBack, onHost } from './platform.ts';

const PX = 1 / SS, SHIP_PX = PX * 1.25;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DARK = Phaser.Display.Color.ValueToColor(0x5c8396), LIGHT = Phaser.Display.Color.ValueToColor(0xffffff);
const tint = (k: number) => {
  const c = Phaser.Display.Color.Interpolate.ColorWithColor(DARK, LIGHT, 100, Math.round(k * 100));
  return Phaser.Display.Color.GetColor(c.r, c.g, c.b);
};
type Img = Phaser.GameObjects.Image;
type ShipView = { body: Img; lamp: Img; warn: Img; lit: number; foam: number; flip: number };
type MonView = { body: Img; ring: Phaser.GameObjects.Graphics; lit: number; zed: number; stirred: boolean };

export class GameScene extends Phaser.Scene {
  sim = new Sim(720, 1280);
  mode: 'title' | 'play' | 'pause' | 'upgrade' | 'over' = 'title';
  private ships = new Map<number, ShipView>();
  private monsters = new Map<number, MonView>();
  private waves: Img[] = [];
  private fog: Img[] = [];
  private beam!: Img;
  private halo!: Img;
  private bulb!: Img;
  private island!: Img;
  private tower!: Img;
  private flash!: Phaser.GameObjects.Rectangle;
  private foam!: Phaser.GameObjects.Particles.ParticleEmitter;
  private sparks!: Phaser.GameObjects.Particles.ParticleEmitter;
  private planks!: Phaser.GameObjects.Particles.ParticleEmitter;
  private rain!: Phaser.GameObjects.Particles.ParticleEmitter;
  private keys!: Record<'left' | 'right' | 'a' | 'd', Phaser.Input.Keyboard.Key>;
  private nextFlash = 5;
  private hostPaused = false;

  constructor() { super('game'); }

  create() {
    makeTextures(this);
    this.add.image(0, 0, 'sea').setName('sea').setDepth(-10);
    for (let i = 0; i < 90; i++) this.waves.push(this.add.image(0, 0, 'wave').setScale(PX).setDepth(-9));
    this.beam = this.add.image(0, 0, 'beam').setOrigin(0, 0.5).setBlendMode(Phaser.BlendModes.ADD).setDepth(5000);
    this.halo = this.add.image(0, 0, 'glow').setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.45).setDepth(5000);
    this.bulb = this.add.image(0, 0, 'glow').setBlendMode(Phaser.BlendModes.ADD).setScale(0.2).setAlpha(0.8).setDepth(5003);
    this.island = this.add.image(0, 0, 'island').setScale(PX).setDepth(5001);
    this.tower = this.add.image(0, 0, 'tower').setScale(PX).setDepth(5002);
    this.foam = this.add.particles(0, 0, 'foam', { emitting: false, lifespan: 1300, scale: { start: 0.35, end: 0.7 }, alpha: { start: 0.35, end: 0 } }).setDepth(-5);
    this.sparks = this.add.particles(0, 0, 'spark', { emitting: false, lifespan: 750, speed: { min: 60, max: 190 }, scale: { start: 0.6, end: 0 }, rotate: { min: 0, max: 180 } }).setDepth(6000);
    this.planks = this.add.particles(0, 0, 'plank', { emitting: false, lifespan: 1100, speed: { min: 40, max: 150 }, scale: 0.7, alpha: { start: 1, end: 0 }, rotate: { min: 0, max: 360 } }).setDepth(6000);
    this.rain = this.add.particles(0, 0, 'rain', { emitting: false, lifespan: 700, speedY: 1300, speedX: -200, rotate: 9, scale: PX, alpha: 0.35, frequency: 9 }).setDepth(5500);
    this.flash = this.add.rectangle(0, 0, 4000, 4000, 0xdff6ff).setAlpha(0).setDepth(5600);

    this.scale.on('resize', this.layout, this);
    this.newWorld();
    this.applyLamp();

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => { sound.unlock(); this.aim(p); });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.aim(p));
    const kb = this.input.keyboard;
    if (kb) {
      // Not captured, so Space and Enter still press focused menu buttons.
      this.keys = kb.addKeys({ left: 'LEFT', right: 'RIGHT', a: 'A', d: 'D' }, false) as typeof this.keys;
      kb.on('keydown-ESC', () => this.mode === 'play' ? this.pause() : this.mode === 'pause' && this.unpause());
      kb.on('keydown-P', () => this.mode === 'play' ? this.pause() : this.mode === 'pause' && this.unpause());
    }
    const click = (id: string, fn: () => void) => ui.on(id, () => { sound.unlock(); sound.play('click'); fn(); });
    click('playBtn', () => this.begin());
    click('againBtn', () => this.begin());
    click('menuBtn', () => this.toTitle());
    click('pauseBtn', () => this.pause());
    click('resumeBtn', () => this.unpause());
    click('quitBtn', () => this.finish());
    ui.toggles(() => { sound.unlock(); sound.apply(); sound.play('click'); storeSave(); });
    document.addEventListener('click', () => sound.unlock());

    onHost({
      pause: () => { this.hostPaused = true; if (this.mode === 'play') this.pause(); sound.suspend(); storeSave(); this.game.loop.sleep(); },
      resume: () => { this.hostPaused = false; this.game.loop.wake(); sound.resume(); },
      audio: on => sound.setHost(on),
    });
    void onBack(() => {
      if (this.mode === 'title') return false;
      if (this.mode === 'play') this.pause();
      else if (this.mode === 'pause') this.unpause();
      else if (this.mode === 'over') this.toTitle();
      return true;
    });
    if (!inPlayables) {
      this.game.events.on(Phaser.Core.Events.HIDDEN, () => { if (this.mode === 'play') this.pause(); sound.suspend(); });
      this.game.events.on(Phaser.Core.Events.VISIBLE, () => sound.resume());
    }
    this.toTitle();
    // Remove the loading screen only once the first real frame is on screen.
    this.game.events.once(Phaser.Core.Events.POST_RENDER, () => {
      document.getElementById('loading')?.remove();
      gameReady();
    });
  }

  // --- flow ---------------------------------------------------------------
  private newWorld() {
    const wide = this.scale.width > this.scale.height;
    this.sim = new Sim(wide ? 1280 : 720, wide ? 720 : 1280);
    for (const v of this.ships.values()) { v.body.destroy(); v.lamp.destroy(); v.warn.destroy(); }
    for (const v of this.monsters.values()) { v.body.destroy(); v.ring.destroy(); }
    this.ships.clear(); this.monsters.clear();
    this.layout();
  }
  private toTitle() {
    this.newWorld();
    this.mode = 'title';
    ui.title(() => { this.applyLamp(); sound.play('click'); storeSave(); });
    ui.show('title');
  }
  private begin() {
    this.newWorld();
    this.startNight(1);
  }
  private startNight(n: number) {
    this.sim.startNight(n);
    this.mode = 'play';
    ui.show('play');
    const s = this.sim, tips: [string, boolean, string][] = [
      ['aim', n === 1, 'Drag to aim the light. Ships only steer home while they are lit.'],
      ['skiff', n >= 3, 'Sailboats are quick and worth double.'],
      ['snapper', n >= 4, 'Snappers are small, but they wake fast.'],
      ['warn', n >= 2, 'A red ! means a ship is about to hit a monster. Light it first.'],
      ['liner', n >= 4, 'Liners are slow to turn. Light them early.'],
      ['pirate', n >= 5, 'Pirates! Keep the black sails in the dark and let the monsters have them.'],
      ['oldone', n >= 5, 'The Old One sleeps deeply, and hunts for a long time.'],
    ];
    const tip = tips.find(([id, when]) => when && !save.seen.includes(id));
    if (tip) { save.seen.push(tip[0]); ui.toast(tip[2], 6000); }
    else ui.toast(s.storm ? `Night ${n}: storm. The current is strong.` : s.fog.length ? `Night ${n}: fog. Sweep it to find hidden ships.` : `Night ${n}`, 2600);
    this.rain.stop();
    if (s.storm) this.rain.start();
    this.nextFlash = 3;
  }
  private pause() { if (this.mode !== 'play') return; this.mode = 'pause'; ui.show('pause'); }
  private unpause() { if (!this.hostPaused) { this.mode = 'play'; ui.show('play'); } }
  private finish() {
    const s = this.sim, before = save.saved, record = s.score > save.best;
    this.mode = 'over';
    save.saved += s.saved;
    save.best = Math.max(save.best, s.score);
    save.bestNight = Math.max(save.bestNight, s.night);
    storeSave();
    sendScore(s.score);
    this.rain.stop();
    ui.hud(s);
    ui.over(s, record, LAMPS.find(l => l.need > before && l.need <= save.saved)?.name);
  }

  // --- input and view -------------------------------------------------------
  private aim(p: Phaser.Input.Pointer) {
    if (this.mode !== 'play') return;
    const w = this.cameras.main.getWorldPoint(p.x, p.y), s = this.sim;
    if (Math.hypot(w.x - s.cx, w.y - s.cy) > 20) s.target = Math.atan2(w.y - s.cy, w.x - s.cx);
  }
  private applyLamp() {
    const c = (LAMPS[save.lamp] ?? LAMPS[0]).color;
    this.beam.setTint(c); this.halo.setTint(c); this.bulb.setTint(c);
  }
  private layout() {
    const { w, h, cx, cy } = this.sim, cam = this.cameras.main, sw = this.scale.width, sh = this.scale.height;
    cam.setSize(sw, sh);
    cam.setZoom(Math.min(sw / w, sh / h));
    cam.centerOn(cx, cy);
    const vw = sw / cam.zoom, vh = sh / cam.zoom, span = Math.hypot(Math.max(vw, w), Math.max(vh, h));
    (this.children.getByName('sea') as Img).setPosition(cx, cy).setDisplaySize(span * 1.05, span * 1.05);
    for (const o of [this.beam, this.halo, this.bulb, this.tower, this.flash]) o.setPosition(cx, cy);
    this.island.setPosition(cx, cy + 66);
    this.waves.forEach((o, i) => o.setPosition(cx - vw / 2 + ((i * 0.6180) % 1) * vw, cy - vh / 2 + (i + 0.5) / this.waves.length * vh));
    this.rain.setPosition(cx, cy - vh / 2 - 40);
    this.rain.addEmitZone({ type: 'random', source: new Phaser.Geom.Rectangle(-vw / 2, 0, vw + 200, 10) as never });
    const zones = this.rain.emitZones;
    if (zones.length > 1) zones.splice(0, zones.length - 1);
  }

  update(_now: number, delta: number) {
    const dt = Math.min(delta, 50) / 1000, s = this.sim, t = this.time.now / 1000;
    if (this.mode === 'play') {
      const k = this.keys;
      if (k) {
        const dir = Number(k.right.isDown || k.d.isDown) - Number(k.left.isDown || k.a.isDown);
        if (dir) s.target = s.beam + dir * 0.35;
      }
      s.step(dt);
      for (const e of s.events.splice(0)) this.react(e);
      ui.hud(s);
      if (s.storm && (this.nextFlash -= dt) < 0) {
        this.nextFlash = 5 + Math.random() * 6;
        if (!calm) this.tweens.add({ targets: this.flash, alpha: { from: 0.35, to: 0 }, duration: 500 });
        sound.play('thunder');
      }
    } else if (this.mode === 'title') {
      s.beam += dt * 0.35;
    }
    sound.tick(this.mode === 'play' && s.danger);
    if (this.mode !== 'pause') this.draw(dt, t);
  }

  private draw(dt: number, t: number) {
    const s = this.sim, ease = 1 - Math.exp(-dt * 10);
    this.beam.setRotation(s.beam).setScale(PX * 1.5, PX * 1.5 * Math.tan(s.beamHalf) / Math.tan(0.17));
    this.halo.setScale(0.75 + Math.sin(t * 3) * 0.03);
    this.waves.forEach((o, i) => o.setAlpha((s.inBeam(o.x, o.y) ? 0.5 : 0.1) * (0.6 + 0.4 * Math.sin(t * 1.2 + i))));

    while (this.fog.length < s.fog.length) this.fog.push(this.add.image(0, 0, 'fog').setDepth(4900));
    this.fog.forEach((o, i) => {
      const f = s.fog[i];
      o.setVisible(!!f);
      if (f) o.setPosition(f.x, f.y).setDisplaySize(f.r * 2.9, f.r * 2);
    });

    const seen = new Set<number>();
    for (const m of s.monsters) { seen.add(m.id); this.drawMonster(m, dt, t, ease); }
    for (const [id, v] of this.monsters) if (!seen.has(id)) { v.body.destroy(); v.ring.destroy(); this.monsters.delete(id); }
    seen.clear();
    for (const sh of s.ships) { seen.add(sh.id); this.drawShip(sh, dt, t, ease); }
    for (const [id, v] of this.ships) if (!seen.has(id)) { v.body.destroy(); v.lamp.destroy(); v.warn.destroy(); this.ships.delete(id); }
  }

  private drawMonster(m: Monster, dt: number, t: number, ease: number) {
    let v = this.monsters.get(m.id);
    if (!v) {
      v = { body: this.add.image(m.x, m.y, `mon-${m.kind}-sleep`).setScale(PX), ring: this.add.graphics().setDepth(5100), lit: 0, zed: Math.random() * 2, stirred: false };
      this.monsters.set(m.id, v);
    }
    const awake = m.state !== 'sleep';
    v.lit += (Number(m.lit || awake) - v.lit) * ease;
    v.body.setTexture(`mon-${m.kind}-${awake ? 'wake' : 'sleep'}`).setTint(tint(v.lit)).setDepth(m.y);
    const breathe = Math.sin(t * 1.6 + m.id), shake = awake || calm ? 0 : Math.sin(t * 50) * m.wake * 3;
    v.body.setPosition(m.x + shake, m.y + (awake ? Math.sin(t * 10) * 4 : 0));
    v.body.setScale(PX * (1 + (awake ? 0.04 : breathe * 0.015)), PX * (1 + (awake ? 0.04 : breathe * 0.035)));
    v.ring.clear();
    if (!awake && m.wake > 0.02) {
      v.ring.lineStyle(7, 0x10202b, 0.8).strokeCircle(m.x, m.y, m.r + 20);
      v.ring.lineStyle(7, m.wake > 0.6 ? 0xff5a4d : 0xffce5c);
      v.ring.beginPath().arc(m.x, m.y, m.r + 20, -Math.PI / 2, -Math.PI / 2 + m.wake * Math.PI * 2).strokePath();
    }
    if (m.wake > 0.45 && !v.stirred && !awake) {
      v.stirred = true;
      sound.play('stir');
      if (!save.seen.includes('stir')) { save.seen.push('stir'); ui.toast('That rock is a sleeping monster. Move the light before the ring fills!', 5000); }
    }
    if (m.wake < 0.1) v.stirred = false;
    if (!awake && m.wake < 0.1 && (v.zed -= dt) < 0) {
      v.zed = 2.4;
      const z = this.add.image(m.x + m.r * 0.5, m.y - m.r * 0.8, 'zed').setScale(PX * 0.5).setAlpha(0.8).setDepth(4000);
      this.tweens.add({ targets: z, x: z.x + 18, y: z.y - 44, scale: PX * 1.1, alpha: 0, duration: 2200, onComplete: () => z.destroy() });
    }
  }

  private drawShip(sh: Ship, dt: number, t: number, ease: number) {
    let v = this.ships.get(sh.id);
    const dir = Math.cos(sh.heading);
    if (!v) {
      v = {
        body: this.add.image(sh.x, sh.y, `ship-${sh.kind}`).setOrigin(0.5, 0.56),
        lamp: this.add.image(sh.x, sh.y, 'glow').setBlendMode(Phaser.BlendModes.ADD).setTint(sh.kind === 'pirate' ? 0xff5040 : 0xffd98a),
        warn: this.add.image(sh.x, sh.y, 'warn').setScale(PX).setDepth(5200),
        lit: 0, foam: 0, flip: dir < 0 ? -1 : 1,
      };
      this.ships.set(sh.id, v);
    }
    // A dead zone stops ships that sail straight up or down from flickering.
    if (Math.abs(dir) > 0.15) v.flip = dir < 0 ? -1 : 1;
    v.lit += (Number(sh.lit) - v.lit) * ease;
    const hidden = this.sim.fog.some(f => Math.hypot((f.x - sh.x) / 1.15, (f.y - sh.y) / 0.75) < f.r);
    const seen = Math.max(v.lit, hidden ? 0.08 : 1);
    v.body.setPosition(sh.x, sh.y + Math.sin(t * 2.4 + sh.id) * 2).setTint(tint(v.lit)).setDepth(sh.y).setAlpha(seen);
    v.body.setScale(SHIP_PX * v.flip, SHIP_PX).setRotation(Math.sin(sh.heading) * 0.22 * v.flip + Math.sin(t * 2 + sh.id) * 0.05);
    v.lamp.setPosition(sh.x, sh.y - 6).setScale(0.13 + sh.r * 0.003).setAlpha(0.55 * seen).setDepth(sh.y + 1);
    v.warn.setVisible(sh.peril).setPosition(sh.x, sh.y - 52 + (calm ? 0 : Math.sin(t * 9) * 4));
    if ((v.foam -= dt) < 0) {
      v.foam = 0.22;
      if (seen > 0.5) this.foam.emitParticleAt(sh.x - Math.cos(sh.heading) * sh.r * 1.3, sh.y + 8 - Math.sin(sh.heading) * sh.r * 1.3);
    }
  }

  private ripple(x: number, y: number, color: number) {
    const o = this.add.image(x, y, 'ripple').setTint(color).setScale(0.1).setDepth(5900);
    this.tweens.add({ targets: o, scale: 0.8, alpha: 0, duration: 650, ease: 'Cubic.out', onComplete: () => o.destroy() });
  }
  private popup(x: number, y: number, text: string, color: string) {
    const o = this.add.text(x, y - 30, text, { fontFamily: '"Fredoka Variable", sans-serif', fontStyle: 'bold', fontSize: '34px', color, stroke: '#10202b', strokeThickness: 8, align: 'center' })
      .setOrigin(0.5).setResolution(2).setDepth(6100);
    this.tweens.add({ targets: o, y: y - 95, alpha: { from: 1, to: 0 }, duration: 1300, ease: 'Quad.in', onComplete: () => o.destroy() });
  }

  private react(e: GameEvent) {
    switch (e.type) {
      case 'saved':
        this.ripple(e.x, e.y, 0xa8ffcf);
        this.sparks.explode(e.close ? 18 : 9, e.x, e.y);
        this.popup(e.x, e.y, e.close ? `Close one!\n+${e.points}` : `+${e.points}`, e.close ? '#ffd35c' : '#ffffff');
        sound.play(e.close ? 'close' : 'saved');
        break;
      case 'sunk':
        this.planks.explode(10, e.x, e.y);
        this.popup(e.x, e.y, `Pirates sunk\n+${e.points}`, '#ffd35c');
        sound.play('sunk');
        break;
      case 'wreck': case 'robbed':
        this.ripple(e.x, e.y, 0xff5a4d);
        this.planks.explode(12, e.x, e.y);
        this.popup(e.x, e.y, e.type === 'wreck' ? 'Wrecked!' : 'Robbed!', '#ff8a7d');
        if (!calm) this.cameras.main.shake(260, 0.008);
        sound.play(e.type);
        if (e.type === 'robbed' && this.sim.lives > 0) ui.toast('You lit a pirate all the way in. Leave black sails in the dark.', 3600);
        break;
      case 'wake':
        this.ripple(e.x, e.y, 0xffb347);
        sound.play('wake');
        if (!save.seen.includes('wake')) { save.seen.push('wake'); ui.toast("It's awake! Shine on it to slow it down until it tires.", 5000); }
        break;
      case 'cleared': {
        this.mode = 'upgrade';
        this.rain.stop();
        sound.play('cleared');
        const next = this.sim.night + 1;
        this.time.delayedCall(700, () => {
          if (this.mode !== 'upgrade') return;
          ui.upgrade(this.sim, e.bonus, e.healed, this.sim.offer(), id => { sound.play('click'); this.sim.upgrade(id); this.startNight(next); });
        });
        break;
      }
      case 'over':
        sound.play('over');
        this.mode = 'upgrade'; // freeze play briefly so the last wreck is visible
        this.time.delayedCall(900, () => this.finish());
        break;
    }
  }
}
