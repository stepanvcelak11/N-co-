// Intelligence market, suspicion manipulation, master loyalty friction, exposure & last stand.
import { CATALOG, QUALITY_INFO, contextMultiplier, lotName } from './catalog';
import { FACTION_INFO, NODES, enemyOf } from './campaign';
import { chance, pick, randInt, type RngHost } from './rng';
import type { Faction, GameState, IntelShard, ItemId, Master, ProductionOrder, Sabotage } from './types';

export const ESPIONAGE = {
  forgerBaseCost: 500,
  forgerCostStep: 150,
  forgerReduction: 20,
  plantCost: 380,
  plantReduction: 30,
  plantBackfire: 0.25,
  intelSuspicionLeak: 0.3,
  intelLeakAmount: 12,
  exposureDays: 6,
  exposureTrustLoss: 35,
  loyaltyFlee: 15,
  fleeSuspicion: 30,
};

const INTEL_TEMPLATES: Partial<Record<ItemId, string[]>> = {
  pontoons: ['{F} stahuje pontony a ženisty k {N}. Chystá se přechod.', 'Vozy {F} s plováky míří k {N} pod plachtami.'],
  trebuchet: ['{F} soustředí obléhací techniku u {N}.', 'Tesaři {F} vztyčují v lese u {N} rámy praků.'],
  siege_ram: ['{F} kuje beranidla — útok na bránu u {N} je otázkou dní.', 'Spatřeny okované trámy v táboře {F} u {N}.'],
  heavy_plate: ['{F} zbrojí těžkou pěchotu pro průlom u {N}.', 'Kyrysníci {F} se přesouvají k {N}.'],
  cipher_wheels: ['{F} mění šifrovací klíče. Staré dopisy lze číst ještě dva dny.', 'Kurýři {F} u {N} nosí nové mosazné válce.'],
};

export function mutCreateIntel(state: GameState, about: Faction, itemId: ItemId): IntelShard | null {
  const tpl = INTEL_TEMPLATES[itemId];
  if (!tpl) return null;
  if (state.intel.filter((i) => i.about === about).length >= 3) return null;
  const node = NODES[state.operation.nodeId];
  const text = pick(state, tpl).replace('{F}', FACTION_INFO[about].short).replace('{N}', node.name);
  const value = Math.round(randInt(state, 350, 800) / 10) * 10;
  const shard: IntelShard = { id: state.nextId++, about, text, value, expiresDay: state.day + 4, itemId };
  state.intel.push(shard);
  return shard;
}

export function forgerCost(state: GameState): number {
  return ESPIONAGE.forgerBaseCost + (state.flags.forgerUses ?? 0) * ESPIONAGE.forgerCostStep;
}

/** Sell intel to the enemy of the faction it is about. Mutates. */
export function mutSellIntel(state: GameState, shardId: number): string {
  const shard = state.intel.find((i) => i.id === shardId);
  if (!shard) throw new Error('Zpravodajský střípek neexistuje.');
  const buyer = enemyOf(shard.about);
  const bfs = state.factions[buyer];
  if (bfs.exposedUntil >= state.day) throw new Error(`${FACTION_INFO[buyer].envoy} s vámi nemluví.`);
  const paid = Math.max(0, Math.min(shard.value, Math.max(0, bfs.treasury)));
  if (paid <= 0) throw new Error('Pokladna kupce je prázdná.');
  bfs.treasury -= paid;
  state.gold += paid;
  state.todayLedger.income += paid;
  state.todayLedger.items.push({ label: `Zpravodajství → ${FACTION_INFO[buyer].short}`, amount: paid });
  bfs.intelBonusDays = Math.max(bfs.intelBonusDays, 1);
  bfs.trust = Math.min(100, bfs.trust + 3);
  state.intel = state.intel.filter((i) => i.id !== shardId);
  state.stats.intelSold += 1;
  let msg = `Prodáno za ${paid} zl. ${FACTION_INFO[buyer].short} získá +15 % v příští fázi bitvy.`;
  if (chance(state, ESPIONAGE.intelSuspicionLeak)) {
    const v = state.factions[shard.about];
    v.suspicion = Math.min(100, v.suspicion + ESPIONAGE.intelLeakAmount);
    msg += ` Únik! ${FACTION_INFO[shard.about].envoy} tuší, odkud vítr vane (+${ESPIONAGE.intelLeakAmount} podezření).`;
  }
  return msg;
}

