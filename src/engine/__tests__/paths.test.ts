import { describe, expect, it } from 'vitest';
import { buildSite, buyBonds, canGoEndless, checkEndings, chooseFocus, chooseSide, continueEndless, createInitialState, ENDING_INFO, sellToTown, startSkill, haggle } from '../simulation';
import { nextFocusCost, OPEN_COST, SIDE_COST, SKILLS, pathOpen, skillState } from '../skills';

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

describe('25denní válka a nekonečná válka', () => {
  const won = () => {
    const s = createInitialState(11, 'MASTER', { paths: true });
    s.day = s.maxDays + 1;
    s.gold = 6000;
    checkEndings(s);
    return s;
  };
  it('normální válka trvá 25 dní a přežití je vítězství', () => {
    const s = won();
    expect(s.maxDays).toBe(25);
    expect(s.ending).toBe('SURVIVOR');
    expect(ENDING_INFO.SURVIVOR.win).toBe(true);
  });
  it('kdo jen přežije s jměním pod počátečním kapitálem, zkrachuje', () => {
    const s = createInitialState(11, 'MASTER', { paths: true });
    s.day = s.maxDays + 1;
    s.gold = 500;
    checkEndings(s);
    expect(s.ending).toBe('ABYSS_BANKRUPT');
    expect(canGoEndless(s)).toBe(false);
  });
  it('po vítězství jde pokračovat do 100. dne a otevřít 4. hlavní cestu', () => {
    const s = won();
    expect(canGoEndless(s)).toBe(true);
    const r = continueEndless(s);
    expect(r.ok).toBe(true);
    const e = r.state;
    expect(e.ending).toBeNull();
    expect(e.endless).toBe(true);
    expect(e.warEnding).toBe('SURVIVOR');
    expect(e.maxDays).toBe(100);
    expect(canGoEndless(e)).toBe(false);
    e.gold = 99999;
    e.skills!.known = [...new Set([...e.skills!.known, ...SKILLS.filter((k) => k.path === 'ARMS').map((k) => k.id)])];
    let g = e;
    for (const p of ['MERCHANT', 'BANKER', 'INDUSTRY'] as const) {
      const r2 = chooseFocus(g, p);
      expect(r2.ok, r2.message).toBe(true);
      g = r2.state;
    }
    expect(g.skills!.focus.length).toBe(4);
    expect(chooseFocus(g, 'DIPLOMAT').ok).toBe(false);
  });
  it('v řádné válce jsou jen 3 hlavní cesty', () => {
    let g = createInitialState(12, 'MASTER', { paths: true });
    g.gold = 99999;
    g.skills!.known = [...new Set([...g.skills!.known, ...SKILLS.filter((k) => k.path === 'ARMS').map((k) => k.id)])];
    for (const p of ['MERCHANT', 'BANKER'] as const) g = chooseFocus(g, p).state;
    expect(g.skills!.focus.length).toBe(3);
    expect(nextFocusCost(g)).toBeNull();
  });
  it('na 100. den se znovu hodnotí konec, s přísnějším magnátem', () => {
    const e = continueEndless(won()).state;
    e.day = 101;
    e.gold = 20000;
    checkEndings(e);
    expect(e.ending).toBe('SURVIVOR');
    expect(e.endingText).toContain('100');
  });
});
