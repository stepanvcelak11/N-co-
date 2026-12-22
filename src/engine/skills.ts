// Strom dovedností — the player's own play style. One big shared tree: eight paths
// grow outward from your workshop like spokes. Every path has nine nodes, but each
// has its own, uneven shape (a long branch, a fork inside a branch, a trident, a
// short branch …), so no two paths branch alike.
//
// Every node costs gold, days and a skill point. You may pick up to three focus
// paths; each focus gives its root free, makes its nodes cheaper and faster, and
// adds a learning slot, so several specialisations grow at once.
import type { GameState } from './types';
import { L } from '../i18n';

export type PathId = 'ARMS' | 'SABOTEUR' | 'SMUGGLER' | 'BANKER' | 'DIPLOMAT' | 'INDUSTRY' | 'INVENTOR' | 'MERCHANT';
export type NodeKey = 'R' | 'A1' | 'A2' | 'A3' | 'B1' | 'B2' | 'B3' | 'M' | 'C';
export type SkillId = `${PathId}_${NodeKey}`;

/** Numeric effects a node adds; the engine reads their sums with `mod()`. */
export type ModKey =
  | 'quick' | 'batch' | 'queue' | 'fastDays' | 'matSave' | 'mwMat' | 'mwChance'
  | 'detect' | 'suspDecay' | 'rivalSucc' | 'rivalCost' | 'intelValue' | 'intelLeak' | 'forger' | 'plantSafe'
  | 'bmPrice' | 'bmSusp' | 'bmSat' | 'cheat' | 'smuggle' | 'matPrice'
  | 'coupon' | 'bondBonus' | 'insure' | 'bet' | 'interest' | 'interestCap'
  | 'trustGain' | 'trustKeep' | 'privTrust' | 'haggle' | 'express' | 'contractPay' | 'deadline'
  | 'siteOut' | 'siteCost' | 'siteMult' | 'siteNoHalt' | 'siteStore' | 'siteUpkeep' | 'wages' | 'sellBack' | 'upgradeCost'
  | 'resDays' | 'resCost' | 'subPass' | 'mwPrice' | 'mwTrust'
  | 'townDemand' | 'townPrice' | 'townAll' | 'townRep' | 'honestRep';

export interface PathInfo {
  id: PathId;
  icon: string;
  color: string;
  name: string;
  style: string;
  /** Names of the two branches (A, B). */
  branches: [string, string];
}

export interface SkillInfo {
  id: SkillId;
  path: PathId;
  key: NodeKey;
  tier: 1 | 2 | 3 | 4 | 5;
  icon: string;
  name: string;
  effect: string;
  where: string;
  mods: Partial<Record<ModKey, number>>;
  /** All of these must be known first. */
  requires: SkillId[];
  /** Drawing position in the shared tree: angle offset in its sector (deg) and ring. */
  ang: number;
  ring: number;
}

export const PATHS: PathInfo[] = [
  { id: 'ARMS', icon: '⚒', color: '#f08a3c', name: L('Zbrojíř', 'Armourer'), style: L('Vyrábět víc, rychleji a lépe.', 'Make more, faster and better.'), branches: [L('Rychlost', 'Speed'), L('Kvalita', 'Quality')] },
  { id: 'SABOTEUR', icon: '🗡', color: '#ee5f4c', name: L('Sabotér', 'Saboteur'), style: L('Vadné zbraně, které nikdo neodhalí.', 'Flawed weapons nobody catches.'), branches: [L('Skrývání', 'Concealment'), L('Intriky', 'Intrigue')] },
  { id: 'SMUGGLER', icon: '🌙', color: '#a98be0', name: L('Pašerák', 'Smuggler'), style: L('Černý trh a šizení bez následků.', 'Black market and cheating without the fallout.'), branches: [L('Černý trh', 'Black market'), L('Pašování', 'Smuggling')] },
  { id: 'BANKER', icon: '🏦', color: '#e8b04a', name: L('Bankéř', 'Banker'), style: L('Ať pracují peníze: dluhopisy, úroky, sázky.', 'Let money work: bonds, interest, bets.'), branches: [L('Dluhopisy', 'Bonds'), L('Úroky a sázky', 'Interest & bets')] },
  { id: 'DIPLOMAT', icon: '🤝', color: '#34b98b', name: L('Diplomat', 'Diplomat'), style: L('Důvěra armád a lepší ceny zakázek.', 'Army trust and better contract prices.'), branches: [L('Důvěra', 'Trust'), L('Obchod', 'Trade')] },
  { id: 'INDUSTRY', icon: '⛏', color: '#9fb0c0', name: L('Průmyslník', 'Industrialist'), style: L('Vlastní doly a pece místo nakupování.', 'Own mines and kilns instead of buying.'), branches: [L('Zdroje', 'Sites'), L('Provoz', 'Running costs')] },
  { id: 'INVENTOR', icon: '🔬', color: '#4aa8e8', name: L('Vynálezce', 'Inventor'), style: L('Rychlý vývoj receptů a kvalita.', 'Fast recipe research and quality.'), branches: [L('Rýsovna', 'Drafting'), L('Kvalita', 'Quality')] },
  { id: 'MERCHANT', icon: '🏘', color: '#3fd6c4', name: L('Kupec', 'Merchant'), style: L('Prodávat městu, válku nechat válčit.', 'Sell to the town, let the war be.'), branches: [L('Trh', 'Market'), L('Pověst', 'Reputation')] },
];

export const PATH_BY_ID = Object.fromEntries(PATHS.map((p) => [p.id, p])) as Record<PathId, PathInfo>;

/** One node of a path shape: prerequisites, and where it sits (angle within the
 * path's sector in degrees, ring = distance from the workshop). */
