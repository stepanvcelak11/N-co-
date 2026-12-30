// Balance of Iron — main simulation. All exported actions are pure: (state, args) → new state.
import { deedCount, endingsFor, heroOf, mutOperationDeed, mutRecordWorth, mutTrackBattle, totalSiteLevels } from './legacy';
import { less, mod, mutChooseFocus, mutChooseSide, mutProgressSkill, mutStartSkill, newSkills, normalizeSkills, pathOpen, requirePath, type PathId, type SkillId } from './skills';
import { gmods, incomeMult } from './mods';
import { mutMaybeReplaceGeneral, mutRollVariety, mutSettleSecret, mutTwistDay } from './variety';
import {
  CATALOG,
  QUALITY_INFO,
  RESOURCE_INFO,
  SABOTAGE_INFO,
  WORKSHOP_CAPACITY,
  WORKSHOP_INFO,
  lotName,
  scaledMaterials,
} from './catalog';
import {
  BATTLE,
  CAPITAL,
  FACTION_INFO,
  nodes,
  createOperation,
  currentStage,
  enemyOf,
  mutAdvanceOperation,
  mutResolveBattleDay,
  rollWeather,
  shiftEdge,
} from './campaign';
import { ECONOMY, PLEA, mutGenerateContracts, mutUpdatePrices } from './economy';
import {
  mutCheckDesertion,
  mutCheckExposure,
  mutCreateIntel,
  mutHireForger,
  mutMasterFriction,
  mutPlantEvidence,
  mutResolveLastStand,
  mutSellIntel,
} from './espionage';
import { getEvent, rollEvent } from './events';
import { mutApplyScenario } from './scenarios';
import { mutSellToTown, mutTownDay } from './town';
import { isMod, mutDailyResolve, mutDailyStart } from './daily';
import { DIFFICULTY, diff } from './difficulty';
import { INSPECTION, RIVAL, initialRival, inspectorName, mutBlackMarketSell, mutBribeRival, mutRivalDay, mutSabotageRival, rivalTrustDrain, rollInspection } from './rival';
import { chance, randRange } from './rng';
import { warTension } from './advisor';
import { mutPayPrivilege } from './privilege';
import { SITES, SITE_MAX, mutSitesProduce, siteCost, siteLevel, siteOutput, sitesUpkeep } from './sites';
import type {
  ActionResult,
  ChronicleEntry,
  DifficultyId,
  HaggleTier,
  EndingId,
  Faction,
  FactionState,
  GameState,
  ItemId,
  Labourer,
  Lot,
  Quality,
  Resource,
  Sabotage,
  StartPackId,
  WorkshopId,
} from './types';
import { RESOURCES, WORKSHOPS } from './types';
import { LABOURER_WAGE, STARTING_TECH, TECH_BY_ITEM, isKnown, workshopOpen, mutLabourerShop, newLabourer, researchCost, researchDays, techState } from './tech';
import { L, days as dayWord, num } from '../i18n';

export const SAVE_VERSION = 2;

export const VICTORY = {
  tycoonNetWorth: 15000,
  peaceTreasury: 300,
  peaceNode: 3,
  shadowTrust: 90,
  shadowBonds: 9000,
};

/** Endless war (to day 100): the magnate and shadow goals are higher. */
export function victoryFor(s: Pick<GameState, 'endless'>): typeof VICTORY {
  return s.endless ? { ...VICTORY, tycoonNetWorth: 45000, shadowBonds: 18000 } : VICTORY;
}

// ---------------------------------------------------------------- helpers

function clone(s: GameState): GameState {
  return structuredClone(s);
}

function chron(s: GameState, kind: ChronicleEntry['kind'], text: string, tone: ChronicleEntry['tone'] = 'neutral') {
  s.chronicle.push({ day: s.day, kind, text, tone });
  if (s.chronicle.length > 400) s.chronicle.splice(0, s.chronicle.length - 400);
}

function fail(state: GameState, message: string): ActionResult {
  return { state, ok: false, message };
}

function act(state: GameState, fn: (d: GameState) => string): ActionResult {
  if (state.ending) return fail(state, L('Hra skončila.', "The game is over."));
  const d = clone(state);
  try {
    const message = fn(d);
    d.stats.peakGold = Math.max(d.stats.peakGold, d.gold);
    return { state: d, ok: true, message };
  } catch (e) {
    return fail(state, e instanceof Error ? e.message : String(e));
  }
}

function newLedger(day: number) {
  return { day, income: 0, expenses: 0, items: [] as { label: string; amount: number }[] };
}

function makeFaction(id: Faction): FactionState {
  return {
    id,
    trust: 50,
    suspicion: 0,
    treasury: ECONOMY.treasuryStart,
    troops: 100,
    morale: 72,
    intelBonusDays: 0,
    exposedUntil: -1,
    bondsHeld: 0,
    defaulted: false,
    recentFailures: 0,
    lastMood: 'COLD',
  };
}

// ---------------------------------------------------------------- init

export const TRIAL_DAYS = 15;
/** A normal war: survive this many days to win. */
export const WAR_DAYS = 25;
/** Endless war: after a won war you may play on until this day. */
export const ENDLESS_DAYS = 100;
/** Surviving the war wins only with a net worth at least this many times the starting gold. */
export const SURVIVE_GAIN = 1.2;

export function createInitialState(seed = Date.now() % 2147483647, difficulty: DifficultyId = 'MASTER', opts: { tutorial?: boolean; allTech?: boolean; variety?: boolean; pack?: StartPackId; paths?: boolean } = {}): GameState {
  if (opts.tutorial) difficulty = 'APPRENTICE';
  const startGold = DIFFICULTY[difficulty].startGold;
  const s: GameState = {
    version: SAVE_VERSION,
    seed,
    rng: seed | 0,
    day: 1,
    maxDays: opts.tutorial ? TRIAL_DAYS : WAR_DAYS,
    tutorial: opts.tutorial || undefined,
    gold: startGold,
    materials: { iron: 14, coal: 8, wood: 12, sulfur: 6, leather: 8 },
    prices: { iron: 20, coal: 15, wood: 12, sulfur: 25, leather: 18 },
    priceHistory: { iron: [], coal: [], wood: [], sulfur: [], leather: [] },
    workshops: {
      FORGE: { id: 'FORGE', level: 1, masterId: null, queue: [], blockedUntil: 0 },
      CARPENTRY: { id: 'CARPENTRY', level: 1, masterId: null, queue: [], blockedUntil: 0 },
      ALCHEMY: { id: 'ALCHEMY', level: 1, masterId: null, queue: [], blockedUntil: 0 },
      LOGISTICS: { id: 'LOGISTICS', level: 1, masterId: null, queue: [], blockedUntil: 0 },
    },
    masters: [],
    masterPool: [],
    stock: [],
    contracts: [],
    intel: [],
    factions: { EMPIRE: makeFaction('EMPIRE'), ALLIANCE: makeFaction('ALLIANCE') },
    arsenal: [],
    nodeOwner: ['EMPIRE', 'EMPIRE', 'EMPIRE', null, 'ALLIANCE', 'ALLIANCE', 'ALLIANCE'],
    operation: createOperation(3, 'EMPIRE', 1, 1),
    weather: 'CLEAR',
    weatherForecast: 'CLEAR',
    reports: [],
    chronicle: [],
    ledger: [],
    todayLedger: newLedger(1),
    pendingEventId: null,
    eventHistory: {},
    pendingEffects: [],
    flags: {},
    nextId: 1,
    ending: null,
    endingText: null,
    lastStand: null,
    guards: 0,
    marketBlockedUntil: 0,
    difficulty,
    rival: initialRival(),
    tech: opts.allTech ? undefined : { known: [...STARTING_TECH], researching: null },
    labourer: newLabourer(),
    balanceLog: [],
    stats: { sabotagedDelivered: 0, batchesDelivered: 0, brittleShattered: 0, intelSold: 0, peakGold: startGold, capturedNodes: 0, confiscated: 0, blackMarketSales: 0 },
  };
  // Initiative of the first offensive is random
  s.operation.attacker = chance(s, 0.5) ? 'EMPIRE' : 'ALLIANCE';
  s.weatherForecast = rollWeather(s, 2, s.weather);
  // Masters were retired: the play style now comes from the skill tree.
  s.skills = opts.paths && !opts.tutorial ? newSkills(true) : normalizeSkills(null);
  for (const r of RESOURCES) {
    // seed a little price history so sparklines aren't empty
    for (let i = 0; i < 6; i++) s.priceHistory[r].push(Math.round(RESOURCE_INFO[r].basePrice * randRange(s, 0.92, 1.1)));
  }
  const varietyLines = opts.variety && !opts.tutorial ? mutRollVariety(s, startGold, opts.pack) : [];
  mutUpdatePrices(s);
  const created = mutGenerateContracts(s);
  harvestIntel(s, created.map((c) => ({ f: c.faction, item: c.itemId })));
  const sc = mutApplyScenario(s);
  chron(s, 'WAR', L(`Válka vstupuje do 3. roku. ${sc.title}: ${FACTION_INFO[sc.favored].name} má převahu a chystá útok na ${nodes(s)[s.operation.nodeId].name}.`, `The war enters its third year. ${sc.title}: ${FACTION_INFO[sc.favored].name} has the upper hand and is preparing to attack ${nodes(s)[s.operation.nodeId].name}.`), 'warn');
  chron(s, 'WORKSHOP', L('Zdědili jste manufakturu U Kovadliny v Železném Brodě. Mistr Hanuš drží kovárnu.', "You have inherited the Anvil manufactory in Ironford. Master Hanuš runs the forge."), 'neutral');
  for (const l of varietyLines) chron(s, 'WAR', l, 'neutral');
  mutDailyStart(s);
  s.legacy = { deeds: [], worth: [Math.round(netWorth(s))] };
  return s;
}

function harvestIntel(s: GameState, orders: { f: Faction; item: ItemId }[]) {
  for (const o of orders) {
    if (!CATALOG[o.item].strategic) continue;
    const shard = mutCreateIntel(s, o.f, o.item);
    if (shard) chron(s, 'INTRIGUE', L(`Zpravodajský střípek: ${shard.text}`, `Intelligence fragment: ${shard.text}`), 'neutral');
  }
}

// ---------------------------------------------------------------- derived values

/** Days one batch takes, skills included. */
export function prodDays(s: GameState, itemId: ItemId): number {
  const d = CATALOG[itemId].productionDays;
  return Math.max(1, d - mod(s, 'fastDays'));
}

/** Morning perks of the skill tree. Mutates; returns chronicle lines. */
function mutSkillMorning(s: GameState): string[] {
  const out: string[] = [];
  const rate = mod(s, 'interest');
  if (rate > 0 && s.gold > 0) {
    const i = Math.min(mod(s, 'interestCap'), Math.round(s.gold * rate));
    if (i > 0) {
      s.gold += i;
      s.todayLedger.income += i;
      s.todayLedger.items.push({ label: L('Spořitelna: úrok', 'Savings bank: interest'), amount: i });
      out.push(L(`Spořitelna připsala úrok ${i} zl.`, `The savings bank credited ${i} g interest.`));
    }
  }
  const sm = mod(s, 'smuggle');
  if (sm > 0) {
    const r = [...RESOURCES].sort((a, b) => s.prices[b] - s.prices[a])[0];
    s.materials[r] += sm;
    out.push(L(`Pašeráci v noci přivezli ${RESOURCE_INFO[r].name.toLowerCase()} ×${sm}.`, `Smugglers brought ${RESOURCE_INFO[r].name.toLowerCase()} ×${sm} overnight.`));
  }
  return out;
}

export function capacityOf(s: GameState, ws: WorkshopId): number {
  return WORKSHOP_CAPACITY[s.workshops[ws].level] + mod(s, 'batch');
}

/** Orders a workshop can hold in its queue. */
export function queueMax(s: GameState): number {
  return 3 + mod(s, 'queue');
}

/** Workshop expansion price, skills included. */
export function upgradeCostOf(s: GameState, ws: WorkshopId): number {
  const c = WORKSHOP_INFO[ws].upgradeCost[s.workshops[ws].level] ?? 0;
  return mod(s, 'upgradeCost') ? Math.round((c * less(s, 'upgradeCost')) / 10) * 10 : c;
}

export function masterOf(s: GameState, ws: WorkshopId) {
  const id = s.workshops[ws].masterId;
  return id ? s.masters.find((m) => m.id === id) : undefined;
}

