// "Zpravodaj z fronty": a few short sentences on what is happening at the front
// and why, so the player does not have to decode bars and multipliers.
import { CATALOG, STAGE_INFO, contextMultiplier } from './catalog';
import { FACTION_INFO, NODES, currentStage, enemyOf } from './campaign';
import { warTension } from './advisor';
import { knownItems } from './tech';
import type { Faction, GameState, ItemId } from './types';

export interface NewsLine {
  icon: string;
  text: string;
  tone: 'good' | 'bad' | 'warn' | 'info';
  side?: Faction;
}

/** Impérium is neuter, Aliance feminine. */
const v = (f: Faction, neuter: string, fem: string) => (f === 'ALLIANCE' ? fem : neuter);
const short = (f: Faction) => FACTION_INFO[f].short;
const gen = (f: Faction) => (f === 'EMPIRE' ? 'Impéria' : 'Aliance');

export function frontNews(s: GameState): NewsLine[] {
  const out: NewsLine[] = [];
  const op = s.operation;
  const node = NODES[op.nodeId];
  const att = op.attacker;
  const def = enemyOf(att);

  // 1. Yesterday's battle in one sentence, and what decided it.
  const r = s.reports[s.reports.length - 1];
  if (r && r.day === s.day - 1) {
    const won: Faction = r.powerAttacker >= r.powerDefender ? r.attacker : enemyOf(r.attacker);
    const lost = enemyOf(won);
    const moved = Math.round(Math.abs(r.progressAfter - r.progressBefore));
    const where = NODES[r.nodeId].name;
    if (r.outcome === 'CAPTURED') out.push({ icon: '🏴', text: `${where} je v rukou ${gen(r.attacker)}! Fronta se posouvá.`, tone: 'bad', side: r.attacker });
    else if (r.outcome === 'REPELLED') out.push({ icon: '🛡', text: `Obrana vydržela: ${where} dál drží ${short(enemyOf(r.attacker))}. Útok se rozpadl.`, tone: 'info', side: enemyOf(r.attacker) });
    else
      out.push({
        icon: '⚔',
        text: `Včera (${where}, ${STAGE_INFO[r.stage].name.toLowerCase()}) ${v(won, 'zvítězilo', 'zvítězila')} ${short(won)} ${Math.round(Math.max(r.powerAttacker, r.powerDefender))} : ${Math.round(Math.min(r.powerAttacker, r.powerDefender))}${moved ? `, fronta se pohnula o ${moved} %` : ''}.`,
        tone: 'info',
        side: won,
      });
    if (r.forces) {
      const best = (f: Faction) =>
        r.forces![f].filter((p) => p.kind !== 'TROOPS').sort((a, b) => b.power - a.power)[0];
      const b = best(won);
      if (b && b.kind !== 'TROOPS') out.push({ icon: '🔧', text: `Hlavní zbraň vítězů: ${CATALOG[b.kind as ItemId].name}.`, tone: 'info', side: won });
      else out.push({ icon: '🔧', text: `${short(lost)} ${v(lost, 'nemělo', 'neměla')} dost výzbroje, rozhodla živá síla.`, tone: 'info', side: lost });
      // The player's footprint.
      for (const f of [won, lost]) {
        const parts = r.forces[f];
        const total = parts.reduce((a, p) => a + p.power, 0);
        const mine = parts.reduce((a, p) => a + p.power * p.player, 0);
        const pct = total > 0 ? Math.round((mine / total) * 100) : 0;
        if (pct >= 5) out.push({ icon: '⚒', text: `Vaše zbraně tvořily ${pct} % síly ${gen(f)}.`, tone: f === won ? 'good' : 'warn', side: f });
      }
      if ([...r.forces[won], ...r.forces[lost]].some((p) => p.shattered)) out.push({ icon: '💥', text: 'Některé zbraně v boji selhaly. Sabotáž zafungovala.', tone: 'warn' });
    }
  }

  // 2. Today.
  if (op.regroupDays > 0) {
    out.push({ icon: '⛺', text: `Dnes se nebojuje. Armády se přeskupují. Zítra ${short(att)} vyrazí. Cíl: ${node.name}.`, tone: 'info', side: att });
  } else {
    const st = currentStage(op);
    const total = op.stages.length + op.extraDays;
    out.push({ icon: '📍', text: `Dnes útočí ${short(att)}. Cíl: ${node.name}, den ${op.stageIndex + 1} z ${total}: ${STAGE_INFO[st].name}. ${short(def)} se brání.`, tone: 'info', side: att });
    const known = knownItems(s);
    const top = known
      .map((id) => ({ id, m: Math.max(contextMultiplier(id, st, node.terrain, s.weather, 'ATTACK'), contextMultiplier(id, st, node.terrain, s.weather, 'DEFENSE')) }))
      .filter((x) => x.m >= 1.1)
      .sort((a, b) => b.m - a.m)
      .slice(0, 2);
    if (top.length) out.push({ icon: '💡', text: `Z vašich receptů se dnes nejvíc hodí: ${top.map((t) => CATALOG[t.id].name).join(', ')}.`, tone: 'good' });
    else out.push({ icon: '💡', text: 'Žádný z vašich receptů se do dnešní fáze zvlášť nehodí. Možná je čas na Rýsovnu.', tone: 'warn' });
  }

  // 3. Outlook.
  const t = warTension(s);
  out.push({ icon: t.level === 'CRITICAL' ? '🔥' : t.level === 'HIGH' ? '⚠' : '⚖', text: t.text, tone: t.level === 'CRITICAL' ? 'bad' : t.level === 'HIGH' ? 'warn' : 'info' });
  return out.slice(0, 6);
}
