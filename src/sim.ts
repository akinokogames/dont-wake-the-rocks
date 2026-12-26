// Pure game rules: no rendering, so tools/balance.ts can run them headlessly.
export type ShipKind = 'fishing' | 'skiff' | 'liner' | 'pirate';
export type MonsterKind = 'grump' | 'snapper' | 'oldone';

export const SHIPS: Record<ShipKind, { speed: number; r: number; turn: number; points: number }> = {
  fishing: { speed: 1, r: 15, turn: 2.8, points: 10 },
  skiff: { speed: 1.5, r: 12, turn: 3.6, points: 20 },
  liner: { speed: 0.72, r: 22, turn: 1.6, points: 40 },
  pirate: { speed: 1.05, r: 16, turn: 2.4, points: 30 },
};
export const MONSTERS: Record<MonsterKind, { r: number; wake: number; calm: number; hunt: number; speed: number }> = {
  grump: { r: 36, wake: 1.15, calm: 2.2, hunt: 7, speed: 88 },
  snapper: { r: 27, wake: 0.8, calm: 1.5, hunt: 4.5, speed: 118 },
  oldone: { r: 50, wake: 1.9, calm: 4.5, hunt: 10, speed: 74 },
};
export const HARBOR = 82, MAX_LIVES = 5;

export type Ship = {
  id: number; kind: ShipKind; x: number; y: number; heading: number; speed: number; r: number;
  lit: boolean; glow: number; closest: number; peril: boolean;
};
export type Monster = {
  id: number; kind: MonsterKind; x: number; y: number; homeX: number; homeY: number; r: number;
  wake: number; state: 'sleep' | 'hunt' | 'return'; timer: number; lit: boolean;
};
export type Fog = { x: number; y: number; r: number; vx: number };
export type GameEvent =
  | { type: 'saved'; x: number; y: number; points: number; close: boolean }
  | { type: 'wreck' | 'robbed'; x: number; y: number }
  | { type: 'sunk'; x: number; y: number; points: number }
  | { type: 'wake'; x: number; y: number; kind: MonsterKind }
  | { type: 'cleared'; bonus: number; healed: boolean } | { type: 'over' };

export type UpgradeId = 'lens' | 'gears' | 'lullaby' | 'dazzle' | 'crew' | 'buoys' | 'afterglow' | 'harbor' | 'repair';
export const UPGRADES: Record<UpgradeId, { name: string; text: string; max: number }> = {
  lens: { name: 'Wide lens', text: 'The beam is 15% wider.', max: 3 },
  gears: { name: 'Oiled gears', text: 'The lamp turns 25% faster.', max: 2 },
  lullaby: { name: 'Lullaby', text: 'Monsters take 25% longer to wake.', max: 3 },
  dazzle: { name: 'Dazzle', text: 'Light slows awake monsters even more.', max: 2 },
  crew: { name: 'Brave crews', text: 'Lit ships sail 20% faster.', max: 3 },
  buoys: { name: 'Bell buoys', text: 'Dark ships drift to monsters 30% less.', max: 2 },
  afterglow: { name: 'Afterglow', text: 'Ships keep their course a little after the light leaves.', max: 3 },
  harbor: { name: 'Long pier', text: 'The harbor reaches 15% further.', max: 2 },
  repair: { name: 'Repair kit', text: 'Get one life back.', max: 99 },
};

export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);
const turn = (from: number, to: number, max: number) => from + clamp(wrap(to - from), -max, max);

export function nightPlan(n: number) {
  const mix: [ShipKind, number][] = [['fishing', 10]];
  if (n >= 3) mix.push(['skiff', Math.min(6, 2 + n * 0.5)]);
  if (n >= 4) mix.push(['liner', 3]);
  if (n >= 5) mix.push(['pirate', Math.min(4, 1 + n * 0.25)]);
  const monsters: MonsterKind[] = ['grump'];
  if (n >= 2) monsters.push('grump');
  if (n >= 4) monsters.push('snapper');
  if (n >= 5) monsters.push('oldone');
  if (n >= 7) monsters.push('snapper');
  if (n >= 10) monsters.push('grump');
  return {
    ships: Math.min(24, Math.floor(5 + (n - 1) * 1.8)),
    every: Math.max(2.1, 6.6 - n * 0.42),
    speed: Math.min(74, 34 + n * 3.2),
    // Early nights forgive mistakes: a weaker current and sleepier monsters.
    pull: Math.min(1, 0.4 + n * 0.1),
    drowsy: 1 + Math.max(0, 5 - n) * 0.15,
    mix, monsters,
    fog: n >= 3 && n % 2 === 1 ? Math.min(4, 1 + Math.floor(n / 3)) : 0,
    storm: n % 5 === 0,
  };
}

