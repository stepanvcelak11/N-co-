# SPEC.md: BALANCE OF IRON — Master Technical, Mathematical & Creative Design Document

## 0. Autonomní kreativní direktiva pro AI vývojáře (Creative Co-Pilot Protocol)
Tato specifikace je pevným technickým a systémovým základem, nikoli stropem. Při implementaci máš **plný mandát a povinnost fungovat jako spoluautor (Lead Game Designer & Systems Architect)**:
1. **Aktivní prohlubování obsahu:** Kdekoli uvidíš příležitost udělat svět živější, atmosféru hustší nebo mechaniky provázanější (např. unikátní osobnosti a hlášky vyslanců, specifické názvy zbraní podle slitiny, skryté synergie mezi výrobky, nečekané řetězové důsledky událostí), **navrhni je a rovnou implementuj**.
2. **Autonomní ladění a refaktoring mechanik:** Pokud při psaní simulace nebo testů zjistíš, že některý vzorec vede k nudné dominanci jedné strategie, ekonomické smyčce bez rizika nebo příliš plochému průběhu bitvy, **sám uprav herní pravidla a konstanty**, aby hra byla napínavá až do posledního dne.
3. **Dokumentace vlastních vylepšení:** Veškeré vlastní nápady, nové mechaniky a úpravy balancu, které nad rámec tohoto dokumentu přidáš, průběžně zapisuj do souboru `DESIGN_NOTES.md` v kořeni projektu.

---

## 1. Vize, atmosféra a cíle hry
**Balance of Iron** je hluboká strategická, ekonomická a špionážní simulační hra (PWA) zasazená do vleklé opotřebovávací války dvou nesmiřitelných mocností. Hráč není generál, ale **majitel neutrální zbrojní manufaktury a stínového obchodního syndikátu** v pohraničním svobodném městě *Železný Brod*.
- **Časový rámec:** 45 herních dnů.
- **Tón a estetika:** Špinavý, taktický steampunk/pozdní středověk (inspirováno *Papers, Please*, *Frostpunk* a *The Banner Saga*). Žádné generické fantasy klišé – důraz na váhu kovu, logistiku, politický cynismus a morální cenu profitu.
- **Podmínky ukončení hry (5 konců):**
  1. **Válečný magnát (Výhra – Zlato):** Přežít 45 dní a nashromáždit `>= 25 000` zlatých čistého jmění.
  2. **Architekt vynuceného míru (Výhra – Diplomacie):** Vyčerpat válečné pokladnice obou frakcí pod `300 zl.` zároveň při udržení fronty na středovém uzlu (`Kamenný most`) – vyhladovělé armády podepíší mír.
  3. **Stínový vládce (Výhra – Moc):** Dosáhnout `>= 90` důvěry u obou frakcí a skoupit jejich válečné dluhopisy v celkové hodnotě `15 000 zl.`.
  4. **Pád do propasti (Prohra):** Důvěra (`trust`) u kterékoli frakce klesne na `0` (poprava za velezradu), bankrot (`gold < 0` po výplatě mezd), nebo dobytí hlavního města jedné ze stran (vítěz znárodní manufakturu).
  5. **Poslední vzdor (Skrytá prohra/výzva):** Obě frakce odhalí hráčovu dvojí hru současně; hráč musí přežít 3 dny obléhání vlastní opevněné dílny pomocí neprodaných zásob ze skladu.

---

## 2. Technologický stack a PWA architektura
- **Core:** React 18+, TypeScript (`strict: true`), Vite.
- **State Management:** Zustand s `persist` middlewarem (automatické ukládání do `localStorage` + export/import uložené pozice do JSON souboru).
- **Styling:** Tailwind CSS s vlastní designovou paletou:
  - Pozadí hluboké: `#0d0f12` (uhlová černá)
  - Panely a karty: `#161920` (tmavá břidlice) s 1px okrajem `#2a2f3a`
  - Akcent 1 (Zlato / Mosaz): `#d4a359`
  - Akcent 2 (Impérium / Karmínová): `#b84438`
  - Akcent 3 (Aliance / Měděnka): `#388265`
  - Varování / Sabotáž: `#d97724`
