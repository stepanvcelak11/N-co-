// Balance of Iron — main simulation. All exported actions are pure: (state, args) → new state.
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
  NODES,
  createOperation,
  currentStage,
  enemyOf,
  mutAdvanceOperation,
  mutResolveBattleDay,
  rollWeather,
} from './campaign';
import { ECONOMY, generateMaster, mutGenerateContracts, mutUpdatePrices } from './economy';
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
import { DIFFICULTY, diff } from './difficulty';
import { INSPECTION, RIVAL, initialRival, inspectorName, mutBlackMarketSell, mutRivalDay, mutSabotageRival, rivalTrustDrain, rollInspection } from './rival';
import { chance, randRange } from './rng';
import { warTension } from './advisor';
import { mutPayPrivilege } from './privilege';
import { SITES, SITE_MAX, mutSitesProduce, siteLevel, sitesUpkeep } from './sites';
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
  WorkshopId,
} from './types';
import { RESOURCES, WORKSHOPS } from './types';
import { LABOURER_WAGE, STARTING_TECH, TECH_BY_ITEM, isKnown, workshopOpen, mutLabourerShop, newLabourer, researchCost, researchDays, techState } from './tech';

export const SAVE_VERSION = 2;

export const VICTORY = {
  tycoonNetWorth: 25000,
  peaceTreasury: 300,
  peaceNode: 3,
  shadowTrust: 90,
  shadowBonds: 15000,
};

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
  if (state.ending) return fail(state, 'Hra skončila.');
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