export function bondValue(s: GameState): number {
  return (['EMPIRE', 'ALLIANCE'] as Faction[]).reduce((sum, f) => {
    const fs = s.factions[f];
    return sum + fs.bondsHeld * (fs.defaulted && !mod(s, 'insure') ? 0.5 : 1);
  }, 0);
}

export function stockValue(s: GameState): number {
  return s.stock.reduce((sum, l) => sum + CATALOG[l.itemId].baseSellPrice * QUALITY_INFO[l.quality].priceMult * l.qty * 0.6, 0);
}

export function materialsValue(s: GameState): number {
  return RESOURCES.reduce((sum, r) => sum + s.materials[r] * s.prices[r] * ECONOMY.sellBackRatio, 0);
}

export function netWorth(s: GameState): number {
  return Math.round(s.gold + bondValue(s) + stockValue(s) + materialsValue(s));
}

export function totalBonds(s: GameState): number {
  return s.factions.EMPIRE.bondsHeld + s.factions.ALLIANCE.bondsHeld;
}

export function dailyWages(s: GameState): number {
  return Math.round(((s.masters.reduce((a, m) => a + m.dailyWage, 0) + ECONOMY.crewWage) * diff(s).wageMult * (1 + (s.flags.wageBump ?? 0)) + ECONOMY.workshopRent) * less(s, 'wages', 0.5)) + s.guards * ECONOMY.guardWage + (s.labourer?.hired ? LABOURER_WAGE : 0) + sitesUpkeep(s);
}

export function factionIncome(s: GameState, f: Faction): number {
  return Math.round((ECONOMY.treasuryBaseIncome + nodes(s).reduce((sum, n) => sum + (s.nodeOwner[n.id] === f ? n.income : 0), 0)) * incomeMult(s, f));
}

export function factionUpkeep(s: GameState, f: Faction): number {
  const fs = s.factions[f];
  return Math.round(ECONOMY.upkeepBase + fs.troops * ECONOMY.upkeepPerTroop + s.day * ECONOMY.upkeepPerDay);
}

export function isExposed(s: GameState, f: Faction): boolean {
  return s.factions[f].exposedUntil >= s.day;
}

// ---------------------------------------------------------------- market actions

export function buyMaterial(state: GameState, res: Resource, qty: number): ActionResult {
  return act(state, (d) => {
    if (qty <= 0) throw new Error(L('Neplatné množství.', "Invalid quantity."));
    const cost = d.prices[res] * qty;
    if (d.gold < cost) throw new Error(L(`Nedostatek zlata (${cost} zl.).`, `Not enough gold (${cost} g).`));
    d.gold -= cost;
    d.materials[res] += qty;
    d.todayLedger.expenses += cost;
    d.todayLedger.items.push({ label: L(`Nákup: ${RESOURCE_INFO[res].name} ×${qty}`, `Purchase: ${RESOURCE_INFO[res].name} ×${qty}`), amount: -cost });
    d.flags[`pressure_${res}`] = (d.flags[`pressure_${res}`] ?? 0) + Math.max(0, qty - 4);
    return L(`Nakoupeno ${qty}× ${RESOURCE_INFO[res].name} za ${cost} zl.`, `Bought ${qty}× ${RESOURCE_INFO[res].name} for ${cost} g.`);
  });
}

export function sellMaterial(state: GameState, res: Resource, qty: number): ActionResult {
  return act(state, (d) => {
    if (qty <= 0 || d.materials[res] < qty) throw new Error(L('Nemáte tolik suroviny.', "You don't have that much material."));
    const gain = Math.floor(d.prices[res] * ECONOMY.sellBackRatio * (1 + mod(d, 'sellBack')) * qty);
    d.gold += gain;
    d.materials[res] -= qty;
    d.todayLedger.income += gain;
    d.todayLedger.items.push({ label: L(`Prodej: ${RESOURCE_INFO[res].name} ×${qty}`, `Sale: ${RESOURCE_INFO[res].name} ×${qty}`), amount: gain });
    return L(`Prodáno ${qty}× ${RESOURCE_INFO[res].name} za ${gain} zl.`, `Sold ${qty}× ${RESOURCE_INFO[res].name} for ${gain} g.`);
  });
}

// ---------------------------------------------------------------- research & labourer

export function startResearch(state: GameState, itemId: ItemId): ActionResult {
  return act(state, (d) => {
    if (!d.tech) throw new Error(L('Všechny recepty už znáte.', "You already know every recipe."));
    const st = techState(d, itemId);
    if (st === 'known') throw new Error(L('Tento recept už znáte.', "You already know this recipe."));
    if (st === 'banned') throw new Error(L('Tento recept v téhle válce nikdo neprodá.', 'Nobody sells this recipe in this war.'));
    if (d.tech.researching) throw new Error(L(`Rýsovna už pracuje na: ${CATALOG[d.tech.researching.item].name}.`, `The drafting room is already working on: ${CATALOG[d.tech.researching.item].name}.`));
    if (TECH_BY_ITEM[itemId].tier >= 2) requirePath(d, 'INVENTOR');
    if (st === 'locked') {
      const miss = TECH_BY_ITEM[itemId].requires.filter((r) => !isKnown(d, r)).map((r) => CATALOG[r].short);
      throw new Error(L(`Nejprve vyviňte: ${miss.join(', ')}.`, `First develop: ${miss.join(', ')}.`));
    }
    const cost = researchCost(d, itemId);
    if (d.gold < cost) throw new Error(L(`Vývoj stojí ${cost} zl.`, `Research costs ${cost} g.`));
    const days = researchDays(d, itemId);
    d.gold -= cost;
    d.todayLedger.expenses += cost;
    d.todayLedger.items.push({ label: L(`Vývoj: ${CATALOG[itemId].short}`, `Research: ${CATALOG[itemId].short}`), amount: -cost });
    d.tech.researching = { item: itemId, daysLeft: days, daysTotal: days, boosted: !!d.workshops[CATALOG[itemId].workshop].masterId };
    d.flags.researchStarted = (d.flags.researchStarted ?? 0) + 1;
    return L(`Rýsovna začíná vyvíjet: ${CATALOG[itemId].name} (${days} ${days === 1 ? 'den' : days < 5 ? 'dny' : 'dní'}).`, `The drafting room starts developing: ${CATALOG[itemId].name} (${dayWord(days)}).`);
  });
}

function progressResearch(s: GameState) {
  const r = s.tech?.researching;
  if (!r) return;
  r.daysLeft -= 1;
  if (r.daysLeft > 0) return;
  s.tech!.known.push(r.item);
  s.tech!.researching = null;
  const ws = CATALOG[r.item].workshop;
  const first = s.tech!.known.filter((id) => CATALOG[id].workshop === ws).length === 1;
  chron(s, 'WORKSHOP', L(`Rýsovna dokončila vývoj: ${CATALOG[r.item].name}.`, `The drafting room finished: ${CATALOG[r.item].name}.`) + (first ? L(` Otevírá se ${WORKSHOP_INFO[ws].name}!`, ` The ${WORKSHOP_INFO[ws].name} opens!`) : ''), 'good');
}

export function startSkill(state: GameState, id: SkillId): ActionResult {
  return act(state, (d) => mutStartSkill(d, id));
}

export function chooseSide(state: GameState, p: PathId): ActionResult {
  return act(state, (d) => {
    const msg = mutChooseSide(d, p);
    chron(d, 'WORKSHOP', msg, 'good');
    return msg;
  });
}

export function chooseFocus(state: GameState, p: PathId): ActionResult {
  return act(state, (d) => {
    const msg = mutChooseFocus(d, p);
    chron(d, 'WORKSHOP', msg, 'good');
    return msg;
  });
}

export function buildSite(state: GameState, res: Resource): ActionResult {
  return act(state, (d) => {
    requirePath(d, 'INDUSTRY');
    const lvl = siteLevel(d, res);
    if (lvl >= SITE_MAX) throw new Error(L(`${SITES[res].name} je na maximu.`, `${SITES[res].name} is at its maximum.`));
    const cost = siteCost(d, res, lvl);
    if (d.gold < cost) throw new Error(L(`Stavba stojí ${cost} zl.`, `Construction costs ${cost} g.`));
    d.gold -= cost;
    d.todayLedger.expenses += cost;
    d.todayLedger.items.push({ label: L(`Rozšíření: ${SITES[res].name}`, `Expansion: ${SITES[res].name}`), amount: -cost });
    d.sites = { ...(d.sites ?? {}), [res]: lvl + 1 };
    const out = siteOutput(d, res, lvl + 1);
    return lvl === 0
      ? L(`${SITES[res].name} postaven. Každé ráno +${out} ${RESOURCE_INFO[res].name.toLowerCase()} (údržba ${SITES[res].upkeep} zl./den).`, `${SITES[res].name} built. Every morning +${out} ${RESOURCE_INFO[res].name.toLowerCase()} (upkeep ${SITES[res].upkeep} g/day).`)
      : L(`${SITES[res].name} rozšířen na úroveň ${lvl + 1}: +${out}/den.`, `${SITES[res].name} expanded to level ${lvl + 1}: +${out}/day.`);
  });
}

export const GUARD_HIRE = 90;

export function hireGuard(state: GameState): ActionResult {
  return act(state, (d) => {
    if (d.guards >= 6) throw new Error(L('Víc stráží se do dílny nevejde (max 6).', "No more guards fit in the workshop (max 6)."));
    if (d.gold < GUARD_HIRE) throw new Error(L(`Závdavek strážného je ${GUARD_HIRE} zl.`, `A guard's advance is ${GUARD_HIRE} g.`));
    d.gold -= GUARD_HIRE;
    d.todayLedger.expenses += GUARD_HIRE;
    d.todayLedger.items.push({ label: L('Žoldnéř — závdavek', "Mercenary — advance"), amount: -GUARD_HIRE });
    d.guards += 1;
    return L(`Strážný najat (${ECONOMY.guardWage} zl./den). Stráží teď ${d.guards}.`, `Guard hired (${ECONOMY.guardWage} g/day). Guards now: ${d.guards}.`);
  });
}

export function dismissGuard(state: GameState): ActionResult {
  return act(state, (d) => {
    if (d.guards <= 0) throw new Error(L('Žádnou stráž nemáte.', "You have no guards."));
    d.guards -= 1;
    return L(`Strážný propuštěn. Stráží zbývá ${d.guards}.`, `Guard dismissed. Guards left: ${d.guards}.`);
  });
}

export function hireLabourer(state: GameState): ActionResult {
  return act(state, (d) => {
    d.labourer = d.labourer ?? newLabourer();
    if (d.labourer.hired) throw new Error(L('Nádeníka už máte.', "You already have a labourer."));
    d.labourer.hired = true;
    return L(`Nádeník Vojta nastoupil (${LABOURER_WAGE} zl./den). Každé ráno doplní suroviny podle vašeho seznamu.`, `Vojta the labourer has started (${LABOURER_WAGE} g/day). Every morning he restocks materials from your list.`);
  });
}

export function dismissLabourer(state: GameState): ActionResult {
  return act(state, (d) => {
    if (!d.labourer?.hired) throw new Error(L('Žádného nádeníka nemáte.', "You have no labourer."));
    d.labourer.hired = false;
    return L('Nádeník propuštěn. Suroviny si zase nakupujete sami.', "Labourer dismissed. You buy materials yourself again.");
  });
}

export function configureLabourer(state: GameState, patch: Partial<Pick<Labourer, 'reserve' | 'cheapOnly'>> & { targets?: Partial<Labourer['targets']> }): ActionResult {
  return act(state, (d) => {
    d.labourer = d.labourer ?? newLabourer();
    if (patch.targets) d.labourer.targets = { ...d.labourer.targets, ...patch.targets };
    if (patch.reserve !== undefined) d.labourer.reserve = Math.max(0, Math.round(patch.reserve));
    if (patch.cheapOnly !== undefined) d.labourer.cheapOnly = patch.cheapOnly;
    for (const r of RESOURCES) d.labourer.targets[r] = Math.max(0, Math.min(99, Math.round(d.labourer.targets[r] ?? 0)));
    return '';
  });
}

// ---------------------------------------------------------------- production

export interface ProductionRequest {
  workshop: WorkshopId;
  itemId: ItemId;
  quality: Quality;
  sabotage: Sabotage;
  qty: number;
  intendedFor: Faction | null;
}

