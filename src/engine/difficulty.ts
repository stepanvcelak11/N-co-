// Difficulty presets. No dependencies so every engine module can import it.
import type { DifficultyId } from './types';
import { L } from '../i18n';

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
  /** How lopsided the war starts: the favoured side's army edge (0.2 = +20 % strength). */
  imbalance: number;
  /** Start the front one node closer to the underdog's capital. */
  frontShift: boolean;
}

export const DIFFICULTY: Record<DifficultyId, DifficultyDef> = {
  APPRENTICE: {
    id: 'APPRENTICE',
    name: L('Učeň', "Apprentice"),
    desc: L('Víc zlata na startu, levnější mzdy, slepší inspektoři a líná konkurence.', "More starting gold, cheaper wages, blinder inspectors and lazy rivals."),
    startGold: 3300,
    wageMult: 0.85,
    detectMult: 0.7,
    rivalAggression: 0.5,
    priceMult: 1.02,
    imbalance: 0.12,
    frontShift: false,
  },
  MASTER: {
    id: 'MASTER',
    name: L('Mistr', "Master"),
    desc: L('Vyvážená válka, jak ji navrhl autor.', "A balanced war, as the designer intended."),
    startGold: 2600,
    wageMult: 1,
    detectMult: 1,
    rivalAggression: 1,
    priceMult: 1,
    imbalance: 0.2,
    frontShift: false,
  },
  GUILDMASTER: {
    id: 'GUILDMASTER',
    name: L('Cechmistr', "Guildmaster"),
    desc: L('Málo zlata, drahé mzdy, ostražité armády a nemilosrdná slévárna Grimmů.', "Little gold, expensive wages, watchful armies and the merciless Grimm foundry."),
    startGold: 1900,
    wageMult: 1.15,
    detectMult: 1.35,
    rivalAggression: 1.6,
    priceMult: 0.95,
    imbalance: 0.27,
    frontShift: true,
  },
  IRON: {
    id: 'IRON',
    name: L('Železná pěst', "Iron Fist"),
    desc: L('Pro veterány. Jedna armáda drtí druhou, fronta je u bran, zlata je málo a každá chyba se trestá.', "For veterans. One army crushes the other, the front is at the gates, gold is scarce and every mistake is punished."),
    startGold: 1600,
    wageMult: 1.2,
    detectMult: 1.5,
    rivalAggression: 1.9,
    priceMult: 0.93,
    imbalance: 0.34,
    frontShift: true,
  },
};

export function diff(s: { difficulty?: DifficultyId }): DifficultyDef {
  return DIFFICULTY[s.difficulty ?? 'MASTER'];
}
