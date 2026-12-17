// Variety: every war is different. At the start a war gets its own map (the middle
// provinces are shuffled and their income varies), a commander with a character
// for each side, a secret commission for the player, one hidden turn of events
// in the middle of the war, a character of the market and of the drafting room,
// and optionally a starting package the player picked.
import { CATALOG, RESOURCE_INFO } from './catalog';
import { FACTION_INFO, NODES, enemyOf, nodes } from './campaign';
import { GENERAL_TRAITS } from './mods';
import { chance, pick, randInt, randRange, type RngHost } from './rng';
import { RESOURCES } from './types';
import type { Faction, GameState, General, GeneralTrait, ItemId, MapLayout, Resource, SecretGoal, SecretGoalId, StartPackId, TwistId } from './types';
import { L } from '../i18n';

// ---------------------------------------------------------------- map

/** Capitals stay at the ends and the bridge (Ironford) in the middle; the rest is shuffled. */
export function rollLayout(h: RngHost): MapLayout {
  const middle = [1, 2, 4, 5];
  for (let i = middle.length - 1; i > 0; i--) {
    const j = randInt(h, 0, i);
    [middle[i], middle[j]] = [middle[j], middle[i]];
  }
  const order = [0, middle[0], middle[1], 3, middle[2], middle[3], 6];
  const income = order.map((t, pos) => (pos === 0 || pos === 6 ? NODES[t].income : Math.max(30, Math.round((NODES[t].income * randRange(h, 0.75, 1.3)) / 10) * 10)));
  return { order, income };
}

// ---------------------------------------------------------------- commanders

const GEN_NAMES: Record<Faction, string[]> = {
  EMPIRE: [L('maršál Ostrov', 'Marshal Ostrov'), L('generál Krahulec', 'General Krahulec'), L('hrabě Vlčinec', 'Count Vlčinec'), L('generálka Morana', 'General Morana'), L('plukovník Železník', 'Colonel Železník'), L('vévoda Hradec', 'Duke Hradec')],
  ALLIANCE: [L('kapitánka Mirena', 'Captain Mirena'), L('velitel Brod', 'Commander Brod'), L('admirál Kestrel', 'Admiral Kestrel'), L('setník Havran', 'Captain Havran'), L('generálka Vesna', 'General Vesna'), L('rytíř Lomnický', 'Sir Lomnický')],
};
const TRAITS = Object.keys(GENERAL_TRAITS) as GeneralTrait[];

function rollGeneral(h: RngHost, f: Faction, day: number, not?: General): General {
  const names = GEN_NAMES[f].filter((n) => n !== not?.name);
  const traits = TRAITS.filter((t) => t !== not?.trait);
  return { name: pick(h, names), trait: pick(h, traits), since: day };
}

export function generalLine(g: General, f: Faction): string {
  const t = GENERAL_TRAITS[g.trait];
  return L(`${FACTION_INFO[f].short}: velí ${g.name} — ${t.name}. ${t.desc}`, `${FACTION_INFO[f].short}: ${g.name} in command, ${t.name}. ${t.desc}`);
}

/** After a lost battle a side may sack its commander. Returns a chronicle line. */
export function mutMaybeReplaceGeneral(s: GameState, f: Faction, p: number): string | null {
  const g = s.generals?.[f];
  if (!g || s.day - g.since < 4 || !chance(s, p)) return null;
  const n = rollGeneral(s, f, s.day, g);
  // The two sides are never led by the same kind of commander.
  const other = s.generals![enemyOf(f)];
  if (n.trait === other.trait) n.trait = pick(s, TRAITS.filter((t) => t !== other.trait && t !== g.trait));
  s.generals![f] = n;
  const t = GENERAL_TRAITS[n.trait];
  return L(
    `${FACTION_INFO[f].name} po porážce odvolává ${g.name}. Nově velí ${n.name} — ${t.name}: ${t.desc}`,
    `After the defeat the ${FACTION_INFO[f].name} dismisses ${g.name}. Now ${n.name} commands, ${t.name}: ${t.desc}`,
  );
}