- **Procedurální Audio Engine (`src/audio/soundEngine.ts`):**
  - Čisté **Web Audio API** (nulová závislost na externích audio souborech):
  - Syntetizované efekty: kovový úder kladiva s dozvukem (zadání výroby), cinknutí mincí (prodej), šustění papíru (přepnutí záložky / podpis smlouvy), hluboký buben a vzdálená kanonáda (vyhodnocení dne bitvy), varovný gong (vysoké podezření). Možnost ztlumení v horní liště.
- **PWA (Progressive Web App):**
  - `vite-plugin-pwa` (`registerType: 'autoUpdate'`), precaching všech skriptů, stylů a fontů pro 100% offline hratelnost.
  - `manifest.json`: `"name": "Balance of Iron"`, `"display": "standalone"`, `"orientation": "landscape"`, `"theme_color": "#0d0f12"`, `"background_color": "#0d0f12"`, vygenerované PNG ikony `192x192` a `512x512`.

---

## 3. Responzivní design: Landscape-First (Mobil, Tablet, PC)
Aplikace je navržena **výhradně na šířku (Landscape)** jako taktický pracovní stůl.
- **Orientation Guard:** Při detekci portrétového režimu (`height > width`) se přes celou obrazovku vykreslí modální překryv s SVG ilustrací otáčejícího se zařízení a výzvou: *"Otočte zařízení na šířku pro vstup do manufaktury"*.
- **Pevný viewport (`h-[100dvh] w-[100dvw] overflow-hidden`):** Hlavní rámec nikdy nescrolluje; scrollují pouze vnitřní seznamy (zakázky, kronika, katalog receptů).
- **Adaptivní breakpointy:**
  - **Mobil Landscape (`width < 900px`, výška `360–450px`):** Kompaktní horní lišta (`h-10`), úzký levý navigační rail (`w-14`, pouze ikony + notifikační odznaky), pracovní plocha rozdělená na 2 sloupce `50/50` s kompaktním písmem a dotykovými cíli `min-h-[40px]`.
  - **Tablet Landscape (`900px – 1280px`):** Horní lišta (`h-12`), levý rail (`w-40` s ikonami i popisky), dvousloupcový pracovní prostor `45/55`.
  - **Desktop (`> 1280px`):** Horní lišta (`h-12`), levý rail (`w-48`), třísloupcový taktický dashboard (vpravo je vždy připnutý kompaktní přehled fronty a posledního hlášení z bojiště).

---

## 4. Hluboká ekonomika, výroba a sabotáže (`src/engine/catalog.ts`)

### A. Suroviny a dynamický trh (5 komodit)
1. `iron` (Železná ruda a ingoty) – základní cena `20 zl.`
2. `coal` (Kvalitní černé uhlí) – základní cena `15 zl.`
3. `wood` (Vyschlé tvrdé dřevo) – základní cena `12 zl.`
4. `sulfur` (Síra a ledek) – základní cena `25 zl.` (klíčová pro alchymii i sabotáže)
5. `leather` (Tvrzená kůže a plátno) – základní cena `18 zl.`

**Vzorec ceny surovin:**
`currentPrice = basePrice * nodeControlModifier * warDemandModifier * randomFluctuation(0.9, 1.15)`
- Pokud *Železné doly* drží frakce, s níž má hráč `trust > 60`, cena `iron` klesá o `30 %`. Pokud jsou doly aktivním bojištěm, cena roste o `+80 %`.

### B. Katalog 12 výrobků ve 4 specializovaných dílnách
Každý výrobek má: `id`, `name`, `workshop`, `productionDays` (`1–3`), `materials`, `baseSellPrice`, `basePower`, `phaseMultipliers` (efektivita v různých fázích bitvy) a `weatherMultipliers`.

