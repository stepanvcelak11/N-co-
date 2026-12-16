// Difficulty presets. No dependencies so every engine module can import it.
import type { DifficultyId } from './types';

export interface DifficultyDef {
  id: DifficultyId;
  name: string;
  desc: string;
  startGold: number;
  wageMult: number;
  /** Multiplies every sabotage detection chance (battle & inspections). */
  detectMult: number;
  /** How hungrily the rival syndicate snatches unsigned offers. */
  rivalAggression: number;
  /** Multiplies the prices factions offer. */
  priceMult: number;
}

export const DIFFICULTY: Record<DifficultyId, DifficultyDef> = {
  APPRENTICE: {
    id: 'APPRENTICE',
    name: 'Učeň',
    desc: 'Víc zlata na startu, levnější mzdy, slepší inspektoři a líná konkurence.',
    startGold: 3300,
    wageMult: 0.85,
    detectMult: 0.7,
    rivalAggression: 0.5,
    priceMult: 1.02,
  },
  MASTER: {
    id: 'MASTER',
    name: 'Mistr',
    desc: 'Vyvážená válka, jak ji navrhl autor.',
    startGold: 2600,
    wageMult: 1,
    detectMult: 1,
    rivalAggression: 1,
    priceMult: 1,
  },
  GUILDMASTER: {
    id: 'GUILDMASTER',
    name: 'Cechmistr',
    desc: 'Málo zlata, drahé mzdy, ostražité armády a nemilosrdná slévárna Grimmů.',
    startGold: 1900,
    wageMult: 1.15,
    detectMult: 1.35,
    rivalAggression: 1.6,
    priceMult: 0.95,
  },
};

export function diff(s: { difficulty?: DifficultyId }): DifficultyDef {
  return DIFFICULTY[s.difficulty ?? 'MASTER'];
}