export function enqueueProduction(state: GameState, req: ProductionRequest): ActionResult {
  return act(state, (d) => {
    const def = CATALOG[req.itemId];
    if (def.workshop !== req.workshop) throw new Error(L('Tento výrobek patří do jiné dílny.', "This product belongs to a different workshop."));
    if (!isKnown(d, req.itemId)) throw new Error(L(`${def.name}: recept zatím neznáte — vyviňte ho v Rýsovně.`, `${def.name}: you don't know the recipe yet — develop it in the drafting room.`));
    const cap = capacityOf(d, req.workshop);
    if (req.qty < 1 || req.qty > cap) throw new Error(L(`Dílna zvládne ${cap} ks na zakázku.`, `The workshop can handle ${cap} pcs per order.`));
    const qmax = queueMax(d);
    if (d.workshops[req.workshop].queue.length >= qmax) throw new Error(L(`Fronta dílny je plná (max. ${qmax} zakázky).`, `The workshop queue is full (max. ${qmax} orders).`));
    if (req.sabotage !== 'NONE') requirePath(d, 'SABOTEUR');
    if (req.sabotage !== 'NONE' && !req.intendedFor) throw new Error(L('U sabotáže určete, pro koho je šarže určena.', "For sabotage, choose who the batch is for."));
    const mats = scaledMaterials(req.itemId, req.quality, req.sabotage, req.qty, d);
    for (const [r, n] of Object.entries(mats) as [Resource, number][]) {
      if (d.materials[r] < n) throw new Error(L(`Chybí ${RESOURCE_INFO[r].name}: potřeba ${n}, máte ${d.materials[r]}.`, `Missing ${RESOURCE_INFO[r].name}: need ${n}, you have ${d.materials[r]}.`));
    }
    for (const [r, n] of Object.entries(mats) as [Resource, number][]) d.materials[r] -= n;
    const master = masterOf(d, req.workshop);
    let days = prodDays(d, req.itemId);
    let shortened = false;
    const quick = Math.min(0.6, mod(d, 'quick') + (master ? master.speedBonus : 0));
    if (quick && days > 1 && chance(d, quick)) {
      days -= 1;
      shortened = true;
    }
    const order = {
      id: d.nextId++,
      itemId: req.itemId,
      quality: req.quality,
      sabotage: req.sabotage,
      qty: req.qty,
      daysTotal: days,
      daysRemaining: days,
      intendedFor: req.intendedFor,
    };
    d.workshops[req.workshop].queue.push(order);
    const friction = mutMasterFriction(d, master, order);
    let msg = L(`Zadáno: ${lotName(req.itemId, req.quality)} ×${req.qty} (${days} ${days === 1 ? 'den' : 'dny'}).`, `Ordered: ${lotName(req.itemId, req.quality)} ×${req.qty} (${dayWord(days)}).`);
    if (shortened) msg += master && !mod(d, 'quick') ? L(` ${master.name} slibuje práci o den dřív.`, ` ${master.name} promises the work a day early.`) : L(' Rychlé ruce: o den dřív.', ' Quick hands: a day early.');
    if (friction) msg += ` ${friction}`;
    if (req.sabotage !== 'NONE') chron(d, 'WORKSHOP', L(`Tajná zakázka: ${lotName(req.itemId, req.quality)} se skrytou vadou (${SABOTAGE_INFO[req.sabotage].name}).`, `Secret order: ${lotName(req.itemId, req.quality)} with a hidden flaw (${SABOTAGE_INFO[req.sabotage].name}).`), 'warn');
    return msg;
  });
}

/** How long a batch run would take in a workshop, counting what is already queued. */
export function productionPlan(s: GameState, ws: WorkshopId, itemId: ItemId, qty: number) {
  const cap = capacityOf(s, ws);
  const w = s.workshops[ws];
  const batches = Math.max(1, Math.ceil(qty / cap));
  const freeSlots = Math.max(0, queueMax(s) - w.queue.length);
  const busy = w.queue.reduce((a, o) => a + o.daysRemaining, 0) + Math.max(0, w.blockedUntil - s.day);
  const finishDay = s.day + busy + batches * prodDays(s, itemId);
  return { cap, batches, freeSlots, busy, finishDay, fits: batches <= freeSlots, maxQty: cap * freeSlots };
}

/** Splits a larger order into batches of the workshop's capacity (each takes a queue slot). */
export function enqueueBatches(state: GameState, req: ProductionRequest): ActionResult {
  const cap = capacityOf(state, req.workshop);
  if (req.qty <= cap) return enqueueProduction(state, req);
  const plan = productionPlan(state, req.workshop, req.itemId, req.qty);
  if (!plan.fits) return fail(state, L(`Na ${req.qty} ks potřebujete ${plan.batches} dávky po ${cap} ks, ale ve frontě jsou volná místa jen ${plan.freeSlots}.`, `For ${req.qty} pcs you need ${plan.batches} batches of ${cap} pcs, but the queue has only ${plan.freeSlots} free slots.`));
  const mats = scaledMaterials(req.itemId, req.quality, req.sabotage, req.qty, state);
  for (const [r, n] of Object.entries(mats) as [Resource, number][]) {
    if (state.materials[r] < n) return fail(state, L(`Chybí ${RESOURCE_INFO[r].name}: potřeba ${n}, máte ${state.materials[r]}.`, `Missing ${RESOURCE_INFO[r].name}: need ${n}, you have ${state.materials[r]}.`));
  }
  let cur = state;
  let left = req.qty;
  while (left > 0) {
    const q = Math.min(cap, left);
    const r = enqueueProduction(cur, { ...req, qty: q });
    if (!r.ok) return fail(state, r.message);
    cur = r.state;
    left -= q;
  }
  const days = plan.batches * prodDays(state, req.itemId);
  return { state: cur, ok: true, message: L(`Zadáno ${req.qty}× ${CATALOG[req.itemId].short} ve ${plan.batches} dávkách — poslední hotová za ${plan.busy + days} ${plan.busy + days === 1 ? 'den' : plan.busy + days < 5 ? 'dny' : 'dní'}.`, `Ordered ${req.qty}× ${CATALOG[req.itemId].short} in ${plan.batches} batches — the last one ready in ${dayWord(plan.busy + days)}.`) };
}

export function cancelOrder(state: GameState, ws: WorkshopId, orderId: number): ActionResult {
  return act(state, (d) => {
    const q = d.workshops[ws].queue;
    const idx = q.findIndex((o) => o.id === orderId);
    if (idx < 0) throw new Error(L('Zakázka nenalezena.', "Order not found."));
    const o = q[idx];
    const started = idx === 0 && o.daysRemaining < o.daysTotal;
    const mats = scaledMaterials(o.itemId, o.quality, o.sabotage, o.qty, d);
    const refund = started ? 0.5 : 1;
    for (const [r, n] of Object.entries(mats) as [Resource, number][]) d.materials[r] += Math.floor(n * refund);
    q.splice(idx, 1);
    return started ? L('Zakázka zrušena, polovina surovin zachráněna.', "Order cancelled, half the materials saved.") : L('Zakázka zrušena, suroviny vráceny.', "Order cancelled, materials returned.");
  });
}

export function upgradeWorkshop(state: GameState, ws: WorkshopId): ActionResult {
  return act(state, (d) => {
    const w = d.workshops[ws];
    if (w.level >= 3) throw new Error(L('Dílna je na maximu.', "The workshop is at its maximum."));
    const cost = upgradeCostOf(d, ws);
    if (d.gold < cost) throw new Error(L(`Rozšíření stojí ${cost} zl.`, `The expansion costs ${cost} g.`));
    d.gold -= cost;
    d.todayLedger.expenses += cost;
    d.todayLedger.items.push({ label: L(`Rozšíření: ${WORKSHOP_INFO[ws].name}`, `Expansion: ${WORKSHOP_INFO[ws].name}`), amount: -cost });
    w.level += 1;
    chron(d, 'WORKSHOP', L(`${WORKSHOP_INFO[ws].name} rozšířena na úroveň ${w.level} (${WORKSHOP_CAPACITY[w.level]} ks na zakázku).`, `${WORKSHOP_INFO[ws].name} expanded to level ${w.level} (${WORKSHOP_CAPACITY[w.level]} pcs per order).`), 'good');
    return L(`${WORKSHOP_INFO[ws].name}: kapacita ${WORKSHOP_CAPACITY[w.level]} ks.`, `${WORKSHOP_INFO[ws].name}: capacity ${WORKSHOP_CAPACITY[w.level]} pcs.`);
  });
}

// ---------------------------------------------------------------- masters

export function hireMaster(state: GameState, masterId: string): ActionResult {
  return act(state, (d) => {
    const m = d.masterPool.find((x) => x.id === masterId);
    if (!m) throw new Error(L('Kandidát nenalezen.', "Candidate not found."));
    const w = d.workshops[m.specialty];
    if (w.masterId) throw new Error(L(`${WORKSHOP_INFO[m.specialty].name} už mistra má.`, `${WORKSHOP_INFO[m.specialty].name} already has a master.`));
    const researchingHere = d.tech?.researching && CATALOG[d.tech.researching.item].workshop === m.specialty;
    if (!workshopOpen(d, m.specialty) && !researchingHere)
      throw new Error(L(`${WORKSHOP_INFO[m.specialty].name} je zavřená. Nejdřív v Rýsovně vyviňte její první recept (mistr pak vývoj zkrátí o den).`, `${WORKSHOP_INFO[m.specialty].name} is closed. First develop its first recipe in the drafting room (a master then shortens research by a day).`));
    const fee = m.dailyWage * 3;
    if (d.gold < fee) throw new Error(L(`Nástupné je ${fee} zl.`, `The signing fee is ${fee} g.`));
    d.gold -= fee;
    d.todayLedger.expenses += fee;
    d.todayLedger.items.push({ label: L(`Nástupné: ${m.name}`, `Signing fee: ${m.name}`), amount: -fee });
    d.masterPool = d.masterPool.filter((x) => x.id !== masterId);
    d.masters.push(m);
    w.masterId = m.id;
    const rs = d.tech?.researching;
    if (rs && CATALOG[rs.item].workshop === m.specialty && !rs.boosted && rs.daysLeft > 1) {
      rs.daysLeft -= 1;
      rs.boosted = true;
    }
    chron(d, 'WORKSHOP', L(`${m.name} ${m.female ? 'nastoupila' : 'nastoupil'} do dílny ${WORKSHOP_INFO[m.specialty].name}.`, `${m.name} has joined the ${WORKSHOP_INFO[m.specialty].name} workshop.`), 'good');
    return L(`${m.name} ${m.female ? 'přijata' : 'přijat'}. Nástupné ${fee} zl.`, `${m.name} hired. Signing fee ${fee} g.`);
  });
}

export function dismissMaster(state: GameState, masterId: string): ActionResult {
  return act(state, (d) => {
    const m = d.masters.find((x) => x.id === masterId);
    if (!m) throw new Error(L('Mistr nenalezen.', "Master not found."));
    d.masters = d.masters.filter((x) => x.id !== masterId);
    for (const w of Object.values(d.workshops)) if (w.masterId === masterId) w.masterId = null;
    // Disgruntled ex-masters talk
    if (m.loyalty < 40 && m.sympathy !== 'NEUTRAL') {
      d.factions[m.sympathy].suspicion = Math.min(100, d.factions[m.sympathy].suspicion + 8);
      chron(d, 'INTRIGUE', L(`${m.name} ${m.female ? 'odešla rozhořčená' : 'odešel rozhořčený'} a mluví v krčmách (+8 podezření ${FACTION_INFO[m.sympathy].short}).`, `${m.name} left in anger and is talking in the taverns (+8 suspicion ${FACTION_INFO[m.sympathy].short}).`), 'warn');
    }
    return L(`${m.name} ${m.female ? 'propuštěna' : 'propuštěn'}.`, `${m.name} dismissed.`);
  });
}

export function payBonus(state: GameState, masterId: string): ActionResult {
  return act(state, (d) => {
    const m = d.masters.find((x) => x.id === masterId);
    if (!m) throw new Error(L('Mistr nenalezen.', "Master not found."));
    const cost = 150;
    if (d.gold < cost) throw new Error(L('Prémie stojí 150 zl.', "A bonus costs 150 g."));
    d.gold -= cost;
    d.todayLedger.expenses += cost;
    d.todayLedger.items.push({ label: L(`Prémie: ${m.name}`, `Bonus: ${m.name}`), amount: -cost });
    const gain = m.trait === 'GREEDY' ? 22 : 15;
    m.loyalty = Math.min(100, m.loyalty + gain);
    return L(`${m.name}: loajalita +${gain}.`, `${m.name}: loyalty +${gain}.`);
  });
}

