import { describe, expect, it } from 'vitest';
import { frontNews } from '../news';
import { HONEST, playGame } from './bot';

describe('zpravodaj z fronty', () => {
  it('píše krátké a úplné věty po celou kampaň', () => {
    for (const seed of [3, 17, 42]) {
      for (const days of [1, 4, 9, 15]) {
        const s = playGame(seed, HONEST, days);
        const lines = frontNews(s);
        expect(lines.length).toBeGreaterThanOrEqual(2);
        expect(lines.length).toBeLessThanOrEqual(6);
        for (const l of lines) {
          expect(l.text).not.toMatch(/undefined|NaN|\[object/);
          expect(l.text.length).toBeLessThan(170);
          expect(l.text).not.toMatch(/Aliance (zvítězilo|nemělo)|Impérium (zvítězila|neměla)/);
        }
      }
    }
  });
});
