// Node map, multi-day operations and the daily battle model.
// Functions prefixed with `mut` mutate a draft GameState (callers clone first).
import { has } from './skills';
import { CATALOG, contextMultiplier, lotName, QUALITY_INFO, STAGE_INFO } from './catalog';
import { chance, pick, randRange, type RngHost } from './rng';
import { diff } from './difficulty';
import { gmods } from './mods';
import type {
  ArsenalLot,
  BattleLine,
  BattleReport,
  Faction,
  ForcePart,
  GameState,
  MapLayout,
  NodeDef,
  Operation,
  OperationStage,
  Role,
  Weather,
} from './types';
import { L } from '../i18n';

export const NODES: NodeDef[] = [
  {
    id: 0,
    name: L('Severní Citadela', "Northern Citadel"),
    terrain: 'CITADEL',
    x: 70,
    y: 120,
    stages: ['APPROACH', 'BOMBARDMENT', 'BREACH', 'URBAN_MELEE', 'LAST_STAND'],
    defenseBonus: 1.45,
    income: 260,
    description: L('Hlavní město Severního impéria. Čtyři prstence hradeb a katedrála z čedičové lávy.', "Capital of the Northern Empire. Four rings of walls and a cathedral of basalt."),
  },
  {
    id: 1,
    name: L('Železné doly', "Iron Mines"),
    terrain: 'MINES',
    x: 210,
    y: 250,
    stages: ['AMBUSH', 'TUNNEL_FIGHT', 'CONSOLIDATION'],
    defenseBonus: 1.12,
    income: 140,
    description: L('Horský průsmyk a štoly. Kdo drží doly, určuje cenu železa.', "A mountain pass and its galleries. Whoever holds the mines sets the price of iron."),
  },
  {
    id: 2,
    name: L('Hraniční pevnost', "Border Fortress"),
    terrain: 'FORTRESS',
    x: 350,
    y: 110,
    stages: ['APPROACH', 'BOMBARDMENT', 'BREACH', 'URBAN_MELEE'],
    defenseBonus: 1.3,
    income: 60,
    description: L('Hvězdicová pevnost s dělostřeleckými baštami. Kdo ji drží, drží bránu do vnitrozemí.', "A star fort with artillery bastions. Whoever holds it holds the gate to the heartland."),
  },
  {
    id: 3,
    name: L('Kamenný most', "Stone Bridge"),
    terrain: 'BRIDGE',
    x: 500,
    y: 220,
    stages: ['SCOUTING', 'CROSSING', 'HOLD_LINE'],
    defenseBonus: 1.12,
    income: 80,
    description: L('Sedm oblouků přes Rudou řeku. Pod mostem leží Železný Brod — vaše město.', "Seven arches over the Red River. Below the bridge lies Ironford, your town."),
  },
  {
    id: 4,
    name: L('Šeptající bažiny', "Whispering Marshes"),
    terrain: 'SWAMP',
    x: 650,
    y: 110,
    stages: ['SCOUTING', 'CROSSING', 'HOLD_LINE'],
    defenseBonus: 1.1,
    income: 40,
    description: L('Rašeliniště, bludičky a utopené vesnice. Plátová zbroj tu je rakev.', "Peat bogs, will-o'-the-wisps and drowned villages. Plate armour here is a coffin."),
  },
  {
    id: 5,
    name: L('Uhelné pánve', "Coal Basins"),
    terrain: 'COALFIELDS',
    x: 790,
    y: 250,
    stages: ['AMBUSH', 'TUNNEL_FIGHT', 'CONSOLIDATION'],
    defenseBonus: 1.12,
    income: 140,
    description: L('Haldy, koksovny a šachty. Kdo drží pánve, určuje cenu uhlí.', "Slag heaps, coke ovens and shafts. Whoever holds the basins sets the price of coal."),
  },
  {
    id: 6,
    name: L('Svobodný přístav', "Free Harbour"),
    terrain: 'PORT',
    x: 930,
    y: 120,
    stages: ['APPROACH', 'BOMBARDMENT', 'BREACH', 'URBAN_MELEE', 'LAST_STAND'],
    defenseBonus: 1.4,
    income: 260,
    description: L('Hlavní město Svobodné aliance. Doky, burza a řetěz přes ústí zálivu.', "Capital of the Free Alliance. Docks, an exchange and a chain across the bay."),
  },
];

