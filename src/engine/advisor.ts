// Read-only analysis helpers for the UI: war balance and the end-of-day checklist.
import { CATALOG } from './catalog';
import { CAPITAL, FACTION_INFO, NODES } from './campaign';
import { dailyWages } from './simulation';
import type { Faction, GameState } from './types';
import { WORKSHOPS } from './types';
import { WORKSHOP_INFO } from './catalog';
import { TECH, techState, workshopOpen } from './tech';

export interface WarTension {
  /** −1 = Alliance dominates, +1 = Empire dominates. */
  balance: number;
  /** −1..1: relative army strength (momentum × troops × morale), + = Empire stronger. */
  strength: number;
  /** What the tension meter shows: front position blended with army strength. */
  pressure: number;
  leader: Faction | null;
  threatened: Faction | null;
  level: 'CALM' | 'TENSE' | 'HIGH' | 'CRITICAL';
  text: string;
}

export function warTension(s: GameState): WarTension {
  const op = s.operation;
  const empireProgress = op.attacker === 'EMPIRE' ? op.progress : -op.progress;
  const raw = ((op.nodeId - 3) / 3) * 0.7 + (empireProgress / 100) * 0.3;
  const balance = Math.max(-1, Math.min(1, raw));
  const str = (f: Faction) => (1 + (s.factions[f].edge ?? 0)) * s.factions[f].troops * s.factions[f].morale;
  const se = str('EMPIRE');
  const sa = str('ALLIANCE');
  const strength = (se - sa) / Math.max(1, se + sa);
  const pressure = Math.max(-1, Math.min(1, balance * 0.7 + strength * 0.9));
  const leader: Faction | null = Math.abs(pressure) < 0.08 ? null : pressure > 0 ? 'EMPIRE' : 'ALLIANCE';
  let threatened: Faction | null = null;
  let level: WarTension['level'] = Math.abs(pressure) > 0.3 ? 'TENSE' : 'CALM';
  for (const f of ['EMPIRE', 'ALLIANCE'] as Faction[]) {
    const dist = Math.abs(op.nodeId - CAPITAL[f]);
    if (op.attacker !== f && dist <= 1) {
      threatened = f;
      level = dist === 0 ? 'CRITICAL' : 'HIGH';
    }
  }
  let text: string;
  if (threatened && level === 'CRITICAL') text = `${NODES[CAPITAL[threatened]].name} je v obležení! Pád = konec vaší neutrality.`;
  else if (threatened) text = `Fronta je u bran: ${FACTION_INFO[threatened].short} brání poslední uzel před hlavním městem.`;
  else if (leader && Math.abs(strength) > 0.2) text = `${FACTION_INFO[leader].short} má drtivou převahu. Bez pomoci slabšímu brzy padne další uzel.`;
  else if (leader) text = `${FACTION_INFO[leader].short} má navrch. Rovnováha se naklání.`;
  else text = 'Válka je v rovnováze. Přesně tak, jak to máte rádi.';
  return { balance, strength, pressure, leader, threatened, level, text };
}

export interface CheckItem {
  level: 'danger' | 'warn';
  text: string;
}

/** Things the player probably wants to know before ending the day. */
export function dayChecklist(s: GameState): CheckItem[] {
  const out: CheckItem[] = [];
  const wages = dailyWages(s);
  if (s.gold - wages < 0) out.push({ level: 'danger', text: `Po výplatě mezd (${Math.round(wages)} zl.) budete v minusu — BANKROT.` });
  for (const c of s.contracts) {
    if (!c.accepted || c.express || c.deadlineDay > s.day) continue;
    const missing = c.qty - c.delivered;
    if (missing <= 0) continue;
    const penalty = Math.min(9, 3 + missing * 1.5) * (c.delivered > 0 ? 0.6 : 1);
    const trust = s.factions[c.faction].trust;
    out.push({
      level: trust - penalty <= 0 ? 'danger' : 'warn',
      text: `Podepsaná zakázka ${FACTION_INFO[c.faction].short} (${CATALOG[c.itemId].name}, chybí ${missing}) dnes propadne: důvěra −${penalty.toFixed(0)}${trust - penalty <= 0 ? ' → POPRAVA' : ''}.`,
    });
  }
  const expressReady = s.contracts.filter((c) => c.express && s.stock.some((l) => l.itemId === c.itemId));
  for (const c of expressReady) out.push({ level: 'warn', text: `Expres pro ${FACTION_INFO[c.faction].short} (${CATALOG[c.itemId].short}) můžete splnit ze skladu za +50 %.` });
  const idle = WORKSHOPS.filter((w) => workshopOpen(s, w) && s.workshops[w].queue.length === 0 && s.day >= s.workshops[w].blockedUntil);
  if (idle.length) out.push({ level: 'warn', text: `Nečinné dílny: ${idle.map((w) => WORKSHOP_INFO[w].name).join(', ')}.` });
  if (s.tech && !s.tech.researching && TECH.some((n) => techState(s, n.item) === 'available') && s.day >= 3)
    out.push({ level: 'warn', text: 'Rýsovna stojí — v Dílně › Vývoj můžete vyvinout nový recept.' });
  for (const f of ['EMPIRE', 'ALLIANCE'] as Faction[]) {
    if (s.factions[f].suspicion >= 85) out.push({ level: 'danger', text: `Podezření ${FACTION_INFO[f].short} ${Math.round(s.factions[f].suspicion)} % — při 100 vás veřejně obviní.` });
  }
  const t = warTension(s);
  if (t.level === 'CRITICAL' || t.level === 'HIGH') out.push({ level: t.level === 'CRITICAL' ? 'danger' : 'warn', text: t.text });
  return out;
}
