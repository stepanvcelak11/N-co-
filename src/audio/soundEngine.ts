// Procedural Web Audio synthesiser — no audio files. Lazily boots on first user gesture.
import { Minstrel } from './medieval';

export type SoundName = 'hammer' | 'coins' | 'paper' | 'drum' | 'cannon' | 'gong' | 'click' | 'fail';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private reverb: ConvolverNode | null = null;
  private noise: AudioBuffer | null = null;
  muted = false;
  volume = 0.6;

  private ensure(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
      this.reverb = this.ctx.createConvolver();
      this.reverb.buffer = this.impulse(2.2, 2.5);
      const wet = this.ctx.createGain();
      wet.gain.value = 0.32;
      this.reverb.connect(wet).connect(this.master);
      this.noise = this.makeNoise(2);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  private makeNoise(seconds: number): AudioBuffer {
    const ctx = this.ctx!;
    const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  private impulse(seconds: number, decay: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = ctx.sampleRate * seconds;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  private out(node: AudioNode, wet = true) {
    node.connect(this.master!);
    if (wet && this.reverb) node.connect(this.reverb);
  }

  private env(gain: GainNode, t: number, peak: number, attack: number, release: number) {
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(peak, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + attack + release);
  }

  private tone(freq: number, type: OscillatorType, t: number, peak: number, attack: number, release: number, wet = true, detune = 0) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.detune.value = detune;
    this.env(g, t, peak, attack, release);
    o.connect(g);
    this.out(g, wet);
    o.start(t);
    o.stop(t + attack + release + 0.05);
    return o;
  }

  private burst(t: number, dur: number, peak: number, filterType: BiquadFilterType, freq: number, q = 1, wet = true) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    this.env(g, t, peak, 0.004, dur);
    src.connect(f).connect(g);
    this.out(g, wet);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
  }

  play(name: SoundName) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const t = ctx.currentTime + 0.01;
    switch (name) {
      case 'hammer': {
        // metallic strike: inharmonic partials + noisy transient, with reverb tail
        for (const [f, p] of [[523, 0.25], [1187, 0.14], [1873, 0.09], [2731, 0.06], [3920, 0.04]] as const) this.tone(f, 'sine', t, p, 0.002, 0.9 + Math.random() * 0.3);
        this.burst(t, 0.06, 0.5, 'highpass', 2500);
        this.tone(90, 'triangle', t, 0.35, 0.002, 0.15, false);
        break;
      }
      case 'coins': {
        for (let i = 0; i < 5; i++) {
          const tt = t + i * 0.055 + Math.random() * 0.02;
          const f = 2400 + Math.random() * 1600;
          this.tone(f, 'sine', tt, 0.12, 0.001, 0.25);
          this.tone(f * 1.51, 'sine', tt, 0.06, 0.001, 0.18);
        }
        break;
      }
      case 'paper': {
        for (let i = 0; i < 3; i++) this.burst(t + i * 0.045, 0.08 + Math.random() * 0.05, 0.12, 'bandpass', 3000 + Math.random() * 2500, 0.8, false);
        break;
      }
      case 'click':
        this.burst(t, 0.025, 0.08, 'highpass', 4000, 1, false);
        break;
      case 'drum': {
        const o = this.tone(110, 'sine', t, 0.8, 0.003, 0.7, true);
        o.frequency.exponentialRampToValueAtTime(42, t + 0.5);
        this.burst(t, 0.12, 0.25, 'lowpass', 600);
        const o2 = this.tone(98, 'sine', t + 0.42, 0.55, 0.003, 0.6, true);
        o2.frequency.exponentialRampToValueAtTime(40, t + 0.9);
        break;
      }
      case 'cannon': {
        for (let i = 0; i < 4; i++) {
          const tt = t + 0.25 + i * (0.35 + Math.random() * 0.4);
          const g = 0.25 + Math.random() * 0.25;
          this.burst(tt, 1.1, g, 'lowpass', 180 + Math.random() * 120, 0.7);
          const o = this.tone(60, 'sine', tt, g, 0.01, 0.5);
          o.frequency.exponentialRampToValueAtTime(28, tt + 0.5);
        }
        break;
      }
      case 'gong': {
        for (const [f, p] of [[110, 0.3], [164, 0.2], [233, 0.15], [311, 0.1], [440, 0.05]] as const) this.tone(f, 'sine', t, p, 0.02, 3.2, true, Math.random() * 10);
        this.burst(t, 0.3, 0.15, 'bandpass', 900, 2);
        break;
      }
      case 'fail': {
        this.tone(196, 'sawtooth', t, 0.08, 0.01, 0.25, false);
        this.tone(147, 'sawtooth', t + 0.12, 0.08, 0.01, 0.35, false);
        break;
      }
    }
  }

  // ------------------------------------------------------------ ambient score
  private amb: { nodes: AudioNode[]; gain: GainNode; filter: BiquadFilterNode; timer: number | null; band: Minstrel } | null = null;
  private tension = 0.2;
  musicOn = true;

  /** Generative ambient bed: forge drone, wind, distant hammers; war drums when tension rises. */
  startAmbient() {
    if (this.amb || this.muted || !this.musicOn) return;
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    gain.gain.exponentialRampToValueAtTime(0.5, ctx.currentTime + 4);
    gain.connect(this.master);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;
    filter.Q.value = 3;
    filter.connect(gain);
    const nodes: AudioNode[] = [];
    // drone: open fifth in D, slightly detuned saws
    for (const [f, det, g] of [[36.7, -6, 0.025], [36.7, 7, 0.025], [55, 3, 0.018], [73.4, -4, 0.008]] as const) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = det;
      const og = ctx.createGain();
      og.gain.value = g;
      o.connect(og).connect(filter);
      o.start();
      nodes.push(o, og);
    }
    // slow filter breathing
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.05;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 90;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start();
    nodes.push(lfo, lfoGain);
    // wind: looping noise through a wandering bandpass
    const wind = ctx.createBufferSource();
    wind.buffer = this.noise;
    wind.loop = true;
    const wf = ctx.createBiquadFilter();
    wf.type = 'bandpass';
    wf.frequency.value = 500;
    wf.Q.value = 0.7;
    const wg = ctx.createGain();
    wg.gain.value = 0.02;
    const wl = ctx.createOscillator();
    wl.frequency.value = 0.08;
    const wlg = ctx.createGain();
    wlg.gain.value = 300;
    wl.connect(wlg).connect(wf.frequency);
    wind.connect(wf).connect(wg).connect(gain);
    wind.start();
    wl.start();
    nodes.push(wind, wf, wg, wl, wlg);
    const band = new Minstrel(ctx, gain, this.reverb, this.noise!);
    band.tension = this.tension;
    band.start();
    this.amb = { nodes, gain, filter, timer: null, band };
    this.applyTension();
    const tick = () => {
      if (!this.amb) return;
      this.ambientEvent();
      const wait = 5000 + Math.random() * (9000 - this.tension * 4000);
      this.amb.timer = window.setTimeout(tick, wait);
    };
    this.amb.timer = window.setTimeout(tick, 1500);
  }

  private ambientEvent() {
    const ctx = this.ctx;
    if (!ctx || !this.amb) return;
    const t = ctx.currentTime + 0.05;
    const out = this.amb.gain;
    const strike = (freq: number, peak: number, when: number) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = freq;
      o.type = 'sine';
      this.env(g, when, peak, 0.002, 1.4);
      o.connect(g).connect(out);
      if (this.reverb) g.connect(this.reverb);
      o.start(when);
      o.stop(when + 1.6);
    };
    if (this.tension > 0.55 && Math.random() < this.tension) {
      // distant war drums
      for (let i = 0; i < 3; i++) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        const when = t + i * 0.45;
        o.frequency.setValueAtTime(70, when);
        o.frequency.exponentialRampToValueAtTime(38, when + 0.35);
        this.env(g, when, 0.09 + this.tension * 0.08, 0.004, 0.5);
        o.connect(g).connect(out);
        o.start(when);
        o.stop(when + 0.6);
      }
    } else {
      // a hammer somewhere in the forge quarter
      const base = 700 + Math.random() * 500;
      const n = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) {
        strike(base, 0.025, t + i * 0.32);
        strike(base * 2.31, 0.012, t + i * 0.32);
      }
    }
  }

  private applyTension() {
    if (!this.amb || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.amb.filter.frequency.cancelScheduledValues(t);
    this.amb.filter.frequency.linearRampToValueAtTime(200 + this.tension * 520, t + 3);
  }

  /** 0 = calm, 1 = a capital is burning. */
  setTension(v: number) {
    this.tension = Math.max(0, Math.min(1, v));
    if (this.amb) this.amb.band.tension = this.tension;
    this.applyTension();
  }

  stopAmbient() {
    if (!this.amb || !this.ctx) return;
    const { nodes, gain, timer, band } = this.amb;
    if (timer) clearTimeout(timer);
    band.stop();
    const t = this.ctx.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    setTimeout(() => {
      for (const n of nodes) {
        if (n instanceof OscillatorNode || n instanceof AudioBufferSourceNode) {
          try {
            n.stop();
          } catch {
            /* already stopped */
          }
        }
        n.disconnect();
      }
      gain.disconnect();
    }, 1400);
    this.amb = null;
  }

  setMusic(on: boolean) {
    this.musicOn = on;
    if (on && this.ctx) this.startAmbient();
    else if (!on) this.stopAmbient();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (m) this.stopAmbient();
    else if (this.ctx) this.startAmbient();
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }
}

export const sound = new SoundEngine();
