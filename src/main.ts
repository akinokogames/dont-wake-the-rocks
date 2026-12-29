import * as Phaser from 'phaser';
import '@fontsource-variable/fredoka/index.css';
import './style.css';
import { GameScene } from './scene.ts';
import { firstFrameReady, inPlayables, loadSave } from './platform.ts';

const parent = document.getElementById('game')!;
// Draw at the screen's real pixel density (capped at 2x) so phones stay sharp.
const dpr = Math.min(2, window.devicePixelRatio || 1);
const size = () => [Math.max(1, Math.round(parent.clientWidth * dpr)), Math.max(1, Math.round(parent.clientHeight * dpr))] as const;

// Google Play requires this link inside the app; YouTube Playables must not link out.
if (inPlayables || import.meta.env.MODE === 'youtube') document.getElementById('privacy')!.remove();
firstFrameReady();
await Promise.all([loadSave(), document.fonts.load('700 30px "Fredoka Variable"').catch(() => [])]);
// Let the loading screen appear before the heavy work of drawing sprites starts.
await new Promise(r => requestAnimationFrame(() => setTimeout(r)));
const [width, height] = size();
const game = new Phaser.Game({
  type: Phaser.AUTO, parent, backgroundColor: '#082736', banner: false,
  scale: { mode: Phaser.Scale.NONE, width, height, zoom: 1 / dpr },
  audio: { noAudio: true },
  scene: GameScene,
});
new ResizeObserver(() => { const [w, h] = size(); if (game.isBooted) game.scale.resize(w, h); }).observe(parent);
if (import.meta.env.DEV) Object.assign(window, { game });
