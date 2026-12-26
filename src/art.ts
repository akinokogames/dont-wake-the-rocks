// Every sprite is drawn in code at 2x size, so there are no image files to license or load.
import type * as Phaser from 'phaser';

export const SS = 2;
type C = CanvasRenderingContext2D;
const INK = '#10202b';
export const LAMPS = [
  { name: 'Amber', color: 0xffb765, need: 0 },
  { name: 'Rose', color: 0xff8fa6, need: 25 },
  { name: 'Mint', color: 0x9dffcf, need: 75 },
  { name: 'Violet', color: 0xc9adff, need: 150 },
  { name: 'Moon', color: 0xe8f4ff, need: 300 },
];

function shape(c: C, fill: string, path: () => void, line = 3) {
  c.beginPath(); path();
  c.fillStyle = fill; c.fill();
  if (line) { c.lineWidth = line; c.strokeStyle = INK; c.stroke(); }
}
const poly = (c: C, ...p: number[]) => {
  c.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.closePath();
};
const ell = (c: C, x: number, y: number, rx: number, ry = rx) => { c.moveTo(x + rx, y); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); };

function hull(c: C, len: number, deep: number, color: string, band: string) {
  shape(c, color, () => {
    c.moveTo(-len, -deep * 0.5);
    c.lineTo(len * 1.12, -deep * 0.7);
    c.quadraticCurveTo(len * 0.9, deep, len * 0.45, deep);
    c.lineTo(-len * 0.65, deep);
    c.quadraticCurveTo(-len, deep * 0.8, -len, -deep * 0.5);
  });
  c.fillStyle = band;
  c.fillRect(-len * 0.86, -deep * 0.1, len * 1.72, deep * 0.28);
}
function face(c: C, x: number, y: number, w: number, awake: boolean, eye = 7) {
  for (const s of [-1, 1]) {
    if (awake) {
      shape(c, '#fff1b8', () => ell(c, x + s * w, y, eye * 1.25), 2.5);
      shape(c, '#c22f3c', () => ell(c, x + s * w, y + 1, eye * 0.5), 0);
      c.lineWidth = 4; c.strokeStyle = INK;
      c.beginPath(); c.moveTo(x + s * (w + eye * 1.4), y - eye * 1.9); c.lineTo(x + s * (w - eye * 1.1), y - eye * 0.9); c.stroke();
    } else {
      c.lineWidth = 3; c.strokeStyle = INK;
      c.beginPath(); c.arc(x + s * w, y - 2, eye, 0.2 * Math.PI, 0.8 * Math.PI); c.stroke();
    }
  }
  c.lineWidth = 3; c.strokeStyle = INK;
  if (awake) {
    shape(c, '#4a1226', () => { c.moveTo(x - w, y + eye * 2); c.quadraticCurveTo(x, y + eye * 4.4, x + w, y + eye * 2); c.closePath(); });
    c.fillStyle = '#fff';
    for (const s of [-0.5, 0, 0.5]) { c.beginPath(); poly(c, x + s * w - 4, y + eye * 2, x + s * w + 4, y + eye * 2, x + s * w, y + eye * 2 + 6); c.fill(); }
  } else {
    c.beginPath(); ell(c, x + 2, y + eye * 2.1, 3.5, 3); c.stroke();
  }
}

