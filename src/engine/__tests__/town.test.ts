import { describe, expect, it } from 'vitest';
import { createInitialState, endDay, sellToTown } from '../simulation';
import { TOWN, cheatRisk, townQty, townQuote, townState } from '../town';
import type { GameState, ItemId, Lot } from '../types';

function fresh(seed = 4321): GameState {
  const s = createInitialState(seed);
  s.pendingEventId = null;
  s.gold = 100;
  s.stock = [];
  return s;
}

function addLot(s: GameState, itemId: ItemId, qty: number, extra: Partial<Lot> = {}): number {
  const id = 9000 + s.stock.length;
  s.stock.push({ id, itemId, quality: 'STANDARD', sabotage: 'NONE', qty, createdDay: s.day, ...extra });
  return id;
}

describe('městský trh', () => {
  it('poctivý prodej přinese zlato a zvedne pověst, válku nehne', () => {
    const s = fresh();
    const id = addLot(s, 'light_blades', 4);
    const quote = townQuote(s, s.stock[0], false);
    const front = JSON.stringify(s.nodeOwner) + JSON.stringify(s.arsenal);
    const fac = JSON.stringify(s.factions);
    const r = sellToTown(s, id);
    expect(r.ok).toBe(true);
    expect(r.state.gold).toBe(100 + quote);
    expect(quote).toBeGreaterThan(0);
    expect(r.state.town?.rep).toBe(TOWN.startRep + TOWN.honestRep);
    expect(r.state.stock.find((l) => l.id === id)).toBeUndefined();
    expect(JSON.stringify(r.state.nodeOwner) + JSON.stringify(r.state.arsenal)).toBe(front);
    expect(JSON.stringify(r.state.factions)).toBe(fac);
  });

  it('město kupuje jen omezené množství a jen civilní zboží', () => {
    const s = fresh();
    const id = addLot(s, 'light_blades', 30);
    const first = townState(s).demand;
    let r = sellToTown(s, id);
    expect(r.ok).toBe(true);
    expect(r.state.stock.find((l) => l.id === id)?.qty).toBe(30 - first);
    r = sellToTown(r.state, id);
    expect(r.ok).toBe(false);
    const s2 = fresh();
    const bad = addLot(s2, 'siege_ram', 2);
    expect(townQty(s2, s2.stock[0])).toBe(0);
    expect(sellToTown(s2, bad).ok).toBe(false);
  });

  it('přes noc se poptávka doplní', () => {
    const s = fresh();
    const id = addLot(s, 'halberds', 30);
    const r = sellToTown(s, id);
    expect(r.state.town?.demand).toBe(0);
    const n = endDay(r.state).state;
    if (n.ending) return;
    expect(n.town?.demand).toBe(TOWN.refill);
  });

  it('šizení platí víc, ale riziko roste s každým podvodem', () => {
    const s = fresh();
    addLot(s, 'light_blades', 2);
    expect(townQuote(s, s.stock[0], true)).toBeGreaterThan(townQuote(s, s.stock[0], false));
    const r0 = cheatRisk(s, s.stock[0]);
    s.town = { rep: 60, demand: 10, heat: 3 };
    expect(cheatRisk(s, s.stock[0])).toBeGreaterThan(r0);
    expect(cheatRisk(s, { sabotage: 'BRITTLE_ALLOY' } as Lot)).toBeGreaterThan(cheatRisk(s, s.stock[0]));
  });

  it('přistižení = pokuta a propad pověsti; nepřistižení = drobná ztráta pověsti', () => {
    let caught = 0;
    let free = 0;
    for (let seed = 1; seed < 80 && (caught === 0 || free === 0); seed++) {
      const s = fresh(seed);
      s.town = { rep: 60, demand: 10, heat: 2 };
      const id = addLot(s, 'light_blades', 3);
      const quote = townQuote(s, s.stock[0], true);
      const r = sellToTown(s, id, true);
      expect(r.ok).toBe(true);
      const rep = r.state.town!.rep;
      if (rep === 60 - TOWN.cheat.repLoss) {
        free++;
        expect(r.state.gold).toBe(100 + quote);
      } else {
        caught++;
        expect(rep).toBe(60 - TOWN.cheat.caughtRep);
        expect(r.state.gold).toBe(100 + quote - Math.round(quote * TOWN.cheat.fine));
      }
      expect(r.state.town!.heat).toBe(3);
    }
    expect(caught).toBeGreaterThan(0);
    expect(free).toBeGreaterThan(0);
  });

  it('sabotované zboží je vždy šizení', () => {
    const s = fresh();
    const id = addLot(s, 'light_blades', 2, { sabotage: 'BRITTLE_ALLOY' });
    const r = sellToTown(s, id, false);
    expect(r.ok).toBe(true);
    expect(r.state.town!.heat).toBe(1);
    expect(r.state.town!.rep).toBeLessThan(TOWN.startRep);
  });

  it('pod 20 pověsti je trh zavřený, pověst se pomalu vrací', () => {
    const s = fresh();
    s.town = { rep: 15, demand: 10, heat: 0 };
    const id = addLot(s, 'light_blades', 2);
    expect(sellToTown(s, id).ok).toBe(false);
    const n = endDay(s).state;
    if (n.ending) return;
    expect(n.town!.rep).toBe(16);
  });
});
