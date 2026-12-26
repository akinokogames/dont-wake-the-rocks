// Menus and HUD are plain HTML over the canvas: crisp text, real buttons, keyboard focus.
import { save } from './platform.ts';
import { LAMPS } from './art.ts';
import { UPGRADES, type Sim, type UpgradeId } from './sim.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const svg = (d: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const ICONS: Record<UpgradeId, string> = {
  lens: 'M3 12 21 5v14z', gears: 'M12 3a9 9 0 1 0 9 9M21 4v8h-8',
  lullaby: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-3-3h3M20 16a3 3 0 1 1-3-3h3',
  dazzle: 'M12 2v5M12 17v5M2 12h5M17 12h5M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3',
  crew: 'M3 15h18l-3 5H6zM12 3v12M12 4l7 8h-7', buoys: 'M8 17 10 6h4l2 11M5 17h14l-2 4H7zM12 6V2',
  afterglow: 'M12 6v6l4 3M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', harbor: 'M12 8v13M5 13c0 5 3 8 7 8s7-3 7-8M8 11h8M12 3a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5',
  repair: 'M12 20C4 14 3 10 5 7s6-2 7 1c1-3 5-4 7-1s1 7-7 13z',
};
const color = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
const SCREENS = ['title', 'upgrade', 'pause', 'over'] as const;
export type Screen = typeof SCREENS[number] | 'play';

export const ui = {
  show(screen: Screen) {
    for (const s of SCREENS) $(s).hidden = s !== screen;
    $('hud').hidden = screen === 'title';
    $('pauseBtn').hidden = screen !== 'play';
    if (screen !== 'play') $('toast').classList.remove('on');
    if (screen !== 'play') $(screen).querySelector<HTMLElement>('.main')?.focus({ preventScroll: true });
  },
  on(id: string, fn: () => void) { $(id).addEventListener('click', fn); },
  toggles(onChange: () => void) {
    const draw = () => document.querySelectorAll<HTMLElement>('[data-toggle]').forEach(b => {
      const k = b.dataset.toggle as 'music' | 'sfx';
      b.textContent = `${k === 'music' ? 'Music' : 'Sound'} ${save[k] ? 'on' : 'off'}`;
      b.setAttribute('aria-pressed', String(save[k]));
    });
    document.querySelectorAll<HTMLElement>('[data-toggle]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.toggle as 'music' | 'sfx';
      save[k] = !save[k]; draw(); onChange();
    }));
    draw();
  },
  title(onLamp: () => void) {
    $('best').textContent = save.best ? `Best ${save.best.toLocaleString()}, night ${save.bestNight}` : 'Guide the ships home. Let the rocks sleep.';
    const next = LAMPS.find(l => l.need > save.saved);
    $('lampNote').textContent = next ? `${next.name} lamp in ${next.need - save.saved} more ships` : 'All lamps found';
    $('lamps').replaceChildren(...LAMPS.map((l, i) => {
      const b = document.createElement('button'), open = save.saved >= l.need;
      b.className = 'lamp'; b.disabled = !open;
      b.style.setProperty('--c', color(l.color));
      b.setAttribute('aria-label', open ? `${l.name} lamp` : `${l.name} lamp, locked`);
      b.setAttribute('aria-pressed', String(i === save.lamp));
      b.onclick = () => { save.lamp = i; ui.title(onLamp); onLamp(); };
      return b;
    }));
  },
  hud(s: Sim) {
    const set = (id: string, v: string) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
    set('score', s.score.toLocaleString());
    set('mult', s.multiplier > 1 ? `x${s.multiplier}` : '');
    set('night', `Night ${s.night}`);
    set('left', `${s.shipsLeft} ${s.shipsLeft === 1 ? 'ship' : 'ships'} to go`);
    const lives = $('lives');
    if (lives.childElementCount !== s.lives) {
      lives.innerHTML = svg(ICONS.repair).repeat(s.lives);
      lives.setAttribute('aria-label', `${s.lives} lives`);
    }
  },
  upgrade(s: Sim, bonus: number, healed: boolean, ids: UpgradeId[], pick: (id: UpgradeId) => void) {
    $('cleared').textContent = `Night ${s.night} survived`;
    $('bonus').textContent = [bonus ? `No losses: +${bonus}.` : '', healed ? 'You got a life back.' : '', 'Choose one upgrade.'].filter(Boolean).join(' ');
    $('cards').replaceChildren(...ids.map((id, i) => {
      const b = document.createElement('button'), u = UPGRADES[id];
      b.className = i ? 'card' : 'card main';
      b.innerHTML = `${svg(ICONS[id])}<span><b>${u.name}</b>${u.text}</span>`;
      b.onclick = () => pick(id);
      return b;
    }));
    ui.show('upgrade');
  },
  over(s: Sim, record: boolean, lamp?: string) {
    $('final').textContent = s.score.toLocaleString();
    $('record').textContent = record ? 'New best!' : `Best ${save.best.toLocaleString()}`;
    $('stats').textContent = `Night ${s.night}, ${s.saved} ${s.saved === 1 ? 'ship' : 'ships'} saved`;
    $('unlock').textContent = lamp ? `You found the ${lamp} lamp. Pick it on the title screen.` : '';
    ui.show('over');
  },
  toast(text: string, ms = 4200) {
    const t = $('toast');
    t.textContent = text;
    t.classList.remove('on'); void t.offsetWidth;
    t.style.setProperty('--ms', `${ms}ms`);
    t.classList.add('on');
  },
};
