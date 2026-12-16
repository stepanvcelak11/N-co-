// Reactive envoy dialogue: Generál Vane (Empire) and Komisařka Lyra (Alliance).
import { NODES, enemyOf } from './campaign';
import type { Faction, GameState } from './types';

export type Mood = 'FURIOUS' | 'SUSPICIOUS' | 'DESPERATE' | 'TRIUMPHANT' | 'BROKE' | 'CORDIAL' | 'COLD';

export const MOOD_INFO: Record<Mood, { name: string; color: string }> = {
  FURIOUS: { name: 'Zuřivost', color: '#b84438' },
  SUSPICIOUS: { name: 'Podezíravost', color: '#d97724' },
  DESPERATE: { name: 'Zoufalství', color: '#d97724' },
  TRIUMPHANT: { name: 'Triumf', color: '#d4a359' },
  BROKE: { name: 'Bankrot', color: '#8b909c' },
  CORDIAL: { name: 'Vřelost', color: '#388265' },
  COLD: { name: 'Chlad', color: '#8b909c' },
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
    '„Vaše jméno je na seznamu, obchodníku. Hned pod jménem kata.“',
    '„Zrada se v Impériu trestá kolem. Pomalým.“',
  ],
  SUSPICIOUS: [
    '„Moji zbrojíři našli v lomu čepele síru. Vysvětlete mi to. Pomalu.“',
    '„Kyrysníci u {N} umírali s vašimi pláty v rukou. Náhoda je slovo pro civilisty.“',
    '„Inkvizice se ptá. Já zatím mlčím. Zatím.“',
  ],
  BROKE: [
    '„Císařská pokladna je… dočasně omezena. Přijmete dluhopisy s císařskou pečetí.“',
    '„Platit budeme. Ve jménu koruny, ne v mincích.“',
  ],
  DESPERATE: [
    '„Linie u {N} se hroutí. Potřebuji ocel dnes, ne zítra. Cena nerozhoduje.“',
    '„Pokud padne {N}, padne i vaše neutralita. Pamatujte si to.“',
  ],
  TRIUMPHANT: [
    '„Aliance utíká od {N}. Kdo s námi kul, s námi bude hodovat.“',
    '„Prapory Severní hvězdy postupují. Vaše ocel zpívá.“',
  ],
  CORDIAL: [
    '„Vaše plátky drží. Moji muži o vás mluví jako o patronovi.“',
    '„Císař si přeje znát vaše jméno. Je to čest — a závazek.“',
  ],
  COLD: [
    '„Dodávky včas a bez otázek. To je vše, co od vás Impérium chce.“',
    '„Obchodník bez vlajky je obchodník bez ochrany. Zvažte to.“',
  ],
};

const LYRA: Record<Mood, string[]> = {
  FURIOUS: [
    '„Rada přístavu vyhlásila na vaši hlavu odměnu. Já jsem hlasovala pro.“',
    '„Prodával jste nám smrt v krabicích. Už ne.“',
  ],
  SUSPICIOUS: [
    '„Naši ranhojiči vytahují z ran třísky vašich kuší. Byly to vaše kuše, že?“',
    '„Účetnictví nelže. Lidé ano. Které z toho jste vy?“',
    '„U {N} nám praskly šarže. Mám to zapsané.“',
  ],
  BROKE: [
    '„Sbírka měšťanů je vyčerpaná. Nabízím úpis Svobodného přístavu — splatný po vítězství.“',
    '„Přístav platí směnkami. Kdo věří ve svobodu, věří i v naše papíry.“',
  ],
  DESPERATE: [
    '„Pokud {N} padne, přístav bude hořet do týdne. Potřebujeme vás.“',
    '„Jsem ochotná zaplatit cokoli. To byste neměl vědět, ale je to tak.“',
  ],
  TRIUMPHANT: [
    '„Impérium ustupuje od {N}! Svoboda má ostří a vy jste ho nabrousil.“',
    '„Dnes piju na vaše zdraví. Zítra zase počítám.“',
  ],
  CORDIAL: [
    '„Jste jediný v Brodu, komu věřím víc než své pečeti.“',
    '„Až skončí válka, Rada vám nabídne křeslo. Myslím to vážně.“',
  ],
  COLD: [
    '„Zakázky jsou na stole. Ceny jsou férové. Neočekávám vděčnost.“',
    '„Aliance obchoduje s každým. To ale neznamená, že každému věří.“',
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
        ? ' „A ještě něco: vidím vaše vozy jezdit na jih. Hodně vozů.“'
        : ' „A ty povozy na sever… myslíte, že máme slepé hlídky?“';
  }
  return line;
}
