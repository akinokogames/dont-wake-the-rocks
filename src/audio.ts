// All sound is synthesized here, so there are no audio files to license or download.
import { save, hostAudioOn } from './platform.ts';

const CHORDS = [[57, 60, 64, 67], [53, 57, 60, 64], [48, 55, 60, 64], [55, 59, 62, 67]];
const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);

class Sound {
  private ctx?: AudioContext;
  private master!: GainNode;
  private music!: GainNode;
  private sfx!: GainNode;
  private noise!: AudioBuffer;
  private nextBeat = 0;
  private beat = 0;
  private host = hostAudioOn();

  /** Browsers only allow sound after a tap, so call this from input handlers. */
  unlock() {
    if (!this.ctx) {
      try { this.ctx = new AudioContext(); } catch { return; }
      const c = this.ctx, gain = (to: AudioNode) => { const g = c.createGain(); g.connect(to); return g; };
      this.master = gain(c.destination);
      this.music = gain(this.master);
      this.sfx = gain(this.master);
      this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const sea = c.createBufferSource(), low = c.createBiquadFilter(), vol = gain(this.sfx);
      const swell = c.createOscillator(), depth = c.createGain();
      sea.buffer = this.noise; sea.loop = true;
      low.type = 'lowpass'; low.frequency.value = 420;
      vol.gain.value = 0.05; swell.frequency.value = 0.11; depth.gain.value = 0.025;
      swell.connect(depth).connect(vol.gain);
      sea.connect(low).connect(vol);
      sea.start(); swell.start();
      this.apply();
    }
    if (this.ctx.state !== 'running') void this.ctx.resume();
  }
  setHost(on: boolean) { this.host = on; this.apply(); }
  suspend() { void this.ctx?.suspend(); }
  resume() { void this.ctx?.resume(); }
  apply() {
    if (!this.ctx) return;
    this.master.gain.value = this.host ? 1 : 0;
    this.music.gain.value = save.music ? 0.5 : 0;
    this.sfx.gain.value = save.sfx ? 0.8 : 0;
  }

  private tone(to: AudioNode, type: OscillatorType, f0: number, f1: number, at: number, len: number, vol: number, attack = 0.01) {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, at);
    o.frequency.exponentialRampToValueAtTime(f1, at + len);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(vol, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g).connect(to);
    o.start(at); o.stop(at + len + 0.05);
  }
  private burst(freq: number, len: number, vol: number) {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime;
    s.buffer = this.noise; f.type = 'lowpass';
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(80, t + len);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(g).connect(this.sfx);
    s.start(t); s.stop(t + len);
  }

  play(name: 'saved' | 'close' | 'wake' | 'wreck' | 'sunk' | 'robbed' | 'click' | 'cleared' | 'over' | 'thunder' | 'stir') {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, s = this.sfx;
    const run = (notes: number[], gap: number, len: number, vol: number) =>
      notes.forEach((n, i) => this.tone(s, 'triangle', hz(n), hz(n), t + i * gap, len, vol));
    if (name === 'saved') run([76, 81], 0.08, 0.35, 0.22);
    if (name === 'close') run([76, 81, 88], 0.07, 0.4, 0.22);
    if (name === 'cleared') run([69, 72, 76, 81, 84], 0.11, 0.6, 0.2);
    if (name === 'over') run([69, 65, 62, 57], 0.22, 0.8, 0.2);
    if (name === 'click') this.tone(s, 'sine', 660, 880, t, 0.09, 0.12);
    if (name === 'stir') this.tone(s, 'sine', 120, 90, t, 0.3, 0.2, 0.08);
    if (name === 'sunk') { this.burst(900, 0.5, 0.35); run([64, 71], 0.09, 0.3, 0.16); }
    if (name === 'wreck') { this.burst(1600, 0.6, 0.6); this.tone(s, 'square', 180, 50, t, 0.4, 0.12); }
    if (name === 'robbed') { this.tone(s, 'sawtooth', 300, 90, t, 0.5, 0.14); this.burst(700, 0.3, 0.3); }
    if (name === 'thunder') this.burst(300, 2, 0.6);
    if (name === 'wake') { this.tone(s, 'sawtooth', 70, 130, t, 0.7, 0.2, 0.15); this.tone(s, 'sawtooth', 74, 124, t, 0.7, 0.16, 0.15); }
  }

  /** Call every frame: schedules a slow, never-quite-repeating tune slightly ahead of time. */
  tick(danger: boolean) {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    if (this.nextBeat < c.currentTime) this.nextBeat = c.currentTime + 0.05;
    while (this.nextBeat < c.currentTime + 0.2) {
      const chord = CHORDS[Math.floor(this.beat / 8) % CHORDS.length], at = this.nextBeat;
      if (this.beat % 8 === 0) {
        for (const n of chord) this.tone(this.music, 'sine', hz(n), hz(n), at, 4.2, 0.07, 1.2);
        this.tone(this.music, 'triangle', hz(chord[0] - 12), hz(chord[0] - 12), at, 3.5, 0.12, 0.1);
      }
      if (Math.random() < 0.55) {
        const n = chord[Math.floor(Math.random() * 4)] + 12 * (1 + Math.floor(Math.random() * 2));
        this.tone(this.music, 'triangle', hz(n), hz(n), at, 1.4, 0.07);
      }
      if (danger) this.tone(this.music, 'sine', 62, 45, at, 0.25, 0.5);
      this.beat++;
      this.nextBeat += 0.5;
    }
  }
}
export const sound = new Sound();
