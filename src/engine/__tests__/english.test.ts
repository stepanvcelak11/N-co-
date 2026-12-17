import { describe, expect, it, vi } from 'vitest';
import type { GoalKind } from '../daily';

// Run the whole engine in English: every L('cs', 'en') returns the English text.
vi.mock('../../i18n', async (orig) => {
  const real = await orig<typeof import('../../i18n')>();
  return {
    ...real,
    lang: 'en',
    isEn: true,
    L: (_cs: string, en: string) => en,
    GOLD: 'g',
    num: (n: number) => Math.round(n).toLocaleString('en-US'),
    days: (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`,
    dayN: (n: number) => `day ${n}`,
    plural: (n: number, _cs: [string, string, string], en: [string, string]) => (n === 1 ? en[0] : en[1]),
  };
});

const { EVENTS } = await import('../events');
const { CATALOG, RESOURCE_INFO, WORKSHOP_INFO } = await import('../catalog');
const { NODES, FACTION_INFO } = await import('../campaign');
const { DAY_MODS, GOAL_INFO, goalText, rewardText } = await import('../daily');
const { createInitialState, endDay, placeBet } = await import('../simulation');
const { PATHS, SKILLS, COMBOS } = await import('../skills');
const { activeFx, provinceFx, provinceShort } = await import('../territory');
const { BALANCER_SHARK, HONEST, SHARK, playGame, LANG_FINGERPRINT } = await import('./bot');

// People and places keep their Czech names; everything else must be English.
const NAMES = /Hanuš|Kladiv\w*|Šklíb\w*|Tobiáš\w*|Váha|Nováková|Jaroš|Vlček|Izák|Sámo|Vojt\w*|Jarmil|Otmar|Hlas|Vorel\w*|Grimm\w*|Ulrich|Rorik\w*|Lyr\w*|Aurel/g;
// Generated master names: "Eliška Šmídová", "Wendelin z Přístavu".
const PERSON = /\b[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ][a-záčďéěíňóřšťúůýž]+ (?:z Přístavu|z Brodu|of the Harbour|of Ironford|[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ][a-záčďéěíňóřšťúůýž]+)/g;
const CZ = /[áčďéěíňóřšťúůýžÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]|\b(zl|ks|den|dny|dní|nebo|není|jsou|také|loajalit\w*|stráž\w*|podezření|důvěr\w*|lze|bez|pro|jen)\b/;

function corpus(): string[] {
  const out: string[] = [];
  for (const it of Object.values(CATALOG)) out.push(it.name, it.short);
  for (const r of Object.values(RESOURCE_INFO)) out.push(r.name);
  for (const w of Object.values(WORKSHOP_INFO)) out.push(w.name);
  for (const n of NODES) out.push(n.name);
  for (const m of Object.values(DAY_MODS)) out.push(m.name, m.text);
  for (const g of Object.values(GOAL_INFO)) out.push(g.where);
  for (const kind of Object.keys(GOAL_INFO) as GoalKind[]) {
    const g = { kind, target: 2, start: 0, faction: 'EMPIRE' as const, gold: 30, trust: 2 };
    out.push(goalText(g), rewardText(g));
  }
  for (const f of Object.values(FACTION_INFO)) out.push(f.name, f.short, f.envoy);
  for (const pth of PATHS) out.push(pth.name, pth.style, ...pth.branches);
  for (const k of SKILLS) out.push(k.name, k.effect, k.where);
  for (const c of COMBOS) out.push(c.name, c.effect);
  for (let seed = 1; seed <= 4; seed++) {
    const g = createInitialState(seed * 7);
    out.push(...activeFx(g).map((x) => x.text));
    for (let i = 0; i < 7; i++) out.push(...provinceFx(g, i).map((x) => x.text), provinceShort(g, i).text);
  }
  for (let seed = 1; seed <= 8; seed++) {
    const base = createInitialState(seed * 101);
    for (const ev of EVENTS) {
      out.push(ev.title, ev.text(base));
      for (const opt of ev.options) {
        out.push(opt.label, opt.hint);
        try {
          out.push(opt.apply(structuredClone(base)));
        } catch {
          /* not applicable here */
        }
      }
    }
  }
  // Bookmaker: place and settle bets on both sides.
  for (let seed = 1; seed <= 6; seed++) {
    const b0 = createInitialState(seed);
    b0.pendingEventId = null;
    b0.operation.regroupDays = 0;
    for (const side of ['EMPIRE', 'ALLIANCE'] as const) {
      const r = placeBet(b0, side, 500);
      if (r.message) out.push(r.message);
      if (r.ok) {
        const n = endDay(r.state).state;
        out.push(...n.chronicle.map((c) => c.text), ...n.ledger.flatMap((d) => d.items.map((x) => x.label)));
      }
    }
  }
  for (const [i, strat] of [HONEST, SHARK, BALANCER_SHARK].entries()) {
    for (let seed = 1; seed <= 3; seed++) {
      const s = playGame(seed * 31 + i, strat);
      out.push(...s.chronicle.map((c) => c.text), ...s.contracts.map((c) => c.note));
      if (s.endingText) out.push(s.endingText);
      for (const l of s.ledger.flatMap((d) => d.items)) out.push(l.label);
    }
  }
  return out.filter(Boolean);
}

describe('English texts', () => {
  const all = corpus();

  it('collects a meaningful corpus', () => {
    expect(all.length).toBeGreaterThan(300);
  });

  it('leaves no Czech outside proper names', () => {
    const bad = [...new Set(all.filter((t) => CZ.test(t.replace(PERSON, '').replace(NAMES, ''))))];
    expect(bad).toEqual([]);
  });

  it('never leaves undefined or NaN in text', () => {
    const bad = all.filter((t) => /undefined|NaN|\[object/.test(t));
    expect(bad).toEqual([]);
  });

  it('plays the same game as in Czech (language never touches the RNG)', () => {
    // Fingerprint of the same bot game run in Czech (see the matching test in simulation.test).
    const s = playGame(4242, SHARK, 30);
    expect([s.rng, s.day, Math.round(s.gold)]).toEqual(LANG_FINGERPRINT);
  });
});