// ---------------------------------------------------------------- secret commission

export const SECRET_INFO: Record<SecretGoalId, { icon: string; title: string; text: (g: SecretGoal) => string }> = {
  FORTUNE: { icon: '💰', title: L('Truhla pro dědice', 'A chest for the heirs'), text: (g) => L(`Na konci války mějte v pokladně aspoň ${g.target.toLocaleString('cs-CZ')} zl.`, `End the war with at least ${g.target.toLocaleString('en-US')} g in the treasury.`) },
  KINGMAKER: { icon: '👑', title: L('Tajný mecenáš', 'A secret patron'), text: (g) => L(`${FACTION_INFO[g.faction ?? 'EMPIRE'].short} musí na konci držet aspoň ${g.target} ze 7 uzlů (bez pádu hlavního města).`, `${FACTION_INFO[g.faction ?? 'EMPIRE'].short} must hold at least ${g.target} of 7 nodes at the end (no capital may fall).`) },
  BRIDGE_PEACE: { icon: '⚖', title: L('Most mezi světy', 'A bridge between worlds'), text: () => L('Na konci války ať se bojuje u Kamenného mostu a každá strana drží 3 uzly.', 'At the end of the war the fighting must be at the Stone Bridge, with each side holding 3 nodes.') },
  SMUGGLER: { icon: '🌑', title: L('Přítel pašeráků', 'Friend of smugglers'), text: (g) => L(`Prodejte na černém trhu aspoň ${g.target}×.`, `Sell on the black market at least ${g.target} times.`) },
  SPYMASTER: { icon: '🕯', title: L('Pán šeptandy', 'Master of whispers'), text: (g) => L(`Prodejte aspoň ${g.target} zpravodajských střípků.`, `Sell at least ${g.target} intelligence fragments.`) },
  HONEST: { icon: '✓', title: L('Čestný cech', 'An honest guild'), text: (g) => L(`Dodejte aspoň ${g.target} šarží a ani jednu nesabotujte.`, `Deliver at least ${g.target} batches and sabotage none.`) },
  GUILD: { icon: '👷', title: L('Plná dílna', 'A full house'), text: () => L('Na konci války ať máte mistra v každé ze 4 dílen.', 'End the war with a master in each of the 4 workshops.') },
  LANDLORD: { icon: '🏭', title: L('Pán zdrojů', 'Lord of the sources'), text: (g) => L(`Vybudujte vlastní zdroje surovin, dohromady aspoň ${g.target} úrovně.`, `Build your own material sites, at least ${g.target} levels in total.`) },
};

function rollSecret(h: RngHost, startGold: number): SecretGoal {
  const id = pick(h, Object.keys(SECRET_INFO) as SecretGoalId[]);
  switch (id) {
    case 'FORTUNE':
      return { id, target: Math.round((startGold * 3.2) / 500) * 500 };
    case 'KINGMAKER':
      return { id, target: 5, faction: chance(h, 0.5) ? 'EMPIRE' : 'ALLIANCE' };
    case 'SMUGGLER':
      return { id, target: 4 };
    case 'SPYMASTER':
      return { id, target: 5 };
    case 'HONEST':
      return { id, target: 22 };
    case 'LANDLORD':
      return { id, target: 4 };
    default:
      return { id, target: 1 };
  }
}

