// Balance of Iron — core data model. Pure types, no React / DOM.

export type Faction = 'EMPIRE' | 'ALLIANCE';
export const FACTIONS: readonly Faction[] = ['EMPIRE', 'ALLIANCE'] as const;

export type Resource = 'iron' | 'coal' | 'wood' | 'sulfur' | 'leather';
export const RESOURCES: readonly Resource[] = ['iron', 'coal', 'wood', 'sulfur', 'leather'] as const;
export type Materials = Partial<Record<Resource, number>>;

export type WorkshopId = 'FORGE' | 'CARPENTRY' | 'ALCHEMY' | 'LOGISTICS';
export const WORKSHOPS: readonly WorkshopId[] = ['FORGE', 'CARPENTRY', 'ALCHEMY', 'LOGISTICS'] as const;

export type ItemId =
  | 'light_blades'
  | 'heavy_plate'
  | 'halberds'
  | 'heavy_crossbows'
  | 'siege_ram'
  | 'trebuchet'
  | 'greek_fire'
  | 'field_medicine'
  | 'smoke_bombs'
  | 'pontoons'
  | 'winter_gear'
  | 'cipher_wheels';

export interface TownMarket {
  /** 0–100. Honest sales raise it, cheating (even unnoticed) lowers it. */
  rep: number;
  /** Pieces the town still buys today. */
  demand: number;
  /** Recent cheating; every cheat makes the next one riskier. Fades overnight. */
  heat: number;
}

export type Quality = 'STANDARD' | 'MASTERWORK' | 'SUBSTITUTE';
export type Sabotage = 'NONE' | 'BRITTLE_ALLOY' | 'OFF_BALANCE' | 'BACKDOOR_FLAW';

export type OperationStage =
  | 'APPROACH'
  | 'BOMBARDMENT'
  | 'BREACH'
  | 'URBAN_MELEE'
  | 'SCOUTING'
  | 'CROSSING'
  | 'HOLD_LINE'
  | 'AMBUSH'
  | 'TUNNEL_FIGHT'
  | 'CONSOLIDATION'
  | 'LAST_STAND'
  | 'ATTRITION';

export type Weather = 'CLEAR' | 'RAIN' | 'FOG' | 'FROST' | 'STORM';

export type Terrain = 'CITADEL' | 'MINES' | 'FORTRESS' | 'BRIDGE' | 'SWAMP' | 'COALFIELDS' | 'PORT';

/** Which role a side plays in an operation. Some items shine only on defence. */
export type Role = 'ATTACK' | 'DEFENSE';

export interface ItemDef {
  id: ItemId;
  name: string;
  short: string;
  workshop: WorkshopId;
  productionDays: number;
  materials: Materials;
  baseSellPrice: number;
  basePower: number;
  phaseMultipliers: Partial<Record<OperationStage, number>>;
  terrainMultipliers: Partial<Record<Terrain, number>>;
  weatherMultipliers: Partial<Record<Weather, number>>;
  roleMultipliers: Partial<Record<Role, number>>;
  /** Flavor: how a brittle batch of this item dies on the field. */
  failureText: string;
  /** Alloy-specific names by quality. */
  qualityNames: Record<Quality, string>;
  special?: string;
  icon: string;
  /** Items that capture intel when a faction orders them. */
  strategic?: boolean;
}

export interface Lot {
  id: number;
  itemId: ItemId;
  quality: Quality;
  sabotage: Sabotage;
  qty: number;
  createdDay: number;
  /** Workshop master who crafted it (for flavor & forensic tracing). */
  craftedBy?: string;
  /** Crafted by a SILENT master: sabotage is harder to detect. */
  stealth?: boolean;
}

export interface ArsenalLot extends Lot {
  /** Floating quantity — battlefield wear is fractional. */
  fqty: number;
  owner: Faction;
  fromPlayer: boolean;
  /** Days this lot has already been on the field. */
  battleDays: number;
  detected: boolean;
}

export interface ProductionOrder {
  id: number;
  itemId: ItemId;
  quality: Quality;
  sabotage: Sabotage;
  qty: number;
  daysTotal: number;
  daysRemaining: number;
  /** Faction the sabotage is meant for (flavor + master loyalty). */
  intendedFor: Faction | null;
}

export type MasterTrait = 'STEADY' | 'SILENT' | 'PRODIGY' | 'GREEDY' | 'ZEALOT';

export interface Master {
  id: string;
  name: string;
  female?: boolean;
  specialty: WorkshopId;
  speedBonus: number;
  dailyWage: number;
  loyalty: number;
  sympathy: Faction | 'NEUTRAL';
  trait: MasterTrait;
  bio: string;
}

export interface Workshop {
  id: WorkshopId;
  level: number; // 1..3 → capacity
  masterId: string | null;
  queue: ProductionOrder[];
  blockedUntil: number; // day index; production halts while day < blockedUntil
}

