// Opening situations. The war never starts even: one side has the momentum,
// and a manufactory that sits idle will watch a capital burn.
import { createOperation } from './campaign';
import { diff } from './difficulty';
import { pick } from './rng';
import type { Faction, GameState, Scenario } from './types';
import { L } from '../i18n';

const SCENARIOS: Scenario[] = [
  {
    id: 'iron_winter',
    favored: 'EMPIRE',
    title: L('Železná zima', "Iron Winter"),
    text: L('Imperiální veteráni přezimovali v teple pevností a na jaře vyrazili dřív, než Aliance stihla sebrat rekruty. Generál Vane slibuje, že do žní bude stát na molu Svobodného přístavu.', "Imperial veterans wintered in warm fortresses and marched in spring before the Alliance could raise recruits. General Vane promises to stand on the pier of the Free Harbour by harvest time."),
  },
  {
    id: 'new_marshal',
    favored: 'EMPIRE',
    title: L('Nový maršál', "The New Marshal"),
    text: L('Císař jmenoval maršálem mladého hraběte Ostrova. Jeho pluky pochodují v noci a útočí za úsvitu. Aliance ustupuje a v přístavu se mluví o evakuaci.', "The Emperor made the young Count Ostrov marshal. His regiments march by night and attack at dawn. The Alliance is falling back and the harbour talks of evacuation."),
  },
  {
    id: 'harbour_gold',
    favored: 'ALLIANCE',
    title: L('Zlato z přístavu', "Harbour Gold"),
    text: L('Kupecké domy přístavu otevřely truhlice. Komisařka Lyra najala žoldnéřské setniny z jihu a Aliance poprvé za tři roky útočí. Na hradbách Citadely prý zdvojili hlídky.', "The harbour's merchant houses opened their chests. Commissioner Lyra hired mercenary companies from the south and the Alliance attacks for the first time in three years. They say the Citadel has doubled its watch."),
  },
  {
    id: 'citadel_mutiny',
    favored: 'ALLIANCE',
    title: L('Vzpoura v Citadele', "Mutiny in the Citadel"),
    text: L('V Severní citadele se vzbouřila posádka kvůli žoldu. Vzpouru utopili v krvi, ale imperiální pluky jsou zdecimované a Aliance cítí krev.', "The Northern Citadel's garrison mutinied over pay. The mutiny was drowned in blood, but the imperial regiments are decimated and the Alliance smells blood."),
  },
];

/** Applies a random opening situation. Mutates. */
export function mutApplyScenario(s: GameState): Scenario {
  const sc = pick(s, SCENARIOS);
  const fav: Faction = sc.favored;
  const dog: Faction = fav === 'EMPIRE' ? 'ALLIANCE' : 'EMPIRE';
  const d = diff(s);
  const imb = d.imbalance;
  const F = s.factions[fav];
  const U = s.factions[dog];
  F.edge = imb;
  U.edge = -imb * 0.35;
  F.troops = 100 + imb * 40;
  F.morale = 72 + imb * 55;
  U.troops = 100 - imb * 40;
  U.morale = 72 - imb * 50;
  F.treasury += Math.round(imb * 9000);
  U.treasury -= Math.round(imb * 6000);
  let node = 3;
  if (d.frontShift) {
    node = fav === 'EMPIRE' ? 4 : 2;
    s.nodeOwner[3] = fav;
  }
  s.operation = createOperation(node, fav, s.day, 1);
  s.scenario = sc;
  return sc;
}

export function edgeLabel(edge: number | undefined): string {
  const e = edge ?? 0;
  if (e >= 0.25) return L('drtivá převaha', "crushing edge");
  if (e >= 0.12) return L('převaha', "upper hand");
  if (e >= 0.04) return L('mírná převaha', "slight edge");
  if (e <= -0.08) return L('oslabená armáda', "weakened army");
  return L('vyrovnaná', "even");
}
