// Ráz dne a úkoly dne: every day has its own character (one rule bent for the day)
// and one daily challenge with a real reward. They push the player through the whole
// toolbox (town market, night visits to the Grimms, sabotage of the winner,
// intelligence, black market...) instead of the same routine every morning.
// Choice is a hash of seed and day, so it never consumes the game RNG.
import { less, mod } from './skills';
import { FACTION_INFO } from './campaign';
import { CATALOG } from './catalog';
import { mutCreateIntel } from './espionage';
import { RIVAL } from './rival';
import { workshopOpen } from './tech';
import { TOWN, townState } from './town';
import { pathOpen } from './skills';
import type { Faction, GameState, ItemId } from './types';
import { RESOURCES, WORKSHOPS } from './types';
import { L } from '../i18n';

export type DayModId = 'CALM' | 'MARKET_DAY' | 'GRIMM_CONVOY' | 'GUILD_INSPECTION' | 'MOONLESS' | 'WAR_FEVER' | 'DESERTER' | 'PORT_SHIPS';

export interface DayModDef {
  name: string;
  icon: string;
  color: string;
  /** What changes today, one sentence. */
  text: string;
}

export const DAY_MODS: Record<DayModId, DayModDef> = {
  CALM: { name: L('Všední den', 'An ordinary day'), icon: '☀', color: '#9fb4c8', text: L('Nic zvláštního. Dobrý den na výrobu a plány.', 'Nothing special. A good day for production and plans.') },
  MARKET_DAY: { name: L('Trhový den', 'Market day'), icon: '🎪', color: '#2fd4bf', text: L('Na náměstí je trh: město dnes koupí o 6 kusů víc a platí o 20 % lépe.', 'The square is full of stalls: the town buys 6 more pieces today and pays 20 % more.') },
  GRIMM_CONVOY: { name: L('Grimmův konvoj', "Grimm's convoy"), icon: '🛒', color: '#ff5f4f', text: L('Grimmovi čekají na zásilku a slévárnu hlídá jen jeden muž: noční návštěva stojí polovinu, nečeká se na odklad a vyjde častěji.', 'The Grimms are waiting for a shipment and only one man guards the foundry: a night visit costs half, ignores the cooldown and succeeds more often.') },
  GUILD_INSPECTION: { name: L('Cechovní kontrola', 'Guild inspection'), icon: '⚖', color: '#ffcc4d', text: L('Cechmistři chodí po dílnách: šizení na trhu a sabotáž v dodávkách se dnes odhalí mnohem snáz. Poctivé dodávky dají +1 důvěry navíc.', 'Guildmasters walk the workshops: cheating at the market and sabotage in deliveries are far easier to catch today. Honest deliveries give +1 extra trust.') },
  MOONLESS: { name: L('Noc bez měsíce', 'A moonless night'), icon: '🌑', color: '#c08cff', text: L('Tma jako v pytli: sabotovanou šarži přejímka odhalí jen zřídka a černý trh dnes nevyvolá žádné řeči.', 'Pitch dark: inspections rarely catch a sabotaged batch and the black market sets off no rumours today.') },
  WAR_FEVER: { name: L('Válečná horečka', 'War fever'), icon: '🔥', color: '#ff8f3a', text: L('Armády panikaří: každá dnešní dodávka je o 10 % dražší.', 'The armies are in a panic: every delivery today pays 10 % more.') },
  DESERTER: { name: L('Zběhlý písař', 'A deserter scribe'), icon: '📜', color: '#6fa8d6', text: L('U brány se objevil písař s ukradenými rozkazy. Nová zpráva čeká v Audienční síni na prodej.', 'A scribe with stolen orders turned up at the gate. A new piece of intelligence waits for sale in the Audience Hall.') },
  PORT_SHIPS: { name: L('Lodě v přístavu', 'Ships in harbour'), icon: '⛵', color: '#46d690', text: L('Do přístavu dorazily lodě: všechny suroviny jsou dnes o 15 % levnější.', 'Ships came into harbour: all materials are 15 % cheaper today.') },
};

