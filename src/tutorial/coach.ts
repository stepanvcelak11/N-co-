// Guided trial game: a sequence of small objectives. Each step either waits for the
// player to do something (done) or for them to read and continue (manual).
import { FACTION_INFO } from '../engine/campaign';
import { CATALOG, WORKSHOP_INFO } from '../engine/catalog';
import { workshopOpen } from '../engine/tech';
import type { Faction, GameState } from '../engine/types';
import type { ViewId } from '../store/gameStore';

export interface CoachCtx {
  game: GameState;
  view: ViewId;
  dayReport: boolean;
  journal: boolean;
}

export interface CoachStep {
  id: string;
  title: string;
  text: (c: CoachCtx) => string;
  /** data-tut target to highlight */
  target?: (c: CoachCtx) => string | undefined;
  /** Completed when this returns true; steps without it need "Pokračovat". */
  done?: (c: CoachCtx) => boolean;
  /** Shown as a small chapter label above the title. */
  day?: number;
}

/** The side that is weaker right now (momentum × troops × morale). */
function underdog(g: GameState): Faction {
  const st = (f: Faction) => (1 + (g.factions[f].edge ?? 0)) * g.factions[f].troops * g.factions[f].morale;
  return st('EMPIRE') < st('ALLIANCE') ? 'EMPIRE' : 'ALLIANCE';
}
const signed = (g: GameState) => g.contracts.filter((x) => x.accepted && !x.express).length;
const endDay = (n: number, extra = ''): CoachStep => ({
  id: `end-day-${n}`,
  day: n,
  title: `Konec ${n}. dne`,
  text: () =>
    `${extra}Stiskněte „Ukončit den“ (nebo Enter). Pokud vás Hollis upozorní na nesplněné věci, přečtěte si je. Den můžete ukončit i tak.`,
  target: () => 'end-day',
  done: (c) => c.game.day > n,
});

/** Tavern candidates for a workshop that is open (or being researched) and has no master yet. */
const hireable = (g: GameState) =>
  g.masterPool.filter((m) => !g.workshops[m.specialty].masterId && (workshopOpen(g, m.specialty) || (!!g.tech?.researching && CATALOG[g.tech.researching.item].workshop === m.specialty)));
const bought = (g: GameState) => [...g.ledger.flatMap((l) => l.items), ...g.todayLedger.items].some((i) => i.label.startsWith('Nákup:'));