1. **Kovárna (`FORGE`):**
   - `light_blades` (**Lehké čepele a tesáky**): `1 den` | `2 iron, 1 coal, 1 wood` | Základní síla `12` | Bonus `+40 %` ve fázi *Boj v hradbách* a v *Bažinách*.
   - `heavy_plate` (**Plátová zbroj**): `2 dny` | `5 iron, 3 coal, 2 leather` | Základní síla `30` | Bonus `+50 %` při *Průlomu* a v *Pevnosti*; postih `-45 %` v *Bažinách* a za *Deště*.
   - `halberds` (**Píky a halapartny**): `1 den` | `3 iron, 1 coal, 2 wood` | Základní síla `18` | Bonus `+45 %` při obraně proti průlomu a v *Horském průsmyku*.
2. **Tesařská a mechanická dílna (`CARPENTRY`):**
   - `heavy_crossbows` (**Těžké kladkové kuše**): `1 den` | `2 iron, 3 wood, 1 leather` | Základní síla `20` | Bonus `+50 %` ve fázi *Ostřelování* a při obraně.
   - `siege_ram` (**Okované beranidlo**): `2 dny` | `4 iron, 6 wood, 2 leather` | Základní síla `38` | Kritické (`+80 %`) ve fázi *Průlom* při obléhání.
   - `trebuchet` (**Obléhací prak**): `3 dny` | `5 iron, 8 wood, 3 leather` | Základní síla `60` | Devastující (`+100 %`) ve fázi *Ostřelování*; bezcenné v *Boji v hradbách*.
3. **Alchymistická laboratoř (`ALCHEMY`):**
   - `greek_fire` (**Zápalné hliněné nádoby**): `1 den` | `1 coal, 3 sulfur` | Základní síla `26` | Bonus `+70 %` v *Boji v hradbách* a proti nepřátelským obléhacím strojům; `-60 %` za *Deště*.
   - `field_medicine` (**Polní masti a elixíry**): `1 den` | `1 sulfur, 2 leather` | Základní síla `8` | **Speciální efekt:** Snižuje ztráty živé síly a morálky armády mezi dny vícedenní operace o `45 %`.
   - `smoke_bombs` (**Slepé dýmovnice**): `1 den` | `2 coal, 2 sulfur` | Základní síla `10` | **Speciální efekt:** Ruší obranný bonus nepřítele ve fázi *Přístup* na otevřeném poli.
4. **Logistika a zámečnictví (`LOGISTICS`):**
   - `pontoons` (**Skládací pontony**): `2 dny` | `2 iron, 5 wood, 3 leather` | Základní síla `15` | **Speciální efekt:** Nutné pro překročení *Kamenného mostu* a *Bažin* (bez nich má útočník `-50 %` postih).
   - `winter_gear` (**Zateplená výstroj a zásoby**): `1 den` | `1 wood, 3 leather` | Základní síla `10` | **Speciální efekt:** Eliminuje ztráty z *Mrazu* a *Horského průsmyku*.
   - `cipher_wheels` (**Mosazné šifrovací válce**): `2 dny` | `3 iron, 2 coal` | Základní síla `14` | **Speciální efekt:** Zvyšuje celkovou koordinaci armády (`+15 %` k celkové bojové síle ve všech fázích).

### C. Kvalita zpracování a 4 typy sabotáží
Při vložení dávky do výrobní fronty dílny volí hráč:
1. **Materiálový standard:**
   - `STANDARD`: `100 %` surovin, `1.0x` výkon, `1.0x` prodejní cena.
   - `MASTERWORK`: `150 %` surovin, `1.35x` výkon, `1.4x` prodejní cena, `+4 trust` při dodání.
   - `SUBSTITUTE` (Náhražky – dřevěné uhlí/šrot): `60 %` surovin, `0.8x` výkon, `1.0x` prodejní cena (riziko `+5 suspicion` při zjištění nižší životnosti).
2. **Skrytá sabotáž (prodává se za plnou cenu dle zvoleného standardu!):**
   - `NONE`: Bez vady.
   - `BRITTLE_ALLOY` (**Přesycení sírou / oslabené čepy** – stojí navíc `+1 sulfur` na dávku): `45 %` pravděpodobnost katastrofálního rozpadu v bitvě. Při spuštění vynuluje příspěvek zbraně, způsobí kupci těžké ztráty morálky (`-18`), ale zanechá fyzické stopy (`+22 suspicion`).
   - `OFF_BALANCE` (**Posunuté těžiště / nepřesné mířidla**): Tichá sabotáž – sníží efektivitu dodávky o `25 %`, téměř neodhalitelná (`+4 suspicion`).
   - `BACKDOOR_FLAW` (**Konstrukční slabina / kompromitovaná šifra**): Zbraň funguje kupci normálně, ale **přidá `+25 %` k bojové síle protistrany** v dané bitvě (`+10 suspicion`).

