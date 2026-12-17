// Branching events. Each option mutates a draft state and returns an outcome text.
// Delayed consequences go through state.pendingEffects / state.flags (chains).
import { CATALOG, RESOURCE_INFO, lotName } from './catalog';
import { FACTION_INFO, enemyOf } from './campaign';
import { chance, pick, randInt } from './rng';
import { generateMaster } from './economy';
import { mutCreateIntel } from './espionage';
import type { Faction, GameState, Resource } from './types';
import { RESOURCES } from './types';

export interface EventOption {
  label: string;
  hint: string;
  available?: (s: GameState) => boolean;
  apply: (s: GameState) => string;
}

export interface GameEvent {
  id: string;
  title: string;
  art: string;
  text: (s: GameState) => string;
  condition: (s: GameState) => boolean;
  weight: (s: GameState) => number;
  cooldown: number;
  once?: boolean;
  options: EventOption[];
}

const pay = (s: GameState, amount: number, label: string) => {
  s.gold -= amount;
  s.todayLedger.expenses += amount;
  s.todayLedger.items.push({ label, amount: -amount });
};
const earn = (s: GameState, amount: number, label: string) => {
  s.gold += amount;
  s.todayLedger.income += amount;
  s.todayLedger.items.push({ label, amount });
};
const addSusp = (s: GameState, f: Faction, v: number) => {
  s.factions[f].suspicion = Math.max(0, Math.min(100, s.factions[f].suspicion + v));
};
const addTrust = (s: GameState, f: Faction, v: number) => {
  s.factions[f].trust = Math.max(0, Math.min(100, s.factions[f].trust + v));
};
const addMat = (s: GameState, r: Resource, v: number) => {
  s.materials[r] = Math.max(0, s.materials[r] + v);
};
const schedule = (s: GameState, inDays: number, kind: string, data?: Record<string, number | string>) => {
  s.pendingEffects.push({ day: s.day + inDays, kind, data });
};
const hasSabotagedStock = (s: GameState) => s.stock.some((l) => l.sabotage !== 'NONE');
const leadingFaction = (s: GameState): Faction =>
  s.operation.progress >= 0 ? s.operation.attacker : enemyOf(s.operation.attacker);

