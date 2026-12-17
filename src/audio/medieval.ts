// Generative medieval music: a plucked lute (Karplus–Strong), a recorder, a hurdy-gurdy
// drone and a frame drum playing slow, solemn tunes in D minor/dorian, 6/8.
// No audio files; tunes are short hand-written phrases strung together at random.

type Note = [midi: number, eighths: number]; // midi 0 = rest
interface Phrase {
  tune: Note[];
  /** One chord root (midi) per 6/8 bar for the lute. */
  bass: number[];
  /** Minor or major third over the root. */
  minor: boolean[];
}

const D4 = 62, E4 = 64, F4 = 65, G4 = 67, A4 = 69, B4 = 71, C5 = 72, D5 = 74, E5 = 76, F5 = 77, G5 = 79, A5 = 81;
const C4 = 60, Bb4 = 70, Bb3 = 58;

const PHRASES: Phrase[] = [
  // A — the opening dance
  { tune: [[D4, 2], [E4, 1], [F4, 2], [G4, 1], [A4, 3], [G4, 2], [F4, 1], [E4, 2], [D4, 1], [E4, 2], [F4, 1], [D4, 6]], bass: [50, 50, 48, 50], minor: [true, true, false, true] },
  // B — rising answer
  { tune: [[A4, 2], [C5, 1], [D5, 2], [C5, 1], [A4, 3], [G4, 3], [F4, 2], [G4, 1], [A4, 2], [G4, 1], [F4, 3], [E4, 3]], bass: [50, 48, 53, 45], minor: [true, false, false, true] },
  // C — high and proud
  { tune: [[D5, 3], [C5, 2], [A4, 1], [G4, 2], [A4, 1], [F4, 3], [E4, 2], [F4, 1], [G4, 2], [E4, 1], [D4, 6]], bass: [50, 48, 48, 50], minor: [true, false, false, true] },
  // D — skipping
  { tune: [[F4, 1], [G4, 1], [A4, 1], [A4, 2], [F4, 1], [G4, 1], [A4, 1], [B4, 1], [C5, 3], [A4, 2], [G4, 1], [F4, 2], [E4, 1], [D4, 3], [0, 3]], bass: [53, 48, 45, 50], minor: [false, false, true, true] },
  // E — the slow lament (used when calm)
  { tune: [[A4, 3], [G4, 2], [F4, 1], [E4, 4], [D4, 2], [F4, 3], [E4, 2], [C4, 1], [D4, 6]], bass: [50, 48, 46, 50], minor: [true, false, false, true] },
  // F — fanfare-ish (used when tense)
  { tune: [[D5, 1], [D5, 1], [D5, 1], [A4, 3], [C5, 1], [C5, 1], [C5, 1], [G4, 3], [F4, 2], [G4, 1], [A4, 2], [F4, 1], [E4, 3], [D4, 3]], bass: [50, 48, 53, 50], minor: [true, false, false, true] },
  // H — solemn chant, long notes (index 7)
  { tune: [[D5, 4], [C5, 2], [A4, 6], [Bb4, 3], [A4, 3], [G4, 6]], bass: [50, 53, 43, 45], minor: [true, false, true, true] },
  // I — the vigil (index 8)
  { tune: [[F4, 3], [G4, 3], [A4, 6], [G4, 2], [F4, 2], [E4, 2], [D4, 6]], bass: [50, 46, 48, 50], minor: [true, false, false, true] },
  // J — low descent (index 9)
  { tune: [[A4, 6], [G4, 3], [F4, 3], [E4, 4], [F4, 2], [D4, 3], [Bb3, 3]], bass: [50, 46, 45, 46], minor: [true, false, true, false] },
  // G — upper ornament
  { tune: [[E5, 1], [F5, 1], [G5, 1], [A5, 3], [G5, 2], [F5, 1], [E5, 2], [D5, 1], [C5, 2], [D5, 1], [E5, 3], [D5, 3]], bass: [50, 48, 48, 50], minor: [true, false, false, true] },
];

