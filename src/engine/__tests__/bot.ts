// Scripted players used by tests and balance runs.
import { CATALOG, scaledMaterials } from '../catalog';
import { getEvent } from '../events';
import {
  chooseFocus,
  buildSite,
  startSkill,
  acceptContract,
  buyBonds,
  buyMaterial,
  capacityOf,
  createInitialState,
  deliver,
  endDay,
  enqueueProduction,
  hireForger,
  hireMaster,
  resolveEvent,
  sellIntel,
  startResearch,
  upgradeWorkshop,
} from '../simulation';
import type { DifficultyId, Faction, GameState, ItemId, Quality, Resource, Sabotage, WorkshopId } from '../types';
import { WORKSHOPS } from '../types';
import { warTension } from '../advisor';
import { TECH, researchCost, techState } from '../tech';
import { SKILLS, isFocus, pointCost, pointsLeft, skillCost, skillState, type PathId } from '../skills';
import { siteCost, siteLevel, SITE_MAX } from '../sites';
import { RESOURCES } from '../types';

export interface BotStrategy {
  name: string;
  factions: Faction[];
  quality: Quality;
  sabotage: (s: GameState, buyer: Faction) => Sabotage;
  hire: boolean;
  upgrade: boolean;
  intel: boolean;
  bonds: boolean;
  forger: boolean;
  /** Keep spare stock for express orders */
  speculate: boolean;
  /** Feed whichever side is losing the war (a thoughtful player). */
  balancer?: boolean;
  /** Skill-tree paths to focus and learn, in order of preference. */
  paths?: PathId[];
  /** Build and expand own material sites. */
  sites?: boolean;
  /** Paths to open (gated wars) without learning their nodes. */
  open?: PathId[];
}

/** Which side(s) a balancing player should supply today. */
export function underdogs(s: GameState): Faction[] {
  const str = (f: Faction) => {
    const fs = s.factions[f];
    return (1 + (fs.edge ?? 0)) * fs.troops * fs.morale;
  };
  const e = str('EMPIRE');
  const a = str('ALLIANCE');
  const t = warTension(s);
  if (t.balance > 0.12 || e > a * 1.12) return ['ALLIANCE'];
  if (t.balance < -0.12 || a > e * 1.12) return ['EMPIRE'];
  return ['EMPIRE', 'ALLIANCE'];
}

export const HONEST: BotStrategy = {
  name: 'honest-balanced',
  factions: ['EMPIRE', 'ALLIANCE'],
  quality: 'STANDARD',
  sabotage: () => 'NONE',
  hire: true,
  upgrade: true,
  intel: false,
  bonds: false,
  forger: false,
  speculate: true,
};

export const SHARK: BotStrategy = {
  ...HONEST,
  name: 'shark',
  open: ['SABOTEUR'],
  intel: true,
  forger: true,
  sabotage: (s, buyer) => {
    // Sabotage the side that is winning to keep the war going.
    const op = s.operation;
    const winning: Faction = op.progress >= 0 ? op.attacker : op.attacker === 'EMPIRE' ? 'ALLIANCE' : 'EMPIRE';
    return winning === buyer && op.progress > 20 && s.factions[buyer].suspicion < 45 ? 'OFF_BALANCE' : 'NONE';
  },
};

export const EMPIRE_ONLY: BotStrategy = { ...HONEST, name: 'empire-only', factions: ['EMPIRE'] };

export const IDLE: BotStrategy = { ...HONEST, name: 'idle', factions: [], hire: false, upgrade: false, speculate: false };

function demand(s: GameState, strat: BotStrategy): Map<ItemId, { qty: number; buyer: Faction; value: number }> {
  const m = new Map<ItemId, { qty: number; buyer: Faction; value: number }>();
  for (const c of s.contracts) {
    if (!strat.factions.includes(c.faction)) continue;
    const missing = c.qty - c.delivered;
    const cur = m.get(c.itemId);
    if (cur) cur.qty += missing;
    else m.set(c.itemId, { qty: missing, buyer: c.faction, value: c.pricePerUnit });
  }
  // subtract stock and queued
  for (const l of s.stock) {
    const cur = m.get(l.itemId);
    if (cur) cur.qty -= l.qty;
  }
  for (const ws of WORKSHOPS)
    for (const o of s.workshops[ws].queue) {
      const cur = m.get(o.itemId);
      if (cur) cur.qty -= o.qty;
    }
  return m;
}

