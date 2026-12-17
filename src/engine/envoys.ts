// Reactive envoy dialogue: Generál Vane (Empire) and Komisařka Lyra (Alliance).
import { NODES, enemyOf } from './campaign';
import type { Faction, GameState } from './types';
import { L } from '../i18n';

export type Mood = 'FURIOUS' | 'SUSPICIOUS' | 'DESPERATE' | 'TRIUMPHANT' | 'BROKE' | 'CORDIAL' | 'COLD';

export const MOOD_INFO: Record<Mood, { name: string; color: string }> = {
  FURIOUS: { name: L('Zuřivost', "Fury"), color: '#b84438' },
  SUSPICIOUS: { name: L('Podezíravost', "Suspicion"), color: '#d97724' },
  DESPERATE: { name: L('Zoufalství', "Desperation"), color: '#d97724' },
  TRIUMPHANT: { name: L('Triumf', "Triumph"), color: '#d4a359' },
  BROKE: { name: L('Bankrot', "Broke"), color: '#8b909c' },
  CORDIAL: { name: L('Vřelost', "Warmth"), color: '#388265' },
  COLD: { name: L('Chlad', "Coldness"), color: '#8b909c' },
};

export function envoyMood(s: GameState, f: Faction): Mood {
  const fs = s.factions[f];
  const op = s.operation;
  const myProgress = op.attacker === f ? op.progress : -op.progress;
  if (fs.exposedUntil >= s.day || fs.trust < 15) return 'FURIOUS';
  if (fs.recentFailures > 0 || fs.suspicion >= 55) return 'SUSPICIOUS';
  if (fs.treasury < 600) return 'BROKE';
  if (myProgress < -35) return 'DESPERATE';
  if (myProgress > 35) return 'TRIUMPHANT';
  if (fs.trust >= 65) return 'CORDIAL';
  return 'COLD';
}

const VANE: Record<Mood, string[]> = {
  FURIOUS: [
    L('„Vaše jméno je na seznamu, obchodníku. Hned pod jménem kata.“', "\"Your name is on the list, merchant. Right below the hangman's.\""),
    L('„Zrada se v Impériu trestá kolem. Pomalým.“', "\"In the Empire treason is punished by the wheel. A slow one.\""),
  ],
  SUSPICIOUS: [
    L('„Moji zbrojíři našli v lomu čepele síru. Vysvětlete mi to. Pomalu.“', "\"My armourers found sulfur in a broken blade. Explain that to me. Slowly.\""),
    L('„Kyrysníci u {N} umírali s vašimi pláty v rukou. Náhoda je slovo pro civilisty.“', "\"Cuirassiers at {N} died with your plates in their hands. Coincidence is a word for civilians.\""),
    L('„Inkvizice se ptá. Já zatím mlčím. Zatím.“', "\"The Inquisition is asking. I stay silent for now. For now.\""),
  ],
  BROKE: [
    L('„Císařská pokladna je… dočasně omezena. Přijmete dluhopisy s císařskou pečetí.“', "\"The imperial treasury is… temporarily restricted. You will accept bonds with the imperial seal.\""),
    L('„Platit budeme. Ve jménu koruny, ne v mincích.“', "\"We will pay. In the name of the crown, not in coin.\""),
  ],
  DESPERATE: [
    L('„Linie u {N} se hroutí. Potřebuji ocel dnes, ne zítra. Cena nerozhoduje.“', "\"The line at {N} is collapsing. I need steel today, not tomorrow. Price is no object.\""),
    L('„Pokud padne {N}, padne i vaše neutralita. Pamatujte si to.“', "\"If {N} falls, so does your neutrality. Remember that.\""),
  ],
  TRIUMPHANT: [
    L('„Aliance utíká od {N}. Kdo s námi kul, s námi bude hodovat.“', "\"The Alliance is fleeing from {N}. Those who forged with us will feast with us.\""),
    L('„Prapory Severní hvězdy postupují. Vaše ocel zpívá.“', "\"The Northern Star banners advance. Your steel sings.\""),
  ],
  CORDIAL: [
    L('„Vaše plátky drží. Moji muži o vás mluví jako o patronovi.“', "\"Your plates hold. My men speak of you as a patron.\""),
    L('„Císař si přeje znát vaše jméno. Je to čest — a závazek.“', "\"The Emperor wishes to know your name. It is an honour — and an obligation.\""),
  ],
  COLD: [
    L('„Dodávky včas a bez otázek. To je vše, co od vás Impérium chce.“', "\"Deliveries on time and no questions. That is all the Empire wants from you.\""),
    L('„Obchodník bez vlajky je obchodník bez ochrany. Zvažte to.“', "\"A merchant without a flag is a merchant without protection. Consider that.\""),
  ],
};

