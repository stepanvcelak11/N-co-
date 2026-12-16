import { describe, expect, it } from 'vitest';
import { hintChips, hintTone } from '../../components/hintChips';

describe('event hint chips', () => {
  it('reads suspicion inversely', () => {
    expect(hintChips('−15 podezření Impéria')[0].kind).toBe('good');
    expect(hintChips('+10 podezření, −loajalita').map((c) => c.kind)).toEqual(['bad', 'bad']);
  });
  it('splits mixed effects and marks gambles', () => {
    const c = hintChips('+350 zl., −10 loajalita');
    expect(c.map((x) => x.kind)).toEqual(['good', 'bad']);
    expect(hintTone(c)).toBe('warn');
    expect(hintTone(hintChips('50 %: −8 podezření / +15'))).toBe('warn');
  });
  it('finds the sign that belongs to the topic', () => {
    expect(hintChips('silnější +10 podezření')[0].kind).toBe('bad');
    expect(hintChips('Důvěra slabší strany −3')[0].kind).toBe('bad');
    expect(hintChips('Silnější: důvěra +6; slabší −8 a podezření +6').map((c) => c.kind)).toEqual(['good', 'bad']);
    expect(hintChips('Slabší strana +5 % hybnosti')[0]).toMatchObject({ kind: 'neutral', icon: '⚔' });
  });
  it('counts money promised in the label', () => {
    const c = hintChips('silnější +10 podezření', 'Prozradit trasy (+300 zl.)');
    expect(c[0]).toMatchObject({ text: '+300 zl.', kind: 'good' });
    expect(hintTone(c)).toBe('warn');
  });
  it('treats empty hints as no chips', () => {
    expect(hintChips('—')).toEqual([]);
    expect(hintTone(hintChips('+6 důvěry'))).toBe('good');
  });
});