type Shape = Record<NodeKey, { req: NodeKey[]; ang: number; ring: number }>;
const SHAPES: Record<'LONG' | 'FORK' | 'TRIDENT' | 'SHORT', Shape> = {
  // long left branch, the bridge feeds the capstone, the right branch is a dead end
  LONG: {
    R: { req: [], ang: 0, ring: 1 },
    A1: { req: ['R'], ang: -10, ring: 2 },
    A2: { req: ['A1'], ang: -15, ring: 3 },
    A3: { req: ['A2'], ang: -13, ring: 4 },
    B1: { req: ['R'], ang: 12, ring: 2 },
    B2: { req: ['B1'], ang: 17, ring: 3 },
    B3: { req: ['B2'], ang: 15, ring: 4 },
    M: { req: ['A1', 'B1'], ang: 1, ring: 3 },
    C: { req: ['A3', 'M'], ang: -5, ring: 5 },
  },
  // the left branch forks again; the capstone closes the fork and the right branch
  FORK: {
    R: { req: [], ang: 0, ring: 1 },
    A1: { req: ['R'], ang: -8, ring: 2 },
    A2: { req: ['A1'], ang: -16, ring: 3 },
    A3: { req: ['A2'], ang: -17, ring: 4 },
    M: { req: ['A1'], ang: -3, ring: 3.1 },
    B1: { req: ['R'], ang: 13, ring: 2.3 },
    B2: { req: ['B1'], ang: 13, ring: 3.4 },
    B3: { req: ['B2'], ang: 9, ring: 4.3 },
    C: { req: ['M', 'B3'], ang: 1, ring: 5.2 },
  },
  // three prongs from the root; the middle prong feeds both outer ones
  TRIDENT: {
    R: { req: [], ang: 0, ring: 1 },
    A1: { req: ['R'], ang: -16, ring: 2 },
    M: { req: ['R'], ang: 0, ring: 2.2 },
    B1: { req: ['R'], ang: 16, ring: 2 },
    A2: { req: ['A1'], ang: -17, ring: 3 },
    A3: { req: ['A2', 'M'], ang: -9, ring: 4 },
    B2: { req: ['B1'], ang: 17, ring: 3.1 },
    B3: { req: ['B2', 'M'], ang: 9, ring: 4.1 },
    C: { req: ['A3', 'B3'], ang: 0, ring: 5 },
  },
  // short left branch that leans on the right; the right branch splits off a side twig
  SHORT: {
    R: { req: [], ang: 0, ring: 1 },
    A1: { req: ['R'], ang: -14, ring: 2 },
    A2: { req: ['A1'], ang: -17, ring: 3 },
    B1: { req: ['R'], ang: 6, ring: 2.1 },
    B2: { req: ['B1'], ang: 3, ring: 3.1 },
    M: { req: ['B1'], ang: 17, ring: 3 },
    B3: { req: ['B2'], ang: 7, ring: 4.1 },
    A3: { req: ['A2', 'B2'], ang: -10, ring: 4 },
    C: { req: ['B3'], ang: 4, ring: 5.1 },
  },
};
/** Which shape each path grows in; negative = mirrored. */
const PATH_SHAPE: Record<PathId, [keyof typeof SHAPES, 1 | -1]> = {
  ARMS: ['LONG', 1],
  SABOTEUR: ['FORK', -1],
  SMUGGLER: ['TRIDENT', 1],
  BANKER: ['SHORT', -1],
  DIPLOMAT: ['FORK', 1],
  INDUSTRY: ['LONG', -1],
  INVENTOR: ['SHORT', 1],
  MERCHANT: ['TRIDENT', -1],
};
export const NODE_KEYS: NodeKey[] = ['R', 'A1', 'B1', 'A2', 'M', 'B2', 'A3', 'B3', 'C'];

type Def = [NodeKey, string, string, string, string, string, Partial<Record<ModKey, number>>];
const W = {
  ws: L('Manufaktura', 'Manufactory'),
  del: L('Dodávky', 'Deliveries'),
  aud: L('Audienční síň', 'Audience Hall'),
  bm: L('Sklad › černý trh', 'Stock › black market'),
  town: L('Město', 'Town'),
  night: L('Každou noc', 'Every night'),
  morn: L('Každé ráno', 'Every morning'),
  bonds: L('Dluhopisy', 'Bonds'),
  sites: L('Město › zdroje', 'Town › sites'),
  draft: L('Manufaktura › Rýsovna', 'Manufactory › drafting room'),
  market: L('Správa › trh', 'Management › market'),
};

