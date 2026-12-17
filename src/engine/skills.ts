// Strom dovedností — the player's own play style. Eight paths, four steps each.
// Every step costs gold and takes days to learn (one at a time); the chosen focus
// path is cheaper and faster, and its first step comes free. Replaces the masters.
import type { GameState } from './types';
import { L } from '../i18n';

export type PathId = 'ARMS' | 'SABOTEUR' | 'SMUGGLER' | 'BANKER' | 'DIPLOMAT' | 'INDUSTRY' | 'INVENTOR' | 'MERCHANT';
export type SkillId = `${PathId}_${1 | 2 | 3 | 4}`;

export interface PathInfo {
  id: PathId;
  icon: string;
  color: string;
  name: string;
  /** One line: who plays this way. */
  style: string;
}

export interface SkillInfo {
  id: SkillId;
  path: PathId;
  tier: 1 | 2 | 3 | 4;
  icon: string;
  name: string;
  /** Short effect, shown on the tile. */
  effect: string;
  /** Where the player sees it work. */
  where: string;
}

export const PATHS: PathInfo[] = [
  { id: 'ARMS', icon: '⚒', color: '#f08a3c', name: L('Zbrojíř', 'Armourer'), style: L('Vyrábět víc, rychleji a lépe.', 'Make more, faster and better.') },
  { id: 'SABOTEUR', icon: '🗡', color: '#ee5f4c', name: L('Sabotér', 'Saboteur'), style: L('Vadné zbraně, které nikdo neodhalí.', 'Flawed weapons nobody catches.') },
  { id: 'SMUGGLER', icon: '🌙', color: '#a98be0', name: L('Pašerák', 'Smuggler'), style: L('Černý trh a šizení bez následků.', 'Black market and cheating without the fallout.') },
  { id: 'BANKER', icon: '🏦', color: '#e8b04a', name: L('Bankéř', 'Banker'), style: L('Ať pracují peníze: dluhopisy, úroky, sázky.', 'Let money work: bonds, interest, bets.') },
  { id: 'DIPLOMAT', icon: '🤝', color: '#34b98b', name: L('Diplomat', 'Diplomat'), style: L('Důvěra armád a lepší ceny zakázek.', 'Army trust and better contract prices.') },
  { id: 'INDUSTRY', icon: '⛏', color: '#9fb0c0', name: L('Průmyslník', 'Industrialist'), style: L('Vlastní doly a pece místo nakupování.', 'Own mines and kilns instead of buying.') },
  { id: 'INVENTOR', icon: '🔬', color: '#4aa8e8', name: L('Vynálezce', 'Inventor'), style: L('Rychlý vývoj receptů a kvalita.', 'Fast recipe research and quality.') },
  { id: 'MERCHANT', icon: '🏘', color: '#3fd6c4', name: L('Kupec', 'Merchant'), style: L('Prodávat městu, válku nechat válčit.', 'Sell to the town, let the war be.') },
];

export const PATH_BY_ID = Object.fromEntries(PATHS.map((p) => [p.id, p])) as Record<PathId, PathInfo>;

const S = (path: PathId, tier: 1 | 2 | 3 | 4, icon: string, name: string, effect: string, where: string): SkillInfo => ({ id: `${path}_${tier}`, path, tier, icon, name, effect, where });

