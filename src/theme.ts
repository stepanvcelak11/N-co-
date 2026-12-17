import { L } from './i18n';
// Visual identity: each part of the game has its own colour so the player always
// knows where they are, and resources / states read at a glance instead of by text.
import { createContext, useContext } from 'react';
import type { ChronicleKind, Resource, WorkshopId } from './engine/types';
import type { ViewId } from './store/gameStore';

export const SECTION: Record<ViewId, { color: string; tint: string; name: string }> = {
  map: { color: '#5aa9e6', tint: '#5aa9e61a', name: L('Mapa', 'Map') },
  workshop: { color: '#f08a3c', tint: '#f08a3c1a', name: L('Manufaktura', 'Manufactory') },
  diplomacy: { color: '#b48cf2', tint: '#b48cf21a', name: L('Audienční síň', 'Audience Hall') },
  management: { color: '#56c28a', tint: '#56c28a1a', name: L('Správa', 'Management') },
  town: { color: '#4cc3b0', tint: '#4cc3b01a', name: L('Město', 'Town') },
};

export const RESOURCE_COLOR: Record<Resource, string> = {
  iron: '#9fb4c8',
  coal: '#7d7d86',
  wood: '#c8925a',
  sulfur: '#e3cf4a',
  leather: '#b8735a',
};

/** Semantic status colours (good / warning / danger / info). */
export const STATUS = { good: '#4cc38a', warn: '#f0a33c', bad: '#e5584a', info: '#5aa9e6', muted: '#8b909c' } as const;
export type StatusKind = keyof typeof STATUS;

/** Accent of the section currently on screen; panels pick it up automatically. */
export const AccentContext = createContext<string | null>(null);
export const useAccent = () => useContext(AccentContext);

export const WORKSHOP_COLOR: Record<WorkshopId, string> = {
  FORGE: '#f08a3c',
  CARPENTRY: '#c8a05a',
  ALCHEMY: '#4cc3b0',
  LOGISTICS: '#7fa8e0',
};

/** Attack vs. defence are shown in two fixed colours across the whole game. */
export const ROLE_COLOR = { ATTACK: '#ef6a52', DEFENSE: '#5aa9e6' } as const;

/** Chronicle entry kinds: one icon and colour everywhere (kronika, zápisník, ranní hlášení). */
export const KIND_STYLE: Record<ChronicleKind, { icon: string; color: string }> = {
  WAR: { icon: '⚔', color: '#ef6a52' },
  TRADE: { icon: '💰', color: '#f2c14e' },
  FINANCE: { icon: '🏦', color: '#f2c14e' },
  WORKSHOP: { icon: '⚒', color: '#f08a3c' },
  INTRIGUE: { icon: '🕯', color: '#b48cf2' },
  EVENT: { icon: '📜', color: '#5aa9e6' },
};
