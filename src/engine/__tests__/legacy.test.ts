import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, newAchievements } from '../achievements';
import { getEvent } from '../events';
import { crisisDay, crisisKind, dayPreview, deedCount, endingProgress, grudgeMult, mutOperationDeed, mutTrackBattle } from '../legacy';
import { RIVAL, mutBribeRival, mutRivalDay, rivalBribeCost } from '../rival';
import { acceptCounter, checkEndings, createInitialState, dailyWages, haggle, HAGGLE_ROUNDS, netWorth, resolveEvent, VICTORY } from '../simulation';
import type { BattleReport, Contract, GameState } from '../types';
import { HONEST, playGame } from './bot';

function fresh(seed = 4321): GameState {
  const s = createInitialState(seed, 'MASTER', { allTech: true });
  s.pendingEventId = null;
  return s;
}

function report(s: GameState, playerE: number, opts: { sabA?: boolean } = {}): BattleReport {
  return {
    day: s.day,
    nodeId: s.operation.nodeId,
    stage: 'APPROACH',
    stageIndex: 0,
    stageCount: 3,
    weather: 'CLEAR',
    attacker: 'EMPIRE',
    powerAttacker: 100,
    powerDefender: 60,
    progressBefore: 0,
    progressAfter: 20,
    lines: [],
    forces: {
      EMPIRE: [
        { kind: 'TROOPS', power: 50, player: 0, sabotaged: false },
        { kind: 'halberds', power: 50, player: playerE, sabotaged: false },
      ],
      ALLIANCE: [
        { kind: 'TROOPS', power: 40, player: 0, sabotaged: false },
        { kind: 'light_blades', power: 20, player: opts.sabA ? 1 : 0, sabotaged: !!opts.sabA, shattered: !!opts.sabA },
      ],
    },
  };
}

describe('ohlasy z fronty', () => {
  it('poctivé zboží, které rozhodlo bitvu, přinese dík, odměnu a důvěru', () => {
    const s = fresh();
    const trust = s.factions.EMPIRE.trust;
    const gold = s.gold;
    mutTrackBattle(s, report(s, 1));
    const out = mutOperationDeed(s, report(s, 1), 'CAPTURED');
    expect(out[0].tone).toBe('good');
    expect(deedCount(s, 'HERO', 'EMPIRE')).toBe(1);
    expect(s.factions.EMPIRE.trust).toBeGreaterThan(trust);
    expect(s.gold).toBeGreaterThan(gold);
  });

  it('malý podíl ani pat žádný ohlas nepřinese', () => {
    const s = fresh();
    mutTrackBattle(s, report(s, 0.1));
    expect(mutOperationDeed(s, report(s, 0.1), 'CAPTURED')).toEqual([]);
    mutTrackBattle(s, report(s, 1));
    expect(mutOperationDeed(s, report(s, 1), 'STALEMATE')).toEqual([]);
  });

  it('vadné zboží poraženého: tajně, nebo s křivdou a nižší cenou, když strana podezírá', () => {
    const a = fresh();
    a.factions.ALLIANCE.suspicion = 10;
    mutTrackBattle(a, report(a, 0, { sabA: true }));
    mutOperationDeed(a, report(a, 0, { sabA: true }), 'CAPTURED');
    expect(deedCount(a, 'SECRET')).toBe(1);
    expect(grudgeMult(a, 'ALLIANCE')).toBe(1);

    const b = fresh();
    b.factions.ALLIANCE.suspicion = 60;
    mutTrackBattle(b, report(b, 0, { sabA: true }));
    mutOperationDeed(b, report(b, 0, { sabA: true }), 'CAPTURED');
    expect(deedCount(b, 'SHAME', 'ALLIANCE')).toBe(1);
    expect(grudgeMult(b, 'ALLIANCE')).toBeLessThan(1);
  });

  it('celá hra zapisuje jmění po dnech a ohlasy se objevují', () => {
    const s = playGame(77, HONEST);
    expect(s.legacy!.worth.length).toBeGreaterThan(40);
    expect(s.legacy!.worth.every((v) => typeof v === 'number')).toBe(true);
  });
});

describe('nové konce', () => {
  it('Kovář vítězství: dost bitev pro jednu stranu a její důvěra', () => {
    const s = fresh();
    s.day = s.maxDays + 1;
    s.gold = 1000;
    s.factions.EMPIRE.trust = 80;
    s.legacy = { deeds: Array.from({ length: 4 }, (_, i) => ({ day: i + 1, f: 'EMPIRE' as const, kind: 'HERO' as const, text: '' })), worth: [] };
    checkEndings(s);
    expect(s.ending).toBe('HERO');
  });

  it('Železný baron: hodně úrovní zdrojů a slušné jmění', () => {
    const s = fresh();
    s.day = s.maxDays + 1;
    s.gold = 20000;
    s.sites = { iron: 4, coal: 3, wood: 3 };
    checkEndings(s);
    expect(s.ending).toBe('BARON');
  });

  it('postup ke koncům je v rozsahu 0–1', () => {
    const s = fresh();
    for (const g of endingProgress(s, netWorth(s), 0, { tycoon: VICTORY.tycoonNetWorth, shadowTrust: VICTORY.shadowTrust, shadowBonds: VICTORY.shadowBonds, peaceTreasury: VICTORY.peaceTreasury, peaceNode: VICTORY.peaceNode })) {
      expect(g.pct).toBeGreaterThanOrEqual(0);
      expect(g.pct).toBeLessThanOrEqual(1);
    }
  });
});