export const EVENTS: GameEvent[] = [
  {
    id: 'inquisitor',
    title: 'Královský inkvizitor',
    art: '⚖',
    cooldown: 8,
    condition: (s) => s.factions.EMPIRE.suspicion >= 35,
    weight: (s) => s.factions.EMPIRE.suspicion / 20,
    text: () =>
      'U brány stojí inkvizitor Otmar Hlas v černém plášti s pečetí Severní hvězdy. „Říká se, že vaše ocel praská na rozkaz. Ukažte mi knihy a sklad.“',
    options: [
      { label: 'Podplatit (400 zl.)', hint: '−15 podezření Impéria', available: (s) => s.gold >= 400, apply: (s) => { pay(s, 400, 'Úplatek inkvizitorovi'); addSusp(s, 'EMPIRE', -15); return 'Inkvizitor zastrčil měšec a odjel s poznámkou „bez nálezu“.'; } },
      {
        label: 'Otevřít sklad',
        hint: 'Riskantní, pokud skladujete sabotované šarže',
        apply: (s) => {
          if (hasSabotagedStock(s)) {
            addSusp(s, 'EMPIRE', 22);
            addTrust(s, 'EMPIRE', -8);
            return 'Inkvizitor rozlomil čepel o kovadlinu. Síra v lomu. „Zapamatuji si vás.“ (+22 podezření, −8 důvěry)';
          }
          addSusp(s, 'EMPIRE', -10);
          addTrust(s, 'EMPIRE', 6);
          return 'Sklad je čistý. Inkvizitor neochotně podepsal osvědčení o bezúhonnosti. (−10 podezření, +6 důvěry)';
        },
      },
      { label: 'Schovat se ve sklepě', hint: 'Odklad — vrátí se za 2 dny přísnější', apply: (s) => { schedule(s, 2, 'inquisitor_return'); return 'Učedník tvrdil, že jste u nemocné tety. Inkvizitor slíbil, že se vrátí.'; } },
    ],
  },
  {
    id: 'smugglers',
    title: 'Pašeráci z podsvětí',
    art: '🕯',
    cooldown: 6,
    condition: (s) => s.day >= 3,
    weight: () => 1,
    text: (s) => `Pod mostem čeká člun s nákladem síry a ledku. Převozník Šklíba chce ${s.prices.sulfur > 30 ? 'trojnásobek dluhu' : 'hotovost'} a žádné otázky.`,
    options: [
      { label: 'Koupit 10 síry (130 zl.)', hint: 'Levná síra, +4 podezření u obou', available: (s) => s.gold >= 130, apply: (s) => { pay(s, 130, 'Pašovaná síra'); addMat(s, 'sulfur', 10); addSusp(s, 'EMPIRE', 4); addSusp(s, 'ALLIANCE', 4); s.flags.smugglerFriend = (s.flags.smugglerFriend ?? 0) + 1; return 'Síra je ve sklepě. Celníci ale viděli člun.'; } },
      { label: 'Udat pašeráky hlídce', hint: '+5 důvěry u Aliance, pašeráci zapamatují', apply: (s) => { addTrust(s, 'ALLIANCE', 5); s.flags.smugglerEnemy = 1; return 'Přístavní hlídka pašeráky zatkla. Lyra vám poslala děkovný list. Podsvětí nezapomíná.'; } },
      { label: 'Odmítnout', hint: 'Bez následků', apply: () => 'Člun odplul do mlhy.' },
    ],
  },
  {
    id: 'strike',
    title: 'Stávka kovářských tovaryšů',
    art: '✊',
    cooldown: 12,
    condition: (s) => s.day >= 7 && s.masters.length >= 1,
    weight: (s) => (s.masters.some((m) => m.loyalty < 45) ? 2 : 0.6),
    text: () => 'Tovaryši zhasli výhně a sedí na kovadlinách. „Mzdy se platí v mědi, ale chléb stojí stříbro. Buď přidáte, nebo ať si zbraně kuje generál sám.“',
    options: [
      { label: 'Přidat (300 zl.)', hint: '+12 loajalita všech mistrů', available: (s) => s.gold >= 300, apply: (s) => { pay(s, 300, 'Vyrovnání stávky'); s.masters.forEach((m) => (m.loyalty = Math.min(100, m.loyalty + 12))); return 'Výhně znovu hoří. Tovaryši pijí na vaše zdraví.'; } },
      { label: 'Zlomit stávku', hint: '−20 loajalita, kovárna stojí 1 den', apply: (s) => { s.masters.forEach((m) => (m.loyalty = Math.max(0, m.loyalty - 20))); s.workshops.FORGE.blockedUntil = s.day + 1; s.flags.strikeBroken = 1; return 'Najatí rváči vyhnali stávkující. Kovárna den stojí a mistři si šeptají.'; } },
      { label: 'Vyjednat trvale vyšší mzdy', hint: 'Mzdy +8 zl./den, +6 loajalita', apply: (s) => { s.masters.forEach((m) => { m.dailyWage += 8; m.loyalty = Math.min(100, m.loyalty + 6); }); return 'Podepsána cechovní smlouva. Dražší, ale klidnější.'; } },
    ],
  },
  {
    id: 'frost_night',
    title: 'Ledová noc',
    art: '❄',
    cooldown: 7,
    condition: (s) => s.weatherForecast === 'FROST' || s.weather === 'FROST',
    weight: () => 2,
    text: () => 'Teplota padá. Kalicí vany zamrzají a dřevo puká. Bez vytápění se ráno nikdo nepostaví k výhni.',
    options: [
      { label: 'Topit dnem i nocí (6 uhlí)', hint: 'Výroba běží', available: (s) => s.materials.coal >= 6, apply: (s) => { addMat(s, 'coal', -6); return 'Dílna dýchá teplem. Učni spí u pecí.'; } },
      { label: 'Koupit palivo (160 zl.)', hint: 'Výroba běží', available: (s) => s.gold >= 160, apply: (s) => { pay(s, 160, 'Palivo na ledovou noc'); return 'Vozka přivezl náklad dřevěného uhlí za lichvářskou cenu.'; } },
      { label: 'Přečkat', hint: 'Celá výroba se zdrží o 1 den', apply: (s) => { Object.values(s.workshops).forEach((w) => (w.blockedUntil = Math.max(w.blockedUntil, s.day + 1))); return 'Ráno jsou vany ledové. Celá manufaktura stojí den.'; } },
    ],
  },
  {
    id: 'famine',
    title: 'Hlad v Železném Brodě',
    art: '🍞',
    cooldown: 10,
    condition: (s) => s.day >= 18,
    weight: (s) => (s.day > 25 ? 1.6 : 0.8),
    text: () => 'Obě armády rekvírují obilí. Na náměstí stojí fronty matek a v pekárnách není mouka. Rada města se dívá na vás — nejbohatšího muže Brodu.',
    options: [
      { label: 'Darovat chléb (500 zl.)', hint: '+5 důvěry u obou, +loajalita', available: (s) => s.gold >= 500, apply: (s) => { pay(s, 500, 'Chléb pro město'); addTrust(s, 'EMPIRE', 5); addTrust(s, 'ALLIANCE', 5); s.masters.forEach((m) => (m.loyalty = Math.min(100, m.loyalty + 8))); s.flags.breadGiver = 1; return 'Před dílnou se modlí za vaše zdraví. I vyslanci to slyšeli.'; } },
      { label: 'Prodat zásoby z vlastní spíže', hint: '+350 zl., −10 loajalita', apply: (s) => { earn(s, 350, 'Prodej obilí'); s.masters.forEach((m) => (m.loyalty = Math.max(0, m.loyalty - 10))); return 'Obilí prodáno za lichvářskou cenu. Vaši lidé to viděli.'; } },
      { label: 'Ignorovat', hint: '−6 loajalita', apply: (s) => { s.masters.forEach((m) => (m.loyalty = Math.max(0, m.loyalty - 6))); return 'Zavřeli jste okenice. Hlad je cizí starost.'; } },
    ],
  },
  {
    id: 'deserter',
    title: 'Dezertér v kůlně',
    art: '🪖',
    cooldown: 6,
    condition: (s) => s.operation.regroupDays === 0,
    weight: () => 1,
    text: (s) => {
      const f = enemyOf(leadingFaction(s));
      return `V kůlně se krčí zablácený voják se znakem ${FACTION_INFO[f].adj} armády. Třese se a nabízí, co ví o rozestavení svých.`;
    },
    options: [
      { label: 'Vyslechnout a ukrýt', hint: 'Získáte zpravodajský střípek', apply: (s) => { const f = enemyOf(leadingFaction(s)); const shard = mutCreateIntel(s, f, pick(s, ['pontoons', 'trebuchet', 'siege_ram', 'heavy_plate'] as const)); if (shard) shard.value += 100; addSusp(s, f, 3); return shard ? `Voják vykreslil uhlem mapu. Nový zpravodajský střípek: „${shard.text}“` : 'Voják toho moc nevěděl.'; } },
      { label: 'Vydat ho jeho armádě', hint: '+6 důvěry', apply: (s) => { const f = enemyOf(leadingFaction(s)); addTrust(s, f, 6); return `${FACTION_INFO[f].envoy} ${f === 'ALLIANCE' ? 'poděkovala' : 'poděkoval'}. Dezertéra oběsili u brány.`; } },
      { label: 'Najmout jako strážného', hint: '+1 stráž (18 zl./den, hlídá sklad)', apply: (s) => { s.guards += 1; return 'Muž se umyl a dostal halapartnu. Bojovat umí.'; } },
    ],
  },
  {
    id: 'warehouse_fire',
    title: 'Oheň ve skladu',
    art: '🔥',
    cooldown: 12,
    condition: (s) => s.stock.length > 0 && s.day >= 5,
    weight: (s) => (s.materials.sulfur > 15 ? 1.5 : 0.6) + (s.flags.smugglerEnemy ? 1 : 0),
    text: (s) => (s.flags.smugglerEnemy ? 'Ve skladu hoří — a u vrat leží pašerácký nůž. Podsvětí splácí dluh.' : 'Ze skladu se valí dým. Jiskra z alchymistické pece chytla sudy smoly.'),
    options: [
      { label: 'Zaplatit hasiče (220 zl.)', hint: 'Nic neshoří', available: (s) => s.gold >= 220, apply: (s) => { pay(s, 220, 'Hasičský cech'); return 'Cech hasičů zachránil sklad. Účet dorazil dřív než oni.'; } },
      {
        label: 'Hasit vlastními silami',
        hint: 'Shoří největší šarže (se 2+ strážemi jen polovina)',
        apply: (s) => {
          const lot = [...s.stock].sort((a, b) => b.qty * CATALOG[b.itemId].baseSellPrice - a.qty * CATALOG[a.itemId].baseSellPrice)[0];
          if (s.guards >= 2 && lot.qty >= 2) {
            const lost = Math.ceil(lot.qty / 2);
            lot.qty -= lost;
            return `Stráže vytvořily řetěz s vědry. Z šarže ${lotName(lot.itemId, lot.quality)} shořelo jen ${lost} ks.`;
          }
          s.stock = s.stock.filter((l) => l.id !== lot.id);
          return `Oheň uhašen, ale ${lotName(lot.itemId, lot.quality)} (${lot.qty} ks) shořela.${s.guards < 2 ? ' Se dvěma strážemi by se dalo zachránit víc.' : ''}`;
        },
      },
    ],
  },
  {
    id: 'night_thieves',
    title: 'Noční zloději',
    art: '🌙',
    cooldown: 7,
    condition: (s) => s.day >= 4 && s.guards < 2 && RESOURCES.reduce((a, r) => a + s.materials[r], 0) >= 12,
    weight: (s) => (s.guards === 0 ? 1.3 : 0.5),
    text: (s) =>
      s.guards === 1
        ? 'V noci se ke skladu připlížila parta zlodějů. Váš jediný strážný dva zahnal, ale ostatní stihli utéct s pytli surovin.'
        : 'Ráno je zámek skladu vypáčený a v prachu jsou stopy čtyř párů bot. Dílnu nikdo nehlídal.',
    options: [
      { label: 'Spočítat škody', hint: 'ztráta části surovin', apply: (s) => thieves(s, s.guards === 1 ? 0.12 : 0.25) },
      {
        label: 'Najmout 2 strážné (180 zl.)',
        hint: '+2 stráže, 18 zl./den každý, ztráta jen poloviny',
        available: (s) => s.gold >= 180,
        apply: (s) => {
          pay(s, 180, 'Žoldnéři — závdavek');
          s.guards += 2;
          return `${thieves(s, 0.12)} Nové stráže od dnešní noci hlídají vrata. Se 2 strážemi už se zloději neodváží.`;
        },
      },
    ],
  },
  {
    id: 'widow',
    title: 'Vdova z fronty',
    art: '🕯',
    cooldown: 10,
    condition: (s) => (s.flags.lastShatterDay ?? -99) >= s.day - 3,
    weight: () => 3,
    text: (s) => {
      const f = (s.flags.lastShatterFaction ?? 0) === 0 ? 'EMPIRE' : 'ALLIANCE';
      return `Před dílnou stojí žena v černém s ulomenou čepelí v ruce. Její muž sloužil u ${FACTION_INFO[f].adj} pluku. „Tohle je vaše značka. Tohle ho zabilo.“ Na náměstí se srocují lidé.`;
    },
    options: [
      { label: 'Odškodnit (300 zl.)', hint: 'Ticho, −5 podezření', available: (s) => s.gold >= 300, apply: (s) => { pay(s, 300, 'Odškodné vdově'); const f: Faction = (s.flags.lastShatterFaction ?? 0) === 0 ? 'EMPIRE' : 'ALLIANCE'; addSusp(s, f, -5); return 'Vdova odešla s měšcem a bez slova. Lidé se rozešli.'; } },
      { label: 'Popřít a nechat ji vyhodit', hint: '+10 podezření, −loajalita', apply: (s) => { const f: Faction = (s.flags.lastShatterFaction ?? 0) === 0 ? 'EMPIRE' : 'ALLIANCE'; addSusp(s, f, 10); s.masters.forEach((m) => (m.loyalty = Math.max(0, m.loyalty - 5))); return 'Stráž ženu odvlekla. Příběh už ale koluje po krčmách.'; } },
      { label: 'Svést to na padělatele značek', hint: '50 %: −8 podezření / +15', apply: (s) => { const f: Faction = (s.flags.lastShatterFaction ?? 0) === 0 ? 'EMPIRE' : 'ALLIANCE'; if (chance(s, 0.5)) { addSusp(s, f, -8); return 'Vyhlásili jste odměnu za padělatele vaší značky. Lidé vám věří.'; } addSusp(s, f, 15); return 'Vyšetřovatel porovnal raznice. Jsou vaše. (+15 podezření)'; } },
    ],
  },
  {
    id: 'mercenary',
    title: 'Kapitán žoldnéřů',
    art: '🛡',
    cooldown: 9,
    condition: (s) => s.day >= 6,
    weight: (s) => (Math.max(s.factions.EMPIRE.suspicion, s.factions.ALLIANCE.suspicion) > 50 ? 2.5 : 0.7),
    text: () => 'Jednooký kapitán Rorik s dvanácti chlapy nabízí ochranu dílny. „V téhle válce se dřív nebo později někdo přijde podívat i k vám.“',
    options: [
      { label: 'Najmout 3 strážné (250 zl.)', hint: '+3 stráže, 18 zl./den každý, sklad v bezpečí', available: (s) => s.gold >= 250, apply: (s) => { pay(s, 250, 'Žoldnéři — závdavek'); s.guards += 3; return 'Rorikovi muži obsadili střechy. Spíte klidněji.'; } },
      { label: 'Najmout 1 strážného (90 zl.)', hint: '+1 stráž', available: (s) => s.gold >= 90, apply: (s) => { pay(s, 90, 'Žoldnéř'); s.guards += 1; return 'Jeden z Rorikových chlapů zůstal.'; } },
      { label: 'Odmítnout', hint: '—', apply: () => 'Rorik pokrčil rameny. „Však vy si vzpomenete.“' },
    ],
  },
  {
    id: 'guild_tax',
    title: 'Cechmistr Brodu',
    art: '📜',
    cooldown: 14,
    condition: (s) => s.day >= 10 && s.gold > 1500,
    weight: () => 1,
    text: () => 'Cechmistr Aurel Váha přináší pergamen s pečetí: „Mimořádná válečná daň pro obranu svobodného města. Kdo neplatí, nakupuje na trhu jako cizinec.“',
    options: [
      { label: 'Zaplatit (400 zl.)', hint: 'Bez následků', available: (s) => s.gold >= 400, apply: (s) => { pay(s, 400, 'Cechovní daň'); s.flags.guildFriend = 1; return 'Cech vás zapsal jako ctihodného měšťana.'; } },
      { label: 'Odmítnout', hint: 'Ceny surovin +25 % na 4 dny', apply: (s) => { s.marketBlockedUntil = s.day + 4; return 'Kupci na trhu vám najednou účtují „cizinecký“ příplatek.'; } },
    ],
  },
  {
    id: 'bank_loan',
    title: 'Bankovní dům Vorlů',
    art: '🏦',
    cooldown: 15,
    once: false,
    condition: (s) => s.gold < 900 && s.day >= 4 && !s.flags.loanActive,
    weight: () => 2,
    text: () => 'Bankéř Izák Vorel rovná na stole mince. „2 000 zlatých dnes, 2 600 za deset dní. Válka je pro bankéře nejjistější investice.“',
    options: [
      { label: 'Přijmout úvěr', hint: '+2000 zl., za 10 dní −2600', apply: (s) => { earn(s, 2000, 'Úvěr Vorlů'); s.flags.loanActive = 1; schedule(s, 10, 'loan_due', { amount: 2600 }); return 'Smlouva podepsána. Vorel se usmívá jako kat.'; } },
      { label: 'Odmítnout', hint: '—', apply: () => 'Vorel zavřel truhlu. „Ještě se uvidíme.“' },
    ],
  },
  {
    id: 'spy_apprentice',
    title: 'Špeh mezi učni',
    art: '👁',
    cooldown: 9,
    condition: (s) => Math.max(s.factions.EMPIRE.suspicion, s.factions.ALLIANCE.suspicion) >= 30,
    weight: () => 1.4,
    text: (s) => {
      const f: Faction = s.factions.EMPIRE.suspicion >= s.factions.ALLIANCE.suspicion ? 'EMPIRE' : 'ALLIANCE';
      return `Učeň Tobiáš si v noci opisuje knihu zakázek. U jeho slamníku leží pečeť ${FACTION_INFO[f].adj} tajné služby.`;
    },
    options: [
      { label: 'Vyhodit ho', hint: '+5 podezření (zpráva odejde)', apply: (s) => { const f: Faction = s.factions.EMPIRE.suspicion >= s.factions.ALLIANCE.suspicion ? 'EMPIRE' : 'ALLIANCE'; addSusp(s, f, 5); return 'Tobiáš zmizel. Jeho poslední zpráva ale jistě odešla.'; } },
      { label: 'Krmit ho falešnými knihami', hint: '−12 podezření, po 4 dnech riziko', apply: (s) => { const f: Faction = s.factions.EMPIRE.suspicion >= s.factions.ALLIANCE.suspicion ? 'EMPIRE' : 'ALLIANCE'; addSusp(s, f, -12); schedule(s, 4, 'spy_check', { faction: f }); return 'Druhá účetní kniha je hotová. Tobiáš pilně opisuje lži.'; } },
      { label: 'Zaplatit mu, ať pracuje pro vás (200 zl.)', hint: 'Zpravodajský střípek', available: (s) => s.gold >= 200, apply: (s) => { pay(s, 200, 'Dvojitý agent'); const f: Faction = s.factions.EMPIRE.suspicion >= s.factions.ALLIANCE.suspicion ? 'EMPIRE' : 'ALLIANCE'; const sh = mutCreateIntel(s, f, 'cipher_wheels'); return sh ? `Tobiáš přinesl klíč šifer: „${sh.text}“` : 'Tobiáš přísahal věrnost. Zatím nic nepřinesl.'; } },
    ],
  },
  {
    id: 'ceremonial_sword',
    title: 'Meč pro generála',
    art: '⚔',
    cooldown: 30,
    once: true,
    condition: (s) => s.factions.EMPIRE.trust >= 60,
    weight: () => 1.5,
    text: () => 'Generál Vane si objednává slavnostní meč k výročí bitvy u Černého jezu. „Chci čepel, na kterou se bude dívat císař. Platím ctí, ne zlatem.“',
    options: [
      { label: 'Vykovat (8 železa, 4 uhlí)', hint: '+12 důvěry Impéria', available: (s) => s.materials.iron >= 8 && s.materials.coal >= 4, apply: (s) => { addMat(s, 'iron', -8); addMat(s, 'coal', -4); addTrust(s, 'EMPIRE', 12); addTrust(s, 'ALLIANCE', -3); return 'Vane meč políbil. Lyra o tom prý ví — a mračí se.'; } },
      { label: 'Zdvořile odmítnout', hint: '−4 důvěry Impéria', apply: (s) => { addTrust(s, 'EMPIRE', -4); return '„Chápu. Obchodník je vždy jen obchodník.“'; } },
    ],
  },
  {
    id: 'refugee_children',
    title: 'Lyřina prosba',
    art: '⚓',
    cooldown: 30,
    once: true,
    condition: (s) => s.factions.ALLIANCE.trust >= 55 && s.day >= 8,
    weight: () => 1.5,
    text: () => 'Komisařka Lyra přichází bez doprovodu. „Z bažin utíkají sirotci horníků. Potřebuji 6 kusů zateplené výstroje — zadarmo. Jednou to Aliance splatí.“',
    options: [
      { label: 'Darovat výstroj (6 kůže, 2 dřevo)', hint: '+12 důvěry Aliance, slib protislužby', available: (s) => s.materials.leather >= 6 && s.materials.wood >= 2, apply: (s) => { addMat(s, 'leather', -6); addMat(s, 'wood', -2); addTrust(s, 'ALLIANCE', 12); s.flags.lyraDebt = 1; return 'Lyra vám stiskla ruku. Poprvé bez rukavice.'; } },
      { label: 'Nabídnout za poloviční cenu', hint: '+4 důvěry, +150 zl.', apply: (s) => { earn(s, 150, 'Výstroj pro sirotky'); addTrust(s, 'ALLIANCE', 4); return '„Obchodník,“ řekla tiše. Ale zaplatila.'; } },
      { label: 'Odmítnout', hint: '−6 důvěry Aliance', apply: (s) => { addTrust(s, 'ALLIANCE', -6); return 'Lyra odešla bez rozloučení.'; } },
    ],
  },
  {
    id: 'border_caravan',
    title: 'Karavana na hranici',
    art: '🐂',
    cooldown: 8,
    condition: (s) => s.day >= 4,
    weight: () => 0.9,
    text: (s) => `Váš povoz s ${s.materials.iron > 10 ? 'železem' : 'dřevem'} zadržela ${pick(s, ['imperiální', 'alianční'])} celní hlídka u brodu. Desátník žádá „poplatek za průjezd válečnou zónou“.`,
    options: [
      { label: 'Zaplatit clo (120 zl.)', hint: 'Dostanete 8 železa', available: (s) => s.gold >= 120, apply: (s) => { pay(s, 120, 'Clo'); addMat(s, 'iron', 8); return 'Desátník spočítal mince a zvedl závoru.'; } },
      { label: 'Objet přes bažiny', hint: '60 %: 8 železa + 4 dřevo / ztráta', apply: (s) => { if (chance(s, 0.6)) { addMat(s, 'iron', 8); addMat(s, 'wood', 4); return 'Povoz se protáhl bažinou i s nákladem dřeva navíc.'; } return 'Povoz zapadl a vozka utekl. Náklad je ztracen.'; } },
    ],
  },
  {
    id: 'dysentery',
    title: 'Úplavice v táborech',
    art: '⚕',
    cooldown: 10,
    condition: (s) => s.operation.extraDays > 0 || s.day >= 20,
    weight: () => 1.2,
    text: () => 'V zákopech u řeky řádí úplavice. Polní kurýři obou stran klepou na vaše dveře — kdo dostane masti a elixíry dřív?',
    options: [
      { label: 'Prodat Impériu (2 masti ze skladu → 2× cena)', hint: '+důvěra, −důvěra Aliance', available: (s) => s.stock.some((l) => l.itemId === 'field_medicine' && l.qty >= 2), apply: (s) => sellMedicine(s, 'EMPIRE') },
      { label: 'Prodat Alianci (2 masti ze skladu → 2× cena)', hint: '+důvěra, −důvěra Impéria', available: (s) => s.stock.some((l) => l.itemId === 'field_medicine' && l.qty >= 2), apply: (s) => sellMedicine(s, 'ALLIANCE') },
      { label: 'Poslat recept oběma', hint: '+4 důvěry u obou, spotřebuje až 4 síry', apply: (s) => { addMat(s, 'sulfur', -4); addTrust(s, 'EMPIRE', 4); addTrust(s, 'ALLIANCE', 4); return 'Vaše recepty kolují oběma tábory. Na chvíli jste světec.'; } },
    ],
  },
  {
    id: 'quality_test',
    title: 'Zkouška kvality',
    art: '🔨',
    cooldown: 7,
    condition: (s) => s.stats.sabotagedDelivered > 0,
    weight: (s) => 0.5 + s.stats.sabotagedDelivered * 0.15,
    text: (s) => {
      const f: Faction = s.factions.EMPIRE.suspicion >= s.factions.ALLIANCE.suspicion ? 'EMPIRE' : 'ALLIANCE';
      return `${FACTION_INFO[f].envoy} posílá zbrojmistra se zkušebním lisem. „Náhodný vzorek z vaší příští dodávky. Před svědky.“`;
    },
    options: [
      { label: 'Připravit čistý vzorek (2 železo, 1 uhlí)', hint: '−6 podezření', available: (s) => s.materials.iron >= 2 && s.materials.coal >= 1, apply: (s) => { addMat(s, 'iron', -2); addMat(s, 'coal', -1); const f: Faction = s.factions.EMPIRE.suspicion >= s.factions.ALLIANCE.suspicion ? 'EMPIRE' : 'ALLIANCE'; addSusp(s, f, -6); return 'Vzorek vydržel sto ran. Zbrojmistr odešel spokojen.'; } },
      { label: 'Nechat náhodu', hint: '50 %: +5 důvěry / +18 podezření', apply: (s) => { const f: Faction = s.factions.EMPIRE.suspicion >= s.factions.ALLIANCE.suspicion ? 'EMPIRE' : 'ALLIANCE'; if (chance(s, 0.5)) { addTrust(s, f, 5); return 'Vzorek byl poctivý. Štěstí přeje odvážným.'; } addSusp(s, f, 18); return 'Lis rozdrtil čepel jako sušenku. Svědci si to zapsali.'; } },
    ],
  },
  {
    id: 'peace_envoy',
    title: 'Tajný mírový posel',
    art: '🕊',
    cooldown: 12,
    condition: (s) => s.factions.EMPIRE.treasury < 2500 && s.factions.ALLIANCE.treasury < 2500,
    weight: () => 2,
    text: () => 'Starý opat z kláštera u mostu nabízí vaši sklepní síň pro tajné jednání vyjednavačů. „Obě pokladny jsou prázdné. Chybí jen někdo, kdo dá válce poslední postrčení.“',
    options: [
      { label: 'Hostit jednání (300 zl.)', hint: 'Obě pokladny −400, +5 důvěry', available: (s) => s.gold >= 300, apply: (s) => { pay(s, 300, 'Tajné jednání'); s.factions.EMPIRE.treasury -= 400; s.factions.ALLIANCE.treasury -= 400; addTrust(s, 'EMPIRE', 5); addTrust(s, 'ALLIANCE', 5); return 'Vyjednavači pili vaše víno a počítali dluhy. Válka zpomaluje.'; } },
      { label: 'Prodat informace o jednání', hint: '+400 zl., +10 podezření u obou', apply: (s) => { earn(s, 400, 'Informace o jednání'); addSusp(s, 'EMPIRE', 10); addSusp(s, 'ALLIANCE', 10); return 'Jestřábi obou stran vám zaplatili. Mír se oddálil.'; } },
      { label: 'Odmítnout', hint: '—', apply: () => 'Opat odešel se sklopenou hlavou.' },
    ],
  },
  {
    id: 'lab_explosion',
    title: 'Výbuch v laboratoři',
    art: '💥',
    cooldown: 12,
    condition: (s) => s.workshops.ALCHEMY.queue.length > 0 && s.materials.sulfur >= 6,
    weight: () => 0.8,
    text: () => 'Z alchymistické dílny se ozval tupý výbuch. Okna jsou vyražená a z díry ve střeše stoupá žlutý dým.',
    options: [
      { label: 'Zachránit lidi', hint: '−6 síry, alchymie stojí 1 den, +loajalita', apply: (s) => { addMat(s, 'sulfur', -6); s.workshops.ALCHEMY.blockedUntil = s.day + 1; s.masters.forEach((m) => (m.loyalty = Math.min(100, m.loyalty + 6))); return 'Vynesli jste popáleného učně v náručí. Mistři to neviděli poprvé — ale zapamatovali si to.'; } },
      { label: 'Zachránit zásoby', hint: 'Síra zachráněna, −10 loajalita', apply: (s) => { s.masters.forEach((m) => (m.loyalty = Math.max(0, m.loyalty - 10))); return 'Síra je v bezpečí. Učeň přišel o ruku.'; } },
    ],
  },
  {
    id: 'bard_song',
    title: 'Píseň o Železném pánovi',
    art: '🎻',
    cooldown: 20,
    once: true,
    condition: (s) => s.day >= 12,
    weight: () => 0.7,
    text: () => 'Potulný pěvec Jarmil skládá píseň o „pánovi, co kove oběma stranám“. Ptá se, jakou roli v ní chcete hrát.',
    options: [
      { label: 'Patriot Brodu (150 zl.)', hint: '+4 důvěry u obou', available: (s) => s.gold >= 150, apply: (s) => { pay(s, 150, 'Mecenášství'); addTrust(s, 'EMPIRE', 4); addTrust(s, 'ALLIANCE', 4); return 'Píseň se zpívá v obou táborech. Jste hrdina — prozatím.'; } },
      { label: 'Ať zpívá pravdu', hint: '+6 podezření u obou, +300 zl. (proslulost)', apply: (s) => { earn(s, 300, 'Noví zákazníci'); addSusp(s, 'EMPIRE', 6); addSusp(s, 'ALLIANCE', 6); return 'Pravda prodává. Noví kupci přišli, ale i noví zvědavci.'; } },
    ],
  },
  {
    id: 'wandering_master',
    title: 'Potulný mistr',
    art: '🧳',
    cooldown: 10,
    condition: (s) => s.masters.length < 4 && s.day >= 3,
    weight: () => 1,
    text: () => 'U brány stojí mistr s rancem nářadí a doporučujícím listem od cechu z dobytého města. Hledá práci a střechu.',
    options: [
      { label: 'Přidat do náborového seznamu', hint: 'Nový kandidát s vyšší loajalitou', apply: (s) => { const m = generateMaster(s); m.loyalty = Math.min(100, m.loyalty + 15); s.masterPool.push(m); return `${m.name} čeká v hostinci na vaše rozhodnutí (Správa → Personál).`; } },
      { label: 'Poslat pryč', hint: '—', apply: () => 'Mistr odešel na jih.' },
    ],
  },
  {
    id: 'mine_collapse',
    title: 'Závaly v dolech',
    art: '⛏',
    cooldown: 12,
    condition: (s) => s.operation.nodeId === 1 || s.operation.nodeId === 5,
    weight: () => 1.5,
    text: (s) => `Boje u ${s.operation.nodeId === 1 ? 'Železných dolů' : 'Uhelných pánví'} zavalily šachty. Ceny ${s.operation.nodeId === 1 ? 'železa' : 'uhlí'} letí vzhůru a překupníci krouží.`,
    options: [
      { label: 'Nakoupit do zásoby', hint: '+10 suroviny za 260 zl.', available: (s) => s.gold >= 260, apply: (s) => { pay(s, 260, 'Spekulativní nákup'); addMat(s, s.operation.nodeId === 1 ? 'iron' : 'coal', 10); return 'Sklad je plný, než ceny vylétly.'; } },
      { label: 'Spekulovat — prodat své zásoby', hint: 'Prodá 8 ks za 1.6× cenu', available: (s) => s.materials[s.operation.nodeId === 1 ? 'iron' : 'coal'] >= 8, apply: (s) => { const r: Resource = s.operation.nodeId === 1 ? 'iron' : 'coal'; addMat(s, r, -8); const v = Math.round(8 * s.prices[r] * 1.6); earn(s, v, 'Spekulace'); return `Prodáno za ${v} zl. Překupníci vás nenávidí.`; } },
      { label: 'Vyčkat', hint: '—', apply: () => 'Trh se uklidní. Nebo ne.' },
    ],
  },
];