---

## 5. Vícedenní tažení, uzlová mapa a matematika bitev (`src/engine/campaign.ts`)

### A. Uzlová mapa (7 propojených sektorů)
`[0: Severní Citadela (Impérium)]` ⇄ `[1: Železné doly]` ⇄ `[2: Hraniční pevnost]` ⇄ `[3: Kamenný most]` ⇄ `[4: Šeptající bažiny]` ⇄ `[5: Uhelné pánve]` ⇄ `[6: Svobodný přístav (Aliance)]`
- Startovní fronta leží na uzlu `3: Kamenný most`.

### B. Vícedenní operace (3 až 5 dní na jeden uzel)
Dobytí uzlu vyžaduje vícedenní **Operaci**, která postupuje skrze sekvenci fází (`OperationStage`):
- **Uzel `Hraniční pevnost` (4 dny):** `APPROACH` (Přístup) → `BOMBARDMENT` (Ostřelování) → `BREACH` (Průlom) → `URBAN_MELEE` (Boj v hradbách).
- **Uzel `Kamenný most` / `Šeptající bažiny` (3 dny):** `SCOUTING` (Průzkum) → `CROSSING` (Přechod/Vylodění) → `HOLD_LINE` (Udržení předmostí).
- **Uzel `Železné doly` / `Uhelné pánve` (3 dny):** `AMBUSH` (Přepadení v průsmyku) → `TUNNEL_FIGHT` (Boj o šachty) → `CONSOLIDATION` (Zajištění).

### C. Matematický model denního vyhodnocení fáze bitvy
Každý den operace se počítá bojová síla útočníka ($P_{att}$) a obránce ($P_{def}$):
$$P_{side} = \left( BaseTroops \times \frac{Morale}{100} \right) + \sum_{i} \left( ItemPower_i \times PhaseMult_i \times WeatherMult_i \times QualityMult_i \times SabotageMult_i \right) + IntelBonus$$
- **Výsledek dne:** Rozdíl $\Delta P = P_{att} - P_{def}$ posune ukazatel průběhu operace (`operationProgress` od `-100` do `+100`, start `0`).
- Pokud na konci posledního dne operace `operationProgress > 15`, útočník uzel **obsadí** a fronta se posune o 1 uzel dál. Pokud `< -15`, obránce útok **odrazí** a převezme iniciativu pro další operaci. Mezi `-15` a `+15` nastává pat a operace se prodlužuje o 1 opotřebovávací den.
- **Urgentní poptávky mezi dny:** Po každém dni operace systém vyhodnotí, ve které fázi bude bitva zítra, a obě frakce okamžitě vypíšou **Expresní zakázku** na vybavení vhodné pro zítřejší fázi s cenovým bonusem **`+50 %`**, pokud je hráč dodá ještě ten samý den ze skladu nebo z 1denní výroby.

---

## 6. Špionáž, personál dílen a události (`src/engine/espionage.ts` & `events.ts`)

### A. Informační trh (Zpravodajství)
- Když frakce zadá objednávku na specifické vybavení (např. *pontony* nebo *obléhací praky*), hráč získá kartu **Zpravodajský střípek** (např. *"Impérium soustředí obléhací techniku u Hraniční pevnosti"*).
- Hráč může tento střípek v **Audienční síni** prodat protistraně za `350 – 800 zl.` (protistrana pak upraví svou nákupní strategii a získá `+15 % IntelBonus` v příští fázi bitvy).
- **Manipulace s podezřením:** Hráč může za zlato najmout padělatele účetních knih (`-20 suspicion` u vybrané frakce za `500 zl.`) nebo podstrčit důkazy o sabotáži přímo do tábora zkorumpovaného důstojníka dané frakce.