export function mutHireForger(state: GameState, f: Faction): string {
  const cost = forgerCost(state);
  if (state.gold < cost) throw new Error(`Padělatel chce ${cost} zl.`);
  state.gold -= cost;
  state.todayLedger.expenses += cost;
  state.todayLedger.items.push({ label: 'Padělatel účetních knih', amount: -cost });
  state.flags.forgerUses = (state.flags.forgerUses ?? 0) + 1;
  const fs = state.factions[f];
  fs.suspicion = Math.max(0, fs.suspicion - ESPIONAGE.forgerReduction);
  return `Účetní knihy pro ${FACTION_INFO[f].short} přepsány (−${ESPIONAGE.forgerReduction} podezření). Padělatel příště zdraží.`;
}

export function mutPlantEvidence(state: GameState, f: Faction): string {
  if (state.gold < ESPIONAGE.plantCost) throw new Error(`Potřebujete ${ESPIONAGE.plantCost} zl.`);
  state.gold -= ESPIONAGE.plantCost;
  state.todayLedger.expenses += ESPIONAGE.plantCost;
  state.todayLedger.items.push({ label: 'Podstrčené důkazy', amount: -ESPIONAGE.plantCost });
  const fs = state.factions[f];
  const silent = state.masters.some((m) => m.trait === 'SILENT');
  const backfire = ESPIONAGE.plantBackfire * (silent ? 0.6 : 1);
  if (chance(state, backfire)) {
    fs.suspicion = Math.min(100, fs.suspicion + 15);
    fs.trust = Math.max(0, fs.trust - 10);
    return `Kurýr s důkazy byl chycen! ${FACTION_INFO[f].envoy} zuří (+15 podezření, −10 důvěry).`;
  }
  fs.suspicion = Math.max(0, fs.suspicion - ESPIONAGE.plantReduction);
  fs.morale = Math.max(5, fs.morale - 4);
  const officer = pick(state, ['plukovník Drast', 'kvartýrmistr Hollen', 'major von Eyck', 'kapitán Morra', 'intendant Vlk']);
  return `Důkazy nalezeny ve stanu: ${officer} byl oběšen za sabotáž. Podezření −${ESPIONAGE.plantReduction}, morálka armády −4.`;
}

/** Loyalty friction when ordering sabotage. Returns a message (maybe empty). */
export function mutMasterFriction(_state: GameState, master: Master | undefined, order: ProductionOrder): string {
  if (!master || order.sabotage === 'NONE' || !order.intendedFor) return '';
  let delta = 0;
  if (master.sympathy === order.intendedFor) delta = -20;
  else if (master.sympathy === 'NEUTRAL') delta = -5;
  else delta = 3;
  if (master.trait === 'STEADY' && delta < 0) delta = Math.round(delta / 2);
  if (master.trait === 'ZEALOT') delta *= 2;
  master.loyalty = Math.max(0, Math.min(100, master.loyalty + delta));
  if (delta <= -20) return `${master.name} mlčky kuje vadnou ocel pro „své“ lidi. Loajalita ${delta}.`;
  if (delta < 0) return `${master.name} se mračí nad vadnou zakázkou (loajalita ${delta}).`;
  return `${master.name} se ušklíbne — sabotáž proti nepříteli dělá rád (loajalita +${delta}).`;
}

/** Masters with loyalty under threshold desert and tell their faction. */
export function mutCheckDesertion(state: GameState): string[] {
  const out: string[] = [];
  for (const m of [...state.masters]) {
    if (m.loyalty >= ESPIONAGE.loyaltyFlee) continue;
    state.masters = state.masters.filter((x) => x.id !== m.id);
    for (const w of Object.values(state.workshops)) if (w.masterId === m.id) w.masterId = null;
    const target: Faction = m.sympathy === 'NEUTRAL' ? pick(state, ['EMPIRE', 'ALLIANCE'] as Faction[]) : m.sympathy;
    const fs = state.factions[target];
    fs.suspicion = Math.min(100, fs.suspicion + ESPIONAGE.fleeSuspicion);
    out.push(`${m.name} ${m.female ? 'uprchla' : 'uprchl'} v noci k ${FACTION_INFO[target].short} — i s náčrty vašich vadných šarží (+${ESPIONAGE.fleeSuspicion} podezření).`);
  }
  return out;
}

