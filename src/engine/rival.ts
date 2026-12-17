// Rival syndicate (Grimmova slévárna), black market and delivery inspections.
import { has } from './skills';
import { CATALOG, QUALITY_INFO, lotName } from './catalog';
import { FACTION_INFO } from './campaign';
import { diff } from './difficulty';
import { chance, pick, randInt } from './rng';
import type { Faction, GameState, Lot, RivalState, Sabotage } from './types';
import { inspectionMult, isMod, rivalCooldownLeft, rivalSabotageCost } from './daily';
import { L } from '../i18n';

export const RIVAL = {
  name: L('Grimmova slévárna', "Grimm Foundry"),
  startReputation: 25,
  /** Base daily chance to snatch one unsigned offer. */
  snatchChance: 0.14,
  repPerSnatch: 4,
  repDecay: 0.8,
  sabotageCost: 550,
  sabotageSuccess: 0.6,
  sabotageCooldown: 5,
  sabotageRepLoss: 25,
  sabotageDays: 4,
  /** Extra daily trust erosion (both factions) at reputation 100. */
  trustDrainAt100: 0.7,
  cartelPriceBonus: 0.08,
};

export const BLACK_MARKET = {
  ratio: 0.6,
  /** Each recent sale lowers the next price by this share (fence saturation). */
  saturation: 0.08,
  saturationDecay: 0.6,
  rumourSuspicion: 2,
};

export const INSPECTION = {
  threshold: 40,
  /** Detection weight by sabotage type (how visible the flaw is on the bench). */
  visibility: { NONE: 0, BRITTLE_ALLOY: 1, OFF_BALANCE: 0.45, BACKDOOR_FLAW: 0.75 } as Record<Sabotage, number>,
  suspicion: 15,
  trust: 8,
};

export function initialRival(): RivalState {
  return { name: RIVAL.name, reputation: RIVAL.startReputation, sabotagedUntil: 0, cartel: false, contractsTaken: 0 };
}

/** Daily rival activity. Mutates; returns chronicle lines. */
export function mutRivalDay(s: GameState): string[] {
  const out: string[] = [];
  const r = s.rival;
  r.reputation = Math.max(0, r.reputation - RIVAL.repDecay);
  if (s.day < r.sabotagedUntil || s.lastStand) return out;
  const offers = s.contracts.filter((c) => !c.accepted && !c.express && c.issuedDay < s.day && c.delivered === 0);
  if (!offers.length) return out;
  const p = RIVAL.snatchChance * diff(s).rivalAggression * (1 + r.reputation / 100) * (r.cartel ? 0.5 : 1);
  // up to two snatches a day for a strong rival
  const attempts = r.reputation > 60 ? 2 : 1;
  for (let i = 0; i < attempts; i++) {
    const pool = s.contracts.filter((c) => !c.accepted && !c.express && c.issuedDay < s.day && c.delivered === 0);
    if (!pool.length || !chance(s, p)) continue;
    const c = pick(s, pool);
    s.contracts = s.contracts.filter((x) => x.id !== c.id);
    r.reputation = Math.min(100, r.reputation + RIVAL.repPerSnatch);
    r.contractsTaken += 1;
    // Rival goods are honest, standard and reach the front.
    s.arsenal.push({
      id: s.nextId++,
      itemId: c.itemId,
      quality: 'STANDARD',
      sabotage: 'NONE',
      qty: c.qty,
      fqty: c.qty,
      createdDay: s.day,
      owner: c.faction,
      fromPlayer: false,
      battleDays: 0,
      detected: false,
    });
    out.push(L(`${r.name} přebrala nepodepsanou zakázku ${FACTION_INFO[c.faction].short}: ${CATALOG[c.itemId].name} ×${c.qty}.`, `${r.name} took over an unsigned ${FACTION_INFO[c.faction].short} order: ${CATALOG[c.itemId].name} ×${c.qty}.`));
  }
  return out;
}

export function rivalTrustDrain(s: GameState): number {
  return (s.rival.reputation / 100) * RIVAL.trustDrainAt100;
}