export const COACH: CoachStep[] = [
  // ───────────── Den 1: první zakázka
  {
    id: 'welcome',
    day: 1,
    title: 'Zkušební válka · 15 dní',
    text: () =>
      'Jsem mistr Hollis, účetní vaší rodiny. Tohle je zkrácená cvičná hra. Prvních pět dní ji projdeme spolu, krok za krokem a den po dni. Pak už to zvládnete sami. Kdykoli mě můžete sbalit tlačítkem ▾.',
  },
  {
    id: 'war',
    day: 1,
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
    day: 1,
    title: 'Do manufaktury',
    text: () => 'Klikněte vlevo na Manufakturu (nebo stiskněte klávesu 2).',
    target: () => 'nav-workshop',
    done: (c) => c.view === 'workshop',
  },
  {
    id: 'produce',
    day: 1,
    title: 'Zadejte první výrobu',
    text: () =>
      'Vyberte výrobek se štítkem POPTÁVKA, nechte kvalitu Standard a sabotáž Žádná. Chybí-li suroviny, klikněte na „Dokoupit“. Pak stiskněte „Zadat výrobu“. Pruhy útok/obrana ukazují, jak se výrobek dnes hodí do bitvy.',
    target: () => 'produce',
    done: (c) => Object.values(c.game.workshops).some((w) => w.queue.length > 0),
  },
  {
    id: 'go-diplomacy',
    day: 1,
    title: 'Za vyslanci',
    text: () => 'Výroba běží. Teď za zákazníky: otevřete Audienční síň (klávesa 3).',
    target: () => 'nav-diplomacy',
    done: (c) => c.view === 'diplomacy',
  },
  {
    id: 'sign',
    day: 1,
    title: 'Podepište zakázku slabšímu',
    text: (c) =>
      `Slabší je teď ${FACTION_INFO[underdog(c.game)].name}. Podepište jejich zakázku, nejlépe na to, co vyrábíte. Podepsaná zakázka vás zavazuje: když ji nesplníte, klesne důvěra. Nepodepsané nabídky vám může přebrat konkurence.`,
    target: (c) => (c.view === 'diplomacy' ? `sign-${underdog(c.game)}` : 'nav-diplomacy'),
    done: (c) => signed(c.game) > 0 || c.game.stats.batchesDelivered > 0,
  },
  {
    id: 'journal',
    day: 1,
    title: 'Zápisník',
    text: () =>
      'Hra má hodně součástek, proto máte Zápisník (📖 nahoře, klávesa J). V části „Na stole“ vidíte, co vám běží a co čeká. „Můj plán“ je váš seznam úkolů a „Co se stalo“ je historie posledních dní. Otevřete ho.',
    target: (c) => (c.journal ? undefined : 'journal'),
    done: (c) => c.journal,
  },
  {
    id: 'plan',
    day: 1,
    title: 'Napište si plán',
    text: () =>
      'Přepněte na „Můj plán“ a přidejte si úkol: vlastní text, nebo jeden z návrhů pod políčkem. Odškrtnutím úkol splníte. Plán se ukáže i v přehledu a číslo na ikoně 📖 vám připomene, co zbývá.',
    target: (c) => (c.journal ? 'journal-plan' : 'journal'),
    done: (c) => (c.game.notes ?? []).length > 0,
  },
  endDay(1, 'Zavřete zápisník. Večer se platí mzdy, dílny pracují a na frontě se bojuje. '),
  // ───────────── Den 2: hlášení, trh
  {
    id: 'report',
    day: 2,
    title: 'Ranní hlášení',
    text: () =>
      'Každé ráno uvidíte, co se stalo na frontě: posun přetahované a dva pruhy sil. Ikony v pruzích jsou zbraně v bitvě a zlatý proužek ukazuje, co pochází od vás. Zavřete hlášení tlačítkem „K práci“.',
    done: (c) => !c.dayReport && c.game.day >= 2,
  },
  {
    id: 'progress',
    day: 2,
    title: 'Výroba trvá dny',
    text: () =>
      'Kolik se dá vyrobit za den? Dílna 1. úrovně udělá jednu dávku 2 kusů (rozšířená ⇧ pak 3 a 4 kusy). Dávky jdou ve frontě za sebou, nejvýš 3. Na zakázku 4 kusů tedy zadejte 4 a hra je rozdělí na 2 dávky, tedy 2 dny. Kroužek u dílny ukazuje, kolik zbývá. U každé zakázky v Audienční síni uvidíte, jestli ji stihnete.',
    target: (c) => (c.view === 'workshop' ? undefined : 'nav-workshop'),
  },
  {
    id: 'research',
    day: 2,
    title: 'Rýsovna: nové recepty',
    text: (c) =>
      c.view === 'workshop'
        ? 'Zatím umíte jen čepele a halapartny. Další zbraně se vyvíjejí v záložce 🔬 Vývoj a první recept dílny ji otevře. Vývoj stojí zlato a pár dní a běží vedle výroby. Spusťte jeden vývoj, třeba Masti, které otevřou Alchymii.'
        : 'Zatím umíte jen dvě zbraně. Otevřete Manufakturu. V záložce 🔬 Vývoj (Rýsovna) se vyvíjejí nové recepty a s nimi i další dílny.',
    target: (c) => (c.view === 'workshop' ? 'tech-tab' : 'nav-workshop'),
    done: (c) => !c.game.tech || !!c.game.tech.researching || c.game.tech.known.length > 2,
  },
  {
    id: 'market',
    day: 2,
    title: 'Suroviny a trh',
    text: () =>
      'Otevřete Správu (klávesa 4) a kupte trochu surovin do zásoby. Ceny se hýbou podle toho, kdo drží doly a pánve. Velké nákupy cenu zvedají. Graf vpravo od suroviny ukazuje vývoj ceny.',
    target: (c) => (c.view === 'management' ? 'market' : 'nav-management'),
    done: (c) => bought(c.game),
  },
  endDay(2, 'Druhý den za vámi. '),
  // ───────────── Den 3: dodávka, mapa
  {
    id: 'deliver',
    day: 3,
    title: 'Dodejte zboží',
    text: (c) => {
      const g = c.game;
      const open = g.contracts.filter((x) => x.accepted && !x.express && x.delivered < x.qty);
      const ready = open.find((x) => g.stock.some((l) => l.itemId === x.itemId));
      if (ready) return `Zboží pro ${FACTION_INFO[ready.faction].short} je hotové ve skladu. V Audienční síni u zakázky klikněte na „Dodat“. Dodávka přinese zlato, důvěru a sílu armádě, která zboží dostane.`;
      const making = open.find((x) => Object.values(g.workshops).some((w) => w.queue.some((o) => o.itemId === x.itemId)));
      if (making) return 'Zboží na podepsanou zakázku se ještě vyrábí. Ukončete den a zkuste to zítra. Zápisník vám napíše „Můžete dodat“, až bude hotovo.';
      if (open.length) return 'Pozor: na podepsanou zakázku nic nevyrábíte! V Audienční síni u ní klikněte na „⚒ Vyrobit“. Hra vás přenese do dílny s nastaveným výrobkem.';
      return 'Nemáte žádnou podepsanou zakázku. V Audienční síni podepište nabídku slabší strany a pak u ní klikněte na „⚒ Vyrobit“.';
    },
    target: (c) => (c.view === 'diplomacy' ? 'deliver' : 'nav-diplomacy'),
    done: (c) => c.game.stats.batchesDelivered >= 1 || c.game.day >= 8,
  },
  {
    id: 'map',
    day: 3,
    title: 'Jak se daří frontě',
    text: () =>
      'Otevřete Mapu (klávesa 1). Uvidíte, kde se bojuje a kdo drží které území. Ve sloupcích stran najdete „Hybnost“: kdo dobývá, ten sílí. Proto je potřeba slabšího podpořit dřív, než se rozjede lavina.',
    target: (c) => (c.view === 'map' ? undefined : 'nav-map'),
    done: (c) => c.view === 'map',
  },
  {
    id: 'master',
    day: 3,
    title: 'Najměte mistra',
    text: (c) => {
      const open = hireable(c.game);
      if (!open.length) return 'V hostinci teď nesedí nikdo pro vaše otevřené dílny. Nevadí. Mistři přicházejí každých pár dní. Pokračujte.';
      return `Mistr zrychluje výrobu (a vývoj receptů v jeho dílně), ale chce mzdu a má své sympatie. Ve Správě v záložce Lidé čeká v hostinci mistr pro dílnu ${WORKSHOP_INFO[open[0].specialty].name}. Do zavřených dílen mistry zatím nenajímejte, nemají tam co dělat.`;
    },
    target: (c) => (c.view === 'management' ? 'staff' : 'nav-management'),
    done: (c) => c.game.masters.length >= 2 || !hireable(c.game).length,
  },
  endDay(3),
  // ───────────── Den 4: stinné páky
  {
    id: 'sabotage',
    day: 4,
    title: 'Stinná stránka řemesla',
    text: () =>
      'V konfigurátoru dílny můžete zboží tajně sabotovat: křehká slitina se v bitvě rozpadne a straně, která ji dostala, uškodí. Je to silná páka na vítěze, ale roste podezření. Když je podezření vysoké, přejímka sabotáž odhalí a zboží zabaví. Riziko 🔍 vidíte přímo na tlačítku Dodat.',
    target: (c) => (c.view === 'workshop' ? 'sabotage' : 'nav-workshop'),
  },
  {
    id: 'intel',
    day: 4,
    title: 'Zprávy, dluhopisy, konkurence',
    text: () =>
      'V Audienční síni na Pultu zpravodajství prodáváte zachycené zprávy, kupujete válečné dluhopisy a můžete v noci navštívit konkurenční Grimmovu slévárnu. To vše jsou další páky, kterými nakláníte válku.',
    target: (c) => (c.view === 'diplomacy' ? 'intel' : 'nav-diplomacy'),
  },
  {
    id: 'labourer',
    day: 4,
    title: 'Nádeník nakupuje za vás',
    text: () =>
      'Nebaví vás každý den kupovat suroviny? Ve Správě nahoře v Trhu najměte nádeníka. U každé suroviny mu nastavíte, kolik chcete mít ve skladu (✨ Navrhnout cíle to udělá za vás), a on každé ráno dokoupí rozdíl. Rezerva hlídá, aby neutratil poslední zlaťáky.',
    target: (c) => (c.view === 'management' ? 'labourer' : 'nav-management'),
    done: (c) => !c.game.labourer || c.game.labourer.hired,
  },
  {
    id: 'second',
    day: 4,
    title: 'Druhá zakázka',
    text: (c) =>
      `Válka se mezitím pohnula. Slabší je teď ${FACTION_INFO[underdog(c.game)].name}. Podepište další zakázku a zadejte na ni výrobu. Neutralita je o tom, že pomáháte tomu, kdo zrovna prohrává, ne jedné straně napořád.`,
    target: (c) => (c.view === 'diplomacy' ? `sign-${underdog(c.game)}` : 'nav-diplomacy'),
    done: (c) => signed(c.game) + c.game.stats.batchesDelivered >= 2,
  },
  endDay(4, 'Skoro hotovo. '),
  // ───────────── Den 5: ranní porada
  {
    id: 'review',
    day: 5,
    title: 'Ranní porada',
    text: () =>
      'Tohle dělejte každé ráno: otevřete Zápisník, projděte „Na stole“ a odškrtněte splněné úkoly v plánu. Pak víte přesně, co dnes udělat.',
    target: (c) => (c.journal ? undefined : 'journal'),
    done: (c) => c.journal,
  },
  {
    id: 'free',
    day: 5,
    title: 'Teď už sami',
    text: (c) =>
      `Vydržte do ${c.game.maxDays}. dne a nedovolte, aby padlo hlavní město. Sledujte ukazatel napětí a posilujte slabšího. Hodně štěstí. A pamatujte, že v pravé hře máte 45 dní.`,
    target: () => 'tension',
  },
];
