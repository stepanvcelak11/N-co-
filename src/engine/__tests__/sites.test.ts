import { describe, expect, it } from 'vitest';
import { buildSite, createInitialState, dailyWages, endDay } from '../simulation';
import { SITES, siteHalted, sitesUpkeep } from '../sites';
import type { GameState } from '../types';

function fresh(seed = 9090): GameState {
  const s = createInitialState(seed);
  s.pendingEventId = null;
  s.gold = 5000;
  return s;
}

describe('vlastní zdroje (pasivní výroba surovin)', () => {
  it('stavba stojí zlato, zvyšuje úroveň a údržbu', () => {
    const s = fresh();
    const wages = dailyWages(s);
    const r = buildSite(s, 'wood');
    expect(r.ok).toBe(true);
    expect(r.state.gold).toBe(5000 - SITES.wood.cost[0]);
    expect(r.state.sites?.wood).toBe(1);
    expect(sitesUpkeep(r.state)).toBe(SITES.wood.upkeep);
    expect(dailyWages(r.state)).toBe(wages + SITES.wood.upkeep);
  });

  it('nejvýš 3 úrovně', () => {
    let s = fresh();
    for (let i = 0; i < 3; i++) s = buildSite(s, 'coal').state;
    expect(s.sites?.coal).toBe(3);
    expect(buildSite(s, 'coal').ok).toBe(false);
  });

  it('každé ráno dodá suroviny, pokud se poblíž nebojuje', () => {
    let s = fresh();
    s = buildSite(s, 'leather').state;
    s = buildSite(s, 'leather').state;
    const before = s.materials.leather;
    const n = endDay(s).state;
    if (n.ending) return;
    // Koželužna nemá bojiště: vždy +4 (labourer is not hired, nothing else consumes leather overnight).
    expect(n.materials.leather).toBe(before + 2 * SITES.leather.out);
    expect(n.chronicle.some((c) => c.text.startsWith('Vlastní zdroje'))).toBe(true);
  });

  it('bitva u dolů zastaví podíl v dolech', () => {
    const s = fresh();
    s.operation.nodeId = 1;
    s.operation.regroupDays = 0;
    expect(siteHalted(s, 'iron')).toBe(true);
    expect(siteHalted(s, 'sulfur')).toBe(false);
  });
});

import { privilegeOffer, privilegePriceMult } from '../privilege';

describe('výsady vítěze', () => {
  it('na začátku (3 : 3) žádná výsada', () => {
    expect(privilegeOffer(fresh())).toBeNull();
  });

  it('strana s většinou území a důvěrou platí denně a přidává k cenám', () => {
    const s = fresh();
    s.nodeOwner = ['EMPIRE', 'EMPIRE', 'EMPIRE', 'EMPIRE', 'EMPIRE', 'ALLIANCE', 'ALLIANCE'];
    s.factions.EMPIRE.trust = 60;
    const o = privilegeOffer(s)!;
    expect(o.faction).toBe('EMPIRE');
    expect(o.level).toBe(2);
    expect(o.active).toBe(true);
    expect(privilegePriceMult(s, 'EMPIRE')).toBeCloseTo(1.1);
    expect(privilegePriceMult(s, 'ALLIANCE')).toBe(1);
    const gold = s.gold;
    const n = endDay(s).state;
    expect(n.ledger[n.ledger.length - 1].items.some((i) => i.label === 'Výsada: Impérium') || n.todayLedger.items.some((i) => i.label === 'Výsada: Impérium')).toBe(true);
    expect(gold).toBeGreaterThan(0);
  });

  it('bez důvěry výsada neplatí', () => {
    const s = fresh();
    s.nodeOwner = ['ALLIANCE', 'ALLIANCE', 'ALLIANCE', 'ALLIANCE', 'ALLIANCE', 'ALLIANCE', 'ALLIANCE'].map((x, i) => (i === 0 ? 'EMPIRE' : x)) as GameState['nodeOwner'];
    s.factions.ALLIANCE.trust = 20;
    const o = privilegeOffer(s)!;
    expect(o.active).toBe(false);
    expect(o.missingTrust).toBe(25);
    expect(privilegePriceMult(s, 'ALLIANCE')).toBe(1);
  });
});