const MON: Record<string, (c: C, awake: boolean) => void> = {
  grump(c, awake) {
    const body = awake ? '#a5506f' : '#6f8790', dark = awake ? '#7f3556' : '#546b75';
    if (awake) for (const s of [-1, 1]) shape(c, dark, () => ell(c, s * 40, 10, 12, 16));
    shape(c, body, () => {
      c.moveTo(-38, 26); c.quadraticCurveTo(-46, -8, -22, -26); c.quadraticCurveTo(-4, -42, 16, -30);
      c.quadraticCurveTo(44, -16, 39, 26); c.quadraticCurveTo(0, 36, -38, 26);
    });
    c.fillStyle = dark; c.globalAlpha = 0.6;
    c.beginPath(); ell(c, 26, -10, 6, 4); ell(c, -29, 12, 5, 4); ell(c, 24, 18, 7, 4); c.fill(); c.globalAlpha = 1;
    shape(c, '#63a267', () => { c.moveTo(-24, -24); c.quadraticCurveTo(-4, -46, 18, -30); c.quadraticCurveTo(10, -20, 2, -26); c.quadraticCurveTo(-8, -16, -24, -24); });
    face(c, 0, -2, 13, awake);
  },
  snapper(c, awake) {
    const body = awake ? '#e0603f' : '#a77a63', dark = awake ? '#b23f2a' : '#83594a';
    for (const s of [-1, 1]) {
      const y = awake ? -20 : 10;
      c.lineWidth = 6; c.strokeStyle = INK; c.beginPath(); c.moveTo(s * 18, 6); c.lineTo(s * 30, y + 4); c.stroke();
      shape(c, dark, () => { c.moveTo(s * 32, y); c.arc(s * 32, y, 11, s > 0 ? -0.9 : Math.PI + 0.9 + 0.7, s > 0 ? -1.6 + Math.PI * 2 - 0.0 : Math.PI + 0.9 + Math.PI * 2); c.closePath(); });
    }
    shape(c, body, () => { c.moveTo(-27, 14); c.quadraticCurveTo(-26, -24, 0, -25); c.quadraticCurveTo(26, -24, 27, 14); c.quadraticCurveTo(0, 27, -27, 14); });
    c.fillStyle = dark; c.beginPath(); ell(c, 0, -18, 5, 3); ell(c, -13, -13, 3, 2); ell(c, 13, -13, 3, 2); c.fill();
    face(c, 0, -1, 9, awake, 5);
  },
  oldone(c, awake) {
    const body = awake ? '#7c4bb0' : '#566a8c', dark = awake ? '#59318a' : '#40526f';
    for (const s of [-1, 1]) for (const k of [0, 1]) {
      const x = s * (40 + k * 17), up = awake ? 38 - k * 14 : 2;
      c.lineCap = 'round';
      for (const [w, col] of [[17, INK], [11, dark]] as const) {
        c.lineWidth = w; c.strokeStyle = col;
        c.beginPath(); c.moveTo(s * 28, 32); c.quadraticCurveTo(x, 34, x + s * 3, 16 - up); c.stroke();
      }
    }
    shape(c, body, () => { c.moveTo(-50, 36); c.bezierCurveTo(-60, -66, 60, -66, 50, 36); c.quadraticCurveTo(0, 50, -50, 36); });
    c.fillStyle = dark; c.globalAlpha = 0.7;
    c.beginPath(); ell(c, -18, -26, 8, 6); ell(c, 8, -32, 6, 4); ell(c, 27, -16, 7, 5); c.fill(); c.globalAlpha = 1;
    for (const [x, y] of [[-37, 12], [-31, 23], [36, 18]]) shape(c, '#d9d3bd', () => ell(c, x, y, 5, 4), 2);
    face(c, 0, 0, 18, awake, 9);
  },
};

