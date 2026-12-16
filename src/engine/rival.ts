// Rival syndicate (Grimmova slévárna), black market and delivery inspections.
import { CATALOG, QUALITY_INFO, lotName } from './catalog';
import { FACTION_INFO } from './campaign';
import { diff } from './difficulty';
import { chance, pick, randInt } from './rng';
import type { Faction, GameState, Lot, RivalState, Sabotage } from './types';

export const RIVAL = {
  name: 'Grimmova slévárna',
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
    out.push(`${r.name} přebrala nepodepsanou zakázku ${FACTION_INFO[c.faction].short}: ${CATALOG[c.itemId].name} ×${c.qty}.`);
  }
  return out;
}

export function rivalTrustDrain(s: GameState): number {
  return (s.rival.reputation / 100) * RIVAL.trustDrainAt100;
}

export function mutSabotageRival(s: GameState): string {
  const last = s.flags.rivalSabotageDay ?? -99;
  if (s.day - last < RIVAL.sabotageCooldown) throw new Error(`Grimmovi jsou ostražití — zkuste to za ${RIVAL.sabotageCooldown - (s.day - last)} d.`);
  if (s.gold < RIVAL.sabotageCost) throw new Error(`Potřebujete ${RIVAL.sabotageCost} zl.`);
  s.gold -= RIVAL.sabotageCost;
  s.todayLedger.expenses += RIVAL.sabotageCost;
  s.todayLedger.items.push({ label: 'Noční návštěva u Grimmů', amount: -RIVAL.sabotageCost });
  s.flags.rivalSabotageDay = s.day;
  const silent = s.masters.some((m) => m.trait === 'SILENT');
  if (chance(s, RIVAL.sabotageSuccess + (silent ? 0.1 : 0))) {
    s.rival.reputation = Math.max(0, s.rival.reputation - RIVAL.sabotageRepLoss);
    s.rival.sabotagedUntil = s.day + RIVAL.sabotageDays;
    const how = pick(s, ['písek v ložiskách buchar', 'proříznuté měchy výhně', 'vodu v sudech se ledkem', 'zkažený slévárenský písek']);
    return `Vaši lidé nasypali ${how}. Slévárna stojí ${RIVAL.sabotageDays} dny, pověst Grimmů −${RIVAL.sabotageRepLoss}.`;
  }
  for (const f of ['EMPIRE', 'ALLIANCE'] as Faction[]) s.factions[f].suspicion = Math.min(100, s.factions[f].suspicion + 8);
  s.rival.reputation = Math.min(100, s.rival.reputation + 5);
  return 'Hlídač Grimmů chytil vašeho učně. Starý Grimm to s potěšením rozhlásil (+8 podezření u obou).';
}

export function blackMarketQuote(s: GameState, lot: Lot): number {
  const sat = Math.max(0.3, 1 - (s.flags.blackMarketHeat ?? 0) * BLACK_MARKET.saturation);
  return Math.round(CATALOG[lot.itemId].baseSellPrice * QUALITY_INFO[lot.quality].priceMult * lot.qty * BLACK_MARKET.ratio * sat);
}

/** Sells a whole lot to the fence. The goods vanish into a random army's arsenal. */
export function mutBlackMarketSell(s: GameState, lotId: number): string {
  if (s.flags.smugglerEnemy) throw new Error('Pašeráci s vámi od udání nemluví.');
  if (s.lastStand) throw new Error('Město je uzavřené.');
  const lot = s.stock.find((l) => l.id === lotId);
  if (!lot) throw new Error('Šarže nenalezena.');
  const value = blackMarketQuote(s, lot);
  s.gold += value;
  s.todayLedger.income += value;
  s.todayLedger.items.push({ label: `Černý trh: ${CATALOG[lot.itemId].short} ×${lot.qty}`, amount: value });
  s.flags.blackMarketHeat = (s.flags.blackMarketHeat ?? 0) + 1;
  s.stock = s.stock.filter((l) => l.id !== lotId);
  const buyer: Faction = pick(s, ['EMPIRE', 'ALLIANCE'] as Faction[]);
  s.arsenal.push({ ...lot, fqty: lot.qty, owner: buyer, fromPlayer: true, battleDays: 0, detected: false });
  for (const f of ['EMPIRE', 'ALLIANCE'] as Faction[]) s.factions[f].suspicion = Math.min(100, s.factions[f].suspicion + BLACK_MARKET.rumourSuspicion);
  s.stats.blackMarketSales += 1;
  return `Šklíba odvezl ${lotName(lot.itemId, lot.quality)} ×${lot.qty} za ${value} zl. Kam? „Tam, kde platí.“`;
}

/** Suspicious factions inspect deliveries. Returns true when a sabotaged lot is caught. */
export function inspectionRisk(s: GameState, faction: Faction, lot: Pick<Lot, 'sabotage' | 'stealth'>): number {
  if (lot.sabotage === 'NONE') return 0;
  const susp = s.factions[faction].suspicion;
  if (susp <= INSPECTION.threshold) return 0;
  const p = ((susp - INSPECTION.threshold) / 100) * INSPECTION.visibility[lot.sabotage] * diff(s).detectMult * (lot.stealth ? 0.67 : 1);
  return Math.min(0.85, p);
}

export function rollInspection(s: GameState, faction: Faction, lot: Lot): boolean {
  const p = inspectionRisk(s, faction, lot);
  if (p <= 0) return false;
  return chance(s, p);
}

export function inspectorName(s: GameState, f: Faction): string {
  const e = ['zbrojmistr Haakon Strell', 'inspektor Otto Brann', 'kapitán zbrojnice Wilma Rauch'];
  const a = ['přejímačka Tereza Nováková', 'mistr zbrojíř Kliment Jaroš', 'lodní inspektor Sámo Vlček'];
  return (f === 'EMPIRE' ? e : a)[randInt(s, 0, 2)];
}
