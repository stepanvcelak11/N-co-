import { grudgeMult } from './legacy';
// Market prices, faction purchasing AI (contracts), masters pool.
import { CATALOG, RESOURCE_INFO, WORKSHOP_CAPACITY, contextMultiplier } from './catalog';
import { STARTING_TECH, knownItems } from './tech';
import { privilegePriceMult } from './privilege';
import { gmods, priceMult } from './mods';
import { CAPITAL, FACTION_INFO, nodes, terrainAt, enemyOf, nextStage, currentStage, WINTER_DAY } from './campaign';
import { chance, pick, randInt, randRange, type RngHost } from './rng';
import { diff } from './difficulty';
import type { Contract, Faction, GameState, ItemId, Master, MasterTrait, OperationStage, Resource, Role, WorkshopId } from './types';
import { RESOURCES } from './types';
import { L } from '../i18n';
import { less, mod } from './skills';

export const ECONOMY = {
  startGold: 2600,
  workshopRent: 45,
  /** Journeymen in the workshops (they replaced the named masters). */
  crewWage: 42,
  guardWage: 18,
  sellBackRatio: 0.78,
  /** Each unit bought beyond the free threshold pushes the price up. */
  pressurePerUnit: 0.012,
  pressureDecay: 0.55,
  treasuryStart: 7000,
  treasuryBaseIncome: 760,
  upkeepBase: 420,
  upkeepPerTroop: 2.2,
  upkeepPerDay: 6,
  bondCoupon: 0.012,
  bondTranche: 1000,
  contractBudgetShare: 0.45,
  reserve: 1800,
  reserveDesperate: 700,
  expressReserve: 600,
};

// ---------------------------------------------------------------- prices

export function computePrice(state: GameState, res: Resource, host: RngHost): number {
  const base = RESOURCE_INFO[res].basePrice;
  let nodeMod = 1;
  const op = state.operation;
  const battleAt = op.regroupDays > 0 ? -1 : op.nodeId;
  const holderMod = (nodeId: number) => {
    const holder = state.nodeOwner[nodeId];
    if (battleAt === nodeId) return 1.8;
    if (holder && state.factions[holder].trust > 60) return 0.7;
    if (holder && state.factions[holder].trust < 25) return 1.15;
    return 1;
  };
  const map = nodes(state);
  if (res === 'iron') nodeMod = holderMod(terrainAt(state, 'MINES'));
  if (res === 'coal') nodeMod = holderMod(terrainAt(state, 'COALFIELDS'));
  if (res === 'wood' && battleAt >= 0 && (map[battleAt].terrain === 'BRIDGE' || map[battleAt].terrain === 'SWAMP')) nodeMod = 1.2;
  if (res === 'leather' && state.day >= WINTER_DAY - 3) nodeMod = 1.2;
  if (res === 'sulfur') {
    const alchemyOrders = state.contracts.filter((c) => CATALOG[c.itemId].workshop === 'ALCHEMY').length;
    nodeMod = 1 + alchemyOrders * 0.025;
  }
  const warDemand = 1 + state.day * 0.0055;
  const pressure = 1 + (state.flags[`pressure_${res}`] ?? 0) * ECONOMY.pressurePerUnit;
  const block = state.day < state.marketBlockedUntil ? 1.25 : 1;
  const fluct = randRange(host, 0.9, 1.15);
  return Math.max(4, Math.round(base * nodeMod * warDemand * pressure * block * fluct * priceMult(state, res) * less(state, 'matPrice', 0.7)));
}

export function mutUpdatePrices(state: GameState): void {
  for (const res of RESOURCES) {
    const key = `pressure_${res}`;
    state.flags[key] = Math.max(0, (state.flags[key] ?? 0) * ECONOMY.pressureDecay);
    state.prices[res] = computePrice(state, res, state);
    const hist = state.priceHistory[res];
    hist.push(state.prices[res]);
    while (hist.length > 12) hist.shift();
  }
}

// ---------------------------------------------------------------- AI purchasing

