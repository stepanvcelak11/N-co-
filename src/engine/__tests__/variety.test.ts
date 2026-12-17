import { describe, expect, it } from 'vitest';
import { createInitialState, endDay, startResearch } from '../simulation';
import { nodes } from '../campaign';
import { PACK_IDS, secretProgress } from '../variety';
import { techState } from '../tech';
import type { GameState, ItemId, StartPackId } from '../types';
import { BALANCER, SHARK, botTurn, playGame, LANG_FINGERPRINT } from './bot';

const PACKS: (StartPackId | undefined)[] = [undefined, ...PACK_IDS];

function playVariety(seed: number, pack: StartPackId | undefined, strat = BALANCER): GameState {
  let s = createInitialState(seed, 'MASTER', { variety: true, pack });
  for (let i = 0; i < 60 && !s.ending; i++) s = botTurn(s, strat);
  return s;
}

describe('variety: every war is different', () => {
  it('is off by default, so the vanilla game is unchanged', () => {
    const s = createInitialState(7);
    expect(s.layout).toBeUndefined();
    expect(s.generals).toBeUndefined();
    const g = playGame(4242, SHARK, 30);
    expect([g.rng, g.day, Math.round(g.gold)]).toEqual(LANG_FINGERPRINT);
  });

  it('shuffles the middle of the map but keeps capitals and the bridge', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) {
      const s = createInitialState(seed, 'MASTER', { variety: true });
      const map = nodes(s);
      expect(map.map((n) => n.id)).toEqual([0, 1, 2, 3, 4, 5, 6]);
      expect(map[0].terrain).toBe('CITADEL');
      expect(map[6].terrain).toBe('PORT');
      expect(map[3].terrain).toBe('BRIDGE');
      expect(new Set(map.map((n) => n.tpl)).size).toBe(7);
      seen.add(map.map((n) => n.terrain).join());
      expect(s.generals?.EMPIRE.trait).toBeTruthy();
      expect(s.secretGoal).toBeTruthy();
      expect(Object.values(s.techMods ?? {}).filter((m) => m === 'banned')).toHaveLength(1);
    }
    expect(seen.size).toBeGreaterThan(5);
  });

  it('a banned recipe cannot be researched', () => {
    const s = createInitialState(11, 'MASTER', { variety: true });
    const banned = Object.entries(s.techMods ?? {}).find(([, m]) => m === 'banned')![0] as ItemId;
    expect(techState(s, banned)).toBe('banned');
    expect(startResearch(s, banned).ok).toBe(false);
  });

  it('starting packages do what they say', () => {
    const base = createInitialState(5, 'MASTER', { variety: true });
    const loan = createInitialState(5, 'MASTER', { variety: true, pack: 'BANK_LOAN' });
    expect(loan.gold).toBe(base.gold + 3000);
    expect(loan.pendingEffects.some((e) => e.kind === 'loan_due')).toBe(true);
    const mine = createInitialState(5, 'MASTER', { variety: true, pack: 'MINE_SHARE' });
    expect(mine.sites?.iron).toBe(1);
    const old = createInitialState(5, 'MASTER', { variety: true, pack: 'OLD_STOCK' });
    expect(old.stock.reduce((a, l) => a + l.qty, 0)).toBe(12);
    const alch = createInitialState(5, 'MASTER', { variety: true, pack: 'ALCHEMY_HEIR' });
    expect(techState(alch, 'field_medicine')).toBe('known');
    const guild = createInitialState(5, 'MASTER', { variety: true, pack: 'GUILD_APPRENTICE' });
    expect(guild.skills?.known).toEqual(expect.arrayContaining(['ARMS_R', 'ARMS_A1']));
    expect(guild.masters).toHaveLength(0);
    const bonds = createInitialState(5, 'MASTER', { variety: true, pack: 'WAR_BONDS' });
    expect(bonds.factions.EMPIRE.bondsHeld).toBe(1000);
    expect(createInitialState(5, 'MASTER', { variety: true, pack: 'MILITIA' }).guards).toBe(3);
    expect(PACK_IDS).toHaveLength(10);
  });

  it('whole wars with every package run to an end, twists fire and commissions settle', () => {
    let twists = 0;
    let survived = 0;
    let settled = 0;
    let sacked = 0;
    let games = 0;
    for (let seed = 1; seed <= 14; seed++) {
      for (const pack of PACKS) {
        if ((seed + PACKS.indexOf(pack)) % 4) continue;
        const s = playVariety(seed * 31, pack, seed % 2 ? BALANCER : SHARK);
        games++;
        expect(s.ending).toBeTruthy();
        expect(Number.isFinite(s.gold)).toBe(true);
        if (s.twist?.over || s.twist?.active) twists++;
        if (['TYCOON', 'SURVIVOR', 'PEACE', 'SHADOW'].includes(s.ending!)) {
          survived++;
          if (s.secretGoal?.done !== undefined) settled++;
        }
        expect(secretProgress(s)).toBeTruthy();
        if (s.generals && (s.generals.EMPIRE.since > 1 || s.generals.ALLIANCE.since > 1)) sacked++;
      }
    }
    expect(twists).toBeGreaterThan(games / 2);
    expect(settled).toBe(survived);
    expect(sacked).toBeGreaterThan(0);
    console.log('variety games', games, 'survived', survived, 'twists', twists, 'sacked', sacked);
    expect(survived / games).toBeGreaterThan(0.4);
  });

  it('a day can always be ended in a variety war', () => {
    let s = createInitialState(99, 'APPRENTICE', { variety: true, pack: 'SMUGGLER_TIES' });
    for (let i = 0; i < 50 && !s.ending; i++) {
      if (s.pendingEventId) s = botTurn(s, BALANCER);
      else s = endDay(s).state;
    }
    expect(s.ending).toBeTruthy();
  });
});