/** Progress of the commission: current value against its target. */
export function secretProgress(s: GameState): { v: number; target: number; ok: boolean } | null {
  const g = s.secretGoal;
  if (!g) return null;
  const own = (f: Faction) => s.nodeOwner.filter((o) => o === f).length;
  switch (g.id) {
    case 'FORTUNE':
      return { v: Math.round(s.gold), target: g.target, ok: s.gold >= g.target };
    case 'KINGMAKER': {
      const v = own(g.faction ?? 'EMPIRE');
      return { v, target: g.target, ok: v >= g.target };
    }
    case 'BRIDGE_PEACE': {
      const ok = nodes(s)[s.operation.nodeId].terrain === 'BRIDGE' && own('EMPIRE') === 3 && own('ALLIANCE') === 3;
      return { v: ok ? 1 : 0, target: 1, ok };
    }
    case 'SMUGGLER':
      return { v: s.stats.blackMarketSales, target: g.target, ok: s.stats.blackMarketSales >= g.target };
    case 'SPYMASTER':
      return { v: s.stats.intelSold, target: g.target, ok: s.stats.intelSold >= g.target };
    case 'HONEST': {
      const clean = s.stats.sabotagedDelivered === 0;
      return { v: clean ? s.stats.batchesDelivered : 0, target: g.target, ok: clean && s.stats.batchesDelivered >= g.target };
    }
    case 'GUILD':
      return { v: s.masters.length, target: 4, ok: s.masters.length >= 4 };
    case 'LANDLORD': {
      const v = RESOURCES.reduce((a, r) => a + (s.sites?.[r] ?? 0), 0);
      return { v, target: g.target, ok: v >= g.target };
    }
  }
}

export const SECRET_REWARD = 1500;

/** At a surviving end of the war: pays the commission if it is met. Returns a chronicle line. */
export function mutSettleSecret(s: GameState): string | null {
  const g = s.secretGoal;
  if (!g || g.done !== undefined) return null;
  const p = secretProgress(s);
  g.done = !!p?.ok;
  if (!g.done) return L(`Tajná zakázka „${SECRET_INFO[g.id].title}“ zůstala nesplněná.`, `The secret commission "${SECRET_INFO[g.id].title}" was not fulfilled.`);
  s.gold += SECRET_REWARD;
  return L(`Tajná zakázka „${SECRET_INFO[g.id].title}“ splněna! Odměna ${SECRET_REWARD} zl.`, `Secret commission "${SECRET_INFO[g.id].title}" fulfilled! Reward ${SECRET_REWARD} g.`);
}

// ---------------------------------------------------------------- the turn of the war

export const TWIST_INFO: Record<TwistId, { icon: string; title: string }> = {
  PLAGUE: { icon: '☠', title: L('Mor v táboře', 'Plague in the camp') },
  MERCENARIES: { icon: '⚔', title: L('Žoldnéřská kompanie', 'A mercenary company') },
  BLOCKADE: { icon: '⛵', title: L('Blokáda přístavu', 'Blockade of the harbour') },
  TRUCE: { icon: '🕊', title: L('Příměří', 'Truce') },
  NEW_VEIN: { icon: '⛏', title: L('Nová žíla', 'A new vein') },
  FLOOD: { icon: '🌧', title: L('Povodeň na Rudé řece', 'The Red River floods') },
};

/** What the twist does, for the UI (while it lasts). */
export function twistText(s: GameState): string {
  const t = s.twist;
  if (!t) return '';
  const f = t.faction ? FACTION_INFO[t.faction].short : '';
  const left = Math.max(0, t.until - s.day + 1);
  switch (t.id) {
    case 'PLAGUE':
      return L(`${f}: mor ubírá každý den vojsko. Ještě ${left} d.`, `${f}: plague drains troops every day. ${left} more days.`);
    case 'MERCENARIES':
      return L(`${f} najalo žoldnéře: víc vojska, prázdnější pokladna.`, `${f} hired mercenaries: more troops, an emptier war chest.`);
    case 'BLOCKADE':
      return L(`${f} má poloviční příjem, síra a kůže jsou o 30 % dražší. Ještě ${left} d.`, `${f} has half its income, sulfur and leather cost 30 % more. ${left} more days.`);
    case 'TRUCE':
      return L(`Zbraně mlčí. Boje začnou znovu za ${left} d.`, `The guns are silent. Fighting resumes in ${left} days.`);
    case 'NEW_VEIN':
      return L(`${RESOURCE_INFO[t.res ?? 'iron'].name} je o 35 % levnější. Ještě ${left} d.`, `${RESOURCE_INFO[t.res ?? 'iron'].name} is 35 % cheaper. ${left} more days.`);
    case 'FLOOD':
      return L(`Dřevo je o 35 % dražší, u mostu a v bažinách se nebojuje. Ještě ${left} d.`, `Wood costs 35 % more and nobody fights at the bridge or in the marshes. ${left} more days.`);
  }
}