function thieves(s: GameState, share: number): string {
  const lost: string[] = [];
  for (const r of RESOURCES) {
    const n = Math.floor(s.materials[r] * share);
    if (n <= 0) continue;
    s.materials[r] -= n;
    lost.push(`${RESOURCE_INFO[r].name} ${n}`);
  }
  return lost.length ? `Zmizelo: ${lost.join(', ')}.` : 'Nakonec nezmizelo nic podstatného.';
}

function sellMedicine(s: GameState, f: Faction): string {
  const lot = s.stock.find((l) => l.itemId === 'field_medicine' && l.qty >= 2)!;
  lot.qty -= 2;
  if (lot.qty <= 0) s.stock = s.stock.filter((l) => l.id !== lot.id);
  const v = CATALOG.field_medicine.baseSellPrice * 2 * 2;
  earn(s, v, `Masti → ${FACTION_INFO[f].short}`);
  s.factions[f].treasury -= v;
  s.factions[f].troops = Math.min(100, s.factions[f].troops + 4);
  addTrust(s, f, 6);
  addTrust(s, enemyOf(f), -4);
  return `${FACTION_INFO[f].short} zaplatila ${v} zl. Nemocní se zvedají. Druhá strana to nezapomene.`;
}

// ---- Rival syndicate events (Grimmova slévárna)
EVENTS.push(
  {
    id: 'rival_cartel',
    title: 'Nabídka starého Grimma',
    art: '🤝',
    cooldown: 40,
    once: true,
    condition: (s) => s.day >= 8 && s.rival.reputation >= 30 && !s.rival.cartel,
    weight: () => 1.4,
    text: (s) => `Ulrich Grimm, majitel slévárny za řekou, přichází s lahví pálenky. „Proč se přetahovat o stejné zakázky? Rozdělíme si trh a ceny půjdou nahoru. Obě armády zaplatí.“ Jeho slévárna už převzala ${s.rival.contractsTaken} vašich nabídek.`,
    options: [
      { label: 'Uzavřít kartel', hint: 'Ceny zakázek +8 %, Grimm bere o polovinu méně; riziko vyšetřování cechu', apply: (s) => { s.rival.cartel = true; schedule(s, 6 + randInt(s, 0, 6), 'cartel_inquiry'); return 'Připili jste si. Od zítřka obě armády platí víc — a nevědí proč.'; } },
      { label: 'Odmítnout', hint: 'Grimm +5 pověsti, zůstává soupeřem', apply: (s) => { s.rival.reputation = Math.min(100, s.rival.reputation + 5); return '„Škoda. Uvidíme, kdo vydrží déle.“'; } },
      { label: 'Udat Grimma cechu (200 zl.)', hint: 'Pověst Grimmů −20, ale +4 podezření u obou (cech se začne zajímat o zbrojíře)', available: (s) => s.gold >= 200, apply: (s) => { pay(s, 200, 'Udání u cechu'); s.rival.reputation = Math.max(0, s.rival.reputation - 20); addSusp(s, 'EMPIRE', 4); addSusp(s, 'ALLIANCE', 4); return 'Cech vyslal komisi do slévárny. Grimm vás teď nenávidí upřímně.'; } },
    ],
  },
  {
    id: 'cartel_inquiry',
    title: 'Cechovní vyšetřování kartelu',
    art: '📜',
    cooldown: 99,
    condition: (s) => s.rival.cartel && (s.flags.cartelInquiry ?? 0) > 0,
    weight: () => 40,
    text: () => 'Cechmistr Aurel Váha pokládá na stůl dva ceníky — váš a Grimmův. Jsou totožné do posledního groše. „Vysvětlíte mi to, nebo to vysvětlím vyslancům?“',
    options: [
      { label: 'Uplatit cech (450 zl.)', hint: 'Kartel trvá', available: (s) => s.gold >= 450, apply: (s) => { s.flags.cartelInquiry = 0; pay(s, 450, 'Mlčení cechu'); return 'Ceníky shořely v krbu cechovního domu.'; } },
      { label: 'Hodit vinu na Grimma', hint: 'Kartel končí, Grimm −25 pověsti, −4 důvěry u obou', apply: (s) => { s.flags.cartelInquiry = 0; s.rival.cartel = false; s.rival.reputation = Math.max(0, s.rival.reputation - 25); addTrust(s, 'EMPIRE', -4); addTrust(s, 'ALLIANCE', -4); return 'Grimm platí pokutu a vy jste „jen oběť jeho nátlaku“. Vyslanci tomu napůl věří.'; } },
      { label: 'Přiznat a rozpustit kartel', hint: 'Kartel končí, −8 důvěry u obou', apply: (s) => { s.flags.cartelInquiry = 0; s.rival.cartel = false; addTrust(s, 'EMPIRE', -8); addTrust(s, 'ALLIANCE', -8); return 'Vane i Lyra se o dohodě dozvěděli. Ceny se vrátily, důvěra ne.'; } },
    ],
  },
  {
    id: 'rival_poach',
    title: 'Grimm láká vašeho mistra',
    art: '🎣',
    cooldown: 10,
    condition: (s) => s.masters.length > 0 && s.rival.reputation >= 35 && !s.rival.cartel,
    weight: (s) => s.rival.reputation / 40,
    text: (s) => {
      const m = [...s.masters].sort((a, b) => a.loyalty - b.loyalty)[0];
      return `${m.name} ${m.female ? 'dostala' : 'dostal'} dopis s pečetí Grimmovy slévárny: dvojnásobná mzda a vlastní dílna. Ptá se, co ${m.female ? 'jí' : 'mu'} nabídnete vy.`;
    },
    options: [
      { label: 'Přeplatit (250 zl.)', hint: '+20 loajality', available: (s) => s.gold >= 250, apply: (s) => { const m = [...s.masters].sort((a, b) => a.loyalty - b.loyalty)[0]; pay(s, 250, `Protinabídka: ${m.name}`); m.loyalty = Math.min(100, m.loyalty + 20); return `${m.name} ${m.female ? 'roztrhala' : 'roztrhal'} Grimmův dopis.`; } },
      { label: 'Apelovat na věrnost', hint: 'Loajalita ≥ 50: zůstane (+5); jinak odejde ke Grimmovi', apply: (s) => { const m = [...s.masters].sort((a, b) => a.loyalty - b.loyalty)[0]; if (m.loyalty >= 50) { m.loyalty = Math.min(100, m.loyalty + 5); return `${m.name} zůstává. „Grimm leje šunt, mistře.“`; } s.masters = s.masters.filter((x) => x.id !== m.id); for (const w of Object.values(s.workshops)) if (w.masterId === m.id) w.masterId = null; s.rival.reputation = Math.min(100, s.rival.reputation + 8); return `${m.name} si ${m.female ? 'sbalila nářadí a odešla' : 'sbalil nářadí a odešel'} přes řeku. Grimm +8 pověsti.`; } },
    ],
  },
);