export function mutSabotageRival(s: GameState): string {
  const wait = rivalCooldownLeft(s);
  if (wait > 0) throw new Error(L(`Grimmovi jsou ostražití — zkuste to za ${wait} d.`, `The Grimms are on guard — try again in ${wait} d.`));
  const cost = rivalSabotageCost(s);
  if (s.gold < cost) throw new Error(L(`Potřebujete ${cost} zl.`, `You need ${cost} g.`));
  s.gold -= cost;
  s.todayLedger.expenses += cost;
  s.todayLedger.items.push({ label: L('Noční návštěva u Grimmů', "Night visit to the Grimms"), amount: -cost });
  s.flags.rivalSabotageDay = s.day;
  const silent = s.masters.some((m) => m.trait === 'SILENT');
  if (chance(s, RIVAL.sabotageSuccess + (silent ? 0.1 : 0) + (has(s, 'SABOTEUR_2') ? 0.2 : 0) + (isMod(s, 'GRIMM_CONVOY') ? 0.15 : 0))) {
    s.flags.rivalHits = (s.flags.rivalHits ?? 0) + 1;
    s.rival.reputation = Math.max(0, s.rival.reputation - RIVAL.sabotageRepLoss);
    s.rival.sabotagedUntil = s.day + RIVAL.sabotageDays;
    const how = pick(s, [L('písek v ložiskách buchar', "sand into the hammer bearings"), L('proříznuté měchy výhně', "slit the forge bellows"), L('vodu v sudech se ledkem', "water into the saltpetre barrels"), L('zkažený slévárenský písek', "spoiled the foundry sand")]);
    return L(`Vaši lidé nasypali ${how}. Slévárna stojí ${RIVAL.sabotageDays} dny, pověst Grimmů −${RIVAL.sabotageRepLoss}.`, `Your people put ${how}. The foundry stands still for ${RIVAL.sabotageDays} days, Grimm reputation −${RIVAL.sabotageRepLoss}.`);
  }
  for (const f of ['EMPIRE', 'ALLIANCE'] as Faction[]) s.factions[f].suspicion = Math.min(100, s.factions[f].suspicion + 8);
  s.rival.reputation = Math.min(100, s.rival.reputation + 5);
  return L('Hlídač Grimmů chytil vašeho učně. Starý Grimm to s potěšením rozhlásil (+8 podezření u obou).', "A Grimm watchman caught your apprentice. Old Grimm gleefully spread the word (+8 suspicion with both).");
}

export function blackMarketQuote(s: GameState, lot: Lot): number {
  const sat = Math.max(0.3, 1 - (s.flags.blackMarketHeat ?? 0) * BLACK_MARKET.saturation);
  return Math.round(CATALOG[lot.itemId].baseSellPrice * QUALITY_INFO[lot.quality].priceMult * lot.qty * BLACK_MARKET.ratio * sat * (has(s, 'SMUGGLER_1') ? 1.25 : 1));
}

/** Sells a whole lot to the fence. The goods vanish into a random army's arsenal. */
export function mutBlackMarketSell(s: GameState, lotId: number): string {
  if (s.flags.smugglerEnemy) throw new Error(L('Pašeráci s vámi od udání nemluví.', "The smugglers won't talk to you since the denunciation."));
  if (s.lastStand) throw new Error(L('Město je uzavřené.', "The town is sealed off."));
  const lot = s.stock.find((l) => l.id === lotId);
  if (!lot) throw new Error(L('Šarže nenalezena.', "Batch not found."));
  const value = blackMarketQuote(s, lot);
  s.gold += value;
  s.todayLedger.income += value;
  s.todayLedger.items.push({ label: L(`Černý trh: ${CATALOG[lot.itemId].short} ×${lot.qty}`, `Black market: ${CATALOG[lot.itemId].short} ×${lot.qty}`), amount: value });
  s.flags.blackMarketHeat = (s.flags.blackMarketHeat ?? 0) + 1;
  s.stock = s.stock.filter((l) => l.id !== lotId);
  const buyer: Faction = pick(s, ['EMPIRE', 'ALLIANCE'] as Faction[]);
  s.arsenal.push({ ...lot, fqty: lot.qty, owner: buyer, fromPlayer: true, battleDays: 0, detected: false });
  if (!isMod(s, 'MOONLESS') && !has(s, 'SMUGGLER_3')) for (const f of ['EMPIRE', 'ALLIANCE'] as Faction[]) s.factions[f].suspicion = Math.min(100, s.factions[f].suspicion + BLACK_MARKET.rumourSuspicion);
  s.stats.blackMarketSales += 1;
  return L(`Šklíba odvezl ${lotName(lot.itemId, lot.quality)} ×${lot.qty} za ${value} zl. Kam? „Tam, kde platí.“`, `Šklíba took away ${lotName(lot.itemId, lot.quality)} ×${lot.qty} for ${value} g. Where to? "Where they pay."`);
}

/** Suspicious factions inspect deliveries. Returns true when a sabotaged lot is caught. */
export function inspectionRisk(s: GameState, faction: Faction, lot: Pick<Lot, 'sabotage' | 'stealth'>): number {
  if (lot.sabotage === 'NONE') return 0;
  const susp = s.factions[faction].suspicion;
  if (susp <= INSPECTION.threshold) return 0;
  const p = ((susp - INSPECTION.threshold) / 100) * INSPECTION.visibility[lot.sabotage] * diff(s).detectMult * (lot.stealth ? 0.67 : 1) * inspectionMult(s);
  return Math.min(0.85, p * (has(s, 'SABOTEUR_1') ? 0.7 : 1));
}

export function rollInspection(s: GameState, faction: Faction, lot: Lot): boolean {
  const p = inspectionRisk(s, faction, lot);
  if (p <= 0) return false;
  return chance(s, p);
}

export function inspectorName(s: GameState, f: Faction): string {
  const e = [L('zbrojmistr Haakon Strell', 'master-at-arms Haakon Strell'), L('inspektor Otto Brann', 'inspector Otto Brann'), L('kapitán zbrojnice Wilma Rauch', "armoury captain Wilma Rauch")];
  const a = [L('přejímačka Tereza Nováková', "receiving officer Tereza Nováková"), L('mistr zbrojíř Kliment Jaroš', "master armourer Kliment Jaroš"), L('lodní inspektor Sámo Vlček', "ship inspector Sámo Vlček")];
  return (f === 'EMPIRE' ? e : a)[randInt(s, 0, 2)];
}
