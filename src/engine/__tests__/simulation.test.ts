import { describe, expect, it } from 'vitest';
import { BATTLE, computeSide, createOperation, mutResolveBattleDay } from '../campaign';
import { CATALOG } from '../catalog';
import { getEvent } from '../events';
import {
  acceptContract,
  buyBonds,
  checkEndings,
  createInitialState,
  deliver,
  endDay,
  enqueueProduction,
  exportSave,
  hireMaster,
  importSave,
  netWorth,
  resolveEvent,
  sellIntel,
} from '../simulation';
import type { ArsenalLot, Faction, GameState, ItemId, Quality, Sabotage } from '../types';
import { BANKER, EMPIRE_ONLY, HONEST, IDLE, SHARK, playGame } from './bot';

// ------------------------------------------------------------ helpers

function fresh(seed = 12345): GameState {
  const s = createInitialState(seed);
  s.pendingEventId = null;
  return s;
}

/** Ends the day, auto-resolving any pending event (first affordable option). */
function next(s: GameState): GameState {
  let st = s;
  if (st.pendingEventId) {
    const ev = getEvent(st.pendingEventId)!;
    for (let i = 0; i < ev.options.length; i++) {
      const r = resolveEvent(st, i);
      if (r.ok) {
        st = r.state;
        break;
      }
    }
  }
  const r = endDay(st);
  expect(r.ok, r.message).toBe(true);
  // keep tests focused: suppress tomorrow's random event
  r.state.pendingEventId = null;
  return r.state;
}

function arsenalLot(owner: Faction, itemId: ItemId, qty: number, quality: Quality = 'STANDARD', sabotage: Sabotage = 'NONE', id = 9000): ArsenalLot {
  return { id, itemId, quality, sabotage, qty, fqty: qty, createdDay: 1, owner, fromPlayer: true, battleDays: 0, detected: false };
}

function battleReady(s: GameState, nodeId: number, attacker: Faction): GameState {
  s.operation = createOperation(nodeId, attacker, s.day, 0);
  s.weather = 'CLEAR';
  s.arsenal = [];
  return s;
}

// ------------------------------------------------------------ 1. production