/** This war's map: the template nodes in the order of the game's layout (see variety.ts). */
const layoutCache = new Map<string, NodeDef[]>();
export function nodes(s: { layout?: MapLayout } | null | undefined): NodeDef[] {
  const l = s?.layout;
  if (!l) return NODES;
  const key = `${l.order.join(',')}|${l.income.join(',')}`;
  let v = layoutCache.get(key);
  if (!v) {
    v = l.order.map((t, pos) => ({ ...NODES[t], id: pos, tpl: t, income: l.income[pos] ?? NODES[t].income }));
    layoutCache.set(key, v);
  }
  return v;
}

/** Position of the first node with this terrain in the game's layout (−1 if none). */
export function terrainAt(s: { layout?: MapLayout } | null | undefined, t: NodeDef['terrain']): number {
  return nodes(s).findIndex((n) => n.terrain === t);
}

export const CAPITAL: Record<Faction, number> = { EMPIRE: 0, ALLIANCE: 6 };
export const FACTION_INFO: Record<Faction, { name: string; short: string; envoy: string; color: string; adj: string }> = {
  EMPIRE: { name: L('Severní impérium', "Northern Empire"), short: L('Impérium', "Empire"), envoy: L('Generál Vane', "General Vane"), color: '#ee5f4c', adj: L('imperiální', "imperial") },
  ALLIANCE: { name: L('Svobodná aliance', "Free Alliance"), short: L('Aliance', "Alliance"), envoy: L('Komisařka Lyra', "Commissioner Lyra"), color: '#34b98b', adj: L('alianční', "allied") },
};

export const BATTLE = {
  /** Base troop strength per faction (fresh army). */
  baseTroops: 420,
  /** ΔP → progress conversion factor. */
  progressPerPower: 0.11,
  /** Max progress swing per day. */
  maxSwing: 42,
  noise: 8,
  winThreshold: 15,
  maxExtraDays: 2,
  arsenalWear: 0.32,
  backdoorBonus: 0.25,
  cipherBonus: 0.15,
  intelBonus: 0.15,
  pontoonPenalty: 0.5,
  /** Momentum: winning feeds the war machine. */
  edgeOnCapture: 0.04,
  edgeOnRepel: 0.04,
  edgeDecay: 0.996,
  frostPenalty: 0.85,
  medicineReduction: 0.45,
  supplyPenaltyPerNode: 0.12,
  homeBonusPerNode: 0.1,
  brittleChance: 0.45,
  brittleMorale: 18,
};

export function enemyOf(f: Faction): Faction {
  return f === 'EMPIRE' ? 'ALLIANCE' : 'EMPIRE';
}

export function stageLabel(op: Operation): string {
  const stage = currentStage(op);
  const total = op.stages.length + op.extraDays;
  return L(`Den ${Math.min(op.stageIndex + 1, total)}/${total}: ${STAGE_INFO[stage].name}`, `Day ${Math.min(op.stageIndex + 1, total)}/${total}: ${STAGE_INFO[stage].name}`);
}

export function currentStage(op: Operation): OperationStage {
  if (op.stageIndex >= op.stages.length) return 'ATTRITION';
  return op.stages[op.stageIndex];
}

/** Stage of the battle that will be fought on the next battle day (for express orders). */
export function nextStage(op: Operation): OperationStage {
  if (op.regroupDays > 0) return op.stages[0];
  const i = op.stageIndex + 1;
  if (i < op.stages.length) return op.stages[i];
  return 'ATTRITION';
}

export function createOperation(nodeId: number, attacker: Faction, day: number, regroupDays = 1, map: NodeDef[] = NODES): Operation {
  return {
    nodeId,
    attacker,
    stages: [...map[nodeId].stages],
    stageIndex: 0,
    progress: 0,
    startedDay: day,
    extraDays: 0,
    regroupDays,
  };
}

// ---------------------------------------------------------------- weather

