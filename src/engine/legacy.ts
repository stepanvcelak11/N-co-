// Legacy: what the player's goods did at the front (deeds), progress toward each ending,
// the closing story, tomorrow's preview and the one great crisis of a war.
// Pure helpers; functions prefixed with `mut` mutate a draft state.
import { CATALOG } from './catalog';
import { FACTION_INFO, enemyOf, nodes } from './campaign';
import { siteHalted, siteLevel, siteOutput, siteStoreCap } from './sites';
import type { BattleReport, Faction, GameState, ItemId } from './types';
import { RESOURCES } from './types';
import { L } from '../i18n';

export type DeedKind = 'HERO' | 'SECRET' | 'SHAME' | 'TOWN';
export interface Deed {
  day: number;
  f: Faction | null;
  kind: DeedKind;
  text: string;
}

export interface LegacyState {
  deeds: Deed[];
  /** Net worth at the start of each day (index = day − 1). */
  worth: number[];
  /** Running tally of the current operation: player's share of each side's power, and sabotage seen. */
  op?: { E: number; A: number; n: number; sabE: number; sabA: number; item?: ItemId };
}

export const LEGACY = {
  /** Average share of a side's power that must come from your goods for a deed. */
  heroShare: 0.45,
  heroTrust: 2,
  heroReward: 60,
  /** A general who blames you pays less for this many days. */
  grudgeDays: 6,
  grudgePrice: 0.88,
  shameTrust: 3,
  shameSuspicion: 40,
};

export function legacy(s: GameState): LegacyState {
  if (!s.legacy) s.legacy = { deeds: [], worth: [] };
  return s.legacy;
}

const key = (f: Faction) => (f === 'EMPIRE' ? 'E' : 'A');
const sabKey = (f: Faction) => (f === 'EMPIRE' ? 'sabE' : 'sabA');

/** Share of a side's power that came from the player's manufactory in this report. */
export function playerShare(r: BattleReport, f: Faction): number {
  const parts = r.forces?.[f];
  if (!parts) return 0;
  const total = parts.reduce((a, p) => a + p.power, 0);
  if (total <= 0) return 0;
  return parts.reduce((a, p) => a + (p.kind === 'TROOPS' ? 0 : p.power * p.player), 0) / total;
}

/** Called after every battle day: adds today's numbers to the operation tally. */
export function mutTrackBattle(s: GameState, r: BattleReport): void {
  const lg = legacy(s);
  const op = lg.op ?? { E: 0, A: 0, n: 0, sabE: 0, sabA: 0 };
  op.n += 1;
  let best = 0;
  for (const f of ['EMPIRE', 'ALLIANCE'] as Faction[]) {
    op[key(f)] += playerShare(r, f);
    const parts = r.forces?.[f] ?? [];
    if (parts.some((p) => p.player > 0 && (p.sabotaged || p.shattered))) op[sabKey(f)] += 1;
    for (const p of parts)
      if (p.kind !== 'TROOPS' && p.player > 0 && p.power * p.player > best) {
        best = p.power * p.player;
        op.item = p.kind;
      }
  }
  lg.op = op;
}

function general(s: GameState, f: Faction): string {
  return s.generals?.[f]?.name ?? FACTION_INFO[f].envoy;
}

/**
 * The operation ended: did your goods decide it? Returns chronicle lines with a tone.
 * HERO   — winner fought largely with your honest goods: thanks, a purse and trust.
 * SECRET — the loser broke on your sabotaged goods and nobody suspects you.
 * SHAME  — the loser broke on your goods and suspects you: the general holds a grudge.
 */
