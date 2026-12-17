// Městský trh: selling finished goods to the townsfolk of Železný Brod instead
// of the armies. A steady, small income that never moves the war, so the player
// can earn while letting the front settle. Civilians only buy everyday arms and
// supplies, only a few pieces a day, and they pay by your reputation. Cheating
// (lighter weight, a substitute passed off as standard, a sabotaged blade) pays
// more but every cheat is riskier than the last.
import { has } from './skills';
import { CATALOG, lotName } from './catalog';
import { chance } from './rng';
import type { GameState, ItemId, Lot, Quality, TownMarket } from './types';
import { isMod } from './daily';
import { L } from '../i18n';

export const TOWN = {
  /** Only these sell in town: hunters, the town watch, travellers, the sick. */
  items: ['light_blades', 'halberds', 'heavy_crossbows', 'field_medicine', 'winter_gear'] as ItemId[],
  /** Share of the base price at reputation 60. */
  ratio: 0.75,
  /** Pieces the town buys per day at most, and the overnight refill. */
  maxDemand: 8,
  refill: 4,
  startRep: 60,
  /** Civilians pay less for a substitute and more for masterwork. */
  quality: { STANDARD: 1, MASTERWORK: 1.4, SUBSTITUTE: 0.7 } as Record<Quality, number>,
  honestRep: 2,
  cheat: {
    priceMult: 1.35,
    /** Unnoticed cheating still makes people whisper. */
    repLoss: 2,
    baseRisk: 0.12,
    riskPerHeat: 0.08,
    sabotageRisk: 0.15,
    caughtRep: 15,
    /** Guild fine as a share of what the batch sold for. */
    fine: 0.5,
  },
  /** Below this the guild bars you from the market until people forget. */
  closedBelow: 20,
};

export function townState(s: GameState): TownMarket {
  return s.town ?? { rep: TOWN.startRep, demand: TOWN.maxDemand - 2, heat: 0 };
}

export function townBuys(itemId: ItemId, s?: GameState): boolean {
  return TOWN.items.includes(itemId) || (!!s && has(s, 'MERCHANT_4'));
}

/** Most pieces the town takes in a day. */
export function townMaxDemand(s: GameState): number {
  return TOWN.maxDemand + (has(s, 'MERCHANT_1') ? 3 : 0);
}

export function townOpen(s: GameState): boolean {
  return !s.lastStand && townState(s).rep >= TOWN.closedBelow;
}

/** Price multiplier from reputation (about half the margin of an army order, capped by daily demand): 0.7 at 0, 1.0 at 60, 1.2 at 100. */
export function repMult(rep: number): number {
  return rep >= 60 ? 1 + ((rep - 60) / 40) * 0.2 : 0.7 + (rep / 60) * 0.3;
}

/** Pieces of this lot the town takes today. */
export function townQty(s: GameState, lot: Pick<Lot, 'qty' | 'itemId'>): number {
  return townBuys(lot.itemId, s) ? Math.max(0, Math.min(lot.qty, Math.floor(townState(s).demand))) : 0;
}

/** What the town pays for the part of the lot it takes (honest or cheating). */
export function townQuote(s: GameState, lot: Pick<Lot, 'qty' | 'itemId' | 'quality'>, cheat: boolean): number {
  const n = townQty(s, lot);
  const per = CATALOG[lot.itemId].baseSellPrice * TOWN.ratio * TOWN.quality[lot.quality] * repMult(townState(s).rep) * (cheat ? TOWN.cheat.priceMult : 1) * (isMod(s, 'MARKET_DAY') ? 1.2 : 1) * (has(s, 'MERCHANT_2') ? 1.2 : 1) * (lot.quality === 'MASTERWORK' && has(s, 'INVENTOR_4') ? 1.15 : 1);
  return Math.round(per * n);
}

/** Chance that a cheat is found out. Sabotaged goods are always a cheat, and riskier. */
export function cheatRisk(s: GameState, lot: Pick<Lot, 'sabotage'>): number {
  const t = townState(s);
  const r = TOWN.cheat.baseRisk + t.heat * TOWN.cheat.riskPerHeat + (lot.sabotage !== 'NONE' ? TOWN.cheat.sabotageRisk : 0);
  // Guild inspection day: the guildmasters stand by the market scales.
  return Math.min(0.9, (isMod(s, 'GUILD_INSPECTION') ? r * 2 + 0.1 : r) * (has(s, 'SMUGGLER_2') ? 0.5 : 1));
}

