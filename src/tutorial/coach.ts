// Guided trial game: a sequence of small objectives. Each step either waits for the
// player to do something (done) or for them to read and continue (manual).
import { FACTION_INFO } from '../engine/campaign';
import { CATALOG, WORKSHOP_INFO } from '../engine/catalog';
import { workshopOpen } from '../engine/tech';
import type { Faction, GameState } from '../engine/types';
import type { ViewId } from '../store/gameStore';
import { L } from '../i18n';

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
  title: L(`Konec ${n}. dne`, `End of day ${n}`),
  text: () =>
    extra + L('Stiskněte „Ukončit den“ (nebo Enter). Pokud vás Hollis upozorní na nesplněné věci, přečtěte si je. Den můžete ukončit i tak.', 'Press "End day" (or Enter). If Hollis warns you about unfinished things, read them. You can end the day anyway.'),
  target: () => 'end-day',
  done: (c) => c.game.day > n,
});

/** Tavern candidates for a workshop that is open (or being researched) and has no master yet. */
const hireable = (g: GameState) =>
  g.masterPool.filter((m) => !g.workshops[m.specialty].masterId && (workshopOpen(g, m.specialty) || (!!g.tech?.researching && CATALOG[g.tech.researching.item].workshop === m.specialty)));
const bought = (g: GameState) => [...g.ledger.flatMap((l) => l.items), ...g.todayLedger.items].some((i) => (i.label.startsWith('Nákup:') || i.label.startsWith('Purchase:')));

