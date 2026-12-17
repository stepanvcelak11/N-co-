// Catalog of 12 products, 4 workshops, 5 resources, quality & sabotage rules.
import type {
  GameState,
  ItemDef,
  ItemId,
  Materials,
  OperationStage,
  Quality,
  Resource,
  Role,
  Sabotage,
  Terrain,
  Weather,
  WorkshopId,
} from './types';
import { L } from '../i18n';
import { less, mod } from './skills';

export const RESOURCE_INFO: Record<Resource, { name: string; basePrice: number; icon: string; flavor: string }> = {
  iron: { name: L('Železo', "Iron"), basePrice: 20, icon: '⛏', flavor: L('Ruda a kujné ingoty z Železných dolů.', "Ore and wrought ingots from the Iron Mines.") },
  coal: { name: L('Uhlí', "Coal"), basePrice: 15, icon: '◆', flavor: L('Kvalitní černé uhlí z Uhelných pánví.', "Good black coal from the Coal Basins.") },
  wood: { name: L('Dřevo', "Wood"), basePrice: 12, icon: '▥', flavor: L('Vyschlé tvrdé dřevo — jasan, dub, habr.', "Seasoned hardwood: ash, oak, hornbeam.") },
  sulfur: { name: L('Síra', "Sulfur"), basePrice: 25, icon: '✶', flavor: L('Síra a ledek. Krev alchymie i sabotáže.', "Sulfur and saltpetre. The lifeblood of alchemy and sabotage.") },
  leather: { name: L('Kůže', "Leather"), basePrice: 18, icon: '▣', flavor: L('Tvrzená kůže a voskované plátno.', "Hardened leather and waxed canvas.") },
};

export const WORKSHOP_INFO: Record<WorkshopId, { name: string; icon: string; flavor: string; upgradeCost: number[] }> = {
  FORGE: { name: L('Kovárna', "Forge"), icon: '⚒', flavor: L('Výheň, buchary a kalicí vany se slanou vodou.', "Hearth, trip hammers and brine quenching tubs."), upgradeCost: [0, 650, 1300] },
  CARPENTRY: { name: L('Tesařství', "Carpentry"), icon: '⚙', flavor: L('Hoblíky, lisy na tětivy a jeřáb pro trámy.', "Planes, bowstring presses and a crane for beams."), upgradeCost: [0, 700, 1400] },
  ALCHEMY: { name: L('Alchymie', "Alchemy"), icon: '⚗', flavor: L('Destilační baňky, pec a sklep s ledkem.', "Alembics, a furnace and a saltpetre cellar."), upgradeCost: [0, 600, 1250] },
  LOGISTICS: { name: L('Logistika', "Logistics"), icon: '⚓', flavor: L('Zámečnictví, sedlárna a sklady pro vozatajstvo.', "Locksmithing, saddlery and depots for the wagon trains."), upgradeCost: [0, 650, 1300] },
};

/** Units produced in parallel per order, by workshop level (1..3). */
export const WORKSHOP_CAPACITY = [0, 2, 3, 4];

