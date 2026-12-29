/**
 * Background music: a Web Audio "music box" Happy Birthday (public domain
 * melody, synthesised, no file download) or an <audio> element for a custom
 * MP3. Must be started from a user gesture (envelope tap / music button) so it
 * works on iOS Safari and Android Chrome.
 */
type AudioCtor = typeof AudioContext;

const N: Record<string, number> = {
  G4: 392,
  A4: 440,
  B4: 493.88,
  C5: 523.25,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  G5: 783.99,
};
const SONG: [string, number][] = [
  ['G4', 0.75],
  ['G4', 0.25],
  ['A4', 1],
  ['G4', 1],
  ['C5', 1],
  ['B4', 2],
  ['G4', 0.75],
  ['G4', 0.25],
  ['A4', 1],
  ['G4', 1],
  ['D5', 1],
  ['C5', 2],
  ['G4', 0.75],
  ['G4', 0.25],
  ['G5', 1],
  ['E5', 1],
  ['C5', 1],
  ['B4', 1],
  ['A4', 2],
  ['F5', 0.75],
  ['F5', 0.25],
  ['E5', 1],
  ['C5', 1],
  ['D5', 1],
  ['C5', 3],
];
const BEAT = 0.42;

export class MusicPlayer {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private loopTimer: number | undefined;
  private audio: HTMLAudioElement | null = null;
  playing = false;
  private listeners = new Set<(playing: boolean) => void>();

  constructor(private url: string | null) {}

  setUrl(url: string | null) {
    if (url === this.url) return;
    const was = this.playing;
    this.stop();
    this.url = url;
    this.audio = null;
    if (was) this.start();
  }

  subscribe(fn: (playing: boolean) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    for (const fn of this.listeners) fn(this.playing);
  }

  private chime(freq: number, t: number, dur: number) {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    [1, 2, 3.01].forEach((mult, k) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = k === 0 ? 'sine' : 'triangle';
      o.frequency.value = freq * mult;
      const vol = [0.32, 0.08, 0.03][k] ?? 0.03;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, 0.5) * 1.6);
      o.connect(g);
      g.connect(master);
      o.start(t);
      o.stop(t + Math.max(dur, 0.5) * 1.7);
    });
  }

  private playSongOnce() {
    const ctx = this.ctx;
    if (!ctx) return;
    let t = ctx.currentTime + 0.1;
    for (const [n, b] of SONG) {
      this.chime(N[n] ?? 440, t, b * BEAT);
      t += b * BEAT;
    }
    const total = (t - ctx.currentTime + 1.2) * 1000;
    this.loopTimer = window.setTimeout(() => {
      if (this.playing) this.playSongOnce();
    }, total);
  }

  start() {
    if (this.playing) return;
    if (this.url) {
      if (!this.audio) {
        this.audio = new Audio(this.url);
        this.audio.loop = true;
        this.audio.volume = 0.6;
      }
      this.audio.play().catch(() => {
        this.playing = false;
        this.emit();
      });
    } else {
      const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
      const AC = w.AudioContext ?? w.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.5;
        this.master.connect(this.ctx.destination);
        void this.ctx.resume();
        this.playSongOnce();
      } catch {
        return;
      }
    }
    this.playing = true;
    this.emit();
  }

  stop() {
    if (!this.playing && !this.ctx) return;
    this.playing = false;
    this.audio?.pause();
    window.clearTimeout(this.loopTimer);
    if (this.ctx) {
      const ctx = this.ctx;
      this.ctx = null;
      this.master = null;
      void ctx.close().catch(() => undefined);
    }
    this.emit();
  }

  toggle() {
    if (this.playing) this.stop();
    else this.start();
  }
}
