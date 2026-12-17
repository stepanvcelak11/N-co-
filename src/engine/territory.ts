// What holding a province means — for the armies and for you. Pure read-only
// helpers for the map's "Territory" tab: per-province roles and the effects that
// work on the player right now.
import { FACTION_INFO, WINTER_DAY, isWinter, nodes, terrainAt } from './campaign';
import { siteHalted, siteLevel, SITES } from './sites';
import { PRIVILEGE, nodesHeld, privilegeOffer } from './privilege';
import { has } from './skills';
import type { Faction, GameState, Resource, Terrain } from './types';
import { RESOURCES } from './types';
import { L } from '../i18n';

export type FxTone = 'good' | 'bad' | 'warn' | 'neutral';
export interface Fx {
  icon: string;
  text: string;
  tone: FxTone;
}

const TERRAIN_ROLE: Record<Terrain, Fx> = {
  CITADEL: { icon: '🏰', text: L('Hlavní město Impéria. Když padne, válka končí — a s ní i vaše manufaktura.', 'The Empire\'s capital. If it falls the war ends, and your manufactory with it.'), tone: 'bad' },
  PORT: { icon: '⚓', text: L('Hlavní město Aliance. Když padne, válka končí — a s ní i vaše manufaktura.', 'The Alliance capital. If it falls the war ends, and your manufactory with it.'), tone: 'bad' },
  MINES: { icon: '⛏', text: L('Řídí cenu železa. Váš důlní podíl tu stojí, když se o doly bojuje. Bez zimní výstroje se tu bojuje hůř.', 'Sets the iron price. Your mine share stops while the mines are fought over. Without winter gear troops fight worse here.'), tone: 'neutral' },
  COALFIELDS: { icon: '🔥', text: L('Řídí cenu uhlí. Váš milíř tu stojí, když se o pánve bojuje.', 'Sets the coal price. Your kiln stops while the basins are fought over.'), tone: 'neutral' },
  BRIDGE: { icon: '⚔', text: L('Bitva u mostu zdraží dřevo a zastaví pilu. Útočník potřebuje pontony.', 'A battle at the bridge makes wood dearer and stops the sawmill. Attackers need pontoons.'), tone: 'neutral' },
  SWAMP: { icon: '💨', text: L('Bitva v bažinách zdraží dřevo a zastaví pilu. Útočník potřebuje pontony.', 'A battle in the marshes makes wood dearer and stops the sawmill. Attackers need pontoons.'), tone: 'neutral' },
  FORTRESS: { icon: '🛡', text: L('Silné hradby: obránce tu má velkou výhodu. Útočník potřebuje obléhací stroje.', 'Strong walls: the defender has a big edge here. Attackers need siege engines.'), tone: 'neutral' },
};

const TERRAIN_SHORT: Record<Terrain, string> = {
  CITADEL: L('Hlavní město · pád = konec hry', 'Capital · its fall ends the game'),
  PORT: L('Hlavní město · pád = konec hry', 'Capital · its fall ends the game'),
  MINES: L('Řídí cenu železa', 'Sets the iron price'),
  COALFIELDS: L('Řídí cenu uhlí', 'Sets the coal price'),
  BRIDGE: L('Boj tu = dražší dřevo, stojí pila', 'Battle here = dearer wood, sawmill stops'),
  SWAMP: L('Boj tu = dražší dřevo, stojí pila', 'Battle here = dearer wood, sawmill stops'),
  FORTRESS: L('Těžko dobytná pevnost', 'A hard fortress to take'),
};

/** One line: what this province means for you. */
export function provinceShort(s: GameState, nodeId: number): { text: string; tone: FxTone } {
  const n = nodes(s)[nodeId];
  const holder = s.nodeOwner[nodeId];
  const r = PRICE_RES[n.terrain];
  if (r && holder) {
    const t = s.factions[holder].trust;
    const word = r === 'iron' ? L('Železo', 'Iron') : L('Uhlí', 'Coal');
    if (t > 60) return { text: L(`${word} o 30 % levněji (věří vám)`, `${word} 30 % cheaper (they trust you)`), tone: 'good' };
    if (t < 25) return { text: L(`${word} o 15 % dráž (nevěří vám)`, `${word} 15 % dearer (they distrust you)`), tone: 'bad' };
  }
  return { text: TERRAIN_SHORT[n.terrain], tone: n.terrain === 'CITADEL' || n.terrain === 'PORT' ? 'warn' : 'neutral' };
}