// ---------------------------------------------------------------- deliveries & diplomacy

export function deliver(state: GameState, contractId: number, lotId: number, qty?: number): ActionResult {
  return act(state, (d) => mutDeliver(d, contractId, lotId, qty));
}

/** Smugglers' goods: worse than your own work, and the army knows it. */
export const SMUGGLE = {
  /** Price per piece as a share of what the order pays: always a loss, it only saves the deadline. */
  costShare: 1.1,
  /** Each recent deal makes the next one dearer (shared heat with the fence). */
  heatCost: 0.1,
  /** Orders that demand standard quality knock the price down instead of refusing. */
  standardCut: 0.7,
  suspicion: 3,
};

/** What filling the rest of an order through the smugglers would cost, or why it can't be done. */
export function smuggleQuote(s: GameState, contractId: number): { qty: number; cost: number; pay: number; reason?: string } {
  const c = s.contracts.find((x) => x.id === contractId);
  if (!c) return { qty: 0, cost: 0, pay: 0, reason: L('Zakázka nenalezena.', 'Order not found.') };
  const qty = c.qty - c.delivered;
  const heat = 1 + (s.flags.blackMarketHeat ?? 0) * SMUGGLE.heatCost;
  // what the army will pay for substitutes, skills included (same formula as a delivery)
  const full = c.pricePerUnit * qty * (isMod(s, 'WAR_FEVER') ? 1.1 : 1) * (1 + mod(s, 'contractPay') + (c.express ? mod(s, 'express') : 0));
  const cost = Math.round(full * SMUGGLE.costShare * heat);
  const pay = Math.round(full * (c.minQuality === 'STANDARD' && !mod(s, 'subPass') ? SMUGGLE.standardCut : 1));
  let reason: string | undefined;
  if (!c.accepted) reason = L('Nejdřív zakázku podepište.', 'Sign the order first.');
  else if (s.flags.smugglerEnemy) reason = L('Pašeráci s vámi od udání nemluví.', "The smugglers won't talk to you since the denunciation.");
  else if (s.lastStand) reason = L('Město je uzavřené.', 'The town is sealed off.');
  else if (isExposed(s, c.faction)) reason = L('Frakce s vámi neobchoduje.', "The faction won't trade with you.");
  else if (qty <= 0) reason = L('Nic k dodání.', 'Nothing to deliver.');
  else if (s.gold < cost) reason = L(`Chybí ${cost - Math.floor(s.gold)} zl.`, `${cost - Math.floor(s.gold)} g short.`);
  return { qty, cost, pay, reason };
}

/** Buys the missing pieces from the smugglers as substitutes and hands them over at once. */
export function smuggleDeliver(state: GameState, contractId: number): ActionResult {
  return act(state, (d) => {
    const q = smuggleQuote(d, contractId);
    if (q.reason) throw new Error(q.reason);
    const c = d.contracts.find((x) => x.id === contractId)!;
    d.gold -= q.cost;
    d.todayLedger.expenses += q.cost;
    d.todayLedger.items.push({ label: L(`Pašeráci: ${CATALOG[c.itemId].short} ×${q.qty}`, `Smugglers: ${CATALOG[c.itemId].short} ×${q.qty}`), amount: -q.cost });
    d.flags.blackMarketHeat = (d.flags.blackMarketHeat ?? 0) + less(d, 'bmSat', 0.2);
    const lot: Lot = { id: d.nextId++, itemId: c.itemId, quality: 'SUBSTITUTE', sabotage: 'NONE', qty: q.qty, createdDay: d.day, craftedBy: L('pašeráci', 'smugglers') };
    d.stock.push(lot);
    const faction = c.faction;
    const trustBefore = d.factions[faction].trust;
    const msg = mutDeliver(d, contractId, lot.id, q.qty, true);
    // Bought goods earn half the goodwill of your own work, and the army notices where they came from.
    const fs = d.factions[faction];
    fs.trust = trustBefore + (fs.trust - trustBefore) / 2;
    if (!mod(d, 'bmSusp')) fs.suspicion = Math.min(100, fs.suspicion + SMUGGLE.suspicion);
    const out = L(`Pašeráci dodali ${q.qty}× za ${q.cost} zl. ${msg}`, `The smugglers supplied ${q.qty}× for ${q.cost} g. ${msg}`);
    d.flags.smuggled = (d.flags.smuggled ?? 0) + 1;
    chron(d, 'TRADE', out, 'neutral');
    return out;
  });
}

function mutDeliver(d: GameState, contractId: number, lotId: number, qty?: number, smuggled = false): string {
  {
    const c = d.contracts.find((x) => x.id === contractId);
    if (!c) throw new Error(L('Zakázka nenalezena.', "Order not found."));
    if (isExposed(d, c.faction)) throw new Error(L('Frakce s vámi neobchoduje.', "The faction won't trade with you."));
    const lot = d.stock.find((l) => l.id === lotId);
    if (!lot) throw new Error(L('Šarže nenalezena.', "Batch not found."));
    if (lot.itemId !== c.itemId) throw new Error(L('Šarže neodpovídá zakázce.', "The batch doesn't match the order."));
    const cut = smuggled && c.minQuality === 'STANDARD' && !mod(d, 'subPass') ? SMUGGLE.standardCut : 1;
    if (!smuggled && c.minQuality === 'STANDARD' && lot.quality === 'SUBSTITUTE' && !mod(d, 'subPass'))
      throw new Error(L('Inspektor odmítá náhražky — zakázka vyžaduje standard.', "The inspector refuses substitutes — the order requires standard quality."));
    const n = Math.min(qty ?? lot.qty, lot.qty, c.qty - c.delivered);
    if (n <= 0) throw new Error(L('Nic k dodání.', "Nothing to deliver."));
    const fs = d.factions[c.faction];
    // Suspicious armies put deliveries on the test bench before paying.
    if (rollInspection(d, c.faction, lot)) {
      d.stock = d.stock.filter((l) => l.id !== lot.id);
      fs.suspicion = Math.min(100, fs.suspicion + INSPECTION.suspicion);
      fs.trust = Math.max(0, fs.trust - INSPECTION.trust);
      d.stats.confiscated += 1;
      const who = inspectorName(d, c.faction);
      const msg = L(`Přejímka! ${who} ${/Wilma|Tereza|přejímačka/.test(who) ? 'rozlomila' : 'rozlomil'} vzorek šarže #${lot.id} — ${lotName(lot.itemId, lot.quality)} zabavena bez zaplacení (+${INSPECTION.suspicion} podezření, −${INSPECTION.trust} důvěry).`, `Inspection! ${who} broke a sample of batch #${lot.id} — ${lotName(lot.itemId, lot.quality)} confiscated without payment (+${INSPECTION.suspicion} suspicion, −${INSPECTION.trust} trust).`);
      chron(d, 'INTRIGUE', msg, 'bad');
      checkImmediateLoss(d);
      return msg;
    }
    const value = Math.round(c.pricePerUnit * cut * QUALITY_INFO[lot.quality].priceMult * n * (isMod(d, 'WAR_FEVER') ? 1.1 : 1) * (1 + mod(d, 'contractPay') + (c.express ? mod(d, 'express') : 0)) * (lot.quality === 'MASTERWORK' ? 1 + mod(d, 'mwPrice') : 1));
    // Payment: gold from treasury; if the treasury cannot cover it, the rest is paid in war bonds.
    const cash = Math.max(0, Math.min(value, Math.floor(fs.treasury)));
    const inBonds = value - cash;
    fs.treasury -= cash;
    d.gold += cash;
    if (inBonds > 0) fs.bondsHeld += inBonds;
    d.todayLedger.income += cash;
    d.todayLedger.items.push({ label: `${FACTION_INFO[c.faction].short}: ${CATALOG[c.itemId].short} ×${n}`, amount: cash });
    // Move to faction arsenal
    d.arsenal.push({ ...lot, id: lot.id, qty: n, fqty: n, owner: c.faction, fromPlayer: true, battleDays: 0, detected: false });
    lot.qty -= n;
    if (lot.qty <= 0) d.stock = d.stock.filter((l) => l.id !== lot.id);
    c.delivered += n;
    c.accepted = true;
    // Trust
    // Trust per delivered order (not per unit); masterwork and express earn more.
    let trust = 0.5 + QUALITY_INFO[lot.quality].trust * Math.min(1, n / 2) + (c.express ? 1.5 : 0);
    if (c.delivered >= c.qty) trust += 1;
    if (lot.quality === 'MASTERWORK') trust += mod(d, 'mwTrust');
    if (isMod(d, 'GUILD_INSPECTION') && lot.sabotage === 'NONE') trust += 1;
    d.flags[`units_${c.faction}`] = (d.flags[`units_${c.faction}`] ?? 0) + n;
    if (lot.sabotage !== 'NONE') d.flags[`sabunits_${c.faction}`] = (d.flags[`sabunits_${c.faction}`] ?? 0) + 1;
    fs.trust = Math.min(100, fs.trust + trust * gmods(d, c.faction).trust * (1 + mod(d, 'trustGain')));
    d.flags[`deliv_${c.faction}`] = (d.flags[`deliv_${c.faction}`] ?? 0) + value;
    d.stats.batchesDelivered += 1;
    if (lot.sabotage !== 'NONE') d.stats.sabotagedDelivered += 1;
    let msg = L(`Dodáno ${n}× ${lotName(lot.itemId, lot.quality)} → ${FACTION_INFO[c.faction].short} za ${value} zl.`, `Delivered ${n}× ${lotName(lot.itemId, lot.quality)} → ${FACTION_INFO[c.faction].short} for ${value} g.`);
    if (inBonds > 0) msg += L(` (${inBonds} zl. vyplaceno ve válečných dluhopisech)`, ` (${inBonds} g paid in war bonds)`);
    if (lot.quality === 'SUBSTITUTE' && !mod(d, 'subPass') && chance(d, 0.1)) {
      fs.suspicion = Math.min(100, fs.suspicion + 5);
      msg += L(' Přejímací důstojník si všiml lehčí váhy (+5 podezření).', " The receiving officer noticed the lighter weight (+5 suspicion).");
    }
    if (c.delivered >= c.qty && c.plea) {
      fs.morale = Math.min(100, fs.morale + PLEA.morale);
      shiftEdge(d, c.faction, PLEA.edge);
      fs.trust = Math.min(100, fs.trust + PLEA.trust);
      d.flags.pleasAnswered = (d.flags.pleasAnswered ?? 0) + 1;
      msg += L(` Volání o pomoc vyslyšeno: obránci ${FACTION_INFO[c.faction].short} se vzchopili (morálka +${PLEA.morale}, síla +${Math.round(PLEA.edge * 100)} %).`, ` Call for help answered: the ${FACTION_INFO[c.faction].short} defenders rally (morale +${PLEA.morale}, strength +${Math.round(PLEA.edge * 100)} %).`);
    }
    if (c.delivered >= c.qty) {
      d.contracts = d.contracts.filter((x) => x.id !== c.id);
      chron(d, 'TRADE', L(`Splněna ${c.express ? 'expresní ' : ''}zakázka pro ${FACTION_INFO[c.faction].short}: ${CATALOG[c.itemId].name} ×${c.qty}.`, `Completed ${c.express ? 'express ' : ''}order for ${FACTION_INFO[c.faction].short}: ${CATALOG[c.itemId].name} ×${c.qty}.`), 'good');
    }
    return msg;
  }
}

export function acceptContract(state: GameState, contractId: number): ActionResult {
  return act(state, (d) => {
    const c = d.contracts.find((x) => x.id === contractId);
    if (!c) throw new Error(L('Zakázka nenalezena.', "Order not found."));
    if (c.accepted) throw new Error(L('Smlouva už je podepsána.', "The contract is already signed."));
    c.accepted = true;
    d.factions[c.faction].trust = Math.min(100, d.factions[c.faction].trust + 0.5);
    return L(`Podepsáno: ${CATALOG[c.itemId].name} ×${c.qty} do ${c.deadlineDay}. dne. Nesplnění poškodí důvěru.`, `Signed: ${CATALOG[c.itemId].name} ×${c.qty} by day ${c.deadlineDay}. Failing it will damage trust.`);
  });
}

