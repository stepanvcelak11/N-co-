// Catalog of 12 products, 4 workshops, 5 resources, quality & sabotage rules.
import type {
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

export const RESOURCE_INFO: Record<Resource, { name: string; basePrice: number; icon: string; flavor: string }> = {
  iron: { name: 'Železo', basePrice: 20, icon: '⛏', flavor: 'Ruda a kujné ingoty z Železných dolů.' },
  coal: { name: 'Uhlí', basePrice: 15, icon: '◆', flavor: 'Kvalitní černé uhlí z Uhelných pánví.' },
  wood: { name: 'Dřevo', basePrice: 12, icon: '▥', flavor: 'Vyschlé tvrdé dřevo — jasan, dub, habr.' },
  sulfur: { name: 'Síra', basePrice: 25, icon: '✶', flavor: 'Síra a ledek. Krev alchymie i sabotáže.' },
  leather: { name: 'Kůže', basePrice: 18, icon: '▣', flavor: 'Tvrzená kůže a voskované plátno.' },
};

export const WORKSHOP_INFO: Record<WorkshopId, { name: string; icon: string; flavor: string; upgradeCost: number[] }> = {
  FORGE: { name: 'Kovárna', icon: '⚒', flavor: 'Výheň, buchary a kalicí vany se slanou vodou.', upgradeCost: [0, 650, 1300] },
  CARPENTRY: { name: 'Tesařství', icon: '⚙', flavor: 'Hoblíky, lisy na tětivy a jeřáb pro trámy.', upgradeCost: [0, 700, 1400] },
  ALCHEMY: { name: 'Alchymie', icon: '⚗', flavor: 'Destilační baňky, pec a sklep s ledkem.', upgradeCost: [0, 600, 1250] },
  LOGISTICS: { name: 'Logistika', icon: '⚓', flavor: 'Zámečnictví, sedlárna a sklady pro vozatajstvo.', upgradeCost: [0, 650, 1300] },
};

/** Units produced in parallel per order, by workshop level (1..3). */
export const WORKSHOP_CAPACITY = [0, 2, 3, 4];

export const STAGE_INFO: Record<OperationStage, { name: string; desc: string }> = {
  APPROACH: { name: 'Přístup', desc: 'Kolony postupují po otevřeném poli pod palbou z hradeb.' },
  BOMBARDMENT: { name: 'Ostřelování', desc: 'Praky a kuše bijí do zdí. Rozhoduje dostřel.' },
  BREACH: { name: 'Průlom', desc: 'Beranidla u brány, obrněnci v trhlině.' },
  URBAN_MELEE: { name: 'Boj v hradbách', desc: 'Ulice, sklepy, schodiště. Krátké čepele a oheň.' },
  SCOUTING: { name: 'Průzkum', desc: 'Hlídky a šifry hledají slabé místo na břehu.' },
  CROSSING: { name: 'Přechod', desc: 'Pontony a voda po pás. Každý člun se počítá.' },
  HOLD_LINE: { name: 'Udržení předmostí', desc: 'Píky v řadách proti protiútoku.' },
  AMBUSH: { name: 'Přepadení v průsmyku', desc: 'Skály, mlha a kuše shora.' },
  TUNNEL_FIGHT: { name: 'Boj o šachty', desc: 'Tma, dým a krátké zbraně v chodbách.' },
  CONSOLIDATION: { name: 'Zajištění', desc: 'Opevňování dobytých šachet a čistky.' },
  LAST_STAND: { name: 'Poslední bašta', desc: 'Obránci hlavního města bojují o každý kámen.' },
  ATTRITION: { name: 'Opotřebení', desc: 'Pat. Zákopy, hlad a nemoci rozhodují.' },
};

export const WEATHER_INFO: Record<Weather, { name: string; icon: string; desc: string }> = {
  CLEAR: { name: 'Jasno', icon: '☀', desc: 'Dobrá viditelnost, suché tětivy.' },
  RAIN: { name: 'Déšť', icon: '☂', desc: 'Bláto, mokrý střelný prach, rez.' },
  FOG: { name: 'Mlha', icon: '≋', desc: 'Střelci naslepo, přepady a dýmovnice silnější.' },
  FROST: { name: 'Mráz', icon: '❄', desc: 'Omrzliny a praskající ocel. Bez výstroje ztráty.' },
  STORM: { name: 'Bouře', icon: '⚡', desc: 'Vichr láme praky a strhává pontony.' },
};

const qn = (std: string, mw: string, sub: string): Record<Quality, string> => ({
  STANDARD: std,
  MASTERWORK: mw,
  SUBSTITUTE: sub,
});

export const CATALOG: Record<ItemId, ItemDef> = {
  light_blades: {
    id: 'light_blades',
    name: 'Lehké čepele a tesáky',
    short: 'Čepele',
    workshop: 'FORGE',
    productionDays: 1,
    materials: { iron: 2, coal: 1, wood: 1 },
    baseSellPrice: 135,
    basePower: 12,
    phaseMultipliers: { URBAN_MELEE: 1.4, TUNNEL_FIGHT: 1.3, LAST_STAND: 1.3, BOMBARDMENT: 0.6 },
    terrainMultipliers: { SWAMP: 1.4 },
    weatherMultipliers: { FOG: 1.1 },
    roleMultipliers: {},
    failureText: 'čepele se při prvních sečných úderech zlomily u záštity jako led',
    qualityNames: qn('Brodské tesáky', 'Damascénské tesáky „Vlnovka“', 'Šrotové tesáky'),
    icon: '🗡',
  },
  heavy_plate: {
    id: 'heavy_plate',
    name: 'Plátová zbroj',
    short: 'Plát',
    workshop: 'FORGE',
    productionDays: 2,
    materials: { iron: 5, coal: 3, leather: 2 },
    baseSellPrice: 380,
    basePower: 30,
    phaseMultipliers: { BREACH: 1.5, HOLD_LINE: 1.2, CROSSING: 0.6 },
    terrainMultipliers: { FORTRESS: 1.5, CITADEL: 1.3, SWAMP: 0.55 },
    weatherMultipliers: { RAIN: 0.55, FROST: 0.85 },
    roleMultipliers: {},
    failureText: 'nýty na ramenních plátech praskly a kyrysníci zůstali bez ochrany v trhlině hradeb',
    qualityNames: qn('Brodský kyrys', 'Kalený plát „Ocelový kostel“', 'Plechová vesta'),
    icon: '🛡',
    strategic: true,
  },
  halberds: {
    id: 'halberds',
    name: 'Píky a halapartny',
    short: 'Halapartny',
    workshop: 'FORGE',
    productionDays: 1,
    materials: { iron: 3, coal: 1, wood: 2 },
    baseSellPrice: 195,
    basePower: 18,
    phaseMultipliers: { BREACH: 1.2, HOLD_LINE: 1.4, AMBUSH: 1.2 },
    terrainMultipliers: { MINES: 1.45 },
    weatherMultipliers: {},
    roleMultipliers: { DEFENSE: 1.2 },
    failureText: 'čepele halaparten se při nárazu jízdy ulomily z ratišť',
    qualityNames: qn('Pohraniční halapartny', 'Halapartny „Hradní zeď“', 'Kopí z prutového železa'),
    icon: '⚔',
  },
  heavy_crossbows: {
    id: 'heavy_crossbows',
    name: 'Těžké kladkové kuše',
    short: 'Kuše',
    workshop: 'CARPENTRY',
    productionDays: 1,
    materials: { iron: 2, wood: 3, leather: 1 },
    baseSellPrice: 190,
    basePower: 20,
    phaseMultipliers: { BOMBARDMENT: 1.5, AMBUSH: 1.4, SCOUTING: 1.2, URBAN_MELEE: 0.7 },
    terrainMultipliers: { MINES: 1.1 },
    weatherMultipliers: { RAIN: 0.8, FOG: 0.7, STORM: 0.75 },
    roleMultipliers: { DEFENSE: 1.3 },
    failureText: 'oslabené čepy lučišť vylétly ze lůžek a zmrzačily samotné střelce',
    qualityNames: qn('Kladkové kuše', 'Kuše „Jestřáb“ s ocelovým lučištěm', 'Kuše z nekaleného prutu'),
    icon: '🏹',
  },
  siege_ram: {
    id: 'siege_ram',
    name: 'Okované beranidlo',
    short: 'Beranidlo',
    workshop: 'CARPENTRY',
    productionDays: 2,
    materials: { iron: 4, wood: 6, leather: 2 },
    baseSellPrice: 395,
    basePower: 38,
    phaseMultipliers: { BREACH: 1.8, LAST_STAND: 1.4, APPROACH: 0.5, CROSSING: 0.3, URBAN_MELEE: 0.4, AMBUSH: 0.4 },
    terrainMultipliers: { FORTRESS: 1.2, CITADEL: 1.2, SWAMP: 0.4 },
    weatherMultipliers: { RAIN: 0.85 },
    roleMultipliers: { DEFENSE: 0.4 },
    failureText: 'okovaná hlavice se po třetím úderu odlomila a zasypala posádku beranidla',
    qualityNames: qn('Okované beranidlo', 'Beranidlo „Kovadlina“ s bronzovou hlavou', 'Trámové beranidlo'),
    icon: '🐏',
    strategic: true,
  },
  trebuchet: {
    id: 'trebuchet',
    name: 'Obléhací prak',
    short: 'Prak',
    workshop: 'CARPENTRY',
    productionDays: 3,
    materials: { iron: 5, wood: 8, leather: 3 },
    baseSellPrice: 620,
    basePower: 60,
    phaseMultipliers: { BOMBARDMENT: 2.0, LAST_STAND: 1.3, APPROACH: 0.6, URBAN_MELEE: 0, TUNNEL_FIGHT: 0.1, CROSSING: 0.4, AMBUSH: 0.2 },
    terrainMultipliers: { SWAMP: 0.5, MINES: 0.6 },
    weatherMultipliers: { STORM: 0.5, FOG: 0.7 },
    roleMultipliers: {},
    failureText: 'rameno praku se při napnutí rozštíplo vedví a protiváha rozdrtila obsluhu',
    qualityNames: qn('Obléhací prak', 'Trebuchet „Kladivo Boží“', 'Slátaný prak'),
    icon: '🏰',
    strategic: true,
  },
  greek_fire: {
    id: 'greek_fire',
    name: 'Zápalné hliněné nádoby',
    short: 'Řecký oheň',
    workshop: 'ALCHEMY',
    productionDays: 1,
    materials: { coal: 1, sulfur: 3 },
    baseSellPrice: 195,
    basePower: 26,
    phaseMultipliers: { URBAN_MELEE: 1.7, BOMBARDMENT: 1.3, BREACH: 1.4, TUNNEL_FIGHT: 1.3 },
    terrainMultipliers: { SWAMP: 0.8 },
    weatherMultipliers: { RAIN: 0.4, STORM: 0.6 },
    roleMultipliers: { DEFENSE: 1.15 },
    failureText: 'přesycená směs vzplála už v rukou vrhačů a oheň se rozlil po vlastních liniích',
    qualityNames: qn('Zápalné nádoby', 'Oheň „Dračí dech“', 'Smolné hrnce'),
    icon: '🔥',
  },
  field_medicine: {
    id: 'field_medicine',
    name: 'Polní masti a elixíry',
    short: 'Masti',
    workshop: 'ALCHEMY',
    productionDays: 1,
    materials: { sulfur: 1, leather: 2 },
    baseSellPrice: 140,
    basePower: 8,
    phaseMultipliers: { ATTRITION: 2.0 },
    terrainMultipliers: { SWAMP: 1.3 },
    weatherMultipliers: {},
    roleMultipliers: {},
    failureText: 'masti zplesnivěly a ranhojiči rozšířili mezi raněnými sněť',
    qualityNames: qn('Polní masti', 'Elixír „Svatá Agáta“', 'Žluklé sádlo s bylinami'),
    special: 'Snižuje ztráty živé síly a morálky mezi dny operace o 45 %.',
    icon: '⚕',
  },
  smoke_bombs: {
    id: 'smoke_bombs',
    name: 'Slepé dýmovnice',
    short: 'Dýmovnice',
    workshop: 'ALCHEMY',
    productionDays: 1,
    materials: { coal: 2, sulfur: 2 },
    baseSellPrice: 170,
    basePower: 10,
    phaseMultipliers: { APPROACH: 1.6, AMBUSH: 1.4, CROSSING: 1.3, SCOUTING: 1.2 },
    terrainMultipliers: {},
    weatherMultipliers: { FOG: 1.3, STORM: 0.5, RAIN: 0.7 },
    roleMultipliers: { ATTACK: 1.2 },
    failureText: 'dýmovnice vybuchly předčasně a oslepily vlastní kolonu',
    qualityNames: qn('Slepé dýmovnice', 'Dým „Černá vdova“', 'Čadivé hrnce'),
    special: 'Ruší obranný bonus nepřítele ve fázi Přístup (a Přechod).',
    icon: '💨',
  },
  pontoons: {
    id: 'pontoons',
    name: 'Skládací pontony',
    short: 'Pontony',
    workshop: 'LOGISTICS',
    productionDays: 2,
    materials: { iron: 2, wood: 5, leather: 3 },
    baseSellPrice: 330,
    basePower: 15,
    phaseMultipliers: { CROSSING: 2.0, SCOUTING: 1.2 },
    terrainMultipliers: { BRIDGE: 1.3, SWAMP: 1.3 },
    weatherMultipliers: { STORM: 0.6 },
    roleMultipliers: { DEFENSE: 0.5 },
    failureText: 'spoje pontonů povolily uprostřed proudu a celá rota šla ke dnu',
    qualityNames: qn('Skládací pontony', 'Pontony „Převozník“ s měděnými plováky', 'Vory ze sudů'),
    special: 'Nutné k přechodu Kamenného mostu a Bažin. Bez nich útočník −50 %.',
    icon: '⛵',
    strategic: true,
  },
  winter_gear: {
    id: 'winter_gear',
    name: 'Zateplená výstroj a zásoby',
    short: 'Výstroj',
    workshop: 'LOGISTICS',
    productionDays: 1,
    materials: { wood: 1, leather: 3 },
    baseSellPrice: 140,
    basePower: 10,
    phaseMultipliers: { ATTRITION: 1.5 },
    terrainMultipliers: { MINES: 1.3 },
    weatherMultipliers: { FROST: 2.0 },
    roleMultipliers: {},
    failureText: 'švy kožichů povolily a vojáci mrzli v roztrhaných plachtách',
    qualityNames: qn('Zateplená výstroj', 'Kožichy „Severní vlk“', 'Pytlovina s výplní'),
    special: 'Eliminuje ztráty z Mrazu a Horského průsmyku.',
    icon: '🧥',
  },
  cipher_wheels: {
    id: 'cipher_wheels',
    name: 'Mosazné šifrovací válce',
    short: 'Šifry',
    workshop: 'LOGISTICS',
    productionDays: 2,
    materials: { iron: 3, coal: 2 },
    baseSellPrice: 280,
    basePower: 14,
    phaseMultipliers: { SCOUTING: 1.5, AMBUSH: 1.3 },
    terrainMultipliers: {},
    weatherMultipliers: { FOG: 1.2 },
    roleMultipliers: {},
    failureText: 'ozubení válců se zadřelo a rozkazy dorazily zkomolené',
    qualityNames: qn('Šifrovací válce', 'Válce „Mlčenlivý mnich“', 'Válce z mosazného šrotu'),
    special: '+15 % ke koordinaci (celkové síle) armády ve všech fázích.',
    icon: '⚙',
    strategic: true,
  },
};

export const ITEM_IDS = Object.keys(CATALOG) as ItemId[];

export const QUALITY_INFO: Record<Quality, { name: string; materialMult: number; powerMult: number; priceMult: number; trust: number }> = {
  STANDARD: { name: 'Standard', materialMult: 1, powerMult: 1, priceMult: 1, trust: 0 },
  MASTERWORK: { name: 'Mistrovská', materialMult: 1.5, powerMult: 1.35, priceMult: 1.4, trust: 4 },
  SUBSTITUTE: { name: 'Náhražka', materialMult: 0.6, powerMult: 0.8, priceMult: 1, trust: 0 },
};

export const SABOTAGE_INFO: Record<
  Sabotage,
  { name: string; short: string; desc: string; suspicion: number; detectChance: number; extra: Materials; risk: string }
> = {
  NONE: { name: 'Žádná', short: '—', desc: 'Poctivá práce.', suspicion: 0, detectChance: 0, extra: {}, risk: 'Žádné' },
  BRITTLE_ALLOY: {
    name: 'Křehká ocel',
    short: 'Křehká',
    desc: 'Přesycení sírou / oslabené čepy. 45 % šance na katastrofální rozpad v boji (−18 morálky kupci).',
    suspicion: 22,
    detectChance: 1, // when it shatters, evidence is always left behind
    extra: { sulfur: 1 },
    risk: 'Vysoké (+22 při rozpadu)',
  },
  OFF_BALANCE: {
    name: 'Špatné těžiště',
    short: 'Těžiště',
    desc: 'Tichá sabotáž: −25 % efektivity dodávky.',
    suspicion: 4,
    detectChance: 0.3,
    extra: {},
    risk: 'Nízké (+4, 30 %/den)',
  },
  BACKDOOR_FLAW: {
    name: 'Konstrukční slabina',
    short: 'Slabina',
    desc: 'Funguje normálně, ale protistrana dostane +25 % k síle v dané bitvě.',
    suspicion: 10,
    detectChance: 0.35,
    extra: {},
    risk: 'Střední (+10, 35 %/den)',
  },
};

export function scaledMaterials(itemId: ItemId, quality: Quality, sabotage: Sabotage, qty: number): Materials {
  const def = CATALOG[itemId];
  const mult = QUALITY_INFO[quality].materialMult;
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
