// Guided trial game: a sequence of small objectives. Each step either waits for the
// player to do something (done) or for them to read and continue (manual).
import { FACTION_INFO } from '../engine/campaign';
import type { Faction, GameState } from '../engine/types';
import type { ViewId } from '../store/gameStore';

export interface CoachCtx {
  game: GameState;
  view: ViewId;
  dayReport: boolean;
}

export interface CoachStep {
  id: string;
  title: string;
  text: (c: CoachCtx) => string;
  /** data-tut target to highlight */
  target?: (c: CoachCtx) => string | undefined;
  /** Completed when this returns true; steps without it need "Pokračovat". */
  done?: (c: CoachCtx) => boolean;
}

function underdog(g: GameState): Faction {
  const fav = g.scenario?.favored ?? 'EMPIRE';
  return fav === 'EMPIRE' ? 'ALLIANCE' : 'EMPIRE';
}

const bought = (g: GameState) => [...g.ledger.flatMap((l) => l.items), ...g.todayLedger.items].some((i) => i.label.startsWith('Nákup:'));

export const COACH: CoachStep[] = [
  {
    id: 'welcome',
    title: 'Zkušební válka · 15 dní',
    text: () =>
      'Jsem mistr Hollis, účetní vaší rodiny. Tohle je zkrácená cvičná hra: provedu vás vším, co budete v pravé válce potřebovat. Kdykoli mě můžete sbalit tlačítkem ▾ nebo průvodce ukončit.',
  },
  {
    id: 'war',
    title: 'Válka nezačíná vyrovnaně',
    text: (c) => {
      const sc = c.game.scenario;
      const fav = sc ? FACTION_INFO[sc.favored].short : 'Jedna strana';
      return `${sc ? `${sc.title}. ` : ''}${fav} má převahu. Ukazatel nahoře ukazuje, kam se válka naklání. Když nebudete dělat nic, silnější strana dobude hlavní město soupeře a vaše neutralita skončí. Vaším úkolem je posilovat slabšího.`;
    },
    target: () => 'tension',
  },
  {
    id: 'go-workshop',
    title: 'Do manufaktury',
    text: () => 'Klikněte vlevo na Manufakturu (nebo stiskněte klávesu 2).',
    target: () => 'nav-workshop',
    done: (c) => c.view === 'workshop',
  },
  {
    id: 'produce',
    title: 'Zadejte první výrobu',
    text: () =>
      'Vyberte výrobek se štítkem POPTÁVKA, nechte kvalitu Standard a sabotáž Žádná. Chybí-li suroviny, klikněte na „Dokoupit“. Pak stiskněte „Zadat výrobu“. Pruhy útok/obrana ukazují, jak se výrobek dnes hodí do bitvy.',
    target: () => 'produce',
    done: (c) => Object.values(c.game.workshops).some((w) => w.queue.length > 0),
  },
  {
    id: 'go-diplomacy',
    title: 'Za vyslanci',
    text: () => 'Výroba běží. Teď za zákazníky: otevřete Audienční síň (klávesa 3).',
    target: () => 'nav-diplomacy',
    done: (c) => c.view === 'diplomacy',
  },
  {
    id: 'sign',
    title: 'Podepište zakázku slabšímu',
    text: (c) =>
      `Slabší je teď ${FACTION_INFO[underdog(c.game)].name}. Podepište jejich zakázku na to, co vyrábíte. Podepsaná zakázka vás zavazuje: když ji nesplníte, klesne důvěra. Nepodepsané nabídky vám může přebrat konkurence.`,
    target: (c) => (c.view === 'diplomacy' ? `sign-${underdog(c.game)}` : 'nav-diplomacy'),
    done: (c) => c.game.contracts.some((x) => x.accepted && !x.express) || c.game.stats.batchesDelivered > 0,
  },
  {
    id: 'end-day',
    title: 'Ukončete den',
    text: () => 'Večer se platí mzdy, dílny pracují a na frontě se bojuje. Stiskněte „Ukončit den“ (nebo Enter). Pokud vás Hollis na něco upozorní, klidně den ukončete i tak.',
    target: () => 'end-day',
    done: (c) => c.game.day >= 2,
  },
  {
    id: 'report',
    title: 'Ranní hlášení',
    text: () =>
      'Každé ráno uvidíte, co se stalo na frontě: posun přetahované a dva pruhy sil. Ikony v pruzích jsou zbraně v bitvě a zlatý proužek ukazuje, co pochází od vás. Zavřete hlášení tlačítkem „K práci“.',
    done: (c) => !c.dayReport && c.game.day >= 2,
  },
  {
    id: 'deliver',
    title: 'Dodejte zboží',
    text: () =>
      'Až bude výrobek hotový (kroužek v dílně se uzavře), objeví se ve skladu. V Audienční síni pak u zakázky klikněte na „Dodat“. Mezitím ukončujte dny. Dodávka přinese zlato, důvěru a sílu armádě, která zboží dostane.',
    target: (c) => (c.view === 'diplomacy' ? 'deliver' : 'nav-diplomacy'),
    done: (c) => c.game.stats.batchesDelivered >= 1,
  },
  {
    id: 'market',
    title: 'Suroviny a trh',
    text: () =>
      'Otevřete Správu (klávesa 4) a kupte trochu surovin. Ceny se hýbou podle toho, kdo drží doly a pánve. Velké nákupy cenu zvedají. Graf vpravo od suroviny ukazuje vývoj ceny.',
    target: (c) => (c.view === 'management' ? 'market' : 'nav-management'),
    done: (c) => bought(c.game),
  },
  {
    id: 'master',
    title: 'Najměte mistra',
    text: () =>
      'Ve Správě v záložce Lidé čekají v hostinci mistři. Mistr zrychluje výrobu, ale chce mzdu a má své sympatie. Barva rámečku portrétu prozrazuje, komu fandí. Najměte mistra do dílny, která ho nemá.',
    target: (c) => (c.view === 'management' ? 'staff' : 'nav-management'),
    done: (c) => c.game.masters.length >= 2,
  },
  {
    id: 'sabotage',
    title: 'Stinná stránka řemesla',
    text: () =>
      'V konfigurátoru dílny můžete zboží tajně sabotovat: křehká slitina se v bitvě rozpadne a straně, která ji dostala, uškodí. Je to silná páka na vítěze, ale roste podezření. Když je podezření vysoké, přejímka sabotáž odhalí a zboží zabaví. Riziko 🔍 vidíte přímo na tlačítku Dodat.',
    target: (c) => (c.view === 'workshop' ? 'sabotage' : 'nav-workshop'),
  },
  {
    id: 'intel',
    title: 'Zprávy, dluhopisy, konkurence',
    text: () =>
      'V Audienční síni na Pultu zpravodajství prodáváte zachycené zprávy, kupujete válečné dluhopisy a můžete v noci navštívit konkurenční Grimmovu slévárnu. To vše jsou další páky, kterými nakláníte válku.',
    target: (c) => (c.view === 'diplomacy' ? 'intel' : 'nav-diplomacy'),
  },
  {
    id: 'free',
    title: 'Teď už sami',
    text: (c) =>
      `Vydržte do ${c.game.maxDays}. dne a nedovolte, aby padlo hlavní město. Sledujte ukazatel napětí a posilujte slabšího. Hodně štěstí — a pamatujte: v pravé hře máte 45 dní.`,
    target: () => 'tension',
  },
];