const DEFS: Record<PathId, Def[]> = {
  ARMS: [
    ['R', '⚡', L('Rychlé ruce', 'Quick hands'), L('15 % šance, že dávka skončí o den dřív', '15 % chance a batch finishes a day early'), W.ws, '', { quick: 0.15 }],
    ['A1', '📦', L('Velké dávky', 'Big batches'), L('+1 ks do každé dávky', '+1 pc per batch'), W.ws, '', { batch: 1 }],
    ['A2', '🗂', L('Delší fronta', 'Longer queue'), L('+1 místo ve frontě každé dílny', '+1 queue slot in every workshop'), W.ws, '', { queue: 1 }],
    ['A3', '⚙', L('Pásová výroba', 'Assembly line'), L('Každý výrobek o den rychleji (min. 1)', 'Every product a day faster (min. 1)'), W.ws, '', { fastDays: 1 }],
    ['B1', '🪚', L('Úsporný střih', 'Lean cutting'), L('O 10 % méně surovin na každou dávku', '10 % fewer materials per batch'), W.ws, '', { matSave: 0.1 }],
    ['B2', '🏆', L('Mistrovská dílna', 'Master workshop'), L('Mistrovská kvalita stojí ×1,2 surovin místo ×1,5', 'Masterwork costs ×1.2 materials instead of ×1.5'), W.ws, '', { mwMat: 0.3 }],
    ['B3', '✨', L('Zlaté ruce', 'Golden hands'), L('20 % šance, že běžná dávka vyjde mistrovská', '20 % chance a standard batch comes out masterwork'), W.ws, '', { mwChance: 0.2 }],
    ['M', '🔨', L('Tovaryšská škola', 'Journeyman school'), L('+15 % šance na dřívější dávku a +1 ks do dávky', '+15 % early-batch chance and +1 pc per batch'), W.ws, '', { quick: 0.15, batch: 1 }],
    ['C', '👑', L('Velmistr kovář', 'Grandmaster smith'), L('+2 ks do dávky a +15 % na mistrovskou dávku', '+2 pcs per batch and +15 % masterwork chance'), W.ws, '', { batch: 2, mwChance: 0.15 }],
  ],
  SABOTEUR: [
    ['R', '🎭', L('Skryté vady', 'Hidden flaws'), L('Sabotáž se odhalí o 15 % hůř', 'Sabotage is caught 15 % less'), L('Dodávky, bitvy', 'Deliveries, battles'), '', { detect: 0.15 }],
    ['A1', '🧥', L('Čisté šarže', 'Clean batches'), L('Odhalení sabotáže dalších −15 %', 'Sabotage detection a further −15 %'), L('Dodávky, bitvy', 'Deliveries, battles'), '', { detect: 0.15 }],
    ['A2', '💨', L('Zametené stopy', 'Swept tracks'), L('Podezření u obou klesá o 1 denně navíc', 'Suspicion with both falls by 1 more a day'), W.night, '', { suspDecay: 1 }],
    ['A3', '👁', L('Neviditelná ruka', 'Invisible hand'), L('Odhalení sabotáže dalších −20 %', 'Sabotage detection a further −20 %'), L('Dodávky, bitvy', 'Deliveries, battles'), '', { detect: 0.2 }],
    ['B1', '🌑', L('Noční učeň', 'Night apprentice'), L('Grimm: návštěva o 30 % levnější, +20 % úspěch', 'Grimm: visits 30 % cheaper, +20 % success'), L('Audienční síň › Grimm', 'Audience Hall › Grimm'), '', { rivalCost: 0.3, rivalSucc: 0.2 }],
    ['B2', '📰', L('Kupec tajemství', 'Secret broker'), L('Zprávy se prodají o 30 % dráž, únik je poloviční', 'Intel sells 30 % dearer, leaks are halved'), L('Audienční síň › zprávy', 'Audience Hall › intel'), '', { intelValue: 0.3, intelLeak: 0.5 }],
    ['B3', '🗝', L('Mistr klamu', 'Master of deceit'), L('Padělatel a důkazy −40 %, důkazy nikdy neselžou', 'Forger and evidence −40 %, evidence never backfires'), L('Audienční síň › stopy', 'Audience Hall › tracks'), '', { forger: 0.4, plantSafe: 1 }],
    ['M', '📖', L('Dvojí účetnictví', 'Double books'), L('Podezření klesá o další 1 denně', 'Suspicion falls by another 1 a day'), W.night, '', { suspDecay: 1 }],
    ['C', '🕯', L('Šedá eminence', 'Grey eminence'), L('Odhalení −15 %, Grimm +20 % úspěch, podezření −1 denně', 'Detection −15 %, Grimm +20 % success, suspicion −1 a day'), L('Všude', 'Everywhere'), '', { detect: 0.15, rivalSucc: 0.2, suspDecay: 1 }],
  ],
  SMUGGLER: [
    ['R', '🌙', L('Noční cesty', 'Night roads'), L('Černý trh platí o 15 % víc', 'The black market pays 15 % more'), W.bm, '', { bmPrice: 0.15 }],
    ['A1', '💤', L('Bez řečí', 'No talk'), L('Prodej na černém trhu nezvyšuje podezření', 'Black-market sales raise no suspicion'), W.bm, '', { bmSusp: 1 }],
    ['A2', '⛓', L('Rozvětvená síť', 'Wide network'), L('Černý trh se nasytí o polovinu pomaleji', 'The black market saturates half as fast'), W.bm, '', { bmSat: 0.5 }],
    ['A3', '🏴', L('Král podsvětí', 'King of the underworld'), L('Černý trh platí o dalších 25 % víc', 'The black market pays another 25 % more'), W.bm, '', { bmPrice: 0.25 }],
    ['B1', '⚖', L('Upravené váhy', 'Tuned scales'), L('Šizení ve městě se odhalí o 40 % méně', 'Cheating in town is caught 40 % less'), W.town, '', { cheat: 0.4 }],
    ['B2', '⛵', L('Pašovaná surovina', 'Smuggled goods'), L('Každé ráno 2 ks nejdražší suroviny zdarma', 'Every morning 2 pcs of the dearest material free'), W.morn, '', { smuggle: 2 }],
    ['B3', '🔓', L('Celní díra', 'Customs gap'), L('Všechny suroviny o 10 % levnější', 'All materials 10 % cheaper'), W.market, '', { matPrice: 0.1 }],
    ['M', '✍', L('Falešné plomby', 'Fake seals'), L('Šizení −30 % odhalení, sabotáž −10 %', 'Cheating −30 % detection, sabotage −10 %'), L('Město, dodávky', 'Town, deliveries'), '', { cheat: 0.3, detect: 0.1 }],
    ['C', '☠', L('Pašerácký baron', 'Smuggling baron'), L('+2 ks zdarma ráno, suroviny −10 %, černý trh +15 %', '+2 free pcs each morning, materials −10 %, black market +15 %'), L('Všude', 'Everywhere'), '', { smuggle: 2, matPrice: 0.1, bmPrice: 0.15 }],
  ],
  BANKER: [
    ['R', '📜', L('Lepší kupony', 'Better coupons'), L('Úrok z dluhopisů +25 %', 'Bond interest +25 %'), L('Každý večer', 'Every evening'), '', { coupon: 0.25 }],
    ['A1', '🖋', L('Výhodný nákup', 'Good buy'), L('Za koupené dluhopisy dostanete o 10 % víc', 'Bonds you buy come with 10 % extra'), W.bonds, '', { bondBonus: 0.1 }],
    ['A2', '🛡', L('Pojištění', 'Insurance'), L('Nesplacené dluhopisy neztrácí hodnotu', 'Defaulted bonds keep their value'), W.bonds, '', { insure: 1 }],
    ['A3', '🪖', L('Válečný financiér', 'War financier'), L('Úrok z dluhopisů o dalších 50 %', 'Bond interest another 50 %'), L('Každý večer', 'Every evening'), '', { coupon: 0.5 }],
    ['B1', '🎲', L('Sázkař', 'Gambler'), L('Výhry ze sázek +15 %', 'Bet winnings +15 %'), L('Město › sázkař', 'Town › bookmaker'), '', { bet: 0.15 }],
    ['B2', '💰', L('Spořitelna', 'Savings bank'), L('Každé ráno 1,5 % úrok z pokladny (max 60 zl.)', 'Every morning 1.5 % interest on your treasury (max 60 g)'), W.morn, '', { interest: 0.015, interestCap: 60 }],
    ['B3', '🎁', L('Profesionál', 'Professional'), L('Výhry ze sázek o dalších 20 %', 'Bet winnings another 20 %'), L('Město › sázkař', 'Town › bookmaker'), '', { bet: 0.2 }],
    ['M', '🧳', L('Směnárna', 'Exchange office'), L('Úrok z pokladny +1 % a z dluhopisů +15 %', 'Treasury interest +1 % and bond interest +15 %'), W.morn, '', { interest: 0.01, interestCap: 30, coupon: 0.15 }],
    ['C', '🏦', L('Rodinná banka', 'Family bank'), L('Úrok z pokladny +1,5 % (strop +90), kupony +25 %', 'Treasury interest +1.5 % (cap +90), coupons +25 %'), W.morn, '', { interest: 0.015, interestCap: 90, coupon: 0.25 }],
  ],
  DIPLOMAT: [
    ['R', '🍞', L('Vlídné slovo', 'Kind word'), L('Důvěra z dodávek +20 % a zakázky +5 %', 'Trust from deliveries +20 % and contracts +5 %'), W.del, '', { trustGain: 0.2, contractPay: 0.05 }],
    ['A1', '🕊', L('Dlouhá paměť', 'Long memory'), L('Vysoká důvěra se ztrácí poloviční rychlostí', 'High trust fades half as fast'), W.night, '', { trustKeep: 0.5 }],
    ['A2', '🎖', L('Přítel štábu', 'Friend of the staff'), L('Důvěra z dodávek o dalších 30 %', 'Trust from deliveries another 30 %'), W.del, '', { trustGain: 0.3 }],
    ['A3', '👑', L('Prostředník', 'Go-between'), L('Výsada vítěze už od důvěry 30 místo 45', "The winner's privilege from trust 30 instead of 45"), L('Mapa › výsada', 'Map › privilege'), '', { privTrust: 15 }],
    ['B1', '🎯', L('Smlouvání', 'Bargaining'), L('Smlouvání má o 15 % větší šanci', 'Haggling has 15 % better odds'), W.aud, '', { haggle: 0.15 }],
    ['B2', '📯', L('Expresní kurýr', 'Express courier'), L('Expresní zakázky platí o 20 % víc', 'Express contracts pay 20 % more'), W.del, '', { express: 0.2 }],
    ['B3', '🪶', L('Dvorní dodavatel', 'Court supplier'), L('Všechny zakázky platí o 15 % víc', 'Every contract pays 15 % more'), W.del, '', { contractPay: 0.15 }],
    ['M', '⏳', L('Odklad termínu', 'Extension'), L('Nové zakázky mají o den delší termín', 'New contracts get one more day'), W.aud, '', { deadline: 1 }],
    ['C', '🤝', L('Velvyslanec', 'Ambassador'), L('Zakázky +15 %, důvěra +20 %, smlouvání +10 %', 'Contracts +15 %, trust +20 %, haggling +10 %'), L('Všude', 'Everywhere'), '', { contractPay: 0.15, trustGain: 0.2, haggle: 0.1 }],
  ],
  INDUSTRY: [
    ['R', '⛏', L('Bohatší žíly', 'Richer veins'), L('Každý vlastní zdroj vytěží o 1 surovinu denně víc', 'Each own site yields 1 more material per day'), W.sites, '', { siteOut: 1 }],
    ['A1', '🏗', L('Levná stavba', 'Cheap building'), L('Stavba a rozšíření zdrojů o 30 % levnější', 'Building and expanding sites 30 % cheaper'), W.sites, '', { siteCost: 0.3 }],
    ['A2', '⚒', L('Hlubší štoly', 'Deeper shafts'), L('Sklad u každého zdroje pojme o 50 % víc a údržba je o 10 % levnější', 'Each site stores 50 % more and upkeep is 10 % cheaper'), W.morn, '', { siteStore: 0.5, siteUpkeep: 0.1 }],
    ['A3', '🏭', L('Nezastavitelné doly', 'Unstoppable mines'), L('Zdroje jedou i při boji poblíž', 'Sites run even with fighting nearby'), W.morn, '', { siteNoHalt: 1 }],
    ['B1', '🔧', L('Úsporný provoz', 'Lean running'), L('Údržba zdrojů o 25 % nižší', 'Site upkeep 25 % lower'), L('Každý večer', 'Every evening'), '', { siteUpkeep: 0.25 }],
    ['B2', '👷', L('Levné nájmy', 'Cheap rent'), L('Tovaryši a nájem dílen o 20 % levnější', 'Journeymen and rent 20 % cheaper'), L('Každý večer', 'Every evening'), '', { wages: 0.2 }],
    ['B3', '💰', L('Výkup přebytků', 'Surplus buy-back'), L('Prodej surovin o 25 % výhodnější', 'Selling materials pays 25 % more'), W.market, '', { sellBack: 0.25 }],
    ['M', '🏚', L('Rozšířené dílny', 'Bigger workshops'), L('Rozšíření dílen o 30 % levnější', 'Workshop expansions 30 % cheaper'), W.ws, '', { upgradeCost: 0.3 }],
    ['C', '🏰', L('Průmyslový magnát', 'Industrial magnate'), L('Mzdy −10 %, údržba zdrojů −15 %, sklad zdrojů ×2', 'Wages −10 %, site upkeep −15 %, site storage ×2'), L('Všude', 'Everywhere'), '', { wages: 0.1, siteUpkeep: 0.15, siteStore: 1 }],
  ],
  INVENTOR: [
    ['R', '🔍', L('Rýsovací prkno', 'Drawing board'), L('Vývoj receptů o den kratší', 'Recipe research a day shorter'), W.draft, '', { resDays: 1 }],
    ['A1', '🗺', L('Levné plány', 'Cheap plans'), L('Vývoj receptů o 30 % levnější', 'Recipe research 30 % cheaper'), W.draft, '', { resCost: 0.3 }],
    ['A2', '💡', L('Bystrá hlava', 'Sharp mind'), L('Vývoj o dalších 20 % levnější', 'Research another 20 % cheaper'), W.draft, '', { resCost: 0.2 }],
    ['A3', '🧭', L('Druhý rýsovací stůl', 'Second drawing table'), L('Vývoj o další den kratší', 'Research another day shorter'), W.draft, '', { resDays: 1 }],
    ['B1', '⚗', L('Chytré náhražky', 'Clever substitutes'), L('Náhražky projdou přejímkou a nebudí podezření', 'Substitutes pass inspectors and raise no suspicion'), W.del, '', { subPass: 1 }],
    ['B2', '💥', L('Geniální konstrukce', 'Ingenious design'), L('Mistrovské zboží se prodává o 15 % dráž', 'Masterwork sells 15 % dearer'), L('Dodávky, město', 'Deliveries, town'), '', { mwPrice: 0.15 }],
    ['B3', '🔥', L('Zkušební dílna', 'Test workshop'), L('15 % šance, že běžná dávka vyjde mistrovská', '15 % chance a standard batch comes out masterwork'), W.ws, '', { mwChance: 0.15 }],
    ['M', '✅', L('Mistrovská pečeť', 'Master seal'), L('Mistrovské dodávky +2 důvěry navíc', 'Masterwork deliveries +2 extra trust'), W.del, '', { mwTrust: 2 }],
    ['C', '🔬', L('Génius', 'Genius'), L('Mistrovské +15 %, šance +10 %, vývoj −20 %', 'Masterwork +15 %, chance +10 %, research −20 %'), L('Všude', 'Everywhere'), '', { mwPrice: 0.15, mwChance: 0.1, resCost: 0.2 }],
  ],
  MERCHANT: [
    ['R', '🧺', L('Stálí zákazníci', 'Regulars'), L('Město denně koupí o 2 ks víc', 'The town buys 2 more pcs a day'), W.town, '', { townDemand: 2 }],
    ['A1', '🎵', L('Dobrá značka', 'Good name'), L('Město platí o 15 % víc', 'The town pays 15 % more'), W.town, '', { townPrice: 0.15 }],
    ['A2', '⛺', L('Trhový stánek', 'Market stall'), L('Město koupí o další 3 ks víc', 'The town buys another 3 pcs'), W.town, '', { townDemand: 3 }],
    ['A3', '🛒', L('Obchodní dům', 'Trading house'), L('Město kupuje vše, co vyrobíte', 'The town buys everything you make'), W.town, '', { townAll: 1 }],
    ['B1', '🍺', L('Přítel cechu', 'Friend of the guild'), L('Pověst se vrací 2× rychleji, řeči utichnou dřív', 'Reputation returns twice as fast, gossip dies sooner'), W.night, '', { townRep: 1 }],
    ['B2', '⚖', L('Poctivá váha', 'Honest scales'), L('Poctivý prodej dá +2 pověsti navíc', 'An honest sale gives +2 extra reputation'), W.town, '', { honestRep: 2 }],
    ['B3', '🎖', L('Ceněné jméno', 'Prized name'), L('Město platí o dalších 15 % víc', 'The town pays another 15 % more'), W.town, '', { townPrice: 0.15 }],
    ['M', '🎪', L('Jarmark', 'Fair'), L('Město +2 ks denně a +5 % ceny', 'Town +2 pcs a day and +5 % price'), W.town, '', { townDemand: 2, townPrice: 0.05 }],
    ['C', '🏘', L('Kupecký cech', "Merchants' guild"), L('Město +20 % ceny a +3 ks denně', 'Town +20 % price and +3 pcs a day'), W.town, '', { townPrice: 0.2, townDemand: 3 }],
  ],
};