export const HAGGLE: Record<HaggleTier, { name: string; bonus: number; base: number; trustLoss: number; cancel: number }> = {
  MODEST: { name: L('Skromně (+10 %)', "Modestly (+10 %)"), bonus: 0.1, base: 0.5, trustLoss: 3, cancel: 0 },
  FIRM: { name: L('Pevně (+20 %)', "Firmly (+20 %)"), bonus: 0.2, base: 0.2, trustLoss: 6, cancel: 0.25 },
  GREEDY: { name: L('Chamtivě (+35 %)', "Greedily (+35 %)"), bonus: 0.35, base: 0.02, trustLoss: 10, cancel: 0.45 },
};

export const HAGGLE_ROUNDS = 3;
/** Each further round makes the envoy less patient. */
export const HAGGLE_ROUND_PENALTY = 0.12;
/** Share of the roll above the success chance where the envoy makes a counter-offer instead of refusing. */
export const HAGGLE_COUNTER_BAND = 0.35;

export function haggleChance(s: GameState, contractId: number, tier: HaggleTier): number {
  const c = s.contracts.find((x) => x.id === contractId);
  if (!c) return 0;
  const fs = s.factions[c.faction];
  const desperate = (s.operation.attacker === c.faction ? s.operation.progress : -s.operation.progress) < -20 ? 0.1 : 0;
  const round = (c.haggleRound ?? 0) * HAGGLE_ROUND_PENALTY;
  return Math.max(0.02, Math.min(0.95, HAGGLE[tier].base + mod(s, 'haggle') + fs.trust / 180 - (c.express ? 0.1 : 0) - fs.suspicion / 400 + desperate - round));
}

/** Chance the envoy at least answers with a counter-offer (success included). */
export function haggleCounterChance(s: GameState, contractId: number, tier: HaggleTier): number {
  // without the Diplomat path the first round is the last: no counter-offers
  if (!pathOpen(s, 'DIPLOMAT')) return haggleChance(s, contractId, tier);
  return Math.min(1, haggleChance(s, contractId, tier) + (tier === 'MODEST' ? 0 : HAGGLE_COUNTER_BAND));
}

/**
 * One round of haggling. Up to three rounds: success raises the price and you may push again;
 * a near miss brings a counter-offer you can accept (acceptCounter) or push past; a miss ends talks.
 */
export function haggle(state: GameState, contractId: number, tier: HaggleTier = 'FIRM'): ActionResult {
  return act(state, (d) => {
    const c = d.contracts.find((x) => x.id === contractId);
    if (!c) throw new Error(L('Zakázka nenalezena.', "Order not found."));
    if (c.haggled) throw new Error(L('O této zakázce už se smlouvalo.', "This order has already been haggled over."));
    if ((c.haggleRound ?? 0) >= 1) requirePath(d, 'DIPLOMAT');
    const p = haggleChance(d, contractId, tier);
    const band = tier === 'MODEST' ? 0 : HAGGLE_COUNTER_BAND;
    const fs = d.factions[c.faction];
    const h = HAGGLE[tier];
    const roll = randRange(d, 0, 1);
    const envoy = FACTION_INFO[c.faction].envoy;
    c.counter = undefined;
    c.haggleRound = (c.haggleRound ?? 0) + 1;
    const last = c.haggleRound >= (pathOpen(d, 'DIPLOMAT') ? HAGGLE_ROUNDS : 1);
    if (roll < p) {
      c.pricePerUnit = Math.round(c.pricePerUnit * (1 + h.bonus));
      if (last) {
        c.haggled = true;
        d.flags.haggleTriple = (d.flags.haggleTriple ?? 0) + 1;
      }
      return L(
        `${envoy} neochotně přikývne. Cena +${Math.round(h.bonus * 100)} % (${c.pricePerUnit} zl./ks).${last ? '' : ' Můžete tlačit dál, ale trpělivost dochází.'}`,
        `${envoy} reluctantly nods. Price +${Math.round(h.bonus * 100)} % (${c.pricePerUnit} g/pc).${last ? '' : ' You may push further, but patience is running out.'}`,
      );
    }
    if (roll < p + band && !last) {
      c.counter = Math.round(c.pricePerUnit * (1 + h.bonus / 2));
      return L(
        `${envoy} se zamračí: „Tolik ne. Dám vám ${c.counter} zl./ks a ani groš navíc.“ Přijměte, nebo riskujte další kolo.`,
        `${envoy} frowns: "Not that much. I'll give you ${c.counter} g/pc and not a penny more." Accept, or risk another round.`,
      );
    }
    c.haggled = true;
    fs.trust = Math.max(0, fs.trust - h.trustLoss);
    checkImmediateLoss(d);
    if (chance(d, h.cancel)) {
      d.contracts = d.contracts.filter((x) => x.id !== c.id);
      return L(`„Chamtivost je hřích, obchodníku.“ Zakázka stažena a důvěra −${h.trustLoss}.`, `"Greed is a sin, merchant." Order withdrawn and trust −${h.trustLoss}.`);
    }
    return L(`${envoy} bouchne do stolu: „Dost!“ Smlouvání skončilo, cena zůstává. Důvěra −${h.trustLoss}.`, `${envoy} slams the table: "Enough!" Haggling is over, the price stays. Trust −${h.trustLoss}.`);
  });
}

/** Takes the envoy's counter-offer and closes the haggling. */
export function acceptCounter(state: GameState, contractId: number): ActionResult {
  return act(state, (d) => {
    const c = d.contracts.find((x) => x.id === contractId);
    if (!c || !c.counter) throw new Error(L('Žádná protinabídka.', 'No counter-offer.'));
    requirePath(d, 'DIPLOMAT');
    c.pricePerUnit = c.counter;
    c.counter = undefined;
    c.haggled = true;
    return L(`Plácnuto: ${c.pricePerUnit} zl./ks.`, `Deal: ${c.pricePerUnit} g/pc.`);
  });
}

/** Pays the Grimms to stay out of your orders for a few days. */
export function bribeRival(state: GameState): ActionResult {
  return act(state, (d) => {
    requirePath(d, 'DIPLOMAT');
    return mutBribeRival(d);
  });
}

export function sabotageRival(state: GameState): ActionResult {
  return act(state, (d) => {
    requirePath(d, 'SABOTEUR');
    const msg = mutSabotageRival(d);
    chron(d, 'INTRIGUE', msg, /chytil|caught/.test(msg) ? 'bad' : 'warn');
    return msg;
  });
}

/** Městský trh: sell to the townsfolk (no effect on the war). `cheat` = lighter weight / passed-off goods. */
export function sellToTown(state: GameState, lotId: number, cheat = false): ActionResult {
  return act(state, (d) => {
    requirePath(d, 'MERCHANT');
    const r = mutSellToTown(d, lotId, cheat);
    chron(d, 'TRADE', r.text, r.caught ? 'bad' : r.cheat ? 'warn' : 'good');
    return r.text;
  });
}

export function sellToBlackMarket(state: GameState, lotId: number): ActionResult {
  return act(state, (d) => {
    requirePath(d, 'SMUGGLER');
    const msg = mutBlackMarketSell(d, lotId);
    chron(d, 'TRADE', msg, 'warn');
    return msg;
  });
}

export function sellIntel(state: GameState, shardId: number): ActionResult {
  return act(state, (d) => {
    requirePath(d, 'SABOTEUR');
    const msg = mutSellIntel(d, shardId);
    chron(d, 'INTRIGUE', L(`Prodáno zpravodajství. ${msg}`, `Intelligence sold. ${msg}`), 'warn');
    return msg;
  });
}

export function hireForger(state: GameState, f: Faction): ActionResult {
  return act(state, (d) => {
    requirePath(d, 'SABOTEUR');
    const msg = mutHireForger(d, f);
    chron(d, 'INTRIGUE', msg, 'neutral');
    return msg;
  });
}

export function plantEvidence(state: GameState, f: Faction): ActionResult {
  return act(state, (d) => {
    requirePath(d, 'SABOTEUR');
    const msg = mutPlantEvidence(d, f);
    chron(d, 'INTRIGUE', msg, /chycen|caught/.test(msg) ? 'bad' : 'warn');
    return msg;
  });
}

export function buyBonds(state: GameState, f: Faction, amount = ECONOMY.bondTranche): ActionResult {
  return act(state, (d) => {
    const fs = d.factions[f];
    requirePath(d, 'BANKER');
    if (isExposed(d, f)) throw new Error(L('Frakce s vámi neobchoduje.', "The faction won't trade with you."));
    if (fs.trust < 30) throw new Error(L('Pokladník vám nevěří (důvěra < 30).', "The treasurer doesn't trust you (trust < 30)."));
    if (d.gold < amount) throw new Error(L(`Potřebujete ${amount} zl.`, `You need ${amount} g.`));
    d.gold -= amount;
    fs.treasury += amount;
    fs.bondsHeld += Math.round(amount * (1 + mod(d, 'bondBonus')));
    d.flags[`bondsBought_${f}`] = (d.flags[`bondsBought_${f}`] ?? 0) + 1;
    fs.trust = Math.min(100, fs.trust + 2.5 * (amount / 1000));
    d.todayLedger.expenses += amount;
    d.todayLedger.items.push({ label: L(`Dluhopisy ${FACTION_INFO[f].short}`, `${FACTION_INFO[f].short} bonds`), amount: -amount });
    chron(d, 'FINANCE', L(`Koupeny válečné dluhopisy ${FACTION_INFO[f].short} za ${amount} zl.`, `Bought war bonds of ${FACTION_INFO[f].short} for ${amount} g.`), 'neutral');
    return L(`Dluhopisy za ${amount} zl. Kupon ${Math.round(ECONOMY.bondCoupon * 1000) / 10} % denně. Pokladna ${FACTION_INFO[f].short} posílena.`, `Bonds for ${amount} g. Coupon ${Math.round(ECONOMY.bondCoupon * 1000) / 10} % a day. The ${FACTION_INFO[f].short} treasury is strengthened.`);
  });
}

export function redeemBonds(state: GameState, f: Faction, amount = ECONOMY.bondTranche): ActionResult {
  return act(state, (d) => {
    const fs = d.factions[f];
    const a = Math.min(amount, fs.bondsHeld);
    if (a <= 0) throw new Error(L('Nemáte dluhopisy.', "You have no bonds."));
    const payout = Math.round(a * 0.9);
    if (fs.treasury < payout) throw new Error(L('Pokladna frakce nemá na výplatu.', "The faction treasury can't pay out."));
    fs.treasury -= payout;
    fs.bondsHeld -= a;
    d.gold += payout;
    d.todayLedger.income += payout;
    d.todayLedger.items.push({ label: L(`Odprodej dluhopisů ${FACTION_INFO[f].short}`, `Sale of ${FACTION_INFO[f].short} bonds`), amount: payout });
    return L(`Dluhopisy odprodány za ${payout} zl. (90 %).`, `Bonds sold for ${payout} g (90 %).`);
  });
}

// ---------------------------------------------------------------- events

export function resolveEvent(state: GameState, optionIndex: number): ActionResult {
  return act(state, (d) => {
    if (!d.pendingEventId) throw new Error(L('Žádná událost.', "No event."));
    const ev = getEvent(d.pendingEventId);
    if (!ev) {
      d.pendingEventId = null;
      return '';
    }
    const opt = ev.options[optionIndex];
    if (!opt) throw new Error(L('Neplatná volba.', "Invalid choice."));
    if (opt.available && !opt.available(d)) throw new Error(L('Tuto volbu si nemůžete dovolit.', "You can't afford this choice."));
    const outcome = opt.apply(d);
    d.pendingEventId = null;
    chron(d, 'EVENT', `${ev.title}: ${outcome}`, 'neutral');
    checkImmediateLoss(d);
    return outcome;
  });
}

// ---------------------------------------------------------------- endings