export const SKILLS: SkillInfo[] = [
  S('ARMS', 1, '⚡', L('Rychlé ruce', 'Quick hands'), L('30 % šance, že výroba skončí o den dřív', '30 % chance a batch finishes a day early'), L('Manufaktura', 'Manufactory')),
  S('ARMS', 2, '📦', L('Velké dávky', 'Big batches'), L('+2 ks do každé dávky ve všech dílnách', '+2 pcs per batch in every workshop'), L('Manufaktura', 'Manufactory')),
  S('ARMS', 3, '🏆', L('Mistrovská dílna', 'Master workshop'), L('Mistrovská kvalita stojí ×1,2 surovin místo ×1,5', 'Masterwork costs ×1.2 materials instead of ×1.5'), L('Manufaktura › kvalita', 'Manufactory › quality')),
  S('ARMS', 4, '⚙', L('Pásová výroba', 'Assembly line'), L('Každý výrobek o den rychleji (min. 1 den)', 'Every product a day faster (min. 1 day)'), L('Manufaktura', 'Manufactory')),

  S('SABOTEUR', 1, '🎭', L('Skryté vady', 'Hidden flaws'), L('Přejímky a bitvy odhalí sabotáž o 30 % hůř', 'Inspections and battles catch sabotage 30 % less'), L('Dodávky, bitvy', 'Deliveries, battles')),
  S('SABOTEUR', 2, '🌑', L('Noční učeň', 'Night apprentice'), L('Návštěva u Grimmů o 30 % levnější a +20 % úspěch', 'Visits to the Grimms 30 % cheaper and +20 % success'), L('Audienční síň › Grimm', 'Audience Hall › Grimm')),
  S('SABOTEUR', 3, '💨', L('Zametené stopy', 'Swept tracks'), L('Podezření u obou klesá o 2 denně místo 1', 'Suspicion with both falls by 2 a day instead of 1'), L('Každou noc', 'Every night')),
  S('SABOTEUR', 4, '🗝', L('Mistr klamu', 'Master of deceit'), L('Padělatel a důkazy o 40 % levnější, důkazy nikdy neselžou', 'Forger and evidence 40 % cheaper, evidence never backfires'), L('Audienční síň › stopy', 'Audience Hall › tracks')),

  S('SMUGGLER', 1, '🌑', L('Noční cesty', 'Night roads'), L('Černý trh platí o 25 % víc', 'The black market pays 25 % more'), L('Sklad › černý trh', 'Stock › black market')),
  S('SMUGGLER', 2, '⚖', L('Upravené váhy', 'Tuned scales'), L('Šizení ve městě se odhalí o polovinu méně', 'Cheating in town is caught half as often'), L('Město', 'Town')),
  S('SMUGGLER', 3, '💤', L('Bez řečí', 'No talk'), L('Prodej na černém trhu nezvyšuje podezření', 'Black-market sales raise no suspicion'), L('Sklad › černý trh', 'Stock › black market')),
  S('SMUGGLER', 4, '⛵', L('Pašerácká síť', 'Smuggling ring'), L('Každé ráno 2 ks nejdražší suroviny zdarma', 'Every morning 2 pcs of the dearest material free'), L('Ranní sklad', 'Morning stock')),

  S('BANKER', 1, '📜', L('Lepší kupony', 'Better coupons'), L('Úrok z dluhopisů ×1,5', 'Bond interest ×1.5'), L('Každý večer', 'Every evening')),
  S('BANKER', 2, '🎲', L('Sázkař', 'Gambler'), L('Výhry ze sázek o 25 % vyšší', 'Bet winnings 25 % higher'), L('Město › sázkař', 'Town › bookmaker')),
  S('BANKER', 3, '💰', L('Spořitelna', 'Savings bank'), L('Každé ráno 2 % úrok z pokladny (max 60 zl.)', 'Every morning 2 % interest on your treasury (max 60 g)'), L('Každé ráno', 'Every morning')),
  S('BANKER', 4, '🛡', L('Pojištění', 'Insurance'), L('Nesplacené dluhopisy neztrácí hodnotu', 'Defaulted bonds keep their value'), L('Dluhopisy', 'Bonds')),

  S('DIPLOMAT', 1, '🍞', L('Vlídné slovo', 'Kind word'), L('Důvěra z dodávek ×1,4', 'Trust from deliveries ×1.4'), L('Dodávky', 'Deliveries')),
  S('DIPLOMAT', 2, '🎯', L('Smlouvání', 'Bargaining'), L('Smlouvání má o 15 % větší šanci', 'Haggling has 15 % better odds'), L('Audienční síň', 'Audience Hall')),
  S('DIPLOMAT', 3, '🕊', L('Dlouhá paměť', 'Long memory'), L('Vysoká důvěra se ztrácí poloviční rychlostí', 'High trust fades half as fast'), L('Každou noc', 'Every night')),
  S('DIPLOMAT', 4, '👑', L('Dvorní dodavatel', 'Court supplier'), L('Všechny zakázky platí o 10 % víc', 'Every contract pays 10 % more'), L('Dodávky', 'Deliveries')),

  S('INDUSTRY', 1, '⛏', L('Bohatší žíly', 'Richer veins'), L('Každý vlastní zdroj +1 kus denně', 'Every own site +1 pc a day'), L('Město › zdroje', 'Town › sites')),
  S('INDUSTRY', 2, '🏗', L('Levná stavba', 'Cheap building'), L('Stavba a rozšíření zdrojů o 30 % levnější', 'Building and expanding sites 30 % cheaper'), L('Město › zdroje', 'Town › sites')),
  S('INDUSTRY', 3, '🔧', L('Úsporný provoz', 'Lean running'), L('Údržba zdrojů o polovinu nižší', 'Site upkeep halved'), L('Každý večer', 'Every evening')),
  S('INDUSTRY', 4, '🏭', L('Nezastavitelné doly', 'Unstoppable mines'), L('Zdroje jedou i při boji poblíž a dávají ×1,5', 'Sites run even with fighting nearby and give ×1.5'), L('Každé ráno', 'Every morning')),

  S('INVENTOR', 1, '🖋', L('Rýsovací prkno', 'Drawing board'), L('Vývoj receptů o den kratší', 'Recipe research a day shorter'), L('Manufaktura › Rýsovna', 'Manufactory › drafting room')),
  S('INVENTOR', 2, '🗺', L('Levné plány', 'Cheap plans'), L('Vývoj receptů o 30 % levnější', 'Recipe research 30 % cheaper'), L('Manufaktura › Rýsovna', 'Manufactory › drafting room')),
  S('INVENTOR', 3, '⚗', L('Chytré náhražky', 'Clever substitutes'), L('Náhražky projdou každou přejímkou a nebudí podezření', 'Substitutes pass every inspector and raise no suspicion'), L('Dodávky', 'Deliveries')),
  S('INVENTOR', 4, '✨', L('Geniální konstrukce', 'Ingenious design'), L('Mistrovské zboží se prodává o 15 % dráž', 'Masterwork sells 15 % dearer'), L('Dodávky, město', 'Deliveries, town')),

  S('MERCHANT', 1, '🧺', L('Stálí zákazníci', 'Regulars'), L('Město denně koupí o 3 ks víc', 'The town buys 3 more pcs a day'), L('Město', 'Town')),
  S('MERCHANT', 2, '🎖', L('Dobrá značka', 'Good name'), L('Město platí o 20 % víc', 'The town pays 20 % more'), L('Město', 'Town')),
  S('MERCHANT', 3, '🍺', L('Přítel cechu', 'Friend of the guild'), L('Pověst se vrací 2× rychleji a řeči utichnou dřív', 'Reputation returns twice as fast and gossip dies sooner'), L('Každou noc', 'Every night')),
  S('MERCHANT', 4, '🛒', L('Obchodní dům', 'Trading house'), L('Město kupuje vše, co vyrobíte', 'The town buys everything you make'), L('Město', 'Town')),
];