### B. Mistři řemeslníci v dílnách
- Každá ze 4 dílen může mít přiřazeného 1 mistra (najímají se z dostupného poolu).
- Atributy mistra: `name`, `specialty` (dílna), `speedBonus` (`+20 %` šance na zkrácení výroby o 1 den), `dailyWage` (`40–90 zl.`), `loyalty` (`0–100`) a `sympathy` (`EMPIRE` | `ALLIANCE` | `NEUTRAL`).
- **Morální tření:** Pokud mistr sympatizuje s Aliancí a hráč mu zadá výrobu sabotovaných zbraní pro Alianci, ztrácí `-20 loyalty` za každou dávku. Při `loyalty < 15` mistr uteče a zvýší `suspicion` dané frakce o `+30`.

### C. Větvené události (Minimálně 18 událostí)
Spouštějí se na začátku dne podle podmínek (např. vysoké podezření, hladomor při dlouhé válce, mráz, kontrola královského inkvizitora, nabídka pašeráků z podsvětí, stávka kovářů). Každá událost nabízí 2–3 volby s okamžitými i odloženými dopady.

---

## 7. Uživatelské rozhraní (4 pracovní stanice)
1. **`MapView` (Taktická mapa & Fronta):**
   - Interaktivní SVG mapa 7 uzlů s animovanými zásobovacími trasami, indikací držení dolů/pánví a aktivním bojištěm.
   - Panel probíhající vícedenní operace: osa fází (`Den 1/4: Přístup` → `Den 2/4: Ostřelování`...), ukazatel počasí, přetahovaná `operationProgress`, morálka obou armád a podrobný taktický report ze včerejšího dne.
2. **`WorkshopView` (Manufaktura):**
   - 4 karty dílen (Kovárna, Tesařství, Alchymie, Logistika) s přiřazeným mistrem.
   - Konfigurátor výroby: výběr receptu (zobrazuje bonusy pro aktuální fázi bitvy a počasí!), přepínač kvality (`Standard`, `Mistrovská`, `Náhražka`) a přepínač sabotáže (`Žádná`, `Křehká ocel`, `Špatné těžiště`, `Konstrukční slabina`) s jasným zobrazením rizika odhalení.
   - Fronta výroby (zbývající dny do dokončení) a sklad hotových šarží (každá šarže si pamatuje svou kvalitu i typ sabotáže!).
3. **`DiplomacyView` (Audienční síň & Zpravodajství):**
   - Dva symetrické panely vyslanců (*Generál Vane – Severní impérium* vlevo, *Komisařka Lyra – Svobodná aliance* vpravo).
   - Ukazatele `Trust` (0–100 %), `Suspicion` (0–100 %) a `Treasury` (kolik zlata má frakce k dispozici).
   - Přiřazování hotových šarží ze skladu ke konkrétním zakázkám (včetně expresních poptávek z fronty) + tlačítko pro smlouvání o ceně (riziko ztráty důvěry při chamtivosti).
   - Spodní/středový pult **Zpravodajství** pro prodej informací a falšování dokumentů.
4. **`ManagementView` (Trh, Personál & Kronika):**
   - Komoditní trh 5 surovin s nákupem/prodejem a SVG sparkline grafy vývoje cen za posledních 10 dní.
   - Nábor a správa mistrů řemeslníků (výplata prémií pro zvýšení loajality).
   - Finanční rozvaha dne a kompletní filtrovatelná Kronika války.

---

## 8. Architektonická pravidla a testování
- `src/engine/` nesmí obsahovat žádné závislosti na Reactu ani prohlížeči (`window`, `document`).
- Veškerá herní logika je řízena čistými funkcemi v `src/engine/simulation.ts`.
- Vitest testy (`src/engine/__tests__/simulation.test.ts`) musí pokrýt:
  1. Vícedenní výrobu a správné uchování metadat o sabotáži na vyrobených šaržích.
  2. Kompletní vícedenní operaci od 1. dne až po dobytí uzlu a posun fronty.
  3. Vliv všech 3 typů sabotáží na výsledek bitvy a nárůst podezření.
  4. Kontrolu dosažení vítězných i proherních podmínek.
