// Know-how tree ("Rýsovna") and the day labourer ("Nádeník").
// You start knowing two simple forge recipes; every other recipe is researched
// for gold and days. A workshop opens with its first known recipe.
import { less, mod } from './skills';
import { techMod } from './mods';
import { CATALOG, ITEM_IDS, RESOURCE_INFO } from './catalog';
import type { GameState, ItemId, Labourer, Resource, WorkshopId } from './types';
import { RESOURCES } from './types';
import { L } from '../i18n';

export const STARTING_TECH: ItemId[] = ['light_blades', 'halberds'];

export interface TechNode {
  item: ItemId;
  tier: number;
  cost: number;
  days: number;
  requires: ItemId[];
}

export const TECH: TechNode[] = [
  { item: 'light_blades', tier: 0, cost: 0, days: 0, requires: [] },
  { item: 'halberds', tier: 0, cost: 0, days: 0, requires: [] },
  { item: 'heavy_plate', tier: 1, cost: 350, days: 3, requires: ['halberds'] },
  { item: 'heavy_crossbows', tier: 1, cost: 300, days: 3, requires: ['light_blades'] },
  { item: 'field_medicine', tier: 1, cost: 250, days: 3, requires: [] },
  { item: 'winter_gear', tier: 1, cost: 250, days: 3, requires: [] },
  { item: 'siege_ram', tier: 2, cost: 550, days: 5, requires: ['heavy_crossbows'] },
  { item: 'greek_fire', tier: 2, cost: 500, days: 5, requires: ['field_medicine'] },
  { item: 'smoke_bombs', tier: 2, cost: 450, days: 5, requires: ['field_medicine'] },
  { item: 'pontoons', tier: 2, cost: 500, days: 5, requires: ['winter_gear'] },
  { item: 'trebuchet', tier: 3, cost: 900, days: 7, requires: ['siege_ram'] },
  { item: 'cipher_wheels', tier: 3, cost: 650, days: 7, requires: ['pontoons', 'smoke_bombs'] },
];

export const TECH_BY_ITEM = Object.fromEntries(TECH.map((t) => [t.item, t])) as Record<ItemId, TechNode>;

/** Saves from before the tree know everything. */
export function knownItems(s: GameState): ItemId[] {
  return s.tech ? s.tech.known : ITEM_IDS;
}

export function isKnown(s: GameState, id: ItemId): boolean {
  return knownItems(s).includes(id);
}

export function workshopOpen(s: GameState, ws: WorkshopId): boolean {
  return knownItems(s).some((id) => CATALOG[id].workshop === ws);
}

export type TechState = 'known' | 'researching' | 'available' | 'locked' | 'banned';

export function techState(s: GameState, id: ItemId): TechState {
  if (isKnown(s, id)) return 'known';
  if (techMod(s, id) === 'banned') return 'banned';
  if (s.tech?.researching?.item === id) return 'researching';
  return TECH_BY_ITEM[id].requires.every((r) => isKnown(s, r)) ? 'available' : 'locked';
}

/** Research time: the trial game runs at double speed; a master in that workshop saves a day. */
export function researchDays(s: GameState, id: ItemId): number {
  const base = TECH_BY_ITEM[id].days;
  const fast = s.tutorial ? Math.ceil(base / 2) : base;
  const ws = CATALOG[id].workshop;
  const hasMaster = !!s.workshops[ws].masterId;
  const tm = techMod(s, id);
  return Math.max(1, fast - (hasMaster ? 1 : 0) - Math.min(2, mod(s, 'resDays')) + (tm === 'dear' ? 1 : tm === 'cheap' ? -1 : 0));
}

export function researchCost(s: GameState, id: ItemId): number {
  const mod = techMod(s, id);
  return Math.round(TECH_BY_ITEM[id].cost * (s.tutorial ? 0.6 : 1) * (mod === 'dear' ? 1.5 : mod === 'cheap' ? 0.55 : 1) * less(s, 'resCost', 0.4));
}

// ---------------------------------------------------------------- labourer

export const LABOURER_WAGE = 12;
/** "Cheap only" skips a resource priced more than this above its base price. */
export const CHEAP_LIMIT = 1.15;

export function newLabourer(): Labourer {
  return { hired: false, targets: { iron: 0, coal: 0, wood: 0, sulfur: 0, leather: 0 }, reserve: 300, cheapOnly: false, last: null };
}

/**
 * Suggested stock: enough for one full batch of the most demanding known
 * recipe in every open workshop.
 */
export function suggestTargets(s: GameState, capacity: (ws: WorkshopId) => number): Record<Resource, number> {
  const t: Record<Resource, number> = { iron: 0, coal: 0, wood: 0, sulfur: 0, leather: 0 };
  const byWs = new Map<WorkshopId, ItemId[]>();
  for (const id of knownItems(s)) {
    const ws = CATALOG[id].workshop;
    byWs.set(ws, [...(byWs.get(ws) ?? []), id]);
  }
  for (const [ws, ids] of byWs) {
    const cap = capacity(ws);
    for (const r of RESOURCES) {
      const most = Math.max(0, ...ids.map((id) => CATALOG[id].materials[r] ?? 0));
      t[r] += most * cap;
    }
  }
  return t;
}

/** Morning shopping run. Mutates the draft state; returns a one-line summary or null. */
export function mutLabourerShop(s: GameState): string | null {
  const l = s.labourer;
  if (!l?.hired) return null;
  const bought: { res: Resource; qty: number; cost: number }[] = [];
  const skipped: string[] = [];
  for (const r of RESOURCES) {
    const need = Math.max(0, (l.targets[r] ?? 0) - s.materials[r]);
    if (!need) continue;
    const p = s.prices[r];
    if (l.cheapOnly && p > RESOURCE_INFO[r].basePrice * CHEAP_LIMIT) {
      skipped.push(L(`${RESOURCE_INFO[r].name} (drahé)`, `${RESOURCE_INFO[r].name} (too dear)`));
      continue;
    }
    const afford = Math.floor(Math.max(0, s.gold - l.reserve) / p);
    const qty = Math.min(need, afford);
    if (qty <= 0) {
      skipped.push(L(`${RESOURCE_INFO[r].name} (rezerva)`, `${RESOURCE_INFO[r].name} (reserve)`));
      continue;
    }
    const cost = qty * p;
    s.gold -= cost;
    s.materials[r] += qty;
    s.todayLedger.expenses += cost;
    s.todayLedger.items.push({ label: L(`Nádeník: ${RESOURCE_INFO[r].name} ×${qty}`, `Labourer: ${RESOURCE_INFO[r].name} ×${qty}`), amount: -cost });
    s.flags[`pressure_${r}`] = (s.flags[`pressure_${r}`] ?? 0) + Math.max(0, qty - 4);
    bought.push({ res: r, qty, cost });
  }
  l.last = { day: s.day, bought, skipped };
  if (!bought.length && !skipped.length) return null;
  const spent = bought.reduce((a, b) => a + b.cost, 0);
  const parts = bought.map((b) => `${RESOURCE_INFO[b.res].name} ×${b.qty}`).join(', ');
  return L(`Nádeník nakoupil${parts ? `: ${parts} za ${spent} zl.` : ' nic.'}${skipped.length ? ` Vynechal: ${skipped.join(', ')}.` : ''}`, `Labourer bought${parts ? `: ${parts} for ${spent} g` : ' nothing'}.${skipped.length ? ` Skipped: ${skipped.join(', ')}.` : ''}`);
}