export const SKILLS: SkillInfo[] = PATHS.flatMap((p) => {
  const [shapeId, flip] = PATH_SHAPE[p.id];
  const shape = SHAPES[shapeId];
  const depth = (k: NodeKey): number => (shape[k].req.length ? 1 + Math.max(...shape[k].req.map(depth)) : 1);
  return DEFS[p.id].map(([key, icon, name, effect, where, , mods]) => ({
    id: `${p.id}_${key}` as SkillId,
    path: p.id,
    key,
    tier: (key === 'C' ? 5 : Math.min(4, depth(key))) as SkillInfo['tier'],
    icon,
    name,
    effect,
    where,
    mods,
    requires: shape[key].req.map((k) => `${p.id}_${k}` as SkillId),
    ang: shape[key].ang * flip,
    ring: shape[key].ring,
  }));
});

export const SKILL_BY_ID = Object.fromEntries(SKILLS.map((s) => [s.id, s])) as Record<SkillId, SkillInfo>;

export const SKILL_COST = [0, 120, 200, 300, 420, 650];
export const SKILL_DAYS = [0, 1, 2, 2, 3, 4];
/** Price of the 1st, 2nd and 3rd focus. */
export const FOCUS_COST = [0, 400, 800];
/** Nodes you must know (beyond focus roots) before the 2nd and 3rd focus open. */
export const FOCUS_NEED = [0, 3, 6];
/** Every node you already know makes the next one 5 % dearer. */
export const COST_GROWTH = 0.05;
export const MAX_FOCUS = 3;