function planTwist(h: RngHost, maxDays: number): GameState['twist'] {
  const id = pick(h, Object.keys(TWIST_INFO) as TwistId[]);
  const day = randInt(h, Math.round(maxDays * 0.3), Math.round(maxDays * 0.6));
  return { id, day, until: day };
}

const strength = (s: GameState, f: Faction) => s.factions[f].troops * s.factions[f].morale * (1 + (s.factions[f].edge ?? 0));

/** Morning step: starts, runs and ends the twist. Returns chronicle lines (tone warn). */
export function mutTwistDay(s: GameState): string[] {
  const t = s.twist;
  if (!t || t.over) return [];
  const out: string[] = [];
  if (!t.active && s.day >= t.day) {
    t.active = true;
    const weaker: Faction = strength(s, 'EMPIRE') <= strength(s, 'ALLIANCE') ? 'EMPIRE' : 'ALLIANCE';
    const stronger = enemyOf(weaker);
    switch (t.id) {
      case 'PLAGUE': {
        t.faction = stronger;
        t.until = s.day + 5;
        const fs = s.factions[stronger];
        fs.troops = Math.max(30, fs.troops - 12);
        fs.morale = Math.max(10, fs.morale - 8);
        break;
      }
      case 'MERCENARIES': {
        t.faction = weaker;
        t.until = s.day;
        const fs = s.factions[weaker];
        fs.troops = Math.min(140, fs.troops + 18);
        fs.treasury = Math.max(0, fs.treasury - 3000);
        break;
      }
      case 'BLOCKADE':
        t.faction = 'ALLIANCE';
        t.until = s.day + 6;
        break;
      case 'TRUCE':
        t.until = s.day + 3;
        s.operation.regroupDays = Math.max(s.operation.regroupDays, 4);
        for (const f of ['EMPIRE', 'ALLIANCE'] as Faction[]) s.factions[f].morale = Math.min(100, s.factions[f].morale + 6);
        break;
      case 'NEW_VEIN':
        t.res = pick(s, ['iron', 'coal', 'sulfur'] as Resource[]);
        t.until = s.day + 9;
        break;
      case 'FLOOD': {
        t.until = s.day + 5;
        const tr = nodes(s)[s.operation.nodeId].terrain;
        if (tr === 'BRIDGE' || tr === 'SWAMP') s.operation.regroupDays = Math.max(s.operation.regroupDays, 3);
        break;
      }
    }
    out.push(L(`ZVRAT VÁLKY — ${TWIST_INFO[t.id].title}! ${twistText(s)}`, `TURN OF THE WAR: ${TWIST_INFO[t.id].title}! ${twistText(s)}`));
    return out;
  }
  if (t.active) {
    if (t.id === 'PLAGUE' && t.faction) s.factions[t.faction].troops = Math.max(30, s.factions[t.faction].troops - 1.5);
    if (s.day > t.until) {
      t.active = false;
      t.over = true;
      if (t.id !== 'MERCENARIES') out.push(L(`Konec zvratu: ${TWIST_INFO[t.id].title}.`, `The turn is over: ${TWIST_INFO[t.id].title}.`));
    }
  }
  return out;
}

// ---------------------------------------------------------------- starting packages

