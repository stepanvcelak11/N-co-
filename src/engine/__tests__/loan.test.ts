import { describe, expect, it } from 'vitest';
import { LOAN_DEFERRALS, createInitialState, dailyWages, endDay } from '../simulation';
import type { GameState } from '../types';

function due(gold: number, amount = 2600, deferred = 0): GameState {
  const s = createInitialState(777);
  s.pendingEventId = null;
  s.gold = gold + dailyWages(s);
  s.flags.loanActive = 1;
  s.pendingEffects.push({ day: s.day + 1, kind: 'loan_due', data: { amount, deferred } });
  return s;
}

describe('úvěr Vorlů', () => {
  it('s dost penězi se splatí celý', () => {
    const n = endDay(due(5000)).state;
    expect(n.flags.loanActive).toBe(0);
    expect(n.pendingEffects.some((e) => e.kind === 'loan_due')).toBe(false);
  });

  it('bez peněz si Vorel vezme pokladnu a zbytek s pokutou odloží', () => {
    const n = endDay(due(1000)).state;
    expect(n.ending).not.toBe('ABYSS_BANKRUPT');
    const next = n.pendingEffects.find((e) => e.kind === 'loan_due');
    expect(next).toBeDefined();
    expect(Number(next!.data!.amount)).toBeGreaterThan(1600);
    expect(Number(next!.data!.deferred)).toBe(1);
    expect(n.flags.loanActive).toBe(1);
  });

  it('po vyčerpání odkladů už Vorel nečeká', () => {
    const n = endDay(due(100, 2600, LOAN_DEFERRALS)).state;
    expect(n.ending).toBe('ABYSS_BANKRUPT');
  });
});