/** Focus paths this war allows: one more in an endless war. */
export function maxFocus(s: Pick<GameState, 'endless'>): number {
  return MAX_FOCUS + (s.endless ? 1 : 0);
}
/** Skill points: a few at the start, two more every three days — most of your open paths per 25-day war. */
export const POINTS = { start: 3, every: 1.5 };

export function pointCost(id: SkillId): number {
  return SKILL_BY_ID[id].key === 'C' ? 2 : 1;
}

/** Points earned so far (grows with the day). */
export function pointsTotal(s: Pick<GameState, 'day'>): number {
  return POINTS.start + Math.floor((s.day - 1) / POINTS.every);
}

/** Points a whole war gives. */
export function pointsForWar(s: Pick<GameState, 'maxDays'>): number {
  return POINTS.start + Math.floor((s.maxDays - 1) / POINTS.every);
}

/** Roots of focus paths come free; everything else learned or in training costs points. */
export function pointsSpent(s: GameState): number {
  const sk = s.skills;
  if (!sk) return 0;
  const free = new Set([...sk.focus, ...(sk.side ? [sk.side] : [])].map((p) => `${p}_R`));
  return [...sk.known, ...sk.training.map((t) => t.id)].reduce((a, id) => a + (free.has(id) ? 0 : pointCost(id)), 0);
}

export function pointsLeft(s: GameState): number {
  return Math.max(0, pointsTotal(s) - pointsSpent(s));
}

export interface SkillsState {
  focus: PathId[];
  known: SkillId[];
  training: { id: SkillId; daysLeft: number; daysTotal: number }[];
  /** Paths lock their play style: only the Armourer and the paths you open can be played. */
  gated?: boolean;
  /** The fourth, side path: its play style and root only, it does not grow. */
  side?: PathId | null;
}

export function newSkills(gated = false): SkillsState {
  return gated ? { focus: ['ARMS'], known: ['ARMS_R'], training: [], gated: true, side: null } : { focus: [], known: [], training: [] };
}

// ---------------------------------------------------------------- open paths
// In a normal war every play style is locked except the Armourer's forge. You open
// two more paths that grow (focus), and one side path that only lends its trade.

/** Gated war: price of the 2nd and 3rd path, and learned nodes each needs. */
export const OPEN_COST = [0, 300, 700, 1200];
export const OPEN_NEED = [0, 0, 3, 6];
export const SIDE_COST = 350;

export function isGated(s: Pick<GameState, 'skills'>): boolean {
  return !!s.skills?.gated;
}

/** Can the player use this path's play style at all? */
export function pathOpen(s: Pick<GameState, 'skills'>, p: PathId): boolean {
  const sk = s.skills;
  return !sk?.gated || sk.focus.includes(p) || sk.side === p;
}

/** What each path's play style lets you do once it is open. */
export const PATH_UNLOCKS: Record<PathId, string> = {
  ARMS: L('Výroba zbraní a zakázky armád', 'Making weapons and army contracts'),
  SABOTEUR: L('Sabotáž šarží, noční návštěva u Grimma, padělatelé, důkazy a prodej zpráv', 'Sabotaged batches, night visits to Grimm, forgers, evidence and selling intel'),
  SMUGGLER: L('Prodej na černém trhu', 'Selling on the black market'),
  BANKER: L('Válečné dluhopisy a sázky na bitvy', 'War bonds and bets on battles'),
  DIPLOMAT: L('Smlouvání na víc kol, protinabídky a úplatek pro Grimma', 'Multi-round haggling, counter-offers and bribing Grimm'),
  INDUSTRY: L('Stavba vlastních dolů a pecí', 'Building your own mines and kilns'),
  INVENTOR: L('Vývoj pokročilých receptů (2. a 3. řada Rýsovny)', 'Researching advanced recipes (2nd and 3rd row of the drafting room)'),
  MERCHANT: L('Prodej městu (i se šizením)', 'Selling to the town (cheating too)'),
};

/** Where in the game each path's play style lives. */
export const PATH_WHERE: Record<PathId, string> = {
  ARMS: L('Manufaktura a Audienční síň', 'Manufactory and Audience Hall'),
  SABOTEUR: L('Manufaktura › zadání výroby (sabotáž); Audienční síň › Zpravodajství', 'Manufactory › new order (sabotage); Audience Hall › Intelligence'),
  SMUGGLER: L('Manufaktura › Sklad: klepněte na šarži › 🕯 Černý trh', 'Manufactory › Stock: tap a batch › 🕯 Black market'),
  BANKER: L('Audienční síň › Zpravodajství a dluhopisy; Město › Sázková kancelář', 'Audience Hall › Intelligence and bonds; Town › Bookmaker'),
  DIPLOMAT: L('Audienční síň › nabídky (Smlouvat…) a Grimm', 'Audience Hall › offers (Haggle…) and Grimm'),
  INDUSTRY: L('Město › Vlastní zdroje surovin', 'Town › Own material sites'),
  INVENTOR: L('Manufaktura › Rýsovna', 'Manufactory › Drafting room'),
  MERCHANT: L('Město › Městský trh; Manufaktura › Sklad', 'Town › Town market; Manufactory › Stock'),
};