export const STAGE_INFO: Record<OperationStage, { name: string; desc: string }> = {
  APPROACH: { name: L('Přístup', "Approach"), desc: L('Kolony postupují po otevřeném poli pod palbou z hradeb.', "Columns advance across open ground under fire from the walls.") },
  BOMBARDMENT: { name: L('Ostřelování', "Bombardment"), desc: L('Praky a kuše bijí do zdí. Rozhoduje dostřel.', "Trebuchets and crossbows pound the walls. Range decides.") },
  BREACH: { name: L('Průlom', "Breach"), desc: L('Beranidla u brány, obrněnci v trhlině.', "Rams at the gate, armoured men in the gap.") },
  URBAN_MELEE: { name: L('Boj v hradbách', "Street fighting"), desc: L('Ulice, sklepy, schodiště. Krátké čepele a oheň.', "Streets, cellars, stairwells. Short blades and fire.") },
  SCOUTING: { name: L('Průzkum', "Scouting"), desc: L('Hlídky a šifry hledají slabé místo na břehu.', "Patrols and ciphers look for a weak spot on the bank.") },
  CROSSING: { name: L('Přechod', "Crossing"), desc: L('Pontony a voda po pás. Každý člun se počítá.', "Pontoons and waist-deep water. Every boat counts.") },
  HOLD_LINE: { name: L('Udržení předmostí', "Holding the bridgehead"), desc: L('Píky v řadách proti protiútoku.', "Pikes in rank against the counter-attack.") },
  AMBUSH: { name: L('Přepadení v průsmyku', "Ambush in the pass"), desc: L('Skály, mlha a kuše shora.', "Rocks, fog and crossbows from above.") },
  TUNNEL_FIGHT: { name: L('Boj o šachty', "Fight for the shafts"), desc: L('Tma, dým a krátké zbraně v chodbách.', "Darkness, smoke and short weapons in the tunnels.") },
  CONSOLIDATION: { name: L('Zajištění', "Consolidation"), desc: L('Opevňování dobytých šachet a čistky.', "Fortifying the captured shafts and mopping up.") },
  LAST_STAND: { name: L('Poslední bašta', "Last bastion"), desc: L('Obránci hlavního města bojují o každý kámen.', "The capital's defenders fight for every stone.") },
  ATTRITION: { name: L('Opotřebení', "Attrition"), desc: L('Pat. Zákopy, hlad a nemoci rozhodují.', "Stalemate. Trenches, hunger and disease decide.") },
};

export const WEATHER_INFO: Record<Weather, { name: string; icon: string; desc: string }> = {
  CLEAR: { name: L('Jasno', "Clear"), icon: '☀', desc: L('Dobrá viditelnost, suché tětivy.', "Good visibility, dry bowstrings.") },
  RAIN: { name: L('Déšť', "Rain"), icon: '☂', desc: L('Bláto, mokrý střelný prach, rez.', "Mud, wet powder, rust.") },
  FOG: { name: L('Mlha', "Fog"), icon: '≋', desc: L('Střelci naslepo, přepady a dýmovnice silnější.', "Archers shoot blind; ambushes and smoke are stronger.") },
  FROST: { name: L('Mráz', "Frost"), icon: '❄', desc: L('Omrzliny a praskající ocel. Bez výstroje ztráty.', "Frostbite and cracking steel. Losses without winter gear.") },
  STORM: { name: L('Bouře', "Storm"), icon: '⚡', desc: L('Vichr láme praky a strhává pontony.', "Gales break trebuchets and tear pontoons away.") },
};

const qn = (std: string, mw: string, sub: string): Record<Quality, string> => ({
  STANDARD: std,
  MASTERWORK: mw,
  SUBSTITUTE: sub,
});

