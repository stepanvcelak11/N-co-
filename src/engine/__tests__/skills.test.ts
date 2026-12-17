import { describe, expect, it } from 'vitest';
import { CATALOG } from '../catalog';
import { blackMarketQuote, inspectionRisk } from '../rival';
import { PATHS, SKILLS, skillCost, skillDays, type SkillId } from '../skills';
import { siteCost, siteOutput, sitesUpkeep } from '../sites';
import { createInitialState, endDay, prodDays, chooseFocus, migrateSave } from '../simulation';
import { cheatRisk, townBuys, townQuote } from '../town';
import { researchCost, researchDays } from '../tech';
import type { GameState } from '../types';

const learn = (s: GameState, ...ids: SkillId[]) => {
  s.skills!.known.push(...ids);
  return s;
};

describe('strom dovedností', () => {
  it('má 8 cest po 4 krocích a žádné mistry na startu', () => {
    expect(PATHS).toHaveLength(8);
    expect(SKILLS).toHaveLength(32);
    const s = createInitialState(3);
    expect(s.masters).toHaveLength(0);
    expect(s.masterPool).toHaveLength(0);
    expect(s.skills).toEqual({ focus: null, known: [], training: null });
  });

  it('zaměření zlevní a zrychlí kroky své cesty', () => {
    const s = createInitialState(3);
    const base = skillCost(s, 'BANKER_3');
    const d = skillDays(s, 'BANKER_3');
    const f = chooseFocus(s, 'BANKER').state;
    expect(skillCost(f, 'BANKER_3')).toBeLessThan(base);
    expect(skillDays(f, 'BANKER_3')).toBe(d - 1);
    expect(skillCost(f, 'ARMS_3')).toBe(base);
  });

  it('výrobní dovednosti zkracují výrobu a zlevňují mistrovskou kvalitu', () => {
    const s = createInitialState(3);
    const id = 'heavy_plate' as const;
    const before = prodDays(s, id);
    learn(s, 'ARMS_4');
    expect(prodDays(s, id)).toBe(Math.max(1, CATALOG[id].productionDays - 1));
    expect(prodDays(s, id)).toBeLessThanOrEqual(before);
  });

  it('obchodní a průmyslové dovednosti mění ceny a výnosy', () => {
    const s = createInitialState(3);
    s.sites = { iron: 1 };
    const lot = { id: 1, itemId: 'siege_ram' as const, quality: 'STANDARD' as const, sabotage: 'NONE' as const, qty: 3, createdDay: 1 };
    expect(townBuys('siege_ram', s)).toBe(false);
    const out = siteOutput(s, 'iron');
    const cost = siteCost(s, 'iron');
    const up = sitesUpkeep(s);
    const bm = blackMarketQuote(s, lot);
    learn(s, 'MERCHANT_4', 'INDUSTRY_1', 'INDUSTRY_2', 'INDUSTRY_3', 'SMUGGLER_1');
    expect(townBuys('siege_ram', s)).toBe(true);
    expect(townQuote(s, lot, false)).toBeGreaterThan(0);
    expect(siteOutput(s, 'iron')).toBe(out + 1);
    expect(siteCost(s, 'iron')).toBeLessThan(cost);
    expect(sitesUpkeep(s)).toBeLessThan(up);
    expect(blackMarketQuote(s, lot)).toBeGreaterThan(bm);
  });

  it('stinné dovednosti snižují riziko odhalení', () => {
    const s = createInitialState(3);
    s.factions.EMPIRE.suspicion = 80;
    const lot = { sabotage: 'BRITTLE_ALLOY' as const };
    const r = inspectionRisk(s, 'EMPIRE', lot);
    const c = cheatRisk(s, { sabotage: 'NONE' });
    learn(s, 'SABOTEUR_1', 'SMUGGLER_2');
    expect(inspectionRisk(s, 'EMPIRE', lot)).toBeLessThan(r);
    expect(cheatRisk(s, { sabotage: 'NONE' })).toBeLessThan(c);
  });

  it('vynálezce zlevní a zkrátí vývoj, bankéř dostává úrok z pokladny', () => {
    let s = createInitialState(3);
    const c = researchCost(s, 'siege_ram');
    const d = researchDays(s, 'siege_ram');
    learn(s, 'INVENTOR_1', 'INVENTOR_2', 'BANKER_3');
    expect(researchCost(s, 'siege_ram')).toBeLessThan(c);
    expect(researchDays(s, 'siege_ram')).toBe(Math.max(1, d - 1));
    s = endDay(s).state;
    expect(s.ledger.at(-1)!.items.some((i) => /Spořitelna|Savings bank/.test(i.label)) || s.todayLedger.items.some((i) => /Spořitelna|Savings bank/.test(i.label))).toBe(true);
  });

  it('starý save s mistry dostane Rychlé ruce a mistři zmizí', () => {
    const s = createInitialState(3);
    delete (s as Partial<GameState>).skills;
    s.masters = [{ id: 'm1', name: 'X', specialty: 'FORGE', speedBonus: 0.3, dailyWage: 40, loyalty: 60, sympathy: 'NEUTRAL', trait: 'STEADY', bio: '' }];
    s.workshops.FORGE.masterId = 'm1';
    const m = migrateSave(s);
    expect(m.masters).toHaveLength(0);
    expect(m.workshops.FORGE.masterId).toBeNull();
    expect(m.skills?.known).toContain('ARMS_1');
  });
});