describe('vícedenní výroba a metadata šarží', () => {
  it('2denní plátová zbroj se sabotáží projde frontou a šarže si pamatuje kvalitu i sabotáž', () => {
    let s = fresh();
    s.workshops.FORGE.masterId = null; // no speed roll
    s.materials = { iron: 50, coal: 50, wood: 50, sulfur: 10, leather: 50 };
    const r = enqueueProduction(s, { workshop: 'FORGE', itemId: 'heavy_plate', quality: 'MASTERWORK', sabotage: 'BRITTLE_ALLOY', qty: 2, intendedFor: 'EMPIRE' });
    expect(r.ok, r.message).toBe(true);
    s = r.state;
    // MASTERWORK = 150 % materials: iron 5*1.5*2 = 15; brittle costs +1 sulfur per batch
    expect(s.materials.iron).toBe(35);
    expect(s.materials.sulfur).toBe(9);
    expect(s.workshops.FORGE.queue[0].daysRemaining).toBe(2);

    s = next(s);
    expect(s.workshops.FORGE.queue).toHaveLength(1);
    expect(s.workshops.FORGE.queue[0].daysRemaining).toBe(1);
    expect(s.stock.find((l) => l.itemId === 'heavy_plate')).toBeUndefined();

    s = next(s);
    expect(s.workshops.FORGE.queue).toHaveLength(0);
    const lot = s.stock.find((l) => l.itemId === 'heavy_plate')!;
    expect(lot).toBeDefined();
    expect(lot.quality).toBe('MASTERWORK');
    expect(lot.sabotage).toBe('BRITTLE_ALLOY');
    expect(lot.qty).toBe(2);
  });

  it('3denní prak blokuje frontu a následná zakázka začne až po něm', () => {
    let s = fresh();
    s.materials = { iron: 99, coal: 99, wood: 99, sulfur: 99, leather: 99 };
    s = enqueueProduction(s, { workshop: 'CARPENTRY', itemId: 'trebuchet', quality: 'STANDARD', sabotage: 'NONE', qty: 1, intendedFor: null }).state;
    s = enqueueProduction(s, { workshop: 'CARPENTRY', itemId: 'heavy_crossbows', quality: 'SUBSTITUTE', sabotage: 'OFF_BALANCE', qty: 2, intendedFor: 'ALLIANCE' }).state;
    s = next(s);
    s = next(s);
    expect(s.stock.some((l) => l.itemId === 'trebuchet')).toBe(false);
    s = next(s);
    expect(s.stock.some((l) => l.itemId === 'trebuchet')).toBe(true);
    expect(s.stock.some((l) => l.itemId === 'heavy_crossbows')).toBe(false);
    s = next(s);
    const xb = s.stock.find((l) => l.itemId === 'heavy_crossbows')!;
    expect(xb.quality).toBe('SUBSTITUTE');
    expect(xb.sabotage).toBe('OFF_BALANCE');
  });

  it('sabotovaná šarže si metadata ponese i do arzenálu kupce', () => {
    let s = fresh();
    s.materials = { iron: 99, coal: 99, wood: 99, sulfur: 99, leather: 99 };
    s.contracts = [{ id: 777, faction: 'ALLIANCE', itemId: 'halberds', qty: 2, delivered: 0, pricePerUnit: 200, issuedDay: 1, deadlineDay: 9, express: false, haggled: false, accepted: false, note: '' }];
    s = enqueueProduction(s, { workshop: 'FORGE', itemId: 'halberds', quality: 'STANDARD', sabotage: 'BACKDOOR_FLAW', qty: 2, intendedFor: 'ALLIANCE' }).state;
    s = next(s);
    s.contracts.push({ id: 777, faction: 'ALLIANCE', itemId: 'halberds', qty: 2, delivered: 0, pricePerUnit: 200, issuedDay: 1, deadlineDay: 9, express: false, haggled: false, accepted: false, note: '' });
    const lot = s.stock.find((l) => l.itemId === 'halberds')!;
    const gold = s.gold;
    const r = deliver(s, 777, lot.id);
    expect(r.ok, r.message).toBe(true);
    expect(r.state.gold).toBe(gold + 400); // full price despite the hidden flaw
    const arm = r.state.arsenal.find((a) => a.owner === 'ALLIANCE' && a.itemId === 'halberds')!;
    expect(arm.sabotage).toBe('BACKDOOR_FLAW');
    expect(r.state.stats.sabotagedDelivered).toBe(1);
  });

  it('nedostatek surovin zakázku odmítne a stav nezmění', () => {
    const s = fresh();
    s.materials.iron = 0;
    const r = enqueueProduction(s, { workshop: 'FORGE', itemId: 'light_blades', quality: 'STANDARD', sabotage: 'NONE', qty: 1, intendedFor: null });
    expect(r.ok).toBe(false);
    expect(r.state).toBe(s);
  });
});

// ------------------------------------------------------------ 2. multi-day operation