// Follow-up (chained) event: inquisitor returns angrier
EVENTS.push({
  id: 'inquisitor_return',
  title: 'Inkvizitor se vrací',
  art: '⚖',
  cooldown: 99,
  condition: (s) => (s.flags.inquisitorReturn ?? 0) > 0,
  weight: () => 50,
  text: () => 'Otmar Hlas se vrátil se šesti žoldáky. „Teta se uzdravila? Výborně. Teď mi ukážete všechno.“',
  options: [
    { label: 'Podplatit (700 zl.)', hint: '−10 podezření', available: (s) => s.gold >= 700, apply: (s) => { s.flags.inquisitorReturn = 0; pay(s, 700, 'Druhý úplatek'); addSusp(s, 'EMPIRE', -10); return 'Cena mlčení se zdvojnásobila. Ale mlčí.'; } },
    { label: 'Podrobit se prohlídce', hint: 'Nález sabotáže = +30 podezření', apply: (s) => { s.flags.inquisitorReturn = 0; if (hasSabotagedStock(s)) { addSusp(s, 'EMPIRE', 30); addTrust(s, 'EMPIRE', -10); return 'Našel vadné šarže. Odjel s vaším jménem na seznamu.'; } addTrust(s, 'EMPIRE', 8); addSusp(s, 'EMPIRE', -15); return 'Nic nenašel. Vane se vám omluvil dopisem.'; } },
  ],
});