export interface Contract {
  id: number;
  faction: Faction;
  itemId: ItemId;
  qty: number;
  delivered: number;
  pricePerUnit: number;
  issuedDay: number;
  deadlineDay: number;
  express: boolean;
  haggled: boolean;
  /** Signed by the player: only signed contracts are penalised when they lapse. */
  accepted: boolean;
  /** Haggling rounds already played (0–3). */
  haggleRound?: number;
  /** Envoy's counter-offer per piece, waiting for the player's answer. */
  counter?: number;
  /** Minimum quality demanded (inspectors check on delivery). */
  minQuality?: Quality;
  /** A besieged side's call for help: pays well, and filling it steels the defence. */
  plea?: boolean;
  note: string;
}

export interface IntelShard {
  id: number;
  about: Faction;
  text: string;
  value: number;
  expiresDay: number;
  itemId?: ItemId;
}

export interface NodeDef {
  id: number;
  name: string;
  terrain: Terrain;
  x: number;
  y: number;
  stages: OperationStage[];
  defenseBonus: number;
  /** Daily treasury income for the holder. */
  income: number;
  description: string;
  /** Template index in NODES (the layout of a game may shuffle the middle nodes). */
  tpl?: number;
}

/** A war's own map: which template node sits at each position, and its income. */
export interface MapLayout {
  order: number[];
  income: number[];
}

export interface FactionState {
  id: Faction;
  trust: number;
  suspicion: number;
  treasury: number;
  /** War momentum: veteran regiments, state foundries, a good general. Multiplies army strength (0.2 = +20 %). */
  edge?: number;
  troops: number;
  morale: number;
  intelBonusDays: number;
  exposedUntil: number; // day until which this faction knows the double-game
  bondsHeld: number; // face value of this faction's bonds the player holds
  defaulted: boolean;
  /** Trace of what the faction bought from the player (for reactions). */
  recentFailures: number;
  lastMood: string;
}

export interface BattleLine {
  side: Faction | 'NEUTRAL';
  tone: 'good' | 'bad' | 'neutral' | 'sabotage';
  text: string;
}

export interface ForcePart {
  /** 'TROOPS' = soldiers, morale and fortifications; otherwise an item id. */
  kind: 'TROOPS' | ItemId;
  power: number;
  /** Share of this part that came from the player's manufactory (0..1). */
  player: number;
  sabotaged: boolean;
  shattered?: boolean;
}

export interface BattleReport {
  day: number;
  nodeId: number;
  stage: OperationStage;
  stageIndex: number;
  stageCount: number;
  weather: Weather;
  attacker: Faction;
  powerAttacker: number;
  powerDefender: number;
  progressBefore: number;
  progressAfter: number;
  lines: BattleLine[];
  outcome?: 'CAPTURED' | 'REPELLED' | 'STALEMATE';
  /** Where each side's final power came from (scaled so the parts sum to the side's power). */
  forces?: Record<Faction, ForcePart[]>;
  losses?: Record<Faction, number>;
}

export interface Operation {
  nodeId: number;
  attacker: Faction;
  stages: OperationStage[];
  stageIndex: number; // index of the stage to be fought on the current day
  progress: number;
  startedDay: number;
  extraDays: number;
  /** Rest day before the operation starts (regroup). */
  regroupDays: number;
}

export type EndingId =
  | 'TYCOON'
  | 'PEACE'
  | 'SHADOW'
  | 'ABYSS_TREASON'
  | 'ABYSS_BANKRUPT'
  | 'ABYSS_CAPITAL'
  | 'COLD_FORGE'
  | 'LAST_STAND_SURVIVED'
  | 'LAST_STAND_FALLEN'
  | 'SURVIVOR'
  | 'TRIAL_DONE'
  | 'HERO'
  | 'PUPPETEER'
  | 'BARON';

export type ChronicleKind = 'WAR' | 'TRADE' | 'WORKSHOP' | 'INTRIGUE' | 'EVENT' | 'FINANCE';

export interface ChronicleEntry {
  day: number;
  kind: ChronicleKind;
  text: string;
  tone?: 'good' | 'bad' | 'neutral' | 'warn';
}

export interface LedgerDay {
  day: number;
  income: number;
  expenses: number;
  items: { label: string; amount: number }[];
}

export interface PendingEffect {
  day: number;
  kind: string;
  data?: Record<string, number | string>;
}

export interface LastStandState {
  day: number; // 1..3
  wallHp: number;
  log: string[];
}

export interface Labourer {
  hired: boolean;
  /** Keep at least this much of each resource in stock. */
  targets: Record<Resource, number>;
  /** Never spend below this much gold. */
  reserve: number;
  /** Skip resources priced well above their base price. */
  cheapOnly: boolean;
  last: { day: number; bought: { res: Resource; qty: number; cost: number }[]; skipped: string[] } | null;
}