export function pathLockedMsg(p: PathId): string {
  const info = PATH_BY_ID[p];
  return L(`Tohle patří k cestě ${info.name}. Otevřete ji v Dovednostech.`, `This belongs to the ${info.name} path. Open it in Skills.`);
}

/** Throws when the path's play style is locked. */
export function requirePath(s: Pick<GameState, 'skills'>, p: PathId): void {
  if (!pathOpen(s, p)) throw new Error(pathLockedMsg(p));
}

/** Gated: can a side path be opened now? */
export function canOpenSide(s: GameState): boolean {
  const sk = s.skills;
  return !!sk?.gated && !sk.side && sk.focus.length >= 2;
}

/** Mutates: open the side path (play style and root, no further growth). */
export function mutChooseSide(s: GameState, p: PathId): string {
  const sk = s.skills;
  if (!sk?.gated) throw new Error(L('Vedlejší cesta tu není.', 'There is no side path here.'));
  if (sk.side) throw new Error(L('Vedlejší cestu už máte.', 'You already have a side path.'));
  if (sk.focus.includes(p)) throw new Error(L('Tuhle cestu už máte otevřenou.', 'This path is already open.'));
  if (sk.focus.length < 2) throw new Error(L('Nejdřív si otevřete druhou hlavní cestu.', 'Open your second main path first.'));
  if (s.gold < SIDE_COST) throw new Error(L(`Vedlejší cesta stojí ${SIDE_COST} zl.`, `A side path costs ${SIDE_COST} g.`));
  s.gold -= SIDE_COST;
  s.todayLedger.expenses += SIDE_COST;
  s.todayLedger.items.push({ label: L('Vedlejší cesta', 'Side path'), amount: -SIDE_COST });
  sk.side = p;
  s.flags[`opened_${p}`] = s.day;
  const root = `${p}_R` as SkillId;
  if (!sk.known.includes(root)) sk.known = [...sk.known, root];
  sk.training = sk.training.filter((t) => t.id !== root);
  const info = PATH_BY_ID[p];
  return L(`Vedlejší cesta: ${info.name}. Smíte: ${PATH_UNLOCKS[p].toLowerCase()} (${PATH_WHERE[p]}). Umíte ${SKILL_BY_ID[root].name}, dál se ale nevylepšuje.`, `Side path: ${info.name}. You may now: ${PATH_UNLOCKS[p].toLowerCase()} (${PATH_WHERE[p]}). You know ${SKILL_BY_ID[root].name}, but it grows no further.`);
}

const OLD: Record<string, NodeKey> = { '1': 'R', '2': 'A1', '3': 'B1', '4': 'A2' };
/** Saves from the first skill tree (single focus, steps _1.._4) → the branching tree. */
export function normalizeSkills(raw: unknown): SkillsState {
  const r = (raw ?? {}) as { focus?: unknown; known?: string[]; training?: unknown };
  const conv = (id: string): SkillId | null => {
    if (id in SKILL_BY_ID) return id as SkillId;
    const m = /^([A-Z]+)_(\d)$/.exec(id);
    return m && OLD[m[2]] ? (`${m[1]}_${OLD[m[2]]}` as SkillId) : null;
  };
  const focus = (Array.isArray(r.focus) ? r.focus : r.focus ? [r.focus] : []) as PathId[];
  const known = [...new Set((r.known ?? []).map(conv).filter((x): x is SkillId => !!x))];
  // an old linear step 2–4 implies the earlier steps
  for (let i = 0; i < known.length; i++) for (const q of SKILL_BY_ID[known[i]].requires) if (!known.includes(q)) known.push(q);
  const tr = Array.isArray(r.training) ? (r.training as SkillsState['training']) : r.training ? [r.training as SkillsState['training'][number]] : [];
  const training = tr.map((t) => ({ ...t, id: conv(t.id) })).filter((t): t is SkillsState['training'][number] => !!t.id && !known.includes(t.id));
  const out: SkillsState = { focus: focus.filter((p) => p in PATH_BY_ID).slice(0, MAX_FOCUS + 1), known, training };
  const g = raw as { gated?: boolean; side?: PathId | null } | null;
  if (g?.gated) {
    out.gated = true;
    out.side = g.side && g.side in PATH_BY_ID ? g.side : null;
  }
  return out;
}

export function has(s: GameState, id: SkillId): boolean {
  return !!s.skills?.known.includes(id);
}

/** Two focus paths that fit together give a bonus on top. */
export interface Combo {
  id: string;
  paths: [PathId, PathId];
  icon: string;
  name: string;
  effect: string;
  mods: Partial<Record<ModKey, number>>;
}
export const COMBOS: Combo[] = [
  { id: 'CRAFT_FAIR', paths: ['ARMS', 'MERCHANT'], icon: '🎪', name: L('Řemeslný trh', 'Craft fair'), effect: L('Mistrovské zboží +10 %, město +2 ks denně', 'Masterwork +10 %, town +2 pcs a day'), mods: { mwPrice: 0.1, townDemand: 2 } },
  { id: 'SHADOW_SHOP', paths: ['ARMS', 'SABOTEUR'], icon: '🎭', name: L('Dílna stínů', 'Shadow workshop'), effect: L('Sabotáž se odhalí o 15 % méně, +1 ks do dávky', 'Sabotage caught 15 % less, +1 pc per batch'), mods: { detect: 0.15, batch: 1 } },
  { id: 'NIGHT_GUILD', paths: ['SMUGGLER', 'SABOTEUR'], icon: '🌑', name: L('Noční cech', 'Night guild'), effect: L('Podezření −1 denně, černý trh +10 %', 'Suspicion −1 a day, black market +10 %'), mods: { suspDecay: 1, bmPrice: 0.1 } },
  { id: 'WAR_CREDIT', paths: ['BANKER', 'DIPLOMAT'], icon: '📜', name: L('Válečný úvěr', 'War credit'), effect: L('Kupony +25 %, důvěra z dodávek +15 %', 'Coupons +25 %, delivery trust +15 %'), mods: { coupon: 0.25, trustGain: 0.15 } },
  { id: 'OWN_FOUNDRY', paths: ['INDUSTRY', 'ARMS'], icon: '🏭', name: L('Vlastní huť', 'Own foundry'), effect: L('O 20 % méně surovin na dávku', '20 % fewer materials per batch'), mods: { matSave: 0.2 } },
  { id: 'TEST_BENCH', paths: ['INVENTOR', 'ARMS'], icon: '🔬', name: L('Experimentální dílna', 'Test bench'), effect: L('Šance na mistrovskou dávku +10 %, vývoj −15 %', 'Masterwork chance +10 %, research −15 %'), mods: { mwChance: 0.1, resCost: 0.15 } },
  { id: 'DOUBLE_COUNTER', paths: ['MERCHANT', 'SMUGGLER'], icon: '⚖', name: L('Dvojí pult', 'Double counter'), effect: L('Šizení se odhalí o 25 % méně, město +10 %', 'Cheating caught 25 % less, town +10 %'), mods: { cheat: 0.25, townPrice: 0.1 } },
  { id: 'COURT_ENGINEER', paths: ['DIPLOMAT', 'INVENTOR'], icon: '🎖', name: L('Dvorní inženýr', 'Court engineer'), effect: L('Mistrovské dodávky +1 důvěry, zakázky +5 %', 'Masterwork deliveries +1 trust, contracts +5 %'), mods: { mwTrust: 1, contractPay: 0.05 } },
  { id: 'JOINT_STOCK', paths: ['INDUSTRY', 'BANKER'], icon: '🏦', name: L('Akciová společnost', 'Joint-stock company'), effect: L('Úrok z pokladny +0,5 % (strop +20), údržba zdrojů −25 %', 'Treasury interest +0.5 % (cap +20), site upkeep −25 %'), mods: { interest: 0.005, interestCap: 20, siteUpkeep: 0.25 } },
  { id: 'TRADE_MISSION', paths: ['MERCHANT', 'DIPLOMAT'], icon: '🤝', name: L('Obchodní mise', 'Trade mission'), effect: L('Smlouvání +10 %, město +2 ks denně', 'Haggling +10 %, town +2 pcs a day'), mods: { haggle: 0.1, townDemand: 2 } },
];