/** How useful an item is for a faction over the given stages (average multiplier). */
export function itemUtility(state: GameState, faction: Faction, itemId: ItemId, stages: OperationStage[]): number {
  const op = state.operation;
  const node = nodes(state)[op.nodeId];
  const role: Role = op.attacker === faction ? 'ATTACK' : 'DEFENSE';
  const weather = state.weatherForecast;
  let u = 0;
  for (const st of stages) u += contextMultiplier(itemId, st, node.terrain, weather, role);
  u /= Math.max(1, stages.length);
  const def = CATALOG[itemId];
  // Specials: priority needs
  if (itemId === 'pontoons') {
    const crossing = role === 'ATTACK' && (node.terrain === 'BRIDGE' || node.terrain === 'SWAMP') && stages.includes('CROSSING');
    u = crossing ? 3.2 : 0.3;
  }
  if (itemId === 'winter_gear') u = node.terrain === 'MINES' || state.day >= WINTER_DAY - 4 ? 2.0 : 0.5;
  if (itemId === 'field_medicine') u = 1.1 + (100 - state.factions[faction].troops) / 40;
  if (itemId === 'cipher_wheels') u = 1.6;
  if (itemId === 'smoke_bombs') u = role === 'ATTACK' && stages.some((s) => s === 'APPROACH' || s === 'CROSSING') ? 1.8 : 0.6;
  // power per gold — factions prefer value
  return u * (def.basePower / def.baseSellPrice) * 10;
}

function remainingStages(state: GameState): OperationStage[] {
  const op = state.operation;
  if (op.regroupDays > 0) return op.stages;
  return op.stages.slice(Math.min(op.stageIndex, op.stages.length - 1));
}

function contractNote(faction: Faction, itemId: ItemId, express: boolean, state: GameState): string {
  const node = nodes(state)[state.operation.nodeId];
  const def = CATALOG[itemId];
  if (express) {
    return faction === 'EMPIRE'
      ? L(`Rozkaz z fronty u ${node.name}: ${def.short} do zítřka, jinak budou viset kurýři.`, `Order from the front at ${node.name}: ${def.short} by tomorrow, or couriers will hang.`)
      : L(`Telegraf od ${node.name}: ${def.short} potřebujeme do zítřka. Zaplatíme příplatek.`, `Telegraph from ${node.name}: we need ${def.short} by tomorrow. We'll pay a surcharge.`);
  }
  const notesE = [
    `${L('Pro', 'For')} ${pick(state, [L('3. kyrysnický pluk', 'the 3rd Cuirassiers'), L('Gardu Severní hvězdy', 'the Northern Star Guard'), L('Horské myslivce', 'the Mountain Jägers'), L('Prapor arcivévody', "the Archduke's Battalion")])}.`,
    L(`Zásobování pro operaci u ${node.name}.`, `Supplies for the operation at ${node.name}.`),
    L('Inspektor zbrojnice si šarže převezme osobně.', "The armoury inspector will take over the batches in person."),
  ];
  const notesA = [
    `${L('Pro', 'For')} ${pick(state, [L('Brodské dobrovolníky', 'the Ford Volunteers'), L('Přístavní milici', 'the Harbour Militia'), L('Prapor svobodných horníků', 'the Free Miners Battalion'), L('Lodní pěchotu', 'the Marines')])}.`,
    L(`Rada přístavu schválila nákup pro úsek ${node.name}.`, `The Harbour Council approved a purchase for the ${node.name} sector.`),
    L('Platba z válečné sbírky měšťanů.', "Payment from the citizens' war collection."),
  ];
  return pick(state, faction === 'EMPIRE' ? notesE : notesA);
}

export function openValue(state: GameState, faction: Faction): number {
  return state.contracts
    .filter((c) => c.faction === faction)
    .reduce((s, c) => s + (c.qty - c.delivered) * c.pricePerUnit, 0);
}

/** Creates new faction contracts for the day. Returns created contracts (already pushed to state). */
/** A besieged side's call for help. */
export const PLEA = {
  /** Price per piece against the base price. */
  price: 1.35,
  /** Days before the same side calls again. */
  cooldown: 5,
  /** Filling the whole call: the defenders' morale, war edge and goodwill. */
  morale: 10,
  edge: 0.06,
  trust: 4,
};