const SHIP: Record<string, (c: C) => void> = {
  fishing(c) {
    shape(c, '#f6efdf', () => c.rect(-15, -24, 17, 20));
    shape(c, '#e0563f', () => c.rect(-18, -29, 23, 6));
    c.fillStyle = '#7fd0e6'; c.fillRect(-8, -19, 7, 7);
    c.lineWidth = 3; c.strokeStyle = INK; c.beginPath(); c.moveTo(12, -4); c.lineTo(12, -30); c.lineTo(24, -14); c.stroke();
    hull(c, 25, 11, '#3f8fb5', '#f6efdf');
  },
  skiff(c) {
    c.lineWidth = 3; c.strokeStyle = INK; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -40); c.stroke();
    shape(c, '#fff8e8', () => { c.moveTo(3, -38); c.quadraticCurveTo(26, -20, 22, -8); c.lineTo(3, -8); c.closePath(); });
    shape(c, '#f0a13c', () => { c.moveTo(-3, -34); c.quadraticCurveTo(-18, -20, -17, -8); c.lineTo(-3, -8); c.closePath(); });
    hull(c, 20, 8, '#d9573f', '#fff8e8');
  },
  liner(c) {
    for (const x of [-16, 4]) { shape(c, '#e0563f', () => c.rect(x, -42, 11, 18)); c.fillStyle = INK; c.fillRect(x, -42, 11, 5); }
    shape(c, '#fffaf0', () => c.rect(-30, -26, 56, 18));
    c.fillStyle = '#ffce5c'; for (let x = -25; x < 22; x += 9) c.fillRect(x, -20, 5, 6);
    hull(c, 43, 14, '#2f4f73', '#fffaf0');
  },
  pirate(c) {
    c.lineWidth = 3; c.strokeStyle = '#7a4a2c'; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -46); c.stroke();
    shape(c, '#2b2230', () => { c.moveTo(-19, -40); c.lineTo(19, -40); c.quadraticCurveTo(27, -22, 18, -9); c.lineTo(-18, -9); c.quadraticCurveTo(-10, -24, -19, -40); });
    c.fillStyle = '#fff';
    c.beginPath(); ell(c, 4, -27, 7, 6); c.rect(0, -23, 8, 6); c.fill();
    c.fillStyle = '#2b2230'; c.beginPath(); ell(c, 1, -27, 2, 2); ell(c, 7, -27, 2, 2); c.fill();
    hull(c, 26, 12, '#6b3b2a', '#d9a13c');
  },
};

