// Branching events. Each option mutates a draft state and returns an outcome text.
// Delayed consequences go through state.pendingEffects / state.flags (chains).
import { CATALOG, RESOURCE_INFO, lotName } from './catalog';
import { FACTION_INFO, enemyOf, nodes } from './campaign';
import { chance, pick, randInt } from './rng';
import { generateMaster } from './economy';
import { mutCreateIntel } from './espionage';
import type { Faction, GameState, Resource } from './types';
import { RESOURCES } from './types';
import { crisisDay, crisisKind, legacy } from './legacy';
import { L } from '../i18n';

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
  /** The war's one great crisis: shown with a red banner. */
  crisis?: boolean;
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
    title: L('Královský inkvizitor', "Royal Inquisitor"),
    art: '⚖',
    cooldown: 8,
    condition: (s) => s.factions.EMPIRE.suspicion >= 35,
    weight: (s) => s.factions.EMPIRE.suspicion / 20,
    text: () =>
      L('U brány stojí inkvizitor Otmar Hlas v černém plášti s pečetí Severní hvězdy. „Říká se, že vaše ocel praská na rozkaz. Ukažte mi knihy a sklad.“', "At the gate stands Inquisitor Otmar Hlas in a black cloak with the Northern Star seal. \"They say your steel breaks on command. Show me your books and your warehouse.\""),
    options: [
      { label: L('Podplatit (400 zl.)', "Bribe (400 g)"), hint: L('−15 podezření Impéria', "−15 Empire suspicion"), available: (s) => s.gold >= 400, apply: (s) => { pay(s, 400, L('Úplatek inkvizitorovi', "Bribe for the inquisitor")); addSusp(s, 'EMPIRE', -15); return L('Inkvizitor zastrčil měšec a odjel s poznámkou „bez nálezu“.', "The inquisitor pocketed the purse and rode off with a note: \"nothing found\"."); } },
      {
        label: L('Otevřít sklad', "Open the warehouse"),
        hint: L('Riskantní, pokud skladujete sabotované šarže', "Risky if you store sabotaged batches"),
        apply: (s) => {
          if (hasSabotagedStock(s)) {
            addSusp(s, 'EMPIRE', 22);
            addTrust(s, 'EMPIRE', -8);
            return L('Inkvizitor rozlomil čepel o kovadlinu. Síra v lomu. „Zapamatuji si vás.“ (+22 podezření, −8 důvěry)', "The inquisitor broke a blade on the anvil. Sulfur in the break. \"I will remember you.\" (+22 suspicion, −8 trust)");
          }
          addSusp(s, 'EMPIRE', -10);
          addTrust(s, 'EMPIRE', 6);
          return L('Sklad je čistý. Inkvizitor neochotně podepsal osvědčení o bezúhonnosti. (−10 podezření, +6 důvěry)', "The warehouse is clean. The inquisitor reluctantly signed a certificate of good conduct. (−10 suspicion, +6 trust)");
        },
      },
      { label: L('Schovat se ve sklepě', "Hide in the cellar"), hint: L('Odklad — vrátí se za 2 dny přísnější', "Postponed — returns in 2 days, stricter"), apply: (s) => { schedule(s, 2, 'inquisitor_return'); return L('Učedník tvrdil, že jste u nemocné tety. Inkvizitor slíbil, že se vrátí.', "The apprentice claimed you were visiting a sick aunt. The inquisitor promised to return."); } },
    ],
  },
  {
    id: 'smugglers',
    title: L('Pašeráci z podsvětí', "Smugglers from the Underworld"),
    art: '🕯',
    cooldown: 6,
    condition: (s) => s.day >= 3,
    weight: () => 1,
    text: (s) => L(`Pod mostem čeká člun s nákladem síry a ledku. Převozník Šklíba chce ${s.prices.sulfur > 30 ? 'trojnásobek dluhu' : 'hotovost'} a žádné otázky.`, `A boat loaded with sulfur and saltpetre waits under the bridge. Šklíba the ferryman wants ${s.prices.sulfur > 30 ? 'triple the debt' : 'cash'} and no questions.`),
    options: [
      { label: L('Koupit 10 síry (130 zl.)', "Buy 10 sulfur (130 g)"), hint: L('Levná síra, +4 podezření u obou', "Cheap sulfur, +4 suspicion with both"), available: (s) => s.gold >= 130, apply: (s) => { pay(s, 130, L('Pašovaná síra', "Smuggled sulfur")); addMat(s, 'sulfur', 10); addSusp(s, 'EMPIRE', 4); addSusp(s, 'ALLIANCE', 4); s.flags.smugglerFriend = (s.flags.smugglerFriend ?? 0) + 1; return L('Síra je ve sklepě. Celníci ale viděli člun.', "The sulfur is in the cellar. But the customs men saw the boat."); } },
      { label: L('Udat pašeráky hlídce', "Report the smugglers to the watch"), hint: L('+5 důvěry u Aliance, pašeráci zapamatují', "+5 Alliance trust, the smugglers will remember"), apply: (s) => { addTrust(s, 'ALLIANCE', 5); s.flags.smugglerEnemy = 1; return L('Přístavní hlídka pašeráky zatkla. Lyra vám poslala děkovný list. Podsvětí nezapomíná.', "The harbour watch arrested the smugglers. Lyra sent you a letter of thanks. The underworld does not forget."); } },
      { label: L('Odmítnout', "Refuse"), hint: L('Bez následků', "No consequences"), apply: () => L('Člun odplul do mlhy.', "The boat drifted off into the fog.") },
    ],
  },
  {
    id: 'strike',
    title: L('Stávka kovářských tovaryšů', "Journeymen Smiths' Strike"),
    art: '✊',
    cooldown: 12,
    condition: (s) => s.day >= 7 && s.masters.length >= 1,
    weight: (s) => (s.masters.some((m) => m.loyalty < 45) ? 2 : 0.6),
    text: () => L('Tovaryši zhasli výhně a sedí na kovadlinách. „Mzdy se platí v mědi, ale chléb stojí stříbro. Buď přidáte, nebo ať si zbraně kuje generál sám.“', "The journeymen put out the forges and sit on the anvils. \"Wages are paid in copper, but bread costs silver. Either you pay more, or let the general forge his own weapons.\""),
    options: [
      { label: L('Přidat (300 zl.)', "Pay more (300 g)"), hint: L('+12 loajalita všech mistrů', "+12 loyalty for all masters"), available: (s) => s.gold >= 300, apply: (s) => { pay(s, 300, L('Vyrovnání stávky', "Strike settlement")); s.masters.forEach((m) => (m.loyalty = Math.min(100, m.loyalty + 12))); return L('Výhně znovu hoří. Tovaryši pijí na vaše zdraví.', "The forges burn again. The journeymen drink to your health."); } },
      { label: L('Zlomit stávku', "Break the strike"), hint: L('−20 loajalita, kovárna stojí 1 den', "−20 loyalty, the forge stops for 1 day"), apply: (s) => { s.masters.forEach((m) => (m.loyalty = Math.max(0, m.loyalty - 20))); s.workshops.FORGE.blockedUntil = s.day + 1; s.flags.strikeBroken = 1; return L('Najatí rváči vyhnali stávkující. Kovárna den stojí a mistři si šeptají.', "Hired thugs drove off the strikers. The forge stands idle for a day and the masters whisper."); } },
      { label: L('Vyjednat trvale vyšší mzdy', "Negotiate permanently higher wages"), hint: L('Mzdy +8 zl./den, +6 loajalita', "Wages +8 g/day, +6 loyalty"), apply: (s) => { s.masters.forEach((m) => { m.dailyWage += 8; m.loyalty = Math.min(100, m.loyalty + 6); }); return L('Podepsána cechovní smlouva. Dražší, ale klidnější.', "A guild contract is signed. More expensive, but calmer."); } },
    ],
  },
  {
    id: 'frost_night',
    title: L('Ledová noc', "Freezing Night"),
    art: '❄',
    cooldown: 7,
    condition: (s) => s.day >= 31,
    weight: () => 2,
    text: () => L('Teplota padá. Kalicí vany zamrzají a dřevo puká. Bez vytápění se ráno nikdo nepostaví k výhni.', "The temperature is falling. Quenching tubs freeze and wood cracks. Without heating nobody will stand at the forge in the morning."),
    options: [
      { label: L('Topit dnem i nocí (6 uhlí)', "Heat day and night (6 coal)"), hint: L('Výroba běží', "Production continues"), available: (s) => s.materials.coal >= 6, apply: (s) => { addMat(s, 'coal', -6); return L('Dílna dýchá teplem. Učni spí u pecí.', "The workshop breathes warmth. Apprentices sleep by the furnaces."); } },
      { label: L('Koupit palivo (160 zl.)', "Buy fuel (160 g)"), hint: L('Výroba běží', "Production continues"), available: (s) => s.gold >= 160, apply: (s) => { pay(s, 160, L('Palivo na ledovou noc', "Fuel for the freezing night")); return L('Vozka přivezl náklad dřevěného uhlí za lichvářskou cenu.', "A carter brought a load of charcoal at a usurer's price."); } },
      { label: L('Přečkat', "Wait it out"), hint: L('Celá výroba se zdrží o 1 den', "All production is delayed by 1 day"), apply: (s) => { Object.values(s.workshops).forEach((w) => (w.blockedUntil = Math.max(w.blockedUntil, s.day + 1))); return L('Ráno jsou vany ledové. Celá manufaktura stojí den.', "In the morning the tubs are frozen. The whole manufactory stands still for a day."); } },
    ],
  },
  {
    id: 'famine',
    title: L('Hlad v Železném Brodě', "Famine in Ironford"),
    art: '🍞',
    cooldown: 10,
    condition: (s) => s.day >= 18,
    weight: (s) => (s.day > 25 ? 1.6 : 0.8),
    text: () => L('Obě armády rekvírují obilí. Na náměstí stojí fronty matek a v pekárnách není mouka. Rada města se dívá na vás — nejbohatšího muže Brodu.', "Both armies requisition grain. Mothers queue in the square and the bakeries have no flour. The town council looks at you — the richest person in Ironford."),
    options: [
      { label: L('Darovat chléb (500 zl.)', "Donate bread (500 g)"), hint: L('+5 důvěry u obou, +loajalita', "+5 trust with both, +loyalty"), available: (s) => s.gold >= 500, apply: (s) => { pay(s, 500, L('Chléb pro město', "Bread for the town")); addTrust(s, 'EMPIRE', 5); addTrust(s, 'ALLIANCE', 5); s.masters.forEach((m) => (m.loyalty = Math.min(100, m.loyalty + 8))); s.flags.breadGiver = 1; return L('Před dílnou se modlí za vaše zdraví. I vyslanci to slyšeli.', "People pray for your health outside the workshop. Even the envoys heard it."); } },
      { label: L('Prodat zásoby z vlastní spíže', "Sell supplies from your own pantry"), hint: L('+350 zl., −10 loajalita', '+350 g, −10 loyalty'), apply: (s) => { earn(s, 350, L('Prodej obilí', "Grain sale")); s.masters.forEach((m) => (m.loyalty = Math.max(0, m.loyalty - 10))); return L('Obilí prodáno za lichvářskou cenu. Vaši lidé to viděli.', "Grain sold at a usurer's price. Your people saw it."); } },
      { label: L('Ignorovat', "Ignore"), hint: L('−6 loajalita', '−6 loyalty'), apply: (s) => { s.masters.forEach((m) => (m.loyalty = Math.max(0, m.loyalty - 6))); return L('Zavřeli jste okenice. Hlad je cizí starost.', "You closed the shutters. Hunger is someone else's problem."); } },
    ],
  },
  {
    id: 'deserter',
    title: L('Dezertér v kůlně', "Deserter in the Shed"),
    art: '🪖',
    cooldown: 6,
    condition: (s) => s.operation.regroupDays === 0,
    weight: () => 1,
    text: (s) => {
      const f = enemyOf(leadingFaction(s));
      return L(`V kůlně se krčí zablácený voják se znakem ${FACTION_INFO[f].adj} armády. Třese se a nabízí, co ví o rozestavení svých.`, `A muddy soldier with the badge of the ${FACTION_INFO[f].adj} army cowers in the shed. He trembles and offers what he knows about his side's positions.`);
    },
    options: [
      { label: L('Vyslechnout a ukrýt', "Interrogate and hide him"), hint: L('Získáte zpravodajský střípek', "You gain an intelligence fragment"), apply: (s) => { const f = enemyOf(leadingFaction(s)); const shard = mutCreateIntel(s, f, pick(s, ['pontoons', 'trebuchet', 'siege_ram', 'heavy_plate'] as const)); if (shard) shard.value += 100; addSusp(s, f, 3); return shard ? L(`Voják vykreslil uhlem mapu. Nový zpravodajský střípek: „${shard.text}“`, `The soldier drew a map in charcoal. New intelligence fragment: "${shard.text}"`) : L('Voják toho moc nevěděl.', "The soldier didn't know much."); } },
      { label: L('Vydat ho jeho armádě', "Hand him over to his army"), hint: L('+6 důvěry', "+6 trust"), apply: (s) => { const f = enemyOf(leadingFaction(s)); addTrust(s, f, 6); return L(`${FACTION_INFO[f].envoy} ${f === 'ALLIANCE' ? 'poděkovala' : 'poděkoval'}. Dezertéra oběsili u brány.`, `${FACTION_INFO[f].envoy} thanked you. The deserter was hanged at the gate.`); } },
      { label: L('Najmout jako strážného', "Hire him as a guard"), hint: L('+1 stráž (18 zl./den, hlídá sklad)', "+1 guard (18 g/day, guards the warehouse)"), apply: (s) => { s.guards += 1; return L('Muž se umyl a dostal halapartnu. Bojovat umí.', "The man washed and got a halberd. He can fight."); } },
    ],
  },
  {
    id: 'warehouse_fire',
    title: L('Oheň ve skladu', "Fire in the Warehouse"),
    art: '🔥',
    cooldown: 12,
    condition: (s) => s.stock.length > 0 && s.day >= 5,
    weight: (s) => (s.materials.sulfur > 15 ? 1.5 : 0.6) + (s.flags.smugglerEnemy ? 1 : 0),
    text: (s) => (s.flags.smugglerEnemy ? L('Ve skladu hoří — a u vrat leží pašerácký nůž. Podsvětí splácí dluh.', "The warehouse is burning — and a smuggler's knife lies by the gate. The underworld is settling a debt.") : L('Ze skladu se valí dým. Jiskra z alchymistické pece chytla sudy smoly.', "Smoke pours from the warehouse. A spark from the alchemical furnace caught the pitch barrels.")),
    options: [
      { label: L('Zaplatit hasiče (220 zl.)', "Pay the firemen (220 g)"), hint: L('Nic neshoří', "Nothing burns"), available: (s) => s.gold >= 220, apply: (s) => { pay(s, 220, L('Hasičský cech', "Firemen's guild")); return L('Cech hasičů zachránil sklad. Účet dorazil dřív než oni.', "The firemen's guild saved the warehouse. The bill arrived before they did."); } },
      {
        label: L('Hasit vlastními silami', "Fight the fire yourselves"),
        hint: L('Shoří největší šarže (se 2+ strážemi jen polovina)', "The largest batch burns (only half with 2+ guards)"),
        apply: (s) => {
          const lot = [...s.stock].sort((a, b) => b.qty * CATALOG[b.itemId].baseSellPrice - a.qty * CATALOG[a.itemId].baseSellPrice)[0];
          if (s.guards >= 2 && lot.qty >= 2) {
            const lost = Math.ceil(lot.qty / 2);
            lot.qty -= lost;
            return L(`Stráže vytvořily řetěz s vědry. Z šarže ${lotName(lot.itemId, lot.quality)} shořelo jen ${lost} ks.`, `The guards formed a bucket chain. Only ${lost} pcs of ${lotName(lot.itemId, lot.quality)} burned.`);
          }
          s.stock = s.stock.filter((l) => l.id !== lot.id);
          return L(`Oheň uhašen, ale ${lotName(lot.itemId, lot.quality)} (${lot.qty} ks) shořela.${s.guards < 2 ? ' Se dvěma strážemi by se dalo zachránit víc.' : ''}`, `Fire put out, but ${lotName(lot.itemId, lot.quality)} (${lot.qty} pcs) burned.${s.guards < 2 ? ' With two guards more could have been saved.' : ''}`);
        },
      },
    ],
  },
  {
    id: 'night_thieves',
    title: L('Noční zloději', "Night Thieves"),
    art: '🌙',
    cooldown: 7,
    condition: (s) => s.day >= 4 && s.guards < 2 && RESOURCES.reduce((a, r) => a + s.materials[r], 0) >= 12,
    weight: (s) => (s.guards === 0 ? 1.3 : 0.5),
    text: (s) =>
      s.guards === 1
        ? L('V noci se ke skladu připlížila parta zlodějů. Váš jediný strážný dva zahnal, ale ostatní stihli utéct s pytli surovin.', "At night a gang of thieves crept up to the warehouse. Your only guard chased off two, but the others got away with sacks of materials.")
        : L('Ráno je zámek skladu vypáčený a v prachu jsou stopy čtyř párů bot. Dílnu nikdo nehlídal.', "In the morning the warehouse lock is forced and there are tracks of four pairs of boots in the dust. Nobody was guarding the workshop."),
    options: [
      { label: L('Spočítat škody', "Count the damage"), hint: L('ztráta části surovin', "lose part of the materials"), apply: (s) => thieves(s, s.guards === 1 ? 0.12 : 0.25) },
      {
        label: L('Najmout 2 strážné (180 zl.)', "Hire 2 guards (180 g)"),
        hint: L('+2 stráže, 18 zl./den každý, ztráta jen poloviny', "+2 guards, 18 g/day each, lose only half"),
        available: (s) => s.gold >= 180,
        apply: (s) => {
          pay(s, 180, L('Žoldnéři — závdavek', "Mercenaries — advance"));
          s.guards += 2;
          const t = thieves(s, 0.12);
          return L(`${t} Nové stráže od dnešní noci hlídají vrata. Se 2 strážemi už se zloději neodváží.`, `${t} New guards watch the gate from tonight. With 2 guards the thieves won't dare.`);
        },
      },
    ],
  },
  {
    id: 'widow',
    title: L('Vdova z fronty', "The Widow from the Front"),
    art: '🕯',
    cooldown: 10,
    condition: (s) => (s.flags.lastShatterDay ?? -99) >= s.day - 3,
    weight: () => 3,
    text: (s) => {
      const f = (s.flags.lastShatterFaction ?? 0) === 0 ? 'EMPIRE' : 'ALLIANCE';
      return L(`Před dílnou stojí žena v černém s ulomenou čepelí v ruce. Její muž sloužil u ${FACTION_INFO[f].adj} pluku. „Tohle je vaše značka. Tohle ho zabilo.“ Na náměstí se srocují lidé.`, `A woman in black stands outside the workshop with a broken blade in her hand. Her husband served in a ${FACTION_INFO[f].adj} regiment. "This is your mark. This killed him." People are gathering in the square.`);
    },
    options: [
      { label: L('Odškodnit (300 zl.)', "Compensate (300 g)"), hint: L('Ticho, −5 podezření', "Silence, −5 suspicion"), available: (s) => s.gold >= 300, apply: (s) => { pay(s, 300, L('Odškodné vdově', "Compensation for the widow")); const f: Faction = (s.flags.lastShatterFaction ?? 0) === 0 ? 'EMPIRE' : 'ALLIANCE'; addSusp(s, f, -5); return L('Vdova odešla s měšcem a bez slova. Lidé se rozešli.', "The widow left with the purse without a word. The people dispersed."); } },
      { label: L('Popřít a nechat ji vyhodit', "Deny it and have her thrown out"), hint: L('+10 podezření, −loajalita', "+10 suspicion, −loyalty"), apply: (s) => { const f: Faction = (s.flags.lastShatterFaction ?? 0) === 0 ? 'EMPIRE' : 'ALLIANCE'; addSusp(s, f, 10); s.masters.forEach((m) => (m.loyalty = Math.max(0, m.loyalty - 5))); return L('Stráž ženu odvlekla. Příběh už ale koluje po krčmách.', "The guards dragged the woman away. But the story is already going round the taverns."); } },
      { label: L('Svést to na padělatele značek', "Blame counterfeiters of your mark"), hint: L('50 %: −8 podezření / +15', "50 %: −8 suspicion / +15"), apply: (s) => { const f: Faction = (s.flags.lastShatterFaction ?? 0) === 0 ? 'EMPIRE' : 'ALLIANCE'; if (chance(s, 0.5)) { addSusp(s, f, -8); return L('Vyhlásili jste odměnu za padělatele vaší značky. Lidé vám věří.', "You posted a reward for whoever forges your mark. People believe you."); } addSusp(s, f, 15); return L('Vyšetřovatel porovnal raznice. Jsou vaše. (+15 podezření)', "The investigator compared the dies. They are yours. (+15 suspicion)"); } },
    ],
  },
  {
    id: 'mercenary',
    title: L('Kapitán žoldnéřů', "Mercenary Captain"),
    art: '🛡',
    cooldown: 9,
    condition: (s) => s.day >= 6,
    weight: (s) => (Math.max(s.factions.EMPIRE.suspicion, s.factions.ALLIANCE.suspicion) > 50 ? 2.5 : 0.7),
    text: () => L('Jednooký kapitán Rorik s dvanácti chlapy nabízí ochranu dílny. „V téhle válce se dřív nebo později někdo přijde podívat i k vám.“', "One-eyed Captain Rorik and twelve men offer to protect the workshop. \"In this war, sooner or later someone will come to take a look at you too.\""),
    options: [
      { label: L('Najmout 3 strážné (250 zl.)', "Hire 3 guards (250 g)"), hint: L('+3 stráže, 18 zl./den každý, sklad v bezpečí', "+3 guards, 18 g/day each, warehouse safe"), available: (s) => s.gold >= 250, apply: (s) => { pay(s, 250, L('Žoldnéři — závdavek', "Mercenaries — advance")); s.guards += 3; return L('Rorikovi muži obsadili střechy. Spíte klidněji.', "Rorik's men took the rooftops. You sleep more soundly."); } },
      { label: L('Najmout 1 strážného (90 zl.)', "Hire 1 guard (90 g)"), hint: L('+1 stráž', "+1 guard"), available: (s) => s.gold >= 90, apply: (s) => { pay(s, 90, L('Žoldnéř', "Mercenary")); s.guards += 1; return L('Jeden z Rorikových chlapů zůstal.', "One of Rorik's men stayed."); } },
      { label: L('Odmítnout', "Refuse"), hint: '—', apply: () => L('Rorik pokrčil rameny. „Však vy si vzpomenete.“', "Rorik shrugged. \"You'll remember me.\"") },
    ],
  },
  {
    id: 'guild_tax',
    title: L('Cechmistr Brodu', "The Ironford Guildmaster"),
    art: '📜',
    cooldown: 14,
    condition: (s) => s.day >= 10 && s.gold > 1500,
    weight: () => 1,
    text: () => L('Cechmistr Aurel Váha přináší pergamen s pečetí: „Mimořádná válečná daň pro obranu svobodného města. Kdo neplatí, nakupuje na trhu jako cizinec.“', "Guildmaster Aurel Váha brings a sealed parchment: \"Extraordinary war tax for the defence of the free city. Whoever doesn't pay buys at the market as a foreigner.\""),
    options: [
      { label: L('Zaplatit (400 zl.)', "Pay (400 g)"), hint: L('Bez následků', "No consequences"), available: (s) => s.gold >= 400, apply: (s) => { pay(s, 400, L('Cechovní daň', "Guild tax")); s.flags.guildFriend = 1; return L('Cech vás zapsal jako ctihodného měšťana.', "The guild registered you as an honourable burgher."); } },
      { label: L('Odmítnout', "Refuse"), hint: L('Ceny surovin +25 % na 4 dny', "Material prices +25 % for 4 days"), apply: (s) => { s.marketBlockedUntil = s.day + 4; return L('Kupci na trhu vám najednou účtují „cizinecký“ příplatek.', "Market traders suddenly charge you a \"foreigner's\" surcharge."); } },
    ],
  },
  {
    id: 'bank_loan',
    title: L('Bankovní dům Vorlů', "The Vorel Banking House"),
    art: '🏦',
    cooldown: 15,
    once: false,
    condition: (s) => s.gold < 900 && s.day >= 4 && !s.flags.loanActive,
    weight: () => 2,
    text: () => L('Bankéř Izák Vorel rovná na stole mince. „2 000 zlatých dnes, 2 600 za deset dní. Válka je pro bankéře nejjistější investice.“', "Banker Izák Vorel stacks coins on the table. \"2,000 gold today, 2,600 in ten days. War is a banker's safest investment.\""),
    options: [
      { label: L('Přijmout úvěr', "Accept the loan"), hint: L('+2000 zl., za 10 dní −2600', "+2000 g, −2600 in 10 days"), apply: (s) => { earn(s, 2000, L('Úvěr Vorlů', "Vorel loan")); s.flags.loanActive = 1; schedule(s, 10, 'loan_due', { amount: 2600 }); return L('Smlouva podepsána. Vorel se usmívá jako kat.', "The contract is signed. Vorel smiles like an executioner."); } },
      { label: L('Odmítnout', "Refuse"), hint: '—', apply: () => L('Vorel zavřel truhlu. „Ještě se uvidíme.“', "Vorel shut his chest. \"We'll meet again.\"") },
    ],
  },
  {
    id: 'spy_apprentice',
    title: L('Špeh mezi učni', "A Spy Among the Apprentices"),
    art: '👁',
    cooldown: 9,
    condition: (s) => Math.max(s.factions.EMPIRE.suspicion, s.factions.ALLIANCE.suspicion) >= 30,
    weight: () => 1.4,
    text: (s) => {
      const f: Faction = s.factions.EMPIRE.suspicion >= s.factions.ALLIANCE.suspicion ? 'EMPIRE' : 'ALLIANCE';
      return L(`Učeň Tobiáš si v noci opisuje knihu zakázek. U jeho slamníku leží pečeť ${FACTION_INFO[f].adj} tajné služby.`, `Apprentice Tobiáš copies the order book at night. By his straw mattress lies the seal of the ${FACTION_INFO[f].adj} secret service.`);
    },
    options: [
      { label: L('Vyhodit ho', "Throw him out"), hint: L('+5 podezření (zpráva odejde)', "+5 suspicion (the report goes out)"), apply: (s) => { const f: Faction = s.factions.EMPIRE.suspicion >= s.factions.ALLIANCE.suspicion ? 'EMPIRE' : 'ALLIANCE'; addSusp(s, f, 5); return L('Tobiáš zmizel. Jeho poslední zpráva ale jistě odešla.', "Tobiáš has vanished. But his last report surely went out."); } },
      { label: L('Krmit ho falešnými knihami', "Feed him false books"), hint: L('−12 podezření, po 4 dnech riziko', "−12 suspicion, risk after 4 days"), apply: (s) => { const f: Faction = s.factions.EMPIRE.suspicion >= s.factions.ALLIANCE.suspicion ? 'EMPIRE' : 'ALLIANCE'; addSusp(s, f, -12); schedule(s, 4, 'spy_check', { faction: f }); return L('Druhá účetní kniha je hotová. Tobiáš pilně opisuje lži.', "The second ledger is ready. Tobiáš diligently copies lies."); } },
      { label: L('Zaplatit mu, ať pracuje pro vás (200 zl.)', "Pay him to work for you (200 g)"), hint: L('Zpravodajský střípek', "Intelligence fragment"), available: (s) => s.gold >= 200, apply: (s) => { pay(s, 200, L('Dvojitý agent', "Double agent")); const f: Faction = s.factions.EMPIRE.suspicion >= s.factions.ALLIANCE.suspicion ? 'EMPIRE' : 'ALLIANCE'; const sh = mutCreateIntel(s, f, 'cipher_wheels'); return sh ? L(`Tobiáš přinesl klíč šifer: „${sh.text}“`, `Tobiáš brought a cipher key: "${sh.text}"`) : L('Tobiáš přísahal věrnost. Zatím nic nepřinesl.', "Tobiáš swore loyalty. He hasn't brought anything yet."); } },
    ],
  },
  {
    id: 'ceremonial_sword',
    title: L('Meč pro generála', "A Sword for the General"),
    art: '⚔',
    cooldown: 30,
    once: true,
    condition: (s) => s.factions.EMPIRE.trust >= 60,
    weight: () => 1.5,
    text: () => L('Generál Vane si objednává slavnostní meč k výročí bitvy u Černého jezu. „Chci čepel, na kterou se bude dívat císař. Platím ctí, ne zlatem.“', "General Vane orders a ceremonial sword for the anniversary of the battle at Black Weir. \"I want a blade the Emperor will look at. I pay in honour, not in gold.\""),
    options: [
      { label: L('Vykovat (8 železa, 4 uhlí)', "Forge it (8 iron, 4 coal)"), hint: L('+12 důvěry Impéria', "+12 Empire trust"), available: (s) => s.materials.iron >= 8 && s.materials.coal >= 4, apply: (s) => { addMat(s, 'iron', -8); addMat(s, 'coal', -4); addTrust(s, 'EMPIRE', 12); addTrust(s, 'ALLIANCE', -3); return L('Vane meč políbil. Lyra o tom prý ví — a mračí se.', "Vane kissed the sword. Lyra supposedly knows — and frowns."); } },
      { label: L('Zdvořile odmítnout', "Politely decline"), hint: L('−4 důvěry Impéria', "−4 Empire trust"), apply: (s) => { addTrust(s, 'EMPIRE', -4); return L('„Chápu. Obchodník je vždy jen obchodník.“', "\"I understand. A merchant is always just a merchant.\""); } },
    ],
  },
  {
    id: 'refugee_children',
    title: L('Lyřina prosba', "Lyra's Plea"),
    art: '⚓',
    cooldown: 30,
    once: true,
    condition: (s) => s.factions.ALLIANCE.trust >= 55 && s.day >= 8,
    weight: () => 1.5,
    text: () => L('Komisařka Lyra přichází bez doprovodu. „Z bažin utíkají sirotci horníků. Potřebuji 6 kusů zateplené výstroje — zadarmo. Jednou to Aliance splatí.“', "Commissioner Lyra comes without an escort. \"Miners' orphans are fleeing the marshes. I need 6 sets of insulated gear — for free. The Alliance will repay it one day.\""),
    options: [
      { label: L('Darovat výstroj (6 kůže, 2 dřevo)', "Donate the gear (6 leather, 2 wood)"), hint: L('+12 důvěry Aliance, slib protislužby', "+12 Alliance trust, a promised favour"), available: (s) => s.materials.leather >= 6 && s.materials.wood >= 2, apply: (s) => { addMat(s, 'leather', -6); addMat(s, 'wood', -2); addTrust(s, 'ALLIANCE', 12); s.flags.lyraDebt = 1; return L('Lyra vám stiskla ruku. Poprvé bez rukavice.', "Lyra shook your hand. For the first time without a glove."); } },
      { label: L('Nabídnout za poloviční cenu', "Offer it at half price"), hint: L('+4 důvěry, +150 zl.', "+4 trust, +150 g"), apply: (s) => { earn(s, 150, L('Výstroj pro sirotky', "Gear for orphans")); addTrust(s, 'ALLIANCE', 4); return L('„Obchodník,“ řekla tiše. Ale zaplatila.', "\"Merchant,\" she said quietly. But she paid."); } },
      { label: L('Odmítnout', "Refuse"), hint: L('−6 důvěry Aliance', "−6 Alliance trust"), apply: (s) => { addTrust(s, 'ALLIANCE', -6); return L('Lyra odešla bez rozloučení.', "Lyra left without saying goodbye."); } },
    ],
  },
  {
    id: 'border_caravan',
    title: L('Karavana na hranici', "Caravan at the Border"),
    art: '🐂',
    cooldown: 8,
    condition: (s) => s.day >= 4,
    weight: () => 0.9,
    text: (s) => { const side = pick(s, [0, 1]); return L(`Váš povoz s ${s.materials.iron > 10 ? 'železem' : 'dřevem'} zadržela ${side === 0 ? 'imperiální' : 'alianční'} celní hlídka u brodu. Desátník žádá „poplatek za průjezd válečnou zónou“.`, `Your wagon of ${s.materials.iron > 10 ? 'iron' : 'wood'} was stopped at the ford by an ${side === 0 ? 'imperial' : 'Alliance'} customs patrol. The corporal demands a "war zone transit fee".`); },
    options: [
      { label: L('Zaplatit clo (120 zl.)', "Pay the toll (120 g)"), hint: L('Dostanete 8 železa', "You get 8 iron"), available: (s) => s.gold >= 120, apply: (s) => { pay(s, 120, 'Clo'); addMat(s, 'iron', 8); return L('Desátník spočítal mince a zvedl závoru.', "The corporal counted the coins and raised the barrier."); } },
      { label: L('Objet přes bažiny', "Go round through the marshes"), hint: L('60 %: 8 železa + 4 dřevo / ztráta', "60 %: 8 iron + 4 wood / loss"), apply: (s) => { if (chance(s, 0.6)) { addMat(s, 'iron', 8); addMat(s, 'wood', 4); return L('Povoz se protáhl bažinou i s nákladem dřeva navíc.', "The wagon made it through the marsh with an extra load of wood."); } return L('Povoz zapadl a vozka utekl. Náklad je ztracen.', "The wagon got stuck and the carter ran off. The load is lost."); } },
    ],
  },
  {
    id: 'dysentery',
    title: L('Úplavice v táborech', "Dysentery in the Camps"),
    art: '⚕',
    cooldown: 10,
    condition: (s) => s.operation.extraDays > 0 || s.day >= 20,
    weight: () => 1.2,
    text: () => L('V zákopech u řeky řádí úplavice. Polní kurýři obou stran klepou na vaše dveře — kdo dostane masti a elixíry dřív?', "Dysentery rages in the trenches by the river. Field couriers from both sides knock on your door — who gets the salves and elixirs first?"),
    options: [
      { label: L('Prodat Impériu (2 masti ze skladu → 2× cena)', "Sell to the Empire (2 salves from stock → 2× price)"), hint: L('+důvěra, −důvěra Aliance', "+trust, −Alliance trust"), available: (s) => s.stock.some((l) => l.itemId === 'field_medicine' && l.qty >= 2), apply: (s) => sellMedicine(s, 'EMPIRE') },
      { label: L('Prodat Alianci (2 masti ze skladu → 2× cena)', "Sell to the Alliance (2 salves from stock → 2× price)"), hint: L('+důvěra, −důvěra Impéria', "+trust, −Empire trust"), available: (s) => s.stock.some((l) => l.itemId === 'field_medicine' && l.qty >= 2), apply: (s) => sellMedicine(s, 'ALLIANCE') },
      { label: L('Poslat recept oběma', "Send the recipe to both"), hint: L('+4 důvěry u obou, spotřebuje až 4 síry', "+4 trust with both, uses up to 4 sulfur"), apply: (s) => { addMat(s, 'sulfur', -4); addTrust(s, 'EMPIRE', 4); addTrust(s, 'ALLIANCE', 4); return L('Vaše recepty kolují oběma tábory. Na chvíli jste světec.', "Your recipes circulate in both camps. For a while you are a saint."); } },
    ],
  },
  {
    id: 'quality_test',
    title: L('Zkouška kvality', "Quality Test"),
    art: '🔨',
    cooldown: 7,
    condition: (s) => s.stats.sabotagedDelivered > 0,
    weight: (s) => 0.5 + s.stats.sabotagedDelivered * 0.15,
    text: (s) => {
      const f: Faction = s.factions.EMPIRE.suspicion >= s.factions.ALLIANCE.suspicion ? 'EMPIRE' : 'ALLIANCE';
      return L(`${FACTION_INFO[f].envoy} posílá zbrojmistra se zkušebním lisem. „Náhodný vzorek z vaší příští dodávky. Před svědky.“`, `${FACTION_INFO[f].envoy} sends a master-at-arms with a test press. "A random sample from your next delivery. Before witnesses."`);
    },
    options: [
      { label: L('Připravit čistý vzorek (2 železo, 1 uhlí)', "Prepare a clean sample (2 iron, 1 coal)"), hint: L('−6 podezření', "−6 suspicion"), available: (s) => s.materials.iron >= 2 && s.materials.coal >= 1, apply: (s) => { addMat(s, 'iron', -2); addMat(s, 'coal', -1); const f: Faction = s.factions.EMPIRE.suspicion >= s.factions.ALLIANCE.suspicion ? 'EMPIRE' : 'ALLIANCE'; addSusp(s, f, -6); return L('Vzorek vydržel sto ran. Zbrojmistr odešel spokojen.', "The sample withstood a hundred blows. The master-at-arms left satisfied."); } },
      { label: L('Nechat náhodu', "Leave it to chance"), hint: L('50 %: +5 důvěry / +18 podezření', "50 %: +5 trust / +18 suspicion"), apply: (s) => { const f: Faction = s.factions.EMPIRE.suspicion >= s.factions.ALLIANCE.suspicion ? 'EMPIRE' : 'ALLIANCE'; if (chance(s, 0.5)) { addTrust(s, f, 5); return L('Vzorek byl poctivý. Štěstí přeje odvážným.', "The sample was honest. Fortune favours the bold."); } addSusp(s, f, 18); return L('Lis rozdrtil čepel jako sušenku. Svědci si to zapsali.', "The press crushed the blade like a biscuit. The witnesses wrote it down."); } },
    ],
  },
  {
    id: 'peace_envoy',
    title: L('Tajný mírový posel', "Secret Peace Envoy"),
    art: '🕊',
    cooldown: 12,
    condition: (s) => s.factions.EMPIRE.treasury < 2500 && s.factions.ALLIANCE.treasury < 2500,
    weight: () => 2,
    text: () => L('Starý opat z kláštera u mostu nabízí vaši sklepní síň pro tajné jednání vyjednavačů. „Obě pokladny jsou prázdné. Chybí jen někdo, kdo dá válce poslední postrčení.“', "The old abbot from the monastery by the bridge offers your cellar hall for secret talks between negotiators. \"Both treasuries are empty. All that's missing is someone to give the war its final push.\""),
    options: [
      { label: L('Hostit jednání (300 zl.)', "Host the talks (300 g)"), hint: L('Obě pokladny −400, +5 důvěry', "Both treasuries −400, +5 trust"), available: (s) => s.gold >= 300, apply: (s) => { pay(s, 300, L('Tajné jednání', "Secret talks")); s.factions.EMPIRE.treasury -= 400; s.factions.ALLIANCE.treasury -= 400; addTrust(s, 'EMPIRE', 5); addTrust(s, 'ALLIANCE', 5); return L('Vyjednavači pili vaše víno a počítali dluhy. Válka zpomaluje.', "The negotiators drank your wine and counted debts. The war slows down."); } },
      { label: L('Prodat informace o jednání', "Sell information about the talks"), hint: L('+400 zl., +10 podezření u obou', "+400 g, +10 suspicion with both"), apply: (s) => { earn(s, 400, L('Informace o jednání', "Information about the talks")); addSusp(s, 'EMPIRE', 10); addSusp(s, 'ALLIANCE', 10); return L('Jestřábi obou stran vám zaplatili. Mír se oddálil.', "The hawks of both sides paid you. Peace moved further away."); } },
      { label: L('Odmítnout', "Refuse"), hint: '—', apply: () => L('Opat odešel se sklopenou hlavou.', "The abbot left with his head bowed.") },
    ],
  },
  {
    id: 'lab_explosion',
    title: L('Výbuch v laboratoři', "Explosion in the Laboratory"),
    art: '💥',
    cooldown: 12,
    condition: (s) => s.workshops.ALCHEMY.queue.length > 0 && s.materials.sulfur >= 6,
    weight: () => 0.8,
    text: () => L('Z alchymistické dílny se ozval tupý výbuch. Okna jsou vyražená a z díry ve střeše stoupá žlutý dým.', "A dull explosion came from the alchemy workshop. The windows are blown out and yellow smoke rises from a hole in the roof."),
    options: [
      { label: L('Zachránit lidi', "Save the people"), hint: L('−6 síry, alchymie stojí 1 den, +loajalita', "−6 sulfur, alchemy stops for 1 day, +loyalty"), apply: (s) => { addMat(s, 'sulfur', -6); s.workshops.ALCHEMY.blockedUntil = s.day + 1; s.masters.forEach((m) => (m.loyalty = Math.min(100, m.loyalty + 6))); return L('Vynesli jste popáleného učně v náručí. Mistři to neviděli poprvé — ale zapamatovali si to.', "You carried out a burned apprentice in your arms. The masters had seen it before — but they remembered."); } },
      { label: L('Zachránit zásoby', "Save the supplies"), hint: L('Síra zachráněna, −10 loajalita', "Sulfur saved, −10 loyalty"), apply: (s) => { s.masters.forEach((m) => (m.loyalty = Math.max(0, m.loyalty - 10))); return L('Síra je v bezpečí. Učeň přišel o ruku.', "The sulfur is safe. The apprentice lost a hand."); } },
    ],
  },
  {
    id: 'bard_song',
    title: L('Píseň o Železném pánovi', "The Song of the Iron Lord"),
    art: '🎻',
    cooldown: 20,
    once: true,
    condition: (s) => s.day >= 12,
    weight: () => 0.7,
    text: () => L('Potulný pěvec Jarmil skládá píseň o „pánovi, co kove oběma stranám“. Ptá se, jakou roli v ní chcete hrát.', "The wandering singer Jarmil is composing a song about \"the lord who forges for both sides\". He asks what role you want to play in it."),
    options: [
      { label: L('Patriot Brodu (150 zl.)', "Patriot of Ironford (150 g)"), hint: L('+4 důvěry u obou', "+4 trust with both"), available: (s) => s.gold >= 150, apply: (s) => { pay(s, 150, L('Mecenášství', "Patronage")); addTrust(s, 'EMPIRE', 4); addTrust(s, 'ALLIANCE', 4); return L('Píseň se zpívá v obou táborech. Jste hrdina — prozatím.', "The song is sung in both camps. You are a hero — for now."); } },
      { label: L('Ať zpívá pravdu', "Let him sing the truth"), hint: L('+6 podezření u obou, +300 zl. (proslulost)', "+6 suspicion with both, +300 g (fame)"), apply: (s) => { earn(s, 300, L('Noví zákazníci', "New customers")); addSusp(s, 'EMPIRE', 6); addSusp(s, 'ALLIANCE', 6); return L('Pravda prodává. Noví kupci přišli, ale i noví zvědavci.', "The truth sells. New buyers came, but so did new busybodies."); } },
    ],
  },
  {
    id: 'wandering_master',
    title: L('Potulný mistr', "Wandering Master"),
    art: '🧳',
    cooldown: 10,
    condition: (s) => !s.skills && s.masters.length < 4 && s.day >= 3,
    weight: () => 1,
    text: () => L('U brány stojí mistr s rancem nářadí a doporučujícím listem od cechu z dobytého města. Hledá práci a střechu.', "At the gate stands a master with a bundle of tools and a letter of recommendation from the guild of a conquered city. Looking for work and a roof."),
    options: [
      { label: L('Přidat do náborového seznamu', "Add to the recruitment list"), hint: L('Nový kandidát s vyšší loajalitou', "A new candidate with higher loyalty"), apply: (s) => { const m = generateMaster(s); m.loyalty = Math.min(100, m.loyalty + 15); s.masterPool.push(m); return L(`${m.name} čeká v hostinci na vaše rozhodnutí (Správa → Personál).`, `${m.name} waits at the inn for your decision (Management → Staff).`); } },
      { label: L('Poslat pryč', "Send away"), hint: '—', apply: () => L('Mistr odešel na jih.', "The master went south.") },
    ],
  },
  {
    id: 'mine_collapse',
    title: L('Závaly v dolech', "Cave-ins in the Mines"),
    art: '⛏',
    cooldown: 12,
    condition: (s) => ['MINES', 'COALFIELDS'].includes(nodes(s)[s.operation.nodeId].terrain),
    weight: () => 1.5,
    text: (s) => L(`Boje u ${nodes(s)[s.operation.nodeId].terrain === 'MINES' ? 'Železných dolů' : 'Uhelných pánví'} zavalily šachty. Ceny ${nodes(s)[s.operation.nodeId].terrain === 'MINES' ? 'železa' : 'uhlí'} letí vzhůru a překupníci krouží.`, `Fighting at ${nodes(s)[s.operation.nodeId].terrain === 'MINES' ? 'the Iron Mines' : 'the Coal Basins'} collapsed the shafts. ${nodes(s)[s.operation.nodeId].terrain === 'MINES' ? 'Iron' : 'Coal'} prices soar and profiteers circle.`),
    options: [
      { label: L('Nakoupit do zásoby', "Stock up"), hint: L('+10 suroviny za 260 zl.', "+10 material for 260 g"), available: (s) => s.gold >= 260, apply: (s) => { pay(s, 260, L('Spekulativní nákup', "Speculative purchase")); addMat(s, nodes(s)[s.operation.nodeId].terrain === 'MINES' ? 'iron' : 'coal', 10); return L('Sklad je plný, než ceny vylétly.', "The warehouse is full before the prices soared."); } },
      { label: L('Spekulovat — prodat své zásoby', "Speculate — sell your stock"), hint: L('Prodá 8 ks za 1.6× cenu', "Sells 8 pcs at 1.6× price"), available: (s) => s.materials[nodes(s)[s.operation.nodeId].terrain === 'MINES' ? 'iron' : 'coal'] >= 8, apply: (s) => { const r: Resource = nodes(s)[s.operation.nodeId].terrain === 'MINES' ? 'iron' : 'coal'; addMat(s, r, -8); const v = Math.round(8 * s.prices[r] * 1.6); earn(s, v, L('Spekulace', "Speculation")); return L(`Prodáno za ${v} zl. Překupníci vás nenávidí.`, `Sold for ${v} g. The profiteers hate you.`); } },
      { label: L('Vyčkat', "Wait"), hint: '—', apply: () => L('Trh se uklidní. Nebo ne.', "The market will calm down. Or not.") },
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
  return lost.length ? L(`Zmizelo: ${lost.join(', ')}.`, `Missing: ${lost.join(', ')}.`) : L('Nakonec nezmizelo nic podstatného.', "In the end nothing important went missing.");
}

function sellMedicine(s: GameState, f: Faction): string {
  const lot = s.stock.find((l) => l.itemId === 'field_medicine' && l.qty >= 2)!;
  lot.qty -= 2;
  if (lot.qty <= 0) s.stock = s.stock.filter((l) => l.id !== lot.id);
  const v = CATALOG.field_medicine.baseSellPrice * 2 * 2;
  earn(s, v, L(`Masti → ${FACTION_INFO[f].short}`, `Salves → ${FACTION_INFO[f].short}`));
  s.factions[f].treasury -= v;
  s.factions[f].troops = Math.min(100, s.factions[f].troops + 4);
  addTrust(s, f, 6);
  addTrust(s, enemyOf(f), -4);
  return L(`${FACTION_INFO[f].short} zaplatila ${v} zl. Nemocní se zvedají. Druhá strana to nezapomene.`, `${FACTION_INFO[f].short} paid ${v} g. The sick are getting up. The other side won't forget it.`);
}

// ---- Rival syndicate events (Grimmova slévárna)
EVENTS.push(
  {
    id: 'rival_cartel',
    title: L('Nabídka starého Grimma', "Old Grimm's Offer"),
    art: '🤝',
    cooldown: 40,
    once: true,
    condition: (s) => s.day >= 8 && s.rival.reputation >= 30 && !s.rival.cartel,
    weight: () => 1.4,
    text: (s) => L(`Ulrich Grimm, majitel slévárny za řekou, přichází s lahví pálenky. „Proč se přetahovat o stejné zakázky? Rozdělíme si trh a ceny půjdou nahoru. Obě armády zaplatí.“ Jeho slévárna už převzala ${s.rival.contractsTaken} vašich nabídek.`, `Ulrich Grimm, owner of the foundry across the river, comes with a bottle of brandy. "Why fight over the same orders? Let's split the market and prices will go up. Both armies will pay." His foundry has already taken ${s.rival.contractsTaken} of your offers.`),
    options: [
      { label: L('Uzavřít kartel', "Form a cartel"), hint: L('Ceny zakázek +8 %, Grimm bere o polovinu méně; riziko vyšetřování cechu', "Order prices +8 %, Grimm takes half as many; risk of a guild investigation"), apply: (s) => { s.rival.cartel = true; schedule(s, 6 + randInt(s, 0, 6), 'cartel_inquiry'); return L('Připili jste si. Od zítřka obě armády platí víc — a nevědí proč.', "You drank to it. From tomorrow both armies pay more — and don't know why."); } },
      { label: L('Odmítnout', "Refuse"), hint: L('Grimm +5 pověsti, zůstává soupeřem', "Grimm +5 reputation, remains a rival"), apply: (s) => { s.rival.reputation = Math.min(100, s.rival.reputation + 5); return L('„Škoda. Uvidíme, kdo vydrží déle.“', "\"Pity. We'll see who lasts longer.\""); } },
      { label: L('Udat Grimma cechu (200 zl.)', "Report Grimm to the guild (200 g)"), hint: L('Pověst Grimmů −20, ale +4 podezření u obou (cech se začne zajímat o zbrojíře)', "Grimm reputation −20, but +4 suspicion with both (the guild starts looking into armourers)"), available: (s) => s.gold >= 200, apply: (s) => { pay(s, 200, L('Udání u cechu', "Denunciation to the guild")); s.rival.reputation = Math.max(0, s.rival.reputation - 20); addSusp(s, 'EMPIRE', 4); addSusp(s, 'ALLIANCE', 4); return L('Cech vyslal komisi do slévárny. Grimm vás teď nenávidí upřímně.', "The guild sent a commission to the foundry. Grimm now hates you sincerely."); } },
    ],
  },
  {
    id: 'cartel_inquiry',
    title: L('Cechovní vyšetřování kartelu', "Guild Investigation of the Cartel"),
    art: '📜',
    cooldown: 99,
    condition: (s) => s.rival.cartel && (s.flags.cartelInquiry ?? 0) > 0,
    weight: () => 40,
    text: () => L('Cechmistr Aurel Váha pokládá na stůl dva ceníky — váš a Grimmův. Jsou totožné do posledního groše. „Vysvětlíte mi to, nebo to vysvětlím vyslancům?“', "Guildmaster Aurel Váha lays two price lists on the table — yours and Grimm's. They match to the last penny. \"Will you explain this to me, or shall I explain it to the envoys?\""),
    options: [
      { label: L('Uplatit cech (450 zl.)', "Bribe the guild (450 g)"), hint: L('Kartel trvá', "The cartel continues"), available: (s) => s.gold >= 450, apply: (s) => { s.flags.cartelInquiry = 0; pay(s, 450, L('Mlčení cechu', "The guild's silence")); return L('Ceníky shořely v krbu cechovního domu.', "The price lists burned in the guildhall fireplace."); } },
      { label: L('Hodit vinu na Grimma', "Blame Grimm"), hint: L('Kartel končí, Grimm −25 pověsti, −4 důvěry u obou', "Cartel ends, Grimm −25 reputation, −4 trust with both"), apply: (s) => { s.flags.cartelInquiry = 0; s.rival.cartel = false; s.rival.reputation = Math.max(0, s.rival.reputation - 25); addTrust(s, 'EMPIRE', -4); addTrust(s, 'ALLIANCE', -4); return L('Grimm platí pokutu a vy jste „jen oběť jeho nátlaku“. Vyslanci tomu napůl věří.', "Grimm pays the fine and you are \"merely a victim of his pressure\". The envoys half believe it."); } },
      { label: L('Přiznat a rozpustit kartel', "Confess and dissolve the cartel"), hint: L('Kartel končí, −8 důvěry u obou', "Cartel ends, −8 trust with both"), apply: (s) => { s.flags.cartelInquiry = 0; s.rival.cartel = false; addTrust(s, 'EMPIRE', -8); addTrust(s, 'ALLIANCE', -8); return L('Vane i Lyra se o dohodě dozvěděli. Ceny se vrátily, důvěra ne.', "Vane and Lyra both learned of the deal. Prices returned, trust didn't."); } },
    ],
  },
  {
    id: 'rival_poach',
    title: L('Grimm láká vašeho mistra', "Grimm Lures Your Master"),
    art: '🎣',
    cooldown: 10,
    condition: (s) => s.masters.length > 0 && s.rival.reputation >= 35 && !s.rival.cartel,
    weight: (s) => s.rival.reputation / 40,
    text: (s) => {
      const m = [...s.masters].sort((a, b) => a.loyalty - b.loyalty)[0];
      if (!m) return '';
      return L(`${m.name} ${m.female ? 'dostala' : 'dostal'} dopis s pečetí Grimmovy slévárny: dvojnásobná mzda a vlastní dílna. Ptá se, co ${m.female ? 'jí' : 'mu'} nabídnete vy.`, `${m.name} received a letter sealed by Grimm's foundry: double wages and a workshop of their own. They ask what you will offer.`);
    },
    options: [
      { label: L('Přeplatit (250 zl.)', "Outbid (250 g)"), hint: L('+20 loajality', '+20 loyalty'), available: (s) => s.gold >= 250, apply: (s) => { const m = [...s.masters].sort((a, b) => a.loyalty - b.loyalty)[0]; pay(s, 250, L(`Protinabídka: ${m.name}`, `Counter-offer: ${m.name}`)); m.loyalty = Math.min(100, m.loyalty + 20); return L(`${m.name} ${m.female ? 'roztrhala' : 'roztrhal'} Grimmův dopis.`, `${m.name} tore up Grimm's letter.`); } },
      { label: L('Apelovat na věrnost', "Appeal to loyalty"), hint: L('Loajalita ≥ 50: zůstane (+5); jinak odejde ke Grimmovi', "Loyalty ≥ 50: stays (+5); otherwise leaves for Grimm"), apply: (s) => { const m = [...s.masters].sort((a, b) => a.loyalty - b.loyalty)[0]; if (m.loyalty >= 50) { m.loyalty = Math.min(100, m.loyalty + 5); return L(`${m.name} zůstává. „Grimm leje šunt, mistře.“`, `${m.name} stays. "Grimm casts junk, master."`); } s.masters = s.masters.filter((x) => x.id !== m.id); for (const w of Object.values(s.workshops)) if (w.masterId === m.id) w.masterId = null; s.rival.reputation = Math.min(100, s.rival.reputation + 8); return L(`${m.name} si ${m.female ? 'sbalila nářadí a odešla' : 'sbalil nářadí a odešel'} přes řeku. Grimm +8 pověsti.`, `${m.name} packed their tools and went across the river. Grimm +8 reputation.`); } },
    ],
  },
);

// Follow-up (chained) event: inquisitor returns angrier
EVENTS.push({
  id: 'inquisitor_return',
  title: L('Inkvizitor se vrací', "The Inquisitor Returns"),
  art: '⚖',
  cooldown: 99,
  condition: (s) => (s.flags.inquisitorReturn ?? 0) > 0,
  weight: () => 50,
  text: () => L('Otmar Hlas se vrátil se šesti žoldáky. „Teta se uzdravila? Výborně. Teď mi ukážete všechno.“', "Otmar Hlas has returned with six mercenaries. \"Your aunt has recovered? Excellent. Now you will show me everything.\""),
  options: [
    { label: L('Podplatit (700 zl.)', "Bribe (700 g)"), hint: L('−10 podezření', "−10 suspicion"), available: (s) => s.gold >= 700, apply: (s) => { s.flags.inquisitorReturn = 0; pay(s, 700, L('Druhý úplatek', "A second bribe")); addSusp(s, 'EMPIRE', -10); return L('Cena mlčení se zdvojnásobila. Ale mlčí.', "The price of silence has doubled. But he stays silent."); } },
    { label: L('Podrobit se prohlídce', "Submit to the search"), hint: L('Nález sabotáže = +30 podezření', "Sabotage found = +30 suspicion"), apply: (s) => { s.flags.inquisitorReturn = 0; if (hasSabotagedStock(s)) { addSusp(s, 'EMPIRE', 30); addTrust(s, 'EMPIRE', -10); return L('Našel vadné šarže. Odjel s vaším jménem na seznamu.', "He found flawed batches. He left with your name on the list."); } addTrust(s, 'EMPIRE', 8); addSusp(s, 'EMPIRE', -15); return L('Nic nenašel. Vane se vám omluvil dopisem.', "He found nothing. Vane apologised to you by letter."); } },
  ],
});

// Chained: Lyra repays her debt when the Alliance is in trouble with you.
EVENTS.push({
  id: 'lyra_repays',
  title: L('Lyra splácí dluh', "Lyra Repays Her Debt"),
  art: '⚓',
  cooldown: 99,
  once: true,
  condition: (s) => (s.flags.lyraDebt ?? 0) > 0 && s.factions.ALLIANCE.suspicion >= 40,
  weight: () => 8,
  text: () => L('Lyra přináší složku spisů. „Naše tajná služba vás sledovala. Tyto papíry se ztratily. Jsme si kvit.“', "Lyra brings a folder of files. \"Our secret service has been watching you. These papers got lost. We're even.\""),
  options: [{ label: L('Přijmout', "Accept"), hint: L('−25 podezření Aliance', "−25 Alliance suspicion"), apply: (s) => { s.flags.lyraDebt = 0; addSusp(s, 'ALLIANCE', -25); return L('Spisy shořely v krbu. Dluh je splacen.', "The files burned in the fireplace. The debt is repaid."); } }],
});

export function getEvent(id: string): GameEvent | undefined {
  return EVENTS.find((e) => e.id === id);
}

/** Picks an event for today (or null). Mutates rng. */
export function rollEvent(s: GameState): string | null {
  if (s.day < 2 || s.lastStand || s.ending) return null;
  // The war's crisis comes first, then chains.
  const crisis = EVENTS.find((e) => e.crisis && !s.eventHistory[e.id] && e.condition(s));
  if (crisis) return crisis.id;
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
    title: L('Válečná rada v radnici', "War Council at the Town Hall"),
    art: '🗺',
    cooldown: 12,
    condition: (s) => s.day >= 4,
    weight: (s) => 0.8 + Math.abs((s.factions.EMPIRE.edge ?? 0) - (s.factions.ALLIANCE.edge ?? 0)) * 4,
    text: (s) => {
      const st = strongSide(s);
      return L(`Městská rada svolala obchodníky. Vyslanec ${FACTION_INFO[enemyOf(st)].adj} strany se vás potichu ptá, kde má ${FACTION_INFO[st].short} slabá místa. Ví, že vaše vozy jezdí k oběma.`, `The town council has summoned the merchants. An envoy of the ${FACTION_INFO[enemyOf(st)].adj} side quietly asks you where ${FACTION_INFO[st].short} is weak. He knows your wagons go to both.`);
    },
    options: [
      {
        label: L('Prozradit zásobovací trasy silnějšího (+300 zl.)', "Reveal the stronger side's supply routes (+300 g)"),
        hint: L('Slabší strana +5 % hybnosti, silnější +10 podezření', "Weaker side +5 % momentum, stronger +10 suspicion"),
        apply: (s) => {
          const st = strongSide(s);
          earn(s, 300, L('Válečná rada — „konzultace“', "War council — \"consultation\""));
          shiftEdgeE(s, enemyOf(st), 0.05);
          addSusp(s, st, 10);
          return L(`${FACTION_INFO[enemyOf(st)].envoy} si pečlivě ${enemyOf(st) === 'ALLIANCE' ? 'zapsala' : 'zapsal'} každou cestu. ${FACTION_INFO[st].short} ztratí v příštích dnech pár vozů.`, `${FACTION_INFO[enemyOf(st)].envoy} carefully wrote down every route. ${FACTION_INFO[st].short} will lose a few wagons in the coming days.`);
        },
      },
      {
        label: L('Mluvit obecně a nic neprozradit', "Speak in generalities and reveal nothing"),
        hint: L('Důvěra slabší strany −3', "Weaker side trust −3"),
        apply: (s) => {
          addTrust(s, enemyOf(strongSide(s)), -3);
          return L('Mluvili jste dlouho a neřekli nic. Vyslanec odchází zklamaný.', "You talked for a long time and said nothing. The envoy leaves disappointed.");
        },
      },
      {
        label: L('Udat ho silnější straně', "Report him to the stronger side"),
        hint: L('Silnější: důvěra +6; slabší −8 a podezření +6', "Stronger: trust +6; weaker −8 and suspicion +6"),
        apply: (s) => {
          const st = strongSide(s);
          addTrust(s, st, 6);
          addTrust(s, enemyOf(st), -8);
          addSusp(s, enemyOf(st), 6);
          return L(`${FACTION_INFO[st].envoy} vám ${st === 'ALLIANCE' ? 'poslala' : 'poslal'} soudek vína. ${FACTION_INFO[enemyOf(st)].envoy} vám to nezapomene.`, `${FACTION_INFO[st].envoy} sent you a cask of wine. ${FACTION_INFO[enemyOf(st)].envoy} won't forget it.`);
        },
      },
    ],
  },
  {
    id: 'new_general',
    title: L('Nový velitel', "New Commander"),
    art: '🎖',
    cooldown: 15,
    condition: (s) => s.day >= 8 && Math.max(s.factions.EMPIRE.edge ?? 0, s.factions.ALLIANCE.edge ?? 0) > 0.12,
    weight: () => 1.1,
    text: (s) => {
      const st = strongSide(s);
      return L(`${FACTION_INFO[st].name} jmenovalo nového polního velitele, slavného dobyvatele pevností. Jeho pobočník se zastavil i u vás: velitel by rád ceremoniální meč od nejlepší dílny v Brodě.`, `${FACTION_INFO[st].name} has appointed a new field commander, a famous taker of fortresses. His aide stopped by your place too: the commander would like a ceremonial sword from the best workshop in Ironford.`);
    },
    options: [
      {
        label: L('Ukout mu meč (−8 železa, −4 uhlí)', "Forge him a sword (−8 iron, −4 coal)"),
        hint: L('Silnější: důvěra +8, hybnost +3 %', "Stronger: trust +8, momentum +3 %"),
        available: (s) => s.materials.iron >= 8 && s.materials.coal >= 4,
        apply: (s) => {
          const st = strongSide(s);
          addMat(s, 'iron', -8);
          addMat(s, 'coal', -4);
          addTrust(s, st, 8);
          shiftEdgeE(s, st, 0.03);
          return L('Velitel meč pozvedl před nastoupenými pluky. Vaše jméno zní táborem.', "The commander raised the sword before the assembled regiments. Your name rings through the camp.");
        },
      },
      {
        label: L('Šířit pomluvy o jeho minulosti (−150 zl.)', "Spread rumours about his past (−150 g)"),
        hint: L('60 %: silnější −6 % hybnosti · jinak +12 podezření', "60 %: stronger −6 % momentum · otherwise +12 suspicion"),
        available: (s) => s.gold >= 150,
        apply: (s) => {
          const st = strongSide(s);
          pay(s, 150, L('Pisálci a písničkáři', "Scribblers and balladeers"));
          if (chance(s, 0.6)) {
            shiftEdgeE(s, st, -0.06);
            return L('Do týdne zpívá celý tábor o veliteli, který utekl od Šedého brodu. Autorita je ta tam.', "Within a week the whole camp sings about the commander who ran from Grey Ford. His authority is gone.");
          }
          addSusp(s, st, 12);
          return L('Pisálka chytili a mluvil. Velitel ví, odkud vítr vane.', "The scribbler was caught and talked. The commander knows where the wind blows from.");
        },
      },
      { label: L('Zdvořile odmítnout', "Politely decline"), hint: L('Silnější: důvěra −2', "Stronger: trust −2"), apply: (s) => { addTrust(s, strongSide(s), -2); return L('Pobočník odchází s kyselým úsměvem.', "The aide leaves with a sour smile."); } },
    ],
  },
  {
    id: 'camp_fever',
    title: L('Táborová horečka', "Camp Fever"),
    art: '🤒',
    cooldown: 14,
    condition: (s) => s.day >= 6 && Math.max(s.factions.EMPIRE.edge ?? 0, s.factions.ALLIANCE.edge ?? 0) > 0.08,
    weight: () => 0.9,
    text: (s) => L(`V přeplněných táborech vítězné armády (${FACTION_INFO[strongSide(s)].short}) řádí horečka. Polní lékař žádá síru a kůže na mastě a obvazy, platí dobře.`, `Fever rages in the overcrowded camps of the winning army (${FACTION_INFO[strongSide(s)].short}). The field surgeon asks for sulfur and leather for salves and bandages, and pays well.`),
    options: [
      {
        label: L('Prodat jim materiál (−4 síry, −3 kůže, +380 zl.)', "Sell them material (−4 sulfur, −3 leather, +380 g)"),
        hint: L('Silnější: +6 % vojska, důvěra +4', "Stronger: +6 % troops, trust +4"),
        available: (s) => s.materials.sulfur >= 4 && s.materials.leather >= 3,
        apply: (s) => {
          const st = strongSide(s);
          addMat(s, 'sulfur', -4);
          addMat(s, 'leather', -3);
          earn(s, 380, L('Polní lazaret', "Field hospital"));
          s.factions[st].troops = Math.min(115, s.factions[st].troops + 6);
          addTrust(s, st, 4);
          return L('Horečka ustupuje. Vojáci, kteří přežijí, se vrátí do řad.', "The fever retreats. The soldiers who survive will return to the ranks.");
        },
      },
      {
        label: L('Tvrdit, že nic nemáte', "Claim you have nothing"),
        hint: L('Silnější: −8 % vojska, −4 % hybnosti', "Stronger: −8 % troops, −4 % momentum"),
        apply: (s) => {
          const st = strongSide(s);
          s.factions[st].troops = Math.max(30, s.factions[st].troops - 8);
          shiftEdgeE(s, st, -0.04);
          return L('Lékař odchází s prázdnýma rukama. Tábor tiše řídne.', "The surgeon leaves empty-handed. The camp quietly thins out.");
        },
      },
    ],
  },
  {
    id: 'volunteers',
    title: L('Dobrovolníci z Brodu', "Volunteers from Ironford"),
    art: '✊',
    cooldown: 16,
    condition: (s) => s.day >= 5,
    weight: () => 0.8,
    text: (s) => {
      const weak = enemyOf(strongSide(s));
      return L(`Hrstka brodských tovaryšů chce narukovat k ${FACTION_INFO[weak].adj} armádě, „aby to nebylo tak nespravedlivé“. Potřebují výstroj, kterou si nemohou dovolit.`, `A handful of Ironford journeymen want to enlist in the ${FACTION_INFO[weak].adj} army "so it's not so unfair". They need gear they can't afford.`);
    },
    options: [
      {
        label: L('Vystrojit je (−300 zl.)', "Equip them (−300 g)"),
        hint: L('Slabší: hybnost +4 %, důvěra +5 · silnější podezření +5', "Weaker: momentum +4 %, trust +5 · stronger suspicion +5"),
        available: (s) => s.gold >= 300,
        apply: (s) => {
          const weak = enemyOf(strongSide(s));
          pay(s, 300, L('Výstroj dobrovolníků', "Volunteers' gear"));
          shiftEdgeE(s, weak, 0.04);
          addTrust(s, weak, 5);
          addSusp(s, strongSide(s), 5);
          return L('Odcházeli s písní a ve vašich kabátech. Polovina se nevrátí, ale fronta se pohnula.', "They left singing, in your coats. Half won't come back, but the front moved.");
        },
      },
      {
        label: L('Zakázat to vašim lidem', "Forbid your people to go"),
        hint: L('Loajalita mistrů −4', "Masters' loyalty −4"),
        apply: (s) => {
          for (const m of s.masters) m.loyalty = Math.max(0, m.loyalty - 4);
          return L('Tovaryši reptají. Ve výhni se dnes nezpívá.', "The journeymen grumble. Nobody sings at the forge today.");
        },
      },
      { label: L('Nechat je jít bez pomoci', "Let them go without help"), hint: '—', apply: () => L('Šli. S klacky a dobrou vůlí.', "They went. With sticks and good will.") },
    ],
  },
  {
    id: 'harvest_festival',
    title: L('Svatojánské ohně', "Midsummer Fires"),
    art: '🔥',
    cooldown: 20,
    once: true,
    condition: (s) => s.day >= 12 && s.masters.length >= 2,
    weight: () => 1,
    text: () => L('Brod slaví krátkou noc. Tovaryši se ptají, jestli manufaktura přispěje na sud piva a hudbu, jako za starého pána.', "Ironford celebrates the short night. The journeymen ask whether the manufactory will chip in for a barrel of beer and music, as in the old master's day."),
    options: [
      {
        label: L('Uspořádat slavnost (−180 zl.)', "Hold a celebration (−180 g)"),
        hint: L('Všichni mistři +10 loajality', "All masters +10 loyalty"),
        available: (s) => s.gold >= 180,
        apply: (s) => {
          pay(s, 180, L('Svatojánská slavnost', "Midsummer celebration"));
          for (const m of s.masters) m.loyalty = Math.min(100, m.loyalty + 10);
          return L('Do rána se tančilo kolem výhně. Hanuš Kladivo prý zpíval.', "They danced round the forge until morning. Hanuš Kladivo supposedly sang.");
        },
      },
      { label: L('Válka nečeká', "The war doesn't wait"), hint: L('Mistři −3 loajality', "Masters −3 loyalty"), apply: (s) => { for (const m of s.masters) m.loyalty = Math.max(0, m.loyalty - 3); return L('Výhně hoří i o svátku.', "The forges burn even on the holiday."); } },
    ],
  },
);