function tryBuy(s: GameState, mats: Partial<Record<Resource, number>>): GameState | null {
  let st = s;
  for (const [r, n] of Object.entries(mats) as [Resource, number][]) {
    const missing = n - st.materials[r];
    if (missing > 0) {
      const res = buyMaterial(st, r, missing);
      if (!res.ok) return null;
      st = res.state;
    }
  }
  return st;
}

export function botTurn(state: GameState, baseStrat: BotStrategy): GameState {
  const strat: BotStrategy = baseStrat.balancer ? { ...baseStrat, factions: underdogs(state) } : baseStrat;
  const deliverTo: Faction[] = baseStrat.balancer ? ['EMPIRE', 'ALLIANCE'] : strat.factions;
  let s = state;
  if (s.pendingEventId) {
    const ev = getEvent(s.pendingEventId)!;
    // prefer the cheapest-safe: pick the first available option that isn't paying a lot when poor
    let idx = ev.options.findIndex((o) => !o.available || o.available(s));
    if (s.gold < 1200) {
      const free = ev.options.findIndex((o) => !o.available);
      if (free >= 0) idx = free;
    }
    const order = [Math.max(0, idx), ...ev.options.map((_, i) => i)];
    for (const i of order) {
      const r = resolveEvent(s, i);
      if (r.ok) {
        s = r.state;
        break;
      }
    }
  }
  // Research: always keep the Rýsovna busy with the cheapest open recipe once the till allows it.
  if (s.tech && !s.tech.researching) {
    const next = TECH.filter((n) => techState(s, n.item) === 'available').sort((a, b) => researchCost(s, a.item) - researchCost(s, b.item))[0];
    if (next && s.gold > researchCost(s, next.item) + 700) {
      const r = startResearch(s, next.item);
      if (r.ok) s = r.state;
    }
  }
  // Deliveries (express first)
  const contracts = [...s.contracts].filter((c) => deliverTo.includes(c.faction) && (c.accepted || strat.factions.includes(c.faction))).sort((a, b) => Number(b.express) - Number(a.express));
  for (const c of contracts) {
    for (const lot of [...s.stock]) {
      const cur = s.contracts.find((x) => x.id === c.id);
      if (!cur) break;
      if (lot.itemId !== c.itemId) continue;
      const r = deliver(s, c.id, lot.id);
      if (r.ok) s = r.state;
    }
  }
  if (strat.intel) {
    for (const shard of [...s.intel]) {
      const r = sellIntel(s, shard.id);
      if (r.ok) s = r.state;
    }
  }
  if (strat.forger) {
    for (const f of ['EMPIRE', 'ALLIANCE'] as Faction[]) {
      if (s.factions[f].suspicion > 60 && s.gold > 2000) {
        const r = hireForger(s, f);
        if (r.ok) s = r.state;
      }
    }
  }
  if (strat.hire) {
    for (const m of [...s.masterPool]) {
      if (s.workshops[m.specialty].masterId) continue;
      if (s.gold < 1500) break;
      const r = hireMaster(s, m.id);
      if (r.ok) s = r.state;
    }
  }
  if (strat.upgrade && s.day > 5) {
    for (const ws of WORKSHOPS) {
      if (s.gold > 5000 && s.workshops[ws].level < 3) {
        const r = upgradeWorkshop(s, ws);
        if (r.ok) s = r.state;
      }
    }
  }
  if (strat.bonds && s.gold > 6000) {
    for (const f of strat.factions) {
      const r = buyBonds(s, f);
      if (r.ok) s = r.state;
    }
  }
  const want = [...(strat.open ?? []), ...(strat.paths ?? [])];
  for (const p of want) {
    if (isFocus(s, p)) continue;
    const r = chooseFocus(s, p);
    if (r.ok && s.gold - r.state.gold < s.gold * 0.4) s = r.state;
    break;
  }
  if (strat.paths) {
    const wanted = SKILLS.filter((k) => strat.paths!.includes(k.path) && skillState(s, k.id) === 'available')
      .sort((a, b) => strat.paths!.indexOf(a.path) - strat.paths!.indexOf(b.path) || a.tier - b.tier);
    for (const k of wanted) {
      if (pointsLeft(s) < pointCost(k.id) || s.gold < skillCost(s, k.id) + 1200) continue;
      const r = startSkill(s, k.id);
      if (r.ok) s = r.state;
    }
  }
  if (strat.sites && s.gold > 2500) {
    const r0 = [...RESOURCES].filter((r) => siteLevel(s, r) < Math.min(SITE_MAX, 2)).sort((a, b) => siteCost(s, a) - siteCost(s, b))[0];
    if (r0 && s.gold > siteCost(s, r0) + 2000) {
      const r = buildSite(s, r0);
      if (r.ok) s = r.state;
    }
  }
  // Production
  const dem = demand(s, strat);
  for (const ws of WORKSHOPS as WorkshopId[]) {
    if (s.workshops[ws].queue.length >= 2) continue;
    const cands = [...dem.entries()]
      .filter(([id, d]) => CATALOG[id].workshop === ws && d.qty > 0)
      .sort((a, b) => b[1].value * b[1].qty - a[1].value * a[1].qty);
    let pickId: ItemId | null = cands[0]?.[0] ?? null;
    let buyer: Faction = cands[0]?.[1].buyer ?? strat.factions[0];
    if (!pickId && strat.speculate && strat.factions.length && s.workshops[ws].queue.length === 0) {
      // speculative 1-day item for express orders
      const spec: Record<WorkshopId, ItemId> = { FORGE: 'halberds', CARPENTRY: 'heavy_crossbows', ALCHEMY: 'greek_fire', LOGISTICS: 'winter_gear' };
      const id = spec[ws];
      if (s.stock.filter((l) => l.itemId === id).reduce((a, l) => a + l.qty, 0) < 2) pickId = id;
    }
    if (!pickId) continue;
    if (!strat.factions.length) continue;
    const qty = Math.min(capacityOf(s, ws), Math.max(1, dem.get(pickId)?.qty ?? 1));
    const sab = strat.sabotage(s, buyer);
    const mats = scaledMaterials(pickId, strat.quality, sab, qty);
    const bought = tryBuy(s, mats);
    if (!bought) continue;
    const r = enqueueProduction(bought, { workshop: ws, itemId: pickId, quality: strat.quality, sabotage: sab, qty, intendedFor: sab === 'NONE' ? null : buyer });
    if (r.ok) {
      s = r.state;
      // Sign the offers we are now producing for, or the rival will snatch them.
      for (const c of s.contracts.filter((x) => x.itemId === pickId && !x.accepted && !x.express && strat.factions.includes(x.faction))) {
        const a = acceptContract(s, c.id);
        if (a.ok) s = a.state;
      }
      const d = dem.get(pickId);
      if (d) d.qty -= qty;
    }
    buyer = buyer === 'EMPIRE' ? 'ALLIANCE' : 'EMPIRE';
  }
  if (s.ending) return s; // an action this turn ended the game
  const r = endDay(s);
  if (!r.ok) throw new Error(r.message);
  return r.state;
}

