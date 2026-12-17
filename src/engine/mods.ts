// Per-war modifiers read all over the engine: field commanders' character, the
// market's character, this war's recipe twists and the mid-war turn of events.
// A leaf module (types and i18n only) so that campaign/economy can import it.
import type { Faction, GameState, GeneralTrait, ItemId, Resource, TechMod } from './types';
import { L } from '../i18n';

export interface TraitInfo {
  name: string;
  icon: string;
  desc: string;
  /** Power multiplier when attacking / defending. */
  attack: number;
  defense: number;
  /** Troop and morale loss multipliers. */
  loss: number;
  morale: number;
  /** Contract price multiplier, extra units per order, bonus for recipes beyond the basics. */
  price: number;
  qty: number;
  newTech: number;
  /** Trust gained per delivery, suspicion gained. */
  trust: number;
  suspicion: number;
}

export const GENERAL_TRAITS: Record<GeneralTrait, TraitInfo> = {
  CAUTIOUS: {
    name: L('Opatrný', 'Cautious'),
    icon: '🛡',
    desc: L('Brání se pevně (+10 %), útočí váhavě (−8 %) a šetří vojáky.', 'Holds firm in defence (+10 %), attacks hesitantly (−8 %) and spares his men.'),
    attack: 0.92,
    defense: 1.1,
    loss: 0.85,
    morale: 1,
    price: 1,
    qty: 0,
    newTech: 1,
    trust: 1,
    suspicion: 1,
  },
  BUTCHER: {
    name: L('Řezník', 'Butcher'),
    icon: '⚔',
    desc: L('Útočí za každou cenu (+8 %). Ztráty jsou o 40 % vyšší, a tak kupuje víc zbraní.', 'Attacks at any cost (+8 %). Losses are 40 % higher, so he buys more weapons.'),
    attack: 1.08,
    defense: 1,
    loss: 1.4,
    morale: 1.1,
    price: 1,
    qty: 2,
    newTech: 1,
    trust: 1,
    suspicion: 1,
  },
  INNOVATOR: {
    name: L('Inovátor', 'Innovator'),
    icon: '🔬',
    desc: L('Za zbraně z nových receptů z Rýsovny platí o 25 % víc.', 'Pays 25 % more for weapons from new recipes out of the drafting room.'),
    attack: 1,
    defense: 1,
    loss: 1,
    morale: 1,
    price: 1,
    qty: 0,
    newTech: 1.25,
    trust: 1,
    suspicion: 1,
  },
  CORRUPT: {
    name: L('Úplatný', 'Corrupt'),
    icon: '💰',
    desc: L('Platí o 10 % méně, ale důvěru získáte o polovinu rychleji a podezření roste pomaleji.', 'Pays 10 % less, but you win trust half again as fast and suspicion grows slower.'),
    attack: 1,
    defense: 1,
    loss: 1,
    morale: 1,
    price: 0.9,
    qty: 0,
    newTech: 1,
    trust: 1.5,
    suspicion: 0.7,
  },
  VETERAN: {
    name: L('Veterán', 'Veteran'),
    icon: '🎖',
    desc: L('Starý harcovník: o 40 % menší ztráty morálky a o 3 % silnější armáda.', 'An old campaigner: 40 % smaller morale losses and a 3 % stronger army.'),
    attack: 1.03,
    defense: 1.03,
    loss: 1,
    morale: 0.6,
    price: 1,
    qty: 0,
    newTech: 1,
    trust: 1,
    suspicion: 1,
  },
};

const NEUTRAL: TraitInfo = { ...GENERAL_TRAITS.VETERAN, attack: 1, defense: 1, morale: 1 };

/** Modifiers of a side's commander (neutral when the war has no commanders). */
export function gmods(s: GameState, f: Faction): TraitInfo {
  const g = s.generals?.[f];
  return g ? GENERAL_TRAITS[g.trait] : NEUTRAL;
}

/** Market character and the twist of the war, as a price multiplier for a material. */
export function priceMult(s: GameState, r: Resource): number {
  let m = s.priceMods?.[r] ?? 1;
  const t = s.twist;
  if (t?.active) {
    if (t.id === 'BLOCKADE' && (r === 'sulfur' || r === 'leather')) m *= 1.3;
    if (t.id === 'NEW_VEIN' && t.res === r) m *= 0.65;
    if (t.id === 'FLOOD' && r === 'wood') m *= 1.35;
  }
  return m;
}

/** Twist effect on a side's daily treasury income. */
export function incomeMult(s: GameState, f: Faction): number {
  const t = s.twist;
  return t?.active && t.id === 'BLOCKADE' && t.faction === f ? 0.5 : 1;
}

export function techMod(s: GameState, id: ItemId): TechMod | undefined {
  return s.techMods?.[id];
}

export const TECH_MOD_INFO: Record<TechMod, { name: string; icon: string; desc: string }> = {
  banned: { name: L('nedostupné', 'unavailable'), icon: '⛔', desc: L('V téhle válce tenhle recept nikdo neprodá. Obejdete se bez něj.', 'Nobody sells this recipe in this war. You will have to do without it.') },
  cheap: { name: L('levný vývoj', 'cheap research'), icon: '✨', desc: L('Výkresy koluji po městě: vývoj stojí o 45 % méně a trvá o den kratší.', 'The drawings are going round town: research costs 45 % less and takes a day less.') },
  dear: { name: L('drahý vývoj', 'dear research'), icon: '🔒', desc: L('Cech tají výkresy: vývoj stojí o 50 % víc a trvá o den déle.', 'The guild guards the drawings: research costs 50 % more and takes a day longer.') },
};