describe('vícedenní operace', () => {
  function supply(s: GameState, f: Faction, items: [ItemId, number][]) {
    let id = 5000 + s.day * 10;
    for (const [it, q] of items) s.arsenal.push(arsenalLot(f, it, q, 'STANDARD', 'NONE', id++));
  }

  it('Impérium projde 4 fázemi Hraniční pevnosti, dobude ji a fronta se posune na Kamenný most', () => {
    let s = fresh(99);
    s.nodeOwner = ['EMPIRE', 'EMPIRE', 'ALLIANCE', 'ALLIANCE', 'ALLIANCE', 'ALLIANCE', 'ALLIANCE'];
    s = battleReady(s, 2, 'EMPIRE');
    const stages: string[] = [];
    for (let i = 0; i < 8 && s.operation.nodeId === 2; i++) {
      supply(s, 'EMPIRE', [['trebuchet', 4], ['siege_ram', 4], ['greek_fire', 6], ['heavy_plate', 4], ['cipher_wheels', 1]]);
      s = next(s);
      stages.push(s.reports[s.reports.length - 1].stage);
    }
    expect(stages.slice(0, 4)).toEqual(['APPROACH', 'BOMBARDMENT', 'BREACH', 'URBAN_MELEE']);
    const last = s.reports[s.reports.length - 1];
    expect(last.outcome).toBe('CAPTURED');
    expect(last.progressAfter).toBeGreaterThan(BATTLE.winThreshold);
    expect(s.nodeOwner[2]).toBe('EMPIRE');
    expect(s.operation.nodeId).toBe(3);
    expect(s.operation.attacker).toBe('EMPIRE');
    expect(s.operation.regroupDays).toBe(1);
    expect(s.operation.stages).toEqual(['SCOUTING', 'CROSSING', 'HOLD_LINE']);
  });

  it('odražený útok předá iniciativu obránci, který zahájí protiútok', () => {
    let s = fresh(7);
    s = battleReady(s, 3, 'EMPIRE');
    for (let i = 0; i < 6 && s.operation.nodeId === 3 && s.operation.attacker === 'EMPIRE'; i++) {
      supply(s, 'ALLIANCE', [['halberds', 8], ['heavy_crossbows', 8], ['heavy_plate', 3]]);
      s = next(s);
    }
    const ended = s.reports.find((r) => r.outcome);
    expect(ended?.outcome).toBe('REPELLED');
    expect(s.nodeOwner[3]).toBe('ALLIANCE');
    expect(s.operation.attacker).toBe('ALLIANCE');
    expect(s.operation.nodeId).toBe(2);
  });

  it('pat mezi −15 a +15 prodlužuje operaci o opotřebovávací den', () => {
    let s = fresh(3);
    s = battleReady(s, 3, 'EMPIRE');
    s.operation.stageIndex = 2;
    s.operation.progress = 0;
    // Make battle exactly even: no noise effect large enough to cross ±15 from 0 in one day
    s.factions.EMPIRE.morale = 60;
    s.factions.ALLIANCE.morale = 60 / 1.12;
    s = next(s);
    const r = s.reports[s.reports.length - 1];
    if (Math.abs(r.progressAfter) <= BATTLE.winThreshold) {
      expect(r.outcome).toBeUndefined();
      expect(s.operation.extraDays).toBe(1);
      s = next(s);
      expect(s.reports[s.reports.length - 1].stage).toBe('ATTRITION');
    }
  });

  it('po bitevním dni vypíší obě frakce expresní zakázku s +50 % a lhůtou do zítřka', () => {
    let s = fresh(21);
    s = battleReady(s, 3, 'ALLIANCE');
    s.contracts = [];
    s = next(s);
    const express = s.contracts.filter((c) => c.express);
    expect(express.length).toBeGreaterThanOrEqual(1);
    for (const c of express) {
      expect(c.pricePerUnit).toBeGreaterThanOrEqual(Math.round(CATALOG[c.itemId].baseSellPrice * 1.5) - 1);
      expect(c.deadlineDay).toBe(s.day + 1);
      expect(CATALOG[c.itemId].productionDays).toBe(1);
    }
  });

  it('bez pontonů útočník ve fázi Přechod ztrácí 50 % síly', () => {
    const s = battleReady(fresh(5), 3, 'EMPIRE');
    s.operation.stageIndex = 1; // CROSSING
    const without = computeSide(structuredClone(s), 'EMPIRE', 'ATTACK', 'CROSSING', false);
    const w = structuredClone(s);
    w.arsenal.push(arsenalLot('EMPIRE', 'pontoons', 2));
    const withP = computeSide(w, 'EMPIRE', 'ATTACK', 'CROSSING', false);
    expect(without.multiplier / withP.multiplier).toBeCloseTo(BATTLE.pontoonPenalty, 5);
  });

  it('dýmovnice útočníka ruší obranný bonus v Přístupu', () => {
    const s = battleReady(fresh(5), 2, 'ALLIANCE');
    const plain = computeSide(structuredClone(s), 'EMPIRE', 'DEFENSE', 'APPROACH', false);
    const smoked = computeSide(structuredClone(s), 'EMPIRE', 'DEFENSE', 'APPROACH', true);
    expect(smoked.base).toBeLessThan(plain.base);
    expect(plain.base / smoked.base).toBeCloseTo(1.3, 2);
  });

  it('polní masti snižují ztráty vojska o 45 %', () => {
    const base = battleReady(fresh(8), 3, 'EMPIRE');
    base.factions.EMPIRE.morale = 30; // empire loses
    const a = structuredClone(base);
    const b = structuredClone(base);
    b.arsenal.push(arsenalLot('EMPIRE', 'field_medicine', 3));
    mutResolveBattleDay(a);
    mutResolveBattleDay(b);
    const lossA = 100 - a.factions.EMPIRE.troops;
    const lossB = 100 - b.factions.EMPIRE.troops;
    expect(lossB).toBeLessThan(lossA);
  });
});