const PRICE_RES: Partial<Record<Terrain, Resource>> = { MINES: 'iron', COALFIELDS: 'coal' };

/** What a province does, plus what it does for you right now. */
export function provinceFx(s: GameState, nodeId: number): Fx[] {
  const n = nodes(s)[nodeId];
  const holder = s.nodeOwner[nodeId];
  const out: Fx[] = [TERRAIN_ROLE[n.terrain]];
  out.push({
    icon: '💰',
    text: holder
      ? L(`Pokladně ${FACTION_INFO[holder].short} vynáší ${n.income} zl. denně. Z pokladny vám platí zakázky — když je prázdná, platí dluhopisy.`, `Earns the ${FACTION_INFO[holder].short} treasury ${n.income} g a day. That treasury pays your contracts; when it is empty you are paid in bonds.`)
      : L(`Sporné území: ${n.income} zl. denně nedostane nikdo.`, `Contested: nobody gets its ${n.income} g a day.`),
    tone: 'neutral',
  });
  const r = PRICE_RES[n.terrain];
  if (r && holder) {
    const t = s.factions[holder].trust;
    out.push(
      t > 60
        ? { icon: '🤝', text: L(`${FACTION_INFO[holder].short} vám věří (${Math.round(t)}): ${r === 'iron' ? 'železo' : 'uhlí'} máte o 30 % levněji.`, `The ${FACTION_INFO[holder].short} trust you (${Math.round(t)}): your ${r} is 30 % cheaper.`), tone: 'good' }
        : t < 25
          ? { icon: '⚠', text: L(`${FACTION_INFO[holder].short} vám nevěří (${Math.round(t)}): ${r === 'iron' ? 'železo' : 'uhlí'} je o 15 % dražší.`, `The ${FACTION_INFO[holder].short} distrust you (${Math.round(t)}): your ${r} is 15 % dearer.`), tone: 'bad' }
          : { icon: '⚖', text: L(`Důvěra ${FACTION_INFO[holder].short} nad 60 = ${r === 'iron' ? 'železo' : 'uhlí'} o 30 % levněji, pod 25 o 15 % dráž.`, `${FACTION_INFO[holder].short} trust above 60 = ${r} 30 % cheaper, below 25 = 15 % dearer.`), tone: 'neutral' },
    );
  }
  return out;
}