// Chained: Lyra repays her debt when the Alliance is in trouble with you.
EVENTS.push({
  id: 'lyra_repays',
  title: 'Lyra splácí dluh',
  art: '⚓',
  cooldown: 99,
  once: true,
  condition: (s) => (s.flags.lyraDebt ?? 0) > 0 && s.factions.ALLIANCE.suspicion >= 40,
  weight: () => 8,
  text: () => 'Lyra přináší složku spisů. „Naše tajná služba vás sledovala. Tyto papíry se ztratily. Jsme si kvit.“',
  options: [{ label: 'Přijmout', hint: '−25 podezření Aliance', apply: (s) => { s.flags.lyraDebt = 0; addSusp(s, 'ALLIANCE', -25); return 'Spisy shořely v krbu. Dluh je splacen.'; } }],
});

export function getEvent(id: string): GameEvent | undefined {
  return EVENTS.find((e) => e.id === id);
}

/** Picks an event for today (or null). Mutates rng. */
export function rollEvent(s: GameState): string | null {
  if (s.day < 2 || s.lastStand || s.ending) return null;
  // Chains have priority
  const forced = EVENTS.filter((e) => e.weight(s) >= 8 && e.condition(s) && !(e.once && s.eventHistory[e.id]));
  if (forced.length) return forced[0].id;
  if (!chance(s, 0.42)) return null;
  const options = EVENTS.filter((e) => {
    if (e.once && s.eventHistory[e.id]) return false;
    const last = s.eventHistory[e.id];
    if (last !== undefined && s.day - last < e.cooldown) return false;
    return e.condition(s);
  }).map((e) => ({ item: e.id, weight: e.weight(s) }));
  if (!options.length) return null;
  let total = options.reduce((a, b) => a + b.weight, 0);
  let r = randInt(s, 0, 10000) / 10000 * total;
  for (const o of options) {
    r -= o.weight;
    if (r <= 0) return o.item;
  }
  total = 0;
  return options[options.length - 1].item;
}