const LYRA: Record<Mood, string[]> = {
  FURIOUS: [
    L('„Rada přístavu vyhlásila na vaši hlavu odměnu. Já jsem hlasovala pro.“', "\"The Harbour Council has put a bounty on your head. I voted for it.\""),
    L('„Prodával jste nám smrt v krabicích. Už ne.“', "\"You sold us death in boxes. No more.\""),
  ],
  SUSPICIOUS: [
    L('„Naši ranhojiči vytahují z ran třísky vašich kuší. Byly to vaše kuše, že?“', "\"Our surgeons pull splinters of your crossbows out of wounds. They were your crossbows, weren't they?\""),
    L('„Účetnictví nelže. Lidé ano. Které z toho jste vy?“', "\"Ledgers don't lie. People do. Which one are you?\""),
    L('„U {N} nám praskly šarže. Mám to zapsané.“', "\"Batches broke on us at {N}. I have it written down.\""),
  ],
  BROKE: [
    L('„Sbírka měšťanů je vyčerpaná. Nabízím úpis Svobodného přístavu — splatný po vítězství.“', "\"The citizens' collection is exhausted. I offer a Free Harbour note — payable after victory.\""),
    L('„Přístav platí směnkami. Kdo věří ve svobodu, věří i v naše papíry.“', "\"The Harbour pays in bills. Whoever believes in freedom believes in our paper.\""),
  ],
  DESPERATE: [
    L('„Pokud {N} padne, přístav bude hořet do týdne. Potřebujeme vás.“', "\"If {N} falls, the harbour will burn within a week. We need you.\""),
    L('„Jsem ochotná zaplatit cokoli. To byste neměl vědět, ale je to tak.“', "\"I am willing to pay anything. You shouldn't know that, but it's true.\""),
  ],
  TRIUMPHANT: [
    L('„Impérium ustupuje od {N}! Svoboda má ostří a vy jste ho nabrousil.“', "\"The Empire is retreating from {N}! Freedom has an edge and you sharpened it.\""),
    L('„Dnes piju na vaše zdraví. Zítra zase počítám.“', "\"Today I drink to your health. Tomorrow I count again.\""),
  ],
  CORDIAL: [
    L('„Jste jediný v Brodu, komu věřím víc než své pečeti.“', "\"You are the only one in Ironford I trust more than my own seal.\""),
    L('„Až skončí válka, Rada vám nabídne křeslo. Myslím to vážně.“', "\"When the war ends, the Council will offer you a seat. I mean it.\""),
  ],
  COLD: [
    L('„Zakázky jsou na stole. Ceny jsou férové. Neočekávám vděčnost.“', "\"The orders are on the table. The prices are fair. I expect no gratitude.\""),
    L('„Aliance obchoduje s každým. To ale neznamená, že každému věří.“', "\"The Alliance trades with everyone. That doesn't mean it trusts everyone.\""),
  ],
};

export function envoyLine(s: GameState, f: Faction): string {
  const mood = envoyMood(s, f);
  const lines = f === 'EMPIRE' ? VANE[mood] : LYRA[mood];
  const idx = (s.day + (f === 'EMPIRE' ? 0 : 1)) % lines.length;
  const node = NODES[s.operation.nodeId].name;
  let line = lines[idx].replace('{N}', node);
  // Jealousy: comments on supplying the enemy
  const mine = s.flags[`deliv_${f}`] ?? 0;
  const theirs = s.flags[`deliv_${enemyOf(f)}`] ?? 0;
  if (theirs > mine * 2 + 300 && mood !== 'FURIOUS') {
    line +=
      f === 'EMPIRE'
        ? L(' „A ještě něco: vidím vaše vozy jezdit na jih. Hodně vozů.“', " \"And one more thing: I see your wagons heading south. Many wagons.\"")
        : L(' „A ty povozy na sever… myslíte, že máme slepé hlídky?“', " \"And those carts heading north… do you think our patrols are blind?\"");
  }
  return line;
}
