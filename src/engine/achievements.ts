// Achievements: small goals across wars that reward trying a different style.
// Pure checks on a GameState; the store keeps the unlocked set in localStorage.
import { deedCount } from './legacy';
import type { GameState } from './types';
import { L } from '../i18n';

export interface Achievement {
  id: string;
  icon: string;
  title: string;
  text: string;
  /** true = may unlock mid-war; false = only checked when the war ends. */
  live?: boolean;
  check: (s: GameState, worth: number) => boolean;
}

const won = (s: GameState) => !!s.ending && !['ABYSS_TREASON', 'ABYSS_BANKRUPT', 'ABYSS_CAPITAL', 'COLD_FORGE', 'LAST_STAND_FALLEN', 'SURVIVOR', 'TRIAL_DONE'].includes(s.ending);

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'FIRST_WAR', icon: '⚔', title: L('První válka', 'First war'), text: L('Dohrajte celou válku (ne zkušební hru).', 'Play a whole war to its end (not the trial).'), check: (s) => !!s.ending && !s.tutorial },
  { id: 'CLEAN_HANDS', icon: '🕊', title: L('Čisté ruce', 'Clean hands'), text: L('Vyhrajte bez jediné sabotované dodávky.', 'Win without a single sabotaged delivery.'), check: (s) => won(s) && s.stats.sabotagedDelivered === 0 },
  { id: 'TYCOON', icon: '💰', title: L('Magnát', 'Magnate'), text: L('Konec: Válečný magnát.', 'Ending: War Magnate.'), check: (s) => s.ending === 'TYCOON' },
  { id: 'SHADOW', icon: '👑', title: L('Za trůnem', 'Behind the throne'), text: L('Konec: Stínový vládce.', 'Ending: Shadow Ruler.'), check: (s) => s.ending === 'SHADOW' },
  { id: 'PEACE', icon: '🕊', title: L('Mír z dílny', 'Peace from the workshop'), text: L('Konec: Architekt míru.', 'Ending: Architect of Peace.'), check: (s) => s.ending === 'PEACE' },
  { id: 'HERO', icon: '🎖', title: L('Kovář vítězství', 'Smith of Victory'), text: L('Konec: Kovář vítězství.', 'Ending: Smith of Victory.'), check: (s) => s.ending === 'HERO' },
  { id: 'PUPPETEER', icon: '🕯', title: L('Loutkář', 'Puppeteer'), text: L('Konec: Loutkář.', 'Ending: Puppeteer.'), check: (s) => s.ending === 'PUPPETEER' },
  { id: 'BARON', icon: '⛏', title: L('Železný baron', 'Iron Baron'), text: L('Konec: Železný baron.', 'Ending: Iron Baron.'), check: (s) => s.ending === 'BARON' },
  { id: 'LAST_STAND', icon: '🛡', title: L('Legenda Brodu', 'Legend of Ironford'), text: L('Přežijte poslední vzdor.', 'Survive the last stand.'), check: (s) => s.ending === 'LAST_STAND_SURVIVED' },
  { id: 'IRON_WILL', icon: '✊', title: L('Železná vůle', 'Iron will'), text: L('Vyhrajte na obtížnost Železná pěst.', 'Win on Iron Fist difficulty.'), check: (s) => won(s) && s.difficulty === 'IRON' },
  { id: 'RICH', icon: '✨', title: L('Třicet tisíc', 'Thirty thousand'), text: L('Mějte čisté jmění aspoň 30 000 zl.', 'Reach a net worth of at least 30,000 g.'), live: true, check: (_s, w) => w >= 30000 },
  { id: 'HERO_LETTER', icon: '📜', title: L('Dopis od generála', 'A letter from the general'), text: L('Vaše poctivé zboží rozhodne bitvu.', 'Your honest goods decide a battle.'), live: true, check: (s) => deedCount(s, 'HERO') > 0 },
  { id: 'SECRET_HAND', icon: '🗡', title: L('Neviditelná ruka', 'The invisible hand'), text: L('Armáda padne na vašem vadném zboží a nikdo to netuší.', 'An army falls on your faulty goods and nobody suspects.'), live: true, check: (s) => deedCount(s, 'SECRET') > 0 },
  { id: 'TOWN_FRIEND', icon: '🏘', title: L('Přítel Brodu', 'Friend of Ironford'), text: L('V krizi se postavte za město.', 'Stand with the town in its crisis.'), live: true, check: (s) => deedCount(s, 'TOWN') > 0 },
  { id: 'GRIMM_BREAKER', icon: '🌙', title: L('Noční směna', 'Night shift'), text: L('Zastavte Grimmovu slévárnu třikrát v jedné válce.', 'Stop the Grimm Foundry three times in one war.'), live: true, check: (s) => (s.flags.rivalHits ?? 0) >= 3 },
  { id: 'HAGGLER', icon: '⚖', title: L('Kupec z Brodu', 'Ironford trader'), text: L('Uspějte i ve třetím, nejtěžším kole smlouvání.', 'Succeed even in the third, hardest round of haggling.'), live: true, check: (s) => (s.flags.haggleTriple ?? 0) > 0 },
  { id: 'SMUGGLER', icon: '🏴', title: L('Přítel pašeráků', 'Friend of smugglers'), text: L('Doplňte 3 zakázky zbožím od pašeráků.', 'Fill 3 orders with smuggled goods.'), live: true, check: (s) => (s.flags.smuggled ?? 0) >= 3 },
  { id: 'RESCUER', icon: '🔥', title: L('Na hradbách', 'On the walls'), text: L('Vyslyšte volání o pomoc obleženého města.', 'Answer a besieged city’s call for help.'), live: true, check: (s) => (s.flags.pleasAnswered ?? 0) > 0 },
  { id: 'DAILY', icon: '☀', title: L('Výzva dne', 'Daily challenge'), text: L('Dohrajte výzvu dne.', 'Finish a daily challenge.'), check: (s) => !!s.ending && !!s.flags.dailyDate },
  { id: 'ENDLESS', icon: '∞', title: L('Stoletá válka', 'The hundred-day war'), text: L('Přežijte nekonečnou válku až do 100. dne.', 'Survive the endless war to day 100.'), check: (s) => !!s.endless && !!s.ending && s.day > s.maxDays && !s.ending.startsWith('ABYSS') },
];

/** Ids that this state unlocks now (not already in `have`). */
export function newAchievements(s: GameState, worth: number, have: ReadonlySet<string>): Achievement[] {
  if (s.tutorial) return [];
  return ACHIEVEMENTS.filter((a) => !have.has(a.id) && (a.live || s.ending) && a.check(s, worth));
}