export interface StartPackInfo {
  icon: string;
  name: string;
  /** One line of flavour: where the start comes from. */
  story: string;
  pros: string[];
  cons: string[];
  color: string;
}

export const START_PACKS: Record<StartPackId, StartPackInfo> = {
  ALCHEMY_HEIR: {
    icon: '⚗',
    color: '#c08cff',
    name: L('Alchymistovo dědictví', "The alchemist's legacy"),
    story: L('Strýc vám odkázal laboratoř i zápisky.', 'Your uncle left you his laboratory and notes.'),
    pros: [L('Polní masti umíte hned', 'You know field salves from day one'), L('Alchymie otevřená od začátku', 'Alchemy open from the start')],
    cons: [L('−600 zl. za vybavení', '−600 g for the equipment')],
  },
  BANK_LOAN: {
    icon: '🏦',
    color: '#ffcc4d',
    name: L('Úvěr od Vorlů', 'A loan from the Vorels'),
    story: L('Bankéř Vorel věří vaší rodině. Zatím.', 'Banker Vorel trusts your family. For now.'),
    pros: [L('+3 000 zl. hned', '+3,000 g right away')],
    cons: [L('14. den splatíte 3 900 zl.', 'You repay 3,900 g on day 14')],
  },
  MINE_SHARE: {
    icon: '⛏',
    color: '#9fb4c8',
    name: L('Podíl v dolech', 'A share in the mines'),
    story: L('Vlastní štola v Železných dolech.', 'Your own gallery in the Iron Mines.'),
    pros: [L('+2 železa denně zdarma', '+2 iron a day for free')],
    cons: [L('Impérium vám věří o 10 méně', 'The Empire trusts you 10 less')],
  },
  FAMILY_TIES: {
    icon: '🤝',
    color: '#34b98b',
    name: L('Rodinné styky', 'Family ties'),
    story: L('Sestřenice u dvora, bratranec v radě.', 'A cousin at court, another on the council.'),
    pros: [L('Obě strany vám věří o 12 víc', 'Both sides trust you 12 more')],
    cons: [L('−800 zl. na dary', '−800 g in gifts')],
  },
  SMUGGLER_TIES: {
    icon: '🌑',
    color: '#8f7bd8',
    name: L('Známí z bažin', 'Friends in the marshes'),
    story: L('Pašeráci vám dluží laskavost.', 'The smugglers owe you a favour.'),
    pros: [L('+10 každé suroviny', '+10 of every material')],
    cons: [L('Obě strany vás podezírají (+8)', 'Both sides suspect you (+8)')],
  },
  OLD_STOCK: {
    icon: '📦',
    color: '#e8b04a',
    name: L('Plný sklad po otci', "Father's full warehouse"),
    story: L('Otec kul do zásoby, než zemřel.', 'Your father forged ahead before he died.'),
    pros: [L('6 halapartien a 6 čepelí hotových', '6 halberds and 6 blades ready')],
    cons: [L('−500 zl. dluh za skladné', '−500 g owed for storage')],
  },
  GUILD_APPRENTICE: {
    icon: '👷',
    color: '#d98a4e',
    name: L('Druhý mistr', 'A second master'),
    story: L('Cech vám přidělil tesaře na zkoušku.', 'The guild lends you a carpenter on trial.'),
    pros: [L('Mistr tesař od prvního dne', 'A master carpenter from day one'), L('Je vám věrný', 'He is loyal to you')],
    cons: [L('Mzda navíc každý den', 'An extra wage every day'), L('−300 zl. zápisné', '−300 g guild fee')],
  },
  WAR_BONDS: {
    icon: '📜',
    color: '#6fa8d6',
    name: L('Zděděné dluhopisy', 'Inherited bonds'),
    story: L('Babička věřila oběma korunám.', 'Grandmother believed in both crowns.'),
    pros: [L('Dluhopisy 1 000 zl. od každé strany', '1,000 g of bonds from each side'), L('Nesou úrok', 'They pay interest')],
    cons: [L('−1 600 zl. v hotovosti', '−1,600 g in cash'), L('Poražený nemusí splatit', 'The loser may not repay')],
  },
  MILITIA: {
    icon: '🛡',
    color: '#b9a882',
    name: L('Bratři z milice', 'Brothers of the militia'),
    story: L('Tři vysloužilci hlídají vaši bránu.', 'Three veterans guard your gate.'),
    pros: [L('3 strážní od prvního dne', '3 guards from day one'), L('Méně krádeží a přepadení', 'Fewer thefts and raids')],
    cons: [L('Jejich mzda každý den', 'Their wages every day')],
  },
  ALLIANCE_FRIEND: {
    icon: '⚓',
    color: '#2fa37c',
    name: L('Přítel přístavu', 'Friend of the harbour'),
    story: L('Kdysi jste zachránili admirálovu loď.', "You once saved the admiral's ship."),
    pros: [L('Aliance vám věří o 20 víc', 'The Alliance trusts you 20 more')],
    cons: [L('Impérium vás sleduje (+6 podezření)', 'The Empire watches you (+6 suspicion)')],
  },
};