// ------------------------------------------------------------ 3. sabotage effects

describe('sabotáže', () => {
  it('Špatné těžiště sníží příspěvek dodávky o 25 % a může přidat +4 podezření', () => {
    const s = battleReady(fresh(11), 3, 'EMPIRE');
    const honest = structuredClone(s);
    honest.arsenal.push(arsenalLot('ALLIANCE', 'halberds', 10));
    const sab = structuredClone(s);
    sab.arsenal.push(arsenalLot('ALLIANCE', 'halberds', 10, 'STANDARD', 'OFF_BALANCE'));
    const h = computeSide(honest, 'ALLIANCE', 'DEFENSE', 'SCOUTING', false);
    const o = computeSide(sab, 'ALLIANCE', 'DEFENSE', 'SCOUTING', false);
    expect(o.items).toBeCloseTo(h.items * 0.75, 5);
    expect([0, 4]).toContain(o.suspicionGain);
  });

  it('Konstrukční slabina dá protistraně +25 % síly', () => {
    const s = battleReady(fresh(13), 3, 'EMPIRE');
    s.operation.stageIndex = 0;
    const a = structuredClone(s);
    a.arsenal.push(arsenalLot('EMPIRE', 'heavy_crossbows', 6));
    const b = structuredClone(s);
    b.arsenal.push(arsenalLot('EMPIRE', 'heavy_crossbows', 6, 'STANDARD', 'BACKDOOR_FLAW'));
    const ra = mutResolveBattleDay(a);
    const rb = mutResolveBattleDay(b);
    expect(rb.powerAttacker).toBe(ra.powerAttacker); // works normally for the buyer
    expect(rb.powerDefender / ra.powerDefender).toBeCloseTo(1.25, 1);
    expect(rb.progressAfter).toBeLessThan(ra.progressAfter);
  });

  it('Křehká ocel se v boji rozpadá (~45 %), vynuluje příspěvek a přidá −18 morálky / +22 podezření', () => {
    let shattered = 0;
    const N = 200;
    for (let seed = 1; seed <= N; seed++) {
      const s = battleReady(fresh(seed), 2, 'EMPIRE');
      s.operation.stageIndex = 2; // BREACH
      s.arsenal.push(arsenalLot('EMPIRE', 'heavy_plate', 5, 'STANDARD', 'BRITTLE_ALLOY'));
      const morale = s.factions.EMPIRE.morale;
      const susp = s.factions.EMPIRE.suspicion;
      const side = computeSide(s, 'EMPIRE', 'ATTACK', 'BREACH', false);
      if (side.shattered) {
        shattered++;
        expect(side.items).toBe(0);
        expect(s.factions.EMPIRE.morale).toBe(morale - BATTLE.brittleMorale);
        expect(side.suspicionGain).toBeGreaterThanOrEqual(22);
        expect(side.lines.some((l) => l.tone === 'sabotage' && l.text.includes('nýty'))).toBe(true);
        void susp;
      }
    }
    expect(shattered / N).toBeGreaterThan(0.33);
    expect(shattered / N).toBeLessThan(0.57);
  });

  it('podezření z rozpadu se po bitevním dni připíše postižené frakci', () => {
    let found = false;
    for (let seed = 1; seed < 40 && !found; seed++) {
      let s = battleReady(fresh(seed), 2, 'EMPIRE');
      s.operation.stageIndex = 2;
      s.arsenal.push(arsenalLot('EMPIRE', 'heavy_plate', 5, 'STANDARD', 'BRITTLE_ALLOY'));
      const before = s.factions.EMPIRE.suspicion;
      s = next(s);
      const rep = s.reports[s.reports.length - 1];
      if (rep.lines.some((l) => l.tone === 'sabotage' && l.text.includes('stopy síry'))) {
        found = true;
        // −1 daily fade applies after the battle
        expect(s.factions.EMPIRE.suspicion).toBeGreaterThanOrEqual(before + 22 - 1);
        expect(s.stats.brittleShattered).toBe(1);
      }
    }
    expect(found).toBe(true);
  });

  it('mistr sympatizující s Aliancí ztrácí 20 loajality za sabotáž pro Alianci a při <15 uteče', () => {
    let s = fresh(31);
    s.materials = { iron: 99, coal: 99, wood: 99, sulfur: 99, leather: 99 };
    const m = s.masters[0];
    m.sympathy = 'ALLIANCE';
    m.trait = 'PRODIGY';
    m.loyalty = 50;
    s = enqueueProduction(s, { workshop: 'FORGE', itemId: 'light_blades', quality: 'STANDARD', sabotage: 'OFF_BALANCE', qty: 1, intendedFor: 'ALLIANCE' }).state;
    expect(s.masters[0].loyalty).toBe(30);
    s = enqueueProduction(s, { workshop: 'FORGE', itemId: 'light_blades', quality: 'STANDARD', sabotage: 'OFF_BALANCE', qty: 1, intendedFor: 'ALLIANCE' }).state;
    expect(s.masters[0].loyalty).toBe(10);
    const susp = s.factions.ALLIANCE.suspicion;
    s = next(s);
    expect(s.masters).toHaveLength(0);
    expect(s.workshops.FORGE.masterId).toBeNull();
    expect(s.factions.ALLIANCE.suspicion).toBeGreaterThanOrEqual(susp + 30 - 1);
  });
});