export function activeCombos(s: Pick<GameState, 'skills'>): Combo[] {
  const f = s.skills?.focus ?? [];
  return COMBOS.filter((c) => f.includes(c.paths[0]) && f.includes(c.paths[1]));
}

const modCache = new WeakMap<SkillId[], { n: number; f: string; m: Partial<Record<ModKey, number>> }>();
/** Sum of one effect over every known node and every active focus combo. */
export function mod(s: Pick<GameState, 'skills'>, key: ModKey): number {
  const known = s.skills?.known;
  if (!known?.length) return 0;
  const fk = (s.skills?.focus ?? []).join(',');
  let c = modCache.get(known);
  if (!c || c.n !== known.length || c.f !== fk) {
    const m: Partial<Record<ModKey, number>> = {};
    const add = (mods: Partial<Record<ModKey, number>>) => {
      for (const [k, v] of Object.entries(mods) as [ModKey, number][]) m[k] = (m[k] ?? 0) + v;
    };
    for (const id of known) add(SKILL_BY_ID[id]?.mods ?? {});
    for (const cb of activeCombos(s)) add(cb.mods);
    c = { n: known.length, f: fk, m };
    modCache.set(known, c);
  }
  return c.m[key] ?? 0;
}

/** Where skill effects show up, for the small "your skills here" strips. */
export type PerkArea = 'ws' | 'town' | 'aud';
const PERKS: Record<PerkArea, [ModKey, string, (v: number) => string][]> = {
  ws: [
    ['batch', '📦', (v) => L(`+${v} ks do dávky`, `+${v} pcs per batch`)],
    ['queue', '🗂', (v) => L(`fronta ${3 + v}`, `queue ${3 + v}`)],
    ['quick', '⚡', (v) => L(`${pct(Math.min(0.6, v))} o den dřív`, `${pct(Math.min(0.6, v))} a day early`)],
    ['fastDays', '⚙', (v) => L(`výroba −${v} d`, `production −${v} d`)],
    ['matSave', '🪚', (v) => L(`suroviny −${pct(Math.min(0.4, v))}`, `materials −${pct(Math.min(0.4, v))}`)],
    ['mwChance', '✨', (v) => L(`${pct(Math.min(0.6, v))} mistrovská`, `${pct(Math.min(0.6, v))} masterwork`)],
    ['resCost', '🗺', (v) => L(`vývoj −${pct(Math.min(0.6, v))}`, `research −${pct(Math.min(0.6, v))}`)],
  ],
  town: [
    ['townDemand', '🧺', (v) => L(`+${v} ks denně`, `+${v} pcs a day`)],
    ['townPrice', '🎵', (v) => L(`ceny +${pct(v)}`, `prices +${pct(v)}`)],
    ['townAll', '🛒', () => L('kupuje vše', 'buys everything')],
    ['cheat', '⚖', (v) => L(`šizení −${pct(Math.min(0.8, v))}`, `cheating −${pct(Math.min(0.8, v))}`)],
    ['honestRep', '🍺', (v) => L(`pověst +${v}`, `reputation +${v}`)],
    ['siteOut', '⛏', (v) => L(`každý zdroj +${v} ks/den`, `each site +${v}/day`)],
  ],
  aud: [
    ['trustGain', '🍞', (v) => L(`důvěra +${pct(v)}`, `trust +${pct(v)}`)],
    ['haggle', '🎯', (v) => L(`smlouvání +${pct(v)}`, `haggling +${pct(v)}`)],
    ['contractPay', '🪶', (v) => L(`zakázky +${pct(v)}`, `contracts +${pct(v)}`)],
    ['detect', '🎭', (v) => L(`odhalení −${pct(Math.min(0.7, v))}`, `detection −${pct(Math.min(0.7, v))}`)],
    ['suspDecay', '💨', (v) => L(`podezření −${v}/noc`, `suspicion −${v}/night`)],
    ['intelValue', '📰', (v) => L(`zprávy +${pct(v)}`, `intel +${pct(v)}`)],
  ],
};
const pct = (v: number) => `${Math.round(v * 100)} %`;

export function perks(s: Pick<GameState, 'skills'>, area: PerkArea): { icon: string; text: string }[] {
  return PERKS[area].filter(([k]) => mod(s, k) > 0).map(([k, icon, f]) => ({ icon, text: f(Math.round(mod(s, k) * 1000) / 1000) }));
}

/** 1 − the summed reduction, never below `floor`. */
export function less(s: Pick<GameState, 'skills'>, key: ModKey, floor = 0.3): number {
  return Math.max(floor, 1 - mod(s, key));
}

export function pathSteps(s: GameState, p: PathId): number {
  return SKILLS.filter((k) => k.path === p && has(s, k.id)).length;
}

export function isFocus(s: GameState, p: PathId): boolean {
  return !!s.skills?.focus.includes(p);
}

/** Learning slots: one per focus path, at least one. */
export function slots(s: GameState): number {
  return Math.max(1, s.skills?.focus.length ?? 0);
}

export type SkillState = 'known' | 'training' | 'available' | 'locked';

export function skillState(s: GameState, id: SkillId): SkillState {
  if (has(s, id)) return 'known';
  if (s.skills?.training.some((t) => t.id === id)) return 'training';
  if (s.skills?.gated && !s.skills.focus.includes(SKILL_BY_ID[id].path)) return 'locked';
  return SKILL_BY_ID[id].requires.every((r) => has(s, r)) ? 'available' : 'locked';
}

/** Learned nodes that count for growth and focus unlocks (focus roots are free gifts). */
export function learnedCount(s: GameState): number {
  const sk = s.skills;
  if (!sk) return 0;
  const free = new Set([...sk.focus, ...(sk.side ? [sk.side] : [])].map((p) => `${p}_R`));
  return sk.known.filter((id) => !free.has(id)).length + sk.training.length;
}

