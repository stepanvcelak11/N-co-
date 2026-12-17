import { describe, expect, it } from 'vitest';
import { createInitialState, endDay, sabotageRival, sellToTown } from '../simulation';
import { DAY_MODS, dayMod, goalProgress, mutDailyStart, rivalCooldownLeft, rivalSabotageCost, weakerSide, type DayModId } from '../daily';
import { RIVAL } from '../rival';
import { TOWN, townQuote } from '../town';
import type { GameState } from '../types';

function fresh(seed = 5150): GameState {
  const s = createInitialState(seed);
  s.pendingEventId = null;
  s.gold = 5000;
  return s;
}

function withMod(s: GameState, mod: DayModId): GameState {
  s.daily = { day: s.day, mod, goals: s.daily?.goals ?? [] };
  return s;
}

describe('ráz dne a úkoly dne', () => {
  it('první den je všední a má tři úkoly; první je pomoct slabší straně', () => {
    const s = fresh();
    expect(dayMod(s)).toBe('CALM');
    expect(s.daily?.goals.length).toBe(3);
    expect(s.daily?.goals[0].kind).toBe('DELIVER');
    expect(s.daily?.goals[0].faction).toBe(weakerSide(s));
  });

  it('ráz dne se střídá, je deterministický a nikdy nepohne generátorem náhody', () => {
    const seen = new Set<DayModId>();
    for (let day = 3; day <= 45; day++) {
      const s = fresh(77);
      s.day = day;
      const rng = s.rng;
      mutDailyStart(s);
      expect(s.rng).toBe(rng);
      seen.add(s.daily!.mod);
      const again = fresh(77);
      again.day = day;
      mutDailyStart(again);
      expect(again.daily!.mod).toBe(s.daily!.mod);
      expect(again.daily!.goals.map((g) => g.kind)).toEqual(s.daily!.goals.map((g) => g.kind));
    }
    expect(seen.size).toBeGreaterThanOrEqual(6);
    for (const m of seen) expect(DAY_MODS[m].name.length).toBeGreaterThan(3);
  });

  it('splněný úkol vyplatí odměnu večer', () => {
    let s = fresh();
    s.stock = [{ id: 9901, itemId: 'light_blades', quality: 'STANDARD', sabotage: 'NONE', qty: 3, createdDay: 1 }];
    s.daily = { day: s.day, mod: 'CALM', goals: [{ kind: 'TOWN', target: 3, start: s.flags.townPcs ?? 0, gold: 30 }] };
    s = sellToTown(s, 9901).state;
    expect(goalProgress(s, s.daily!.goals[0])).toBe(3);
    const n = endDay(s).state;
    expect(n.ledger[n.ledger.length - 1].items.some((i) => /Úkol dne/.test(i.label) && i.amount === 30)).toBe(true);
    expect(n.chronicle.some((c) => /Úkol dne splněn/.test(c.text))).toBe(true);
  });

  it('Grimmův konvoj: noční návštěva za polovinu a bez čekání', () => {
    const s = withMod(fresh(), 'GRIMM_CONVOY');
    s.flags.rivalSabotageDay = s.day;
    expect(rivalCooldownLeft(s)).toBe(0);
    expect(rivalSabotageCost(s)).toBe(Math.round(RIVAL.sabotageCost / 2));
    const r = sabotageRival(s);
    expect(r.ok).toBe(true);
    expect(r.state.gold).toBe(5000 - Math.round(RIVAL.sabotageCost / 2));
  });

  it('trhový den: město platí víc a koupí víc', () => {
    const base = fresh();
    const lot = { qty: 20, itemId: 'light_blades' as const, quality: 'STANDARD' as const };
    const normal = townQuote(base, { ...lot, qty: 1 }, false);
    const s = fresh();
    s.day = 3;
    let found = false;
    for (let d = 3; d < 60 && !found; d++) {
      s.day = d;
      mutDailyStart(s);
      found = dayMod(s) === 'MARKET_DAY';
    }
    expect(found).toBe(true);
    expect(s.town!.demand).toBeGreaterThanOrEqual(TOWN.maxDemand + 6);
    expect(townQuote(s, { ...lot, qty: 1 }, false)).toBeGreaterThan(normal);
  });
});