/** Everything about the map that works on the player right now. */
export function activeFx(s: GameState): Fx[] {
  const out: Fx[] = [];
  const op = s.operation;
  const map = nodes(s);
  const fight = op.regroupDays === 0;
  const at = map[op.nodeId];
  if (fight) {
    if (at.terrain === 'MINES') out.push({ icon: '⛏', text: L('Bojuje se v dolech: železo je o 80 % dražší.', 'Fighting in the mines: iron is 80 % dearer.'), tone: 'bad' });
    if (at.terrain === 'COALFIELDS') out.push({ icon: '🔥', text: L('Bojuje se v pánvích: uhlí je o 80 % dražší.', 'Fighting in the basins: coal is 80 % dearer.'), tone: 'bad' });
    if (at.terrain === 'BRIDGE' || at.terrain === 'SWAMP') out.push({ icon: '🪚', text: L('Boj u řeky: dřevo je o 20 % dražší.', 'Fighting by the river: wood is 20 % dearer.'), tone: 'bad' });
    if (at.terrain === 'CITADEL' || at.terrain === 'PORT') out.push({ icon: '☠', text: L(`Útok na hlavní město (${at.name})! Když padne, prohráváte.`, `The capital is under attack (${at.name})! If it falls, you lose.`), tone: 'bad' });
  } else out.push({ icon: '⛺', text: L('Armády se přeskupují: dnes se nebojuje, sázky jsou zavřené.', 'The armies are regrouping: no battle today, betting is closed.'), tone: 'neutral' });
  for (const r of ['iron', 'coal'] as Resource[]) {
    const id = terrainAt(s, r === 'iron' ? 'MINES' : 'COALFIELDS');
    const h = id >= 0 ? s.nodeOwner[id] : null;
    if (!h || (fight && op.nodeId === id)) continue;
    const t = s.factions[h].trust;
    if (t > 60) out.push({ icon: '🤝', text: L(`${r === 'iron' ? 'Železo' : 'Uhlí'} o 30 % levněji: drží ho ${FACTION_INFO[h].short} a věří vám.`, `${r === 'iron' ? 'Iron' : 'Coal'} 30 % cheaper: the ${FACTION_INFO[h].short} hold it and trust you.`), tone: 'good' });
    else if (t < 25) out.push({ icon: '⚠', text: L(`${r === 'iron' ? 'Železo' : 'Uhlí'} o 15 % dražší: drží ho ${FACTION_INFO[h].short} a nevěří vám.`, `${r === 'iron' ? 'Iron' : 'Coal'} 15 % dearer: the ${FACTION_INFO[h].short} hold it and distrust you.`), tone: 'bad' });
  }
  const halted = RESOURCES.filter((r) => siteLevel(s, r) > 0 && siteHalted(s, r));
  if (halted.length) out.push({ icon: '⛔', text: L(`Dnes stojí: ${halted.map((r) => SITES[r].name).join(', ')} (poblíž se bojuje).`, `Idle today: ${halted.map((r) => SITES[r].name).join(', ')} (fighting nearby).`), tone: 'warn' });
  if (isWinter(s)) out.push({ icon: '❄', text: L('Zima: armády bez zimní výstroje bojují o 15 % hůř. Kůže je dražší.', 'Winter: armies without winter gear fight 15 % worse. Leather is dearer.'), tone: 'warn' });
  else if (s.day >= WINTER_DAY - 4) out.push({ icon: '❄', text: L(`Za ${WINTER_DAY - s.day} dní přijde zima: armády budou chtít zimní výstroj.`, `Winter comes in ${WINTER_DAY - s.day} days: the armies will want winter gear.`), tone: 'neutral' });
  const pv = privilegeOffer(s);
  if (pv) {
    out.push(
      pv.active
        ? { icon: '👑', text: L(`${FACTION_INFO[pv.faction].short} drží ${pv.nodes}/7 území a platí vám výsadu ${pv.stipend} zl. denně (+${Math.round(pv.priceBonus * 100)} % na zakázky).`, `The ${FACTION_INFO[pv.faction].short} hold ${pv.nodes}/7 provinces and pay you a ${pv.stipend} g privilege a day (+${Math.round(pv.priceBonus * 100)} % on contracts).`), tone: 'good' }
        : { icon: '👑', text: L(`${FACTION_INFO[pv.faction].short} drží ${pv.nodes}/7 území. S důvěrou ${PRIVILEGE.minTrust} (chybí ${pv.missingTrust}) by vám platili výsadu ${pv.stipend} zl. denně.`, `The ${FACTION_INFO[pv.faction].short} hold ${pv.nodes}/7 provinces. At trust ${PRIVILEGE.minTrust} (${pv.missingTrust} short) they would pay you a ${pv.stipend} g privilege a day.`), tone: 'neutral' },
    );
  } else {
    const e = nodesHeld(s, 'EMPIRE');
    const a = nodesHeld(s, 'ALLIANCE');
    out.push({ icon: '⚖', text: L(`Území ${e} : ${a}. Kdo drží ${PRIVILEGE.minNodes} ze 7 a věří vám, začne vám platit výsadu.`, `Provinces ${e} : ${a}. Whoever holds ${PRIVILEGE.minNodes} of 7 and trusts you starts paying you a privilege.`), tone: 'neutral' });
  }
  if (has(s, 'INDUSTRY_4') && RESOURCES.some((r) => siteLevel(s, r) > 0)) out.push({ icon: '🏭', text: L('Nezastavitelné doly: vaše zdroje jedou i při boji.', 'Unstoppable mines: your sites run even during battles.'), tone: 'good' });
  return out;
}

export function holderName(f: Faction | null): string {
  return f ? FACTION_INFO[f].short : L('sporné', 'contested');
}
