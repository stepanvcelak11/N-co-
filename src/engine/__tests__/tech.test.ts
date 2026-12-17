import { describe, expect, it } from 'vitest';
import { CATALOG, ITEM_IDS } from '../catalog';
import { capacityOf, configureLabourer, createInitialState, endDay, enqueueProduction, hireLabourer, migrateSave, startResearch } from '../simulation';
import { STARTING_TECH, TECH, knownItems, mutLabourerShop, researchDays, suggestTargets, techState, workshopOpen } from '../tech';
import type { GameState } from '../types';

function fresh(seed = 4242): GameState {
  const s = createInitialState(seed);
  s.pendingEventId = null;
  return s;
}

function nextDay(s: GameState): GameState {
  const r = endDay(s);
  expect(r.ok).toBe(true);
  const n = r.state;
  n.pendingEventId = null;
  return n;
}

describe('strom vývoje (Rýsovna)', () => {
  it('nová hra zná jen dva kovářské recepty a otevřenou má jen kovárnu', () => {
    const s = fresh();
    expect(knownItems(s).sort()).toEqual([...STARTING_TECH].sort());
    expect(workshopOpen(s, 'FORGE')).toBe(true);
    expect(workshopOpen(s, 'CARPENTRY')).toBe(false);
    expect(workshopOpen(s, 'ALCHEMY')).toBe(false);
  });

  it('každý výrobek je ve stromu právě jednou a požadavky existují', () => {
    const inTree = TECH.map((n) => n.item);
    for (const id of ITEM_IDS) if (!STARTING_TECH.includes(id)) expect(inTree).toContain(id);
    for (const n of TECH) for (const r of n.requires) expect(ITEM_IDS).toContain(r);
  });

  it('neznámý recept nejde vyrábět', () => {
    const s = fresh();
    s.gold = 5000;
    s.materials = { iron: 50, coal: 50, wood: 50, sulfur: 50, leather: 50 };
    const r = enqueueProduction(s, { workshop: 'FORGE', itemId: 'heavy_plate', qty: 1, quality: 'STANDARD', sabotage: 'NONE', intendedFor: null });
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/Rýsovn/);
  });

  it('vývoj stojí zlato, běží dny a pak recept odemkne dílnu', () => {
    let s = fresh();
    s.gold = 5000;
    expect(techState(s, 'trebuchet')).toBe('locked');
    expect(startResearch(s, 'trebuchet').ok).toBe(false);
    const days = researchDays(s, 'heavy_crossbows');
    const r = startResearch(s, 'heavy_crossbows');
    expect(r.ok).toBe(true);
    expect(r.state.gold).toBeLessThan(5000);
    expect(startResearch(r.state, 'field_medicine').ok).toBe(false); // one at a time
    s = r.state;
    for (let i = 0; i < days; i++) {
      expect(workshopOpen(s, 'CARPENTRY')).toBe(false);
      s = nextDay(s);
      if (s.ending) return;
    }
    expect(techState(s, 'heavy_crossbows')).toBe('known');
    expect(workshopOpen(s, 'CARPENTRY')).toBe(true);
    expect(s.tech!.researching).toBeNull();
    expect(s.chronicle.some((c) => c.text.includes('Otevírá se'))).toBe(true);
  });

  it('mistr v dílně zkrátí vývoj o den', () => {
    const s = fresh();
    s.workshops.FORGE.masterId = null;
    const base = researchDays(s, 'heavy_plate');
    s.workshops.FORGE.masterId = 'm-test';
    expect(researchDays(s, 'heavy_plate')).toBe(Math.max(1, base - 1));
  });

  it('frakce objednávají jen známé výrobky', () => {
    let s = fresh(77);
    for (let i = 0; i < 8 && !s.ending; i++) s = nextDay(s);
    for (const c of s.contracts) expect(knownItems(s)).toContain(c.itemId);
  });

  it('staré uložené hry bez stromu znají všechno', () => {
    const s = fresh();
    delete (s as Partial<GameState>).tech;
    delete (s as Partial<GameState>).labourer;
    const m = migrateSave(s);
    expect(knownItems(m).length).toBe(ITEM_IDS.length);
    expect(m.labourer?.hired).toBe(false);
  });
});

describe('nádeník', () => {
  it('každé ráno dokoupí suroviny do cílového stavu a nese mzdu', () => {
    let s = fresh();
    s.gold = 3000;
    s.materials.iron = 2;
    s = hireLabourer(s).state;
    s = configureLabourer(s, { targets: { iron: 12 }, reserve: 0 }).state;
    s = nextDay(s);
    if (s.ending) return;
    expect(s.materials.iron).toBeGreaterThanOrEqual(12);
    expect(s.todayLedger.items.some((i) => i.label.startsWith('Nádeník'))).toBe(true);
    expect(s.labourer!.last!.bought.some((b) => b.res === 'iron')).toBe(true);
  });

  it('nesáhne na rezervu', () => {
    let s = fresh();
    s = hireLabourer(s).state;
    s = configureLabourer(s, { targets: { iron: 99 }, reserve: 100000 }).state;
    const iron = s.materials.iron;
    s = nextDay(s);
    if (s.ending) return;
    expect(s.materials.iron).toBe(iron);
    expect(s.labourer!.last!.skipped.join()).toMatch(/rezerva/);
  });

  it('režim „jen levně“ vynechá předraženou surovinu', () => {
    let s = fresh();
    s.gold = 5000;
    s = hireLabourer(s).state;
    s = configureLabourer(s, { targets: { sulfur: 10 }, reserve: 0, cheapOnly: true }).state;
    const t = structuredClone(s);
    t.materials.sulfur = 0;
    t.prices.sulfur = 999;
    const before = t.gold;
    const msg = mutLabourerShop(t);
    expect(msg).toMatch(/Vynechal/);
    expect(t.labourer!.last!.skipped.join()).toMatch(/drahé/);
    expect(t.materials.sulfur).toBe(0);
    expect(t.gold).toBe(before);
  });

  it('návrh cílů počítá jen se známými recepty', () => {
    const s = fresh();
    const t = suggestTargets(s, (ws) => capacityOf(s, ws));
    const needSulfur = knownItems(s).some((id) => (CATALOG[id].materials.sulfur ?? 0) > 0);
    if (!needSulfur) expect(t.sulfur).toBe(0);
    expect(t.iron).toBeGreaterThan(0);
  });
});