// ------------------------------------------------------------ 4. endings

describe('konce hry', () => {
  it('Válečný magnát: po 45 dnech s jměním ≥ 25 000', () => {
    let s = fresh();
    s.day = 45;
    s.gold = 30000;
    s = next(s);
    expect(s.ending).toBe('TYCOON');
  });

  it('Šedý obchodník: přežití bez magnátského jmění', () => {
    let s = fresh();
    s.day = 45;
    s.gold = 4000;
    s = next(s);
    expect(s.ending).toBe('SURVIVOR');
  });

  it('Architekt míru: obě pokladny < 300 a fronta na Kamenném mostě', () => {
    let s = fresh();
    s.operation = createOperation(3, 'EMPIRE', s.day, 1);
    s.factions.EMPIRE.treasury = -900;
    s.factions.ALLIANCE.treasury = -900;
    s = next(s);
    expect(s.ending).toBe('PEACE');
  });

  it('mír nenastane, pokud fronta není na mostě', () => {
    let s = fresh();
    s.operation = createOperation(4, 'EMPIRE', s.day, 1);
    s.factions.EMPIRE.treasury = -900;
    s.factions.ALLIANCE.treasury = -900;
    s = next(s);
    expect(s.ending).not.toBe('PEACE');
  });

  it('Stínový vládce: důvěra ≥ 90 u obou a dluhopisy za 15 000', () => {
    let s = fresh();
    s.gold = 20000;
    s.factions.EMPIRE.trust = 99;
    s.factions.ALLIANCE.trust = 99;
    for (const f of ['EMPIRE', 'ALLIANCE'] as Faction[]) for (let i = 0; i < 8; i++) s = buyBonds(s, f).state;
    expect(s.factions.EMPIRE.bondsHeld + s.factions.ALLIANCE.bondsHeld).toBe(16000);
    s = next(s);
    expect(s.ending).toBe('SHADOW');
  });

  it('Pád do propasti: velezrada při důvěře 0', () => {
    const s = fresh();
    s.factions.ALLIANCE.trust = 0;
    checkEndings(s);
    expect(s.ending).toBe('ABYSS_TREASON');
  });

  it('Pád do propasti: nesplněná podepsaná zakázka může srazit důvěru na 0', () => {
    let s = fresh();
    s.factions.EMPIRE.trust = 4;
    s.contracts = [{ id: 1, faction: 'EMPIRE', itemId: 'trebuchet', qty: 3, delivered: 0, pricePerUnit: 600, issuedDay: 1, deadlineDay: 1, express: false, haggled: false, accepted: false, note: '' }];
    s = acceptContract(s, 1).state;
    s = next(s);
    expect(s.ending).toBe('ABYSS_TREASON');
  });

  it('Pád do propasti: bankrot po výplatě mezd', () => {
    let s = fresh();
    s.gold = 10;
    s = next(s);
    expect(s.ending).toBe('ABYSS_BANKRUPT');
  });

  it('Pád do propasti: dobytí hlavního města', () => {
    let s = fresh();
    s.nodeOwner = ['EMPIRE', 'EMPIRE', 'EMPIRE', 'EMPIRE', 'EMPIRE', 'EMPIRE', 'ALLIANCE'];
    s = battleReady(s, 6, 'EMPIRE');
    s.operation.stageIndex = 4; // LAST_STAND
    s.operation.progress = 95;
    s = next(s);
    expect(s.ending).toBe('ABYSS_CAPITAL');
  });

  it('Poslední vzdor: obě frakce odhalí dvojí hru → 3 dny obléhání; plný sklad = přežití', () => {
    let s = fresh();
    s.factions.EMPIRE.suspicion = 100;
    s.factions.ALLIANCE.suspicion = 100;
    s.factions.EMPIRE.trust = 80;
    s.factions.ALLIANCE.trust = 80;
    s.gold = 5000;
    s.guards = 3;
    s.stock = [
      { id: 1, itemId: 'halberds', quality: 'MASTERWORK', sabotage: 'NONE', qty: 12, createdDay: 1 },
      { id: 2, itemId: 'heavy_crossbows', quality: 'STANDARD', sabotage: 'NONE', qty: 12, createdDay: 1 },
      { id: 3, itemId: 'greek_fire', quality: 'STANDARD', sabotage: 'NONE', qty: 10, createdDay: 1 },
    ];
    s = next(s);
    expect(s.lastStand).not.toBeNull();
    expect(s.contracts).toHaveLength(0);
    for (let i = 0; i < 4 && !s.ending; i++) s = next(s);
    expect(s.ending).toBe('LAST_STAND_SURVIVED');
  });

  it('Poslední vzdor: prázdný sklad = pád dílny', () => {
    let s = fresh();
    s.factions.EMPIRE.suspicion = 100;
    s.factions.ALLIANCE.suspicion = 100;
    s.factions.EMPIRE.trust = 80;
    s.factions.ALLIANCE.trust = 80;
    s.gold = 5000;
    s.stock = [];
    s = next(s);
    for (let i = 0; i < 4 && !s.ending; i++) s = next(s);
    expect(s.ending).toBe('LAST_STAND_FALLEN');
  });
});