export function createInitialState(seed = Date.now() % 2147483647, difficulty: DifficultyId = 'MASTER', opts: { tutorial?: boolean; allTech?: boolean } = {}): GameState {
  if (opts.tutorial) difficulty = 'APPRENTICE';
  const startGold = DIFFICULTY[difficulty].startGold;
  const s: GameState = {
    version: SAVE_VERSION,
    seed,
    rng: seed | 0,
    day: 1,
    maxDays: opts.tutorial ? TRIAL_DAYS : 45,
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
  // One starting master + pool of candidates (one per workshop + extras)
  const starter = generateMaster(s, 'FORGE');
  starter.loyalty = 70;
  starter.sympathy = 'NEUTRAL';
  starter.name = 'Hanuš Kladivo';
  starter.trait = 'STEADY';
  starter.bio = 'Starý mistr vaší rodiny. Kul ještě pro vašeho otce.';
  s.masters.push(starter);
  s.workshops.FORGE.masterId = starter.id;
  for (const ws of ['CARPENTRY', 'ALCHEMY', 'LOGISTICS', 'FORGE'] as WorkshopId[]) s.masterPool.push(generateMaster(s, ws));
  s.masterPool.push(generateMaster(s));
  for (const r of RESOURCES) {
    // seed a little price history so sparklines aren't empty
    for (let i = 0; i < 6; i++) s.priceHistory[r].push(Math.round(RESOURCE_INFO[r].basePrice * randRange(s, 0.92, 1.1)));
  }
  mutUpdatePrices(s);
  const created = mutGenerateContracts(s);
  harvestIntel(s, created.map((c) => ({ f: c.faction, item: c.itemId })));
  const sc = mutApplyScenario(s);
  chron(s, 'WAR', `Válka vstupuje do 3. roku. ${sc.title}: ${FACTION_INFO[sc.favored].name} má převahu a chystá útok na ${NODES[s.operation.nodeId].name}.`, 'warn');
  chron(s, 'WORKSHOP', 'Zdědili jste manufakturu U Kovadliny v Železném Brodě. Mistr Hanuš drží kovárnu.', 'neutral');
  return s;
}

function harvestIntel(s: GameState, orders: { f: Faction; item: ItemId }[]) {
  for (const o of orders) {
    if (!CATALOG[o.item].strategic) continue;
    const shard = mutCreateIntel(s, o.f, o.item);
    if (shard) chron(s, 'INTRIGUE', `Zpravodajský střípek: ${shard.text}`, 'neutral');
  }
}

// ---------------------------------------------------------------- derived values

export function capacityOf(s: GameState, ws: WorkshopId): number {
  return WORKSHOP_CAPACITY[s.workshops[ws].level];
}

export function masterOf(s: GameState, ws: WorkshopId) {
  const id = s.workshops[ws].masterId;
  return id ? s.masters.find((m) => m.id === id) : undefined;
}

export function bondValue(s: GameState): number {
  return (['EMPIRE', 'ALLIANCE'] as Faction[]).reduce((sum, f) => {
    const fs = s.factions[f];
    return sum + fs.bondsHeld * (fs.defaulted ? 0.5 : 1);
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
  return Math.round(s.masters.reduce((a, m) => a + m.dailyWage, 0) * diff(s).wageMult) + ECONOMY.workshopRent + s.guards * ECONOMY.guardWage + (s.labourer?.hired ? LABOURER_WAGE : 0) + sitesUpkeep(s);
}

export function factionIncome(s: GameState, f: Faction): number {
  return ECONOMY.treasuryBaseIncome + NODES.reduce((sum, n) => sum + (s.nodeOwner[n.id] === f ? n.income : 0), 0);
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
    if (qty <= 0) throw new Error('Neplatné množství.');
    const cost = d.prices[res] * qty;
    if (d.gold < cost) throw new Error(`Nedostatek zlata (${cost} zl.).`);
    d.gold -= cost;
    d.materials[res] += qty;
    d.todayLedger.expenses += cost;
    d.todayLedger.items.push({ label: `Nákup: ${RESOURCE_INFO[res].name} ×${qty}`, amount: -cost });
    d.flags[`pressure_${res}`] = (d.flags[`pressure_${res}`] ?? 0) + Math.max(0, qty - 4);
    return `Nakoupeno ${qty}× ${RESOURCE_INFO[res].name} za ${cost} zl.`;
  });
}

export function sellMaterial(state: GameState, res: Resource, qty: number): ActionResult {
  return act(state, (d) => {
    if (qty <= 0 || d.materials[res] < qty) throw new Error('Nemáte tolik suroviny.');
    const gain = Math.floor(d.prices[res] * ECONOMY.sellBackRatio * qty);
    d.gold += gain;
    d.materials[res] -= qty;
    d.todayLedger.income += gain;
    d.todayLedger.items.push({ label: `Prodej: ${RESOURCE_INFO[res].name} ×${qty}`, amount: gain });
    return `Prodáno ${qty}× ${RESOURCE_INFO[res].name} za ${gain} zl.`;
  });
}

// ---------------------------------------------------------------- research & labourer

export function startResearch(state: GameState, itemId: ItemId): ActionResult {
  return act(state, (d) => {
    if (!d.tech) throw new Error('Všechny recepty už znáte.');
    const st = techState(d, itemId);
    if (st === 'known') throw new Error('Tento recept už znáte.');
    if (d.tech.researching) throw new Error(`Rýsovna už pracuje na: ${CATALOG[d.tech.researching.item].name}.`);
    if (st === 'locked') {
      const miss = TECH_BY_ITEM[itemId].requires.filter((r) => !isKnown(d, r)).map((r) => CATALOG[r].short);
      throw new Error(`Nejprve vyviňte: ${miss.join(', ')}.`);
    }
    const cost = researchCost(d, itemId);
    if (d.gold < cost) throw new Error(`Vývoj stojí ${cost} zl.`);
    const days = researchDays(d, itemId);
    d.gold -= cost;
    d.todayLedger.expenses += cost;
    d.todayLedger.items.push({ label: `Vývoj: ${CATALOG[itemId].short}`, amount: -cost });
    d.tech.researching = { item: itemId, daysLeft: days, daysTotal: days, boosted: !!d.workshops[CATALOG[itemId].workshop].masterId };
    return `Rýsovna začíná vyvíjet: ${CATALOG[itemId].name} (${days} ${days === 1 ? 'den' : days < 5 ? 'dny' : 'dní'}).`;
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
  chron(s, 'WORKSHOP', `Rýsovna dokončila vývoj: ${CATALOG[r.item].name}.${first ? ` Otevírá se ${WORKSHOP_INFO[ws].name}!` : ''}`, 'good');
}

export function buildSite(state: GameState, res: Resource): ActionResult {
  return act(state, (d) => {
    const lvl = siteLevel(d, res);
    if (lvl >= SITE_MAX) throw new Error(`${SITES[res].name} je na maximu.`);
    const cost = SITES[res].cost[lvl];
    if (d.gold < cost) throw new Error(`Stavba stojí ${cost} zl.`);
    d.gold -= cost;
    d.todayLedger.expenses += cost;
    d.todayLedger.items.push({ label: `Rozšíření: ${SITES[res].name}`, amount: -cost });
    d.sites = { ...(d.sites ?? {}), [res]: lvl + 1 };
    const out = (lvl + 1) * SITES[res].out;
    return lvl === 0
      ? `${SITES[res].name} postaven. Každé ráno +${out} ${RESOURCE_INFO[res].name.toLowerCase()} (údržba ${SITES[res].upkeep} zl./den).`
      : `${SITES[res].name} rozšířen na úroveň ${lvl + 1}: +${out}/den.`;
  });
}

export const GUARD_HIRE = 90;

export function hireGuard(state: GameState): ActionResult {
  return act(state, (d) => {
    if (d.guards >= 6) throw new Error('Víc stráží se do dílny nevejde (max 6).');
    if (d.gold < GUARD_HIRE) throw new Error(`Závdavek strážného je ${GUARD_HIRE} zl.`);
    d.gold -= GUARD_HIRE;
    d.todayLedger.expenses += GUARD_HIRE;
    d.todayLedger.items.push({ label: 'Žoldnéř — závdavek', amount: -GUARD_HIRE });
    d.guards += 1;
    return `Strážný najat (${ECONOMY.guardWage} zl./den). Stráží teď ${d.guards}.`;
  });
}

export function dismissGuard(state: GameState): ActionResult {
  return act(state, (d) => {
    if (d.guards <= 0) throw new Error('Žádnou stráž nemáte.');
    d.guards -= 1;
    return `Strážný propuštěn. Stráží zbývá ${d.guards}.`;
  });
}

export function hireLabourer(state: GameState): ActionResult {
  return act(state, (d) => {
    d.labourer = d.labourer ?? newLabourer();
    if (d.labourer.hired) throw new Error('Nádeníka už máte.');
    d.labourer.hired = true;
    return `Nádeník Vojta nastoupil (${LABOURER_WAGE} zl./den). Každé ráno doplní suroviny podle vašeho seznamu.`;
  });
}

export function dismissLabourer(state: GameState): ActionResult {
  return act(state, (d) => {
    if (!d.labourer?.hired) throw new Error('Žádného nádeníka nemáte.');
    d.labourer.hired = false;
    return 'Nádeník propuštěn. Suroviny si zase nakupujete sami.';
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
    if (def.workshop !== req.workshop) throw new Error('Tento výrobek patří do jiné dílny.');
    if (!isKnown(d, req.itemId)) throw new Error(`${def.name}: recept zatím neznáte — vyviňte ho v Rýsovně.`);
    const cap = capacityOf(d, req.workshop);
    if (req.qty < 1 || req.qty > cap) throw new Error(`Dílna zvládne ${cap} ks na zakázku.`);
    if (d.workshops[req.workshop].queue.length >= 3) throw new Error('Fronta dílny je plná (max. 3 zakázky).');
    if (req.sabotage !== 'NONE' && !req.intendedFor) throw new Error('U sabotáže určete, pro koho je šarže určena.');
    const mats = scaledMaterials(req.itemId, req.quality, req.sabotage, req.qty);
    for (const [r, n] of Object.entries(mats) as [Resource, number][]) {
      if (d.materials[r] < n) throw new Error(`Chybí ${RESOURCE_INFO[r].name}: potřeba ${n}, máte ${d.materials[r]}.`);
    }
    for (const [r, n] of Object.entries(mats) as [Resource, number][]) d.materials[r] -= n;
    const master = masterOf(d, req.workshop);
    let days = def.productionDays;
    let shortened = false;
    if (master && days > 1 && chance(d, master.speedBonus)) {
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
    let msg = `Zadáno: ${lotName(req.itemId, req.quality)} ×${req.qty} (${days} ${days === 1 ? 'den' : 'dny'}).`;
    if (shortened) msg += ` ${master!.name} slibuje práci o den dřív.`;
    if (friction) msg += ` ${friction}`;
    if (req.sabotage !== 'NONE') chron(d, 'WORKSHOP', `Tajná zakázka: ${lotName(req.itemId, req.quality)} se skrytou vadou (${SABOTAGE_INFO[req.sabotage].name}).`, 'warn');
    return msg;
  });
}

/** How long a batch run would take in a workshop, counting what is already queued. */
export function productionPlan(s: GameState, ws: WorkshopId, itemId: ItemId, qty: number) {
  const cap = capacityOf(s, ws);
  const w = s.workshops[ws];
  const batches = Math.max(1, Math.ceil(qty / cap));
  const freeSlots = Math.max(0, 3 - w.queue.length);
  const busy = w.queue.reduce((a, o) => a + o.daysRemaining, 0) + Math.max(0, w.blockedUntil - s.day);
  const finishDay = s.day + busy + batches * CATALOG[itemId].productionDays;
  return { cap, batches, freeSlots, busy, finishDay, fits: batches <= freeSlots, maxQty: cap * freeSlots };
}

/** Splits a larger order into batches of the workshop's capacity (each takes a queue slot). */
export function enqueueBatches(state: GameState, req: ProductionRequest): ActionResult {
  const cap = capacityOf(state, req.workshop);
  if (req.qty <= cap) return enqueueProduction(state, req);
  const plan = productionPlan(state, req.workshop, req.itemId, req.qty);
  if (!plan.fits) return fail(state, `Na ${req.qty} ks potřebujete ${plan.batches} dávky po ${cap} ks, ale ve frontě jsou volná místa jen ${plan.freeSlots}.`);
  const mats = scaledMaterials(req.itemId, req.quality, req.sabotage, req.qty);
  for (const [r, n] of Object.entries(mats) as [Resource, number][]) {
    if (state.materials[r] < n) return fail(state, `Chybí ${RESOURCE_INFO[r].name}: potřeba ${n}, máte ${state.materials[r]}.`);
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
  const days = plan.batches * CATALOG[req.itemId].productionDays;
  return { state: cur, ok: true, message: `Zadáno ${req.qty}× ${CATALOG[req.itemId].short} ve ${plan.batches} dávkách — poslední hotová za ${plan.busy + days} ${plan.busy + days === 1 ? 'den' : plan.busy + days < 5 ? 'dny' : 'dní'}.` };
}

export function cancelOrder(state: GameState, ws: WorkshopId, orderId: number): ActionResult {
  return act(state, (d) => {
    const q = d.workshops[ws].queue;
    const idx = q.findIndex((o) => o.id === orderId);
    if (idx < 0) throw new Error('Zakázka nenalezena.');
    const o = q[idx];
    const started = idx === 0 && o.daysRemaining < o.daysTotal;
    const mats = scaledMaterials(o.itemId, o.quality, o.sabotage, o.qty);
    const refund = started ? 0.5 : 1;
    for (const [r, n] of Object.entries(mats) as [Resource, number][]) d.materials[r] += Math.floor(n * refund);
    q.splice(idx, 1);
    return started ? 'Zakázka zrušena, polovina surovin zachráněna.' : 'Zakázka zrušena, suroviny vráceny.';
  });
}

export function upgradeWorkshop(state: GameState, ws: WorkshopId): ActionResult {
  return act(state, (d) => {
    const w = d.workshops[ws];
    if (w.level >= 3) throw new Error('Dílna je na maximu.');
    const cost = WORKSHOP_INFO[ws].upgradeCost[w.level];
    if (d.gold < cost) throw new Error(`Rozšíření stojí ${cost} zl.`);
    d.gold -= cost;
    d.todayLedger.expenses += cost;
    d.todayLedger.items.push({ label: `Rozšíření: ${WORKSHOP_INFO[ws].name}`, amount: -cost });
    w.level += 1;
    chron(d, 'WORKSHOP', `${WORKSHOP_INFO[ws].name} rozšířena na úroveň ${w.level} (${WORKSHOP_CAPACITY[w.level]} ks na zakázku).`, 'good');
    return `${WORKSHOP_INFO[ws].name}: kapacita ${WORKSHOP_CAPACITY[w.level]} ks.`;
  });
}

// ---------------------------------------------------------------- masters

export function hireMaster(state: GameState, masterId: string): ActionResult {
  return act(state, (d) => {
    const m = d.masterPool.find((x) => x.id === masterId);
    if (!m) throw new Error('Kandidát nenalezen.');
    const w = d.workshops[m.specialty];
    if (w.masterId) throw new Error(`${WORKSHOP_INFO[m.specialty].name} už mistra má.`);
    const researchingHere = d.tech?.researching && CATALOG[d.tech.researching.item].workshop === m.specialty;
    if (!workshopOpen(d, m.specialty) && !researchingHere)
      throw new Error(`${WORKSHOP_INFO[m.specialty].name} je zavřená. Nejdřív v Rýsovně vyviňte její první recept (mistr pak vývoj zkrátí o den).`);
    const fee = m.dailyWage * 3;
    if (d.gold < fee) throw new Error(`Nástupné je ${fee} zl.`);
    d.gold -= fee;
    d.todayLedger.expenses += fee;
    d.todayLedger.items.push({ label: `Nástupné: ${m.name}`, amount: -fee });
    d.masterPool = d.masterPool.filter((x) => x.id !== masterId);
    d.masters.push(m);
    w.masterId = m.id;
    const rs = d.tech?.researching;
    if (rs && CATALOG[rs.item].workshop === m.specialty && !rs.boosted && rs.daysLeft > 1) {
      rs.daysLeft -= 1;
      rs.boosted = true;
    }
    chron(d, 'WORKSHOP', `${m.name} ${m.female ? 'nastoupila' : 'nastoupil'} do dílny ${WORKSHOP_INFO[m.specialty].name}.`, 'good');
    return `${m.name} ${m.female ? 'přijata' : 'přijat'}. Nástupné ${fee} zl.`;
  });
}

export function dismissMaster(state: GameState, masterId: string): ActionResult {
  return act(state, (d) => {
    const m = d.masters.find((x) => x.id === masterId);
    if (!m) throw new Error('Mistr nenalezen.');
    d.masters = d.masters.filter((x) => x.id !== masterId);
    for (const w of Object.values(d.workshops)) if (w.masterId === masterId) w.masterId = null;
    // Disgruntled ex-masters talk
    if (m.loyalty < 40 && m.sympathy !== 'NEUTRAL') {
      d.factions[m.sympathy].suspicion = Math.min(100, d.factions[m.sympathy].suspicion + 8);
      chron(d, 'INTRIGUE', `${m.name} ${m.female ? 'odešla rozhořčená' : 'odešel rozhořčený'} a mluví v krčmách (+8 podezření ${FACTION_INFO[m.sympathy].short}).`, 'warn');
    }
    return `${m.name} ${m.female ? 'propuštěna' : 'propuštěn'}.`;
  });
}

export function payBonus(state: GameState, masterId: string): ActionResult {
  return act(state, (d) => {
    const m = d.masters.find((x) => x.id === masterId);
    if (!m) throw new Error('Mistr nenalezen.');
    const cost = 150;
    if (d.gold < cost) throw new Error('Prémie stojí 150 zl.');
    d.gold -= cost;
    d.todayLedger.expenses += cost;
    d.todayLedger.items.push({ label: `Prémie: ${m.name}`, amount: -cost });
    const gain = m.trait === 'GREEDY' ? 22 : 15;
    m.loyalty = Math.min(100, m.loyalty + gain);
    return `${m.name}: loajalita +${gain}.`;
  });
}

// ---------------------------------------------------------------- deliveries & diplomacy

export function deliver(state: GameState, contractId: number, lotId: number, qty?: number): ActionResult {
  return act(state, (d) => {
    const c = d.contracts.find((x) => x.id === contractId);
    if (!c) throw new Error('Zakázka nenalezena.');
    if (isExposed(d, c.faction)) throw new Error('Frakce s vámi neobchoduje.');
    const lot = d.stock.find((l) => l.id === lotId);
    if (!lot) throw new Error('Šarže nenalezena.');
    if (lot.itemId !== c.itemId) throw new Error('Šarže neodpovídá zakázce.');
    if (c.minQuality === 'STANDARD' && lot.quality === 'SUBSTITUTE')
      throw new Error('Inspektor odmítá náhražky — zakázka vyžaduje standard.');
    const n = Math.min(qty ?? lot.qty, lot.qty, c.qty - c.delivered);
    if (n <= 0) throw new Error('Nic k dodání.');
    const fs = d.factions[c.faction];
    // Suspicious armies put deliveries on the test bench before paying.
    if (rollInspection(d, c.faction, lot)) {
      d.stock = d.stock.filter((l) => l.id !== lot.id);
      fs.suspicion = Math.min(100, fs.suspicion + INSPECTION.suspicion);
      fs.trust = Math.max(0, fs.trust - INSPECTION.trust);
      d.stats.confiscated += 1;
      const who = inspectorName(d, c.faction);
      const msg = `Přejímka! ${who} ${/Wilma|Tereza|přejímačka/.test(who) ? 'rozlomila' : 'rozlomil'} vzorek šarže #${lot.id} — ${lotName(lot.itemId, lot.quality)} zabavena bez zaplacení (+${INSPECTION.suspicion} podezření, −${INSPECTION.trust} důvěry).`;
      chron(d, 'INTRIGUE', msg, 'bad');
      checkImmediateLoss(d);
      return msg;
    }
    const value = Math.round(c.pricePerUnit * QUALITY_INFO[lot.quality].priceMult * n);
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
    fs.trust = Math.min(100, fs.trust + trust);
    d.flags[`deliv_${c.faction}`] = (d.flags[`deliv_${c.faction}`] ?? 0) + value;
    d.stats.batchesDelivered += 1;
    if (lot.sabotage !== 'NONE') d.stats.sabotagedDelivered += 1;
    let msg = `Dodáno ${n}× ${lotName(lot.itemId, lot.quality)} → ${FACTION_INFO[c.faction].short} za ${value} zl.`;
    if (inBonds > 0) msg += ` (${inBonds} zl. vyplaceno ve válečných dluhopisech)`;
    if (lot.quality === 'SUBSTITUTE' && chance(d, 0.1)) {
      fs.suspicion = Math.min(100, fs.suspicion + 5);
      msg += ' Přejímací důstojník si všiml lehčí váhy (+5 podezření).';
    }
    if (c.delivered >= c.qty) {
      d.contracts = d.contracts.filter((x) => x.id !== c.id);
      chron(d, 'TRADE', `Splněna ${c.express ? 'expresní ' : ''}zakázka pro ${FACTION_INFO[c.faction].short}: ${CATALOG[c.itemId].name} ×${c.qty}.`, 'good');
    }
    return msg;
  });
}

export function acceptContract(state: GameState, contractId: number): ActionResult {
  return act(state, (d) => {
    const c = d.contracts.find((x) => x.id === contractId);
    if (!c) throw new Error('Zakázka nenalezena.');
    if (c.accepted) throw new Error('Smlouva už je podepsána.');
    c.accepted = true;
    d.factions[c.faction].trust = Math.min(100, d.factions[c.faction].trust + 0.5);
    return `Podepsáno: ${CATALOG[c.itemId].name} ×${c.qty} do ${c.deadlineDay}. dne. Nesplnění poškodí důvěru.`;
  });
}

export const HAGGLE: Record<HaggleTier, { name: string; bonus: number; base: number; trustLoss: number; cancel: number }> = {
  MODEST: { name: 'Skromně (+10 %)', bonus: 0.1, base: 0.5, trustLoss: 3, cancel: 0 },
  FIRM: { name: 'Pevně (+20 %)', bonus: 0.2, base: 0.2, trustLoss: 6, cancel: 0.25 },
  GREEDY: { name: 'Chamtivě (+35 %)', bonus: 0.35, base: 0.02, trustLoss: 10, cancel: 0.45 },
};

export function haggleChance(s: GameState, contractId: number, tier: HaggleTier): number {
  const c = s.contracts.find((x) => x.id === contractId);
  if (!c) return 0;
  const fs = s.factions[c.faction];
  const desperate = (s.operation.attacker === c.faction ? s.operation.progress : -s.operation.progress) < -20 ? 0.1 : 0;
  return Math.max(0.02, Math.min(0.95, HAGGLE[tier].base + fs.trust / 180 - (c.express ? 0.1 : 0) - fs.suspicion / 400 + desperate));
}

export function haggle(state: GameState, contractId: number, tier: HaggleTier = 'FIRM'): ActionResult {
  return act(state, (d) => {
    const c = d.contracts.find((x) => x.id === contractId);
    if (!c) throw new Error('Zakázka nenalezena.');
    if (c.haggled) throw new Error('O této zakázce už se smlouvalo.');
    const p = haggleChance(d, contractId, tier);
    c.haggled = true;
    const fs = d.factions[c.faction];
    const h = HAGGLE[tier];
    if (chance(d, p)) {
      c.pricePerUnit = Math.round(c.pricePerUnit * (1 + h.bonus));
      return `${FACTION_INFO[c.faction].envoy} neochotně přikývne. Cena +${Math.round(h.bonus * 100)} % (${c.pricePerUnit} zl./ks).`;
    }
    fs.trust = Math.max(0, fs.trust - h.trustLoss);
    checkImmediateLoss(d);
    if (chance(d, h.cancel)) {
      d.contracts = d.contracts.filter((x) => x.id !== c.id);
      return `„Chamtivost je hřích, obchodníku.“ Zakázka stažena a důvěra −${h.trustLoss}.`;
    }
    return `Smlouvání selhalo. Důvěra −${h.trustLoss}.`;
  });
}

export function sabotageRival(state: GameState): ActionResult {
  return act(state, (d) => {
    const msg = mutSabotageRival(d);
    chron(d, 'INTRIGUE', msg, msg.includes('chytil') ? 'bad' : 'warn');
    return msg;
  });
}

export function sellToBlackMarket(state: GameState, lotId: number): ActionResult {
  return act(state, (d) => {
    const msg = mutBlackMarketSell(d, lotId);
    chron(d, 'TRADE', msg, 'warn');
    return msg;
  });
}

export function sellIntel(state: GameState, shardId: number): ActionResult {
  return act(state, (d) => {
    const msg = mutSellIntel(d, shardId);
    chron(d, 'INTRIGUE', `Prodáno zpravodajství. ${msg}`, 'warn');
    return msg;
  });
}

export function hireForger(state: GameState, f: Faction): ActionResult {
  return act(state, (d) => {
    const msg = mutHireForger(d, f);
    chron(d, 'INTRIGUE', msg, 'neutral');
    return msg;
  });
}

export function plantEvidence(state: GameState, f: Faction): ActionResult {
  return act(state, (d) => {
    const msg = mutPlantEvidence(d, f);
    chron(d, 'INTRIGUE', msg, msg.includes('chycen') ? 'bad' : 'warn');
    return msg;
  });
}

export function buyBonds(state: GameState, f: Faction, amount = ECONOMY.bondTranche): ActionResult {
  return act(state, (d) => {
    const fs = d.factions[f];
    if (isExposed(d, f)) throw new Error('Frakce s vámi neobchoduje.');
    if (fs.trust < 30) throw new Error('Pokladník vám nevěří (důvěra < 30).');
    if (d.gold < amount) throw new Error(`Potřebujete ${amount} zl.`);
    d.gold -= amount;
    fs.treasury += amount;
    fs.bondsHeld += amount;
    fs.trust = Math.min(100, fs.trust + 2.5 * (amount / 1000));
    d.todayLedger.expenses += amount;
    d.todayLedger.items.push({ label: `Dluhopisy ${FACTION_INFO[f].short}`, amount: -amount });
    chron(d, 'FINANCE', `Koupeny válečné dluhopisy ${FACTION_INFO[f].short} za ${amount} zl.`, 'neutral');
    return `Dluhopisy za ${amount} zl. Kupon ${Math.round(ECONOMY.bondCoupon * 1000) / 10} % denně. Pokladna ${FACTION_INFO[f].short} posílena.`;
  });
}

export function redeemBonds(state: GameState, f: Faction, amount = ECONOMY.bondTranche): ActionResult {
  return act(state, (d) => {
    const fs = d.factions[f];
    const a = Math.min(amount, fs.bondsHeld);
    if (a <= 0) throw new Error('Nemáte dluhopisy.');
    const payout = Math.round(a * 0.9);
    if (fs.treasury < payout) throw new Error('Pokladna frakce nemá na výplatu.');
    fs.treasury -= payout;
    fs.bondsHeld -= a;
    d.gold += payout;
    d.todayLedger.income += payout;
    d.todayLedger.items.push({ label: `Odprodej dluhopisů ${FACTION_INFO[f].short}`, amount: payout });
    return `Dluhopisy odprodány za ${payout} zl. (90 %).`;
  });
}

// ---------------------------------------------------------------- events

export function resolveEvent(state: GameState, optionIndex: number): ActionResult {
  return act(state, (d) => {
    if (!d.pendingEventId) throw new Error('Žádná událost.');
    const ev = getEvent(d.pendingEventId);
    if (!ev) {
      d.pendingEventId = null;
      return '';
    }
    const opt = ev.options[optionIndex];
    if (!opt) throw new Error('Neplatná volba.');
    if (opt.available && !opt.available(d)) throw new Error('Tuto volbu si nemůžete dovolit.');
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
    title: 'Válečný magnát',
    win: true,
    text: 'Čtyřicet pět dní ocele a krve. Válka pokračuje, ale vaše jmění je větší než pokladna obou mocností. Železný Brod vám patří — a s ním i ti, kdo budou válčit příště.',
  },
  PEACE: {
    title: 'Architekt vynuceného míru',
    win: true,
    text: 'Vyhladovělé armády stojí proti sobě na Kamenném mostě. Ani jedna nemá čím zaplatit další den. Ve sklepě vaší dílny se podepisuje mír, o jehož skutečném autorovi nikdy nikdo nenapíše.',
  },
  SHADOW: {
    title: 'Stínový vládce',
    win: true,
    text: 'Generál i komisařka vám věří víc než svým vládám — a jejich vlády vám dluží víc, než kdy splatí. Nemusíte nosit korunu. Stačí držet jejich dluhopisy.',
  },
  ABYSS_TREASON: {
    title: 'Pád do propasti — Velezrada',
    win: false,
    text: 'Za úsvitu vás odvedli na náměstí. Kat měl čepel z vaší dílny. Zlomila se až na třetí pokus.',
  },
  ABYSS_BANKRUPT: {
    title: 'Pád do propasti — Bankrot',
    win: false,
    text: 'Mistři odcházejí s nářadím místo mzdy. Výhně vyhasly, věřitelé pečetí vrata. Manufaktura U Kovadliny jde v dražbě za zlomek ceny.',
  },
  ABYSS_CAPITAL: {
    title: 'Pád do propasti — Dobytí hlavního města',
    win: false,
    text: 'Hlavní město padlo. Vítězná mocnost už neutrálního zbrojíře nepotřebuje — vaše dílna je znárodněna a vy kujete pro dobyvatele v řetězech.',
  },
  LAST_STAND_SURVIVED: {
    title: 'Poslední vzdor — Přežití',
    win: true,
    text: 'Tři dny jste drželi vlastní dílnu proti dvěma armádám. Čtvrtý den se trestné oddíly stáhly — válka je potřebovala jinde. Jste zchudlý, nenáviděný a naživu. Legenda Brodu.',
  },
  LAST_STAND_FALLEN: {
    title: 'Poslední vzdor — Pád dílny',
    win: false,
    text: 'Vrata povolila třetí noci. Poslední, co jste viděli, byl karmínový a měděný prapor vlající nad jednou střechou — poprvé v této válce společně.',
  },
  TRIAL_DONE: {
    title: 'Zkouška dokončena',
    win: true,
    text: 'Patnáct dní ve Železném Brodě je za vámi. Znáte výheň, vyslance, frontu i stín, který vrhá sabotáž. Opravdová válka trvá 45 dní a nikdo vás v ní nepovede za ruku.',
  },
  SURVIVOR: {
    title: 'Šedý obchodník',
    win: false,
    text: 'Přežili jste 45 dní, ale jmění nestačí na to, aby z vás udělalo pána. Válka jde dál a vy s ní — jako jeden z mnoha.',
  },
};

function setEnding(s: GameState, id: EndingId, extra?: string) {
  if (s.ending) return;
  s.ending = id;
  s.endingText = extra ? `${ENDING_INFO[id].text} ${extra}` : ENDING_INFO[id].text;
  chron(s, 'WAR', `KONEC: ${ENDING_INFO[id].title}`, ENDING_INFO[id].win ? 'good' : 'bad');
}

function checkImmediateLoss(s: GameState) {
  for (const f of ['EMPIRE', 'ALLIANCE'] as Faction[]) {
    if (s.factions[f].trust <= 0) {
      setEnding(s, 'ABYSS_TREASON', `Rozsudek ${f === 'ALLIANCE' ? 'podepsala' : 'podepsal'} ${FACTION_INFO[f].envoy}.`);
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
  if (E.treasury < VICTORY.peaceTreasury && A.treasury < VICTORY.peaceTreasury && s.operation.nodeId === VICTORY.peaceNode) {
    setEnding(s, 'PEACE');
    return;
  }
  if (E.trust >= VICTORY.shadowTrust && A.trust >= VICTORY.shadowTrust && totalBonds(s) >= VICTORY.shadowBonds) {
    setEnding(s, 'SHADOW');
    return;
  }
  if (s.day > s.maxDays) {
    if (s.tutorial) {
      setEnding(s, 'TRIAL_DONE', `Za ${s.maxDays} dní jste vydělali ${Math.round(netWorth(s) - DIFFICULTY[s.difficulty].startGold).toLocaleString('cs-CZ')} zl. čistého. Teď víte, jak to chodí.`);
      return;
    }
    if (netWorth(s) >= VICTORY.tycoonNetWorth) setEnding(s, 'TYCOON', `Čisté jmění: ${netWorth(s).toLocaleString('cs-CZ')} zl.`);
    else setEnding(s, 'SURVIVOR', `Čisté jmění: ${netWorth(s).toLocaleString('cs-CZ')} zl.`);
  }
}

// ---------------------------------------------------------------- end of day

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
        s.gold -= amount;
        s.todayLedger.expenses += amount;
        s.todayLedger.items.push({ label: 'Splátka úvěru Vorlů', amount: -amount });
        s.flags.loanActive = 0;
        chron(s, 'FINANCE', `Bankovní dům Vorlů si vybral ${amount} zl.`, 'warn');
        break;
      }
      case 'spy_check': {
        const f = (e.data?.faction as Faction) ?? 'EMPIRE';
        if (chance(s, 0.4)) {
          s.factions[f].suspicion = Math.min(100, s.factions[f].suspicion + 20);
          chron(s, 'INTRIGUE', `Tobiášovi páni porovnali jeho opisy se skutečností. Lež prasklá (+20 podezření ${FACTION_INFO[f].short}).`, 'bad');
        } else chron(s, 'INTRIGUE', 'Falešné knihy prošly. Tobiáš dostal pochvalu od svých pánů.', 'good');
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
      const lot: Lot = {
        id: order.id,
        itemId: order.itemId,
        quality: order.quality,
        sabotage: order.sabotage,
        qty: order.qty,
        createdDay: s.day,
        craftedBy: master?.name,
        stealth: master?.trait === 'SILENT' || undefined,
      };
      s.stock.push(lot);
      chron(s, 'WORKSHOP', `Hotovo: ${lotName(lot.itemId, lot.quality)} ×${lot.qty} (šarže #${lot.id}).`, 'neutral');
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
      const coupon = Math.round(fs.bondsHeld * ECONOMY.bondCoupon);
      if (fs.treasury >= coupon) {
        fs.treasury -= coupon;
        s.gold += coupon;
        s.todayLedger.income += coupon;
        s.todayLedger.items.push({ label: `Kupon dluhopisů ${FACTION_INFO[f].short}`, amount: coupon });
        fs.defaulted = false;
      } else if (!fs.defaulted) {
        fs.defaulted = true;
        chron(s, 'FINANCE', `${FACTION_INFO[f].name} nesplatila kupon dluhopisů! Jejich hodnota klesá na polovinu.`, 'bad');
      }
    }
    if (fs.treasury < 0) {
      fs.morale = Math.max(5, fs.morale - 2);
      fs.troops = Math.max(20, fs.troops - 1);
      if (s.day % 3 === 0) chron(s, 'WAR', `${FACTION_INFO[f].short}: žold se nevyplácí, vojáci dezertují.`, 'warn');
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
    fs.suspicion = Math.max(0, fs.suspicion - 1);
    // High trust is hard to keep
    if (fs.trust > 60) fs.trust -= 0.3 + (fs.trust - 60) * 0.08;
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
    chron(s, 'TRADE', `Propadla zakázka ${FACTION_INFO[c.faction].short}: ${CATALOG[c.itemId].name} (chybí ${missing} ks, důvěra −${penalty.toFixed(0)}).`, 'bad');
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
  if (state.ending) return fail(state, 'Hra skončila.');
  if (state.pendingEventId) return fail(state, 'Nejprve rozhodněte o události dne.');
  const s = clone(state);
  const log: string[] = [];

  // Close today's ledger: wages are paid at the end of the day.
  const wages = dailyWages(s);
  s.gold -= wages;
  s.todayLedger.expenses += wages;
  s.todayLedger.items.push({ label: 'Mzdy, nájem, stráže a údržba', amount: -wages });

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
        chron(s, 'WAR', `${FACTION_INFO[op.attacker].name} zahajuje operaci: ${NODES[op.nodeId].name} (${op.stages.length} dny).`, 'neutral');
    } else {
      const report = mutResolveBattleDay(s);
      const shattered = report.lines.filter((l) => l.tone === 'sabotage' && l.text.includes('stopy síry'));
      if (shattered.length) {
        s.flags.lastShatterDay = s.day;
        const victim = shattered[0].side;
        s.flags.lastShatterFaction = victim === 'ALLIANCE' ? 1 : 0;
      }
      const { outcome, capitalFallen } = mutAdvanceOperation(s);
      if (outcome) {
        report.outcome = outcome;
        const n = NODES[report.nodeId].name;
        const att = FACTION_INFO[report.attacker].short;
        if (outcome === 'CAPTURED') chron(s, 'WAR', `${att} dobylo uzel ${n}! Fronta se posouvá.`, 'warn');
        else if (outcome === 'REPELLED') chron(s, 'WAR', `Útok ${att} u ${n} odražen. Obránci přecházejí do protiútoku.`, 'warn');
        else chron(s, 'WAR', `Pat u ${n}. Obě armády krvácí v zákopech.`, 'neutral');
      }
      s.reports.push(report);
      if (s.reports.length > 30) s.reports.shift();
      if (capitalFallen) {
        setEnding(s, 'ABYSS_CAPITAL', `Padlo ${NODES[CAPITAL[capitalFallen]].name}.`);
      }
    }
  }

  // Ledger closes
  s.ledger.push(s.todayLedger);
  if (s.ledger.length > 50) s.ledger.shift();

  if (s.gold < 0 && !s.ending) setEnding(s, 'ABYSS_BANKRUPT', `Dluh: ${Math.abs(Math.round(s.gold))} zl.`);

  // ---- New day begins
  s.day += 1;
  s.todayLedger = newLedger(s.day);
  produce(s);
  progressResearch(s);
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
  s.balanceLog = [...(s.balanceLog ?? []), { day: s.day, v: Math.round(warTension(s).pressure * 1000) / 1000 }].slice(-90);
  if (!s.ending) {
    const priv = mutPayPrivilege(s);
    if (priv) chron(s, 'FINANCE', priv, priv.startsWith('Výsada vítěze zanikla') ? 'warn' : 'good');
    const made = mutSitesProduce(s);
    if (made) chron(s, 'TRADE', made, made.includes('Stojí') ? 'warn' : 'good');
    const shop = mutLabourerShop(s);
    if (shop) chron(s, 'TRADE', shop, 'neutral');
  }
  if (!s.ending && s.day <= s.maxDays) {
    const created = mutGenerateContracts(s);
    harvestIntel(s, created.map((c) => ({ f: c.faction, item: c.itemId })));
    // Refresh master pool occasionally
    if (s.day % 6 === 0 && s.masterPool.length < 5) s.masterPool.push(generateMaster(s));
    s.pendingEventId = rollEvent(s);
    if (s.pendingEventId) s.eventHistory[s.pendingEventId] = s.day;
  }
  if (s.gold < 0 && !s.ending) setEnding(s, 'ABYSS_BANKRUPT', `Dluh: ${Math.abs(Math.round(s.gold))} zl.`);
  checkEndings(s);
  s.stats.peakGold = Math.max(s.stats.peakGold, s.gold);
  const last = s.reports[s.reports.length - 1];
  if (last && last.day === state.day) log.push(last.lines[0]?.text ?? '');
  return { state: s, ok: true, message: log.join(' ') || `Den ${s.day} začíná.` };
}

// ---------------------------------------------------------------- forecasts for UI

/** Rough current power estimate of both sides for today's stage (no RNG, no side effects). */
export function forecastBattle(state: GameState): { attacker: Faction; att: number; def: number } {
  const s = clone(state);
  const op = s.operation;
  const stage = op.regroupDays > 0 ? op.stages[0] : currentStage(op);
  const node = NODES[op.nodeId];
  const calc = (f: Faction, defending: boolean) => {
    const fs = s.factions[f];
    let p = BATTLE.baseTroops * (fs.troops / 100) * (fs.morale / 100) * (defending ? node.defenseBonus : 1) * (1 + (fs.edge ?? 0));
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

export function exportSave(state: GameState): string {
  return JSON.stringify({ game: 'balance-of-iron', version: SAVE_VERSION, state }, null, 0);
}

export function importSave(json: string): GameState {
  const parsed = JSON.parse(json) as { game?: string; version?: number; state?: GameState };
  if (parsed.game !== 'balance-of-iron' || !parsed.state) throw new Error('Soubor není uložená hra Balance of Iron.');
  const st = parsed.state;
  if (typeof st.day !== 'number' || !st.factions || !st.workshops) throw new Error('Poškozená uložená hra.');
  return migrateSave(st);
}

/** Upgrades saves from older versions in place (missing systems get defaults). */
export function migrateSave(st: GameState): GameState {
  const s = st as GameState & Partial<Pick<GameState, 'difficulty' | 'rival'>>;
  if (!s.difficulty) s.difficulty = 'MASTER';
  if (!s.rival) s.rival = initialRival();
  if (!s.labourer) s.labourer = newLabourer();
  s.stats = Object.assign({ confiscated: 0, blackMarketSales: 0 }, s.stats);
  s.version = SAVE_VERSION;
  return s;
}

export { RIVAL };
