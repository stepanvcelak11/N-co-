// Opening situations. The war never starts even: one side has the momentum,
// and a manufactory that sits idle will watch a capital burn.
import { createOperation } from './campaign';
import { diff } from './difficulty';
import { pick } from './rng';
import type { Faction, GameState, Scenario } from './types';

const SCENARIOS: Scenario[] = [
  {
    id: 'iron_winter',
    favored: 'EMPIRE',
    title: 'Železná zima',
    text: 'Imperiální veteráni přezimovali v teple pevností a na jaře vyrazili dřív, než Aliance stihla sebrat rekruty. Generál Vane slibuje, že do žní bude stát na molu Svobodného přístavu.',
  },
  {
    id: 'new_marshal',
    favored: 'EMPIRE',
    title: 'Nový maršál',
    text: 'Císař jmenoval maršálem mladého hraběte Ostrova. Jeho pluky pochodují v noci a útočí za úsvitu. Aliance ustupuje a v přístavu se mluví o evakuaci.',
  },
  {
    id: 'harbour_gold',
    favored: 'ALLIANCE',
    title: 'Zlato z přístavu',
    text: 'Kupecké domy přístavu otevřely truhlice. Komisařka Lyra najala žoldnéřské setniny z jihu a Aliance poprvé za tři roky útočí. Na hradbách Citadely prý zdvojili hlídky.',
  },
  {
    id: 'citadel_mutiny',
    favored: 'ALLIANCE',
    title: 'Vzpoura v Citadele',
    text: 'V Severní citadele se vzbouřila posádka kvůli žoldu. Vzpouru utopili v krvi, ale imperiální pluky jsou zdecimované a Aliance cítí krev.',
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
  if (e >= 0.25) return 'drtivá převaha';
  if (e >= 0.12) return 'převaha';
  if (e >= 0.04) return 'mírná převaha';
  if (e <= -0.08) return 'oslabená armáda';
  return 'vyrovnaná';
}