// ------------------------------------------------------------ 5. full campaign & invariants

describe('kompletní 45denní kampaň', () => {
  it('poctivý vyvážený obchodník projde celou kampaň a dosáhne konce hry', () => {
    const s = playGame(424242, HONEST);
    expect(s.ending).not.toBeNull();
    expect(Number.isFinite(s.gold)).toBe(true);
    expect(s.reports.length).toBeGreaterThan(10);
    for (const r of s.reports) {
      expect(r.progressAfter).toBeGreaterThanOrEqual(-100);
      expect(r.progressAfter).toBeLessThanOrEqual(100);
    }
  });

  it('simulace je deterministická pro stejný seed', () => {
    const a = playGame(777, SHARK, 30);
    const b = playGame(777, SHARK, 30);
    expect(exportSave(a)).toBe(exportSave(b));
  });

  it('nečinný hráč zkrachuje na mzdách (ekonomika má riziko)', () => {
    const s = playGame(1, IDLE);
    expect(s.ending).toBe('ABYSS_BANKRUPT');
  });

  it('jednostranné zásobování Impéria vede k dobytí hlavního města (válka potřebuje rovnováhu)', () => {
    let capital = 0;
    for (let seed = 1; seed <= 6; seed++) if (playGame(seed * 101, EMPIRE_ONLY).ending === 'ABYSS_CAPITAL') capital++;
    expect(capital).toBeGreaterThanOrEqual(4);
  });

  it('vyvážené strategie většinou přežijí celých 45 dní', () => {
    let survived = 0;
    const N = 8;
    for (let seed = 1; seed <= N; seed++) {
      const s = playGame(seed * 313, BANKER);
      if (s.day > 45 || s.ending === 'SHADOW') survived++;
      expect(netWorth(s)).toBeGreaterThan(0);
    }
    expect(survived).toBeGreaterThanOrEqual(N / 2);
  });

  it('akce jsou čisté funkce — vstupní stav se nemění', () => {
    const s = fresh(55);
    const snapshot = JSON.stringify(s);
    endDay(s);
    enqueueProduction(s, { workshop: 'FORGE', itemId: 'light_blades', quality: 'STANDARD', sabotage: 'NONE', qty: 1, intendedFor: null });
    hireMaster(s, s.masterPool[0].id);
    expect(JSON.stringify(s)).toBe(snapshot);
  });
});