/** Sells as much of the lot as the town takes today. Returns the chronicle line. */
export function mutSellToTown(s: GameState, lotId: number, cheatWanted: boolean): { text: string; caught: boolean; cheat: boolean } {
  if (s.lastStand) throw new Error(L('Město je uzavřené.', 'The town is sealed off.'));
  const lot = s.stock.find((l) => l.id === lotId);
  if (!lot) throw new Error(L('Šarže nenalezena.', 'Batch not found.'));
  if (!townBuys(lot.itemId, s)) throw new Error(L('Tohle měšťané nekupují.', "Townsfolk don't buy this."));
  const t = { ...townState(s) };
  if (t.rep < TOWN.closedBelow) throw new Error(L('Cech vás na trh nepustí, dokud lidé nezapomenou.', "The guild won't let you into the market until people forget."));
  const n = townQty(s, lot);
  if (n <= 0) throw new Error(L('Město už dnes nakoupilo dost. Zítra ráno zase.', 'The town has bought enough today. Again tomorrow morning.'));
  // Sabotaged goods sold to civilians are a cheat whether you call it one or not.
  const cheat = cheatWanted || lot.sabotage !== 'NONE';
  const value = townQuote(s, lot, cheat);
  const name = `${lotName(lot.itemId, lot.quality)} ×${n}`;
  lot.qty -= n;
  if (lot.qty <= 0) s.stock = s.stock.filter((l) => l.id !== lotId);
  t.demand -= n;
  s.gold += value;
  s.todayLedger.income += value;
  s.todayLedger.items.push({ label: L(`Městský trh: ${CATALOG[lot.itemId].short} ×${n}`, `Town market: ${CATALOG[lot.itemId].short} ×${n}`), amount: value });
  s.flags.townSales = (s.flags.townSales ?? 0) + 1;
  s.flags.townPcs = (s.flags.townPcs ?? 0) + n;
  let caught = false;
  let text: string;
  if (!cheat) {
    t.rep = Math.min(100, t.rep + TOWN.honestRep);
    text = L(`Městský trh: ${name} za ${value} zl. Poctivé zboží, spokojení měšťané.`, `Town market: ${name} for ${value} g. Honest goods, happy townsfolk.`);
  } else {
    const risk = cheatRisk(s, lot);
    t.heat += 1;
    if (chance(s, risk)) {
      caught = true;
      const fine = Math.round(value * TOWN.cheat.fine);
      s.gold -= fine;
      s.todayLedger.expenses += fine;
      s.todayLedger.items.push({ label: L('Pokuta cechu za šizení', 'Guild fine for cheating'), amount: -fine });
      t.rep = Math.max(0, t.rep - TOWN.cheat.caughtRep - (lot.sabotage !== 'NONE' ? 7 : 0));
      text =
        lot.sabotage !== 'NONE'
          ? L(`Přistiženi! Čepel z vaší šarže praskla myslivci v ruce. Cech vybral pokutu ${fine} zl. a celé město o tom ví.`, `Caught! A blade from your batch snapped in a hunter's hand. The guild fined you ${fine} g and the whole town knows.`)
          : L(`Přistiženi! Cechmistr převážil vaše zboží na tržní váze. Pokuta ${fine} zl. a pověst ve městě jde dolů.`, `Caught! The guildmaster weighed your goods on the market scales. A ${fine} g fine and your name in town takes a hit.`);
    } else {
      t.rep = Math.max(0, t.rep - TOWN.cheat.repLoss);
      text = L(`Městský trh: ${name} za ${value} zl. Nikdo si nevšiml… zatím. Na trhu se ale šeptá.`, `Town market: ${name} for ${value} g. Nobody noticed… yet. But there is whispering at the market.`);
    }
  }
  s.town = t;
  return { text, caught, cheat };
}

/** Overnight: demand refills, cheating fades from memory, reputation slowly recovers. */
export function mutTownDay(s: GameState) {
  if (!s.town) return; // nothing to update until the player first uses the market
  const t = s.town;
  const fast = has(s, 'MERCHANT_3');
  t.demand = Math.min(townMaxDemand(s), t.demand + TOWN.refill + (has(s, 'MERCHANT_1') ? 3 : 0));
  t.heat = Math.round(t.heat * (fast ? 0.3 : 0.6) * 100) / 100;
  if (t.rep < TOWN.startRep) t.rep = Math.min(TOWN.startRep, t.rep + (fast ? 4 : 2));
}
