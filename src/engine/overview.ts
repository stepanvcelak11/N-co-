// Pure helpers behind the Zápisník (journal): what is on the player's plate right now.
import { dayChecklist } from './advisor';
import { CATALOG, WORKSHOP_INFO } from './catalog';
import { FACTION_INFO } from './campaign';
import { WORKSHOPS, type Faction, type GameState } from './types';

const fmt = (n: number) => Math.round(n).toLocaleString('cs-CZ');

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
      todo.push({ icon: '📦', text: `Můžete dodat ${Math.min(have, missing)}× ${CATALOG[c.itemId].name} pro ${FACTION_INFO[c.faction].short} (Audienční síň → Dodat).`, tone: 'good' });
  }
  const running: Line[] = [];
  for (const w of WORKSHOPS) {
    for (const o of g.workshops[w].queue)
      running.push({
        icon: '⚒',
        text: `${WORKSHOP_INFO[w].name}: ${o.qty}× ${CATALOG[o.itemId].name} — hotovo za ${o.daysRemaining} ${o.daysRemaining === 1 ? 'den' : o.daysRemaining < 5 ? 'dny' : 'dní'}${o.sabotage !== 'NONE' ? ' · ⚠ sabotováno' : ''}.`,
        tone: 'info',
      });
  }
  for (const c of g.contracts.filter((x) => x.accepted && !x.express)) {
    const left = c.deadlineDay - g.day;
    running.push({
      icon: '✍',
      text: `Zakázka ${FACTION_INFO[c.faction].short}: ${c.delivered}/${c.qty}× ${CATALOG[c.itemId].name}, ${fmt(c.pricePerUnit)} zl./ks — ${left <= 0 ? 'termín DNES' : `termín za ${left} d.`}`,
      tone: left <= 1 ? 'warn' : 'info',
    });
  }
  if (g.stock.length) {
    const sum = new Map<string, number>();
    for (const l of g.stock) sum.set(CATALOG[l.itemId].name, (sum.get(CATALOG[l.itemId].name) ?? 0) + l.qty);
    running.push({ icon: '🏚', text: `Sklad: ${[...sum].map(([n, q]) => `${q}× ${n}`).join(', ')}.`, tone: 'info' });
  }
  return { todo, running };
}


export function strength(g: GameState, f: Faction) {
  const fs = g.factions[f];
  return (1 + (fs.edge ?? 0)) * fs.troops * (fs.morale / 100);
}