export const CATALOG: Record<ItemId, ItemDef> = {
  light_blades: {
    id: 'light_blades',
    name: L('Lehké čepele a tesáky', "Light blades and falchions"),
    short: L('Čepele', "Blades"),
    workshop: 'FORGE',
    productionDays: 1,
    materials: { iron: 2, coal: 1, wood: 1 },
    baseSellPrice: 135,
    basePower: 12,
    phaseMultipliers: { URBAN_MELEE: 1.4, TUNNEL_FIGHT: 1.3, LAST_STAND: 1.3, BOMBARDMENT: 0.6 },
    terrainMultipliers: { SWAMP: 1.4 },
    weatherMultipliers: { FOG: 1.1 },
    roleMultipliers: {},
    failureText: L('čepele se při prvních sečných úderech zlomily u záštity jako led', "the blades snapped at the guard like ice at the first cuts"),
    qualityNames: qn(L('Brodské tesáky', "Ironford falchions"), L('Damascénské tesáky „Vlnovka“', "Damascus falchions \"Ripple\""), L('Šrotové tesáky', "Scrap falchions")),
    icon: '🗡',
  },
  heavy_plate: {
    id: 'heavy_plate',
    name: L('Plátová zbroj', "Plate armour"),
    short: L('Plát', "Plate"),
    workshop: 'FORGE',
    productionDays: 2,
    materials: { iron: 5, coal: 3, leather: 2 },
    baseSellPrice: 380,
    basePower: 30,
    phaseMultipliers: { BREACH: 1.5, HOLD_LINE: 1.2, CROSSING: 0.6 },
    terrainMultipliers: { FORTRESS: 1.5, CITADEL: 1.3, SWAMP: 0.55 },
    weatherMultipliers: { RAIN: 0.55, FROST: 0.85 },
    roleMultipliers: {},
    failureText: L('nýty na ramenních plátech praskly a kyrysníci zůstali bez ochrany v trhlině hradeb', "the pauldron rivets burst and the cuirassiers stood unprotected in the breach"),
    qualityNames: qn(L('Brodský kyrys', "Ironford cuirass"), L('Kalený plát „Ocelový kostel“', "Tempered plate \"Steel Chapel\""), L('Plechová vesta', "Tin vest")),
    icon: '🛡',
    strategic: true,
  },
  halberds: {
    id: 'halberds',
    name: L('Píky a halapartny', "Pikes and halberds"),
    short: L('Halapartny', "Halberds"),
    workshop: 'FORGE',
    productionDays: 1,
    materials: { iron: 3, coal: 1, wood: 2 },
    baseSellPrice: 195,
    basePower: 18,
    phaseMultipliers: { BREACH: 1.2, HOLD_LINE: 1.4, AMBUSH: 1.2 },
    terrainMultipliers: { MINES: 1.45 },
    weatherMultipliers: {},
    roleMultipliers: { DEFENSE: 1.2 },
    failureText: L('čepele halaparten se při nárazu jízdy ulomily z ratišť', "the halberd heads broke off their hafts at the cavalry charge"),
    qualityNames: qn(L('Pohraniční halapartny', "Border halberds"), L('Halapartny „Hradní zeď“', "Halberds \"Castle Wall\""), L('Kopí z prutového železa', "Bar-iron spears")),
    icon: '⚔',
  },
  heavy_crossbows: {
    id: 'heavy_crossbows',
    name: L('Těžké kladkové kuše', "Heavy windlass crossbows"),
    short: L('Kuše', "Crossbows"),
    workshop: 'CARPENTRY',
    productionDays: 1,
    materials: { iron: 2, wood: 3, leather: 1 },
    baseSellPrice: 190,
    basePower: 20,
    phaseMultipliers: { BOMBARDMENT: 1.5, AMBUSH: 1.4, SCOUTING: 1.2, URBAN_MELEE: 0.7 },
    terrainMultipliers: { MINES: 1.1 },
    weatherMultipliers: { RAIN: 0.8, FOG: 0.7, STORM: 0.75 },
    roleMultipliers: { DEFENSE: 1.3 },
    failureText: L('oslabené čepy lučišť vylétly ze lůžek a zmrzačily samotné střelce', "the weakened bow pins flew out of their seats and maimed the crossbowmen"),
    qualityNames: qn(L('Kladkové kuše', "Windlass crossbows"), L('Kuše „Jestřáb“ s ocelovým lučištěm', "Crossbows \"Hawk\" with steel prods"), L('Kuše z nekaleného prutu', "Untempered crossbows")),
    icon: '🏹',
  },
  siege_ram: {
    id: 'siege_ram',
    name: L('Okované beranidlo', "Iron-shod ram"),
    short: L('Beranidlo', "Ram"),
    workshop: 'CARPENTRY',
    productionDays: 2,
    materials: { iron: 4, wood: 6, leather: 2 },
    baseSellPrice: 395,
    basePower: 38,
    phaseMultipliers: { BREACH: 1.8, LAST_STAND: 1.4, APPROACH: 0.5, CROSSING: 0.3, URBAN_MELEE: 0.4, AMBUSH: 0.4 },
    terrainMultipliers: { FORTRESS: 1.2, CITADEL: 1.2, SWAMP: 0.4 },
    weatherMultipliers: { RAIN: 0.85 },
    roleMultipliers: { DEFENSE: 0.4 },
    failureText: L('okovaná hlavice se po třetím úderu odlomila a zasypala posádku beranidla', "the iron head broke off after the third blow and buried the ram crew"),
    qualityNames: qn(L('Okované beranidlo', "Iron-shod ram"), L('Beranidlo „Kovadlina“ s bronzovou hlavou', "Ram \"Anvil\" with a bronze head"), L('Trámové beranidlo', "Timber ram")),
    icon: '🐏',
    strategic: true,
  },
  trebuchet: {
    id: 'trebuchet',
    name: L('Obléhací prak', "Siege trebuchet"),
    short: L('Prak', "Trebuchet"),
    workshop: 'CARPENTRY',
    productionDays: 3,
    materials: { iron: 5, wood: 8, leather: 3 },
    baseSellPrice: 620,
    basePower: 60,
    phaseMultipliers: { BOMBARDMENT: 2.0, LAST_STAND: 1.3, APPROACH: 0.6, URBAN_MELEE: 0, TUNNEL_FIGHT: 0.1, CROSSING: 0.4, AMBUSH: 0.2 },
    terrainMultipliers: { SWAMP: 0.5, MINES: 0.6 },
    weatherMultipliers: { STORM: 0.5, FOG: 0.7 },
    roleMultipliers: {},
    failureText: L('rameno praku se při napnutí rozštíplo vedví a protiváha rozdrtila obsluhu', "the trebuchet arm split in two under tension and the counterweight crushed the crew"),
    qualityNames: qn(L('Obléhací prak', "Siege trebuchet"), L('Trebuchet „Kladivo Boží“', "Trebuchet \"Hammer of God\""), L('Slátaný prak', "Cobbled trebuchet")),
    icon: '🏰',
    strategic: true,
  },
  greek_fire: {
    id: 'greek_fire',
    name: L('Zápalné hliněné nádoby', "Incendiary clay pots"),
    short: L('Řecký oheň', "Greek fire"),
    workshop: 'ALCHEMY',
    productionDays: 1,
    materials: { coal: 1, sulfur: 3 },
    baseSellPrice: 195,
    basePower: 26,
    phaseMultipliers: { URBAN_MELEE: 1.7, BOMBARDMENT: 1.3, BREACH: 1.4, TUNNEL_FIGHT: 1.3 },
    terrainMultipliers: { SWAMP: 0.8 },
    weatherMultipliers: { RAIN: 0.4, STORM: 0.6 },
    roleMultipliers: { DEFENSE: 1.15 },
    failureText: L('přesycená směs vzplála už v rukou vrhačů a oheň se rozlil po vlastních liniích', "the oversaturated mix ignited in the throwers' hands and fire spread along their own lines"),
    qualityNames: qn(L('Zápalné nádoby', "Incendiary pots"), L('Oheň „Dračí dech“', "Fire \"Dragon's Breath\""), L('Smolné hrnce', "Pitch pots")),
    icon: '🔥',
  },
  field_medicine: {
    id: 'field_medicine',
    name: L('Polní masti a elixíry', "Field salves and elixirs"),
    short: L('Masti', "Salves"),
    workshop: 'ALCHEMY',
    productionDays: 1,
    materials: { sulfur: 1, leather: 2 },
    baseSellPrice: 140,
    basePower: 8,
    phaseMultipliers: { ATTRITION: 2.0 },
    terrainMultipliers: { SWAMP: 1.3 },
    weatherMultipliers: {},
    roleMultipliers: {},
    failureText: L('masti zplesnivěly a ranhojiči rozšířili mezi raněnými sněť', "the salves went mouldy and the surgeons spread gangrene among the wounded"),
    qualityNames: qn(L('Polní masti', "Field salves"), L('Elixír „Svatá Agáta“', "Elixir \"Saint Agatha\""), L('Žluklé sádlo s bylinami', "Rancid lard with herbs")),
    special: L('Snižuje ztráty živé síly a morálky mezi dny operace o 45 %.', "Cuts troop and morale losses between operation days by 45 %."),
    icon: '⚕',
  },
  smoke_bombs: {
    id: 'smoke_bombs',
    name: L('Slepé dýmovnice', "Blinding smoke bombs"),
    short: L('Dýmovnice', "Smoke bombs"),
    workshop: 'ALCHEMY',
    productionDays: 1,
    materials: { coal: 2, sulfur: 2 },
    baseSellPrice: 170,
    basePower: 10,
    phaseMultipliers: { APPROACH: 1.6, AMBUSH: 1.4, CROSSING: 1.3, SCOUTING: 1.2 },
    terrainMultipliers: {},
    weatherMultipliers: { FOG: 1.3, STORM: 0.5, RAIN: 0.7 },
    roleMultipliers: { ATTACK: 1.2 },
    failureText: L('dýmovnice vybuchly předčasně a oslepily vlastní kolonu', "the smoke bombs went off early and blinded their own column"),
    qualityNames: qn(L('Slepé dýmovnice', "Blinding smoke bombs"), L('Dým „Černá vdova“', "Smoke \"Black Widow\""), L('Čadivé hrnce', "Sooty pots")),
    special: L('Ruší obranný bonus nepřítele ve fázi Přístup (a Přechod).', "Cancels the enemy's defence bonus in the Approach (and Crossing) phase."),
    icon: '💨',
  },
  pontoons: {
    id: 'pontoons',
    name: L('Skládací pontony', "Folding pontoons"),
    short: L('Pontony', "Pontoons"),
    workshop: 'LOGISTICS',
    productionDays: 2,
    materials: { iron: 2, wood: 5, leather: 3 },
    baseSellPrice: 330,
    basePower: 15,
    phaseMultipliers: { CROSSING: 2.0, SCOUTING: 1.2 },
    terrainMultipliers: { BRIDGE: 1.3, SWAMP: 1.3 },
    weatherMultipliers: { STORM: 0.6 },
    roleMultipliers: { DEFENSE: 0.5 },
    failureText: L('spoje pontonů povolily uprostřed proudu a celá rota šla ke dnu', "the pontoon joints gave way mid-stream and a whole company went under"),
    qualityNames: qn(L('Skládací pontony', "Folding pontoons"), L('Pontony „Převozník“ s měděnými plováky', "Pontoons \"Ferryman\" with copper floats"), L('Vory ze sudů', "Barrel rafts")),
    special: L('Nutné k přechodu Kamenného mostu a Bažin. Bez nich útočník −50 %.', "Needed to cross the Stone Bridge and the Marshes. Without them the attacker is −50 %."),
    icon: '⛵',
    strategic: true,
  },
  winter_gear: {
    id: 'winter_gear',
    name: L('Zateplená výstroj a zásoby', "Winter gear and supplies"),
    short: L('Výstroj', "Winter gear"),
    workshop: 'LOGISTICS',
    productionDays: 1,
    materials: { wood: 1, leather: 3 },
    baseSellPrice: 140,
    basePower: 10,
    phaseMultipliers: { ATTRITION: 1.5 },
    terrainMultipliers: { MINES: 1.3 },
    weatherMultipliers: { FROST: 2.0 },
    roleMultipliers: {},
    failureText: L('švy kožichů povolily a vojáci mrzli v roztrhaných plachtách', "the fur coats came apart at the seams and soldiers froze in torn canvas"),
    qualityNames: qn(L('Zateplená výstroj', "Winter gear"), L('Kožichy „Severní vlk“', "Furs \"Northern Wolf\""), L('Pytlovina s výplní', "Padded sackcloth")),
    special: L('Eliminuje ztráty v zimě (od 31. dne) a v Horském průsmyku.', "Removes losses in winter (from day 31) and in the Mountain Pass."),
    icon: '🧥',
  },
  cipher_wheels: {
    id: 'cipher_wheels',
    name: L('Mosazné šifrovací válce', "Brass cipher wheels"),
    short: L('Šifry', "Ciphers"),
    workshop: 'LOGISTICS',
    productionDays: 2,
    materials: { iron: 3, coal: 2 },
    baseSellPrice: 280,
    basePower: 14,
    phaseMultipliers: { SCOUTING: 1.5, AMBUSH: 1.3 },
    terrainMultipliers: {},
    weatherMultipliers: { FOG: 1.2 },
    roleMultipliers: {},
    failureText: L('ozubení válců se zadřelo a rozkazy dorazily zkomolené', "the wheel teeth seized and orders arrived garbled"),
    qualityNames: qn(L('Šifrovací válce', "Cipher wheels"), L('Válce „Mlčenlivý mnich“', "Wheels \"Silent Monk\""), L('Válce z mosazného šrotu', "Scrap brass wheels")),
    special: L('+15 % ke koordinaci (celkové síle) armády ve všech fázích.', "+15 % army coordination (total strength) in every phase."),
    icon: '⚙',
    strategic: true,
  },
};