export function mutOperationDeed(s: GameState, r: BattleReport, outcome: 'CAPTURED' | 'REPELLED' | 'STALEMATE'): { text: string; tone: 'good' | 'bad' | 'warn' }[] {
  const lg = legacy(s);
  const op = lg.op;
  lg.op = undefined;
  if (!op || !op.n || outcome === 'STALEMATE') return [];
  const out: { text: string; tone: 'good' | 'bad' | 'warn' }[] = [];
  const winner: Faction = outcome === 'CAPTURED' ? r.attacker : enemyOf(r.attacker);
  const loser = enemyOf(winner);
  const node = nodes(s)[r.nodeId].name;
  const share = op[key(winner)] / op.n;
  const what = op.item ? CATALOG[op.item].short : L('vaše zbraně', 'your weapons');
  if (share >= LEGACY.heroShare && op[sabKey(winner)] === 0) {
    const fs = s.factions[winner];
    fs.trust = Math.min(100, fs.trust + LEGACY.heroTrust);
    const pay = Math.round(LEGACY.heroReward + share * 150);
    s.gold += pay;
    s.todayLedger.income += pay;
    s.todayLedger.items.push({ label: L(`Dík od ${FACTION_INFO[winner].short}`, `Thanks from ${FACTION_INFO[winner].short}`), amount: pay });
    const text = L(
      `${node}: ${general(s, winner)} píše, že bitvu rozhodly ${what} z vaší dílny (${Math.round(share * 100)} % síly). Posílá ${pay} zl. a důvěra +${LEGACY.heroTrust}.`,
      `${node}: ${general(s, winner)} writes that ${what} from your workshop decided the battle (${Math.round(share * 100)} % of the strength). Sends ${pay} g, trust +${LEGACY.heroTrust}.`,
    );
    lg.deeds.push({ day: s.day, f: winner, kind: 'HERO', text });
    out.push({ text: `🎖 ${text}`, tone: 'good' });
  }
  if (op[sabKey(loser)] > 0) {
    const fs = s.factions[loser];
    if (fs.suspicion >= LEGACY.shameSuspicion) {
      fs.trust = Math.max(0, fs.trust - LEGACY.shameTrust);
      s.flags[`grudge_${loser}`] = s.day + LEGACY.grudgeDays;
      const text = L(
        `${node}: ${general(s, loser)} viní z porážky vaše vadné zboží. ${LEGACY.grudgeDays} dní bude platit o ${Math.round((1 - LEGACY.grudgePrice) * 100)} % méně, důvěra −${LEGACY.shameTrust}.`,
        `${node}: ${general(s, loser)} blames your faulty goods for the defeat. For ${LEGACY.grudgeDays} days they pay ${Math.round((1 - LEGACY.grudgePrice) * 100)} % less, trust −${LEGACY.shameTrust}.`,
      );
      lg.deeds.push({ day: s.day, f: loser, kind: 'SHAME', text });
      out.push({ text: `💥 ${text}`, tone: 'bad' });
    } else {
      const text = L(
        `${node}: ${FACTION_INFO[loser].short} padlo na vašich vadných zbraních. Nikdo netuší, kdo tu bitvu doopravdy rozhodl.`,
        `${node}: ${FACTION_INFO[loser].short} fell on your faulty weapons. Nobody knows who really decided this battle.`,
      );
      lg.deeds.push({ day: s.day, f: loser, kind: 'SECRET', text });
      out.push({ text: `🕯 ${text}`, tone: 'warn' });
    }
  }
  if (lg.deeds.length > 60) lg.deeds.splice(0, lg.deeds.length - 60);
  return out;
}

/** Contract price multiplier while a general holds a grudge. */
export function grudgeMult(s: GameState, f: Faction): number {
  return (s.flags[`grudge_${f}`] ?? 0) > s.day ? LEGACY.grudgePrice : 1;
}
export function grudgeLeft(s: GameState, f: Faction): number {
  return Math.max(0, (s.flags[`grudge_${f}`] ?? 0) - s.day);
}

export function deedCount(s: GameState, kind: DeedKind, f?: Faction): number {
  return (s.legacy?.deeds ?? []).filter((d) => d.kind === kind && (!f || d.f === f)).length;
}

export function mutRecordWorth(s: GameState, worth: number): void {
  const lg = legacy(s);
  lg.worth[s.day - 1] = Math.round(worth);
}

// ---------------------------------------------------------------- endings

export const NEW_ENDINGS = {
  heroDeeds: 3,
  /** The other side may owe you at most this many victories: a hero picks a side. */
  heroOther: 1,
  heroTrust: 65,
  puppetDeeds: 2,
  puppetSuspicion: 50,
  baronLevels: 10,
  baronWorth: 10000,
};

/** Endless war (to day 100) asks for more before it crowns you. */
export const ENDLESS_ENDINGS: typeof NEW_ENDINGS = {
  heroDeeds: 8,
  heroOther: 3,
  heroTrust: 65,
  puppetDeeds: 6,
  puppetSuspicion: 50,
  baronLevels: 15,
  baronWorth: 30000,
};

export function endingsFor(s: Pick<GameState, 'endless'>): typeof NEW_ENDINGS {
  return s.endless ? ENDLESS_ENDINGS : NEW_ENDINGS;
}

export function totalSiteLevels(s: GameState): number {
  return RESOURCES.reduce((a, r) => a + siteLevel(s, r), 0);
}