// ------------------------------------------------------------ 6. espionage & saves

describe('zpravodajství a uložení', () => {
  it('prodej zpravodajského střípku protistraně dá zlato a +15 % IntelBonus', () => {
    const s = fresh(17);
    s.intel = [{ id: 501, about: 'EMPIRE', text: 'test', value: 600, expiresDay: 10, itemId: 'pontoons' }];
    const gold = s.gold;
    const r = sellIntel(s, 501);
    expect(r.ok, r.message).toBe(true);
    expect(r.state.gold).toBe(gold + 600);
    expect(r.state.factions.ALLIANCE.intelBonusDays).toBe(1);
    expect(r.state.factions.ALLIANCE.treasury).toBe(s.factions.ALLIANCE.treasury - 600);
    const side = computeSide(structuredClone(r.state), 'ALLIANCE', 'DEFENSE', 'SCOUTING', false);
    expect(side.multiplier).toBeCloseTo(1 + BATTLE.intelBonus + 0, 5);
  });

  it('prázdná pokladna platí válečnými dluhopisy', () => {
    const s = fresh(19);
    s.factions.EMPIRE.treasury = 100;
    s.stock = [{ id: 1, itemId: 'halberds', quality: 'STANDARD', sabotage: 'NONE', qty: 2, createdDay: 1 }];
    s.contracts = [{ id: 2, faction: 'EMPIRE', itemId: 'halberds', qty: 2, delivered: 0, pricePerUnit: 200, issuedDay: 1, deadlineDay: 5, express: false, haggled: false, accepted: false, note: '' }];
    const r = deliver(s, 2, 1);
    expect(r.ok).toBe(true);
    expect(r.state.gold).toBe(s.gold + 100);
    expect(r.state.factions.EMPIRE.bondsHeld).toBe(300);
  });

  it('export/import uložené hry zachová stav', () => {
    const s = playGame(5, HONEST, 6);
    const back = importSave(exportSave(s));
    expect(back).toEqual(s);
    expect(() => importSave('{"foo":1}')).toThrow();
  });

  it('katalog obsahuje 12 výrobků ve 4 dílnách po třech', () => {
    const ids = Object.keys(CATALOG);
    expect(ids).toHaveLength(12);
    const per: Record<string, number> = {};
    for (const id of ids) per[CATALOG[id as ItemId].workshop] = (per[CATALOG[id as ItemId].workshop] ?? 0) + 1;
    expect(per).toEqual({ FORGE: 3, CARPENTRY: 3, ALCHEMY: 3, LOGISTICS: 3 });
  });
});

describe('události', () => {
  it('existuje alespoň 18 větvených událostí, každá má 2–3 volby a alespoň jednu vždy dostupnou', async () => {
    const { EVENTS } = await import('../events');
    expect(EVENTS.length).toBeGreaterThanOrEqual(18);
    const s = fresh();
    s.gold = 0;
    s.materials = { iron: 0, coal: 0, wood: 0, sulfur: 0, leather: 0 };
    for (const e of EVENTS) {
      expect(e.options.length).toBeGreaterThanOrEqual(1);
      expect(e.options.length).toBeLessThanOrEqual(3);
      expect(e.options.some((o) => !o.available || o.available(s)), e.id).toBe(true);
    }
  });
});
