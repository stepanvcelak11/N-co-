import { describe, expect, it } from 'vitest';
import { warTension } from '../advisor';
import { overviewLines, strength } from '../overview';
import { acceptContract, createInitialState, enqueueProduction } from '../simulation';
import type { GameState } from '../types';

describe('journal overview', () => {
  it('flags idle workshops on a fresh game and lists nothing running', () => {
    const s = createInitialState(7);
    const { todo, running } = overviewLines(s);
    expect(todo.some((l) => l.text.startsWith('Nečinné dílny'))).toBe(true);
    expect(running).toHaveLength(0);
  });

  it('lists production with days remaining and signed contracts with deadlines', () => {
    let s = createInitialState(7, 'MASTER', { allTech: true });
    s = enqueueProduction(s, { workshop: 'FORGE', itemId: 'heavy_plate', quality: 'STANDARD', sabotage: 'NONE', qty: 1, intendedFor: null }).state;
    const offer = s.contracts.find((c) => !c.express)!;
    s = acceptContract(s, offer.id).state;
    const { running } = overviewLines(s);
    expect(running.some((l) => l.icon === '⚒' && /hotovo za \d/.test(l.text))).toBe(true);
    expect(running.some((l) => l.icon === '✍' && l.text.includes('termín'))).toBe(true);
  });

  it('says what can be delivered right now', () => {
    let s = createInitialState(7);
    const offer = s.contracts.find((c) => !c.express)!;
    s = acceptContract(s, offer.id).state;
    s = structuredClone(s);
    s.stock.push({ id: 999, itemId: offer.itemId, quality: 'STANDARD', sabotage: 'NONE', qty: 1, createdDay: s.day });
    expect(overviewLines(s).todo.some((l) => l.icon === '📦')).toBe(true);
  });
});

describe('war tension reflects real army strength', () => {
  const tilt = (s: GameState, edge: number) => {
    const t = structuredClone(s);
    t.factions.EMPIRE.edge = edge;
    t.factions.ALLIANCE.edge = -edge * 0.35;
    t.factions.EMPIRE.troops = 100;
    t.factions.ALLIANCE.troops = 100;
    t.factions.EMPIRE.morale = 70;
    t.factions.ALLIANCE.morale = 70;
    return t;
  };
  it('a much stronger army moves the meter and the leader even with the front centred', () => {
    const s = tilt(createInitialState(3), 0.4);
    s.operation.nodeId = 3;
    s.operation.progress = 0;
    const t = warTension(s);
    expect(strength(s, 'EMPIRE')).toBeGreaterThan(strength(s, 'ALLIANCE'));
    expect(t.strength).toBeGreaterThan(0.15);
    expect(t.pressure).toBeGreaterThan(0.1);
    expect(t.leader).toBe('EMPIRE');
    expect(t.text).not.toContain('rovnováze');
  });
  it('equal armies at the centre read as balanced', () => {
    const s = tilt(createInitialState(3), 0);
    s.operation.nodeId = 3;
    s.operation.progress = 0;
    const t = warTension(s);
    expect(Math.abs(t.pressure)).toBeLessThan(0.08);
    expect(t.leader).toBeNull();
  });
});
