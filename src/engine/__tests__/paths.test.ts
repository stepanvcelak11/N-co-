import { describe, expect, it } from 'vitest';
import { buildSite, buyBonds, chooseFocus, chooseSide, createInitialState, sellToTown, startSkill, haggle } from '../simulation';
import { OPEN_COST, SIDE_COST, pathOpen, skillState } from '../skills';

const gated = () => {
  const s = createInitialState(4242, 'MASTER', { paths: true });
  s.gold = 5000;
  return s;
};

describe('cesty: každá válka hraje jen pár stylů', () => {
  it('na začátku je otevřený jen Zbrojíř a jeho kořen umíte', () => {
    const s = gated();
    expect(s.skills?.focus).toEqual(['ARMS']);
    expect(s.skills?.known).toContain('ARMS_R');
    expect(pathOpen(s, 'ARMS')).toBe(true);
    expect(pathOpen(s, 'BANKER')).toBe(false);
    expect(skillState(s, 'BANKER_A1')).toBe('locked');
  });

  it('zamčené styly hry nejdou použít', () => {
    const s = gated();
    expect(buyBonds(s, 'EMPIRE').ok).toBe(false);
    expect(buildSite(s, 'iron').ok).toBe(false);
    s.stock.push({ id: 999, itemId: 'halberds', quality: 'STANDARD', sabotage: 'NONE', qty: 3, createdDay: 1 });
    expect(sellToTown(s, 999).ok).toBe(false);
  });

  it('druhá cesta stojí málo, třetí chce uzly, víc hlavních cest nejde', () => {
    let s = gated();
    const r = chooseFocus(s, 'BANKER');
    expect(r.ok).toBe(true);
    s = r.state;
    expect(5000 - s.gold).toBe(OPEN_COST[1]);
    expect(pathOpen(s, 'BANKER')).toBe(true);
    expect(buyBonds(s, 'EMPIRE').ok).toBe(true);
    expect(chooseFocus(s, 'INDUSTRY').ok).toBe(false); // needs 3 learned nodes
    s.skills!.known.push('ARMS_A1', 'ARMS_B1', 'BANKER_A1');
    s = chooseFocus(s, 'INDUSTRY').state;
    expect(s.skills?.focus).toEqual(['ARMS', 'BANKER', 'INDUSTRY']);
    expect(chooseFocus(s, 'MERCHANT').ok).toBe(false);
  });

  it('vedlejší cesta dá styl hry a kořen, ale nevylepšuje se', () => {
    let s = gated();
    expect(chooseSide(s, 'MERCHANT').ok).toBe(false); // needs the 2nd main path first
    s = chooseFocus(s, 'BANKER').state;
    const g = s.gold;
    s = chooseSide(s, 'MERCHANT').state;
    expect(g - s.gold).toBe(SIDE_COST);
    expect(pathOpen(s, 'MERCHANT')).toBe(true);
    expect(s.skills?.known).toContain('MERCHANT_R');
    expect(startSkill(s, 'MERCHANT_A1').ok).toBe(false);
    expect(chooseSide(s, 'SMUGGLER').ok).toBe(false);
  });

  it('bez Diplomata je smlouvání jen jedno kolo bez protinabídky', () => {
    const s = gated();
    const c = s.contracts[0];
    const r = haggle(s, c.id, 'MODEST');
    const after = r.state.contracts.find((x) => x.id === c.id);
    if (after) {
      expect(after.haggled).toBe(true);
      expect(after.counter).toBeUndefined();
    }
  });

  it('cvičná hra a staré uložené hry zůstávají bez zámků', () => {
    const t = createInitialState(1, 'MASTER', { tutorial: true, paths: true });
    expect(pathOpen(t, 'BANKER')).toBe(true);
    const o = createInitialState(1);
    expect(pathOpen(o, 'SMUGGLER')).toBe(true);
  });
});