export function mutGenerateContracts(state: GameState): Contract[] {
  const created: Contract[] = [];
  if (state.lastStand) return created;
  const op = state.operation;
  for (const f of ['EMPIRE', 'ALLIANCE'] as Faction[]) {
    const fs = state.factions[f];
    if (fs.exposedUntil >= state.day) continue; // they refuse to deal with a traitor
    const stages = remainingStages(state);
    const losing = (op.attacker === f ? op.progress : -op.progress) < -10 || state.nodeOwner.filter((o) => o === f).length < 3;
    // Factions keep a war chest; only the surplus is spent on regular orders (less when desperate).
    const reserve = losing ? ECONOMY.reserveDesperate : ECONOMY.reserve;
    const budget = Math.max(0, (fs.treasury - reserve) * (ECONOMY.contractBudgetShare + (losing ? 0.2 : 0)) - openValue(state, f));
    const desperation = losing ? 1.15 : 1;
    const capitalThreat = Math.abs(op.nodeId - CAPITAL[f]) <= 1 && op.attacker !== f ? 1.2 : 1;
    const priceMod = diff(state).priceMult * (state.rival?.cartel ? 1.08 : 1);

    // Regular contracts
    const regular = state.contracts.filter((c) => c.faction === f && !c.express).length;
    const rich = budget > 2500;
    const wanted = regular < 2 ? 2 - regular : regular < (rich ? 5 : 4) && chance(state, rich ? 0.7 : 0.45) ? 1 : 0;
    let spent = 0;
    for (let k = 0; k < wanted; k++) {
      const scored = knownItems(state).map((id) => ({ id, u: itemUtility(state, f, id, stages) * randRange(state, 0.7, 1.3) }))
        .filter((x) => !state.contracts.some((c) => c.faction === f && c.itemId === x.id))
        .sort((a, b) => b.u - a.u);
      const top = scored.slice(0, 4);
      if (!top.length) break;
      const itemId = pick(state, top).id;
      const def = CATALOG[itemId];
      const gm = gmods(state, f);
      const genMult = gm.price * (STARTING_TECH.includes(itemId) ? 1 : gm.newTech);
      const price = Math.round(def.baseSellPrice * randRange(state, 0.95, 1.18) * desperation * capitalThreat * priceMod * privilegePriceMult(state, f) * genMult * grudgeMult(state, f));
      let qty = randInt(state, 2, def.productionDays >= 3 ? 2 : def.productionDays === 2 ? 4 : rich ? 7 : 5) + (def.productionDays <= 2 ? gm.qty : 0);
      while (qty > 1 && spent + qty * price > budget) qty--;
      if (spent + qty * price > budget) break;
      spent += qty * price;
      const c: Contract = {
        id: state.nextId++,
        faction: f,
        itemId,
        qty,
        delivered: 0,
        pricePerUnit: price,
        issuedDay: state.day,
        // Fair deadline: enough days for every batch at the player's current workshop size, plus slack.
        deadlineDay: state.day + def.productionDays * Math.ceil(qty / WORKSHOP_CAPACITY[state.workshops[def.workshop].level]) + randInt(state, 2, 3) + mod(state, 'deadline'),
        express: false,
        haggled: false,
        accepted: false,
        minQuality: fs.trust < 35 || fs.suspicion > 55 ? 'STANDARD' : undefined,
        note: contractNote(f, itemId, false, state),
      };
      state.contracts.push(c);
      created.push(c);
    }

    // Call for help: a side defending its capital (or the last node before it) begs for arms.
    const threatDist = Math.abs(op.nodeId - CAPITAL[f]);
    const lastPlea = state.flags[`plea_${f}`] ?? -99;
    if (op.attacker !== f && threatDist <= 1 && state.day - lastPlea >= PLEA.cooldown && !state.contracts.some((c) => c.faction === f && c.plea)) {
      const best = knownItems(state)
        .map((id) => ({ id, u: itemUtility(state, f, id, stages) }))
        .sort((a, b) => b.u - a.u)[0];
      if (best) {
        const def = CATALOG[best.id];
        const qty = def.productionDays >= 3 ? 2 : def.productionDays === 2 ? 3 : 4;
        const price = Math.round(def.baseSellPrice * PLEA.price * priceMod * grudgeMult(state, f));
        const city = nodes(state)[CAPITAL[f]].name;
        const c: Contract = {
          id: state.nextId++,
          faction: f,
          itemId: best.id,
          qty,
          delivered: 0,
          pricePerUnit: price,
          issuedDay: state.day,
          deadlineDay: state.day + def.productionDays * Math.ceil(qty / WORKSHOP_CAPACITY[state.workshops[def.workshop].level]) + 2,
          express: false,
          haggled: true,
          accepted: false,
          plea: true,
          note: L(`${city} volá o pomoc: ${def.short} pro obránce hradeb. Kdo je dodá, toho si město zapamatuje.`, `${city} calls for help: ${def.short} for the defenders on the walls. The city will remember whoever brings them.`),
        };
        state.flags[`plea_${f}`] = state.day;
        state.contracts.push(c);
        created.push(c);
      }
    }

    // Express order for the next battle phase (+50 %)
    const willFight = op.regroupDays <= 1;
    const hasExpress = state.contracts.some((c) => c.faction === f && c.express);
    if (willFight && !hasExpress) {
      const st = op.regroupDays > 0 ? op.stages[0] : nextStage(op);
      const known = knownItems(state);
      const fast = known.filter((id) => CATALOG[id].productionDays === 1);
      const candidates = (fast.length ? fast : known)
        .map((id) => ({ id, u: itemUtility(state, f, id, [st]) }))
        .sort((a, b) => b.u - a.u);
      const itemId = candidates[0].id;
      const def = CATALOG[itemId];
      const price = Math.round(def.baseSellPrice * 1.5 * desperation * priceMod * gmods(state, f).price * grudgeMult(state, f));
      const qty = randInt(state, 1, 3);
      // Express orders are paid from the war chest itself — urgency beats prudence.
      if (fs.treasury - ECONOMY.expressReserve - openValue(state, f) - spent >= qty * price) {
        const c: Contract = {
          id: state.nextId++,
          faction: f,
          itemId,
          qty,
          delivered: 0,
          pricePerUnit: price,
          issuedDay: state.day,
          deadlineDay: state.day + 1,
          express: true,
          haggled: false,
          accepted: true,
          note: contractNote(f, itemId, true, state),
        };
        state.contracts.push(c);
        created.push(c);
      }
    }
  }
  return created;
}