export class Sim {
  readonly w: number;
  readonly h: number;
  readonly cx: number;
  readonly cy: number;
  beam = -Math.PI / 2;
  target = -Math.PI / 2;
  ships: Ship[] = [];
  monsters: Monster[] = [];
  fog: Fog[] = [];
  events: GameEvent[] = [];
  night = 0;
  phase: 'sail' | 'cleared' | 'over' = 'cleared';
  score = 0;
  saved = 0;
  streak = 0;
  lives = 3;
  toSpawn = 0;
  storm = false;
  time = 0;
  levels: Partial<Record<UpgradeId, number>> = {};
  private plan = nightPlan(1);
  private spawnIn = 0;
  private hurt = false;
  private nextId = 1;
  private rng: () => number;

  constructor(w: number, h: number, rng: () => number = Math.random) {
    this.w = w; this.h = h; this.cx = w / 2; this.cy = h / 2;
    this.rng = rng;
  }

  private lvl(id: UpgradeId) { return this.levels[id] ?? 0; }
  get beamHalf() { return 0.17 * 1.15 ** this.lvl('lens'); }
  get harbor() { return HARBOR * 1.15 ** this.lvl('harbor'); }
  get multiplier() { return Math.min(5, 1 + Math.floor(this.streak / 5)); }
  get shipsLeft() { return this.toSpawn + this.ships.length; }
  get danger() { return this.monsters.some(m => m.state === 'hunt'); }

  startNight(n: number) {
    this.night = n;
    this.plan = nightPlan(n);
    this.phase = 'sail';
    this.toSpawn = this.plan.ships;
    this.storm = this.plan.storm;
    this.spawnIn = 1;
    this.hurt = false;
    this.ships = []; this.monsters = []; this.fog = [];
    // Big monsters first: they are the hardest to place.
    for (const k of [...this.plan.monsters].sort((a, b) => MONSTERS[b].r - MONSTERS[a].r)) this.addMonster(k);
    for (let i = 0; i < this.plan.fog; i++) {
      this.fog.push({
        x: this.rng() * this.w, y: this.rng() * this.h,
        r: 120 + this.rng() * 60, vx: (this.rng() < 0.5 ? -1 : 1) * (8 + this.rng() * 8),
      });
    }
  }

