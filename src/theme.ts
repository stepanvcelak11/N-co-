import { L } from './i18n';
// Visual identity: each part of the game has its own colour so the player always
// knows where they are, and resources / states read at a glance instead of by text.
import { createContext, useContext } from 'react';
import type { ChronicleKind, Resource, WorkshopId } from './engine/types';
import type { ViewId } from './store/gameStore';

export const SECTION: Record<ViewId, { color: string; tint: string; name: string }> = {
  map: { color: '#e8b04a', tint: '#e8b04a1a', name: L('Mapa', 'Map') },
  workshop: { color: '#ff8f3a', tint: '#ff8f3a1a', name: L('Manufaktura', 'Manufactory') },
  diplomacy: { color: '#c08cff', tint: '#c08cff1a', name: L('Audienční síň', 'Audience Hall') },
  management: { color: '#46d690', tint: '#46d6901a', name: L('Správa', 'Management') },
  town: { color: '#2fd4bf', tint: '#2fd4bf1a', name: L('Město', 'Town') },
  skills: { color: '#f27ad0', tint: '#f27ad01a', name: L('Dovednosti', 'Skills') },
};

export const RESOURCE_COLOR: Record<Resource, string> = {
  iron: '#9fb4c8',
  coal: '#7d7d86',
  wood: '#c8925a',
  sulfur: '#e3cf4a',
  leather: '#b8735a',
};

/** Semantic status colours (good / warning / danger / info). */
export const STATUS = { good: '#3fd68f', warn: '#ffae3d', bad: '#ff5f4f', info: '#6fa8d6', muted: '#d2be96' } as const;
export type StatusKind = keyof typeof STATUS;

/** Accent of the section currently on screen; panels pick it up automatically. */
export const AccentContext = createContext<string | null>(null);
export const useAccent = () => useContext(AccentContext);

export const WORKSHOP_COLOR: Record<WorkshopId, string> = {
  FORGE: '#ff8f3a',
  CARPENTRY: '#c8a05a',
  ALCHEMY: '#2fd4bf',
  LOGISTICS: '#7fa8e0',
};

/** Attack vs. defence are shown in two fixed colours across the whole game. */
export const ROLE_COLOR = { ATTACK: '#ef6a52', DEFENSE: '#6fa8d6' } as const;

/** Chronicle entry kinds: one icon and colour everywhere (kronika, zápisník, ranní hlášení). */
export const KIND_STYLE: Record<ChronicleKind, { icon: string; color: string }> = {
  WAR: { icon: '⚔', color: '#ef6a52' },
  TRADE: { icon: '💰', color: '#ffcc4d' },
  FINANCE: { icon: '🏦', color: '#ffcc4d' },
  WORKSHOP: { icon: '⚒', color: '#ff8f3a' },
  INTRIGUE: { icon: '🕯', color: '#c08cff' },
  EVENT: { icon: '📜', color: '#6fa8d6' },
};