// Weather was removed from the game: contracts already tell the player what the armies need,
// so a daily weather roll only added noise. The field stays in the save as 'CLEAR'.
export function rollWeather(_host: RngHost, _day: number, _prev: Weather): Weather {
  return 'CLEAR';
}

/** The war runs from autumn into winter: from day 31 soldiers without winter gear suffer. */
export const WINTER_DAY = 31;
export function isWinter(s: { day: number }): boolean {
  return s.day >= WINTER_DAY;
}

// ---------------------------------------------------------------- battle

export interface SideCalc {
  faction: Faction;
  role: Role;
  base: number;
  items: number;
  multiplier: number;
  total: number;
  lines: BattleLine[];
  backdoor: boolean;
  shattered: number;
  hasMedicine: boolean;
  hasWinterGear: boolean;
  suspicionGain: number;
  parts: ForcePart[];
}

function sumQty(lots: ArsenalLot[], owner: Faction, itemId: string, honestOnly = false): number {
  return lots
    .filter((l) => l.owner === owner && l.itemId === itemId && (!honestOnly || l.sabotage !== 'BRITTLE_ALLOY'))
    .reduce((s, l) => s + l.fqty, 0);
}

/** Computes one side's power for today's battle. Mutates arsenal lots (brittle shatter) and rng. */
export function computeSide(
  state: GameState,
  faction: Faction,
  role: Role,
  stage: OperationStage,
  opposingSmoke: boolean,
): SideCalc {
  const node = nodes(state)[state.operation.nodeId];
  const fs = state.factions[faction];
  const lines: BattleLine[] = [];
  let suspicionGain = 0;
  let multiplierPre = 1;
  let defenseBonus = role === 'DEFENSE' ? node.defenseBonus : 1;
  if (role === 'DEFENSE' && opposingSmoke && (stage === 'APPROACH' || stage === 'CROSSING' || stage === 'SCOUTING')) {
    defenseBonus = 1;
    lines.push({ side: faction, tone: 'bad', text: L(`Dýmovnice útočníka zahalily pole — ${FACTION_INFO[faction].short} ztrácí výhodu opevnění.`, `The attacker's smoke shrouds the field: ${FACTION_INFO[faction].short} loses the advantage of its fortifications.`) });
  }
  const edge = fs.edge ?? 0;
  const base = BATTLE.baseTroops * (fs.troops / 100) * (fs.morale / 100) * defenseBonus * (1 + edge);
  if (edge >= 0.1) lines.push({ side: faction, tone: 'good', text: L(`${FACTION_INFO[faction].short} má válečnou převahu — veteráni, plné sklady a sebevědomí velení (×${(1 + edge).toFixed(2)}).`, `${FACTION_INFO[faction].short} has the upper hand: veterans, full depots and confident command (×${(1 + edge).toFixed(2)}).`) });
  else if (edge <= -0.08) lines.push({ side: faction, tone: 'bad', text: L(`${FACTION_INFO[faction].short} bojuje s nováčky a prázdnými sklady (×${(1 + edge).toFixed(2)}).`, `${FACTION_INFO[faction].short} fights with recruits and empty depots (×${(1 + edge).toFixed(2)}).`) });
  // The commander's character.
  const gen = state.generals?.[faction];
  if (gen) {
    const gm = gmods(state, faction);
    const k = role === 'ATTACK' ? gm.attack : gm.defense;
    if (k !== 1) {
      multiplierPre *= k;
      lines.push({ side: faction, tone: k > 1 ? 'good' : 'bad', text: L(`${FACTION_INFO[faction].short}: velí ${gen.name} (${gm.name}) ×${k.toFixed(2)}.`, `${FACTION_INFO[faction].short}: ${gen.name} (${gm.name}) in command ×${k.toFixed(2)}.`) });
    }
  }
  // Rubber band: long supply lines weaken the attacker, home ground steels the defender.
  const distHome = Math.abs(node.id - CAPITAL[faction]);
  if (role === 'ATTACK' && distHome > 2) {
    const supply = Math.max(0.6, 1 - BATTLE.supplyPenaltyPerNode * (distHome - 2));
    multiplierPre *= supply;
    lines.push({ side: faction, tone: 'bad', text: L(`Zásobovací linie se táhnou přes ${distHome} uzly — vozy nestíhají (×${supply.toFixed(2)}).`, `Supply lines stretch across ${distHome} territories and the wagons cannot keep up (×${supply.toFixed(2)}).`) });
  }
  if (role === 'DEFENSE' && distHome < 3) {
    const home = 1 + BATTLE.homeBonusPerNode * (3 - distHome);
    multiplierPre *= home;
    lines.push({ side: faction, tone: 'good', text: L(`Obránci bojují za vlastní domovy (×${home.toFixed(2)}).`, `The defenders fight for their own homes (×${home.toFixed(2)}).`) });
  }

  let items = 0;
  const partMap = new Map<string, ForcePart>();
  let backdoor = false;
  let shattered = 0;
  const myLots = state.arsenal.filter((l) => l.owner === faction && l.fqty > 0.05);
  for (const lot of myLots) {
    const def = CATALOG[lot.itemId];
    const ctx = contextMultiplier(lot.itemId, stage, node.terrain, state.weather, role);
    let sabMult = 1;
    const name = lotName(lot.itemId, lot.quality);
    const det = (lot.stealth ? 0.67 : 1) * diff(state).detectMult * (has(state, 'SABOTEUR_1') ? 0.7 : 1);
    if (lot.sabotage === 'BRITTLE_ALLOY' && ctx > 0.05) {
      if (chance(state, BATTLE.brittleChance)) {
        sabMult = 0;
        shattered += 1;
        lines.push({
          side: faction,
          tone: 'sabotage',
          text: L(`Šarže #${lot.id} ${name} (${Math.round(lot.fqty)} ks): ${def.failureText}. Na troskách zůstaly stopy síry.`, `Batch #${lot.id} ${name} (${Math.round(lot.fqty)} pcs): ${def.failureText}. Traces of sulfur were left on the wreckage.`),
        });
        fs.morale = Math.max(5, fs.morale - BATTLE.brittleMorale);
        suspicionGain += 22;
        fs.recentFailures += 1;
        lot.fqty = 0;
        lot.detected = true;
        state.stats.brittleShattered += 1;
      }
    } else if (lot.sabotage === 'OFF_BALANCE') {
      sabMult = 0.75;
      if (!lot.detected && chance(state, 0.3 * det)) {
        lot.detected = true;
        suspicionGain += 4;
        lines.push({ side: faction, tone: 'sabotage', text: L(`Zbrojíři si stěžují, že ${name} z šarže #${lot.id} „táhnou doleva“. Zatím to svádějí na nováčky.`, `Armourers complain that ${name} from batch #${lot.id} "pull to the left". For now they blame the recruits.`) });
      }
    } else if (lot.sabotage === 'BACKDOOR_FLAW' && ctx > 0.05) {
      backdoor = true;
      if (!lot.detected && chance(state, 0.35 * det)) {
        lot.detected = true;
        suspicionGain += 10;
        lines.push({ side: faction, tone: 'sabotage', text: L(`Nepřítel jako by znal slabinu šarže #${lot.id} (${name}). Polní kaplan mluví o zradě.`, `The enemy seemed to know the weakness of batch #${lot.id} (${name}). The field chaplain talks of treason.`) });
      }
    }
    if (lot.quality === 'SUBSTITUTE' && !lot.detected && lot.battleDays >= 1 && chance(state, 0.18 * det)) {
      lot.detected = true;
      suspicionGain += 5;
      lines.push({ side: faction, tone: 'sabotage', text: L(`${name} (šarže #${lot.id}) se opotřebovaly podezřele rychle — náhražkový kov.`, `${name} (batch #${lot.id}) wore out suspiciously fast: substitute metal.`) });
    }
    const p = def.basePower * lot.fqty * ctx * QUALITY_INFO[lot.quality].powerMult * sabMult;
    items += p;
    const key = `${lot.itemId}|${lot.sabotage !== 'NONE' && lot.fromPlayer ? 'S' : 'H'}`;
    const part = partMap.get(key) ?? { kind: lot.itemId, power: 0, player: 0, sabotaged: lot.sabotage !== 'NONE' && lot.fromPlayer };
    // player share accumulates as raw power; normalised below
    part.player += lot.fromPlayer ? p : 0;
    part.power += p;
    if (sabMult === 0) part.shattered = true;
    partMap.set(key, part);
  }

  let multiplier = multiplierPre;
  const ciphers = sumQty(state.arsenal, faction, 'cipher_wheels', true);
  if (ciphers >= 0.9) {
    multiplier += BATTLE.cipherBonus;
    lines.push({ side: faction, tone: 'good', text: L(`Šifrovací válce drží spojení mezi prapory (+15 % koordinace).`, `Cipher wheels keep the battalions in touch (+15 % coordination).`) });
  }
  if (fs.intelBonusDays > 0) {
    multiplier += BATTLE.intelBonus;
    lines.push({ side: faction, tone: 'good', text: L(`Koupené zpravodajství odhalilo rozestavení nepřítele (+15 %).`, `Bought intelligence revealed the enemy's deployment (+15 %).`) });
  }
  const hasMedicine = sumQty(state.arsenal, faction, 'field_medicine', true) >= 0.9;
  const hasWinterGear = sumQty(state.arsenal, faction, 'winter_gear', true) >= 0.9;
  if (role === 'ATTACK' && (node.terrain === 'BRIDGE' || node.terrain === 'SWAMP')) {
    const pont = sumQty(state.arsenal, faction, 'pontoons', true);
    if (stage === 'CROSSING' && pont < 0.9) {
      multiplier *= BATTLE.pontoonPenalty;
      lines.push({ side: faction, tone: 'bad', text: L(`Bez pontonů se útočníci brodí po prsa v proudu (−50 %).`, `Without pontoons the attackers wade chest-deep in the current (−50 %).`) });
    } else if (stage === 'HOLD_LINE' && pont < 0.9) {
      multiplier *= 0.8;
      lines.push({ side: faction, tone: 'bad', text: L(`Posily nemají přes vodu jak dorazit (−20 %).`, `Reinforcements have no way across the water (−20 %).`) });
    }
  }
  if ((isWinter(state) || node.terrain === 'MINES') && !hasWinterGear) {
    multiplier *= BATTLE.frostPenalty;
    lines.push({
      side: faction,
      tone: 'bad',
      text: node.terrain !== 'MINES' ? L(`Zimní mráz bere prsty i odvahu — chybí zimní výstroj (−15 %).`, `Winter frost takes fingers and courage: no winter gear (−15 %).`) : L(`Ledový vítr v průsmyku vysiluje vojáky bez výstroje (−15 %).`, `The icy wind in the pass exhausts soldiers without winter gear (−15 %).`),
    });
  }

  return {
    faction,
    role,
    base,
    items,
    multiplier,
    parts: [
      { kind: 'TROOPS', power: base, player: 0, sabotaged: false },
      ...[...partMap.values()].map((pt) => ({ ...pt, player: pt.power > 0 ? pt.player / pt.power : 0 })),
    ],
    total: (base + items) * multiplier,
    lines,
    backdoor,
    shattered,
    hasMedicine,
    hasWinterGear,
    suspicionGain,
  };
}