export function skillCost(s: GameState, id: SkillId): number {
  const sk = SKILL_BY_ID[id];
  const base = SKILL_COST[sk.tier] * (s.tutorial ? 0.6 : 1) * (1 + COST_GROWTH * learnedCount(s));
  return Math.round((isFocus(s, sk.path) ? base * 0.65 : base) / 10) * 10;
}

export function skillDays(s: GameState, id: SkillId): number {
  const sk = SKILL_BY_ID[id];
  return Math.max(1, SKILL_DAYS[sk.tier] - (isFocus(s, sk.path) ? 1 : 0));
}

export function nextFocusCost(s: GameState): number | null {
  const n = s.skills?.focus.length ?? 0;
  if (n >= maxFocus(s)) return null;
  return (s.skills?.gated ? OPEN_COST : FOCUS_COST)[n] ?? OPEN_COST[OPEN_COST.length - 1];
}

/** How many more learned nodes the next focus needs (0 = it is open). */
export function focusNeed(s: GameState): number {
  const n = s.skills?.focus.length ?? 0;
  if (n >= maxFocus(s)) return 0;
  return Math.max(0, ((s.skills?.gated ? OPEN_NEED : FOCUS_NEED)[n] ?? OPEN_NEED[OPEN_NEED.length - 1]) - learnedCount(s));
}

/** Mutates: add a focus path. Its root is learned at once. */
export function mutChooseFocus(s: GameState, p: PathId): string {
  const sk = (s.skills = s.skills ?? newSkills());
  if (sk.focus.includes(p)) throw new Error(L('Toto zaměření už máte.', 'You already have this focus.'));
  if (sk.side === p) throw new Error(L('Tohle je vaše vedlejší cesta; hlavní z ní už nebude.', 'This is your side path; it cannot become a main one.'));
  const cost = nextFocusCost(s);
  if (cost === null) throw new Error(L(`Víc než ${maxFocus(s)} zaměření mít nelze.`, `You cannot have more than ${maxFocus(s)} focuses.`));
  const need = focusNeed(s);
  if (need > 0) throw new Error(L(`Další zaměření se otevře, až se naučíte ještě ${need} ${need === 1 ? 'uzel' : need < 5 ? 'uzly' : 'uzlů'}.`, `Another focus opens after ${need} more learned ${need === 1 ? 'node' : 'nodes'}.`));
  if (s.gold < cost) throw new Error(L(`Další zaměření stojí ${cost} zl.`, `Another focus costs ${cost} g.`));
  if (cost) {
    s.gold -= cost;
    s.todayLedger.expenses += cost;
    s.todayLedger.items.push({ label: L('Nové zaměření', 'New focus'), amount: -cost });
  }
  sk.focus = [...sk.focus, p];
  s.flags[`opened_${p}`] = s.day;
  const root = `${p}_R` as SkillId;
  if (!sk.known.includes(root)) sk.known = [...sk.known, root];
  sk.training = sk.training.filter((t) => t.id !== root);
  const info = PATH_BY_ID[p];
  const fresh = activeCombos(s).filter((c) => c.paths.includes(p));
  const extra = fresh.length ? L(` Spojení: ${fresh.map((c) => `${c.name} (${c.effect})`).join(', ')}!`, ` Combo: ${fresh.map((c) => `${c.name} (${c.effect})`).join(', ')}!`) : '';
  return L(
    `Zaměření: ${info.name}. ${SKILL_BY_ID[root].name} umíte hned, uzly této cesty jsou levnější a rychlejší a máte o učební místo víc.`,
    `Focus: ${info.name}. You know ${SKILL_BY_ID[root].name} at once, this path's nodes are cheaper and faster, and you gain a learning slot.`,
  ) + (sk.gated && p !== 'ARMS' ? L(` Najdete: ${PATH_WHERE[p]}.`, ` Find it: ${PATH_WHERE[p]}.`) : '') + extra;
}

/** Mutates: pay and start learning a node in a free slot. */
export function mutStartSkill(s: GameState, id: SkillId): string {
  const sk = (s.skills = s.skills ?? newSkills());
  const st = skillState(s, id);
  if (st === 'known') throw new Error(L('Tohle už umíte.', 'You already know this.'));
  if (st === 'training') throw new Error(L('Tohle se už učíte.', 'You are already learning this.'));
  if (st === 'locked' && s.skills?.gated && !s.skills.focus.includes(SKILL_BY_ID[id].path)) {
    const p = SKILL_BY_ID[id].path;
    throw new Error(s.skills.side === p ? L('Vedlejší cesta se dál nevylepšuje.', 'A side path grows no further.') : pathLockedMsg(p));
  }
  if (st === 'locked') {
    const miss = SKILL_BY_ID[id].requires.filter((r) => !has(s, r)).map((r) => SKILL_BY_ID[r].name);
    throw new Error(L(`Nejdřív: ${miss.join(', ')}.`, `First: ${miss.join(', ')}.`));
  }
  if (pointsLeft(s) < pointCost(id)) throw new Error(L(`Chybí body dovedností (potřeba ${pointCost(id)}). Za každé 3 dny přibudou 2 body.`, `Not enough skill points (need ${pointCost(id)}). Every 3 days bring 2 points.`));
  if (sk.training.length >= slots(s)) throw new Error(L(`Všechna učební místa jsou plná (${slots(s)}). Další dá nové zaměření.`, `Every learning slot is busy (${slots(s)}). Another focus adds one.`));
  const cost = skillCost(s, id);
  if (s.gold < cost) throw new Error(L(`Stojí ${cost} zl.`, `It costs ${cost} g.`));
  const days = skillDays(s, id);
  s.gold -= cost;
  s.todayLedger.expenses += cost;
  s.todayLedger.items.push({ label: L(`Dovednost: ${SKILL_BY_ID[id].name}`, `Skill: ${SKILL_BY_ID[id].name}`), amount: -cost });
  sk.training = [...sk.training, { id, daysLeft: days, daysTotal: days }];
  return L(`Učíte se: ${SKILL_BY_ID[id].name} (${days} ${days === 1 ? 'den' : days < 5 ? 'dny' : 'dní'}).`, `Learning: ${SKILL_BY_ID[id].name} (${days} ${days === 1 ? 'day' : 'days'}).`);
}

/** Overnight: every slot counts down. Returns chronicle lines for learned nodes. */
export function mutProgressSkill(s: GameState): string[] {
  const sk = s.skills;
  if (!sk?.training.length) return [];
  const out: string[] = [];
  const still: SkillsState['training'] = [];
  const known = [...sk.known];
  for (const t of sk.training) {
    const left = t.daysLeft - 1;
    if (left > 0) still.push({ ...t, daysLeft: left });
    else {
      known.push(t.id);
      const info = SKILL_BY_ID[t.id];
      out.push(L(`Nová dovednost: ${info.name} — ${info.effect}.`, `New skill: ${info.name} — ${info.effect}.`));
    }
  }
  sk.training = still;
  sk.known = known;
  return out;
}