export const ENDING_INFO: Record<EndingId, { title: string; win: boolean; text: string }> = {
  TYCOON: {
    title: L('Válečný magnát', "War Magnate"),
    win: true,
    text: L('Dny ocele a krve jsou za vámi. Válka pokračuje, ale vaše jmění je větší než pokladna obou mocností. Železný Brod vám patří — a s ním i ti, kdo budou válčit příště.', "The days of steel and blood are behind you. The war goes on, but your fortune is bigger than the treasuries of both powers. Ironford belongs to you — and with it those who will wage the next war."),
  },
  PEACE: {
    title: L('Architekt vynuceného míru', "Architect of an Enforced Peace"),
    win: true,
    text: L('Vyhladovělé armády stojí proti sobě na Kamenném mostě. Ani jedna nemá čím zaplatit další den. Ve sklepě vaší dílny se podepisuje mír, o jehož skutečném autorovi nikdy nikdo nenapíše.', "Starving armies face each other on the Stone Bridge. Neither can pay for another day. In the cellar of your workshop a peace is being signed whose true author no one will ever write about."),
  },
  SHADOW: {
    title: L('Stínový vládce', "Shadow Ruler"),
    win: true,
    text: L('Generál i komisařka vám věří víc než svým vládám — a jejich vlády vám dluží víc, než kdy splatí. Nemusíte nosit korunu. Stačí držet jejich dluhopisy.', "The general and the commissioner trust you more than their own governments — and their governments owe you more than they will ever repay. You need no crown. Holding their bonds is enough."),
  },
  ABYSS_TREASON: {
    title: L('Pád do propasti — Velezrada', "Into the Abyss — High Treason"),
    win: false,
    text: L('Za úsvitu vás odvedli na náměstí. Kat měl čepel z vaší dílny. Zlomila se až na třetí pokus.', "At dawn they led you to the square. The executioner's blade came from your workshop. It only broke on the third try."),
  },
  ABYSS_BANKRUPT: {
    title: L('Pád do propasti — Bankrot', "Into the Abyss — Bankruptcy"),
    win: false,
    text: L('Mistři odcházejí s nářadím místo mzdy. Výhně vyhasly, věřitelé pečetí vrata. Manufaktura U Kovadliny jde v dražbě za zlomek ceny.', "The masters leave with tools instead of wages. The forges have gone cold, creditors seal the gates. The Anvil manufactory goes to auction for a fraction of its price."),
  },
  ABYSS_CAPITAL: {
    title: L('Pád do propasti — Dobytí hlavního města', "Into the Abyss — Fall of the Capital"),
    win: false,
    text: L('Hlavní město padlo. Vítězná mocnost už neutrálního zbrojíře nepotřebuje — vaše dílna je znárodněna a vy kujete pro dobyvatele v řetězech.', "The capital has fallen. The victorious power no longer needs a neutral armourer — your workshop is nationalised and you forge for the conqueror in chains."),
  },
  COLD_FORGE: {
    title: L('Vyhaslá výheň', 'The Cold Forge'),
    win: false,
    text: L('Válka se přehnala kolem vás. Armády si našly jiné dodavatele, mistři odešli za prací a výheň vychladla. Přežili jste — ale manufaktura nevydělala nic.', 'The war swept past you. The armies found other suppliers, the masters left for work elsewhere and the forge went cold. You survived, but the manufactory earned nothing.'),
  },
  LAST_STAND_SURVIVED: {
    title: L('Poslední vzdor — Přežití', "Last Stand — Survival"),
    win: true,
    text: L('Tři dny jste drželi vlastní dílnu proti dvěma armádám. Čtvrtý den se trestné oddíly stáhly — válka je potřebovala jinde. Jste zchudlý, nenáviděný a naživu. Legenda Brodu.', "For three days you held your own workshop against two armies. On the fourth day the punitive detachments withdrew — the war needed them elsewhere. You are impoverished, hated and alive. A legend of Ironford."),
  },
  LAST_STAND_FALLEN: {
    title: L('Poslední vzdor — Pád dílny', "Last Stand — Fall of the Workshop"),
    win: false,
    text: L('Vrata povolila třetí noci. Poslední, co jste viděli, byl karmínový a měděný prapor vlající nad jednou střechou — poprvé v této válce společně.', "The gates gave way on the third night. The last thing you saw was a crimson and copper banner flying over a single roof — together for the first time in this war."),
  },
  TRIAL_DONE: {
    title: L('Zkouška dokončena', "Trial Complete"),
    win: true,
    text: L('Patnáct dní ve Železném Brodě je za vámi. Znáte výheň, vyslance, frontu i stín, který vrhá sabotáž. Opravdová válka trvá 25 dní a nikdo vás v ní nepovede za ruku.', "Fifteen days in Ironford are behind you. You know the forge, the envoys, the front and the shadow cast by sabotage. The real war lasts 25 days and no one will hold your hand in it."),
  },
  HERO: {
    title: L('Kovář vítězství', "Smith of Victory"),
    win: true,
    text: L('Na zdi kasáren visí vaše jméno vyryté do štítu. Generálové píší, že bez zbraní z U Kovadliny by tu válku nevydrželi. Jste neutrální — ale všichni vědí, komu jste pomohli.', "Your name hangs engraved on a shield in the barracks. The generals write that without weapons from the Anvil they would not have lasted this war. You are neutral — but everyone knows whom you helped."),
  },
  PUPPETEER: {
    title: L('Loutkář', "Puppeteer"),
    win: true,
    text: L('Bitvy se vyhrávaly a prohrávaly podle toho, čí čepele jste nechali prasknout. Kronikáři píší o hrdinství a smůle. O vás nenapíše nikdo — a přesně tak to má být.', "Battles were won and lost by whose blades you let break. The chroniclers write of heroism and bad luck. Nobody will write about you — and that is exactly how it should be."),
  },
  BARON: {
    title: L('Železný baron', "Iron Baron"),
    win: true,
    text: L('Doly, milíře, pila i koželužna nesou vaši pečeť. Ať vyhraje kdokoli, bude od vás kupovat železo ještě dvacet let.', "Mines, kilns, the sawmill and the tannery bear your seal. Whoever wins will be buying iron from you for twenty years."),
  },
  SURVIVOR: {
    title: L('Šedý obchodník', "Grey Merchant"),
    win: true,
    text: L('Přežili jste válku, ale jmění nestačí na to, aby z vás udělalo pána. Válka jde dál a vy s ní — jako jeden z mnoha.', "You survived the war, but your fortune is not enough to make you a lord. The war goes on and so do you — as one of many."),
  },
};

/** Endings of a war held to its last day: these may go on into the endless war. */
export const WAR_END_ENDINGS: EndingId[] = ['TYCOON', 'HERO', 'PUPPETEER', 'BARON', 'SURVIVOR'];

/** Can this finished war go on as an endless war (to day 100)? */
export function canGoEndless(s: GameState): boolean {
  return !!s.ending && !s.tutorial && !s.endless && !s.flags.dailyDate && WAR_END_ENDINGS.includes(s.ending) && s.maxDays < ENDLESS_DAYS;
}

/** After a won war: play on to day 100. The first ending is kept; one more path may be opened. */
export function continueEndless(state: GameState): ActionResult {
  if (!canGoEndless(state)) return fail(state, L('Tahle válka pokračovat nemůže.', 'This war cannot go on.'));
  const s = clone(state);
  s.warEnding = s.ending!;
  s.ending = null;
  s.endingText = null;
  s.endless = true;
  s.maxDays = ENDLESS_DAYS;
  const created = mutGenerateContracts(s);
  harvestIntel(s, created.map((c) => ({ f: c.faction, item: c.itemId })));
  const msg = L(
    `Nekonečná válka: mocnosti dál bojují a vy s nimi až do ${ENDLESS_DAYS}. dne. Můžete otevřít ještě jednu cestu dovedností.`,
    `Endless war: the powers fight on and so do you, until day ${ENDLESS_DAYS}. You may open one more skill path.`,
  );
  chron(s, 'WAR', msg, 'good');
  return { state: s, ok: true, message: msg };
}

function setEnding(s: GameState, id: EndingId, extra?: string) {
  if (s.ending) return;
  s.ending = id;
  s.endingText = extra ? `${ENDING_INFO[id].text} ${extra}` : ENDING_INFO[id].text;
  chron(s, 'WAR', `KONEC: ${ENDING_INFO[id].title}`, ENDING_INFO[id].win ? 'good' : 'bad');
}

function checkImmediateLoss(s: GameState) {
  for (const f of ['EMPIRE', 'ALLIANCE'] as Faction[]) {
    if (s.factions[f].trust <= 0) {
      setEnding(s, 'ABYSS_TREASON', L(`Rozsudek ${f === 'ALLIANCE' ? 'podepsala' : 'podepsal'} ${FACTION_INFO[f].envoy}.`, `The sentence was signed by ${FACTION_INFO[f].envoy}.`));
      return;
    }
  }
}

export function checkEndings(s: GameState): void {
  if (s.ending) return;
  checkImmediateLoss(s);
  if (s.ending) return;
  if (s.lastStand) return;
  const { EMPIRE: E, ALLIANCE: A } = s.factions;
  const V = victoryFor(s);
  const NE = endingsFor(s);
  if (E.treasury < V.peaceTreasury && A.treasury < V.peaceTreasury && s.operation.nodeId === V.peaceNode) {
    setEnding(s, 'PEACE');
    return;
  }
  if (E.trust >= V.shadowTrust && A.trust >= V.shadowTrust && totalBonds(s) >= V.shadowBonds) {
    setEnding(s, 'SHADOW');
    return;
  }
  if (s.day > s.maxDays) {
    if (s.tutorial) {
      setEnding(s, 'TRIAL_DONE', L(`Za ${s.maxDays} dní jste vydělali ${Math.round(netWorth(s) - DIFFICULTY[s.difficulty].startGold).toLocaleString('cs-CZ')} zl. čistého. Teď víte, jak to chodí.`, `In ${s.maxDays} days you earned ${num(netWorth(s) - DIFFICULTY[s.difficulty].startGold)} g net. Now you know how it works.`));
      return;
    }
    const nw = (s.endless ? L(`Nekonečná válka do ${s.maxDays}. dne přežita. `, `Endless war survived to day ${s.maxDays}. `) : '') + L(`Čisté jmění: ${netWorth(s).toLocaleString('cs-CZ')} zl.`, `Net worth: ${num(netWorth(s))} g.`);
    const hero = heroOf(s);
    // Surviving is a win only if the manufactory earned something: sitting the war out is not.
    const need = Math.round(DIFFICULTY[s.difficulty].startGold * SURVIVE_GAIN);
    if (netWorth(s) < need) setEnding(s, 'COLD_FORGE', L(`Na vítězství chtělo jmění aspoň ${need.toLocaleString('cs-CZ')} zl. ${nw}`, `A win needed a net worth of at least ${num(need)} g. ${nw}`));
    else if (netWorth(s) >= V.tycoonNetWorth) setEnding(s, 'TYCOON', nw);
    else if (hero && deedCount(s, 'HERO', hero) >= NE.heroDeeds && deedCount(s, 'HERO', enemyOf(hero)) <= NE.heroOther && s.factions[hero].trust >= NE.heroTrust) setEnding(s, 'HERO', L(`Za ${FACTION_INFO[hero].name}: ${deedCount(s, 'HERO', hero)} rozhodnutých bitev. ${nw}`, `For the ${FACTION_INFO[hero].name}: ${deedCount(s, 'HERO', hero)} decided battles. ${nw}`));
    else if (deedCount(s, 'SECRET') >= NE.puppetDeeds && Math.max(E.suspicion, A.suspicion) < NE.puppetSuspicion) setEnding(s, 'PUPPETEER', L(`${deedCount(s, 'SECRET')} bitev rozhodnutých ve stínu. ${nw}`, `${deedCount(s, 'SECRET')} battles decided in the shadows. ${nw}`));
    else if (totalSiteLevels(s) >= NE.baronLevels && netWorth(s) >= NE.baronWorth) setEnding(s, 'BARON', L(`${totalSiteLevels(s)} úrovní vlastních zdrojů. ${nw}`, `${totalSiteLevels(s)} levels of own sites. ${nw}`));
    else setEnding(s, 'SURVIVOR', nw);
  }
}

// ---------------------------------------------------------------- end of day

/** Vorel loan: how often an unpaid instalment rolls over, after how many days, and the penalty. */
export const LOAN_DEFERRALS = 2;
const LOAN_DEFER_DAYS = 4;
const LOAN_PENALTY = 1.25;