export const ITEM_IDS = Object.keys(CATALOG) as ItemId[];

export const QUALITY_INFO: Record<Quality, { name: string; materialMult: number; powerMult: number; priceMult: number; trust: number }> = {
  STANDARD: { name: L('Standard', "Standard"), materialMult: 1, powerMult: 1, priceMult: 1, trust: 0 },
  MASTERWORK: { name: L('Mistrovská', "Masterwork"), materialMult: 1.5, powerMult: 1.35, priceMult: 1.4, trust: 4 },
  SUBSTITUTE: { name: L('Náhražka', "Substitute"), materialMult: 0.6, powerMult: 0.8, priceMult: 1, trust: 0 },
};

export const SABOTAGE_INFO: Record<
  Sabotage,
  { name: string; short: string; desc: string; suspicion: number; detectChance: number; extra: Materials; risk: string }
> = {
  NONE: { name: L('Žádná', "None"), short: '—', desc: L('Poctivá práce.', "Honest work."), suspicion: 0, detectChance: 0, extra: {}, risk: L('Žádné', "None") },
  BRITTLE_ALLOY: {
    name: L('Křehká ocel', "Brittle steel"),
    short: L('Křehká', "Brittle"),
    desc: L('Přesycení sírou / oslabené čepy. 45 % šance na katastrofální rozpad v boji (−18 morálky kupci).', "Sulfur-saturated / weakened pins. 45 % chance of catastrophic failure in battle (−18 morale for the buyer)."),
    suspicion: 22,
    detectChance: 1, // when it shatters, evidence is always left behind
    extra: { sulfur: 1 },
    risk: L('Vysoké (+22 při rozpadu)', "High (+22 if it shatters)"),
  },
  OFF_BALANCE: {
    name: L('Špatné těžiště', "Off balance"),
    short: L('Těžiště', "Balance"),
    desc: L('Tichá sabotáž: −25 % efektivity dodávky.', "Quiet sabotage: −25 % effectiveness of the delivery."),
    suspicion: 4,
    detectChance: 0.3,
    extra: {},
    risk: L('Nízké (+4, 30 %/den)', "Low (+4, 30 %/day)"),
  },
  BACKDOOR_FLAW: {
    name: L('Konstrukční slabina', "Hidden flaw"),
    short: L('Slabina', "Flaw"),
    desc: L('Funguje normálně, ale protistrana dostane +25 % k síle v dané bitvě.', "Works normally, but the enemy gets +25 % strength in that battle."),
    suspicion: 10,
    detectChance: 0.35,
    extra: {},
    risk: L('Střední (+10, 35 %/den)', "Medium (+10, 35 %/day)"),
  },
};