export const COACH: CoachStep[] = [
  // ───────────── Den 1: první zakázka
  {
    id: 'welcome',
    day: 1,
    title: L('Zkušební válka · 15 dní', "Trial war · 15 days"),
    text: () =>
      L('Jsem mistr Hollis, účetní vaší rodiny. Tohle je zkrácená cvičná hra. Prvních pět dní ji projdeme spolu, krok za krokem a den po dni. Pak už to zvládnete sami. Kdykoli mě můžete sbalit tlačítkem ▾.', "I am Master Hollis, your family's accountant. This is a shortened practice game. We'll go through the first five days together, step by step and day by day. After that you'll manage on your own. You can fold me away any time with the ▾ button."),
  },
  {
    id: 'war',
    day: 1,
    title: L('Válka nezačíná vyrovnaně', "The war doesn't start even"),
    text: (c) => {
      const sc = c.game.scenario;
      const fav = sc ? FACTION_INFO[sc.favored].short : L('Jedna strana', 'One side');
      return (sc ? `${sc.title}. ` : '') + L(`${fav} má převahu. Ukazatel nahoře ukazuje, kam se válka naklání. Když nebudete dělat nic, silnější strana dobude hlavní město soupeře a vaše neutralita skončí. Vaším úkolem je posilovat slabšího.`, `${fav} has the upper hand. The meter at the top shows which way the war leans. If you do nothing, the stronger side will take the rival's capital and your neutrality ends. Your task is to strengthen the weaker side.`);
    },
    target: () => 'tension',
  },
  {
    id: 'go-workshop',
    day: 1,
    title: L('Do manufaktury', 'To the manufactory'),
    text: () => L('Klikněte vlevo na Manufakturu (nebo stiskněte klávesu 2).', "Click the Manufactory on the left (or press key 2)."),
    target: () => 'nav-workshop',
    done: (c) => c.view === 'workshop',
  },
  {
    id: 'produce',
    day: 1,
    title: L('Zadejte první výrobu', "Start your first production"),
    text: () =>
      L('Vyberte výrobek se štítkem POPTÁVKA, nechte kvalitu Standard a sabotáž Žádná. Chybí-li suroviny, klikněte na „Dokoupit“. Pak stiskněte „Zadat výrobu“. Pruhy útok/obrana ukazují, jak se výrobek dnes hodí do bitvy.', "Pick a product tagged IN DEMAND, leave quality at Standard and sabotage at None. If materials are missing, click \"Buy missing\". Then press \"Start production\". The attack/defence bars show how well the product suits today's battle."),
    target: () => 'produce',
    done: (c) => Object.values(c.game.workshops).some((w) => w.queue.length > 0),
  },
  {
    id: 'go-diplomacy',
    day: 1,
    title: L('Za vyslanci', 'To the envoys'),
    text: () => L('Výroba běží. Teď za zákazníky: otevřete Audienční síň (klávesa 3).', "Production is running. Now for customers: open the Audience Hall (key 3)."),
    target: () => 'nav-diplomacy',
    done: (c) => c.view === 'diplomacy',
  },
  {
    id: 'sign',
    day: 1,
    title: L('Podepište zakázku slabšímu', "Sign an order with the weaker side"),
    text: (c) =>
      L(`Slabší je teď ${FACTION_INFO[underdog(c.game)].name}. Podepište jejich zakázku, nejlépe na to, co vyrábíte. Podepsaná zakázka vás zavazuje: když ji nesplníte, klesne důvěra. Nepodepsané nabídky vám může přebrat konkurence.`, `The weaker side now is ${FACTION_INFO[underdog(c.game)].name}. Sign their order, ideally for what you are producing. A signed order binds you: if you fail it, trust drops. Unsigned offers may be taken by the competition.`),
    target: (c) => (c.view === 'diplomacy' ? `sign-${underdog(c.game)}` : 'nav-diplomacy'),
    done: (c) => signed(c.game) > 0 || c.game.stats.batchesDelivered > 0,
  },
  {
    id: 'journal',
    day: 1,
    title: L('Zápisník', "Journal"),
    text: () =>
      L('Hra má hodně součástek, proto máte Zápisník (📖 nahoře, klávesa J). V části „Na stole“ vidíte, co vám běží a co čeká. „Můj plán“ je váš seznam úkolů a „Co se stalo“ je historie posledních dní. Otevřete ho.', "The game has many moving parts, so you have a Journal (📖 at the top, key J). \"On the table\" shows what is running and what is waiting. \"My plan\" is your to-do list and \"What happened\" is the history of recent days. Open it."),
    target: (c) => (c.journal ? undefined : 'journal'),
    done: (c) => c.journal,
  },
  {
    id: 'plan',
    day: 1,
    title: L('Napište si plán', "Write yourself a plan"),
    text: () =>
      L('Přepněte na „Můj plán“ a přidejte si úkol: vlastní text, nebo jeden z návrhů pod políčkem. Odškrtnutím úkol splníte. Plán se ukáže i v přehledu a číslo na ikoně 📖 vám připomene, co zbývá.', "Switch to \"My plan\" and add a task: your own text, or one of the suggestions below the field. Ticking a task completes it. The plan also shows in the overview and the number on the 📖 icon reminds you what's left."),
    target: (c) => (c.journal ? 'journal-plan' : 'journal'),
    done: (c) => (c.game.notes ?? []).length > 0,
  },
  endDay(1, L('Zavřete zápisník. Večer se platí mzdy, dílny pracují a na frontě se bojuje. ', "Close the journal. In the evening wages are paid, workshops work and the front fights. ")),
  // ───────────── Den 2: hlášení, trh
  {
    id: 'report',
    day: 2,
    title: L('Ranní hlášení', "Morning report"),
    text: () =>
      L('Každé ráno uvidíte, co se stalo na frontě: posun přetahované a dva pruhy sil. Ikony v pruzích jsou zbraně v bitvě a zlatý proužek ukazuje, co pochází od vás. Zavřete hlášení tlačítkem „K práci“.', "Every morning you'll see what happened at the front: the shift of the tug-of-war and two strength bars. The icons in the bars are weapons in the battle and the gold strip shows what came from you. Close the report with \"To work\"."),
    done: (c) => !c.dayReport && c.game.day >= 2,
  },
  {
    id: 'progress',
    day: 2,
    title: L('Výroba trvá dny', "Production takes days"),
    text: () =>
      L('Kolik se dá vyrobit za den? Dílna 1. úrovně udělá jednu dávku 2 kusů (rozšířená ⇧ pak 3 a 4 kusy). Dávky jdou ve frontě za sebou, nejvýš 3. Na zakázku 4 kusů tedy zadejte 4 a hra je rozdělí na 2 dávky, tedy 2 dny. Kroužek u dílny ukazuje, kolik zbývá. U každé zakázky v Audienční síni uvidíte, jestli ji stihnete.', "How much can be made in a day? A level 1 workshop makes one batch of 2 pieces (expanded ⇧ then 3 and 4 pieces). Batches queue one after another, at most 3. For an order of 4 pieces enter 4 and the game splits it into 2 batches, i.e. 2 days. The ring on the workshop shows what's left. Every order in the Audience Hall shows whether you'll make it in time."),
    target: (c) => (c.view === 'workshop' ? undefined : 'nav-workshop'),
  },
  {
    id: 'research',
    day: 2,
    title: L('Rýsovna: nové recepty', "Drafting room: new recipes"),
    text: (c) =>
      c.view === 'workshop'
        ? L('Zatím umíte jen čepele a halapartny. Další zbraně se vyvíjejí v záložce 🔬 Vývoj a první recept dílny ji otevře. Vývoj stojí zlato a pár dní a běží vedle výroby. Spusťte jeden vývoj, třeba Masti, které otevřou Alchymii.', "So far you only know blades and halberds. Other weapons are developed in the 🔬 Research tab, and a workshop's first recipe opens that workshop. Research costs gold and a few days and runs alongside production. Start one research, e.g. Salves, which open Alchemy.")
        : L('Zatím umíte jen dvě zbraně. Otevřete Manufakturu. V záložce 🔬 Vývoj (Rýsovna) se vyvíjejí nové recepty a s nimi i další dílny.', "So far you only know two weapons. Open the Manufactory. In the 🔬 Research tab (drafting room) new recipes are developed, and with them more workshops."),
    target: (c) => (c.view === 'workshop' ? 'tech-tab' : 'nav-workshop'),
    done: (c) => !c.game.tech || !!c.game.tech.researching || c.game.tech.known.length > 2,
  },
  {
    id: 'market',
    day: 2,
    title: L('Suroviny a trh', 'Materials and market'),
    text: () =>
      L('Otevřete Správu (klávesa 4) a kupte trochu surovin do zásoby. Ceny se hýbou podle toho, kdo drží doly a pánve. Velké nákupy cenu zvedají. Graf vpravo od suroviny ukazuje vývoj ceny.', "Open Management (key 4) and buy some materials for stock. Prices move with who holds the mines and basins. Large purchases raise the price. The chart to the right of a material shows its price trend."),
    target: (c) => (c.view === 'management' ? 'market' : 'nav-management'),
    done: (c) => bought(c.game),
  },
  endDay(2, L('Druhý den za vámi. ', "Day two is behind you. ")),
  // ───────────── Den 3: dodávka, mapa
  {
    id: 'deliver',
    day: 3,
    title: L('Dodejte zboží', "Deliver the goods"),
    text: (c) => {
      const g = c.game;
      const open = g.contracts.filter((x) => x.accepted && !x.express && x.delivered < x.qty);
      const ready = open.find((x) => g.stock.some((l) => l.itemId === x.itemId));
      if (ready) return L(`Zboží pro ${FACTION_INFO[ready.faction].short} je hotové ve skladu. V Audienční síni u zakázky klikněte na „Dodat“. Dodávka přinese zlato, důvěru a sílu armádě, která zboží dostane.`, `The goods for ${FACTION_INFO[ready.faction].short} are ready in the warehouse. In the Audience Hall click "Deliver" on the order. A delivery brings gold, trust and strength to the army that gets the goods.`);
      const making = open.find((x) => Object.values(g.workshops).some((w) => w.queue.some((o) => o.itemId === x.itemId)));
      if (making) return L('Zboží na podepsanou zakázku se ještě vyrábí. Ukončete den a zkuste to zítra. Zápisník vám napíše „Můžete dodat“, až bude hotovo.', "The goods for the signed order are still being made. End the day and try tomorrow. The journal will say \"You can deliver\" when they're ready.");
      if (open.length) return L('Pozor: na podepsanou zakázku nic nevyrábíte! V Audienční síni u ní klikněte na „⚒ Vyrobit“. Hra vás přenese do dílny s nastaveným výrobkem.', "Careful: you're not producing anything for the signed order! In the Audience Hall click \"⚒ Make\" on it. The game takes you to the workshop with the product preset.");
      return L('Nemáte žádnou podepsanou zakázku. V Audienční síni podepište nabídku slabší strany a pak u ní klikněte na „⚒ Vyrobit“.', "You have no signed order. In the Audience Hall sign an offer from the weaker side, then click \"⚒ Make\" on it.");
    },
    target: (c) => (c.view === 'diplomacy' ? 'deliver' : 'nav-diplomacy'),
    done: (c) => c.game.stats.batchesDelivered >= 1 || c.game.day >= 8,
  },
  {
    id: 'map',
    day: 3,
    title: L('Jak se daří frontě', "How the front is doing"),
    text: () =>
      L('Otevřete Mapu (klávesa 1). Uvidíte, kde se bojuje a kdo drží které území. Ve sloupcích stran najdete „Hybnost“: kdo dobývá, ten sílí. Proto je potřeba slabšího podpořit dřív, než se rozjede lavina.', "Open the Map (key 1). You'll see where the fighting is and who holds which territory. In the side columns you'll find \"Momentum\": whoever conquers grows stronger. That's why the weaker side must be supported before an avalanche starts."),
    target: (c) => (c.view === 'map' ? undefined : 'nav-map'),
    done: (c) => c.view === 'map',
  },
  {
    id: 'daycard',
    day: 3,
    title: L('Ráz dne a úkoly dne', 'Day character and daily goals'),
    text: () =>
      L('Nahoře na Mapě je karta Dnešní den. Každý den má jiný ráz (trhový den, Grimmův konvoj, noc bez měsíce…), který na den ohne jedno pravidlo. Pod ním jsou tři úkoly dne s odměnou, vyplácí se večer. Vedou vás k nástrojům, které byste jinak minuli, třeba k noční návštěvě u konkurence.', 'At the top of the Map is the Today card. Every day has its own character (market day, Grimm\'s convoy, a moonless night…) that bends one rule for the day. Below it are three daily goals with a reward, paid in the evening. They lead you to tools you would otherwise miss, such as a night visit to the competition.'),
    target: (c) => (c.view === 'map' ? 'day-card' : 'nav-map'),
  },
  {
    id: 'master',
    day: 3,
    title: L('Najměte mistra', "Hire a master"),
    text: (c) => {
      const open = hireable(c.game);
      if (!open.length) return L('V hostinci teď nesedí nikdo pro vaše otevřené dílny. Nevadí. Mistři přicházejí každých pár dní. Pokračujte.', "Nobody in the tavern right now suits your open workshops. That's fine. Masters arrive every few days. Carry on.");
      return L(`Mistr zrychluje výrobu (a vývoj receptů v jeho dílně), ale chce mzdu a má své sympatie. Ve Správě v záložce Lidé čeká v hostinci mistr pro dílnu ${WORKSHOP_INFO[open[0].specialty].name}. Do zavřených dílen mistry zatím nenajímejte, nemají tam co dělat.`, `A master speeds up production (and recipe research in their workshop), but wants a wage and has their own sympathies. In Management, on the People tab, a master for the ${WORKSHOP_INFO[open[0].specialty].name} waits in the tavern. Don't hire masters for closed workshops yet, they'd have nothing to do.`);
    },
    target: (c) => (c.view === 'management' ? 'staff' : 'nav-management'),
    done: (c) => c.game.masters.length >= 2 || !hireable(c.game).length,
  },
  endDay(3),
  // ───────────── Den 4: stinné páky
  {
    id: 'sabotage',
    day: 4,
    title: L('Stinná stránka řemesla', "The dark side of the craft"),
    text: () =>
      L('V konfigurátoru dílny můžete zboží tajně sabotovat: křehká slitina se v bitvě rozpadne a straně, která ji dostala, uškodí. Je to silná páka na vítěze, ale roste podezření. Když je podezření vysoké, přejímka sabotáž odhalí a zboží zabaví. Riziko 🔍 vidíte přímo na tlačítku Dodat.', "In the workshop configurator you can secretly sabotage goods: a brittle alloy falls apart in battle and harms the side that received it. It's a strong lever against the winner, but suspicion grows. When suspicion is high, inspection uncovers the sabotage and confiscates the goods. You see the 🔍 risk right on the Deliver button."),
    target: (c) => (c.view === 'workshop' ? 'sabotage' : 'nav-workshop'),
  },
  {
    id: 'intel',
    day: 4,
    title: L('Zprávy, dluhopisy, konkurence', "Intelligence, bonds, competition"),
    text: () =>
      L('V Audienční síni na Pultu zpravodajství prodáváte zachycené zprávy, kupujete válečné dluhopisy a můžete v noci navštívit konkurenční Grimmovu slévárnu. To vše jsou další páky, kterými nakláníte válku.', "At the Intelligence desk in the Audience Hall you sell intercepted messages, buy war bonds and can pay a night visit to Grimm's rival foundry. These are further levers for tipping the war."),
    target: (c) => (c.view === 'diplomacy' ? 'intel' : 'nav-diplomacy'),
  },
  {
    id: 'labourer',
    day: 4,
    title: L('Nádeník nakupuje za vás', "A labourer shops for you"),
    text: () =>
      L('Nebaví vás každý den kupovat suroviny? Ve Správě nahoře v Trhu najměte nádeníka. U každé suroviny mu nastavíte, kolik chcete mít ve skladu (✨ Navrhnout cíle to udělá za vás), a on každé ráno dokoupí rozdíl. Rezerva hlídá, aby neutratil poslední zlaťáky.', "Tired of buying materials every day? Hire a labourer in the Market at the top of Management. For each material you set how much you want in stock (✨ Suggest targets does it for you), and every morning he buys the difference. The reserve makes sure he doesn't spend your last coins."),
    target: (c) => (c.view === 'management' ? 'labourer' : 'nav-management'),
    done: (c) => !c.game.labourer || c.game.labourer.hired,
  },
  {
    id: 'town',
    day: 4,
    title: L('Peníze bez hýbání válkou', 'Money without moving the war'),
    text: () =>
      L('V sekci Město (vlevo dole) jsou dva zdroje peněz, které frontu nemění. Městský trh: měšťané koupí pár kusů běžného zboží denně, poctivě nebo se šizením. Vlastní zdroje: důl, milíř nebo pila vám každé ráno samy přidají suroviny.', 'The Town section (bottom left) has two sources of money that never move the front. Town market: townsfolk buy a few pieces of everyday goods a day, honestly or with cheating. Own sites: a mine, kiln or sawmill adds materials every morning by itself.'),
    target: (c) => (c.view === 'town' ? undefined : 'nav-town'),
    done: (c) => c.view === 'town',
  },
  {
    id: 'second',
    day: 4,
    title: L('Druhá zakázka', "Second order"),
    text: (c) =>
      L(`Válka se mezitím pohnula. Slabší je teď ${FACTION_INFO[underdog(c.game)].name}. Podepište další zakázku a zadejte na ni výrobu. Neutralita je o tom, že pomáháte tomu, kdo zrovna prohrává, ne jedné straně napořád.`, `The war has moved meanwhile. The weaker side now is ${FACTION_INFO[underdog(c.game)].name}. Sign another order and start production for it. Neutrality means helping whoever is losing right now, not one side forever.`),
    target: (c) => (c.view === 'diplomacy' ? `sign-${underdog(c.game)}` : 'nav-diplomacy'),
    done: (c) => signed(c.game) + c.game.stats.batchesDelivered >= 2,
  },
  endDay(4, L('Skoro hotovo. ', 'Almost done. ')),
  // ───────────── Den 5: ranní porada
  {
    id: 'review',
    day: 5,
    title: L('Ranní porada', "Morning meeting"),
    text: () =>
      L('Tohle dělejte každé ráno: otevřete Zápisník, projděte „Na stole“ a odškrtněte splněné úkoly v plánu. Pak víte přesně, co dnes udělat.', "Do this every morning: open the Journal, go through \"On the table\" and tick off completed tasks in your plan. Then you know exactly what to do today."),
    target: (c) => (c.journal ? undefined : 'journal'),
    done: (c) => c.journal,
  },
  {
    id: 'free',
    day: 5,
    title: L('Teď už sami', "On your own now"),
    text: (c) =>
      L(`Vydržte do ${c.game.maxDays}. dne a nedovolte, aby padlo hlavní město. Sledujte ukazatel napětí a posilujte slabšího. Hodně štěstí. A pamatujte, že v pravé hře máte 45 dní.`, `Hold out until day ${c.game.maxDays} and don't let a capital fall. Watch the tension meter and support the weaker side. Good luck. And remember that the real game has 45 days.`),
    target: () => 'tension',
  },
];
