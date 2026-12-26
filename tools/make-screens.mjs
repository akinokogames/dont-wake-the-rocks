// Takes store screenshots of staged but real game scenes. Usage: npm run dev, then node tools/make-screens.mjs
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', URL = process.argv[2] ?? 'http://localhost:5173/';
const dir = mkdtempSync(join(tmpdir(), 'shots-')), wait = ms => new Promise(r => setTimeout(r, ms));
const edge = spawn(EDGE, ['--headless', '--remote-debugging-port=9444', '--no-first-run', '--hide-scrollbars', `--user-data-dir=${dir}`, 'about:blank'], { stdio: 'ignore' });
let t; for (let i = 0; i < 50 && !t; i++) { await wait(200); try { t = (await (await fetch('http://localhost:9444/json')).json()).find(x => x.type === 'page'); } catch {} }
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
let id = 0; const wants = new Map(); ws.onmessage = m => { const d = JSON.parse(m.data); wants.get(d.id)?.(d.result ?? d.error); };
const send = (method, params = {}) => new Promise(r => { wants.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const run = async f => { const r = await send('Runtime.evaluate', { expression: `(${f})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); };
await send('Emulation.setDeviceMetricsOverride', { width: 540, height: 960, deviceScaleFactor: 2, mobile: true });
await send('Page.navigate', { url: URL }); await wait(5000);
await run(`() => {
  window.sc = game.scene.getScene('game'); document.getElementById('playBtn').click(); document.getElementById('toast').style.display = 'none';
  const R = { grump: 36, snapper: 27, oldone: 50 }, S = { fishing: 15, skiff: 12, liner: 22, pirate: 16 };
  // Positions are in the 720 x 1280 game world; the lamp is at 360, 640.
  window.stage = (night, score, lives, streak, left, aim, ships, monsters) => {
    sc.startNight(night); const s = sc.sim; document.getElementById('toast').classList.remove('on');
    Object.assign(s, { score, lives, streak, toSpawn: left });
    s.spawnIn = 99; s.target = s.beam = Math.atan2(aim[1] - 640, aim[0] - 360);
    s.ships = ships.map(([kind, x, y, to], i) => ({ id: 9000 + night * 100 + i, kind, x, y, r: S[kind], heading: to ? Math.atan2(to[1] - y, to[0] - x) : Math.atan2(640 - y, 360 - x), speed: 14, lit: false, glow: 0, closest: 99, peril: false }));
    s.monsters = monsters.map(([kind, x, y, wake = 0, hunt], i) => ({ id: 8000 + night * 100 + i, kind, x, y, homeX: x, homeY: y, r: R[kind], wake: hunt ? 1 : wake, state: hunt ? 'hunt' : 'sleep', timer: 9, lit: false }));
  };
}`);
const shots = [
  ['1-guide', `() => { stage(2, 120, 3, 4, 3, [560, 330], [['fishing', 545, 350], ['skiff', 150, 1010, [300, 1100]]], [['grump', 190, 330], ['grump', 560, 960]]); setTimeout(() => sc.react({ type: 'saved', x: 285, y: 660, points: 20, close: true }), 500); }`],
  ['2-waking', `() => stage(4, 860, 3, 8, 6, [170, 330], [['liner', 235, 445], ['fishing', 560, 900, [600, 1060]]], [['oldone', 150, 290, .55], ['grump', 590, 1085], ['snapper', 570, 330]])`],
  ['3-hunted', `() => stage(6, 1980, 2, 11, 7, [540, 900], [['fishing', 470, 800], ['skiff', 150, 420, [90, 250]]], [['grump', 560, 965, 1, true], ['snapper', 640, 860, 1, true], ['oldone', 175, 1010], ['grump', 170, 230]])`],
  ['4-storm', `() => stage(10, 5240, 3, 17, 12, [160, 900], [['liner', 215, 845], ['pirate', 530, 330, [610, 230]], ['fishing', 560, 1010, [500, 1130]]], [['grump', 620, 215], ['oldone', 140, 260], ['snapper', 480, 1150], ['grump', 130, 1090], ['snapper', 640, 700]])`],
  ['5-upgrade', `() => { stage(5, 1460, 3, 9, 0, [600, 300], [], [['grump', 150, 300], ['oldone', 570, 1050]]); }`],
];
for (const [name, f] of shots) {
  await run(f); await wait(name === '5-upgrade' ? 3500 : 1400);
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`store/screenshots/${name}.png`, Buffer.from(data, 'base64'));
}
await send('Browser.close'); await wait(800);
try { rmSync(dir, { recursive: true, force: true }); } catch {}
process.exit(0);