// ---------------------------------------------------------------- the crisis
// One per war (legacy.crisisDay): a hard choice where every option has a real price.
const isCrisis = (k: 'SIEGE' | 'STRIKE' | 'PLAGUE') => (s: GameState) => s.day === crisisDay(s) && crisisKind(s) === k && !s.lastStand;
const townRep = (s: GameState, v: number) => {
  if (s.town) s.town.rep = Math.max(0, Math.min(100, s.town.rep + v));
};
const giveAway = (s: GameState, n: number): number => {
  const lots = [...s.stock].sort((a, b) => CATALOG[b.itemId].baseSellPrice * b.qty - CATALOG[a.itemId].baseSellPrice * a.qty).slice(0, n);
  s.stock = s.stock.filter((l) => !lots.includes(l));
  return lots.reduce((a, l) => a + l.qty, 0);
};
const crisisDeed = (s: GameState, text: string) => legacy(s).deeds.push({ day: s.day, f: null, kind: 'TOWN', text });

EVENTS.push(
  {
    id: 'crisis_siege',
    title: L('Krize: Obležení Brodu', 'Crisis: Ironford Besieged'),
    art: '🏰',
    cooldown: 99,
    once: true,
    crisis: true,
    condition: isCrisis('SIEGE'),
    weight: () => 9,
    text: (s) => {
      const st = strongSide(s);
      return L(
        `Za úsvitu stojí před branami oddíl žoldnéřů, kteří utekli od ${FACTION_INFO[st].adj} armády. Chtějí výkupné, jinak město vypálí. Městská rada se dívá na vás: máte zbraně i zlato.`,
        `At dawn a band of mercenaries who deserted the ${FACTION_INFO[st].adj} army stands before the gates. They want a ransom or they will burn the town. The council looks at you: you have both weapons and gold.`,
      );
    },
    options: [
      {
        label: L('Vyzbrojit domobranu zadarmo', 'Arm the militia for free'),
        hint: L('−2 největší šarže ze skladu, pověst ve městě +25, +2 stráže zdarma', '−2 largest batches from stock, town reputation +25, +2 guards for free'),
        available: (s) => s.stock.length > 0,
        apply: (s) => {
          const n = giveAway(s, 2);
          townRep(s, 25);
          s.guards += 2;
          s.flags.crisisChoice = 1;
          crisisDeed(s, L(`Vyzbrojili jste domobranu (${n} ks zbraní) a Brod ubránil své brány.`, `You armed the militia (${n} pcs of weapons) and Ironford held its gates.`));
          return L(`Tovaryši, pekaři a rybáři s vašimi zbraněmi na hradbách. Žoldnéři to zkusili jednou a odtáhli. Brod na vás nezapomene. (−${n} ks ze skladu)`, `Journeymen, bakers and fishermen on the walls with your weapons. The mercenaries tried once and left. Ironford will not forget you. (−${n} pcs from stock)`);
        },
      },
      {
        label: L('Zaplatit výkupné (15 % pokladny)', 'Pay the ransom (15 % of the treasury)'),
        hint: L('−15 % pokladny (aspoň 300 zl.), nic dalšího se nestane', '−15 % of the treasury (at least 300 g), nothing else happens'),
        available: (s) => s.gold >= 300,
        apply: (s) => {
          const c = Math.max(300, Math.round(s.gold * 0.15));
          pay(s, c, L('Výkupné žoldnéřům', 'Ransom to the mercenaries'));
          s.flags.crisisChoice = 2;
          return L(`Žoldnéři si odnesli ${c} zl. a odtáhli. Rada vám poděkovala, ale v hospodě se říká, že jste koupili klid jen pro sebe.`, `The mercenaries took ${c} g and left. The council thanked you, but in the tavern they say you bought peace only for yourself.`);
        },
      },
      {
        label: L('Zavřít brány a čekat', 'Shut the gates and wait'),
        hint: L('Trh a město 3 dny zavřené, vlastní zdroje 3 dny stojí, pověst −10', 'Market and town closed for 3 days, own sites stop for 3 days, reputation −10'),
        apply: (s) => {
          s.marketBlockedUntil = Math.max(s.marketBlockedUntil, s.day + 3);
          s.flags.sitesHaltUntil = Math.max(s.flags.sitesHaltUntil ?? 0, s.day + 3);
          if (s.town) s.town.demand = 0;
          townRep(s, -10);
          s.flags.crisisChoice = 3;
          return L('Brány zůstaly zavřené tři dny. Žoldnéři vypálili mlýny za hradbami a odtáhli hledat snazší kořist.', 'The gates stayed shut for three days. The mercenaries burned the mills outside the walls and left for easier prey.');
        },
      },
    ],
  },
  {
    id: 'crisis_strike',
    title: L('Krize: Generální stávka cechů', 'Crisis: The Guilds Strike'),
    art: '✊',
    cooldown: 99,
    once: true,
    crisis: true,
    condition: isCrisis('STRIKE'),
    weight: () => 9,
    text: () =>
      L(
        'Všechny cechy Brodu zastavily práci. Tovaryši z vaší dílny sedí na kovadlinách s ostatními. „Chléb zdražil o polovinu, mzdy ani o groš. Dokud se to nezmění, nehne se tu ani kladivo.“',
        'Every guild in Ironford has stopped work. The journeymen from your workshop sit on the anvils with the rest. "Bread is up by half, wages not a penny. Until that changes, not a hammer moves here."',
      ),
    options: [
      {
        label: L('Přidat všem (mzdy natrvalo +20 %)', 'Raise everyone’s pay (wages +20 % for good)'),
        hint: L('Mzdy +20 % do konce války, pověst ve městě +10', 'Wages +20 % until the end of the war, town reputation +10'),
        apply: (s) => {
          s.flags.wageBump = (s.flags.wageBump ?? 0) + 0.2;
          townRep(s, 10);
          s.flags.crisisChoice = 4;
          return L('Výhně znovu hoří. Ostatní mistři vám nadávají, že jste zkazili trh — tovaryši vám připíjejí.', 'The forges burn again. The other masters curse you for spoiling the market — the journeymen drink to you.');
        },
      },
      {
        label: L('Zlomit stávku', 'Break the strike'),
        hint: L('Všechny dílny 2 dny stojí, pověst −20, silnější strana: důvěra +4', 'All workshops stop for 2 days, reputation −20, stronger side: trust +4'),
        apply: (s) => {
          for (const w of Object.values(s.workshops)) w.blockedUntil = Math.max(w.blockedUntil, s.day + 2);
          townRep(s, -20);
          addTrust(s, strongSide(s), 4);
          s.flags.crisisChoice = 5;
          return L('Najatí rváči vyklidili dílny. Dva dny trvá, než najdete nové ruce. Generál oceňuje „pořádek“, město vám to nezapomene.', 'Hired thugs cleared the workshops. It takes two days to find new hands. The general appreciates the "order"; the town will not forget.');
        },
      },
      {
        label: L('Postavit se za tovaryše', 'Stand with the journeymen'),
        hint: L('Dílny 1 den stojí, mzdy +10 %, pověst +20, podezření obou stran +4', 'Workshops stop for 1 day, wages +10 %, reputation +20, suspicion of both sides +4'),
        apply: (s) => {
          for (const w of Object.values(s.workshops)) w.blockedUntil = Math.max(w.blockedUntil, s.day + 1);
          s.flags.wageBump = (s.flags.wageBump ?? 0) + 0.1;
          townRep(s, 20);
          addSusp(s, 'EMPIRE', 4);
          addSusp(s, 'ALLIANCE', 4);
          s.flags.crisisChoice = 6;
          crisisDeed(s, L('Postavili jste se za stávkující tovaryše proti radě i armádám.', 'You stood with the striking journeymen against the council and the armies.'));
          return L('Vystoupili jste na náměstí po boku tovaryšů. Rada ustoupila do večera. Vyslanci si zapsali, že zbrojíř dělá politiku.', 'You stepped onto the square beside the journeymen. The council gave in by evening. The envoys noted that the armourer meddles in politics.');
        },
      },
    ],
  },
  {
    id: 'crisis_plague',
    title: L('Krize: Mor v dolech', 'Crisis: Plague in the Pits'),
    art: '☠',
    cooldown: 99,
    once: true,
    crisis: true,
    condition: isCrisis('PLAGUE'),
    weight: () => 9,
    text: () =>
      L(
        'V šachtách a milířích kolem Brodu se objevila horečka s černými skvrnami. Horníci utíkají. Ranhojič žádá peníze na karanténu, cechmistr chce šachty prostě zavřít.',
        'A fever with black spots has appeared in the shafts and kilns around Ironford. The miners are fleeing. The physician asks for money for a quarantine; the guildmaster wants to simply close the shafts.',
      ),
    options: [
      {
        label: L('Zaplatit ranhojiče (−500 zl.)', 'Pay the physicians (−500 g)'),
        hint: L('Vlastní zdroje stojí jen 1 den, Ceny surovin +4 na pár dní', 'Own sites stop for only 1 day, Material prices +4 for a few days'),
        available: (s) => s.gold >= 500,
        apply: (s) => {
          pay(s, 500, L('Karanténa v dolech', 'Quarantine in the pits'));
          s.flags.sitesHaltUntil = Math.max(s.flags.sitesHaltUntil ?? 0, s.day + 1);
          for (const r of RESOURCES) s.flags[`pressure_${r}`] = (s.flags[`pressure_${r}`] ?? 0) + 4;
          s.flags.crisisChoice = 7;
          crisisDeed(s, L('Zaplatili jste karanténu v dolech a mor se nerozšířil do města.', 'You paid for the quarantine in the pits and the plague never reached the town.'));
          return L('Ranhojiči v kožených maskách uzavřeli dvě šachty. Ostatní jedou dál. Mor se do města nedostal.', 'Physicians in leather masks sealed two shafts. The rest keep working. The plague never reached the town.');
        },
      },
      {
        label: L('Hnát horníky dál', 'Drive the miners on'),
        hint: L('Zdroje jedou dál, pověst ve městě −20, 50 %: nejlepší zdroj −1 úroveň', 'Sites keep running, town reputation −20, 50 %: best site −1 level'),
        apply: (s) => {
          townRep(s, -20);
          s.flags.crisisChoice = 8;
          const owned = RESOURCES.filter((r) => (s.sites?.[r] ?? 0) > 0).sort((a, b) => (s.sites?.[b] ?? 0) - (s.sites?.[a] ?? 0));
          if (owned.length && chance(s, 0.5)) {
            const r = owned[0];
            s.sites![r] = (s.sites![r] ?? 1) - 1;
            return L(`Horníci kopali dál, dokud se nezačali hroutit. ${RESOURCE_INFO[r].name}: štola zavalena, úroveň −1. Město mluví o vrahovi z U Kovadliny.`, `The miners dug on until they began to collapse. ${RESOURCE_INFO[r].name}: shaft caved in, level −1. The town speaks of the murderer from the Anvil.`);
          }
          return L('Horníci kopali dál a měli štěstí. Město to ale vidělo.', 'The miners dug on and were lucky. But the town saw it.');
        },
      },
      {
        label: L('Zavřít šachty', 'Close the shafts'),
        hint: L('Vlastní zdroje 6 dní stojí, Ceny surovin +10 (prodejte zásoby)', 'Own sites stop for 6 days, Material prices +10 (sell your stock)'),
        apply: (s) => {
          s.flags.sitesHaltUntil = Math.max(s.flags.sitesHaltUntil ?? 0, s.day + 6);
          for (const r of RESOURCES) s.flags[`pressure_${r}`] = (s.flags[`pressure_${r}`] ?? 0) + 10;
          s.flags.crisisChoice = 9;
          return L('Šachty jsou zatlučené prkny. Celý kraj je bez železa a uhlí — kdo má zásoby, ten teď určuje ceny.', 'The shafts are boarded up. The whole region is without iron and coal — whoever has stock now sets the prices.');
        },
      },
    ],
  },
);
