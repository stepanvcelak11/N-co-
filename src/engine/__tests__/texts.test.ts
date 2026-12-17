import { describe, expect, it } from 'vitest';
import { EVENTS } from '../events';
import { createInitialState } from '../simulation';
import { BALANCER_SHARK, HONEST, LANG_FINGERPRINT, SHARK, playGame } from './bot';

// Komisařka Lyra (Aliance) is a woman: the verb after her name must be feminine.
const MASC_AFTER_LYRA = /Lyra\b[^.!?„“]{0,30}?\b(zapsal|poslal|poděkoval|podepsal|obvinil|rozlomil|přikývl|nabídl|vzkázal|odmítl|řekl|slíbil|zuřil|varoval|pozval|přijal|zaplatil|nechal|dal|vzal)\b/;

function texts(): string[] {
  const out: string[] = [];
  for (let seed = 1; seed <= 25; seed++) {
    const base = createInitialState(seed * 101);
    for (const ev of EVENTS) {
      for (const opt of ev.options) {
        try {
          out.push(opt.apply(structuredClone(base)));
        } catch {
          /* option not applicable to this state */
        }
      }
    }
  }
  for (const [i, strat] of [HONEST, SHARK, BALANCER_SHARK].entries()) {
    for (let seed = 1; seed <= 4; seed++) {
      const s = playGame(seed * 31 + i, strat);
      out.push(...s.chronicle.map((c) => c.text));
      if (s.endingText) out.push(s.endingText);
    }
  }
  return out;
}

describe('Czech texts', () => {
  const all = texts();

  it('collects a meaningful corpus', () => {
    expect(all.length).toBeGreaterThan(200);
  });

  it('uses feminine verbs for Komisařka Lyra', () => {
    const bad = all.filter((t) => MASC_AFTER_LYRA.test(t));
    expect(bad).toEqual([]);
  });

  it('never leaves a gender placeholder like (a) or undefined in text', () => {
    const bad = all.filter((t) => /\w\(a\)|undefined|NaN|\[object/.test(t));
    expect(bad).toEqual([]);
  });

  it('plays the same game as in English (language never touches the RNG)', () => {
    const s = playGame(4242, SHARK, 30);
    expect([s.rng, s.day, Math.round(s.gold)]).toEqual(LANG_FINGERPRINT);
  });
});