export interface GameState {
  version: number;
  seed: number;
  rng: number;
  day: number; // 1..45
  maxDays: number;
  gold: number;
  materials: Record<Resource, number>;
  prices: Record<Resource, number>;
  priceHistory: Record<Resource, number[]>;
  workshops: Record<WorkshopId, Workshop>;
  masters: Master[]; // hired
  masterPool: Master[]; // available for hire
  stock: Lot[];
  contracts: Contract[];
  intel: IntelShard[];
  factions: Record<Faction, FactionState>;
  arsenal: ArsenalLot[];
  nodeOwner: (Faction | null)[];
  operation: Operation;
  weather: Weather;
  weatherForecast: Weather;
  reports: BattleReport[];
  chronicle: ChronicleEntry[];
  ledger: LedgerDay[];
  todayLedger: LedgerDay;
  pendingEventId: string | null;
  eventHistory: Record<string, number>;
  pendingEffects: PendingEffect[];
  flags: Record<string, number>;
  /** Know-how tree. Missing in old saves = everything known. */
  /** Strom dovedností (play-style skills). Present in every game since the masters were retired. */
  skills?: import('./skills').SkillsState;
  tech?: { known: ItemId[]; researching: { item: ItemId; daysLeft: number; daysTotal: number; boosted?: boolean } | null };
  /** Day labourer who restocks materials every morning. */
  labourer?: Labourer;
  /** Levels (0–3) of owned material sites. */
  sites?: Partial<Record<Resource, number>>;
  /** Town market: civilians' trust in your goods and how much they still buy today. */
  town?: TownMarket;
  /** Today's wager on the battle (Sázková kancelář). */
  bet?: { day: number; side: Faction; stake: number; odds: number };
  /** Today's character and goals (see daily.ts). */
  daily?: import('./daily').DailyState;
  /** War balance per day (−1 Aliance … +1 Impérium), for the balance chart. */
  balanceLog?: { day: number; v: number }[];
  /** Player's own plan / notes (Zápisník). Pure UI data, the engine never reads it. */
  notes?: PlanNote[];
  nextId: number;
  ending: EndingId | null;
  endingText: string | null;
  lastStand: LastStandState | null;
  guards: number;
  marketBlockedUntil: number;
  difficulty: DifficultyId;
  scenario?: Scenario;
  /** Variety (variety.ts): this war's own map, commanders, secret goal, twist, start, recipes and market. */
  layout?: MapLayout;
  generals?: Record<Faction, General>;
  secretGoal?: SecretGoal;
  twist?: TwistState;
  startPack?: StartPackId;
  techMods?: Partial<Record<ItemId, TechMod>>;
  priceMods?: Partial<Record<Resource, number>>;
  /** Guided trial game: shorter campaign, coach overlay. */
  tutorial?: boolean;
  /** Endless war: a won war played on to day 100; one more path can be opened. */
  endless?: boolean;
  /** The ending reached when the normal war ended, before going endless. */
  warEnding?: EndingId;
  rival: RivalState;
  /** Deeds at the front, net worth per day (legacy.ts). */
  legacy?: import('./legacy').LegacyState;
  stats: {
    sabotagedDelivered: number;
    batchesDelivered: number;
    brittleShattered: number;
    intelSold: number;
    peakGold: number;
    capturedNodes: number;
    confiscated: number;
    blackMarketSales: number;
  };
}

export type DifficultyId = 'APPRENTICE' | 'MASTER' | 'GUILDMASTER' | 'IRON';
export type HaggleTier = 'MODEST' | 'FIRM' | 'GREEDY';

export type GeneralTrait = 'CAUTIOUS' | 'BUTCHER' | 'INNOVATOR' | 'CORRUPT' | 'VETERAN';
/** Field commander of one side: their character shapes battles and orders. */
export interface General {
  name: string;
  trait: GeneralTrait;
  since: number;
}

export type SecretGoalId = 'FORTUNE' | 'KINGMAKER' | 'BRIDGE_PEACE' | 'SMUGGLER' | 'SPYMASTER' | 'HONEST' | 'GUILD' | 'LANDLORD';
/** A private commission for this war; checked at the end. */
export interface SecretGoal {
  id: SecretGoalId;
  target: number;
  faction?: Faction;
  done?: boolean;
}

export type TwistId = 'PLAGUE' | 'MERCENARIES' | 'BLOCKADE' | 'TRUCE' | 'NEW_VEIN' | 'FLOOD';
/** One great turn of events in the middle of the war. Planned at the start, hidden until it strikes. */
export interface TwistState {
  id: TwistId;
  day: number;
  until: number;
  faction?: Faction;
  res?: Resource;
  active?: boolean;
  over?: boolean;
}

export type StartPackId = 'ALCHEMY_HEIR' | 'BANK_LOAN' | 'MINE_SHARE' | 'FAMILY_TIES' | 'SMUGGLER_TIES' | 'OLD_STOCK' | 'GUILD_APPRENTICE' | 'WAR_BONDS' | 'MILITIA' | 'ALLIANCE_FRIEND';
export type TechMod = 'banned' | 'cheap' | 'dear';

/** Competing arms syndicate in Železný Brod. */
export interface Scenario {
  id: string;
  favored: Faction;
  title: string;
  text: string;
}

export interface RivalState {
  name: string;
  reputation: number; // 0..100
  sabotagedUntil: number;
  cartel: boolean;
  contractsTaken: number;
  /** Paid to keep quiet until this day. */
  bribedUntil?: number;
}

export type ActionResult = { state: GameState; ok: boolean; message: string };

export interface PlanNote {
  id: number;
  text: string;
  done: boolean;
  day: number;
}