/** Stage players should optimise for right now (today's battle). */
export function todaysStage(state: GameState): OperationStage {
  const op = state.operation;
  return op.regroupDays > 0 ? op.stages[0] : currentStage(op);
}

export function factionRole(state: GameState, f: Faction): Role {
  return state.operation.attacker === f ? 'ATTACK' : 'DEFENSE';
}

export { enemyOf, FACTION_INFO };

// ---------------------------------------------------------------- masters

const FIRST_M = ['Hanuš', 'Vojtěch', 'Bořivoj', 'Kryštof', 'Radoslav', 'Ondřej', 'Wendelin', 'Kašpar', 'Jeroným', 'Matouš', 'Zikmund'];
const FIRST_F = ['Matylda', 'Dorota', 'Eliška', 'Jitka', 'Ludmila', 'Marta', 'Agáta', 'Johana', 'Kunhuta'];
/** [masculine, feminine] surname forms. */
const LAST: [string, string][] = [
  ['Kladivo', 'Kladivová'],
  [L('z Brodu', 'of Ironford'), L('z Brodu', 'of Ironford')],
  ['Rezáč', 'Rezáčová'],
  ['Sirný', 'Sirná'],
  ['Tesla', 'Teslová'],
  ['Měděnec', 'Měděncová'],
  ['Uhlíř', 'Uhlířová'],
  ['Vrána', 'Vránová'],
  ['Kovanda', 'Kovandová'],
  ['Pražák', 'Pražáková'],
  ['Holeček', 'Holečková'],
  [L('z Přístavu', 'of the Harbour'), L('z Přístavu', 'of the Harbour')],
  ['Šmíd', 'Šmídová'],
  ['Severka', 'Severková'],
  ['Brousil', 'Brousilová'],
];
const TRAITS: MasterTrait[] = ['STEADY', 'SILENT', 'PRODIGY', 'GREEDY', 'ZEALOT'];
export const TRAIT_INFO: Record<MasterTrait, { name: string; desc: string }> = {
  STEADY: { name: L('Rozvážný', "Prudent"), desc: L('Ztráty loajality o polovinu menší.', "Loyalty losses halved.") },
  SILENT: { name: L('Mlčenlivý', "Discreet"), desc: L('Sabotáže z jeho dílny se odhalují o třetinu hůř; podstrčené důkazy méně často selžou.', "Sabotage from their workshop is a third harder to detect; planted evidence fails less often.") },
  PRODIGY: { name: L('Zázračné ruce', "Miracle Hands"), desc: L('+15 % šance na zkrácení výroby navíc.', "+15 % extra chance to shorten production.") },
  GREEDY: { name: L('Hamižný', "Greedy"), desc: L('Vyšší mzda, ale za prémie dá víc loajality.', "Higher wage, but gives more loyalty for bonuses.") },
  ZEALOT: { name: L('Zapálený', "Zealous"), desc: L('Morální tření dvojnásobné — v obou směrech.', "Moral friction doubled — both ways.") },
};