// ---------------------------------------------------------------- momentum events
// The war has momentum (FactionState.edge); these events let the player lean on it.
const shiftEdgeE = (s: GameState, f: Faction, d: number) => {
  const fs = s.factions[f];
  fs.edge = Math.max(-0.3, Math.min(0.5, (fs.edge ?? 0) + d));
};
const strongSide = (s: GameState): Faction => ((s.factions.EMPIRE.edge ?? 0) >= (s.factions.ALLIANCE.edge ?? 0) ? 'EMPIRE' : 'ALLIANCE');

EVENTS.push(
  {
    id: 'war_council',
    title: 'Válečná rada v radnici',
    art: '🗺',
    cooldown: 12,
    condition: (s) => s.day >= 4,
    weight: (s) => 0.8 + Math.abs((s.factions.EMPIRE.edge ?? 0) - (s.factions.ALLIANCE.edge ?? 0)) * 4,
    text: (s) => {
      const st = strongSide(s);
      return `Městská rada svolala obchodníky. Vyslanec ${FACTION_INFO[enemyOf(st)].adj} strany se vás potichu ptá, kde má ${FACTION_INFO[st].short} slabá místa. Ví, že vaše vozy jezdí k oběma.`;
    },
    options: [
      {
        label: 'Prozradit zásobovací trasy silnějšího (+300 zl.)',
        hint: 'Slabší strana +5 % hybnosti, silnější +10 podezření',
        apply: (s) => {
          const st = strongSide(s);
          earn(s, 300, 'Válečná rada — „konzultace“');
          shiftEdgeE(s, enemyOf(st), 0.05);
          addSusp(s, st, 10);
          return `${FACTION_INFO[enemyOf(st)].envoy} si pečlivě ${enemyOf(st) === 'ALLIANCE' ? 'zapsala' : 'zapsal'} každou cestu. ${FACTION_INFO[st].short} ztratí v příštích dnech pár vozů.`;
        },
      },
      {
        label: 'Mluvit obecně a nic neprozradit',
        hint: 'Důvěra slabší strany −3',
        apply: (s) => {
          addTrust(s, enemyOf(strongSide(s)), -3);
          return 'Mluvili jste dlouho a neřekli nic. Vyslanec odchází zklamaný.';
        },
      },
      {
        label: 'Udat ho silnější straně',
        hint: 'Silnější: důvěra +6; slabší −8 a podezření +6',
        apply: (s) => {
          const st = strongSide(s);
          addTrust(s, st, 6);
          addTrust(s, enemyOf(st), -8);
          addSusp(s, enemyOf(st), 6);
          return `${FACTION_INFO[st].envoy} vám ${st === 'ALLIANCE' ? 'poslala' : 'poslal'} soudek vína. ${FACTION_INFO[enemyOf(st)].envoy} vám to nezapomene.`;
        },
      },
    ],
  },
  {
    id: 'new_general',
    title: 'Nový velitel',
    art: '🎖',
    cooldown: 15,
    condition: (s) => s.day >= 8 && Math.max(s.factions.EMPIRE.edge ?? 0, s.factions.ALLIANCE.edge ?? 0) > 0.12,
    weight: () => 1.1,
    text: (s) => {
      const st = strongSide(s);
      return `${FACTION_INFO[st].name} jmenovalo nového polního velitele, slavného dobyvatele pevností. Jeho pobočník se zastavil i u vás: velitel by rád ceremoniální meč od nejlepší dílny v Brodě.`;
    },
    options: [
      {
        label: 'Ukout mu meč (−8 železa, −4 uhlí)',
        hint: 'Silnější: důvěra +8, hybnost +3 %',
        available: (s) => s.materials.iron >= 8 && s.materials.coal >= 4,
        apply: (s) => {
          const st = strongSide(s);
          addMat(s, 'iron', -8);
          addMat(s, 'coal', -4);
          addTrust(s, st, 8);
          shiftEdgeE(s, st, 0.03);
          return 'Velitel meč pozvedl před nastoupenými pluky. Vaše jméno zní táborem.';
        },
      },
      {
        label: 'Šířit pomluvy o jeho minulosti (−150 zl.)',
        hint: '60 %: silnější −6 % hybnosti · jinak +12 podezření',
        available: (s) => s.gold >= 150,
        apply: (s) => {
          const st = strongSide(s);
          pay(s, 150, 'Pisálci a písničkáři');
          if (chance(s, 0.6)) {
            shiftEdgeE(s, st, -0.06);
            return 'Do týdne zpívá celý tábor o veliteli, který utekl od Šedého brodu. Autorita je ta tam.';
          }
          addSusp(s, st, 12);
          return 'Pisálka chytili a mluvil. Velitel ví, odkud vítr vane.';
        },
      },
      { label: 'Zdvořile odmítnout', hint: 'Silnější: důvěra −2', apply: (s) => { addTrust(s, strongSide(s), -2); return 'Pobočník odchází s kyselým úsměvem.'; } },
    ],
  },
  {
    id: 'camp_fever',
    title: 'Táborová horečka',
    art: '🤒',
    cooldown: 14,
    condition: (s) => s.day >= 6 && Math.max(s.factions.EMPIRE.edge ?? 0, s.factions.ALLIANCE.edge ?? 0) > 0.08,
    weight: () => 0.9,
    text: (s) => `V přeplněných táborech vítězné armády (${FACTION_INFO[strongSide(s)].short}) řádí horečka. Polní lékař žádá síru a kůže na mastě a obvazy, platí dobře.`,
    options: [
      {
        label: 'Prodat jim materiál (−4 síry, −3 kůže, +380 zl.)',
        hint: 'Silnější: +6 % vojska, důvěra +4',
        available: (s) => s.materials.sulfur >= 4 && s.materials.leather >= 3,
        apply: (s) => {
          const st = strongSide(s);
          addMat(s, 'sulfur', -4);
          addMat(s, 'leather', -3);
          earn(s, 380, 'Polní lazaret');
          s.factions[st].troops = Math.min(115, s.factions[st].troops + 6);
          addTrust(s, st, 4);
          return 'Horečka ustupuje. Vojáci, kteří přežijí, se vrátí do řad.';
        },
      },
      {
        label: 'Tvrdit, že nic nemáte',
        hint: 'Silnější: −8 % vojska, −4 % hybnosti',
        apply: (s) => {
          const st = strongSide(s);
          s.factions[st].troops = Math.max(30, s.factions[st].troops - 8);
          shiftEdgeE(s, st, -0.04);
          return 'Lékař odchází s prázdnýma rukama. Tábor tiše řídne.';
        },
      },
    ],
  },
  {
    id: 'volunteers',
    title: 'Dobrovolníci z Brodu',
    art: '✊',
    cooldown: 16,
    condition: (s) => s.day >= 5,
    weight: () => 0.8,
    text: (s) => {
      const weak = enemyOf(strongSide(s));
      return `Hrstka brodských tovaryšů chce narukovat k ${FACTION_INFO[weak].adj} armádě, „aby to nebylo tak nespravedlivé“. Potřebují výstroj, kterou si nemohou dovolit.`;
    },
    options: [
      {
        label: 'Vystrojit je (−300 zl.)',
        hint: 'Slabší: hybnost +4 %, důvěra +5 · silnější podezření +5',
        available: (s) => s.gold >= 300,
        apply: (s) => {
          const weak = enemyOf(strongSide(s));
          pay(s, 300, 'Výstroj dobrovolníků');
          shiftEdgeE(s, weak, 0.04);
          addTrust(s, weak, 5);
          addSusp(s, strongSide(s), 5);
          return 'Odcházeli s písní a ve vašich kabátech. Polovina se nevrátí, ale fronta se pohnula.';
        },
      },
      {
        label: 'Zakázat to vašim lidem',
        hint: 'Loajalita mistrů −4',
        apply: (s) => {
          for (const m of s.masters) m.loyalty = Math.max(0, m.loyalty - 4);
          return 'Tovaryši reptají. Ve výhni se dnes nezpívá.';
        },
      },
      { label: 'Nechat je jít bez pomoci', hint: '—', apply: () => 'Šli. S klacky a dobrou vůlí.' },
    ],
  },
  {
    id: 'harvest_festival',
    title: 'Svatojánské ohně',
    art: '🔥',
    cooldown: 20,
    once: true,
    condition: (s) => s.day >= 12 && s.masters.length >= 2,
    weight: () => 1,
    text: () => 'Brod slaví krátkou noc. Tovaryši se ptají, jestli manufaktura přispěje na sud piva a hudbu, jako za starého pána.',
    options: [
      {
        label: 'Uspořádat slavnost (−180 zl.)',
        hint: 'Všichni mistři +10 loajality',
        available: (s) => s.gold >= 180,
        apply: (s) => {
          pay(s, 180, 'Svatojánská slavnost');
          for (const m of s.masters) m.loyalty = Math.min(100, m.loyalty + 10);
          return 'Do rána se tančilo kolem výhně. Hanuš Kladivo prý zpíval.';
        },
      },
      { label: 'Válka nečeká', hint: 'Mistři −3 loajality', apply: (s) => { for (const m of s.masters) m.loyalty = Math.max(0, m.loyalty - 3); return 'Výhně hoří i o svátku.'; } },
    ],
  },
);