export function makeTextures(scene: Phaser.Scene) {
  const tex = (key: string, w: number, h: number, draw: (c: C) => void) => {
    const el = document.createElement('canvas');
    el.width = w * SS; el.height = h * SS;
    const c = el.getContext('2d')!;
    c.scale(SS, SS); c.translate(w / 2, h / 2);
    c.lineJoin = 'round'; c.lineCap = 'round';
    draw(c);
    scene.textures.addCanvas(key, el);
  };
  const radial = (key: string, r: number, stops: [number, string][]) => tex(key, r * 2, r * 2, c => {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    for (const [o, col] of stops) g.addColorStop(o, col);
    c.fillStyle = g; c.fillRect(-r, -r, r * 2, r * 2);
  });

  for (const [k, draw] of Object.entries(SHIP)) tex(`ship-${k}`, 110, 110, draw);
  for (const [k, draw] of Object.entries(MON)) {
    tex(`mon-${k}-sleep`, 150, 130, c => draw(c, false));
    tex(`mon-${k}-wake`, 150, 130, c => draw(c, true));
  }
  radial('glow', 128, [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,.45)'], [1, 'rgba(255,255,255,0)']]);
  radial('sea', 512, [[0, '#1d6f78'], [0.35, '#12505f'], [0.7, '#0b3547'], [1, '#082736']]);
  tex('fog', 400, 260, c => {
    for (const [x, y, r] of [[-90, 20, 90], [0, -20, 115], [95, 15, 90], [-40, 40, 80], [50, 45, 80]]) {
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(176,204,212,.6)'); g.addColorStop(1, 'rgba(176,204,212,0)');
      c.fillStyle = g; c.fillRect(-200, -130, 400, 260);
    }
  });
  tex('wave', 44, 14, c => {
    c.strokeStyle = '#fff'; c.lineWidth = 2.5;
    c.beginPath(); c.moveTo(-18, 2); c.quadraticCurveTo(-9, -6, 0, 2); c.quadraticCurveTo(9, -6, 18, 2); c.stroke();
  });
  tex('ripple', 200, 200, c => { c.strokeStyle = '#fff'; c.lineWidth = 5; c.beginPath(); ell(c, 0, 0, 92, 92); c.stroke(); });
  tex('foam', 16, 16, c => { c.fillStyle = '#fff'; c.beginPath(); ell(c, 0, 0, 6); c.fill(); });
  tex('plank', 18, 8, c => shape(c, '#b97a4a', () => c.rect(-7, -2, 14, 4), 1.5));
  tex('spark', 24, 24, c => { c.fillStyle = '#fff'; c.beginPath(); poly(c, 0, -11, 3, -3, 11, 0, 3, 3, 0, 11, -3, 3, -11, 0, -3, -3); c.fill(); });
  tex('zed', 22, 22, c => { c.strokeStyle = '#d5ecf0'; c.lineWidth = 3.5; c.beginPath(); c.moveTo(-6, -7); c.lineTo(6, -7); c.lineTo(-6, 7); c.lineTo(6, 7); c.stroke(); });
  tex('warn', 40, 40, c => {
    shape(c, '#ff4d3f', () => ell(c, 0, 0, 16));
    c.fillStyle = '#fff'; c.fillRect(-2.5, -9, 5, 11); c.beginPath(); ell(c, 0, 7, 3); c.fill();
  });
  tex('rain', 4, 40, c => { c.strokeStyle = '#cfeaf2'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -18); c.lineTo(0, 18); c.stroke(); });
  tex('island', 190, 120, c => {
    c.fillStyle = 'rgba(255,255,255,.18)'; c.beginPath(); ell(c, 0, 12, 92, 44); c.fill();
    shape(c, '#e3c58f', () => ell(c, 0, 10, 78, 34));
    shape(c, '#5b9c62', () => ell(c, -4, 3, 58, 23), 0);
    for (const s of [-1, 1]) shape(c, '#8a5d3b', () => c.rect(s * 70 - 16, 12, 32, 8), 2.5);
    for (const [x, y] of [[-38, 0], [32, 6]]) {
      shape(c, '#7b4f33', () => c.rect(x - 2, y - 4, 5, 10), 2);
      shape(c, '#357a55', () => poly(c, x - 13, y - 3, x, y - 32, x + 13, y - 3));
    }
  });
  // The lamp sits exactly at this texture's center, where the beam starts.
  tex('tower', 90, 180, c => {
    shape(c, '#f7f0e2', () => poly(c, -13, 14, 13, 14, 21, 76, -21, 76));
    c.save(); c.beginPath(); poly(c, -13, 14, 13, 14, 21, 76, -21, 76); c.clip();
    c.fillStyle = '#dd4b3e'; c.fillRect(-30, 24, 60, 13); c.fillRect(-30, 51, 60, 13); c.restore();
    c.lineWidth = 3; c.strokeStyle = INK; c.beginPath(); poly(c, -13, 14, 13, 14, 21, 76, -21, 76); c.stroke();
    shape(c, '#6b3f2c', () => { c.moveTo(-6, 76); c.lineTo(-6, 68); c.arc(0, 68, 6, Math.PI, 0); c.lineTo(6, 76); c.closePath(); }, 2.5);
    shape(c, '#31485a', () => c.rect(-19, 9, 38, 7));
    shape(c, '#fff6cf', () => c.rect(-11, -11, 22, 20));
    shape(c, '#dd4b3e', () => { c.moveTo(-17, -10); c.quadraticCurveTo(-12, -27, 0, -31); c.quadraticCurveTo(12, -27, 17, -10); c.closePath(); });
  });
  // Soft-edged cone with a half angle of 0.17 rad, pointing right from the left edge.
  tex('beam', 1000, 380, c => {
    c.translate(-500, 0);
    for (let i = 0; i < 48; i++) {
      c.fillStyle = 'rgba(255,255,255,.026)';
      const half = Math.tan(0.17 * (1 - i / 49)) * 1000;
      c.beginPath(); poly(c, 0, 0, 1000, -half, 1000, half); c.fill();
    }
    c.globalCompositeOperation = 'destination-in';
    const g = c.createLinearGradient(0, 0, 1000, 0);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.6, 'rgba(0,0,0,.6)'); g.addColorStop(1, 'rgba(0,0,0,.12)');
    c.fillStyle = g; c.fillRect(0, -190, 1000, 380);
  });
}