export function scaledMaterials(itemId: ItemId, quality: Quality, sabotage: Sabotage, qty: number, s?: Pick<GameState, 'skills'>): Materials {
  const def = CATALOG[itemId];
  const mult = (quality === 'MASTERWORK' && s ? Math.max(1, QUALITY_INFO[quality].materialMult - mod(s, 'mwMat')) : QUALITY_INFO[quality].materialMult) * (s ? less(s, 'matSave', 0.6) : 1);
  const out: Materials = {};
  for (const [res, amount] of Object.entries(def.materials) as [Resource, number][]) {
    out[res] = Math.max(1, Math.ceil(amount * mult * qty - 1e-9));
  }
  for (const [res, amount] of Object.entries(SABOTAGE_INFO[sabotage].extra) as [Resource, number][]) {
    // +1 sulfur per batch (the order), not per unit
    out[res] = (out[res] ?? 0) + amount;
  }
  return out;
}

/** Effectiveness multiplier of an item in a given tactical context (before quality/sabotage). */
export function contextMultiplier(
  itemId: ItemId,
  stage: OperationStage,
  terrain: Terrain,
  weather: Weather,
  role: Role,
): number {
  const d = CATALOG[itemId];
  return (
    (d.phaseMultipliers[stage] ?? 1) *
    (d.terrainMultipliers[terrain] ?? 1) *
    (d.weatherMultipliers[weather] ?? 1) *
    (d.roleMultipliers[role] ?? 1)
  );
}

export function lotName(itemId: ItemId, quality: Quality): string {
  return CATALOG[itemId].qualityNames[quality];
}

export function materialCostAtPrices(materials: Materials, prices: Record<Resource, number>): number {
  let s = 0;
  for (const [res, amount] of Object.entries(materials) as [Resource, number][]) s += amount * prices[res];
  return s;
}
