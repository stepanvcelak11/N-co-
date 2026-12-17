// Pure helpers behind the Zápisník (journal): what is on the player's plate right now.
import { dayChecklist } from './advisor';
import { CATALOG, RESOURCE_INFO, WORKSHOP_INFO } from './catalog';
import { SITES, siteLevel } from './sites';
import { FACTION_INFO } from './campaign';
import { RESOURCES, WORKSHOPS, type Faction, type GameState } from './types';
import { L, days, num } from '../i18n';

const fmt = num;

export interface Line {
  icon: string;
  text: string;
  tone?: 'danger' | 'warn' | 'good' | 'info';
}

/** "Na stole" — everything the player has running, so nothing is forgotten. */
export function overviewLines(g: GameState): { todo: Line[]; running: Line[] } {
  const todo: Line[] = dayChecklist(g).map((c) => ({ icon: c.level === 'danger' ? '⛔' : '⚠', text: c.text, tone: c.level === 'danger' ? 'danger' : 'warn' }));
  // Stock that matches a signed contract can be delivered right now.
  for (const c of g.contracts) {
    if (!c.accepted || c.express) continue;
    const have = g.stock.filter((l) => l.itemId === c.itemId).reduce((a, l) => a + l.qty, 0);
    const missing = c.qty - c.delivered;
    if (have > 0 && missing > 0)
      todo.push({ icon: '📦', text: L(`Můžete dodat ${Math.min(have, missing)}× ${CATALOG[c.itemId].name} pro ${FACTION_INFO[c.faction].short} (Audienční síň → Dodat).`, `You can deliver ${Math.min(have, missing)}× ${CATALOG[c.itemId].name} for ${FACTION_INFO[c.faction].short} (Audience Hall → Deliver).`), tone: 'good' });
  }
  const running: Line[] = [];
  for (const w of WORKSHOPS) {
    for (const o of g.workshops[w].queue)
      running.push({
        icon: '⚒',
        text: L(`${WORKSHOP_INFO[w].name}: ${o.qty}× ${CATALOG[o.itemId].name} — hotovo za ${days(o.daysRemaining)}${o.sabotage !== 'NONE' ? ' · ⚠ sabotováno' : ''}.`, `${WORKSHOP_INFO[w].name}: ${o.qty}× ${CATALOG[o.itemId].name} — ready in ${days(o.daysRemaining)}${o.sabotage !== 'NONE' ? ' · ⚠ sabotaged' : ''}.`),
        tone: 'info',
      });
  }
  const r = g.tech?.researching;
  if (r) running.push({ icon: '🔬', text: L(`Rýsovna vyvíjí: ${CATALOG[r.item].name} — hotovo za ${days(r.daysLeft)}.`, `Drafting room developing: ${CATALOG[r.item].name} — ready in ${days(r.daysLeft)}.`), tone: 'info' });
  if (g.labourer?.hired) {
    const want = Object.entries(g.labourer.targets).filter(([, q]) => q > 0).length;
    running.push({ icon: '🛒', text: want ? L(`Nádeník každé ráno doplňuje ${want} ${want === 1 ? 'surovinu' : want < 5 ? 'suroviny' : 'surovin'} (rezerva ${fmt(g.labourer.reserve)} zl.).`, `The labourer restocks ${want} ${want === 1 ? 'material' : 'materials'} every morning (reserve ${fmt(g.labourer.reserve)} g).`) : L('Nádeník je najatý, ale nemá seznam — nastavte cíle v Trhu.', 'The labourer is hired but has no list — set targets in the Market.'), tone: want ? 'info' : 'warn' });
  }
  const own = RESOURCES.filter((r) => siteLevel(g, r) > 0);
  if (own.length)
    running.push({ icon: '🏭', text: `${L('Vlastní zdroje každé ráno', 'Own sites every morning')}: ${own.map((r) => `${RESOURCE_INFO[r].name.toLowerCase()} +${siteLevel(g, r) * SITES[r].out}`).join(', ')}.`, tone: 'info' });
  for (const c of g.contracts.filter((x) => x.accepted && !x.express)) {
    const left = c.deadlineDay - g.day;
    running.push({
      icon: '✍',
      text: L(`Zakázka ${FACTION_INFO[c.faction].short}: ${c.delivered}/${c.qty}× ${CATALOG[c.itemId].name}, ${fmt(c.pricePerUnit)} zl./ks — ${left <= 0 ? 'termín DNES' : `termín za ${left} d.`}`, `${FACTION_INFO[c.faction].short} order: ${c.delivered}/${c.qty}× ${CATALOG[c.itemId].name}, ${fmt(c.pricePerUnit)} g/pc — ${left <= 0 ? 'due TODAY' : `due in ${left} d`}`),
      tone: left <= 1 ? 'warn' : 'info',
    });
  }
  if (g.stock.length) {
    const sum = new Map<string, number>();
    for (const l of g.stock) sum.set(CATALOG[l.itemId].name, (sum.get(CATALOG[l.itemId].name) ?? 0) + l.qty);
    running.push({ icon: '🏚', text: `${L("Sklad", "Stock")}: ${[...sum].map(([n, q]) => `${q}× ${n}`).join(', ')}.`, tone: 'info' });
  }
  return { todo, running };
}


export function strength(g: GameState, f: Faction) {
  const fs = g.factions[f];
  return (1 + (fs.edge ?? 0)) * fs.troops * (fs.morale / 100);
}