function applyPendingEffects(s: GameState) {
  const due = s.pendingEffects.filter((e) => e.day <= s.day);
  s.pendingEffects = s.pendingEffects.filter((e) => e.day > s.day);
  for (const e of due) {
    switch (e.kind) {
      case 'inquisitor_return':
        s.flags.inquisitorReturn = 1;
        break;
      case 'cartel_inquiry':
        if (s.rival.cartel) s.flags.cartelInquiry = 1;
        break;
      case 'loan_due': {
        const amount = Number(e.data?.amount ?? 0);
        const deferred = Number(e.data?.deferred ?? 0);
        // Short of cash, Vorel takes what is in the till and rolls the rest over with a penalty
        // (twice at most): a loan should squeeze, not end the game out of the blue.
        const pay = s.gold >= amount || deferred >= LOAN_DEFERRALS ? amount : Math.max(0, Math.floor(s.gold));
        s.gold -= pay;
        if (pay > 0) {
          s.todayLedger.expenses += pay;
          s.todayLedger.items.push({ label: L('Splátka úvěru Vorlů', "Vorel loan repayment"), amount: -pay });
        }
        if (pay < amount) {
          const rest = Math.round((amount - pay) * LOAN_PENALTY);
          s.pendingEffects.push({ day: s.day + LOAN_DEFER_DAYS, kind: 'loan_due', data: { amount: rest, deferred: deferred + 1 } });
          chron(
            s,
            'FINANCE',
            L(
              `Vorel si vybral ${pay} zl., víc v pokladně nebylo. Zbytek i s pokutou, ${rest} zl., chce za ${LOAN_DEFER_DAYS} dny${deferred + 1 >= LOAN_DEFERRALS ? ' — a tentokrát už bez odkladu' : ''}.`,
              `Vorel took ${pay} g, all there was in the till. The rest with a penalty, ${rest} g, is due in ${LOAN_DEFER_DAYS} days${deferred + 1 >= LOAN_DEFERRALS ? ' — and this time with no further delay' : ''}.`,
            ),
            'bad',
          );
        } else {
          s.flags.loanActive = 0;
          chron(s, 'FINANCE', L(`Bankovní dům Vorlů si vybral ${amount} zl.`, `The Vorel banking house collected ${amount} g.`), 'warn');
        }
        break;
      }
      case 'spy_check': {
        const f = (e.data?.faction as Faction) ?? 'EMPIRE';
        if (chance(s, 0.4)) {
          s.factions[f].suspicion = Math.min(100, s.factions[f].suspicion + 20);
          chron(s, 'INTRIGUE', L(`Tobiášovi páni porovnali jeho opisy se skutečností. Lež prasklá (+20 podezření ${FACTION_INFO[f].short}).`, `Tobiáš's masters compared his copies with reality. The lie is exposed (+20 suspicion ${FACTION_INFO[f].short}).`), 'bad');
        } else chron(s, 'INTRIGUE', L('Falešné knihy prošly. Tobiáš dostal pochvalu od svých pánů.', "The false books passed. Tobiáš was praised by his masters."), 'good');
        break;
      }
    }
  }
}

function produce(s: GameState) {
  for (const ws of WORKSHOPS) {
    const w = s.workshops[ws];
    if (s.day < w.blockedUntil) continue;
    const order = w.queue[0];
    if (!order) continue;
    order.daysRemaining -= 1;
    if (order.daysRemaining <= 0) {
      w.queue.shift();
      const master = masterOf(s, ws);
      const lucky = order.quality === 'STANDARD' && order.sabotage === 'NONE' && mod(s, 'mwChance') > 0 && chance(s, Math.min(0.6, mod(s, 'mwChance')));
      const lot: Lot = {
        id: order.id,
        itemId: order.itemId,
        quality: lucky ? 'MASTERWORK' : order.quality,
        sabotage: order.sabotage,
        qty: order.qty,
        createdDay: s.day,
        craftedBy: master?.name,
        stealth: master?.trait === 'SILENT' || undefined,
      };
      s.stock.push(lot);
      chron(s, 'WORKSHOP', L(`Hotovo: ${lotName(lot.itemId, lot.quality)} ×${lot.qty} (šarže #${lot.id}).`, `Done: ${lotName(lot.itemId, lot.quality)} ×${lot.qty} (batch #${lot.id}).`), 'neutral');
      if (lucky) chron(s, 'WORKSHOP', L('Zlaté ruce: běžná dávka vyšla mistrovsky!', 'Golden hands: a standard batch came out masterwork!'), 'good');
    }
  }
}

function factionFinances(s: GameState) {
  for (const f of ['EMPIRE', 'ALLIANCE'] as Faction[]) {
    const fs = s.factions[f];
    const income = factionIncome(s, f);
    const upkeep = factionUpkeep(s, f);
    fs.treasury += income - upkeep;
    // Bond coupons
    if (fs.bondsHeld > 0) {
      const coupon = Math.round(fs.bondsHeld * ECONOMY.bondCoupon * (1 + mod(s, 'coupon')));
      if (fs.treasury >= coupon) {
        fs.treasury -= coupon;
        s.gold += coupon;
        s.todayLedger.income += coupon;
        s.todayLedger.items.push({ label: L(`Kupon dluhopisů ${FACTION_INFO[f].short}`, `${FACTION_INFO[f].short} bond coupon`), amount: coupon });
        fs.defaulted = false;
      } else if (!fs.defaulted) {
        fs.defaulted = true;
        chron(s, 'FINANCE', L(`${FACTION_INFO[f].name} nesplatila kupon dluhopisů! Jejich hodnota klesá na polovinu.`, `${FACTION_INFO[f].name} failed to pay the bond coupon! Their value drops by half.`), 'bad');
      }
    }
    if (fs.treasury < 0) {
      fs.morale = Math.max(5, fs.morale - 2);
      fs.troops = Math.max(20, fs.troops - 1);
      if (s.day % 3 === 0) chron(s, 'WAR', L(`${FACTION_INFO[f].short}: žold se nevyplácí, vojáci dezertují.`, `${FACTION_INFO[f].short}: pay isn't coming, soldiers are deserting.`), 'warn');
    }
    // Faction memory decays
    fs.recentFailures = Math.max(0, fs.recentFailures - 0.34);
    s.flags[`deliv_${f}`] = Math.round((s.flags[`deliv_${f}`] ?? 0) * 0.6);
  }
}

function driftRelations(s: GameState) {
  for (const f of ['EMPIRE', 'ALLIANCE'] as Faction[]) {
    const fs = s.factions[f];
    const enemy = enemyOf(f);
    // Suspicion fades slowly
    fs.suspicion = Math.max(0, fs.suspicion - (1 + mod(s, 'suspDecay')));
    // High trust is hard to keep
    if (fs.trust > 60) fs.trust -= (0.3 + (fs.trust - 60) * 0.08) * less(s, 'trustKeep', 0.5);
    // Jealousy: if the player feeds the enemy much more than us
    const mine = s.flags[`deliv_${f}`] ?? 0;
    const theirs = s.flags[`deliv_${enemy}`] ?? 0;
    if (theirs > mine * 2 + 300) fs.trust = Math.max(0, fs.trust - 1.5);
    // A strong rival gives the armies an alternative to you.
    if (fs.trust > 40) fs.trust -= rivalTrustDrain(s);
    // War momentum fades very slowly on its own.
    if (fs.edge) fs.edge *= BATTLE.edgeDecay;
  }
  s.flags.blackMarketHeat = (s.flags.blackMarketHeat ?? 0) * 0.6;
}

function expireContracts(s: GameState) {
  for (const c of [...s.contracts]) {
    if (c.deadlineDay >= s.day) continue;
    s.contracts = s.contracts.filter((x) => x.id !== c.id);
    const missing = c.qty - c.delivered;
    if (missing <= 0) continue;
    // Unsigned offers and express requests simply lapse.
    if (!c.accepted || c.express) continue;
    const penalty = Math.min(9, 3 + missing * 1.5) * (c.delivered > 0 ? 0.6 : 1);
    s.factions[c.faction].trust = Math.max(0, s.factions[c.faction].trust - penalty);
    chron(s, 'TRADE', L(`Propadla zakázka ${FACTION_INFO[c.faction].short}: ${CATALOG[c.itemId].name} (chybí ${missing} ks, důvěra −${penalty.toFixed(0)}).`, `Order lapsed for ${FACTION_INFO[c.faction].short}: ${CATALOG[c.itemId].name} (${missing} pcs missing, trust −${penalty.toFixed(0)}).`), 'bad');
  }
  s.intel = s.intel.filter((i) => i.expiresDay >= s.day);
}

function regroup(s: GameState) {
  for (const f of ['EMPIRE', 'ALLIANCE'] as Faction[]) {
    const fs = s.factions[f];
    const recruit = Math.min(100 - fs.troops, 10);
    if (recruit > 0 && fs.treasury > recruit * 25) {
      fs.troops += recruit;
      fs.treasury -= recruit * 25;
    }
    // Militia: a threatened homeland raises levies for free.
    const threat = 3 - Math.abs(s.operation.nodeId - CAPITAL[f]);
    if (threat > 0) fs.troops = Math.min(110, fs.troops + threat * 4);
    // Morale drifts back toward the 70 baseline between operations.
    fs.morale += (70 - fs.morale) * 0.35;
  }
}

/** Ends the current day: battle, production, economy, AI, events, endings. Pure. */
export function endDay(state: GameState): ActionResult {
  if (state.ending) return fail(state, L('Hra skončila.', "The game is over."));
  if (state.pendingEventId) return fail(state, L('Nejprve rozhodněte o události dne.', "First decide on today's event."));
  const s = clone(state);
  const log: string[] = [];

  // Today's goals pay out in the evening, before wages.
  for (const m of mutDailyResolve(s)) chron(s, 'FINANCE', m, 'good');

  // Close today's ledger: wages are paid at the end of the day.
  const wages = dailyWages(s);
  s.gold -= wages;
  s.todayLedger.expenses += wages;
  s.todayLedger.items.push({ label: L('Mzdy, nájem, stráže a údržba', "Wages, rent, guards and upkeep"), amount: -wages });

  if (s.lastStand) {
    const r = mutResolveLastStand(s);
    for (const l of r.lines) chron(s, 'WAR', l, 'warn');
    if (r.fallen) setEnding(s, 'LAST_STAND_FALLEN');
    else if (r.survived) setEnding(s, 'LAST_STAND_SURVIVED');
  } else {
    // War: regroup or battle
    const op = s.operation;
    if (op.regroupDays > 0) {
      op.regroupDays -= 1;
      regroup(s);
      if (op.regroupDays === 0)
        chron(s, 'WAR', L(`${FACTION_INFO[op.attacker].name} zahajuje operaci: ${nodes(s)[op.nodeId].name} (${op.stages.length} dny).`, `${FACTION_INFO[op.attacker].name} launches an operation: ${nodes(s)[op.nodeId].name} (${op.stages.length} days).`), 'neutral');
    } else {
      const report = mutResolveBattleDay(s);
      mutTrackBattle(s, report);
      const shattered = report.lines.filter((l) => l.tone === 'sabotage' && (l.text.includes('stopy síry') || l.text.includes('Traces of sulfur')));
      if (shattered.length) {
        s.flags.lastShatterDay = s.day;
        const victim = shattered[0].side;
        s.flags.lastShatterFaction = victim === 'ALLIANCE' ? 1 : 0;
      }
      const { outcome, capitalFallen } = mutAdvanceOperation(s);
      if (outcome) {
        report.outcome = outcome;
        const n = nodes(s)[report.nodeId].name;
        const att = FACTION_INFO[report.attacker].short;
        if (outcome === 'CAPTURED') chron(s, 'WAR', L(`${att} dobylo uzel ${n}! Fronta se posouvá.`, `${att} captured node ${n}! The front moves.`), 'warn');
        else if (outcome === 'REPELLED') chron(s, 'WAR', L(`Útok ${att} u ${n} odražen. Obránci přecházejí do protiútoku.`, `The ${att} attack at ${n} was repulsed. The defenders counter-attack.`), 'warn');
        else chron(s, 'WAR', L(`Pat u ${n}. Obě armády krvácí v zákopech.`, `Stalemate at ${n}. Both armies bleed in the trenches.`), 'neutral');
        const sacked =
          outcome === 'CAPTURED' ? mutMaybeReplaceGeneral(s, enemyOf(report.attacker), 0.3) : outcome === 'REPELLED' ? mutMaybeReplaceGeneral(s, report.attacker, 0.2) : null;
        if (sacked) chron(s, 'WAR', sacked, 'warn');
        for (const dd of mutOperationDeed(s, report, outcome)) chron(s, 'WAR', dd.text, dd.tone);
      }
      s.reports.push(report);
      if (s.reports.length > 30) s.reports.shift();
      mutResolveBet(s, report);
      if (capitalFallen) {
        setEnding(s, 'ABYSS_CAPITAL', L(`Padlo ${nodes(s)[CAPITAL[capitalFallen]].name}.`, `${nodes(s)[CAPITAL[capitalFallen]].name} has fallen.`));
      }
    }
  }

  // Ledger closes
  s.ledger.push(s.todayLedger);
  if (s.ledger.length > 50) s.ledger.shift();

  if (s.gold < 0 && !s.ending) setEnding(s, 'ABYSS_BANKRUPT', L(`Dluh: ${Math.abs(Math.round(s.gold))} zl.`, `Debt: ${Math.abs(Math.round(s.gold))} g.`));

  // ---- New day begins
  s.day += 1;
  s.todayLedger = newLedger(s.day);
  produce(s);
  progressResearch(s);
  for (const m of mutProgressSkill(s)) chron(s, 'WORKSHOP', m, 'good');
  expireContracts(s);
  for (const m of mutRivalDay(s)) chron(s, 'TRADE', m, 'warn');
  if (!s.lastStand) factionFinances(s);
  for (const m of mutCheckExposure(s)) chron(s, 'INTRIGUE', m, 'bad');
  driftRelations(s);
  for (const m of mutCheckDesertion(s)) chron(s, 'INTRIGUE', m, 'bad');
  s.weather = s.weatherForecast;
  s.weatherForecast = rollWeather(s, s.day + 1, s.weather);
  mutUpdatePrices(s);
  applyPendingEffects(s);
  if (!s.ending && !s.lastStand) for (const m of mutTwistDay(s)) chron(s, 'WAR', m, 'warn');
  if (!s.ending && !s.lastStand) {
    const line = mutDailyStart(s);
    if (line) chron(s, 'FINANCE', line, 'neutral');
  }
  s.balanceLog = [...(s.balanceLog ?? []), { day: s.day, v: Math.round(warTension(s).pressure * 1000) / 1000 }].slice(-90);
  if (!s.ending) {
    const priv = mutPayPrivilege(s);
    if (priv) chron(s, 'FINANCE', priv, (priv.startsWith('Výsada vítěze zanikla') || priv.startsWith("The winner's privilege has lapsed")) ? 'warn' : 'good');
    const made = mutSitesProduce(s);
    if (made) chron(s, 'TRADE', made, (made.includes('Stojí') || made.includes('Idle:')) ? 'warn' : 'good');
    for (const m of mutSkillMorning(s)) chron(s, 'FINANCE', m, 'good');
    const shop = mutLabourerShop(s);
    if (shop) chron(s, 'TRADE', shop, 'neutral');
    mutTownDay(s);
  }
  if (!s.ending && s.day <= s.maxDays) {
    const created = mutGenerateContracts(s);
    harvestIntel(s, created.map((c) => ({ f: c.faction, item: c.itemId })));
    // Refresh master pool occasionally
    s.pendingEventId = rollEvent(s);
    if (s.pendingEventId) s.eventHistory[s.pendingEventId] = s.day;
  }
  if (s.gold < 0 && !s.ending) setEnding(s, 'ABYSS_BANKRUPT', L(`Dluh: ${Math.abs(Math.round(s.gold))} zl.`, `Debt: ${Math.abs(Math.round(s.gold))} g.`));
  checkEndings(s);
  mutRecordWorth(s, netWorth(s));
  if (s.ending && ['TYCOON', 'SURVIVOR', 'PEACE', 'SHADOW', 'LAST_STAND_SURVIVED', 'HERO', 'PUPPETEER', 'BARON'].includes(s.ending)) {
    const sg = mutSettleSecret(s);
    if (sg) chron(s, 'FINANCE', sg, s.secretGoal?.done ? 'good' : 'neutral');
  }
  s.stats.peakGold = Math.max(s.stats.peakGold, s.gold);
  const last = s.reports[s.reports.length - 1];
  if (last && last.day === state.day) log.push(last.lines[0]?.text ?? '');
  return { state: s, ok: true, message: log.join(' ') || L(`Den ${s.day} začíná.`, `Day ${s.day} begins.`) };
}