/** Odds of each character (ordinary days are twice as common). */
const MOD_WEIGHTS: [DayModId, number][] = [
  ['CALM', 2],
  ['MARKET_DAY', 1],
  ['GRIMM_CONVOY', 1],
  ['GUILD_INSPECTION', 1],
  ['MOONLESS', 1],
  ['WAR_FEVER', 1],
  ['DESERTER', 1],
  ['PORT_SHIPS', 1],
];

export type GoalKind = 'DELIVER' | 'TOWN' | 'HIT_RIVAL' | 'SAB_WINNER' | 'SELL_INTEL' | 'RESEARCH' | 'PLANT' | 'BUSY' | 'BLACK_MARKET' | 'BONDS';

export interface DailyGoal {
  kind: GoalKind;
  target: number;
  /** Counter value when the day started. */
  start: number;
  faction?: Faction;
  gold: number;
  trust?: number;
  done?: boolean;
}

export interface DailyState {
  day: number;
  mod: DayModId;
  goals: DailyGoal[];
}

export const GOAL_INFO: Record<GoalKind, { icon: string; where: string }> = {
  DELIVER: { icon: '📦', where: L('Audienční síň', 'Audience Hall') },
  TOWN: { icon: '🏘', where: L('Město', 'Town') },
  HIT_RIVAL: { icon: '🌙', where: L('Audienční síň › Grimmova slévárna', 'Audience Hall › Grimm Foundry') },
  SAB_WINNER: { icon: '☠', where: L('Manufaktura › sabotáž, pak dodat', 'Manufactory › sabotage, then deliver') },
  SELL_INTEL: { icon: '🕯', where: L('Audienční síň › Pult zpravodajství', 'Audience Hall › Intelligence desk') },
  RESEARCH: { icon: '🔬', where: L('Manufaktura › Vývoj', 'Manufactory › Research') },
  PLANT: { icon: '🗂', where: L('Audienční síň › podezření', 'Audience Hall › suspicion') },
  BUSY: { icon: '⚒', where: L('Manufaktura', 'Manufactory') },
  BLACK_MARKET: { icon: '🌑', where: L('Manufaktura › Sklad', 'Manufactory › Stock') },
  BONDS: { icon: '📜', where: L('Audienční síň › Pult zpravodajství', 'Audience Hall › Intelligence desk') },
};

// ---------------------------------------------------------------- hashing

