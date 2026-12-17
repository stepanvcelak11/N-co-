// Vlastní zdroje: passive material production. Buy a site once (up to level 3);
// every morning it delivers materials for a small upkeep. A battle next to the
// site halts it for that day.
import { RESOURCE_INFO } from './catalog';
import type { GameState, Resource } from './types';
import { RESOURCES } from './types';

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
  haltNodes: number[];
  flavor: string;
}

export const SITES: Record<Resource, SiteDef> = {
  iron: { name: 'Podíl v Železných dolech', icon: '⛏', cost: [450, 600, 800], out: 2, upkeep: 10, haltNodes: [1], flavor: 'Vaše štola v dolech. Když se o doly bojuje, nekope se.' },
  coal: { name: 'Uhlířský milíř', icon: '🔥', cost: [300, 400, 550], out: 2, upkeep: 6, haltNodes: [5], flavor: 'Milíř u Uhelných pánví. Bitva o pánve ho zastaví.' },
  wood: { name: 'Pila na Rudé řece', icon: '🪚', cost: [300, 400, 550], out: 3, upkeep: 8, haltNodes: [3, 4], flavor: 'Voda žene pilu, dokud se nebojuje u mostu nebo v bažinách.' },
  sulfur: { name: 'Ledkárna', icon: '⚗', cost: [400, 550, 700], out: 1, upkeep: 6, haltNodes: [], flavor: 'Smradlavé jámy za městem. Pomalé, ale nikdo je nechce dobýt.' },
  leather: { name: 'Koželužna', icon: '🧵', cost: [380, 500, 650], out: 2, upkeep: 9, haltNodes: [], flavor: 'Vydělané kůže od městských jatek.' },
};

export const SITE_MAX = 3;

export function siteLevel(s: GameState, r: Resource): number {
  return s.sites?.[r] ?? 0;
}

/** Is the site stopped today by fighting next to it? */
export function siteHalted(s: GameState, r: Resource): boolean {
  const op = s.operation;
  return op.regroupDays === 0 && SITES[r].haltNodes.includes(op.nodeId);
}

export function sitesUpkeep(s: GameState): number {
  return RESOURCES.reduce((a, r) => a + siteLevel(s, r) * SITES[r].upkeep, 0);
}

/** Morning delivery. Mutates; returns a chronicle line or null. */
export function mutSitesProduce(s: GameState): string | null {
  const got: string[] = [];
  const halted: string[] = [];
  for (const r of RESOURCES) {
    const lvl = siteLevel(s, r);
    if (!lvl) continue;
    if (siteHalted(s, r)) {
      halted.push(`${SITES[r].name} (poblíž se bojuje)`);
      continue;
    }
    const n = lvl * SITES[r].out;
    s.materials[r] += n;
    got.push(`${RESOURCE_INFO[r].name} +${n}`);
  }
  if (!got.length && !halted.length) return null;
  return `Vlastní zdroje: ${got.length ? got.join(', ') : 'nic'}.${halted.length ? ` Stojí: ${halted.join(', ')}.` : ''}`;
}