/** The faction whose hero you are (most HERO deeds), or null. */
export function heroOf(s: GameState): Faction | null {
  const e = deedCount(s, 'HERO', 'EMPIRE');
  const a = deedCount(s, 'HERO', 'ALLIANCE');
  if (!e && !a) return null;
  return e >= a ? 'EMPIRE' : 'ALLIANCE';
}

export interface EndingGoal {
  id: string;
  icon: string;
  title: string;
  pct: number;
  hint: string;
  color: string;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** How close the player is to each ending. Endings listed in order of the final check. */
export function endingProgress(s: GameState, worth: number, bonds: number, v: { tycoon: number; shadowTrust: number; shadowBonds: number; peaceTreasury: number; peaceNode: number }): EndingGoal[] {
  const E = s.factions.EMPIRE;
  const A = s.factions.ALLIANCE;
  const hero = heroOf(s) ?? (E.trust >= A.trust ? 'EMPIRE' : 'ALLIANCE');
  const hd = deedCount(s, 'HERO', hero);
  const sd = deedCount(s, 'SECRET');
  const lv = totalSiteLevels(s);
  const maxSusp = Math.max(E.suspicion, A.suspicion);
  const NE = endingsFor(s);
  const peaceT = clamp01((2 * v.peaceTreasury) / Math.max(v.peaceTreasury, E.treasury + A.treasury));
  return [
    { id: 'TYCOON', icon: '💰', title: L('Válečný magnát', 'War Magnate'), pct: clamp01(worth / v.tycoon), hint: L(`jmění ${Math.round(worth / 1000)}k / ${v.tycoon / 1000}k zl. na konci války`, `net worth ${Math.round(worth / 1000)}k / ${v.tycoon / 1000}k g at the end of the war`), color: '#ffcc4d' },
    { id: 'SHADOW', icon: '👑', title: L('Stínový vládce', 'Shadow Ruler'), pct: Math.min(clamp01(E.trust / v.shadowTrust), clamp01(A.trust / v.shadowTrust), clamp01(bonds / v.shadowBonds)), hint: L(`důvěra ${Math.round(E.trust)} a ${Math.round(A.trust)} / ${v.shadowTrust}, dluhopisy ${Math.round(bonds / 1000)}k / ${v.shadowBonds / 1000}k`, `trust ${Math.round(E.trust)} and ${Math.round(A.trust)} / ${v.shadowTrust}, bonds ${Math.round(bonds / 1000)}k / ${v.shadowBonds / 1000}k`), color: '#c08cff' },
    { id: 'PEACE', icon: '🕊', title: L('Architekt míru', 'Architect of Peace'), pct: peaceT * (s.operation.nodeId === v.peaceNode ? 1 : 0.6), hint: L(`obě pokladny pod ${v.peaceTreasury} zl. a fronta na Kamenném mostě`, `both treasuries below ${v.peaceTreasury} g with the front at the Stone Bridge`), color: '#7fd1c6' },
    { id: 'HERO', icon: '🎖', title: L('Kovář vítězství', 'Smith of Victory'), pct: Math.min(clamp01(hd / NE.heroDeeds), clamp01(s.factions[hero].trust / NE.heroTrust), deedCount(s, 'HERO', enemyOf(hero)) > NE.heroOther ? 0.5 : 1), hint: L(`${hd}/${NE.heroDeeds} bitev rozhodnutých vaším poctivým zbožím pro ${FACTION_INFO[hero].short} (pro druhou stranu nejvýš ${NE.heroOther}), důvěra ${NE.heroTrust}+`, `${hd}/${NE.heroDeeds} battles decided by your honest goods for ${FACTION_INFO[hero].short} (at most ${NE.heroOther} for the other side), trust ${NE.heroTrust}+`), color: '#e8b04a' },
    { id: 'PUPPETEER', icon: '🕯', title: L('Loutkář', 'Puppeteer'), pct: Math.min(clamp01(sd / NE.puppetDeeds), maxSusp < NE.puppetSuspicion ? 1 : 0.5), hint: L(`${sd}/${NE.puppetDeeds} bitev tajně rozhodnutých vadným zbožím, podezření pod ${NE.puppetSuspicion}`, `${sd}/${NE.puppetDeeds} battles secretly decided by faulty goods, suspicion below ${NE.puppetSuspicion}`), color: '#ff7ab8' },
    { id: 'BARON', icon: '⛏', title: L('Železný baron', 'Iron Baron'), pct: Math.min(clamp01(lv / NE.baronLevels), clamp01(worth / NE.baronWorth)), hint: L(`${lv}/${NE.baronLevels} úrovní vlastních zdrojů a jmění ${NE.baronWorth / 1000}k`, `${lv}/${NE.baronLevels} levels of own sites and ${NE.baronWorth / 1000}k net worth`), color: '#d9a066' },
  ];
}

// ---------------------------------------------------------------- closing story

/** A few sentences telling this war's story from what the player did. */
export function endingStory(s: GameState): string[] {
  const out: string[] = [];
  const st = s.stats;
  const deeds = s.legacy?.deeds ?? [];
  const hero = deeds.filter((d) => d.kind === 'HERO');
  const secret = deeds.filter((d) => d.kind === 'SECRET');
  const shame = deeds.filter((d) => d.kind === 'SHAME');
  if (st.batchesDelivered === 0) out.push(L('Z vaší dílny na frontu neodjel jediný vůz.', 'Not a single cart left your workshop for the front.'));
  else
    out.push(
      L(
        `Na frontu odjelo ${st.batchesDelivered} dodávek${st.sabotagedDelivered ? `, z toho ${st.sabotagedDelivered} s úmyslnou vadou` : ' a všechny byly poctivé'}.`,
        `${st.batchesDelivered} deliveries left for the front${st.sabotagedDelivered ? `, ${st.sabotagedDelivered} of them with a deliberate flaw` : ', every one of them honest'}.`,
      ),
    );
  if (hero.length) out.push(L(`${hero.length}× psali generálové, že bitvu rozhodlo vaše zboží. Naposledy: ${hero[hero.length - 1].text}`, `${hero.length}× generals wrote that your goods decided a battle. Last time: ${hero[hero.length - 1].text}`));
  if (secret.length) out.push(L(`${secret.length}× padla armáda na vašich vadných zbraních a nikdo to nevěděl.`, `${secret.length}× an army fell on your faulty weapons and nobody knew.`));
  if (shame.length) out.push(L(`${shame.length}× vás generál veřejně vinil z porážky.`, `${shame.length}× a general publicly blamed you for a defeat.`));
  const r = s.rival;
  if (r.reputation >= 60) out.push(L(`${r.name} vám přebrala ${r.contractsTaken} zakázek a odchází z války silnější než vy.`, `${r.name} took ${r.contractsTaken} orders from you and leaves the war stronger than you.`));
  else if ((s.flags.rivalHits ?? 0) >= 2) out.push(L(`Grimmova slévárna stála kvůli vašim nočním návštěvám ${s.flags.rivalHits}×.`, `Grimm Foundry stood still ${s.flags.rivalHits}× because of your night visits.`));
  else if (r.contractsTaken > 0) out.push(L(`Grimmovi vám vzali ${r.contractsTaken} zakázek.`, `The Grimms took ${r.contractsTaken} orders from you.`));
  const lv = totalSiteLevels(s);
  if (lv) out.push(L(`Vlastnili jste ${lv} úrovní dolů, milířů a dílen v okolí.`, `You owned ${lv} levels of mines, kilns and works around the town.`));
  if (s.flags.crisisChoice) out.push(L(`V krizi jste zvolili: ${CRISIS_CHOICE_TEXT()[s.flags.crisisChoice] ?? '—'}.`, `In the crisis you chose: ${CRISIS_CHOICE_TEXT()[s.flags.crisisChoice] ?? '—'}.`));
  if (st.capturedNodes) out.push(L(`Fronta se pohnula ${st.capturedNodes}×.`, `The front moved ${st.capturedNodes}×.`));
  return out;
}

/** Crisis choices remembered for the story (flag value → text). */
export const CRISIS_CHOICE_TEXT = (): Record<number, string> => ({
  1: L('vyzbrojit domobranu zadarmo', 'arm the militia for free'),
  2: L('zaplatit výkupné', 'pay the ransom'),
  3: L('zavřít brány', 'shut the gates'),
  4: L('přidat tovaryšům', 'raise the journeymen’s pay'),
  5: L('zlomit stávku', 'break the strike'),
  6: L('postavit se za tovaryše', 'stand with the journeymen'),
  7: L('zaplatit ranhojiče', 'pay the physicians'),
  8: L('hnát horníky dál', 'drive the miners on'),
  9: L('zavřít šachty', 'close the shafts'),
});

// ---------------------------------------------------------------- crisis

/** Day of this war's crisis (deterministic from the seed; no RNG draw). */
export function crisisDay(s: GameState): number {
  if (s.tutorial || s.maxDays < 20) return -1;
  return 10 + (s.seed % 7);
}
/** The endless war brings a second crisis, of another kind, 40 days after the first. */
export function isCrisisDay(s: GameState): boolean {
  const d = crisisDay(s);
  return d > 0 && (s.day === d || (!!s.endless && s.day === d + 40));
}
export function crisisKind(s: GameState): 'SIEGE' | 'STRIKE' | 'PLAGUE' {
  const second = s.endless && s.day > crisisDay(s) + 20 ? 1 : 0;
  return (['SIEGE', 'STRIKE', 'PLAGUE'] as const)[(Math.floor(s.seed / 9) + second) % 3];
}

// ---------------------------------------------------------------- tomorrow

export interface PreviewLine {
  icon: string;
  text: string;
  tone: 'good' | 'bad' | 'warn' | 'neutral';
}

/** What ending the day will bring (no RNG, no side effects). `wages` comes from the caller to avoid an import cycle. */
export function dayPreview(s: GameState, wages: number): PreviewLine[] {
  const out: PreviewLine[] = [];
  out.push({ icon: '💰', text: L(`Večer zaplatíte ${wages} zl. (mzdy, nájem, údržba).`, `In the evening you pay ${wages} g (wages, rent, upkeep).`), tone: s.gold - wages < 0 ? 'bad' : 'neutral' });
  if (s.gold - wages < 0) out.push({ icon: '☠', text: L('Pokladna by klesla pod nulu — bankrot!', 'The treasury would drop below zero — bankruptcy!'), tone: 'bad' });
  for (const ws of Object.values(s.workshops)) {
    const o = ws.queue[0];
    if (o && o.daysRemaining <= 1 && ws.blockedUntil <= s.day + 1) out.push({ icon: '⚒', text: L(`Ráno hotovo: ${CATALOG[o.itemId].name} ×${o.qty}.`, `Ready in the morning: ${CATALOG[o.itemId].name} ×${o.qty}.`), tone: 'good' });
  }
  const got: string[] = [];
  const idle: string[] = [];
  for (const r of RESOURCES) {
    if (!siteLevel(s, r)) continue;
    if (siteHalted(s, r) || (s.flags.sitesHaltUntil ?? 0) > s.day + 1) idle.push(r);
    else {
      const room = Math.max(0, siteStoreCap(s, r) - s.materials[r]);
      const n = Math.min(siteOutput(s, r), Math.floor(room));
      if (n > 0) got.push(`${n}× ${r}`);
    }
  }
  if (got.length) out.push({ icon: '⛏', text: L(`Vlastní zdroje přidají ${got.length} druhů surovin.`, `Own sites will add ${got.length} kinds of material.`), tone: 'good' });
  if (idle.length) out.push({ icon: '⛔', text: L(`${idle.length} zdroj(e) zítra stojí.`, `${idle.length} site(s) stand idle tomorrow.`), tone: 'warn' });
  const due = s.contracts.filter((c) => c.accepted && c.delivered < c.qty && c.deadlineDay <= s.day);
  for (const c of due) out.push({ icon: '⏳', text: L(`Propadne zakázka ${FACTION_INFO[c.faction].short}: ${CATALOG[c.itemId].name} (chybí ${c.qty - c.delivered}).`, `${FACTION_INFO[c.faction].short} order lapses: ${CATALOG[c.itemId].name} (${c.qty - c.delivered} missing).`), tone: 'bad' });
  const op = s.operation;
  if (!s.lastStand) {
    if (op.regroupDays > 0) out.push({ icon: '⛺', text: L(`Armády se přeskupují (${nodes(s)[op.nodeId].name}).`, `The armies regroup (${nodes(s)[op.nodeId].name}).`), tone: 'neutral' });
    else out.push({ icon: '⚔', text: L(`Bitva: ${FACTION_INFO[op.attacker].short} útočí na ${nodes(s)[op.nodeId].name}.`, `Battle: ${FACTION_INFO[op.attacker].short} attacks ${nodes(s)[op.nodeId].name}.`), tone: 'warn' });
  }
  if (isCrisisDay({ ...s, day: s.day + 1 })) out.push({ icon: '🔥', text: L('Ve městě to vře. Zítra se něco stane.', 'The town is seething. Something will happen tomorrow.'), tone: 'warn' });
  if (s.day + 1 > s.maxDays) out.push({ icon: '⚑', text: L('Poslední den války!', 'The last day of the war!'), tone: 'warn' });
  return out;
}
