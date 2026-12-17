// Výsady vítěze: holding the war on one side of the map instead of the middle.
// A faction that holds most of the territory and trusts you pays a daily
// privilege and adds a premium to its new contracts. The deeper it pushes, the
// bigger the privilege — and the closer the other capital is to falling.
import { FACTION_INFO } from './campaign';
import type { Faction, GameState } from './types';
import { L } from '../i18n';
import { mod } from './skills';

export const PRIVILEGE = {
  minNodes: 4,
  minTrust: 45,
  stipend: [0, 40, 90, 150],
  pricePerLevel: 0.05,
};

export const PRIVILEGE_NAME: Record<Faction, string> = {
  EMPIRE: L('Dvorní dodavatel Impéria', "Purveyor to the Imperial Court"),
  ALLIANCE: L('Výsadní listina Aliance', "Alliance Charter"),
};

export interface Privilege {
  faction: Faction;
  level: number;
  stipend: number;
  priceBonus: number;
  nodes: number;
}

export function nodesHeld(s: GameState, f: Faction): number {
  return s.nodeOwner.filter((o) => o === f).length;
}

/** What the leading side would give you (active only with enough trust). */
export function privilegeOffer(s: GameState): (Privilege & { active: boolean; missingTrust: number }) | null {
  for (const f of ['EMPIRE', 'ALLIANCE'] as Faction[]) {
    const nodes = nodesHeld(s, f);
    if (nodes < PRIVILEGE.minNodes) continue;
    const level = Math.min(3, nodes - PRIVILEGE.minNodes + 1);
    const trust = s.factions[f].trust;
    const need = PRIVILEGE.minTrust - mod(s, 'privTrust');
    return {
      faction: f,
      level,
      nodes,
      stipend: PRIVILEGE.stipend[level],
      priceBonus: level * PRIVILEGE.pricePerLevel,
      active: trust >= need,
      missingTrust: Math.max(0, Math.ceil(need - trust)),
    };
  }
  return null;
}

export function activePrivilege(s: GameState): Privilege | null {
  const o = privilegeOffer(s);
  return o && o.active ? o : null;
}

/** Contract price multiplier for a faction's new offers. */
export function privilegePriceMult(s: GameState, f: Faction): number {
  const p = activePrivilege(s);
  return p && p.faction === f ? 1 + p.priceBonus : 1;
}

/** Daily stipend, paid from the faction's war chest. Mutates; returns a chronicle line when the privilege changes. */
export function mutPayPrivilege(s: GameState): string | null {
  const p = activePrivilege(s);
  const key = p ? (p.faction === 'EMPIRE' ? 1 : -1) * p.level : 0;
  const prev = s.flags.privilege ?? 0;
  s.flags.privilege = key;
  if (p) {
    const fs = s.factions[p.faction];
    if (fs.treasury >= p.stipend) {
      fs.treasury -= p.stipend;
      s.gold += p.stipend;
      s.todayLedger.income += p.stipend;
      s.todayLedger.items.push({ label: L(`Výsada: ${FACTION_INFO[p.faction].short}`, `Privilege: ${FACTION_INFO[p.faction].short}`), amount: p.stipend });
    }
  }
  if (key === prev) return null;
  if (!p) return L('Výsada vítěze zanikla: žádná strana už nedrží většinu území (nebo vám přestala věřit).', "The winner's privilege has lapsed: no side holds most of the territory any more (or it stopped trusting you).");
  return L(`${PRIVILEGE_NAME[p.faction]} (stupeň ${p.level}): ${p.stipend} zl. denně a zakázky ${FACTION_INFO[p.faction].short === 'Impérium' ? 'Impéria' : 'Aliance'} +${Math.round(p.priceBonus * 100)} %.`, `${PRIVILEGE_NAME[p.faction]} (level ${p.level}): ${p.stipend} g a day and ${p.faction === 'EMPIRE' ? 'Empire' : 'Alliance'} contracts +${Math.round(p.priceBonus * 100)} %.`);
}
