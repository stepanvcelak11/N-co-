import { describe, expect, it } from 'vitest';
import { CATALOG } from '../catalog';
import { blackMarketQuote, inspectionRisk } from '../rival';
import { COMBOS, activeCombos, mod, perks, MAX_FOCUS, PATHS, SKILLS, SKILL_BY_ID, normalizeSkills, pointsForWar, pointsLeft, skillCost, skillDays, slots, type SkillId } from '../skills';
import { SITE_STORE, siteCost, siteOutput, siteStoreCap, sitesUpkeep } from '../sites';
import { createInitialState, endDay, prodDays, chooseFocus, migrateSave, startSkill, queueMax } from '../simulation';
import { cheatRisk, townBuys, townQuote } from '../town';
import { researchCost, researchDays } from '../tech';
import type { GameState } from '../types';

const learn = (s: GameState, ...ids: SkillId[]) => {
  s.skills!.known = [...s.skills!.known, ...ids];
  return s;
};

describe('strom dovedností', () => {
  it('má 8 rozvětvených cest po 9 uzlech, každá se větví jinak, a žádné mistry na startu', () => {
    expect(PATHS).toHaveLength(8);
    expect(SKILLS).toHaveLength(72);
    for (const p of PATHS) expect(p.branches).toHaveLength(2);
    expect(SKILL_BY_ID.ARMS_M.requires).toEqual(['ARMS_A1', 'ARMS_B1']);
    expect(SKILL_BY_ID.ARMS_C.requires).toEqual(['ARMS_A3', 'ARMS_M']);
    // not symmetric: the paths do not all share one shape
    const shapes = new Set(PATHS.map((p) => SKILLS.filter((k) => k.path === p.id).map((k) => `${k.key}<${k.requires.join(',').replace(/[A-Z]+_/g, '')}@${k.ang}`).join(' ')));
    expect(shapes.size).toBe(8);
    // every node is reachable from its root
    for (const k of SKILLS) for (const r of k.requires) expect(SKILL_BY_ID[r].path).toBe(k.path);
    const s = createInitialState(3);
    expect(s.masters).toHaveLength(0);
    expect(s.skills).toEqual({ focus: [], known: [], training: [] });
  });

  it('za celou válku jde otevřít zhruba třetinu stromu', () => {
    const s = createInitialState(3);
    const war = pointsForWar(s);
    expect(war).toBeGreaterThanOrEqual(Math.floor(SKILLS.length / 3) - 2);
    expect(war).toBeLessThanOrEqual(Math.ceil(SKILLS.length / 3) + 2);
    expect(pointsLeft(s)).toBe(2);
  });

  it('víc zaměření najednou: každé dá kořen a učební místo', () => {
    let s = createInitialState(3);
    s.gold = 5000;
    expect(slots(s)).toBe(1);
    s = chooseFocus(s, 'ARMS').state;
    // the 2nd focus waits until three nodes are learned
    expect(chooseFocus(s, 'BANKER').ok).toBe(false);
    learn(s, 'ARMS_A1', 'ARMS_B1', 'ARMS_M');
    s = chooseFocus(s, 'BANKER').state;
    expect(chooseFocus(s, 'MERCHANT').ok).toBe(false);
    learn(s, 'ARMS_A2', 'BANKER_A1', 'BANKER_B1');
    s = chooseFocus(s, 'MERCHANT').state;
    s.day = 40; // enough points
    expect(s.skills!.focus).toHaveLength(MAX_FOCUS);
    expect(s.skills!.known).toEqual(expect.arrayContaining(['ARMS_R', 'BANKER_R', 'MERCHANT_R']));
    expect(slots(s)).toBe(3);
    expect(chooseFocus(s, 'SABOTEUR').ok).toBe(false);
    s = startSkill(s, 'ARMS_A3').state;
    s = startSkill(s, 'BANKER_A2').state;
    s = startSkill(s, 'MERCHANT_A1').state;
    expect(s.skills!.training).toHaveLength(3);
    // every slot busy
    expect(startSkill(s, 'MERCHANT_B1').ok).toBe(false);
  });

  it('spojení dvou zaměření přidá bonus a ukáže se v pruhu dovedností', () => {
    let s = createInitialState(3);
    s.gold = 5000;
    s = chooseFocus(s, 'ARMS').state;
    expect(activeCombos(s)).toHaveLength(0);
    const batch = mod(s, 'batch');
    learn(s, 'ARMS_A1', 'ARMS_B1', 'ARMS_M');
    s = chooseFocus(s, 'SABOTEUR').state;
    expect(activeCombos(s).map((c) => c.id)).toEqual(['SHADOW_SHOP']);
    expect(mod(s, 'batch')).toBe(batch + 1 + 1 + 1); // A1 + M + combo
    expect(perks(s, 'ws').length).toBeGreaterThan(0);
    for (const c of COMBOS) expect(c.paths[0]).not.toBe(c.paths[1]);
  });

  it('každý naučený uzel zdraží další', () => {
    const s = createInitialState(3);
    const c = skillCost(s, 'ARMS_A1');
    learn(s, 'INVENTOR_R', 'INVENTOR_A1');
    expect(skillCost(s, 'ARMS_A1')).toBeGreaterThan(c);
  });

  it('zaměření zlevní a zrychlí uzly své cesty', () => {
    const s = createInitialState(3);
    const base = skillCost(s, 'BANKER_B2');
    const d = skillDays(s, 'BANKER_B2');
    const f = chooseFocus(s, 'BANKER').state;
    expect(skillCost(f, 'BANKER_B2')).toBeLessThan(base);
    expect(skillDays(f, 'BANKER_B2')).toBe(d - 1);
    expect(skillCost(f, 'ARMS_B2')).toBe(base);
  });

  it('výrobní dovednosti zkracují výrobu a prodlouží frontu', () => {
    const s = createInitialState(3);
    const id = 'heavy_plate' as const;
    learn(s, 'ARMS_R', 'ARMS_A1', 'ARMS_A2', 'ARMS_A3');
    expect(prodDays(s, id)).toBe(Math.max(1, CATALOG[id].productionDays - 1));
    expect(queueMax(s)).toBe(4);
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
    learn(s, 'MERCHANT_A3', 'INDUSTRY_R', 'INDUSTRY_A1', 'INDUSTRY_A2', 'INDUSTRY_B1', 'SMUGGLER_R');
    expect(townBuys('siege_ram', s)).toBe(true);
    expect(townQuote(s, lot, false)).toBeGreaterThan(0);
    expect(siteOutput(s, 'iron')).toBe(out + 1);
    expect(siteStoreCap(s, 'iron')).toBeGreaterThan(SITE_STORE);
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
    learn(s, 'SABOTEUR_R', 'SMUGGLER_B1');
    expect(inspectionRisk(s, 'EMPIRE', lot)).toBeLessThan(r);
    expect(cheatRisk(s, { sabotage: 'NONE' })).toBeLessThan(c);
  });

  it('vynálezce zlevní a zkrátí vývoj, bankéř dostává úrok z pokladny', () => {
    let s = createInitialState(3);
    const c = researchCost(s, 'siege_ram');
    const d = researchDays(s, 'siege_ram');
    learn(s, 'INVENTOR_R', 'INVENTOR_A1', 'BANKER_B2');
    expect(researchCost(s, 'siege_ram')).toBeLessThan(c);
    expect(researchDays(s, 'siege_ram')).toBe(Math.max(1, d - 1));
    s = endDay(s).state;
    expect(s.ledger.at(-1)!.items.some((i) => /Spořitelna|Savings bank/.test(i.label)) || s.todayLedger.items.some((i) => /Spořitelna|Savings bank/.test(i.label))).toBe(true);
  });

  it('starý save: první strom se převede, mistři dají Rychlé ruce', () => {
    expect(normalizeSkills({ focus: 'ARMS', known: ['ARMS_1', 'ARMS_3'], training: { id: 'BANKER_2', daysLeft: 1, daysTotal: 2 } })).toEqual({
      focus: ['ARMS'],
      known: ['ARMS_R', 'ARMS_B1'],
      training: [{ id: 'BANKER_A1', daysLeft: 1, daysTotal: 2 }],
    });
    const s = createInitialState(3);
    delete (s as Partial<GameState>).skills;
    s.masters = [{ id: 'm1', name: 'X', specialty: 'FORGE', speedBonus: 0.3, dailyWage: 40, loyalty: 60, sympathy: 'NEUTRAL', trait: 'STEADY', bio: '' }];
    s.workshops.FORGE.masterId = 'm1';
    const m = migrateSave(s);
    expect(m.masters).toHaveLength(0);
    expect(m.workshops.FORGE.masterId).toBeNull();
    expect(m.skills?.known).toContain('ARMS_R');
  });
});