const BIOS: Record<WorkshopId, string[]> = {
  FORGE: [L('Vyučil se u císařských zbrojířů, pak utekl před dluhy.', "Trained with the imperial armourers, then fled from debts."), L('Kalí ocel v moči černého kozla. Prý.', "Tempers steel in a black goat's urine. Supposedly."), L('Bývalá kovářka loďních řetězů z přístavu.', "Former blacksmith of ship chains from the harbour.")],
  CARPENTRY: [L('Stavěl katedrální lešení, dokud nespadl z věže.', "Built cathedral scaffolding until falling off a tower."), L('Zná každé vlákno jasanu podle zvuku.', "Knows every fibre of ash by its sound."), L('Bývalý mistr obléhacích strojů, propuštěn za pití.', "Former master of siege engines, dismissed for drinking.")],
  ALCHEMY: [L('Má spálené obočí a sbírku zakázaných knih.', "Has singed eyebrows and a collection of forbidden books."), L('Studovala v klášteře lékařství, pak síru.', "Studied medicine in a convent, then sulfur."), L('Tvrdí, že slyší, kdy směs „chce“ vybuchnout.', "Claims to hear when a mixture \"wants\" to explode.")],
  LOGISTICS: [L('Bývalý quartýrmistr, který ví, kde se ztrácí zásoby.', "Former quartermaster who knows where supplies go missing."), L('Zámečnice, která otevřela trezor biskupa.', "A locksmith who opened the bishop's vault."), L('Sedlář ze stepi s talentem na šifry.', "A saddler from the steppe with a talent for ciphers.")],
};

export function generateMaster(host: RngHost & { nextId: number; masters?: Master[]; masterPool?: Master[] }, specialty?: WorkshopId): Master {
  const taken = new Set([...(host.masters ?? []), ...(host.masterPool ?? [])].map((m) => m.name));
  let female = false;
  let name = '';
  for (let i = 0; i < 12; i++) {
    female = randRange(host, 0, 1) < 0.45;
    const last = pick(host, LAST);
    name = `${pick(host, female ? FIRST_F : FIRST_M)} ${female ? last[1] : last[0]}`;
    if (!taken.has(name) && !name.startsWith('Hanuš')) break;
  }
  const ws: WorkshopId = specialty ?? pick(host, ['FORGE', 'CARPENTRY', 'ALCHEMY', 'LOGISTICS'] as WorkshopId[]);
  const trait = pick(host, TRAITS);
  const sympRoll = randRange(host, 0, 1);
  const sympathy = sympRoll < 0.35 ? 'EMPIRE' : sympRoll < 0.7 ? 'ALLIANCE' : 'NEUTRAL';
  const wage = randInt(host, 40, 90) + (trait === 'GREEDY' ? 12 : 0);
  return {
    id: `m${host.nextId++}`,
    name,
    female,
    specialty: ws,
    speedBonus: Math.round((0.2 + (wage - 40) / 250 + (trait === 'PRODIGY' ? 0.15 : 0)) * 100) / 100,
    dailyWage: wage,
    loyalty: randInt(host, 50, 80),
    sympathy,
    trait,
    bio: pick(host, BIOS[ws]),
  };
}

export const SYMPATHY_NAME: Record<Faction | 'NEUTRAL', string> = {
  EMPIRE: L('Impérium', "Empire"),
  ALLIANCE: L('Aliance', 'Alliance'),
  NEUTRAL: L('Neutrální', "Neutral"),
};

export function enemyName(f: Faction): string {
  return FACTION_INFO[enemyOf(f)].short;
}
