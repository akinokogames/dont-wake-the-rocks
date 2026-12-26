// Plays many seeded games with simple bots to see whether the rules reward good play.
import { Sim, wrap, type Ship } from '../src/sim.ts';

const seeded = (a: number) => () => {
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const at = (s: Sim, o: { x: number; y: number }) => Math.atan2(o.y - s.cy, o.x - s.cx);
const gap = (s: Sim, sh: Ship) => Math.min(...s.monsters.map(m =>
  (Math.hypot(m.x - sh.x, m.y - sh.y) - m.r) / sh.speed - (m.state === 'hunt' ? 2 : 0)));
const urgent = (s: Sim, all = false) =>
  s.ships.filter(x => all || x.kind !== 'pirate').sort((a, b) => gap(s, a) - gap(s, b))[0];

// A new player: slow to react, imprecise, fixates on one ship, and often notices the ring late.
const noise = seeded(99);
let focus = 0, notices = false;
const novice = (s: Sim) => {
  let u = s.ships.find(x => x.id === focus);
  if (!u) { u = urgent(s, noise() < 0.3); focus = u?.id ?? 0; }
  if (!u) return;
  const a = at(s, u) + (noise() - 0.5) * 0.24;
  const m = s.monsters.find(m => m.state === 'sleep' && m.wake > 0.6 && Math.abs(wrap(at(s, m) - a)) < s.beamHalf + 0.1);
  if (!m) notices = noise() < 0.6;
  s.target = m && notices ? wrap(at(s, m) + (wrap(a - at(s, m)) >= 0 ? 1 : -1) * (s.beamHalf + 0.3)) : a;
};

const bots: Record<string, (s: Sim) => void> = {
  idle: () => {},
  novice,
  spin: s => { s.target = wrap(s.beam + 1); },
  // Follows the ship in most danger, ignoring sleepers and lighting pirates too.
  greedy: s => { const u = urgent(s, true); if (u) s.target = at(s, u); },
  // Leaves pirates dark and looks away before a monster wakes.
  careful: s => {
    const u = urgent(s);
    if (!u) {
      const p = s.ships[0];
      if (p) s.target = wrap(at(s, p) + Math.PI);
      return;
    }
    const a = at(s, u);
    const m = s.monsters.find(m => m.state === 'sleep' && m.wake > 0.6 && Math.abs(wrap(at(s, m) - a)) < s.beamHalf + 0.12);
    s.target = m ? wrap(at(s, m) + (wrap(a - at(s, m)) >= 0 ? 1 : -1) * (s.beamHalf + 0.2)) : a;
  },
};
const GAMES = 150, MAX_NIGHT = 30;
const q = (v: number[], p: number) => [...v].sort((a, b) => a - b)[Math.floor(p * (v.length - 1))];
// Pass "tall" or "wide" to run one half, so both can run at the same time.
const worlds = { tall: [720, 1280], wide: [1280, 720] };
for (const [name, [w, h]] of Object.entries(worlds)) {
  if (process.argv[2] && process.argv[2] !== name) continue;
  console.log(`world ${w}x${h}`);
  for (const [name, bot] of Object.entries(bots)) {
    const nights: number[] = [], scores: number[] = [], times: number[] = [];
    let stuck = 0, first = 0;
    for (let i = 0; i < GAMES; i++) {
      const rng = seeded(i + 1), s = new Sim(w, h, rng);
      s.startNight(1);
      let began = 0;
      for (let f = 0; s.phase !== 'over' && s.night <= MAX_NIGHT; f++) {
        if (f % (bot === novice ? 33 : 9) === 0) bot(s); // reacts in ~550 ms or ~150 ms
        s.step(1 / 60);
        s.events.length = 0;
        if (s.time - began > 400) { stuck++; break; }
        if (s.phase === 'cleared') {
          if (s.night === 1) first++;
          s.upgrade(s.offer()[0]);
          s.startNight(s.night + 1);
          began = s.time;
        }
      }
      nights.push(s.night); scores.push(s.score); times.push(s.time);
    }
    console.log(`  ${name.padEnd(8)} night p10/50/90 ${q(nights, .1)}/${q(nights, .5)}/${q(nights, .9)}  median score ${q(scores, .5)}` +
      `  median time ${q(times, .5).toFixed(0)}s  cleared night 1 ${(100 * first / GAMES).toFixed(0)}%  stuck ${stuck}`);
  }
}