const stageVictoryLines: Partial<Record<OperationStage, string[]>> = {
  APPROACH: [L('Kolony se probily přes zorané pole až k příkopu.', "The columns fought across the ploughed field to the moat."), L('Obránci kropili pole šípy, ale linie postoupila.', "The defenders sprayed the field with arrows, but the line advanced.")],
  BOMBARDMENT: [L('Kameny praků otevřely v bastionu černou díru.', "Trebuchet stones tore a black hole in the bastion."), L('Kuše smetly hradbu, obránci se kryjí za cimbuřím.', "Crossbows swept the wall; the defenders hide behind the battlements.")],
  BREACH: [L('Brána povolila po čtyřicátém úderu beranidla.', "The gate gave way at the ram's fortieth blow."), L('Obrněnci se natlačili do trhliny v hradbě.', "Armoured men crammed into the breach.")],
  URBAN_MELEE: [L('Ulice hoří, každý dům se dobývá zvlášť.', "The streets burn; every house is taken one by one."), L('V zádveří kostela se bojovalo nožem a ohněm.', "They fought with knives and fire in the church porch.")],
  SCOUTING: [L('Hlídky našly brod pod pátým obloukem.', "Patrols found a ford under the fifth arch."), L('Zvědové zmapovali hlídky na protějším břehu.', "Scouts mapped the pickets on the far bank.")],
  CROSSING: [L('Pontony se zakously do bahna druhého břehu.', "The pontoons bit into the mud of the far bank."), L('Řeka byla rudá, ale předvoj se uchytil.', "The river ran red, but the vanguard held on.")],
  HOLD_LINE: [L('Lesy pík odrazily tři protiútoky.', "Forests of pikes threw back three counter-attacks."), L('Předmostí se drží, i když se zákopy plní vodou.', "The bridgehead holds, though the trenches fill with water.")],
  AMBUSH: [L('Kuše ze skal rozprášily zásobovací kolonu.', "Crossbows from the rocks scattered a supply column."), L('Průsmyk zavalily kameny a nepřítel uvízl.', "Rocks blocked the pass and the enemy got stuck.")],
  TUNNEL_FIGHT: [L('V šachtách se bojovalo při světle hořící smoly.', "They fought in the shafts by the light of burning pitch."), L('Horníci ukázali tajnou chodbu za linii.', "Miners showed a secret tunnel behind the line.")],
  CONSOLIDATION: [L('Ženisté vztyčili palisády kolem těžních věží.', "Sappers raised palisades around the headframes."), L('Poslední ohniska odporu vyhořela.', "The last pockets of resistance burned out.")],
  LAST_STAND: [L('Poslední prstenec hradeb se otřásá.', "The last ring of walls is shaking."), L('Gardisté bojují na schodech paláce.', "Guardsmen fight on the palace steps.")],
  ATTRITION: [L('Zákopy se plní blátem a mrtvými. Nikdo neustoupil.', "The trenches fill with mud and the dead. Nobody gave ground."), L('Hlad a úplavice zabíjejí víc než meče.', "Hunger and dysentery kill more than swords.")],
};