export const SKILL_BY_ID = Object.fromEntries(SKILLS.map((s) => [s.id, s])) as Record<SkillId, SkillInfo>;

export const SKILL_COST = [0, 220, 420, 680, 950];
export const SKILL_DAYS = [0, 1, 2, 3, 4];
/** Changing focus later costs this (the free first step stays). */
export const REFOCUS_COST = 400;

export interface SkillsState {
  focus: PathId | null;
  known: SkillId[];
  training: { id: SkillId; daysLeft: number; daysTotal: number } | null;
}

export function newSkills(): SkillsState {
  return { focus: null, known: [], training: null };
}

export function has(s: GameState, id: SkillId): boolean {
  return !!s.skills?.known.includes(id);
}

export function pathSteps(s: GameState, p: PathId): number {
  return [1, 2, 3, 4].filter((t) => has(s, `${p}_${t}` as SkillId)).length;
}

export type SkillState = 'known' | 'training' | 'available' | 'locked';

export function skillState(s: GameState, id: SkillId): SkillState {
  if (has(s, id)) return 'known';
  if (s.skills?.training?.id === id) return 'training';
  const sk = SKILL_BY_ID[id];
  return sk.tier === 1 || has(s, `${sk.path}_${sk.tier - 1}` as SkillId) ? 'available' : 'locked';
}