/** All packages in display order. */
export const PACK_IDS = Object.keys(START_PACKS) as StartPackId[];

function mutApplyPack(s: GameState, id: StartPackId) {
  s.startPack = id;
  const lot = (itemId: ItemId, qty: number) => s.stock.push({ id: s.nextId++, itemId, quality: 'STANDARD', sabotage: 'NONE', qty, createdDay: 0 });
  const both = ['EMPIRE', 'ALLIANCE'] as Faction[];
  switch (id) {
    case 'ALCHEMY_HEIR':
      s.gold -= 600;
      if (s.tech && !s.tech.known.includes('field_medicine')) s.tech.known.push('field_medicine');
      break;
    case 'BANK_LOAN':
      s.gold += 3000;
      s.flags.loanActive = 1;
      s.pendingEffects.push({ day: 14, kind: 'loan_due', data: { amount: 3900 } });
      break;
    case 'MINE_SHARE':
      s.sites = { ...(s.sites ?? {}), iron: 1 };
      s.factions.EMPIRE.trust = Math.max(5, s.factions.EMPIRE.trust - 10);
      break;
    case 'FAMILY_TIES':
      s.gold -= 800;
      for (const f of both) s.factions[f].trust = Math.min(100, s.factions[f].trust + 12);
      break;
    case 'SMUGGLER_TIES':
      for (const r of RESOURCES) s.materials[r] += 10;
      for (const f of both) s.factions[f].suspicion = Math.min(100, s.factions[f].suspicion + 8);
      break;
    case 'OLD_STOCK':
      s.gold -= 500;
      lot('halberds', 6);
      lot('light_blades', 6);
      break;
    case 'GUILD_APPRENTICE': {
      s.gold -= 300;
      const i = s.masterPool.findIndex((m) => m.specialty === 'CARPENTRY');
      if (i >= 0 && !s.workshops.CARPENTRY.masterId) {
        const [m] = s.masterPool.splice(i, 1);
        m.loyalty = Math.max(m.loyalty, 75);
        s.masters.push(m);
        s.workshops.CARPENTRY.masterId = m.id;
      }
      break;
    }
    case 'WAR_BONDS':
      s.gold -= 1600;
      for (const f of both) s.factions[f].bondsHeld += 1000;
      break;
    case 'MILITIA':
      s.guards = 3;
      break;
    case 'ALLIANCE_FRIEND':
      s.factions.ALLIANCE.trust = Math.min(100, s.factions.ALLIANCE.trust + 20);
      s.factions.EMPIRE.suspicion = Math.min(100, s.factions.EMPIRE.suspicion + 6);
      break;
  }
}