function hash(seed: number, day: number, salt: number): number {
  let h = (seed ^ Math.imul(day + 1, 0x9e3779b1) ^ Math.imul(salt + 7, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

function roll(seed: number, day: number, salt: number): number {
  return hash(seed, day, salt) / 0x100000000;
}

// ---------------------------------------------------------------- queries

export function dayMod(s: GameState): DayModId {
  return s.daily && s.daily.day === s.day ? s.daily.mod : 'CALM';
}

export function isMod(s: GameState, m: DayModId): boolean {
  return dayMod(s) === m;
}

/** Cost of a night visit to the Grimms today. */
export function rivalSabotageCost(s: GameState): number {
  const c = isMod(s, 'GRIMM_CONVOY') ? Math.round(RIVAL.sabotageCost / 2) : RIVAL.sabotageCost;
  return mod(s, 'rivalCost') ? Math.round((c * less(s, 'rivalCost')) / 10) * 10 : c;
}

/** Days until a night visit is possible again (0 = now). */
export function rivalCooldownLeft(s: GameState): number {
  if (isMod(s, 'GRIMM_CONVOY')) return 0;
  return Math.max(0, RIVAL.sabotageCooldown - (s.day - (s.flags.rivalSabotageDay ?? -99)));
}

/** Multiplier on the chance an inspection catches a sabotaged delivery. */
export function inspectionMult(s: GameState): number {
  return isMod(s, 'GUILD_INSPECTION') ? 1.6 : isMod(s, 'MOONLESS') ? 0.35 : 1;
}

/** Which side is losing right now (by territory and the running operation). */
export function weakerSide(s: GameState): Faction {
  const own = (f: Faction) => s.nodeOwner.filter((o) => o === f).length;
  const e = own('EMPIRE');
  const a = own('ALLIANCE');
  if (e !== a) return e < a ? 'EMPIRE' : 'ALLIANCE';
  const op = s.operation;
  const attackerAhead = op.progress >= 0;
  const winner: Faction = attackerAhead ? op.attacker : op.attacker === 'EMPIRE' ? 'ALLIANCE' : 'EMPIRE';
  return winner === 'EMPIRE' ? 'ALLIANCE' : 'EMPIRE';
}

/** Is one side clearly ahead (so sabotaging it keeps the balance)? */
function clearWinner(s: GameState): Faction | null {
  const own = (f: Faction) => s.nodeOwner.filter((o) => o === f).length;
  const diff = own('EMPIRE') - own('ALLIANCE');
  if (diff >= 2) return 'EMPIRE';
  if (diff <= -2) return 'ALLIANCE';
  return null;
}

/** Current value of the counter a goal watches. */
export function goalCounter(s: GameState, g: Pick<DailyGoal, 'kind' | 'faction'>): number {
  const f = g.faction ?? 'EMPIRE';
  switch (g.kind) {
    case 'DELIVER':
      return s.flags[`units_${f}`] ?? 0;
    case 'TOWN':
      return s.flags.townPcs ?? 0;
    case 'HIT_RIVAL':
      return s.flags.rivalHits ?? 0;
    case 'SAB_WINNER':
      return s.flags[`sabunits_${f}`] ?? 0;
    case 'SELL_INTEL':
      return s.stats.intelSold;
    case 'RESEARCH':
      return s.flags.researchStarted ?? 0;
    case 'PLANT':
      return s.flags.plantsDone ?? 0;
    case 'BLACK_MARKET':
      return s.stats.blackMarketSales;
    case 'BONDS':
      return s.flags[`bondsBought_${f}`] ?? 0;
    case 'BUSY':
      return WORKSHOPS.filter((w) => workshopOpen(s, w)).every((w) => s.workshops[w].queue.length > 0 || s.day < s.workshops[w].blockedUntil) ? 1 : 0;
  }
}

export function goalProgress(s: GameState, g: DailyGoal): number {
  if (g.kind === 'BUSY') return goalCounter(s, g);
  return Math.max(0, goalCounter(s, g) - g.start);
}

export function goalText(g: DailyGoal): string {
  const f = g.faction ? FACTION_INFO[g.faction].short : '';
  switch (g.kind) {
    case 'DELIVER':
      return L(`Dodejte ${g.target} ks slabší straně (${f})`, `Deliver ${g.target} pcs to the weaker side (${f})`);
    case 'TOWN':
      return L(`Prodejte ${g.target} ks na městském trhu`, `Sell ${g.target} pcs at the town market`);
    case 'HIT_RIVAL':
      return L('Zastavte Grimmovu slévárnu noční návštěvou', 'Stop the Grimm foundry with a night visit');
    case 'SAB_WINNER':
      return L(`Dodejte ${g.target} ks se sabotáží silnější straně (${f})`, `Deliver ${g.target} sabotaged pcs to the stronger side (${f})`);
    case 'SELL_INTEL':
      return g.target > 1 ? L(`Prodejte ${g.target} zachycené zprávy`, `Sell ${g.target} intercepted messages`) : L('Prodejte zachycenou zprávu', 'Sell an intercepted message');
    case 'RESEARCH':
      return L('Rozjeďte v Rýsovně vývoj nového receptu', 'Start developing a new recipe in the drafting room');
    case 'PLANT':
      return L(`Podstrčte důkazy a srazte podezření ${f}`, `Plant evidence and bring down ${f} suspicion`);
    case 'BUSY':
      return L('Do večera ať žádná otevřená dílna nestojí', 'By evening, no open workshop stands idle');
    case 'BLACK_MARKET':
      return L(`Využijte tmu: prodejte ${g.target} šarže na černém trhu`, `Use the dark: sell ${g.target} batches on the black market`);
    case 'BONDS':
      return L(`Kupte válečné dluhopisy ${f}`, `Buy ${f} war bonds`);
  }
}

export function rewardText(g: DailyGoal): string {
  const parts: string[] = [];
  if (g.gold) parts.push(`+${g.gold} ${L('zl.', 'g')}`);
  if (g.trust && g.faction) parts.push(L(`+${g.trust} důvěry ${FACTION_INFO[g.faction].short}`, `+${g.trust} ${FACTION_INFO[g.faction].short} trust`));
  return parts.join(' · ');
}

// ---------------------------------------------------------------- day start / end

function pickMod(s: GameState): DayModId {
  if (s.day <= 2) return 'CALM';
  const total = MOD_WEIGHTS.reduce((a, [, w]) => a + w, 0);
  let r = roll(s.seed, s.day, 1) * total;
  for (const [id, w] of MOD_WEIGHTS) {
    r -= w;
    if (r < 0) return id;
  }
  return 'CALM';
}

/**
 * One challenge a day instead of three small chores: harder, but worth a real reward.
 * Delivering to the side that is losing is the most common one (the heart of the game).
 */
function makeGoals(s: GameState, mod: DayModId): DailyGoal[] {
  const weak = weakerSide(s);
  const winner = clearWinner(s);
  const pool: { g: Omit<DailyGoal, 'start'>; w: number }[] = [];
  pool.push({ g: { kind: 'DELIVER', target: 5 + Math.floor(roll(s.seed, s.day, 2) * 4), faction: weak, gold: 120 }, w: 5 });
  const townOk = pathOpen(s, 'MERCHANT') && !s.lastStand && townState(s).rep >= TOWN.closedBelow;
  if (townOk) pool.push({ g: { kind: 'TOWN', target: mod === 'MARKET_DAY' ? 10 : 6, gold: mod === 'MARKET_DAY' ? 120 : 80 }, w: mod === 'MARKET_DAY' ? 12 : 1.5 });
  if (pathOpen(s, 'SABOTEUR') && !s.lastStand && s.day >= s.rival.sabotagedUntil && (mod === 'GRIMM_CONVOY' || rivalCooldownLeft(s) === 0) && s.rival.reputation >= 15)
    pool.push({ g: { kind: 'HIT_RIVAL', target: 1, gold: 180 }, w: mod === 'GRIMM_CONVOY' ? 12 : 1 });
  if (pathOpen(s, 'SABOTEUR') && winner && s.factions[winner].suspicion < 60) pool.push({ g: { kind: 'SAB_WINNER', target: 3, faction: winner, gold: 130 }, w: mod === 'MOONLESS' ? 10 : 1.5 });
  if (pathOpen(s, 'SABOTEUR') && (s.intel.length >= 2 || mod === 'DESERTER')) pool.push({ g: { kind: 'SELL_INTEL', target: mod === 'DESERTER' ? 1 : 2, gold: 90 }, w: mod === 'DESERTER' ? 12 : 1.5 });
  const hot = (['EMPIRE', 'ALLIANCE'] as Faction[]).filter((f) => s.factions[f].suspicion >= 35).sort((a, b) => s.factions[b].suspicion - s.factions[a].suspicion)[0];
  if (hot && pathOpen(s, 'SABOTEUR')) pool.push({ g: { kind: 'PLANT', target: 1, faction: hot, gold: 90 }, w: 1.5 });
  if (WORKSHOPS.filter((w) => workshopOpen(s, w)).length >= 3) pool.push({ g: { kind: 'BUSY', target: 1, gold: 70 }, w: 1 });
  if (pathOpen(s, 'SMUGGLER') && mod === 'MOONLESS' && !s.flags.smugglerEnemy && s.stock.length) pool.push({ g: { kind: 'BLACK_MARKET', target: 2, gold: 90 }, w: 4 });
  if (pathOpen(s, 'BANKER') && s.factions[weak].trust >= 30) pool.push({ g: { kind: 'BONDS', target: 1, faction: weak, gold: 0, trust: 6 }, w: 0.8 });

  // The first days always teach the core: help the side that is losing.
  if (s.day <= 2) pool.splice(1);
  const total = pool.reduce((a, p) => a + p.w, 0);
  let r = roll(s.seed, s.day, 10) * total;
  let idx = 0;
  for (; idx < pool.length - 1; idx++) {
    r -= pool[idx].w;
    if (r < 0) break;
  }
  const g = pool[idx].g;
  return [{ ...g, start: g.kind === 'BUSY' ? 0 : goalCounter(s, g) }];
}

/** Morning: pick today's character, apply its morning effects and set the goals. Mutates. Returns a chronicle line. */
export function mutDailyStart(s: GameState): string | null {
  const mod = pickMod(s);
  if (mod === 'MARKET_DAY' && !s.lastStand) {
    const t = { ...townState(s) };
    t.demand = Math.max(t.demand, TOWN.maxDemand) + 6;
    s.town = t;
  }
  if (mod === 'PORT_SHIPS') for (const r of RESOURCES) s.prices[r] = Math.max(1, Math.round(s.prices[r] * 0.85));
  if (mod === 'DESERTER') {
    // The scribe's papers are about the side that is winning (or whoever attacks).
    const about = clearWinner(s) ?? s.operation.attacker;
    const items: ItemId[] = ['heavy_plate', 'siege_ram', 'pontoons', 'trebuchet', 'cipher_wheels'];
    const item = items[hash(s.seed, s.day, 3) % items.length];
    // Use a hash-seeded generator so this never shifts the game's RNG.
    const saved = s.rng;
    s.rng = hash(s.seed, s.day, 4) || 1;
    const shard = mutCreateIntel(s, about, item);
    // A scribe's copy is worth less than a real intercept.
    if (shard) shard.value = Math.round(shard.value * 0.45 / 10) * 10;
    s.rng = saved;
  }
  s.daily = { day: s.day, mod, goals: makeGoals(s, mod) };
  if (mod === 'CALM') return null;
  return `${DAY_MODS[mod].icon} ${DAY_MODS[mod].name}: ${DAY_MODS[mod].text}`;
}

/** Evening: pay out finished goals. Mutates. Returns chronicle lines. */
export function mutDailyResolve(s: GameState): string[] {
  const d = s.daily;
  if (!d || d.day !== s.day) return [];
  const out: string[] = [];
  for (const g of d.goals) {
    if (g.done || goalProgress(s, g) < g.target) continue;
    g.done = true;
    if (g.gold) {
      s.gold += g.gold;
      s.todayLedger.income += g.gold;
      s.todayLedger.items.push({ label: L(`Úkol dne: ${goalText(g)}`, `Daily goal: ${goalText(g)}`), amount: g.gold });
    }
    if (g.trust && g.faction) s.factions[g.faction].trust = Math.min(100, s.factions[g.faction].trust + g.trust);
    out.push(L(`✓ Úkol dne splněn: ${goalText(g)} (${rewardText(g)}).`, `✓ Daily goal done: ${goalText(g)} (${rewardText(g)}).`));
  }
  return out;
}

/** Item names for the deserter's papers, for UI hints. */
export function modItemHint(id: ItemId): string {
  return CATALOG[id].short;
}
