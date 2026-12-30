// Read-only analysis helpers for the UI: war balance and the end-of-day checklist.
import { CATALOG } from './catalog';
import { CAPITAL, FACTION_INFO, nodes } from './campaign';
import { dailyWages } from './simulation';
import type { Faction, GameState } from './types';
import { WORKSHOPS } from './types';
import { WORKSHOP_INFO } from './catalog';
import { TECH, techState, workshopOpen } from './tech';
import { townOpen, townQty } from './town';
import { pathOpen } from './skills';
import { L, days as dayWord } from '../i18n';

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
  if (threatened && level === 'CRITICAL') text = L(`${nodes(s)[CAPITAL[threatened]].name} je v obležení! Jeho pád ukončí válku i vaši hru. Dodávky obráncům ho mohou zachránit.`, `${nodes(s)[CAPITAL[threatened]].name} is under siege! Its fall ends the war and your game. Supplies to the defenders can save it.`);
  else if (threatened) text = L(`Fronta je u bran: ${FACTION_INFO[threatened].short} brání poslední uzel před hlavním městem.`, `The front is at the gates: ${FACTION_INFO[threatened].short} defends the last node before the capital.`);
  else if (leader && Math.abs(strength) > 0.2) text = L(`${FACTION_INFO[leader].short} má drtivou převahu. Bez pomoci slabšímu brzy padne další uzel.`, `${FACTION_INFO[leader].short} has crushing superiority. Without help to the weaker side another node will fall soon.`);
  else if (leader) text = L(`${FACTION_INFO[leader].short} má navrch. Rovnováha se naklání.`, `${FACTION_INFO[leader].short} has the upper hand. The balance is tipping.`);
  else text = L('Válka je v rovnováze. Přesně tak, jak to máte rádi.', "The war is in balance. Just the way you like it.");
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
  if (s.gold - wages < 0) out.push({ level: 'danger', text: L(`Po výplatě mezd (${Math.round(wages)} zl.) budete v minusu — BANKROT.`, `After paying wages (${Math.round(wages)} g) you will be in the red — BANKRUPTCY.`) });
  for (const c of s.contracts) {
    if (!c.accepted || c.express || c.deadlineDay > s.day) continue;
    const missing = c.qty - c.delivered;
    if (missing <= 0) continue;
    const penalty = Math.min(9, 3 + missing * 1.5) * (c.delivered > 0 ? 0.6 : 1);
    const trust = s.factions[c.faction].trust;
    out.push({
      level: trust - penalty <= 0 ? 'danger' : 'warn',
      text: L(`Podepsaná zakázka ${FACTION_INFO[c.faction].short} (${CATALOG[c.itemId].name}, chybí ${missing}) dnes propadne: důvěra −${penalty.toFixed(0)}${trust - penalty <= 0 ? ' → POPRAVA' : ''}.`, `The signed ${FACTION_INFO[c.faction].short} order (${CATALOG[c.itemId].name}, ${missing} missing) lapses today: trust −${penalty.toFixed(0)}${trust - penalty <= 0 ? ' → EXECUTION' : ''}.`),
    });
  }
  if (s.skills?.gated && s.skills.focus.length < 2 && s.day >= 2)
    out.push({ level: 'warn', text: L('Zatím hrajete jen jako Zbrojíř. V Dovednostech si otevřete druhou cestu (300 zl.): bankéř, pašerák, sabotér, kupec…', 'So far you only play the Armourer. Open a second path in Skills (300 g): banker, smuggler, saboteur, merchant…') });
  if (s.gold < wages * 2 && townOpen(s) && pathOpen(s, 'MERCHANT') && s.stock.some((l) => townQty(s, l) > 0))
    out.push({ level: 'warn', text: L('Pokladna je tenká — část zboží ze skladu koupí měšťané na městském trhu (sekce Město). Válku to nehne.', 'The treasury is thin — townsfolk will buy some of your stock at the town market (Town section). It does not move the war.') });
  const loan = s.pendingEffects.filter((e) => e.kind === 'loan_due' && e.day - s.day <= 3).sort((a, b) => a.day - b.day)[0];
  if (loan) {
    const amt = Number(loan.data?.amount ?? 0);
    const left = loan.day - s.day;
    if (s.gold - wages < amt)
      out.push({ level: 'danger', text: L(`Splátka Vorlům ${amt} zl. přijde ${left <= 1 ? 'tuto noc' : `za ${dayWord(left)}`} a v pokladně na ni nebude dost. Prodejte zboží (třeba ve Městě), suroviny nebo dluhopisy; jinak si Vorel vezme, co najde, a zbytek chce s pokutou.`, `The Vorel instalment of ${amt} g comes ${left <= 1 ? 'tonight' : `in ${dayWord(left)}`} and the till will be short. Sell goods (the Town, for one), materials or bonds; otherwise Vorel takes what he finds and wants the rest with a penalty.`) });
  }
  const expressReady = s.contracts.filter((c) => c.express && s.stock.some((l) => l.itemId === c.itemId));
  for (const c of expressReady) out.push({ level: 'warn', text: L(`Expres pro ${FACTION_INFO[c.faction].short} (${CATALOG[c.itemId].short}) můžete splnit ze skladu za +50 %.`, `You can fill the express order for ${FACTION_INFO[c.faction].short} (${CATALOG[c.itemId].short}) from stock for +50 %.`) });
  const idle = WORKSHOPS.filter((w) => workshopOpen(s, w) && s.workshops[w].queue.length === 0 && s.day >= s.workshops[w].blockedUntil);
  if (idle.length) out.push({ level: 'warn', text: L(`Nečinné dílny: ${idle.map((w) => WORKSHOP_INFO[w].name).join(', ')}.`, `Idle workshops: ${idle.map((w) => WORKSHOP_INFO[w].name).join(', ')}.`) });
  if (s.tech && !s.tech.researching && TECH.some((n) => techState(s, n.item) === 'available') && s.day >= 3)
    out.push({ level: 'warn', text: L('Rýsovna stojí — v Dílně › Vývoj můžete vyvinout nový recept.', "The drafting room is idle — develop a new recipe in Workshop › Research.") });
  for (const f of ['EMPIRE', 'ALLIANCE'] as Faction[]) {
    if (s.factions[f].suspicion >= 85) out.push({ level: 'danger', text: L(`Podezření ${FACTION_INFO[f].short} ${Math.round(s.factions[f].suspicion)} % — při 100 vás veřejně obviní.`, `${FACTION_INFO[f].short} suspicion ${Math.round(s.factions[f].suspicion)} % — at 100 they will accuse you publicly.`) });
  }
  const t = warTension(s);
  const plea = s.contracts.find((c) => c.plea && c.delivered < c.qty);
  if (plea)
    out.push({ level: t.level === 'CRITICAL' ? 'danger' : 'warn', text: L(`${t.text} ${FACTION_INFO[plea.faction].short} volá o pomoc: ${CATALOG[plea.itemId].short} ×${plea.qty - plea.delivered} v Diplomacii. Splnění posílí obránce.`, `${t.text} ${FACTION_INFO[plea.faction].short} calls for help: ${CATALOG[plea.itemId].short} ×${plea.qty - plea.delivered} in Diplomacy. Filling it steels the defenders.`) });
  else if (t.level === 'CRITICAL' || t.level === 'HIGH') out.push({ level: t.level === 'CRITICAL' ? 'danger' : 'warn', text: t.text });
  return out;
}
