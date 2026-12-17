import { describe, expect, it } from 'vitest';
import { BETTING, betChance, betOdds, canBet, createInitialState, endDay, placeBet } from '../simulation';
import { enemyOf } from '../campaign';
import type { GameState } from '../types';

function battleDay(seed = 4040): GameState {
  const s = createInitialState(seed);
  s.pendingEventId = null;
  s.gold = 3000;
  s.operation.regroupDays = 0;
  return s;
}

describe('sázková kancelář', () => {
  it('kurzy odpovídají šancím a jsou v mezích', () => {
    const s = battleDay();
    const a = s.operation.attacker;
    expect(betChance(s, a) + betChance(s, enemyOf(a))).toBeCloseTo(1, 5);
    for (const f of [a, enemyOf(a)]) {
      expect(betOdds(s, f)).toBeGreaterThanOrEqual(BETTING.minOdds);
      expect(betOdds(s, f)).toBeLessThanOrEqual(BETTING.maxOdds);
    }
    // the favourite pays less
    const fav = betChance(s, a) > 0.5 ? a : enemyOf(a);
    expect(betOdds(s, fav)).toBeLessThanOrEqual(betOdds(s, enemyOf(fav)));
  });

  it('jedna sázka denně, jen v bitevní den, vklad se odečte', () => {
    const s = battleDay();
    const side = betChance(s, 'EMPIRE') <= BETTING.maxChance ? 'EMPIRE' : 'ALLIANCE';
    const r = placeBet(s, side, 100);
    expect(r.ok).toBe(true);
    expect(r.state.gold).toBe(2900);
    expect(canBet(r.state)).toBe(false);
    expect(placeBet(r.state, 'ALLIANCE', 50).ok).toBe(false);
    const calm = battleDay();
    calm.operation.regroupDays = 2;
    expect(placeBet(calm, 'EMPIRE', 100).ok).toBe(false);
    expect(placeBet(battleDay(), 'EMPIRE', 77).ok).toBe(false);
  });

  it('velká sázka zvedne podezření strany, proti které sázíte', () => {
    const s = battleDay();
    const side = betChance(s, 'EMPIRE') <= BETTING.maxChance ? 'EMPIRE' : 'ALLIANCE';
    const other = enemyOf(side);
    const before = s.factions[other].suspicion;
    const r = placeBet(s, side, 500);
    expect(r.state.factions[other].suspicion).toBe(before + BETTING.rumourSuspicion);
  });

  it('na téměř jistého favorita Sámo sázky nebere', () => {
    const s = battleDay();
    s.factions[enemyOf(s.operation.attacker)].troops = 1;
    s.factions[enemyOf(s.operation.attacker)].morale = 5;
    expect(betChance(s, s.operation.attacker)).toBeGreaterThan(BETTING.maxChance);
    expect(placeBet(s, s.operation.attacker, 100).ok).toBe(false);
  });

  it('po bitvě se sázka vyhodnotí: výhra vyplatí vklad × kurz', () => {
    let won = 0;
    let lost = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const s = battleDay(seed);
      const a = s.operation.attacker;
      const side = betChance(s, a) <= BETTING.maxChance ? a : enemyOf(a);
      const r = placeBet(s, side, 100);
      const odds = r.state.bet!.odds;
      const n = endDay(r.state).state;
      expect(n.bet).toBeUndefined();
      const rep = n.reports[n.reports.length - 1];
      const attWon = (rep.progressAfter > rep.progressBefore) === (side === a);
      const items = n.ledger[n.ledger.length - 1].items;
      const win = items.find((i) => /Výhra v sázce/.test(i.label));
      if (attWon) {
        won++;
        expect(win?.amount).toBe(Math.round(100 * odds));
      } else {
        lost++;
        expect(win).toBeUndefined();
      }
    }
    expect(won + lost).toBe(40);
  });
});