export function sabotageLabel(s: Sabotage): string {
  return s === 'NONE' ? '' : s === 'BRITTLE_ALLOY' ? 'křehká ocel' : s === 'OFF_BALANCE' ? 'špatné těžiště' : 'konstrukční slabina';
}

// ---------------------------------------------------------------- exposure & last stand

/** Returns messages; sets lastStand when both factions expose the player at once. */
export function mutCheckExposure(state: GameState): string[] {
  const out: string[] = [];
  for (const f of ['EMPIRE', 'ALLIANCE'] as Faction[]) {
    const fs = state.factions[f];
    if (fs.suspicion >= 100 && fs.exposedUntil < state.day) {
      fs.exposedUntil = state.day + ESPIONAGE.exposureDays;
      fs.trust = Math.max(0, fs.trust - ESPIONAGE.exposureTrustLoss);
      fs.suspicion = 70;
      state.contracts = state.contracts.filter((c) => c.faction !== f);
      out.push(
        `${FACTION_INFO[f].envoy} vás veřejně ${f === 'ALLIANCE' ? 'obvinila' : 'obvinil'} ze zrady! ${FACTION_INFO[f].short} ruší zakázky na ${ESPIONAGE.exposureDays} dní (−${ESPIONAGE.exposureTrustLoss} důvěry).`,
      );
    }
  }
  const bothExposed = state.factions.EMPIRE.exposedUntil >= state.day && state.factions.ALLIANCE.exposedUntil >= state.day;
  if (bothExposed && !state.lastStand && !state.ending) {
    state.lastStand = { day: 1, wallHp: 100, log: ['Obě armády vyslaly trestné oddíly. Železný Brod zavírá brány před vaší manufakturou.'] };
    out.push('POSLEDNÍ VZDOR: Obě frakce odhalily vaši dvojí hru. Přežijte 3 dny obléhání dílny ze zásob ve skladu!');
  }
  return out;
}

export const LAST_STAND = {
  assaultBase: 150,
  assaultPerDay: 70,
  guardPower: 32,
  masterPower: 22,
  wallDamage: 0.55,
  consumption: 0.4,
};

/** Resolves one day of the siege of the player's own workshop. Mutates. */
export function mutResolveLastStand(state: GameState, host: RngHost = state): { fallen: boolean; survived: boolean; lines: string[] } {
  const ls = state.lastStand!;
  const lines: string[] = [];
  let assault = LAST_STAND.assaultBase + LAST_STAND.assaultPerDay * ls.day;
  let defense = state.guards * LAST_STAND.guardPower;
  defense += state.masters.filter((m) => m.loyalty >= 50).length * LAST_STAND.masterPower;
  for (const lot of state.stock) {
    const ctx = contextMultiplier(lot.itemId, 'LAST_STAND', 'FORTRESS', state.weather, 'DEFENSE');
    let mult = QUALITY_INFO[lot.quality].powerMult;
    if (lot.sabotage === 'BRITTLE_ALLOY' && chance(host, 0.45)) {
      lines.push(`Vlastní past: ${lotName(lot.itemId, lot.quality)} z šarže #${lot.id} se rozpadla ve vašich rukou.`);
      mult = 0;
    }
    if (lot.sabotage === 'OFF_BALANCE') mult *= 0.75;
    if (lot.sabotage === 'BACKDOOR_FLAW') {
      assault *= 1.1;
      lines.push(`Útočníci znají slabinu šarže #${lot.id} — sami jste ji tam vložili.`);
    }
    defense += CATALOG[lot.itemId].basePower * Math.max(1, ctx) * mult * lot.qty * 0.85;
  }
  const dmg = Math.max(0, assault - defense) * LAST_STAND.wallDamage;
  ls.wallHp = Math.max(0, ls.wallHp - dmg);
  lines.unshift(`Den ${ls.day}/3: útok síly ${Math.round(assault)} proti obraně ${Math.round(defense)}. Hradby dílny: ${Math.round(ls.wallHp)} %.`);
  // stock consumption
  for (const lot of state.stock) lot.qty = Math.floor(lot.qty * (1 - LAST_STAND.consumption));
  state.stock = state.stock.filter((l) => l.qty > 0);
  ls.log.push(...lines);
  if (ls.wallHp <= 0) return { fallen: true, survived: false, lines };
  ls.day += 1;
  if (ls.day > 3) return { fallen: false, survived: true, lines };
  return { fallen: false, survived: false, lines };
}
