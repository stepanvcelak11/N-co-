// Vlastní zdroje: passive material production. Buy a site once (up to level 3);
// every morning it delivers materials for a small upkeep. A battle next to the
// site halts it for that day.
import { less, mod } from './skills';
import { RESOURCE_INFO } from './catalog';
import type { GameState, Resource, Terrain } from './types';
import { nodes } from './campaign';
import { RESOURCES } from './types';
import { L } from '../i18n';

export interface SiteDef {
  name: string;
  icon: string;
  /** Price of reaching level 1, 2, 3. */
  cost: [number, number, number];
  /** Units per level per day. */
  out: number;
  /** Gold per level per day. */
  upkeep: number;
  /** Battle at one of these map nodes stops the site that day. */
  /** Terrains whose battle stops this site (positions differ per war). */
  haltNodes: Terrain[];
  flavor: string;
}

export const SITES: Record<Resource, SiteDef> = {
  iron: { name: L('Podíl v Železných dolech', "Share in the Iron Mines"), icon: '⛏', cost: [480, 650, 860], out: 2, upkeep: 14, haltNodes: ['MINES'], flavor: L('Vaše štola v dolech. Když se o doly bojuje, nekope se.', "Your own gallery in the mines. When the mines are fought over, nobody digs.") },
  coal: { name: L('Uhlířský milíř', "Charcoal kiln"), icon: '🔥', cost: [370, 500, 670], out: 2, upkeep: 10, haltNodes: ['COALFIELDS'], flavor: L('Milíř u Uhelných pánví. Bitva o pánve ho zastaví.', "A kiln by the Coal Basins. A battle for the basins stops it.") },
  wood: { name: L('Pila na Rudé řece', "Red River sawmill"), icon: '🪚', cost: [370, 500, 670], out: 3, upkeep: 12, haltNodes: ['BRIDGE', 'SWAMP'], flavor: L('Voda žene pilu, dokud se nebojuje u mostu nebo v bažinách.', "The river drives the saw unless there is fighting at the bridge or in the marshes.") },
  sulfur: { name: L('Ledkárna', "Saltpetre works"), icon: '⚗', cost: [370, 500, 650], out: 1, upkeep: 9, haltNodes: [], flavor: L('Smradlavé jámy za městem. Pomalé, ale nikdo je nechce dobýt.', "Stinking pits outside town. Slow, but nobody wants to conquer them.") },
  leather: { name: L('Koželužna', "Tannery"), icon: '🧵', cost: [410, 550, 710], out: 2, upkeep: 12, haltNodes: [], flavor: L('Vydělané kůže od městských jatek.', "Tanned hides from the town slaughterhouse.") },
};

export const SITE_MAX = 3;
/** A site stops delivering once you hold this many units per site level (unused stock piles up otherwise). */
export const SITE_STORE = 25;

export function siteStoreCap(s: GameState, r: Resource): number {
  return SITE_STORE * siteLevel(s, r) * (1 + mod(s, 'siteStore'));
}

/** Fighting that stops a site: the terrain names of its halting provinces on this war's map. */
export function siteHaltProvinces(s: GameState, r: Resource): string[] {
  return nodes(s).filter((n) => SITES[r].haltNodes.includes(n.terrain)).map((n) => n.name);
}

export function siteLevel(s: GameState, r: Resource): number {
  return s.sites?.[r] ?? 0;
}

/** Price of the next level (lvl = current level). */
export function siteCost(s: GameState, r: Resource, lvl = siteLevel(s, r)): number {
  const c = SITES[r].cost[Math.min(lvl, SITE_MAX - 1)];
  return mod(s, 'siteCost') ? Math.round((c * less(s, 'siteCost')) / 10) * 10 : c;
}

/** Daily output at a level (defaults to the current one), skills included. */
export function siteOutput(s: GameState, r: Resource, lvl = siteLevel(s, r)): number {
  if (!lvl) return 0;
  const n = (lvl * SITES[r].out + mod(s, 'siteOut')) * (1 + mod(s, 'siteMult'));
  return Math.round(n);
}

/** Is the site stopped today by fighting next to it? */
export function siteHalted(s: GameState, r: Resource): boolean {
  if ((s.flags.sitesHaltUntil ?? 0) > s.day) return true;
  if (mod(s, 'siteNoHalt')) return false;
  const op = s.operation;
  return op.regroupDays === 0 && SITES[r].haltNodes.includes(nodes(s)[op.nodeId].terrain);
}

export function sitesUpkeep(s: GameState): number {
  const u = RESOURCES.reduce((a, r) => a + siteLevel(s, r) * SITES[r].upkeep, 0);
  return Math.round(u * less(s, 'siteUpkeep'));
}

/** Morning delivery. Mutates; returns a chronicle line or null. */
export function mutSitesProduce(s: GameState): string | null {
  const got: string[] = [];
  const halted: string[] = [];
  const full: string[] = [];
  for (const r of RESOURCES) {
    const lvl = siteLevel(s, r);
    if (!lvl) continue;
    if (siteHalted(s, r)) {
      halted.push((s.flags.sitesHaltUntil ?? 0) > s.day ? L(`${SITES[r].name} (mor v dolech)`, `${SITES[r].name} (plague in the pits)`) : L(`${SITES[r].name} (poblíž se bojuje)`, `${SITES[r].name} (fighting nearby)`));
      continue;
    }
    const room = Math.max(0, siteStoreCap(s, r) - s.materials[r]);
    if (room <= 0) {
      full.push(RESOURCE_INFO[r].name);
      continue;
    }
    const n = Math.min(siteOutput(s, r), Math.floor(room));
    s.materials[r] += n;
    got.push(`${RESOURCE_INFO[r].name} +${n}`);
  }
  if (!got.length && !halted.length && !full.length) return null;
  return L(
    `Vlastní zdroje: ${got.length ? got.join(', ') : 'nic'}.${halted.length ? ` Stojí: ${halted.join(', ')}.` : ''}${full.length ? ` Plný sklad: ${full.join(', ')}.` : ''}`,
    `Own sites: ${got.length ? got.join(', ') : 'nothing'}.${halted.length ? ` Idle: ${halted.join(', ')}.` : ''}${full.length ? ` Storage full: ${full.join(', ')}.` : ''}`,
  );
}
