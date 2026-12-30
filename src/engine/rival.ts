// Rival syndicate (Grimmova slévárna), black market and delivery inspections.
import { less, mod } from './skills';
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
  /** From this reputation the Grimms start buying up iron. */
  hoardFrom: 45,
  hoardChance: 0.15,
  hoardPressure: 6,
  bribeBase: 250,
  bribePerRep: 8,
  bribeDays: 5,
  bribeCooldown: 8,
};

export function rivalBribeCost(s: GameState): number {
  return Math.round((RIVAL.bribeBase + s.rival.reputation * RIVAL.bribePerRep) / 10) * 10;
}
export function rivalBribed(s: GameState): boolean {
  return (s.rival.bribedUntil ?? 0) > s.day;
}
export function rivalBribeWait(s: GameState): number {
  const last = s.flags.rivalBribeDay;
  if (last === undefined) return 0;
  return Math.max(0, last + RIVAL.bribeCooldown - s.day);
}

/** Pays old Grimm to leave your offers alone for a few days. No risk, no suspicion, but dear. */
export function mutBribeRival(s: GameState): string {
  if (rivalBribed(s)) throw new Error(L('Grimm už je zaplacený.', 'Grimm is already paid.'));
  const wait = rivalBribeWait(s);
  if (wait > 0) throw new Error(L(`Grimm s vámi teď nemluví — zkuste to za ${wait} d.`, `Grimm won't talk to you now — try again in ${wait} d.`));
  const cost = rivalBribeCost(s);
  if (s.gold < cost) throw new Error(L(`Potřebujete ${cost} zl.`, `You need ${cost} g.`));
  s.gold -= cost;
  s.todayLedger.expenses += cost;
  s.todayLedger.items.push({ label: L('Dohoda s Grimmem', 'Deal with Grimm'), amount: -cost });
  s.rival.bribedUntil = s.day + RIVAL.bribeDays;
  s.flags.rivalBribeDay = s.day;
  return L(`Starý Grimm spočítal mince dvakrát. „${RIVAL.bribeDays} dní se vašich zakázek nedotknu. Pak uvidíme.“`, `Old Grimm counted the coins twice. "For ${RIVAL.bribeDays} days I won't touch your orders. Then we'll see."`);
}

/** Old Grimm's word of the day: his mood follows his strength and what you did to him. */
export function rivalLine(s: GameState): { mood: 'smug' | 'angry' | 'sleepy' | 'calm'; text: string } {
  const r = s.rival;
  if (r.sabotagedUntil > s.day) return { mood: 'angry', text: L('„Písek v ložiskách? Já si vzpomenu, kdo to byl.“', '"Sand in the bearings? I will remember who it was."') };
  if (rivalBribed(s)) return { mood: 'sleepy', text: L('„Placeno je. Dnes si jdu sednout do hospody.“', '"Paid for. Today I go sit in the tavern."') };
  if (r.reputation >= 70) return { mood: 'smug', text: L('„Generálové už znají cestu k mé bráně. K vaší brzy zapomenou.“', '"The generals know the way to my gate now. They will soon forget yours."') };
  if (r.reputation >= RIVAL.hoardFrom) return { mood: 'smug', text: L('„Železo? Skoupil jsem, co šlo. Kupte si ode mě — za dvojnásobek.“', '"Iron? I bought up what I could. Buy from me — at double."') };
  if (r.reputation < 15) return { mood: 'angry', text: L('„Ještě nejsem hotový, Kovadlino.“', '"I am not finished yet, Anvil."') };
  return { mood: 'calm', text: L('„Každá nepodepsaná zakázka je moje zakázka.“', '"Every unsigned order is my order."') };
}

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
  if (s.day < r.sabotagedUntil || s.lastStand || rivalBribed(s)) return out;
  if (r.reputation >= RIVAL.hoardFrom && chance(s, RIVAL.hoardChance)) {
    s.flags.pressure_iron = (s.flags.pressure_iron ?? 0) + RIVAL.hoardPressure;
    out.push(L(`${r.name} skoupila železo na trhu. Cena železa jde nahoru.`, `${r.name} bought up the iron on the market. The price of iron goes up.`));
  }
  const offers = s.contracts.filter((c) => !c.accepted && !c.express && !c.plea && c.issuedDay < s.day && c.delivered === 0);
  if (!offers.length) return out;
  const p = RIVAL.snatchChance * diff(s).rivalAggression * (1 + r.reputation / 100) * (r.cartel ? 0.5 : 1);
  // up to two snatches a day for a strong rival
  const attempts = r.reputation > 60 ? 2 : 1;
  for (let i = 0; i < attempts; i++) {
    const pool = s.contracts.filter((c) => !c.accepted && !c.express && !c.plea && c.issuedDay < s.day && c.delivered === 0);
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
  if (chance(s, RIVAL.sabotageSuccess + (silent ? 0.1 : 0) + mod(s, 'rivalSucc') + (isMod(s, 'GRIMM_CONVOY') ? 0.15 : 0))) {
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
  return Math.round(CATALOG[lot.itemId].baseSellPrice * QUALITY_INFO[lot.quality].priceMult * lot.qty * BLACK_MARKET.ratio * sat * (1 + mod(s, 'bmPrice')));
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
  s.flags.blackMarketHeat = (s.flags.blackMarketHeat ?? 0) + less(s, 'bmSat', 0.2);
  s.stock = s.stock.filter((l) => l.id !== lotId);
  const buyer: Faction = pick(s, ['EMPIRE', 'ALLIANCE'] as Faction[]);
  s.arsenal.push({ ...lot, fqty: lot.qty, owner: buyer, fromPlayer: true, battleDays: 0, detected: false });
  if (!isMod(s, 'MOONLESS') && !mod(s, 'bmSusp')) for (const f of ['EMPIRE', 'ALLIANCE'] as Faction[]) s.factions[f].suspicion = Math.min(100, s.factions[f].suspicion + BLACK_MARKET.rumourSuspicion);
  s.stats.blackMarketSales += 1;
  return L(`Šklíba odvezl ${lotName(lot.itemId, lot.quality)} ×${lot.qty} za ${value} zl. Kam? „Tam, kde platí.“`, `Šklíba took away ${lotName(lot.itemId, lot.quality)} ×${lot.qty} for ${value} g. Where to? "Where they pay."`);
}

/** Suspicious factions inspect deliveries. Returns true when a sabotaged lot is caught. */
export function inspectionRisk(s: GameState, faction: Faction, lot: Pick<Lot, 'sabotage' | 'stealth'>): number {
  if (lot.sabotage === 'NONE') return 0;
  const susp = s.factions[faction].suspicion;
  if (susp <= INSPECTION.threshold) return 0;
  const p = ((susp - INSPECTION.threshold) / 100) * INSPECTION.visibility[lot.sabotage] * diff(s).detectMult * (lot.stealth ? 0.67 : 1) * inspectionMult(s);
  return Math.min(0.85, p * less(s, 'detect'));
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