export function shiftEdge(state: GameState, f: Faction, d: number) {
  const fs = state.factions[f];
  fs.edge = Math.max(-0.3, Math.min(0.5, (fs.edge ?? 0) + d));
}

function scaleParts(side: SideCalc, final: number): ForcePart[] {
  const raw = side.base + side.items;
  const k = raw > 0 ? final / raw : 0;
  return side.parts
    .filter((p) => p.power > 0.5 || p.shattered)
    .map((p) => ({ ...p, power: Math.round(p.power * k) }))
    .sort((a, b) => (a.kind === 'TROOPS' ? -1 : b.kind === 'TROOPS' ? 1 : b.power - a.power));
}

/** Resolves today's battle day of the current operation. Mutates state. Returns the report. */
export function mutResolveBattleDay(state: GameState): BattleReport {
  const op = state.operation;
  const stage = currentStage(op);
  const node = nodes(state)[op.nodeId];
  const att = op.attacker;
  const def = enemyOf(att);
  const smokeAtt = sumQty(state.arsenal, att, 'smoke_bombs', true) >= 0.9;

  const A = computeSide(state, att, 'ATTACK', stage, false);
  const D = computeSide(state, def, 'DEFENSE', stage, smokeAtt);
  let pAtt = A.total;
  let pDef = D.total;
  const lines: BattleLine[] = [];
  if (A.backdoor) {
    pDef *= 1 + BATTLE.backdoorBonus;
    lines.push({ side: def, tone: 'sabotage', text: L(`${FACTION_INFO[def].short} využívá konstrukční slabinu nepřátelské výzbroje (+25 % síly).`, `${FACTION_INFO[def].short} exploits a hidden flaw in the enemy's weapons (+25 % strength).`) });
  }
  if (D.backdoor) {
    pAtt *= 1 + BATTLE.backdoorBonus;
    lines.push({ side: att, tone: 'sabotage', text: L(`${FACTION_INFO[att].short} útočí přesně tam, kde má obránce vadnou výzbroj (+25 % síly).`, `${FACTION_INFO[att].short} strikes exactly where the defender's weapons are faulty (+25 % strength).`) });
  }

  const before = op.progress;
  const delta = pAtt - pDef;
  let swing = delta * BATTLE.progressPerPower + randRange(state, -BATTLE.noise, BATTLE.noise);
  swing = Math.max(-BATTLE.maxSwing, Math.min(BATTLE.maxSwing, swing));
  op.progress = Math.max(-100, Math.min(100, op.progress + swing));

  // Losses: loser bleeds more; medicine softens it; frost hurts the unequipped.
  const attWon = swing > 0;
  const lossFor = (side: SideCalc, won: boolean) => {
    let troopLoss = won ? 2.5 : 4 + Math.min(4, Math.abs(swing) / 10);
    let moraleLoss = won ? -2 : 5 + Math.min(5, Math.abs(swing) / 8);
    if ((isWinter(state) || node.terrain === 'MINES') && !side.hasWinterGear) {
      troopLoss += 1.5;
      moraleLoss += 1.5;
    }
    if (side.hasMedicine) {
      troopLoss *= 1 - BATTLE.medicineReduction;
      if (moraleLoss > 0) moraleLoss *= 1 - BATTLE.medicineReduction;
    }
    const gm = gmods(state, side.faction);
    troopLoss *= gm.loss;
    if (moraleLoss > 0) moraleLoss *= gm.morale;
    const fs = state.factions[side.faction];
    fs.troops = Math.max(20, fs.troops - troopLoss);
    fs.morale = Math.max(5, Math.min(100, fs.morale - moraleLoss));
    return { troopLoss, moraleLoss };
  };
  const la = lossFor(A, attWon);
  const ld = lossFor(D, !attWon);

  const flavour = pick(state, stageVictoryLines[stage] ?? [L('Boj pokračuje.', "The fighting goes on.")]);
  lines.unshift({
    side: attWon ? att : def,
    tone: 'neutral',
    text: L(`${STAGE_INFO[stage].name}, ${node.name}: ${flavour} ${attWon ? FACTION_INFO[att].short : FACTION_INFO[def].short} získává navrch (${swing > 0 ? '+' : ''}${swing.toFixed(0)}).`, `${STAGE_INFO[stage].name} at ${node.name}: ${flavour} ${attWon ? FACTION_INFO[att].short : FACTION_INFO[def].short} gains the upper hand (${swing > 0 ? '+' : ''}${swing.toFixed(0)}).`),
  });
  lines.push(...A.lines, ...D.lines);
  if (A.hasMedicine) lines.push({ side: att, tone: 'good', text: L(`Polní masti zachránily mnoho raněných (ztráty −45 %).`, `Field salves saved many of the wounded (losses −45 %).`) });
  if (D.hasMedicine) lines.push({ side: def, tone: 'good', text: L(`Ranhojiči obránců mají dost mastí (ztráty −45 %).`, `The defenders' surgeons have plenty of salves (losses −45 %).`) });
  lines.push({
    side: 'NEUTRAL',
    tone: 'neutral',
    text: L(`Ztráty: ${FACTION_INFO[att].short} −${la.troopLoss.toFixed(1)} % vojska, ${FACTION_INFO[def].short} −${ld.troopLoss.toFixed(1)} % vojska.`, `Losses: ${FACTION_INFO[att].short} −${la.troopLoss.toFixed(1)} % troops, ${FACTION_INFO[def].short} −${ld.troopLoss.toFixed(1)} % troops.`),
  });

  // Suspicion from sabotage evidence lands on the faction that suffered it.
  state.factions[att].suspicion = Math.min(100, state.factions[att].suspicion + A.suspicionGain * gmods(state, att).suspicion);
  state.factions[def].suspicion = Math.min(100, state.factions[def].suspicion + D.suspicionGain * gmods(state, def).suspicion);

  // Intel bonus lasts one battle phase.
  for (const f of [att, def]) if (state.factions[f].intelBonusDays > 0) state.factions[f].intelBonusDays -= 1;

  // Wear and tear: arsenals are consumed by fighting.
  for (const lot of state.arsenal) {
    if (lot.owner !== att && lot.owner !== def) continue;
    let wear = BATTLE.arsenalWear;
    if (lot.itemId === 'pontoons' && stage === 'CROSSING') wear = 0.55;
    if (lot.itemId === 'smoke_bombs' || lot.itemId === 'greek_fire') wear = 0.5;
    if (lot.itemId === 'cipher_wheels') wear = 0.12;
    if (lot.itemId === 'winter_gear') wear = 0.15;
    lot.fqty *= 1 - wear;
    lot.battleDays += 1;
  }
  state.arsenal = state.arsenal.filter((l) => l.fqty > 0.15);

  return {
    day: state.day,
    nodeId: op.nodeId,
    stage,
    stageIndex: op.stageIndex,
    stageCount: op.stages.length + op.extraDays,
    weather: state.weather,
    attacker: att,
    powerAttacker: Math.round(pAtt),
    powerDefender: Math.round(pDef),
    forces: { [att]: scaleParts(A, pAtt), [def]: scaleParts(D, pDef) } as Record<Faction, ForcePart[]>,
    losses: { [att]: Math.round(la.troopLoss * 10) / 10, [def]: Math.round(ld.troopLoss * 10) / 10 } as Record<Faction, number>,
    progressBefore: Math.round(before),
    progressAfter: Math.round(op.progress),
    lines,
  };
}