export function playGame(seed: number, strat: BotStrategy, maxDays = 60, init?: (s: GameState) => GameState, difficulty: DifficultyId = 'MASTER', paths = false): GameState {
  let s = createInitialState(seed, difficulty, { paths });
  if (init) s = init(s);
  for (let i = 0; i < maxDays && !s.ending; i++) s = botTurn(s, strat);
  return s;
}

export const BANKER: BotStrategy = { ...SHARK, name: 'banker-masterwork', quality: 'MASTERWORK', bonds: true, open: ['BANKER', 'SABOTEUR'] };

export const BALANCER: BotStrategy = { ...HONEST, name: 'balancer', balancer: true };
export const BALANCER_SHARK: BotStrategy = {
  ...SHARK,
  name: 'balancer-shark',
  open: ['SABOTEUR', 'BANKER'],
  balancer: true,
  bonds: true,
  // Sabotage only what goes to the side that is already winning.
  sabotage: (s, buyer) => (underdogs(s).length === 1 && !underdogs(s).includes(buyer) && s.factions[buyer].suspicion < 40 ? 'OFF_BALANCE' : 'NONE'),
};

export const SKILLED_ARMS: BotStrategy = { ...BALANCER, name: 'skilled-arms', paths: ['ARMS', 'INDUSTRY', 'MERCHANT'], sites: true };
export const SKILLED_DIPLO: BotStrategy = { ...BALANCER, name: 'skilled-diplo', paths: ['DIPLOMAT', 'BANKER', 'ARMS'] };
export const SKILLED_SHADOW: BotStrategy = { ...BALANCER_SHARK, name: 'skilled-shadow', paths: ['SABOTEUR', 'ARMS', 'BANKER'] };
export const SKILLED_INDUSTRY: BotStrategy = { ...BALANCER, name: 'skilled-industry', paths: ['INDUSTRY', 'ARMS', 'BANKER'], sites: true };

/** rng, day and gold after playGame(4242, SHARK, 30): must match in Czech and in English. */
export const LANG_FINGERPRINT = [-2106724462, 26, 12044];