  offer(): UpgradeId[] {
    const pool = (Object.keys(UPGRADES) as UpgradeId[]).filter(id =>
      this.lvl(id) < UPGRADES[id].max && (id !== 'repair' || this.lives < MAX_LIVES));
    const out: UpgradeId[] = [];
    while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(this.rng() * pool.length), 1)[0]);
    return out;
  }

  upgrade(id: UpgradeId) {
    this.levels[id] = this.lvl(id) + 1;
    if (id === 'repair') this.lives = Math.min(MAX_LIVES, this.lives + 1);
  }

  inBeam(x: number, y: number, r = 0) {
    const d = dist(x, y, this.cx, this.cy);
    return Math.abs(wrap(Math.atan2(y - this.cy, x - this.cx) - this.beam)) < this.beamHalf + Math.atan2(r, d);
  }

  private addMonster(kind: MonsterKind) {
    const r = MONSTERS[kind].r;
    let best: [number, number] | undefined, bestGap = -Infinity;
    // Best of many tries, so crowded nights still get every monster.
    for (let i = 0; i < 60; i++) {
      const x = 60 + r + this.rng() * (this.w - 120 - 2 * r), y = 60 + r + this.rng() * (this.h - 120 - 2 * r);
      const fromHome = dist(x, y, this.cx, this.cy) - this.harbor - r - 80;
      if (fromHome < 0) continue;
      let gap = 90;
      for (const m of this.monsters) gap = Math.min(gap, dist(x, y, m.homeX, m.homeY) - m.r - r);
      if (gap > bestGap) { bestGap = gap; best = [x, y]; }
    }
    if (!best) return;
    const [x, y] = best;
    this.monsters.push({ id: this.nextId++, kind, x, y, homeX: x, homeY: y, r, wake: 0, state: 'sleep', timer: 0, lit: false });
  }

  private spawnShip() {
    const { w, h, plan } = this;
    let pick = this.rng() * plan.mix.reduce((s, [, n]) => s + n, 0);
    const kind = (plan.mix.find(([, n]) => (pick -= n) < 0) ?? plan.mix[0])[0];
    let x = 0, y = 0;
    for (let i = 0; i < 40; i++) {
      const p = this.rng() * 2 * (w + h);
      [x, y] = p < w ? [p, -20] : p < 2 * w ? [p - w, h + 20] : p < 2 * w + h ? [-20, p - 2 * w] : [w + 20, p - 2 * w - h];
      if (!this.monsters.some(m => dist(x, y, m.x, m.y) < 130 + m.r)) break;
    }
    const heading = Math.atan2(this.cy - y, this.cx - x) + (this.rng() - 0.5) * 1.1;
    const s = SHIPS[kind];
    this.ships.push({ id: this.nextId++, kind, x, y, heading, speed: plan.speed * s.speed, r: s.r, lit: false, glow: 0, closest: Infinity, peril: false });
    this.toSpawn--;
  }

  step(dt: number) {
    if (this.phase !== 'sail') return;
    this.time += dt;
    const spin = 4.2 * 1.25 ** this.lvl('gears');
    this.beam = wrap(turn(this.beam, this.target, spin * dt));
    this.spawnIn -= dt;
    if (this.toSpawn > 0 && (this.spawnIn <= 0 || (this.ships.length === 0 && this.spawnIn < this.plan.every - 1.5))) {
      this.spawnShip();
      this.spawnIn = this.plan.every * (0.8 + this.rng() * 0.4);
    }
    for (const f of this.fog) {
      f.x += f.vx * dt;
      if (f.x < -f.r) f.x = this.w + f.r;
      if (f.x > this.w + f.r) f.x = -f.r;
    }
    for (const m of this.monsters) this.stepMonster(m, dt);
    for (const s of this.ships) this.stepShip(s, dt);
    this.resolve();
    if (this.lives <= 0) {
      this.phase = 'over';
      this.events.push({ type: 'over' });
    } else if (this.shipsLeft === 0) {
      const bonus = this.hurt ? 0 : 50 * this.night;
      this.score += bonus;
      const healed = this.lives < 3;
      if (healed) this.lives++;
      this.phase = 'cleared';
      this.events.push({ type: 'cleared', bonus, healed });
    }
  }

  private stepMonster(m: Monster, dt: number) {
    const k = MONSTERS[m.kind];
    m.lit = this.inBeam(m.x, m.y, m.r * 0.5);
    if (m.state === 'sleep') {
      const wake = k.wake * this.plan.drowsy * 1.25 ** this.lvl('lullaby');
      m.wake = Math.max(0, m.wake + (m.lit ? dt / wake : -dt / k.calm));
      if (m.wake >= 1) {
        m.wake = 1; m.state = 'hunt'; m.timer = k.hunt;
        this.events.push({ type: 'wake', x: m.x, y: m.y, kind: m.kind });
      }
      return;
    }
    let tx = m.homeX, ty = m.homeY, speed = k.speed;
    if (m.state === 'hunt') {
      m.timer -= dt;
      if (m.lit) speed *= 0.45 * 0.6 ** this.lvl('dazzle');
      let best = Infinity;
      for (const s of this.ships) {
        const d = dist(m.x, m.y, s.x, s.y);
        if (d < best) { best = d; tx = s.x; ty = s.y; }
      }
      if (m.timer <= 0) m.state = 'return';
    }
    const d = dist(m.x, m.y, tx, ty), step = speed * dt;
    if (d > step) { m.x += (tx - m.x) / d * step; m.y += (ty - m.y) / d * step; }
    else if (m.state === 'return') { m.x = m.homeX; m.y = m.homeY; m.state = 'sleep'; m.wake = 0; }
    // Monsters never climb into the harbor.
    const c = dist(m.x, m.y, this.cx, this.cy), keep = this.harbor + m.r;
    if (c < keep && c > 0) { m.x = this.cx + (m.x - this.cx) / c * keep; m.y = this.cy + (m.y - this.cy) / c * keep; }
  }

  private stepShip(s: Ship, dt: number) {
    const kind = SHIPS[s.kind], home = Math.atan2(this.cy - s.y, this.cx - s.x);
    s.lit = this.inBeam(s.x, s.y, s.r);
    s.glow = s.lit ? 0.7 * this.lvl('afterglow') : Math.max(0, s.glow - dt);
    let near: Monster | undefined, gap = Infinity;
    for (const m of this.monsters) {
      const g = dist(s.x, s.y, m.x, m.y) - m.r;
      if (g < gap) { gap = g; near = m; }
    }
    s.closest = Math.min(s.closest, gap - s.r);
    const steering = s.lit || s.glow > 0;
    s.peril = !steering && s.kind !== 'pirate' && !!near && gap < 130 &&
      Math.abs(wrap(Math.atan2(near.y - s.y, near.x - s.x) - s.heading)) < 0.9;
    let speed = s.speed;
    if (steering) {
      speed *= 1.2 ** this.lvl('crew');
      // The crew can see: head for harbor and swing around anything close ahead.
      let want = home;
      if (near && gap < 90 + s.r) {
        const off = wrap(Math.atan2(near.y - s.y, near.x - s.x) - home);
        if (Math.abs(off) < 1.35) want += (off > 0 ? -1 : 1) * (1.35 - Math.abs(off));
      }
      s.heading = turn(s.heading, want, kind.turn * dt);
    } else {
      const pirate = s.kind === 'pirate', toHome = dist(s.x, s.y, this.cx, this.cy);
      if (pirate && toHome < this.harbor + 110) {
        s.heading = turn(s.heading, home + Math.PI, 2 * dt);
      } else if (near && (pirate || gap < 230)) {
        // In the dark the current drags ships toward the nearest monster. Turning tightens
        // up close, otherwise a ship can circle a monster forever.
        const pull = (pirate ? 0.9 : 0.5 * this.plan.pull * 0.7 ** this.lvl('buoys')) * (this.storm ? 1.5 : 1);
        const rate = gap < 60 ? Math.max(pull, speed / (gap + near.r) * 1.4) : pull;
        s.heading = turn(s.heading, Math.atan2(near.y - s.y, near.x - s.x), rate * dt);
      }
    }
    if (s.x < 15 || s.x > this.w - 15 || s.y < 15 || s.y > this.h - 15) s.heading = turn(s.heading, home, 2 * dt);
    s.x += Math.cos(s.heading) * speed * dt;
    s.y += Math.sin(s.heading) * speed * dt;
  }

  private loseLife(type: 'wreck' | 'robbed', s: Ship) {
    this.lives--; this.streak = 0; this.hurt = true;
    this.events.push({ type, x: s.x, y: s.y });
  }

  private resolve() {
    this.ships = this.ships.filter(s => {
      const pirate = s.kind === 'pirate';
      if (dist(s.x, s.y, this.cx, this.cy) < this.harbor) {
        if (pirate) { this.loseLife('robbed', s); return false; }
        const close = s.closest < 22;
        const points = (SHIPS[s.kind].points + (close ? 10 : 0)) * this.multiplier;
        this.score += points; this.saved++; this.streak++;
        this.events.push({ type: 'saved', x: s.x, y: s.y, points, close });
        return false;
      }
      const hit = this.monsters.find(m => dist(s.x, s.y, m.x, m.y) < m.r + s.r - 8);
      if (!hit) return true;
      if (hit.state === 'hunt') hit.state = 'return';
      if (pirate) {
        const points = SHIPS.pirate.points * this.multiplier;
        this.score += points;
        this.events.push({ type: 'sunk', x: s.x, y: s.y, points });
      } else this.loseLife('wreck', s);
      return false;
    });
  }
}