export type OperationOutcome = 'CAPTURED' | 'REPELLED' | 'STALEMATE' | null;

/**
 * Advances the operation after a battle day. Returns the outcome if the operation ended.
 * Moves the front and starts a new operation (with a regroup day).
 */
export function mutAdvanceOperation(state: GameState): { outcome: OperationOutcome; capitalFallen: Faction | null } {
  const op = state.operation;
  op.stageIndex += 1;
  const totalDays = op.stages.length + op.extraDays;
  if (op.stageIndex < totalDays) return { outcome: null, capitalFallen: null };

  const att = op.attacker;
  const def = enemyOf(att);
  let outcome: OperationOutcome;
  if (op.progress > BATTLE.winThreshold) outcome = 'CAPTURED';
  else if (op.progress < -BATTLE.winThreshold) outcome = 'REPELLED';
  else if (op.extraDays < BATTLE.maxExtraDays) {
    op.extraDays += 1;
    return { outcome: null, capitalFallen: null };
  } else outcome = 'STALEMATE';

  let capitalFallen: Faction | null = null;
  const dir = att === 'EMPIRE' ? 1 : -1;
  if (outcome === 'CAPTURED') {
    state.nodeOwner[op.nodeId] = att;
    state.stats.capturedNodes += 1;
    if (op.nodeId === CAPITAL[def]) {
      capitalFallen = def;
    } else {
      const next = op.nodeId + dir;
      state.operation = createOperation(next, att, state.day + 1, 1, nodes(state));
    }
    // Victors gain morale, losers lose
    state.factions[att].morale = Math.min(100, state.factions[att].morale + 4);
    state.factions[def].morale = Math.max(5, state.factions[def].morale - 8);
    shiftEdge(state, att, BATTLE.edgeOnCapture);
    shiftEdge(state, def, -BATTLE.edgeOnCapture * 0.6);
  } else if (outcome === 'REPELLED') {
    state.nodeOwner[op.nodeId] = def;
    const counter = op.nodeId - dir;
    state.factions[def].morale = Math.min(100, state.factions[def].morale + 8);
    state.factions[att].morale = Math.max(5, state.factions[att].morale - 6);
    shiftEdge(state, def, BATTLE.edgeOnRepel);
    shiftEdge(state, att, -BATTLE.edgeOnRepel);
    state.operation = createOperation(counter, def, state.day + 1, 1, nodes(state));
  } else {
    // Stalemate: the line holds; whoever has better morale takes the initiative,
    // and the next operation is fought on the same node.
    const nextAtt = state.factions.EMPIRE.morale >= state.factions.ALLIANCE.morale ? 'EMPIRE' : 'ALLIANCE';
    const target = state.nodeOwner[op.nodeId] === nextAtt ? op.nodeId + (nextAtt === 'EMPIRE' ? 1 : -1) : op.nodeId;
    state.operation = createOperation(target, nextAtt, state.day + 1, 2, nodes(state));
  }
  return { outcome, capitalFallen };
}