// ---------------------------------------------------------------- forecasts for UI

/** Rough current power estimate of both sides for today's stage (no RNG, no side effects). */
export function forecastBattle(state: GameState): { attacker: Faction; att: number; def: number } {
  const s = clone(state);
  const op = s.operation;
  const stage = op.regroupDays > 0 ? op.stages[0] : currentStage(op);
  const node = nodes(s)[op.nodeId];
  const calc = (f: Faction, defending: boolean) => {
    const fs = s.factions[f];
    const gm = gmods(s, f);
    let p = BATTLE.baseTroops * (fs.troops / 100) * (fs.morale / 100) * (defending ? node.defenseBonus : 1) * (1 + (fs.edge ?? 0)) * (defending ? gm.defense : gm.attack);
    for (const l of s.arsenal.filter((x) => x.owner === f)) {
      const d = CATALOG[l.itemId];
      const ctx =
        (d.phaseMultipliers[stage] ?? 1) *
        (d.terrainMultipliers[node.terrain] ?? 1) *
        (d.weatherMultipliers[s.weather] ?? 1) *
        (d.roleMultipliers[defending ? 'DEFENSE' : 'ATTACK'] ?? 1);
      p += d.basePower * l.fqty * ctx * QUALITY_INFO[l.quality].powerMult * (l.sabotage === 'OFF_BALANCE' ? 0.75 : 1);
    }
    return Math.round(p);
  };
  return { attacker: op.attacker, att: calc(op.attacker, false), def: calc(enemyOf(op.attacker), true) };
}

// ---------------------------------------------------------------- Sázková kancelář

export const BETTING = {
  stakes: [50, 100, 250, 500],
  /** The bookmaker keeps a cut of every price. */
  margin: 0.88,
  minOdds: 1.05,
  /** Sámo takes no bets on a side that almost surely wins. */
  maxChance: 0.85,
  maxOdds: 5,
  /** A stake this big gets talked about in the camp you bet against. */
  rumourStake: 250,
  rumourSuspicion: 4,
};

/** Chance that `side` wins today's battle day, from the current forecast (battle noise is ±7 uniform). */
export function betChance(s: GameState, side: Faction): number {
  let pAtt = betCache.get(s);
  if (pAtt === undefined) {
    // Run the real battle calculation on a throwaway copy: the powers are what the armies will
    // bring tonight if nothing changes; only the ±noise roll is left to chance.
    const c = clone(s);
    const rep = mutResolveBattleDay(c);
    const delta = (rep.powerAttacker - rep.powerDefender) * BATTLE.progressPerPower;
    pAtt = Math.max(0.04, Math.min(0.96, (BATTLE.noise + delta) / (2 * BATTLE.noise)));
    betCache.set(s, pAtt);
  }
  return side === s.operation.attacker ? pAtt : 1 - pAtt;
}
const betCache = new WeakMap<GameState, number>();

/** Payout multiplier the bookmaker offers on `side` right now. */
export function betOdds(s: GameState, side: Faction): number {
  const o = BETTING.margin / betChance(s, side);
  return Math.round(Math.max(BETTING.minOdds, Math.min(BETTING.maxOdds, o)) * 100) / 100;
}

export function canBet(s: GameState): boolean {
  return !s.lastStand && !s.ending && s.operation.regroupDays === 0 && !(s.bet && s.bet.day === s.day);
}

/** Bet on which side gets the upper hand in today's battle. Odds are fixed when the bet is placed. */
export function placeBet(state: GameState, side: Faction, stake: number): ActionResult {
  return act(state, (d) => {
    requirePath(d, 'BANKER');
    if (d.operation.regroupDays > 0 || d.lastStand) throw new Error(L('Dnes se nebojuje, sázková kancelář je zavřená.', 'There is no battle today, the bookmaker is closed.'));
    if (d.bet && d.bet.day === d.day) throw new Error(L('Na dnešní bitvu už jste vsadili.', 'You have already bet on today\'s battle.'));
    if (!BETTING.stakes.includes(stake)) throw new Error(L('Neplatná sázka.', 'Invalid stake.'));
    if (d.gold < stake) throw new Error(L(`Na sázku ${stake} zl. nemáte.`, `You don't have ${stake} g for the stake.`));
    if (betChance(d, side) > BETTING.maxChance) throw new Error(L('Na jistotu Sámo sázky nebere.', 'Sámo takes no bets on a sure thing.'));
    const odds = betOdds(d, side);
    d.gold -= stake;
    d.todayLedger.expenses += stake;
    d.todayLedger.items.push({ label: L(`Sázka na ${FACTION_INFO[side].short}`, `Bet on the ${FACTION_INFO[side].short}`), amount: -stake });
    d.bet = { day: d.day, side, stake, odds };
    d.flags.betsPlaced = (d.flags.betsPlaced ?? 0) + 1;
    const other = enemyOf(side);
    let msg = L(`Sámo zapsal sázku: ${stake} zl. na ${FACTION_INFO[side].short} při kurzu ${odds.toFixed(2)}. Výhra ${Math.round(stake * odds)} zl.`, `Sámo wrote down the bet: ${stake} g on the ${FACTION_INFO[side].short} at odds of ${odds.toFixed(2)}. Pays ${Math.round(stake * odds)} g.`);
    if (stake >= BETTING.rumourStake) {
      d.factions[other].suspicion = Math.min(100, d.factions[other].suspicion + BETTING.rumourSuspicion);
      msg += L(` V táboře ${FACTION_INFO[other].short} se proslýchá, že sázíte proti nim (+${BETTING.rumourSuspicion} podezření).`, ` Word gets round the ${FACTION_INFO[other].short} camp that you bet against them (+${BETTING.rumourSuspicion} suspicion).`);
    }
    chron(d, 'FINANCE', msg, 'neutral');
    return msg;
  });
}

/** After the battle: pay out or lose today's bet. Mutates. */
function mutResolveBet(s: GameState, report: import("./types").BattleReport) {
  const b = s.bet;
  if (!b || b.day !== s.day) return;
  const attWon = report.progressAfter > report.progressBefore;
  const winner: Faction = attWon ? report.attacker : enemyOf(report.attacker);
  s.bet = undefined;
  if (winner === b.side) {
    const win = Math.round(b.stake * b.odds * (1 + mod(s, 'bet')));
    s.gold += win;
    s.todayLedger.income += win;
    s.todayLedger.items.push({ label: L(`Výhra v sázce (${FACTION_INFO[b.side].short})`, `Bet won (${FACTION_INFO[b.side].short})`), amount: win });
    s.flags.betsWon = (s.flags.betsWon ?? 0) + 1;
    chron(s, 'FINANCE', L(`🎲 Sázka vyšla! ${FACTION_INFO[b.side].short} dnes získalo navrch a Sámo vyplatil ${win} zl.`, `🎲 The bet came off! The ${FACTION_INFO[b.side].short} got the upper hand today and Sámo paid out ${win} g.`), 'good');
  } else {
    chron(s, 'FINANCE', L(`🎲 Sázka propadla: navrch získalo ${FACTION_INFO[winner].short}. ${b.stake} zl. zůstává Sámovi.`, `🎲 The bet was lost: the ${FACTION_INFO[winner].short} got the upper hand. Sámo keeps the ${b.stake} g.`), 'bad');
  }
}

export function exportSave(state: GameState): string {
  return JSON.stringify({ game: 'balance-of-iron', version: SAVE_VERSION, state }, null, 0);
}

export function importSave(json: string): GameState {
  const parsed = JSON.parse(json) as { game?: string; version?: number; state?: GameState };
  if (parsed.game !== 'balance-of-iron' || !parsed.state) throw new Error(L('Soubor není uložená hra Balance of Iron.', "The file is not a saved Balance of Iron game."));
  const st = parsed.state;
  if (typeof st.day !== 'number' || !st.factions || !st.workshops) throw new Error(L('Poškozená uložená hra.', "Corrupted save."));
  return migrateSave(st);
}

/** Upgrades saves from older versions in place (missing systems get defaults). */
export function migrateSave(st: GameState): GameState {
  const s = st as GameState & Partial<Pick<GameState, 'difficulty' | 'rival'>>;
  if (!s.difficulty) s.difficulty = 'MASTER';
  if (!s.rival) s.rival = initialRival();
  if (!s.labourer) s.labourer = newLabourer();
  s.stats = Object.assign({ confiscated: 0, blackMarketSales: 0 }, s.stats);
  // Weather was removed from the game.
  s.weather = 'CLEAR';
  s.weatherForecast = 'CLEAR';
  // Masters were retired: anyone who had one keeps their speed as Quick hands.
  const hadSkills = !!s.skills;
  s.skills = normalizeSkills(s.skills);
  if (!hadSkills && s.masters?.length) s.skills.known.push('ARMS_R');
  s.masters = [];
  s.masterPool = [];
  for (const w of Object.values(s.workshops)) w.masterId = null;
  s.version = SAVE_VERSION;
  return s;
}

export { RIVAL };
