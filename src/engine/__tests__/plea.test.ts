import { describe, expect, it } from 'vitest';
import { createInitialState, deliver, endDay } from '../simulation';
import { CAPITAL, createOperation, nodes } from '../campaign';
import { mutGenerateContracts, PLEA } from '../economy';
import type { GameState } from '../types';

function besieged(): GameState {
  const s = createInitialState(5, 'MASTER', { paths: true });
  s.operation = createOperation(CAPITAL.ALLIANCE - 1, 'EMPIRE', s.day, 0, nodes(s));
  s.contracts = [];
  return s;
}

describe('volání o pomoc', () => {
  it('obležená strana pošle zakázku, kterou konkurence nesebere', () => {
    const s = besieged();
    mutGenerateContracts(s);
    const plea = s.contracts.find((c) => c.plea);
    expect(plea?.faction).toBe('ALLIANCE');
    expect(s.contracts.some((c) => c.plea && c.faction === 'EMPIRE')).toBe(false);
    // only one call at a time, then a cooldown
    mutGenerateContracts(s);
    expect(s.contracts.filter((c) => c.plea).length).toBe(1);
  });

  it('splněné volání posílí obránce', () => {
    const s = besieged();
    mutGenerateContracts(s);
    const plea = s.contracts.find((c) => c.plea)!;
    s.stock.push({ id: 9999, itemId: plea.itemId, quality: 'STANDARD', sabotage: 'NONE', qty: plea.qty, createdDay: s.day });
    s.factions.ALLIANCE.suspicion = 0;
    const m0 = s.factions.ALLIANCE.morale;
    const e0 = s.factions.ALLIANCE.edge ?? 0;
    const r = deliver(s, plea.id, 9999);
    expect(r.ok).toBe(true);
    expect(r.state.factions.ALLIANCE.morale).toBeGreaterThan(m0 + PLEA.morale - 1);
    expect(r.state.factions.ALLIANCE.edge ?? 0).toBeGreaterThan(e0);
    expect(r.state.flags.pleasAnswered).toBe(1);
  });

  it('nepodepsané volání propadne bez trestu', () => {
    let s = besieged();
    mutGenerateContracts(s);
    const trust = s.factions.ALLIANCE.trust;
    for (let i = 0; i < 8 && !s.ending; i++) {
      s.pendingEventId = null;
      const r = endDay(s);
      if (!r.ok) break;
      s = r.state;
    }
    expect(s.factions.ALLIANCE.trust).toBeGreaterThan(trust - 20);
  });
});