// ---------------------------------------------------------------- drafting room and market

const LEAF_RECIPES: ItemId[] = ['heavy_plate', 'trebuchet', 'greek_fire', 'cipher_wheels'];

function rollTechMods(h: RngHost, keep: ItemId[]): GameState['techMods'] {
  const mods: NonNullable<GameState['techMods']> = {};
  mods[pick(h, LEAF_RECIPES)] = 'banned';
  const rest = (Object.keys(CATALOG) as ItemId[]).filter((id) => !mods[id] && !keep.includes(id) && CATALOG[id]);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = randInt(h, 0, i);
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  mods[rest[0]] = 'cheap';
  mods[rest[1]] = 'cheap';
  mods[rest[2]] = 'dear';
  mods[rest[3]] = 'dear';
  return mods;
}

function rollPriceMods(h: RngHost): GameState['priceMods'] {
  const rs = [...RESOURCES];
  const scarce = pick(h, rs);
  const plenty = pick(h, rs.filter((r) => r !== scarce));
  return { [scarce]: 1.3, [plenty]: 0.8 };
}

export function marketLine(s: GameState): string {
  const m = s.priceMods ?? {};
  const scarce = RESOURCES.find((r) => (m[r] ?? 1) > 1);
  const plenty = RESOURCES.find((r) => (m[r] ?? 1) < 1);
  if (!scarce || !plenty) return '';
  return L(
    `Trh letos: ${RESOURCE_INFO[scarce].name.toLowerCase()} je vzácné (+30 %), ${RESOURCE_INFO[plenty].name.toLowerCase()} je všude dost (−20 %).`,
    `The market this year: ${RESOURCE_INFO[scarce].name.toLowerCase()} is scarce (+30 %), ${RESOURCE_INFO[plenty].name.toLowerCase()} is plentiful (−20 %).`,
  );
}

// ---------------------------------------------------------------- start

/** Rolls everything that makes this war its own. Mutates; called once in createInitialState. */
export function mutRollVariety(s: GameState, startGold: number, pack?: StartPackId): string[] {
  s.layout = rollLayout(s);
  const emp = rollGeneral(s, 'EMPIRE', 1);
  const all = rollGeneral(s, 'ALLIANCE', 1, { name: '', trait: emp.trait, since: 1 });
  s.generals = { EMPIRE: emp, ALLIANCE: all };
  s.priceMods = rollPriceMods(s);
  s.techMods = rollTechMods(s, [...(s.tech?.known ?? []), ...(pack === 'ALCHEMY_HEIR' ? (['field_medicine'] as ItemId[]) : [])]);
  s.secretGoal = rollSecret(s, startGold);
  s.twist = planTwist(s, s.maxDays);
  if (pack) mutApplyPack(s, pack);
  const map = nodes(s);
  const lines = [
    L(
      `Mapa této války: ${map.slice(1, 6).map((n) => n.name).join(' · ')}.`,
      `The map of this war: ${map.slice(1, 6).map((n) => n.name).join(' · ')}.`,
    ),
    generalLine(s.generals.EMPIRE, 'EMPIRE'),
    generalLine(s.generals.ALLIANCE, 'ALLIANCE'),
    marketLine(s),
    L(`Tajná zakázka: ${SECRET_INFO[s.secretGoal.id].title}. ${SECRET_INFO[s.secretGoal.id].text(s.secretGoal)}`, `Secret commission: ${SECRET_INFO[s.secretGoal.id].title}. ${SECRET_INFO[s.secretGoal.id].text(s.secretGoal)}`),
  ];
  if (pack) {
    const k = START_PACKS[pack];
    lines.push(L(`Začátek: ${k.name}. ${k.story} ${[...k.pros, ...k.cons].join(', ')}.`, `Start: ${k.name}. ${k.story} ${[...k.pros, ...k.cons].join(', ')}.`));
  }
  return lines.filter(Boolean);
}