describe('krize', () => {
  it('přijde v daný den a každá volba jde vybrat', () => {
    for (const seed of [9, 18, 27]) {
      const s = fresh(seed);
      const kind = crisisKind(s);
      s.day = crisisDay(s);
      const ev = getEvent({ SIEGE: 'crisis_siege', STRIKE: 'crisis_strike', PLAGUE: 'crisis_plague' }[kind])!;
      expect(ev.crisis).toBe(true);
      expect(ev.condition(s)).toBe(true);
      s.gold = 5000;
      s.stock.push({ id: 999, itemId: 'halberds', quality: 'STANDARD', sabotage: 'NONE', qty: 3, createdDay: 1 });
      for (let i = 0; i < ev.options.length; i++) {
        s.pendingEventId = ev.id;
        const r = resolveEvent(s, i);
        expect(r.ok).toBe(true);
        expect(r.state.flags.crisisChoice).toBeGreaterThan(0);
      }
    }
  });

  it('stávka s přidáním zvedne mzdy natrvalo', () => {
    const s = fresh(18);
    s.day = crisisDay(s);
    const before = dailyWages(s);
    s.pendingEventId = 'crisis_strike';
    const r = resolveEvent(s, 0);
    expect(dailyWages(r.state)).toBeGreaterThan(before);
  });
});

describe('smlouvání ve více kolech', () => {
  const offer = (s: GameState): Contract => {
    const c: Contract = { id: 777, faction: 'EMPIRE', itemId: 'halberds', qty: 3, delivered: 0, pricePerUnit: 100, issuedDay: s.day, deadlineDay: s.day + 5, express: false, haggled: false, accepted: false, note: '' };
    s.contracts.push(c);
    return c;
  };
  it('nejvýš tři kola; protinabídku lze přijmout', () => {
    let counters = 0;
    let rounds = 0;
    for (let seed = 1; seed <= 60; seed++) {
      let s = fresh(seed);
      s.factions.EMPIRE.trust = 90;
      offer(s);
      for (let i = 0; i < 5; i++) {
        const r = haggle(s, 777, 'FIRM');
        if (!r.ok) break;
        s = r.state;
        const c = s.contracts.find((x) => x.id === 777);
        if (!c) break;
        rounds = Math.max(rounds, c.haggleRound ?? 0);
        expect(c.haggleRound ?? 0).toBeLessThanOrEqual(HAGGLE_ROUNDS);
        if (c.counter) {
          counters++;
          const a = acceptCounter(s, 777);
          expect(a.ok).toBe(true);
          const after = a.state.contracts.find((x) => x.id === 777)!;
          expect(after.pricePerUnit).toBe(c.counter);
          expect(after.haggled).toBe(true);
          break;
        }
        if (c.haggled) break;
      }
    }
    expect(counters).toBeGreaterThan(3);
    expect(rounds).toBeGreaterThan(1);
  });
});

describe('Grimm', () => {
  it('úplatek ho na pár dní zastaví', () => {
    const s = fresh();
    s.gold = 5000;
    s.rival.reputation = 80;
    const cost = rivalBribeCost(s);
    mutBribeRival(s);
    expect(s.gold).toBe(5000 - cost);
    s.day += 1;
    s.contracts = s.contracts.map((c) => ({ ...c, accepted: false, issuedDay: 1 }));
    expect(mutRivalDay(s)).toEqual([]);
    expect(() => mutBribeRival(s)).toThrow();
    s.day += RIVAL.bribeDays + 1;
    expect(() => mutBribeRival(s)).toThrow(); // cooldown
  });

  it('silný Grimm občas skoupí železo', () => {
    let hoards = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const s = fresh(seed);
      s.day = 5;
      s.rival.reputation = 70;
      s.contracts = [];
      const before = s.flags.pressure_iron ?? 0;
      mutRivalDay(s);
      if ((s.flags.pressure_iron ?? 0) > before) hoards++;
    }
    expect(hoards).toBeGreaterThan(1);
  });
});

describe('náhled zítřka a úspěchy', () => {
  it('náhled vždy uvede mzdy a varuje před bankrotem', () => {
    const s = fresh();
    s.gold = 1;
    const lines = dayPreview(s, dailyWages(s));
    expect(lines[0].icon).toBe('💰');
    expect(lines.some((l) => l.tone === 'bad')).toBe(true);
  });

  it('úspěchy mají unikátní id a konec hry nějaký odemkne', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    const s = playGame(5, HONEST);
    expect(s.ending).toBeTruthy();
    const got = newAchievements(s, netWorth(s), new Set());
    expect(got.some((a) => a.id === 'FIRST_WAR')).toBe(true);
  });
});