const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export class Minstrel {
  private ctx: AudioContext;
  private out: GainNode;
  private wet: AudioNode | null;
  private plucks = new Map<number, AudioBuffer>();
  private noise: AudioBuffer;
  private timer: number | null = null;
  private next = 0; // audio time of the next bar
  private queue: { phrase: Phrase; bar: number; voice: 'recorder' | 'lute' }[] = [];
  private drone: { nodes: AudioNode[]; g: GainNode } | null = null;
  private restUntil = 0;
  tension = 0.2;

  constructor(ctx: AudioContext, dest: AudioNode, wet: AudioNode | null, noise: AudioBuffer) {
    this.ctx = ctx;
    this.wet = wet;
    this.noise = noise;
    this.out = ctx.createGain();
    this.out.gain.value = 1.4;
    this.out.connect(dest);
  }

  /** Karplus–Strong string, rendered once per pitch. */
  private pluck(m: number): AudioBuffer {
    const hit = this.plucks.get(m);
    if (hit) return hit;
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * 1.8);
    const buf = this.ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    const period = Math.max(2, Math.round(sr / hz(m)));
    const ring = new Float32Array(period);
    for (let i = 0; i < period; i++) ring[i] = Math.random() * 2 - 1;
    let idx = 0;
    const damp = 0.996;
    for (let i = 0; i < len; i++) {
      const a = ring[idx];
      const b = ring[(idx + 1) % period];
      const v = (a + b) * 0.5 * damp;
      ring[idx] = v;
      d[i] = a;
      idx = (idx + 1) % period;
    }
    this.plucks.set(m, buf);
    return buf;
  }

  private send(node: AudioNode, wet = 1) {
    node.connect(this.out);
    if (this.wet && wet > 0) node.connect(this.wet);
  }

  private lute(m: number, t: number, peak: number) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.pluck(m);
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1700;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.7);
    src.connect(f).connect(g);
    this.send(g);
    src.start(t);
    src.stop(t + 1.8);
  }

  private recorder(m: number, t: number, dur: number, peak: number) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = hz(m);
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = hz(m) * 2;
    const g2 = ctx.createGain();
    g2.gain.value = 0.12;
    // breath vibrato after the attack
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 4.4;
    const lg = ctx.createGain();
    lg.gain.setValueAtTime(0, t);
    lg.gain.linearRampToValueAtTime(dur > 0.5 ? 2.5 : 0, t + Math.min(dur, 0.45));
    lfo.connect(lg);
    lg.connect(o.frequency);
    lg.connect(o2.detune);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 2100;
    const g = ctx.createGain();
    // legato: each note swells in and fades into the next
    const end = t + dur;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + Math.min(0.12, dur * 0.4));
    g.gain.setValueAtTime(peak * 0.9, Math.max(t + 0.13, end - 0.05));
    g.gain.exponentialRampToValueAtTime(0.0001, end + 0.22);
    o.connect(f);
    o2.connect(g2).connect(f);
    f.connect(g);
    this.send(g);
    // a puff of breath
    const b = ctx.createBufferSource();
    b.buffer = this.noise;
    const bf = ctx.createBiquadFilter();
    bf.type = 'bandpass';
    bf.frequency.value = hz(m) * 3;
    bf.Q.value = 2;
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.0001, t);
    bg.gain.exponentialRampToValueAtTime(peak * 0.08, t + 0.03);
    bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    b.connect(bf).connect(bg);
    this.send(bg, 0);
    for (const x of [o, o2, lfo]) {
      x.start(t);
      x.stop(end + 0.3);
    }
    b.start(t, Math.random());
    b.stop(t + 0.12);
  }

  private drum(t: number, peak: number) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(55, t + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    o.connect(g);
    this.send(g, 0.5);
    o.start(t);
    o.stop(t + 0.35);
    // skin slap
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 900;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.exponentialRampToValueAtTime(peak * 0.35, t + 0.003);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    n.connect(f).connect(ng);
    this.send(ng, 0.3);
    n.start(t, Math.random());
    n.stop(t + 0.1);
  }

  private startDrone() {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.04, ctx.currentTime + 4);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 420;
    f.Q.value = 0.5;
    f.connect(g);
    this.send(g, 0.8);
    const nodes: AudioNode[] = [f];
    for (const [m, det] of [[38, -5], [45, 4], [50, 2]] as const) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = hz(m);
      o.detune.value = det;
      o.connect(f);
      o.start();
      nodes.push(o);
    }
    this.drone = { nodes, g };
  }

  private eighth(): number {
    return 0.31 - this.tension * 0.04;
  }

  private pickPhrases() {
    const tense = this.tension > 0.65;
    const pool = [7, 8, 9, 4, 2, 1, 7, 8, tense ? 5 : 9];
    const first = [7, 8, 0][Math.floor(Math.random() * 3)];
    const order = [first, ...Array.from({ length: 2 }, () => pool[Math.floor(Math.random() * pool.length)]), 7];
    order.forEach((i, k) => {
      const voice = k === 1 && Math.random() < 0.4 ? 'lute' : 'recorder';
      for (let bar = 0; bar < 4; bar++) this.queue.push({ phrase: PHRASES[i], bar, voice });
    });
  }

  /** Schedules one 6/8 bar starting at t. */
  private bar(t: number) {
    const item = this.queue.shift()!;
    const { phrase, bar, voice } = item;
    const e = this.eighth();
    // lute: root – fifth – octave – third pattern
    const root = phrase.bass[bar];
    const third = root + (phrase.minor[bar] ? 3 : 4);
    this.lute(root, t, 0.17);
    this.lute(root + 7, t + 2 * e, 0.08);
    this.lute(third + 12, t + 3 * e, 0.07);
    this.lute(root + 12, t + 4 * e, 0.06);
    // drum: strong on 1 and 4, ghosts when tense
    const dp = 0.05 + this.tension * 0.09;
    this.drum(t, dp);
    if (this.tension > 0.45) this.drum(t + 3 * e, dp * 0.55);
    if (this.tension > 0.75) this.drum(t + 5 * e, dp * 0.3);
    // melody notes that fall into this bar
    let pos = 0;
    for (const [m, len] of phrase.tune) {
      const start = pos;
      pos += len;
      if (start < bar * 6 || start >= bar * 6 + 6 || !m) continue;
      const at = t + (start - bar * 6) * e;
      if (voice === 'lute') this.lute(m + 12, at, 0.16);
      else this.recorder(m + 12, at, len * e, 0.06);
    }
    return 6 * e;
  }

  start() {
    if (this.timer !== null) return;
    this.startDrone();
    this.next = this.ctx.currentTime + 0.6;
    const tick = () => {
      const now = this.ctx.currentTime;
      while (this.next < now + 0.5) {
        if (this.next < this.restUntil) {
          this.next = this.restUntil;
          continue;
        }
        if (!this.queue.length) {
          // a breath between tunes
          if (this.next > this.ctx.currentTime + 1) this.restUntil = this.next + 3 + Math.random() * 5;
          this.pickPhrases();
          if (this.restUntil > this.next) continue;
        }
        this.next += this.bar(this.next);
      }
    };
    tick();
    this.timer = window.setInterval(tick, 150);
  }

  stop() {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    this.queue = [];
    if (this.drone) {
      const { nodes, g } = this.drone;
      const t = this.ctx.currentTime;
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1);
      setTimeout(() => {
        for (const n of nodes) {
          if (n instanceof OscillatorNode) n.stop();
          n.disconnect();
        }
        g.disconnect();
      }, 1200);
      this.drone = null;
    }
    const t = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(t);
    this.out.gain.setValueAtTime(this.out.gain.value, t);
    this.out.gain.linearRampToValueAtTime(0, t + 1);
    const out = this.out;
    setTimeout(() => out.disconnect(), 3000);
  }
}