export function skillCost(s: GameState, id: SkillId): number {
  const sk = SKILL_BY_ID[id];
  const base = SKILL_COST[sk.tier] * (s.tutorial ? 0.6 : 1);
  return Math.round((s.skills?.focus === sk.path ? base * 0.65 : base) / 10) * 10;
}

export function skillDays(s: GameState, id: SkillId): number {
  const sk = SKILL_BY_ID[id];
  return Math.max(1, SKILL_DAYS[sk.tier] - (s.skills?.focus === sk.path ? 1 : 0));
}

/** Mutates: choose the focus path. The first time it is free and grants step 1. */
export function mutChooseFocus(s: GameState, p: PathId): string {
  const sk = (s.skills = s.skills ?? newSkills());
  if (sk.focus === p) throw new Error(L('Toto zaměření už máte.', 'You already have this focus.'));
  const first = !sk.focus;
  if (!first) {
    if (s.gold < REFOCUS_COST) throw new Error(L(`Změna zaměření stojí ${REFOCUS_COST} zl.`, `Changing focus costs ${REFOCUS_COST} g.`));
    s.gold -= REFOCUS_COST;
    s.todayLedger.expenses += REFOCUS_COST;
    s.todayLedger.items.push({ label: L('Změna zaměření', 'Change of focus'), amount: -REFOCUS_COST });
  }
  sk.focus = p;
  const step1 = `${p}_1` as SkillId;
  if (first && !sk.known.includes(step1)) {
    sk.known.push(step1);
    if (sk.training?.id === step1) sk.training = null;
  }
  const info = PATH_BY_ID[p];
  return first
    ? L(`Zaměření: ${info.name}. ${SKILL_BY_ID[step1].name} umíte hned, další kroky cesty jsou levnější a rychlejší.`, `Focus: ${info.name}. You know ${SKILL_BY_ID[step1].name} at once; further steps on this path are cheaper and faster.`)
    : L(`Nové zaměření: ${info.name}.`, `New focus: ${info.name}.`);
}

/** Mutates: pay and start learning a step. */
export function mutStartSkill(s: GameState, id: SkillId): string {
  const sk = (s.skills = s.skills ?? newSkills());
  const st = skillState(s, id);
  if (st === 'known') throw new Error(L('Tohle už umíte.', 'You already know this.'));
  if (sk.training) throw new Error(L(`Už se učíte: ${SKILL_BY_ID[sk.training.id].name}.`, `Already learning: ${SKILL_BY_ID[sk.training.id].name}.`));
  if (st === 'locked') throw new Error(L('Nejdřív se naučte předchozí krok cesty.', 'Learn the previous step of the path first.'));
  const cost = skillCost(s, id);
  if (s.gold < cost) throw new Error(L(`Stojí ${cost} zl.`, `It costs ${cost} g.`));
  const days = skillDays(s, id);
  s.gold -= cost;
  s.todayLedger.expenses += cost;
  s.todayLedger.items.push({ label: L(`Dovednost: ${SKILL_BY_ID[id].name}`, `Skill: ${SKILL_BY_ID[id].name}`), amount: -cost });
  sk.training = { id, daysLeft: days, daysTotal: days };
  return L(`Učíte se: ${SKILL_BY_ID[id].name} (${days} ${days === 1 ? 'den' : days < 5 ? 'dny' : 'dní'}).`, `Learning: ${SKILL_BY_ID[id].name} (${days} ${days === 1 ? 'day' : 'days'}).`);
}

/** Overnight: training counts down. Returns the chronicle line when a step is learned. */
export function mutProgressSkill(s: GameState): string | null {
  const t = s.skills?.training;
  if (!t) return null;
  t.daysLeft -= 1;
  if (t.daysLeft > 0) return null;
  s.skills!.known.push(t.id);
  s.skills!.training = null;
  const info = SKILL_BY_ID[t.id];
  return L(`Nová dovednost: ${info.name} — ${info.effect}.`, `New skill: ${info.name} — ${info.effect}.`);
}
