# DESIGN_NOTES.md — Balance of Iron

Zápisník spoluautora: všechny mechaniky, obsah a úpravy balancu, které jdou **nad rámec SPEC.md**,
nebo které specifikaci zpřesňují tam, kde byla nejednoznačná. Čísla odpovídají konstantám v kódu
(`BATTLE` v `campaign.ts`, `ECONOMY` v `economy.ts`, `ESPIONAGE` v `espionage.ts`, `VICTORY` v `simulation.ts`).

---

## 1. Jak jsem balancoval: boti a 150 simulovaných kampaní

`src/engine/__tests__/bot.ts` obsahuje skriptované hráče, `npm run balance` spustí 30 seedů × 5 strategií:

| Strategie | Popis | Výsledek (30 seedů) |
|---|---|---|
| `idle` | nedělá nic | 30× bankrot (mzdy ~ 100–350 zl./den) |
| `honest-balanced` | poctivě plní zakázky obou stran | Ø jmění 7 600, 28× přežije, 2× padne hlavní město |
| `shark` | + prodává zpravodajství, sabotuje vítěze, padělá knihy | Ø jmění 10 600 |
| `empire-only` | zásobuje jen Impérium | **30× dobytí hlavního města** do ~19. dne |
| `banker-masterwork` | mistrovská kvalita + dluhopisy | Ø jmění 13 300, 3× Stínový vládce |

Cíle, kterých jsem tím dosáhl:
- **Nečinnost je smrt** (bankrot), **jednostrannost je smrt** (dobytí hlavního města) — název hry *Balance* je mechanika, ne ozdoba.
- **Válečný magnát (25 000)** je pro bota nedosažitelný (max ~19 000) → vyžaduje lidský úsudek: expresní zakázky, smlouvání, načasování dluhopisů, mistrovské kusy, intriky.
- **Architekt míru** se nikdy nestane „sám od sebe“ (viz válečná rezerva níže) — je to vědomá strategie.

### Iterace balancu (co bylo špatně a jak jsem to opravil)
1. **Lavinový efekt fronty.** První verze: kdo vyhrál první operaci, dobyl hlavní město do 18. dne i při vyváženém zásobování.
   → Přidány **zásobovací linie** (útočník −12 % za každý uzel nad 2 od vlastního hlavního města, min. ×0.6),
   **bonus domova** (obránce +10 % za každý uzel blíž než 3 k vlastnímu hlavnímu městu), **domobrana** při přeskupení
   (ohrožená strana rekrutuje zdarma) a **návrat morálky k 70** mezi operacemi. Vítězná morálka snížena z +10 na +4.
2. **Propadlé zakázky zabíjely.** Nečinný hráč byl popraven za velezradu do 13. dne, protože každá nabídka při vypršení brala důvěru.
   → Nová mechanika **podepisování zakázek** (viz 3.1). Trestá se jen nesplnění podepsané smlouvy.
3. **Pokladny frakcí vyschly do 15. dne** a mír nastával automaticky.
   → Frakce mají **válečnou rezervu** (1 800 zl., při prohře 700) a běžné zakázky platí jen z přebytku. Expresní zakázky smí sáhnout do rezervy až na 600 zl.
   Pod 300 zl. je tedy dostane jen hráč: prodejem zpravodajství, mírovým jednáním, odprodejem dluhopisů.
4. **Hráčská ekonomika byla bez marže** (Ø jmění ~2 000). → Vyšší daňový příjem frakcí (760 + uzly), ceny výrobků +20 %, víc a větší zakázky u bohatých frakcí.
5. **Důvěra trvale na 100.** → Za dodávku +0,5 (+ mistrovská +4, expres +1,5, dokončení +1) a důvěra nad 60 eroduje o `0,3 + (důvěra − 60) × 0,08` denně. Udržet ≥ 90 u obou (Stínový vládce) vyžaduje mistrovské kusy.

---

## 2. Bitevní model — zpřesnění a rozšíření

- `P = BaseTroops(420) × živá síla % × morálka % × obranný bonus uzlu × domov + Σ položek`, pak násobitele (šifry +15 %, intel +15 %, pontony, mráz, zásobovací linie). Rozdíl × 0,11 + šum ±7 = posun přetahované (max ±42/den).
- Každý výrobek má kromě `phaseMultipliers` a `weatherMultipliers` i **`terrainMultipliers`** (bažiny, pevnost, průsmyk) a **`roleMultipliers`** (kuše/halapartny +20–30 % v obraně, beranidlo v obraně ×0,4, dýmovnice v útoku ×1,2).
- **Opotřebení arzenálu:** dodané zbraně nejsou věčné — každý bitevní den se spotřebuje 32 % (oheň a dým 50 %, pontony při Přechodu 55 %, šifry 12 %). Armády proto potřebují průběžné dodávky.
- **Hlavní města mají 5 fází** (přidána fáze `LAST_STAND` — Poslední bašta) a obranu ×1,4–1,45.
- **Pontony:** bez nich útočník ve fázi Přechod ×0,5 (dle SPEC) a v Udržení předmostí ×0,8 (posily nemají jak přes vodu).
- **Mráz i Horský průsmyk** (Železné doly): bez zimní výstroje −15 % síly a vyšší ztráty.
- **Dýmovnice** ruší obranný bonus nejen v Přístupu, ale i v Průzkumu a Přechodu (vylodění v dýmu).
- **Pat:** max. 2 opotřebovávací dny; pak iniciativa přejde na stranu s vyšší morálkou a bojuje se o tentýž uzel.
- **Odražený útok:** obránce převezme iniciativu a zahájí **protiofenzivu na uzel, odkud útok přišel** — fronta se houpe oběma směry.
- **Počasí jako Markovův řetězec** se setrvačností a postupným příchodem zimy (pravděpodobnost mrazu roste od 18. dne). Zítřejší počasí je vidět dopředu.
- **Ruka mistra:** šarže si pamatuje, kdo ji vykoval (`craftedBy`) — pro kroniku i forenzní stopy.

## 3. Obchod a ekonomika

### 3.1 Podepisování zakázek (nová mechanika)
Zakázky jsou nejprve **nabídky**. Hráč je může podepsat (+0,5 důvěry) — pak je musí splnit, jinak
`−(3 + 1,5 × chybějící kusy)` důvěry (max 9, polovina při částečném plnění). Nepodepsaná nabídka propadne bez sankce.
První dodávka podepisuje automaticky. Expresní poptávky se nepodepisují a nepenalizují.

### 3.2 Expresní poptávky
Vypisují se ráno pro **zítřejší** fázi bitvy (lhůta do zítřka) — lze je splnit ze skladu ihned, nebo 1denní výrobou zadanou dnes.
Vždy jde o 1denní výrobek s nejvyšší užitností pro danou fázi, terén, počasí a roli frakce. Cena ×1,5, ×1,15 navíc, když frakce prohrává.

### 3.3 AI nákupu frakcí
Užitnost výrobku = průměrný kontextový násobitel přes zbývající fáze operace × síla/cena, se speciálními pravidly
(útočník před přechodem řeky zoufale chce pontony, v zimě výstroj, zdecimovaná armáda masti).
**Prohrávající frakce utrácí víc** a dráž; frakce s ohroženým hlavním městem platí +20 %.
Při podezření > 55 nebo důvěře < 35 inspektoři **odmítají náhražky**.

### 3.4 Válečné dluhopisy
- Koupě po 1 000 zl. (důvěra ≥ 30): peníze jdou do pokladny frakce, +2,5 důvěry, **kupon 1,2 % denně**.
- **Prázdná pokladna platí dodávky dluhopisy** místo zlata (Vane: „Platit budeme. Ve jménu koruny, ne v mincích.“).
- Když frakce nezvládne kupon → **default**, dluhopisy se v čistém jmění počítají za 50 %.
- Odprodej za 90 % — jediný přímý způsob, jak vysát pokladnu (páka pro Architekta míru). Dluhopisy tak propojují všechny tři vítězné cesty.

### 3.5 Trh
- Cena dle SPEC + **tlak trhu**: každý kus nad 4 v jednom nákupu zdraží surovinu o 1,2 %; tlak slábne o 45 % denně (proti hromadění).
- Dřevo dražší při bojích u řeky, kůže v mrazu, síra s počtem alchymistických zakázek.
- Výkup surovin za 78 %.
- Odmítnutí cechovní daně = „cizinecká přirážka“ +25 % na 4 dny.

### 3.6 Dílny a mistři
- **Úrovně dílen** 1–3 (kapacita 2/3/4 ks na zakázku, upgrade 600–1 400 zl.), fronta max. 3 zakázky.
- Zrušení zakázky vrátí suroviny (rozpracované jen z poloviny).
- **Povahové rysy mistrů:** Rozvážný (poloviční ztráty loajality), Mlčenlivý (sabotáže z jeho dílny se odhalují o třetinu hůř, podstrčené důkazy selžou méně často), Zázračné ruce (+15 % zrychlení), Hamižný (dražší, ale prémie +22 místo +15), Zapálený (morální tření ×2 v obou směrech).
- **Morální tření rozšířeno:** sabotáž proti straně, se kterou mistr sympatizuje, −20; neutrální mistr −5; sabotáž proti nepříteli mistrových sympatií **+3** (rád to dělá).
- Propuštěný nespokojený mistr (loajalita < 40) šíří řeči: +8 podezření u své strany.
- Nástupné = 3× denní mzda; každých 6 dní přijde do hostince nový uchazeč.

## 4. Špionáž a podezření
- Zpravodajský střípek vzniká, když frakce objedná **strategický** výrobek (pontony, prak, beranidlo, plát, šifry); hodnota 350–800, platnost 4 dny, max. 3 na frakci.
- Prodej: kupec zaplatí ze své pokladny, získá +15 % v příští fázi a +3 důvěry; **30 % riziko úniku** (+12 podezření u zrazené strany).
- Padělatel knih: −20 podezření, cena roste o 150 zl. s každým použitím (padělatelé zdražují).
- Podstrčené důkazy: 380 zl., −30 podezření a −4 morálky (oběšený důstojník — jméno v hlášení), 25 % riziko prozrazení (+15 podezření, −10 důvěry).
- **Detekce sabotáží je pravděpodobnostní:** Špatné těžiště 30 %/den (+4), Konstrukční slabina 35 %/den (+10), Náhražky 18 %/den (+5) nebo 10 % při převzetí; Křehká ocel zanechá stopy vždy (+22).
- **Konstrukční slabina** se nesčítá: jakákoli vadná šarže v bitvě dá protistraně +25 % (jednou).
- **Odhalení:** při podezření 100 frakce hráče veřejně obviní (−35 důvěry, 6 dní embargo, zrušení zakázek, podezření reset na 70).
  Pokud jsou embarga **obou** frakcí aktivní současně → **Poslední vzdor**.
- Podezření přirozeně vyprchává o 1 denně.

## 5. Poslední vzdor (rozpracování 5. konce)
3 dny obléhání. Útok `150 + 70 × den`; obrana = sklad (kontext `LAST_STAND`, kvalita, ×0,85) + stráže (32) + loajální mistři (≥ 50 loajality, 22).
Sklad se denně spotřebuje ze 40 %. Hradby mají 100 %, škoda = 55 % převahy útoku.
**Vlastní sabotáže se obracejí proti vám:** křehké šarže se rozpadají ve vašich rukou, konstrukční slabiny zvyšují útok o 10 %.
Přežití = `LAST_STAND_SURVIVED` (hořké vítězství), pád = `LAST_STAND_FALLEN`.
Stráže lze najmout událostmi (žoldnéři, dezertér).

Konec po 45 dnech bez magnátského jmění: **Šedý obchodník** (`SURVIVOR`) — šestý, neutrální epilog.

## 6. Atmosféra a obsah
- **Reaktivní vyslanci** (`envoys.ts`): 7 nálad (Zuřivost, Podezíravost, Bankrot, Zoufalství, Triumf, Vřelost, Chlad) podle důvěry, podezření, nedávných rozpadů, pokladny a průběhu operace; každá nálada má vlastní repliky Generála Vanea (chladný aristokrat) a Komisařky Lyry (cynická republikánka). **Žárlivost:** když zásobujete hlavně nepřítele, vyslanec to okomentuje a ztrácí důvěru (−1,5/den).
- **Názvy podle slitiny a kvality:** každý výrobek má 3 jména (např. Brodské tesáky / Damascénské tesáky „Vlnovka“ / Šrotové tesáky).
- **Specifické popisy selhání** pro každý výrobek v bojovém reportu („nýty na ramenních plátech praskly a kyrysníci zůstali bez ochrany v trhlině hradeb“), vč. čísla šarže.
- Bojové hlášky pro každou fázi, jména pluků v poznámkách zakázek, jména oběšených důstojníků.
- **24 událostí** (22 + 2 řetězové): Královský inkvizitor → *Inkvizitor se vrací*; Lyřina prosba → *Lyra splácí dluh*; Vdova z fronty (spouští se jen po skutečném rozpadu křehké šarže a ví, které straně); oheň ve skladu je pravděpodobnější, pokud jste udali pašeráky; Špeh mezi učni s odloženým rizikem prozrazení falešných knih; úvěr Vorlů se splátkou za 10 dní; mírový posel jen když jsou obě pokladny pod 2 500…
  Každá událost má alespoň jednu vždy dostupnou volbu (ověřeno testem).
- **Ranní hlášení** po každém dni: bojiště, výroba, obchod, nové poptávky, včerejší bilance.
- **Kronika** s filtry (Válka, Obchod, Dílna, Intriky, Události) a ukazatele postupu ke všem třem vítězstvím v Rozvaze.

## 7. UI / UX rozhodnutí
- Desktop: třetí sloupec s výrobní frontou, expresními poptávkami a posledním hlášením (dle SPEC). Audienční síň na desktopu ve 3 sloupcích (Impérium | Zpravodajství | Aliance), na mobilu/tabletu přepínač.
- Konfigurátor výroby ukazuje účinnost receptu **zvlášť pro útok a obranu** v dnešní fázi, terénu a počasí, poptávku, stav skladu, odhad tržby vs. nákladů a tlačítko „Dokoupit“ chybějící suroviny.
- Mapa: animované zásobovací trasy od obou hlavních měst k frontě, záře aktivního bojiště, držitel dolů/pánví.
- Odznaky v railu: číslo bitevního dne, počet nečinných dílen, počet zakázek (oranžově při expresu), nespokojení mistři.
- Zvuky: kladivo (výroba), mince (prodej/nákup), pergamen (záložky, smlouvy, události), buben + kanonáda (konec dne s bitvou), gong (podezření ≥ 70, poslední vzdor, konec hry), chybový tón.
- Ikony PWA jsou generovány procedurálně (`npm run icons`, bez závislostí): kovadlina v mosazném ozubeném kole na karmínovo-měděném pozadí.

## 8. „Brutální vylepšení“ (2. iterace)

### 8.1 Obtížnost (`engine/difficulty.ts`)
| | Učeň | Mistr | Cechmistr |
|---|---|---|---|
| Startovní zlato | 3 300 | 2 600 | 1 900 |
| Mzdy | ×0.85 | ×1 | ×1.15 |
| Detekce sabotáže (bitva i přejímka) | ×0.7 | ×1 | ×1.35 |
| Agresivita konkurence | ×0.5 | ×1 | ×1.6 |
| Ceny zakázek | ×1.02 | ×1 | ×0.95 |

Bot test (20 seedů, Ø čisté jmění): **Učeň** poctivý 10 819 / bankéř 20 317 (13× Stínový vládce) · **Mistr** 7 578 / 15 704 (6×) · **Cechmistr** 4 571 / 6 705.
Na Učni je Stínový vládce pro optimální dluhopisovou strategii častý. Nechal jsem to tak záměrně, protože lehká obtížnost má odměňovat objevení té cesty.

### 8.2 Grimmova slévárna — konkurence (`engine/rival.ts`)
- Každý den může odchytit **nepodepsanou** neexpresní nabídku (14 % × agresivita, roste s pověstí). Poctivá šarže Grimmů pak bojuje ve frakčním arzenálu, takže konkurence **posouvá i válku**.
- Pověst nad 40 ukusuje důvěru obou vyslanců (až −0.7/den při 100). Smysl: nutí podepisovat, ne jen sbírat nabídky.
- **Noční návštěva** (550 zl., 60 % úspěch, +10 % s Tichým mistrem, cooldown 5 dní): slévárna stojí 4 dny a pověst klesne o 25. Neúspěch znamená +8 podezření u obou.
- Řetěz událostí **Kartel**: nabídka cenového kartelu (+8 % ke všem cenám) → za pár dní forced událost *Vyšetřování kartelu*. Další událost: **přetažení mistra**.

### 8.3 Černý trh a přejímky
- Pašerák Šklíba vezme celou šarži za 60 % (saturace −8 % za každý nedávný prodej). Zboží skončí v arzenálu **náhodné** armády, takže je to pojistka i hazard s rovnováhou. +2 podezření u obou. Pokud jste pašeráky udali, trh je zavřený.
- **Inspekce při dodání**: nad podezřením 40 má frakce šanci odhalit sabotáž hned na přejímce (viditelnost: křehká slitina 1, slabina 0.75, těžiště 0.45; Tichý mistr ×0.67). Chycená šarže se zabaví bez platby, +15 podezření a −8 důvěry. UI ukazuje riziko 🔍 % přímo na tlačítku *Dodat*, aby hráč riskoval vědomě.

### 8.4 Smlouvání ve třech stupních
Skromně +10 % (základ 50 %, −3 důvěry) / Pevně +20 % (20 %, −6, 25 % stažení nabídky) / Chamtivě +35 % (2 %, −10, 45 % stažení). Šance roste s důvěrou, klesá s podezřením, u zoufalé frakce (pokladna < rezerva) je vyšší. Šance se zobrazuje předem.

### 8.5 Rádce a UX
- **Ukazatel napětí války** v horní liště (přetahovaná Aliance ↔ Impérium; pulzuje, když je hlavní město ohrožené) a varovný řádek na mapě.
- **Mistrova kontrola před soumrakem**: před koncem dne se ukáže checklist (bankrot po mzdách, podepsané zakázky propadající dnes, včetně upozornění „POPRAVA“, expresní poptávky splnitelné ze skladu, nečinné dílny, podezření ≥ 85, ohrožení hlavního města).
- **⚒ Vyrobit** z karty zakázky otevře dílnu s předvybraným receptem a počtem kusů.
- **Animovaná přetahovaná** v ranním hlášení (posun ukazatele ze včerejška na dnešek).
- **Klávesy**: 1–4 pohledy, Enter ukončit den nebo potvrdit, M zvuk, Esc zavřít.
- **Procedurální ambient**: dron D–A z rozladěných pil s dýchajícím filtrem, vítr a vzdálené kladiva. S napětím války se otevírá filtr a přicházejí válečné bubny. Spouští se po prvním gestu, lze vypnout v Pracovně.
- **Síň slávy** (localStorage `boi-hall`, 30 posledních konců) na obrazovce konce a v nastavení. Výběr obtížnosti je v nastavení i při „Nové válce“.
- Uložení: `SAVE_VERSION 2`. Persist i import procházejí přes `migrateSave`, takže staré pozice dostanou obtížnost Mistr a výchozí konkurenci.

## 9. Vizuální přestavba (3. iterace)
Cíl: aby hra mluvila obrazem, ne odstavci. Veškerá grafika je ručně psané SVG (`src/art/`), bez obrázkových souborů. Funguje proto offline a je ostrá na každém rozlišení.
- **Ilustrovaná mapa** (`art/map.tsx`): území stran jako šrafované pásy, hory, lesy, bažina s rákosím, Rudá řeka s odlesky a moře u přístavu. Každý uzel má vlastní budovu (citadela, důl, pevnost, most s Železným Brodem, chýše v bažině, haldy, přístav s lodí) a prapor vlastníka. Armáda útočníka postupuje podle stavu přetahované. Na frontě bliká střet zbraní. Počasí se kreslí přímo do mapy (déšť, mlha, sníh, blesky).
- **Rozpad sil v bitvě** (`BattleReport.forces`): engine nově ukládá, z čeho se skládala síla každé strany (vojsko, jednotlivé výrobky, podíl vaší manufaktury, sabotované a rozpadlé šarže). Graf `ForceBars` to ukazuje jako dva skládané pruhy s ikonami. Hráč konečně *vidí*, jak jeho zboží mění bitvu.
- **12 ikon výrobků, 5 surovin, 4 dílny, 5 počasí** v jednotném rytém stylu.
- **Portréty**: Vane a Lyra mění výraz podle nálady (zuřivost, podezíravost, triumf…). Mistři mají procedurální tváře podle jména (pleť, vlasy, vousy, čepice, brýle) s rámečkem barvy sympatií a výrazem podle loajality.
- **Dílny**: výheň plápolá a jiskří, když se pracuje, a vyhasne, když dílna stojí. Průběh výroby ukazuje kruh s ikonou výrobku. Úroveň dílny je řada kosočtverců.
- **Grafy**: budíky důvěry a podezření, příjmy a výdaje za 14 dní (sloupce nahoru a dolů s hover readoutem), složení čistého jmění, kruhové ukazatele cest k vítězství, pruhy plnění zakázek.
- **Scény**: panorama Železného Brodu pod dnešní oblohou v hlavičce událostí, ranního hlášení, briefingu a konce (svítání pro vítězství, požár pro prohru).
- Datové barvy frakcí v grafech (#cf4f3c / #24a89a) prošly validátorem barvosleposti (deutan ΔE 12,3). Původní brandová zelená #388265 měla příliš nízkou sytost a v grafech splývala. V UI zůstávají brandové barvy, grafy mají vlastní pár. Vždy jsou doplněné popiskem.
- Opravy: uchazeči v hostinci měli duplicitní jména a ženská jména s mužskými příjmeními („Marta Sirný“). Generátor teď volí rod a hlídá unikátnost.
- `prefers-reduced-motion` vypíná všechny animace.

## 10. Rozhozený start, obtížnosti a zkušební hra (4. iterace)

**Oprava vykreslování.** Na Android tabletu se při výrobě trhal obraz. Podezření padlo na CSS transform animace uvnitř zakulacených boxů s `overflow-hidden` (výheň) a na `backdrop-blur`. Výheň je teď čisté SVG animované přes SMIL (jen průhlednost) a blur je pryč úplně. V Nastavení i na úvodní obrazovce přibyl přepínač **Úsporné efekty**, který vypne všechny animace.

**Válka nezačíná vyrovnaně.** Pasivní hra dřív udržela rovnováhu sama (padlo jen 1 hlavní město z 12), takže hráč nemusel nic dělat. Proto přibyly:
- **Scénáře:** Železná zima, Nový maršál, Zlato z přístavu a Vzpoura v Citadele. Každý dá jedné straně náskok (`edge`) ve vojsku, morálce i pokladně podle obtížnosti. Od Cechmistra výš navíc začíná fronta na straně slabšího.
- **Hybnost:** dobytí uzlu přidá vítězi +3 % a poraženému ubere. Hybnost pomalu vyprchává (×0,996 denně) a je omezená na rozsah −30 % až +50 %.
- **Události hybnosti:** Válečná rada, Nový velitel, Táborová horečka, Dobrovolníci z Brodu a Svatojánské ohně. Dávají hráči páky, kterými může silnější stranu brzdit, nebo slabší podpořit.

Výsledek: pasivní hráč přijde o hlavní město zhruba v 7–8 kampaních z 12, někdy už kolem 20. dne. Bot „balancer“, který dodává slabší straně, přežije v 25 ze 30 kampaní.

| Obtížnost | Nerovnováha | balancer (20 seedů) | balancer-shark |
|---|---|---|---|
| Učeň | 0,12 | 18 přežije | 7× Stínový vládce, 1× Magnát |
| Mistr | 0,20 | 15 přežije / 4× hlavní město | 15 / 4 |
| Cechmistr | 0,27 + posun fronty | 15 / 4 | 8 / 12 |
| Železná pěst (nová) | 0,34 + posun fronty | 5 / 11 / 4× bankrot | 4 / 16 |

**Úvodní obrazovka** nabízí: Pokračovat, Nová válka (výběr obtížnosti), Zkušební hru s průvodcem, Síň slávy a Nastavení. Hráč už není hozen rovnou do hry.

**Zkušební hra** je dobrovolná, trvá 15 dní a hraje se na obtížnost Učeň. Mistr Hollis v ní hráče provede 14 kroky: výroba, smlouva se slabším, ranní hlášení, dodávka, trh, mistři, sabotáž, zpravodajství. Na každém kroku zvýrazní ovládací prvek a sám postoupí, jakmile hráč úkol splní. Když by bublina zakryla zvýrazněný prvek, uhne na druhou stranu obrazovky. Hra končí koncem „Zkouška dokončena“ s nabídkou začít opravdovou válku.

**Mistři** mají jména podle pohlaví (generují se ženy i muži), jména jsou unikátní a texty událostí se skloňují podle pohlaví.

## 11. Zápisník, pětidenní průvodce a barevný systém (5. iterace)

**Trhání obrazu na Android tabletu, druhé kolo.** Hráč problém nahlásil znovu. V pruhu šumu byly vidět zbytky obrazovky vyslanců, tedy stará data GPU dlaždic, která se po přepnutí pohledu nepřekreslila. Opatření:
- Výheň je teď úplně statická. Na pohledu Manufaktury už neběží žádná nekonečná animace.
- Po každé změně pohledu se na jeden snímek změní barva pozadí, což vynutí kompletní překreslení vrstvy.
- Na Androidu jsou Úsporné efekty zapnuté automaticky, dokud si je hráč sám nepřepne.

**Zápisník (📖, klávesa J)** odpovídá na „ztrácím přehled“. Má tři části:
- **Na stole:** co hoří (kontrolní seznam konce dne), co lze dodat hned, co se vyrábí a kdy to bude hotové, podepsané zakázky s termíny, sklad a dvoubarevný pruh skutečné síly armád se slovním verdiktem.
- **Můj plán:** vlastní úkoly s odškrtáváním a rychlými návrhy. Ukládají se do uložené hry.
- **Co se stalo:** příjmy, výdaje a kronika posledních čtyř dnů.

Číslo na ikoně ukazuje počet otevřených bodů.

**Průvodce na pět dní.** Má 25 kroků rozdělených po dnech:
1. Výroba, zakázka, zápisník a plán.
2. Hlášení, průběh výroby a trh.
3. Dodávka, mapa a hybnost, mistr.
4. Sabotáž, zpravodajství a druhá zakázka pro aktuálně slabšího.
5. Ranní porada se zápisníkem.

Slabší strana se počítá z aktuální síly, ne ze scénáře. Krok „Dodejte zboží“ radí podle situace: hotovo, ještě se vyrábí, nebo „na podepsanou zakázku nic nevyrábíte“. Krok se uvolní nejpozději 8. den, takže se nedá zaseknout.

**Oznámení** se přesunula nahoru doprostřed, protože dole vpravo zakrývala tlačítka oken („K práci“).

**Barevný systém** (`src/theme.ts`), aby nebylo vše béžové:
- Každá sekce má svou barvu: Mapa modrá, Manufaktura oranžová, Audienční síň fialová, Správa zelená. Barvu převezmou panely sekce (pruh a hlavička), aktivní záložky i navigace.
- Každá surovina má svou barvu: odznaky v horní liště, proužek a graf na trhu a ukazatel zásoby.
- Každá dílna má svou barvu (kovárna oranžová, tesařství okrová, alchymie tyrkysová, logistika modrá).
- Útok je vždy červený ⚔ a obrana modrá 🛡.
- Stavové štítky (`Pill`) mají jednotné barvy: zelená dobré, oranžová pozor, červená nebezpečí.
- Termíny zakázek jsou barevné (zelená, oranžová, červená). Segmenty dodávek mají barvu strany a zvýrazní, co už je skladem.
- Hybnost na mapě se kreslí jako dvousměrný ukazatel.
- Nákup na trhu má zelená tlačítka, prodej červená.

## 12. Automatická kola vylepšování (6. iterace)

Hráč si přál, abych hru dál vylepšoval sám, kolo po kole. Co se změnilo:

1. **Ukazatel války podle skutečné síly.** `warTension` nově počítá `strength`, tedy porovnání (1 + hybnost) × vojsko × morálka. Z polohy fronty a síly vzniká `pressure`, kterým se řídí ukazatel v horní liště. Dřív stál uprostřed, i když jedna strana měla převahu +20 %. Ukazatel se teď plní od středu barvou vedoucí strany a texty už netvrdí „rovnováha“, když rovnováha není. Boti dál používají původní `balance`, takže se vyvážení hry nezměnilo.
2. **Mapa na tabletu** má přirozenou výšku. Pod ní je nový **přehled území**: kdo drží které území, kde je fronta a jaký mají strany příjem.
3. **Předpověď střetu** se ukazuje v prázdném taktickém reportu. Současně jsem opravil chybu: `forecastBattle` nezapočítával hybnost, kterou skutečná bitva počítá.
4. **Ranní hlášení:** dlaždice příjmů a výdajů, 3 největší položky, události jako barevné karty s ikonou podle druhu a nové poptávky jako štítky.
5. **Testy:** logika Zápisníku je v čistém modulu `engine/overview.ts`. Přibylo 5 testů pro přehled i pro ukazatel války podle síly (celkem 60).
6. **Pult zpravodajství:** barevné oddíly, ukazatel podezření, který mění barvu podle výše, a karty stran.
7. **Pravý panel na velké obrazovce:** fronta výroby v barvách dílen, expresní poptávky s termínem a stále viditelný panel „Na stole“.
8. **Kronika** je seskupená po dnech, má ikony podle druhu a barevné filtry s počty.
9. **Oznámení** propouštějí kliknutí, mají nejvýš 2 řádky a ukazují se nejvýš 2 současně. Lišta „Poslední vzdor“ už nebliká (méně nekonečných animací kvůli Androidu).
10. **Graf rozvahy:** zelené příjmy, červené výdaje, osa s popisky, pevně 14 sloupců a zlatá čára denního zisku.
11. **Sklad:** karty v barvě dílny a štítky „📦 Aliance · 2 ks“ u šarží, na které čeká podepsaná zakázka.
12. **Konec hry:** graf pokladny přes celou válku (zpětně dopočítaný z účetní knihy, vyznačené maximum), pruh fronty po uzlech v barvách frakcí, poměr vyhraných bitev a barevné dlaždice statistik s ikonami (šedé, když je hodnota nulová). Celý pětidenní průvodce znovu prošel E2E testem na třech velikostech obrazovky.
13. **Pult zpravodajství na počítači:** tři stejně široké sloupce; nadpisy sekcí se nelámou a nápověda je pod nimi celá (dřív useknutá). Tlačítka mají akci vlevo a cenu s mincí vpravo, čísla účinku jsou v nápovědě sekce.
14. **Personál:** přehled obsazení dílen (čtyři dlaždice v barvách dílen s portrétem mistra a pruhem loajality, prázdné místo čárkovaně), karty mistrů s proužkem a odznakem dílny, štítky sympatie v barvě frakce, mzda a zrychlení jako štítky a červené varování „hrozí útěk“ pod 25 loajality.
15. **Přístupnost:** výrazný zlatý fokus pro ovládání klávesnicí na všech ovládacích prvcích, aria popisky u tlačítek jen s ikonou, `aria-current` v navigaci, `aria-pressed` u přepínačů, modální okna jako `role=dialog`. Při systémovém „omezit pohyb“ se animace vypnou. Tlačítka s cenou (Noční návštěva, prodej zpráv) mají jednotný tvar akce vlevo, mince s cenou vpravo.
16. **Síň slávy:** souhrn (prstenec úspěšnosti, počet válek, vítězství, rekord zlata) a karty her se zlatým/červeným proužkem, štítkem obtížnosti v barvě (Učeň zelená → Železná pěst červená) a pruhem zlata vůči rekordu. Na konci hry kompaktní verze bez souhrnu.
17. **Cesty k vítězství (Rozvaha):** místo tří prstenců s hustým textem karty s ikonou, počtem splněných podmínek (např. 1/3), celkovým pruhem podle nejslabší podmínky a seznamem podmínek, každá s ✓/○, hodnotou a vlastním pruhem v barvě frakce. Opravy rodu: Komisařka Lyra si zapsala / poslala.
18. **Technika:** React a Zustand v samostatném balíku `vendor` (47 kB gzip), takže aktualizace hry stahuje jen kód hry (~100 kB gzip). Líné načítání obrazovek jsem záměrně nepoužil: přepnutí sekce by na Androidu probliklo a PWA stejně ukládá vše předem. Nový test `texts.test.ts` sbírá texty všech událostí (25 počátečních stavů) a kroniky z botem odehraných her a hlídá ženský rod u Komisařky Lyry a zbytky „(a)“, `undefined`, `NaN`.
19. **Čitelná mapa:** mapa měří svou skutečnou šířku (ResizeObserver) a když by popisky uzlů vyšly pod 11 px, zvětší je a použije krátké názvy (Citadela, Doly, Pevnost, Most, Bažiny, Pánve, Přístav). Popisek má tečku a rámeček v barvě vlastníka uzlu a nikdy nepřeteče přes okraj mapy. GitHub Pages deploy s odděleným vendor balíkem ověřen (success).
20. **Účetní položky s ikonami:** `ledgerLook()` třídí volný text položek (📦 dodávka v barvě frakce, 👷 mzdy, 🛒 nákup, 💰 prodej, 📜 dluhopisy, 🤝 lidé, 🕯 zprávy, 🌑 černý trh, 🗝 úplatky a špinavosti, 🏦 úvěr, 🏘 město). Rozvaha Dnes/Včera má souhrn +/−/čistý zisk a pruh velikosti každé položky; ranní hlášení ukazuje ikony u tří největších položek.
21. **Haptika:** krátké vibrace na telefonech a tabletech: ťuknutí na konci klidného dne, dvojitý puls při bitvě, silný vzor při změně vlastníka uzlu, jemný při hotové výrobě, trojité při chybě a fanfára na konci hry. Lze vypnout v Pracovně (📳 Vibrace), ukládá se. Opraven dosud mrtvý gong při konci hry vyvolaném akcí. Zápisník (Co se stalo) má u peněz ikony podle druhu.
22. **Jednotné ikony kroniky:** `KIND_STYLE` přesunuto do `theme.ts` a použito v Kronice, Zápisníku (Co se stalo) i ranním hlášení; válečné zápisy mají v hlášení nově ⚔ (dřív tečku). Toasty se stejným textem se nehromadí: zobrazí se jednou s počtem „×N“.
23. **Průvodce neschovává tlačítka v oknech:** opakovaný E2E test průvodce odhalil, že na mobilu kartička průvodce zakryla „K práci“ v ranním hlášení. Průvodce se teď vyhýbá i tlačítkům otevřených dialogů a zkouší čtyři rohy (vlevo/vpravo dole, pak nahoře pod lištou); když nevyhovuje žádný, zvolí ten, který zakrývá nejméně. Celý pětidenní test pak prošel na 3 velikostech. Dále: statická krajina mapy (`Scenery`) je memoizovaná a nepřekresluje se s každou akcí; ranní ukazatel fronty má čárkovanou značku včerejška, barevný úsek posunu v barvě strany, která získala, a šipku ▶/◀.
24. **Volby událostí jako štítky dopadu:** `hintChips()` rozloží textovou nápovědu volby na barevné štítky s ikonou (zelená = pomůže vám, červená = uškodí, oranžová 🎲 = sázka, šedá ⚔ = mění jen válku). Podezření se čte obráceně, znaménko se hledá u daného tématu; peníze z názvu volby („(+300 zl.)“) se počítají taky. Volba má proužek podle celkového dopadu a číslo — klávesy 1–4 ji vyberou. 5 nových testů.
25. **Přehled klávesových zkratek:** klávesa ? (nebo ⌨ Zkratky v Pracovně) otevře okno se zkratkami ve třech barevných skupinách (Sekce, Den, Ostatní) jako klávesové čepičky. Když je otevřené, ostatní zkratky nefungují; Esc nebo ? ho zavře.
26. **Pracovna v sekcích:** 💾 Uložená hra, 🔊 Zvuk a ovládání, 🎚 Obtížnost, 🧭 Hra, 🏆 Síň slávy — každá s barevným nadpisem. Zvuk, hudba, vibrace a úsporné efekty jsou vizuální přepínače (`role=switch`, zelená = zapnuto) místo tlačítek s textem „zap./vyp.“.
27. **Briefing v barvách sekcí:** každý krok má okraj, ikonu a nadpis v barvě sekce, kterou vysvětluje (mapa modrá, manufaktura oranžová, audienční síň fialová, správa zelená); čísla „3/6“ nahradil pruh kroků obarvených podle sekcí.
28. **Rada na titulní obrazovce:** 12 strategických rad s ikonou a barvou tématu; náhodná při startu, klepnutím další.

## 13. Rýsovna (strom receptů) a nádeník (7. iterace)
Nápad hráče: začátek je zbytečně složitý (12 výrobků, 4 dílny, 5 surovin od prvního dne). Hra teď začíná jednoduše a složitost se přidává postupně, jak hráč roste.

**Rýsovna – strom vývoje** (`src/engine/tech.ts`)
- Start: umíte jen **Lehké čepele** a **Halapartny** (obojí Kovárna, 1 den, jen železo/uhlí/dřevo). Ostatní tři dílny jsou zavřené a otevře je až jejich první vyvinutý recept.
- Strom má 4 patra: *Základ → I. Řemeslo → II. Mistrovství → III. Válečné stroje*. V I. patře jsou levné „vstupenky“ do každé dílny: Plát (350 zl., vyžaduje Halapartny), Kuše (300 zl., Čepele), Masti (250 zl.) a Výstroj (250 zl.), každý 3 dny. V II. patře jsou Beranidlo, Řecký oheň, Dýmovnice a Pontony (450–550 zl., 5 dní). Ve III. patře jsou Prak (900 zl.) a Šifrovací kola (650 zl., vyžadují Pontony **i** Dýmovnice), každý 7 dní.
- **Délka vývoje (úprava po hraní):** první verze (2–4 dny) umožnila vyvinout celý strom zhruba za 26 dní, ve zkušební hře za ~10. To bylo na 45denní válku moc rychlé. Teď trvá celý strom 46 dní, tedy víc, než válka vydrží. Hráč si musí vybrat směr (obléhací stroje, nebo logistika a šifry) a mistři, kteří vývoj zkracují, mají větší cenu.
- Najednou běží vždy jen jeden vývoj, souběžně s výrobou. **Mistr v dané dílně zkrátí vývoj o den**, takže najímání mistrů má nový smysl. Ve zkušební hře je vývoj o polovinu kratší a o 40 % levnější.
- **Frakce objednávají jen to, co umíte.** Na začátku tedy chodí jen zakázky na čepele a halapartny (a expresní zakázky jen z jednodenních známých receptů). Nový recept tak rozšíří i nabídku zakázek, takže vývoj je investice s jasnou návratností. Celý strom stojí 4 700 zl. (průměrně 470 zl. za recept, tedy zhruba jedna dobrá zakázka).
- Proč jsou nejsilnější specialisté (Prak ×2,0 v Ostřelování, Beranidlo ×1,8 v Průlomu, Řecký oheň ×1,7 v Boji ve hradbách) hluboko ve stromu: hráč, který je umí hned, vychýlí válku příliš snadno. Teď si je musí „zasloužit“.
- **Staré uložené hry** nemají pole `tech` a znají všechno. Rozehraná hra se nerozbije.
- UI: Manufaktura › záložka **🔬 Vývoj**. Uzly jsou obarvené podle dílny a mají stav (✓ umíte / 🔬 ve vývoji / lze vyvinout / 🔒), štítek „🔓 otevře dílnu“, fáze, kde se zbraň hodí, a splněné/chybějící požadavky. V seznamu receptů jsou neznámé výrobky šedé s 🔒; zavřená dílna má výzvu „Do Rýsovny“. Rádce i Zápisník hlásí „Rýsovna stojí“ a průběh vývoje.

**Nádeník** – automatický nákup surovin
- Najmete ho ve Správě › Trh za **12 zl./den** (připočítává se ke mzdám). U každé suroviny nastavíte cílový sklad (🧺 −/+) a nádeník **každé ráno dokoupí rozdíl** za ranní ceny. Nakupuje přes stejný mechanismus jako hráč, takže velké dávky zvedají cenu.
- **Rezerva** (výchozí 300 zl.): pod tuto hranici nesáhne, takže automat hráče nepošle do bankrotu. **„Jen levně“**: vynechá surovinu, která je o víc než 15 % dražší než základní cena (dobré při embargu nebo ztrátě dolů).
- **✨ Navrhnout cíle**: jedna plná dávka nejnáročnějšího známého receptu pro každou otevřenou dílnu (podle kapacity dílny). Vyvinete-li nový recept, stačí znovu kliknout.
- Ranní nákup se píše do kroniky a do rozvahy (🧺 „Nádeník: …“). Karta ukazuje poslední nákup i co vynechal a proč.
- Mzda 12 zl. je záměrně nízká. Nádeník nešetří peníze, ale klikání. Jeho „cenou“ je, že nekupuje chytře (nečeká na propad cen), takže pozorný hráč na ruční spekulaci pořád vydělá víc.

**Testy:** 11 nových (`tech.test.ts`): startovní recepty, úplnost stromu, zákaz výroby neznámého receptu, průběh a dokončení vývoje včetně otevření dílny, zkrácení mistrem, zakázky jen na známé výrobky, migrace starých her, nákup do cíle, rezerva, „jen levně“ a návrh cílů. Boti v balančních testech teď sami vyvíjejí nejlevnější dostupný recept, když mají zlato navíc. Balanc (např. „jednostranné zásobování dobude hlavní město“) drží. Průvodce má dva nové kroky (3. den Rýsovna, 4. den Nádeník).

## 14. Srozumitelnost po prvním hraní (8. iterace)
Zpětná vazba hráče a co jsem s ní udělal:
- **„Ikony surovin jsou malé a nepoznám, kolik co stojí.“** Čipy surovin v horní liště jsou větší, mají tmavé podkladové kolečko a na PC i název. Klepnutím se otevře **přehled surovin**: velká ikona, název, popis, sklad, dnešní cena a změna od včerejška (běžná / drahé / levné) a tlačítko do trhu. Uhlí má světlejší obrys, na tmavém pozadí zanikalo. V konfigurátoru mají suroviny u receptu i název.
- **„Průvodce nevysvětluje události (pašeráci 3. den).“** Ve zkušební hře a při prvních třech událostech každé války je v okně události rámeček **Hollis radí**: jak volby fungují a co znamenají barvy štítků. Nejbezpečnější volba (nejvíc zelených, nejméně červených a 🎲 štítků) je označená **💡 bezpečná volba**.
- **„Průvodce chce mistra, ale dílnu mám zavřenou.“** Rýsovna je v průvodci už 2. den (hned u výroby), takže 3. den bývá nová dílna otevřená. Krok „Najměte mistra“ nabízí jen mistry pro otevřenou dílnu bez mistra a sám se přeskočí, když žádný takový není. V jádru hry teď nejde najmout mistra do zavřené dílny. Výjimkou je dílna, jejíž recept se právě vyvíjí, protože tam mistr zkrátí vývoj o den (i když přijde v průběhu vývoje). V hostinci je takový mistr označený „🔒 … zavřená“.
- **„Nevím, jestli jde vyrobit víc kusů za den. Zakázku 4 ks za 3 dny nestíhám.“** Dílna dělá jednu dávku najednou (2/3/4 ks podle úrovně) a dávky jdou ve frontě za sebou. Teď:
  - V konfigurátoru lze zadat až *kapacita × volná místa ve frontě* kusů a hra je sama rozdělí na dávky. Je vidět rozpis dávek („⚒ 2 ks ⚒ 2 ks ⚒ 1 ks“) a kdy bude hotovo („hotovo za 3 dny, ráno 4. dne“).
  - Každá zakázka v Audienční síni ukazuje **✓ stihnete · N× dávka**, nebo **⚠ nestihnete (až X. den)**. Počítá se zboží ve skladu, rozpracovaná výroba i obsazená fronta.
  - Termíny nových zakázek počítají s počtem dávek při vaší aktuální velikosti dílny (*dny výroby × dávky + 2–3 dny rezervy*). Dřív měla zakázka na 7 ks stejný termín jako na 2 ks.
  - Krok průvodce „Výroba trvá dny“ to vysvětluje.
- **„K čemu je stráž?“** Dřív stráž pomáhala jen v Posledním vzdoru a nikde to nebylo napsané. Teď:
  - Nová událost **Noční zloději**: bez stráže zmizí ~25 % surovin, s 1 strážným polovina toho, se 2 a víc strážemi událost nenastane.
  - **Požár skladu**: se 2+ strážemi shoří jen polovina šarže.
  - Stráž se dá najmout a propustit přímo ve Správě › Lidé (závdavek 90 zl., 18 zl./den, max 6). Je tam vidět, co stráž dělá a co máte splněné (✓).
- **„Mám tam upozornění, ale nevím, co znamenají.“** Čísla v levém menu mají vysvětlení: místo podtitulku je napsáno, proč tam jsou („Dnes bitva: Přechod“, „1 dílna nic nedělá“, „4 nové nabídky · 1 expres“, „1 mistr je nespokojený“). Na mobilu je vysvětlení v popisku. Mapa už neukazuje matoucí číslo fáze, ale „!“. Nečinné se počítají jen otevřené dílny a v Audienční síni jen nové nabídky a expresy.
- **Zpravodaj z fronty** (`news.ts`): pár krátkých vět místo čtení grafů. Co se včera stalo a jak to dopadlo, čí zbraň rozhodla, kolik síly tvořily vaše zbraně, kdo dnes útočí kam a ve které fázi, který z *vašich* receptů se dnes hodí a výhled. Je na Mapě nad operací a v ranním hlášení. Test hlídá, že věty jsou úplné, krátké a gramaticky správně podle rodu frakce.

- **„Někde je Aliance vlevo a někde vpravo.“** Všechny ukazatele mají teď stejnou orientaci jako mapa: **Impérium vlevo (červeně), Aliance vpravo (tyrkysově)**. Ukazatel napětí v horní liště (dřív měl Alianci vlevo), přetahovaná fronty na Mapě i v ranním hlášení (dřív obránce vlevo a útočník vpravo, takže se strany prohazovaly s každou operací) i pruh území. Útok se zobrazuje jako posun hranice do poloviny obránce.
- **Ukazatel rovnováhy s procenty a grafem:** horní ukazatel ukazuje „Imp 62 % · 38 % Ali“, tedy kdo má navrch (poloha fronty + síla armád). Po klepnutí se otevře graf vývoje po dnech: nad čarou 50 % vede Impérium, pod ní Aliance. Ukáže i počet území a vysvětlení, jak se procenta počítají. Hodnoty se ukládají denně do `balanceLog`.

- **Vlastní zdroje: pasivní výroba surovin** (`sites.ts`, Správa › Trh, řádek 🏭 u každé suroviny). Každá surovina má jeden zdroj s úrovněmi 1–3: Podíl v Železných dolech (železo +2/úroveň, 450/600/800 zl., údržba 10), Uhlířský milíř (uhlí +2, 300/400/550, 6), Pila na Rudé řece (dřevo +3, 300/400/550, 8), Ledkárna (síra +1, 400/550/700, 6) a Koželužna (kůže +2, 380/500/650, 9). Ráno dodá suroviny ještě před nákupem nádeníka. Údržba se platí se mzdami.
  - **Válka do toho mluví:** když se bojuje o Železné doly, podíl v dolech ten den stojí. Totéž platí pro milíř při bitvě o Uhelné pánve a pro pilu při bitvě o most nebo bažiny. Ledkárna a koželužna jsou bezpečné, ale pomalejší nebo dražší.
  - **Balanc:** návratnost 1. úrovně je ~11–21 dní při základních cenách. Ceny ale s válkou rostou (+25 % do 45. dne), takže zdroj postavený brzy se vyplatí, pozdě už ne. Je to investice, která soupeří o zlato s Rýsovnou a rozšířením dílen.
- **Výsady vítěze: válka držená u kraje mapy** (`privilege.ts`). Zajímavá alternativa k „držet frontu uprostřed“:
  - Strana, která drží **4+ ze 7 území** a má k vám **důvěru 45+**, vám platí **denní výsadu** (40 / 90 / 150 zl. při 4 / 5 / 6 územích, ze své válečné pokladny) a její nové zakázky jsou o **5 / 10 / 15 % dražší**.
  - Při 6 územích ale stojí u bran hlavního města soupeře a jeden špatný den znamená konec neutrality. Hráč tak může vědomě „pěstovat“ mírnou převahu jedné strany a vydělávat na ní, místo aby ji tlačil zpět.
  - Výsada je jako **👑 karta** na Mapě pod územím a v grafu rovnováhy. Ukazuje, kdo ji dává, stupeň, peníze, chybějící důvěru a riziko. Vznik a zánik výsady se píše do kroniky.
  - Nové testy: 4 pro zdroje a 3 pro výsady. Balanční běh 150 kampaní dál vychází (MASTER: 19–20 z 20 přežije).

## 15. Anglická verze (9. iterace)
- **Celá hra je ve dvou jazycích:** čeština (původní) a angličtina. Přepínač **CZ / EN** je vpravo nahoře na titulní obrazovce, v Nastavení a ve hře v Pracovně (⚙).
  - Bez uložené volby hra vezme jazyk prohlížeče (čeština a slovenština → česky, jinak anglicky). Volba se pamatuje v prohlížeči.
  - Přepnutí znovu načte stránku, protože katalog, mapa a události se staví při startu. Rozehraná hra zůstane; texty, které už se zapsaly do kroniky, zůstanou v původním jazyce.
- **Technika:** texty jsou psané vedle sebe jako `L('česky', 'English')` (`src/i18n.ts`). Pomocníci `days()`, `dayN()`, `plural()`, `num()` a `GOLD` (zl. / g) řeší skloňování, pořadí dne a formát čísel.
- **Jména zůstávají česká** (Železný Brod v angličtině jako *Ironford*, lidé a mistři beze změny), měna v angličtině je *g*.
- **Jazyk nikdy nemění průběh hry.** Náhodný výběr se nesmí volat uvnitř obou jazykových variant (jinak by se RNG posunul dvakrát). Test `english.test.ts` odehraje hry v angličtině, hledá zbylou češtinu a porovná otisk hry (RNG, den, zlato) s českou verzí.
- Kód, který dřív porovnával české texty (barva účetních položek, štítky dopadů událostí, kontrola nákupu v průvodci), zná i anglické tvary.

## 16. Městský trh (10. iterace)
- **Proč:** hráč s vyrovnanou válkou neměl peníze a jediná cesta k nim vedla přes dodávky, které válku hýbou. Městský trh (Manufaktura › Sklad) je příjem, který **válku nemění**: zboží kupují měšťané, ne armády.
- **Co město kupuje:** jen běžné zbraně a zásoby (čepele, halapartny, těžké kuše, polní masti, zimní výstroj). Nejvýš 8 kusů denně, přes noc se poptávka doplní o 4.
- **Cena:** 75 % základní ceny × kvalita (mistrovská 1,4, náhražka 0,7) × pověst (0,7 při 0, 1,0 při 60, 1,2 při 100). Na kusu tak zbyde zhruba polovina marže zakázky pro armádu (viz kap. 17).
- **Pověst ve městě** začíná na 60. Poctivý prodej +2, nepozorované šizení −2, přes noc se vrací o 2 body k 60. Pod 20 cech hráče na trh nepustí, dokud se pověst nevrátí.
- **Šizení** (lehčí váha, náhražka za standard): ×1,35 ceny. Riziko odhalení 12 % + 8 % za každý nedávný podvod (paměť trhu slábne přes noc na 60 %), sabotované zboží +15 % a je šizením vždy. Odhalení = pokuta cechu 50 % utržené částky a pověst −15 (sabotáž −22).
- Poradce na konci dne upozorní na trh, když je pokladna tenká a ve skladu leží zboží, které město koupí. Účetní položky mají ikonu 🏘 (trh) a ⚖ (pokuta).
- **Sekce Město (5. položka v levém menu, klávesa 5):** hráč trh ve Skladu ani vlastní zdroje schované v řádcích surovin nenašel. Teď mají vlastní obrazovku: vlevo městský trh (co prodat dnes, co město kupuje a za kolik, v jaké dílně se to vyrábí), vpravo vlastní zdroje jako velké karty s výnosem, údržbou a odhadem, za kolik dní se stavba vrátí. Odznak v menu ukazuje, kolik kusů dnes město koupí. Průvodce má nový krok „Peníze bez hýbání válkou“.
- **Výkon dílny v konfigurátoru:** pod dávkami je věta „Kovárna dělá jednu dávku 2 ks najednou, čepele trvají 1 den na dávku, tedy ~2 ks za den. Dávky jedné dílny jdou za sebou; různé dílny pracují souběžně. Rychleji: ⇧ rozšíření…“. Tlačítko rozšíření ukazuje novou velikost dávky (⇧ 3 ks · 650).
- Testy: `town.test.ts` (příjem a pověst, denní limit, nákup jen civilního zboží, rostoucí riziko, pokuta, sabotáž, zavřený trh, noční doplnění, válka beze změny).

## 17. Velký balanc (11. iterace)
Ověřeno sondou: 30 kampaní na obtížnost Mistr pro každou variantu, bot „balancer“ (zásobuje vždy slabší stranu), který navíc používá danou novinku. Výchozí stav: průměrný majetek 4 641 zl., přežije 29/30.

| Oblast | Zjištění | Změna | Výsledek |
|---|---|---|---|
| Městský trh | Při 55 % ceny zbylo na kusu po surovinách 7–16 zl.; vyrábět pro město se nevyplatilo (+180 zl. za hru). | Cena 75 % základu. | Poctivě +630 zl. majetku (+14 %), na kusu ~35–45 zl., tj. asi polovina marže zakázky. Zakázky zůstávají hlavní příjem. |
| Šizení | Pověst padala ~9 bodů denně, trh se zavřel za ~5 dní a šizení tím ztratilo smysl. | Nepozorované šizení −2 (bylo −4), odhalení −15 (bylo −18), paměť trhu 60 % (bylo 70 %), pověst se vrací o 2 body denně. | Šizení +1 240 zl., ale s pokutami a rizikem zavřeného trhu. Vyplatí se občas, ne pořád. |
| Vlastní zdroje | Železný důl se vracel za ~17 dní a ledkárna za ~24 dní, což je na 45denní hru dlouho. | Důl 420/560/750 zl. a údržba 9 (bylo 450/600/800 a 10), ledkárna 320/430/560 a údržba 5, koželužna 360/480/620 a údržba 8, milíř a pila 320/430/580. | Návratnost ~11–17 dní. Bot, který postaví všechno, má +48 % majetku, ale méně hotovosti v první polovině hry. Je to investice, ne zadarmo. |
| Úvěr Vorlů | Splátka 2 600 zl. se strhla najednou; při prázdné pokladně hra skončila bankrotem bez varování (většina krachů botů). | Když nejsou peníze, Vorel si vezme celou pokladnu a zbytek s pokutou ×1,25 chce za 4 dny, nejvýš dvakrát. Poradce varuje 3 dny předem, když na splátku nebude. | Úvěr tlačí, ale nekončí hru znenadání. |

Ostatní ukazatele zůstávají v pořádku a beze změny:
- výzkum stojí asi třetinu mezd za hru;
- výsady vítěze dávají ~1 600–2 100 zl. za hru;
- obtížnosti jdou za sebou správně: Učeň má majetek 6 000, Mistr 4 600, Cechmistr 3 500, Železná přežije zhruba polovinu her;
- jednostranné zásobování dál vede k pádu hlavního města.

**Ovládání:** každý nový den teď začíná na Mapě. Je tam zpravodaj z fronty, průběh operace a taktické hlášení, takže hráč hned vidí, co se v noci stalo; ranní hlášení se otevře nad ní. Dřív hra zůstala na obrazovce, kde hráč den ukončil. Kdo chce zůstat na místě, vypne to v Pracovně (⚙ › „Nový den začít na Mapě“).

## 18. Ráz dne, úkoly dne, sázky a sytější barvy (12. iterace)
Hráč psal, že se ve hře „nic moc dělat nemusí“, každý den je stejný a nepoužívá všechno, třeba škození ostatním.
- **Ráz dne** (`daily.ts`): od 3. dne má každý den jednu povahu, která na den ohne jedno pravidlo. Vybírá se hashem ze seedu a dne, takže nikdy neposune generátor náhody.
  - **Všední den:** bez změny; je dvakrát častější než ostatní.
  - **Trhový den:** město koupí o 6 ks víc a platí o 20 % víc.
  - **Grimmův konvoj:** noční návštěva za polovinu, bez čekání a s šancí +15 %.
  - **Cechovní kontrola:** riziko odhalení šizení na trhu ×2 a víc; sabotáž v dodávkách se odhalí ×1,6 snáz; poctivé dodávky dají +1 důvěry.
  - **Noc bez měsíce:** přejímka odhalí sabotáž jen ×0,35 tak často a černý trh nevyvolá řeči.
  - **Válečná horečka:** dodávky jsou o 10 % dražší.
  - **Zběhlý písař:** přinese zprávu k prodeji v hodnotě 45 % běžné.
  - **Lodě v přístavu:** suroviny o 15 % levnější.
- **Úkoly dne:** tři denně, vyplácí se večer před mzdami.
  - První je vždy „dodejte N ks slabší straně“ (+30 zl.).
  - Dva další se losují podle situace a rázu dne: městský trh, noční návštěva u Grimmů (+100), sabotovaná dodávka silnější straně, prodej zprávy, vývoj receptu, podstrčené důkazy, žádná nečinná dílna, černý trh, dluhopisy slabší strany.
  - Odměny jsou malé (20–100 zl.); slouží jako ukazatel, co dnes zkusit.
- **Sázková kancelář** (Mapa, panel operace): v bitevní den se dá vsadit 50–500 zl. na to, kdo získá navrch.
  - Kurz se počítá z kopie skutečného výpočtu bitvy: šance = (7 + rozdíl síly × 0,11) / 14, kurz = 0,88 / šance, v mezích 1,05–5.
  - Ověřeno na 605 bitvách: předpověď 35,4 % a skutečnost 34,4 %, výnos sázek bez zásahu 0,86.
  - Na stranu se šancí nad 85 % Sámo sázky nebere.
  - Vsadit na slabšího a pak mu dodat zbraně je záměrná výhoda; sázka 250+ ale zvedne podezření strany, proti které sázíte (+4).
- **Balanc** (150 kampaní): balancer 4 525 → 4 763, poctivý 5 029 → 5 796, shark 6 240 → 8 727. Intrikánské strategie z rázu dne těží víc, a to je záměr.
- **Barvy:** sytější paleta stran, zlata, stavů a sekcí, modřejší panely, výraznější hlavičky panelů se září barvy sekce a barevný nádech pozadí. Horní lišta ukazuje ráz dne a počet nesplněných úkolů.

## 19. Živá mapa a méně textu (13. iterace)

Hráč se ztrácel v množství textu a grafů kolem mapy. Mapa teď nese většinu informací sama, a proto může být větší.

- **Armády na mapě.** U fronty stojí obě armády. Počet vojáčků odpovídá živé síle (troops / 9, 2–12 postav). Štítek nad armádou ukazuje podíl síly na zítřejší střet (z `forecastBattle`) a pruh morálky (zelená / oranžová / červená). Pod armádou jsou ikony tří nejčastějších zbraní v jejím arzenálu s počtem kusů; žlutá tečka znamená, že část je od hráče. Útočník pochoduje směrem k uzlu, obránce stojí za ním.
- **Lišta nad mapou.** Uprostřed je cíl operace, postup útoku se žlutými čárkami na hranicích dobytí a odražení a fáze dne. V rozích je počet území, příjem a podíl síly každé strany. Lišta má vlastní pruh nad krajinou, takže nepřekrývá názvy uzlů. Hlavní města mají korunku, barvy území jsou sytější.
- **Nové rozvržení Mapy.** Mapa zabírá celou šířku. Pod ní jsou dva panely: **Hlášení** (Zpravodaj a poslední bitva) s přepínačem na **Uzel** (kliknutí na uzel ho otevře) a **Dnes** (ráz dne, úkoly, fáze, strany v jednom řádku, nejúčinnější zbraně, sázky). Na telefonu mapa vyplní obrazovku a panely jsou pod ní. Ze skládky grafů zmizely přetahovaná, měřáky živé síly, seznam území a odhad síly, protože to vše je na mapě.
- **ⓘ místo odstavců.** Komponenta `InfoTip` schová vysvětlení za ⓘ. Je použitá u fáze bitvy, legendy mapy, sázkové kanceláře, výkonu dílny, městského trhu (pravidla i úvod), vlastních zdrojů, prodeje zpráv, dluhopisů, stráží, mistrů a výsad. Kde bylo potřeba, zůstala jedna krátká věta.

## 20. Mapa na výšku, vlastní ikony a krátké hlášení (14. iterace)

- **Nová mapa na výšku** (`src/art/portraitMap.tsx`). Je nakreslená přímo pro tablet a PC, ne otočená z vodorovné.
  - Impérium je nahoře, Aliance dole a Rudá řeka teče napříč pod mostem. Nahoře jsou hory, dole moře u přístavu, uprostřed bažina a uhelné haldy.
  - Šířka mapy se přizpůsobí místu, které má. Mapa zabírá polovinu obrazovky, na užších tabletech 5/12.
  - **Fronta** je zářící oranžová čára přes celou mapu. Posouvá se podle postupu útoku a žluté značky vpravo ukazují hranice dobytí a odražení.
  - Armády stojí proti sobě přes čáru fronty. Každá je na té straně, kde nepřekrývá popisky uzlů. Štítek a zbraně jsou u každé armády na odvrácené straně od fronty.
  - Na telefonu zůstala vodorovná mapa.
- **Rozvržení Mapy:** vlevo mapa, vpravo dva sloupce. **Hlášení** obsahuje celý zpravodaj a celé hlášení bitvy, s přepínačem na **Uzel**. **Dnes** obsahuje ráz dne, úkoly, fáze, strany, nejúčinnější zbraně a sázky. Cílem je nic neposouvat. Napětí války se opakovalo ve zpravodaji, a proto z Dnes zmizelo.
- **Vlastní ikony.** Všechna emoji ve hře, zhruba 100 znaků v UI i v textech enginu, nahradil vlastní barevný font `BoI Icons` (COLRv0). Barvy jsou herní: mosaz, ocel, pergamen a barvy frakcí.
  - Font se generuje skriptem `scripts/icon-font/build.py` (fontTools) z kreseb v `icons.py`. Kreslí se na mřížku 24×24 a každá vrstva má jeden obrys.
  - `@font-face` má `unicode-range` jen na ty znaky a je první ve všech rodinách písma. Proto se ikony vymění všude, i v kronice, toastech a SVG, bez úprav textů. FE0F má prázdný glyf.
- **Ranní hlášení** je místo dlouhých seznamů jen pár dlaždic:
  - ⚔ bitva: uzel, fáze, výsledek a posun fronty;
  - 💰 včerejší příjmy, výdaje a 4 největší položky jako čipy s ikonou;
  - nejvýš 4 události (každá na 2 řádky);
  - 📜 nové poptávky;
  - ráz dne, kde jsou úkoly jen čipy: ikona, postup a odměna, celé znění se ukáže po najetí.
- Další popisky jsou nahrazené ikonou s nápovědou po najetí: 🎯 úkoly, ✨ nejúčinnější zbraně, 💰 vklad.

## 21. Válečný stůl: nová mapa (15. iterace)

Obě starší mapy (`map.tsx` a `portraitMap.tsx`) jsou smazané. Nahradila je jedna nová mapa `src/art/warMap.tsx`, která se kreslí na výšku i na šířku stejnou geometrií (osa t vede od Impéria k Alianci).

- **Vzhled:** pergamenová mapa velitele na stole s inkoustovými horami, lesy, bažinou, uhelnými haldami, řekou s mostem, mořem za přístavem a cestami.
  - Provincie jsou tónované barvou držitele: Impérium má šrafy, Aliance tečky. Hranice je silná tam, kde se mění držitel.
- **Uzly** jsou medailony s erbem podle terénu, kruhem v barvě držitele a korunou u hlavních měst. Pod nimi je jméno a +příjem.
  - Napadený uzel má červený čárkovaný kruh a odznak ⚔.
- **Fronta** je zubatá čára přes celou mapu (zuby míří ve směru útoku) se šipkou útoku a 💥 střetem. Posouvá se podle postupu útoku.
- **Armády** jsou vojenské žetony: ikona útok/obrana, podíl síly v %, pruh morálky, tečky vojska a čip zbraní (se žlutou tečkou, když jsou zbraně od hráče). Zásobovací linie vedou z hlavních měst k frontě.
- **Pruh nahoře** ukazuje operaci, přetahovanou s hranicemi dobytí a za každou stranu uzly, příjem a sílu. Na úzké mapě má tři řádky.
- **Proti překryvům:** jména u kraje se posunou dovnitř. Jméno, které by zakryl žeton, se přesune nad medailon. Na telefonu má mapa pevnou hloubku a vejde se na obrazovku.

## 22. Celá aplikace jako válečný stůl, kontrast a překlad uložené hry (16. iterace)

- **Jeden styl s mapou.** Studená modrošedá je pryč a celé UI vypadá jako velitelský stůl.
  - Pozadí je tmavý dub s kresbou dřeva a teplým světlem lampy.
  - Panely jsou dřevěné desky s dvojitým rámem. Záhlaví jsou tmavé dřevěné lišty se zlatým patkovým nadpisem a mosaznou linkou, stejně jako horní pruh mapy. Barva sekce zůstala jako proužek vlevo v záhlaví.
  - Horní lišta, boční menu, pravý panel, okna a menu titulní obrazovky používají stejné povrchy: třídy `.wood`, `.wood-band` a `.paper` v `index.css`.
  - Mapa má místo modré zlatou barvu sekce. Informační modrá je tlumenější.
- **Kontrast:**
  - vedlejší text (`ash`) je světlejší, kontrast asi 8:1;
  - barvy frakcí v textu jsou sytější (Impérium #ee5f4c, Aliance #34b98b);
  - zmizely průhledné odstíny textu pod 95 %;
  - nejmenší písmo má 10 px;
  - neaktivní tlačítka mají 55 % místo 40 %;
  - horní pruh mapy na telefonu je vyšší a čitelnější.
- **Přepnutí jazyka uprostřed hry.** Texty, které hra už zapsala (kronika, hlášení, zakázky, zprávy, síň slávy), dřív zůstávaly v původním jazyce.
  - `L()` si teď pamatuje každou dvojici cs/en a dynamické dvojice ukládá. `setLang` před přenačtením přeloží uloženou hru i síň slávy.
  - Shodují se celé věty, delší úseky uvnitř složených vět, krátká česká slova jen jako celá slova a šablony typu `{F} … {N}`.
  - Holá ASCII slova jsou id a klíče, proto se nepřekládají.
  - Doplněna anglická jména rodů („of Ironford“, „of the Harbour“).

### 22.1 Výška obrazovky, Správa bez posouvání, armády u fronty

- **Výška aplikace** se bere ze skutečně viditelného okna (`--app-h` z `visualViewport`). Na některých tabletech s Androidem počítalo `100dvh` i stavový řádek, takže spodek každé obrazovky byl uříznutý.
- **Telefon:** mapa vyplní celou výšku pod horní lištou.
- **Správa se vejde bez posouvání a vyplní celou výšku.** Řádky trhu i personálu se rozprostřou (`flex-1`, se stropem výšky) a na tabletu mají větší ikony, ceny, portréty a pruhy.
  - Každá surovina na trhu má dva řádky:
    - ikona, cena, změna, graf a vlastní zdroj jako jedno tlačítko;
    - sklad, cíl nádeníka a nákup/výkup.
  - Nádeník je na jednom řádku.
  - Vysvětlivky jsou v ⓘ.
  - Mistři a uchazeči jsou na jednom řádku: portrét, štítky, loajalita, akce. Dlouhý popis je v nápovědě.
  - Přehled dílen nahradil řádek „Volno:“ s volnými dílnami.
  - Stráž je na jednom řádku s ikonami výhod.
- **Armády** stojí proti sobě přímo přes čáru fronty, vedle napadeného uzlu. Šipka útoku míří do sloupce napadeného uzlu a jména, která by zakryla, se přesunou nad medailon.

## 23. Každá válka jiná, start z přehlídky, konec počasí (17. iterace)
Cíl: aby se dvě hry nehrály stejně. Vše se losuje jen v „Nové válce“ (`createInitialState(..., { variety: true, pack })`); zkušební hra, testy a boti zůstávají v klasické podobě, takže otisk hry se nemění kvůli variabilitě.
- **Mapa:** hlavní města (0, 6) a Kamenný most (3) drží místo, prostřední čtyři provincie (doly, uhelná pánev, bažiny, pevnost) se zamíchají a jejich příjem kolísá ×0,75–1,3. Ceny surovin, zastavení vlastních zdrojů i událost zával dolu se řídí terénem, ne pevným číslem uzlu (`nodes(s)`, `terrainAt`). Krajina na stole se kreslí podle terénu.
- **Velitelé:** každá strana má generála s povahou (Opatrný, Řezník, Inovátor, Úplatný, Veterán). Povaha mění útok/obranu, ztráty, morálku, ceny a počet kusů v zakázkách, ochotu platit za nové zbraně, důvěru i podezíravost. Obě strany nikdy nemají stejnou povahu. Po porážce může být velitel odvolán (dobytí 30 %, odražený útok 20 %).
- **Tajná zakázka:** jeden z 8 úkolů (truhla pro dědice, tajný mecenáš, most mezi světy, přítel pašeráků, pán šeptandy, čestný cech, plná dílna, pán zdrojů). Na konci přežité války +1 500 zl. Postup je vidět v panelu Dnes; síň slávy ukazuje ✦/✧.
- **Zvrat války:** mezi 30 % a 60 % války přijde jeden z 6 zvratů (mor u silnější strany, žoldnéři pro slabší, blokáda přístavu, příměří, nová žíla, povodeň). Ukazuje se jako pruh v panelu Dnes.
- **Rýsovna a trh:** jeden koncový recept je zakázaný, dva levné a dva drahé na vývoj. Na trhu je jedna surovina vzácná (+30 %) a jiná hojná (−20 %); štítky přímo u ceny.
- **Start:** 10 balíčků (alchymistovo dědictví, úvěr Vorlů, podíl v dolech, rodinné styky, známí z bažin, plný sklad, druhý mistr, zděděné dluhopisy, bratři z milice, přítel přístavu). Vybírají se v **přehlídce**: karty s medailonem, příběhem a řádky plusů/minusů, nebo „čistý štít“. Přehlídka je v Nové válce i na konci hry.
- **Počasí odstraněno.** Hráč stejně vyrábí podle toho, co armády objednávají, takže denní hod počasím byl jen šum. Zůstala zima: od 31. dne (a v horském průsmyku) bez zimní výstroje ztráty; událost Ledová noc přichází v zimě. Starší uložené hry se převedou na jasno.
- Válka bez počasí byla méně rozhodná (nečinný hráč viděl pád města ve 33 % místo 47 % her), proto denní šum bitvy 7→8 a hybnost za vítězství 0,03→0,04 (teď 53 %).

## 24. Méně čtení, víc obrazu (18. iterace)
Hráč: „strašně moc textů, všechno musím číst“. Zásada: každé číslo má ikonu a jméno, podrobnosti jsou schované za ⓘ nebo rozbalovačem.
- **Mapa:** armády stojí uprostřed mapy u fronty a uhnou jen tak, aby nezakryly žádný uzel. Žeton ukazuje jen stranu a sílu v %. Šipka útoku zmizela (místo bitvy značí 💥). V hlavičce je území jako 7 čtverečků (kolik provincií strana drží) a průběh bitvy jako pruh. Příjem a „síla“ z hlavičky zmizely.
- **Panel Dnes:** ráz dne (text jen když není všední den), **jedna výzva dne** místo tří úkolů (těžší, 70–180 zl., nejčastěji dodat 5–8 ks slabší straně; první dva dny vždy dodávka), tajná zakázka, fáze operace a zrcadlové porovnání armád: síla na zítřek, vojáci, morálka, každý řádek pojmenovaný. Zmizely „dnes se nejvíc hodí“ zbraně, hráč stejně vyrábí podle zakázek. Sázky se přestěhovaly do Města.
- **Hlášení:** zpravodajství má nejvýš 3 věty, podrobný průběh bitvy je pod rozbalovačem.
- **Sklad:** šarže jsou dlaždice (ikona, ×počet, tečky = čekající zakázka). Klepnutím se ukáže pruh s prodejem ve městě a na černém trhu.
- **Audienční síň:** místo budíků s ručkou přes číslo čtyři pojmenované pruhy (důvěra, podezření, pokladna, dluhopisy). Karty zakázek mají tmavé pozadí, barva zůstala jen v proužku. Pult zpravodajství je kartový: Grimmova slévárna (stav, přebrané zakázky, úbytek důvěry, síla, noční návštěva s šancí), zachycené zprávy jako „🦅 → ⚓ + cena“, zametání stop (kruh podezření a dvě dlaždice akcí s účinkem, rizikem a cenou), dluhopisy jako štos listin s denním úrokem. Každá sekce má ⓘ.
- **Město:** zdroje surovin bez výpočtu návratnosti, větší karty přes celou výšku. Nákup surovin (Správa) a stavba zdrojů (Město) jsou oddělené, na trhu zbyl jen štítek 🏭 +N/den.
- **Správa:** popisky „skladem / koupit / prodat 5“, u mistrů „věrnost“, „/den“, „% rychleji“ a strana sympatií slovem. Stráž je nahoře jako karta se štíty a jmény výhod.

## 25. Strom dovedností místo mistrů, co dělá území, nová úvodní obrazovka (19. iterace)
Hráč: „po 10 dnech dělám pořád to samé, jen plním jiné questy“, „pomocníci do obchodu stejně nemají vliv“. Odpověď: hráč si sám volí styl hry a ten se v průběhu války prohlubuje.
- **Strom dovedností** (`engine/skills.ts`, nová kolonka *Dovednosti*, klávesa 6). Osm cest po čtyřech krocích:
  - ⚒ **Zbrojíř:** Rychlé ruce (30 % o den dřív), Velké dávky (+2 ks do dávky), Mistrovská dílna (mistrovská kvalita ×1,2 surovin), Pásová výroba (vše o den rychleji).
  - 🗡 **Sabotér:** Skryté vady (odhalení −30 % na přejímce i v bitvě), Noční učeň (Grimm −30 % ceny, +20 % úspěch), Zametené stopy (podezření −2/den), Mistr klamu (padělatel a důkazy −40 %, důkazy nikdy neselžou).
  - 🌙 **Pašerák:** Noční cesty (černý trh +25 %), Upravené váhy (šizení ve městě se odhalí o polovinu méně), Bez řečí (černý trh bez podezření), Pašerácká síť (každé ráno 2 ks nejdražší suroviny).
  - 🏦 **Bankéř:** Lepší kupony (úrok ×1,5), Sázkař (výhry +25 %), Spořitelna (2 % z pokladny denně, max 60), Pojištění (nesplacené dluhopisy neztrácí hodnotu).
  - 🤝 **Diplomat:** Vlídné slovo (důvěra z dodávek ×1,4), Smlouvání (+15 %), Dlouhá paměť (vysoká důvěra se ztrácí poloviční rychlostí), Dvorní dodavatel (zakázky +10 %).
  - ⛏ **Průmyslník:** Bohatší žíly (+1/den na zdroj), Levná stavba (−30 %), Úsporný provoz (údržba ½), Nezastavitelné doly (jedou i při boji, ×1,5).
  - 🔬 **Vynálezce:** Rýsovací prkno (vývoj o den kratší), Levné plány (−30 %), Chytré náhražky (projdou přejímkou bez podezření), Geniální konstrukce (mistrovské zboží +15 %).
  - 🏘 **Kupec:** Stálí zákazníci (město +3 ks denně), Dobrá značka (město +20 %), Přítel cechu (pověst 2× rychleji), Obchodní dům (město koupí vše).
- **Pravidla:** jedna cesta je **zaměření** (první volba zdarma a dá krok 1 hned; kroky cesty −35 % ceny a o den kratší; změna 400 zl.). Kroky se učí **po jednom** za 220/420/680/950 zl. a 1–4 dny; odpočet běží v noci, souběžně s Rýsovnou. Další krok se odemkne po předchozím, učit se lze i z cizích cest.
- **Mistři odstraněni.** Místo nich platíte tovaryše (42 zl./den × obtížnost) a nájem. Starší uložené hry ztratí mistry; kdo nějakého měl, dostane Rychlé ruce. Balíček „Druhý mistr“ je teď „Cechovní škola“ (Rychlé ruce + Velké dávky), tajná zakázka „Plná dílna“ je „Všeuměl“ (8 dovedností). Krok průvodce „Najměte mistra“ je teď „Zvolte si styl hry“.
- **Co dělá území:** mapa má záložku *🗺 Co to dělá*: nahoře „Právě teď na vás působí“ (boj v dolech = železo +80 %, držitel dolů vám věří = −30 %, stojící zdroje, zima, výsada vítěze, přeskupení…), pod tím všech 7 provincií s držitelem, příjmem a jedním řádkem „co to znamená pro vás“. Detail provincie má totéž rozepsané (`engine/territory.ts`).
- **Úvodní obrazovka** ladí se hrou: dřevěný stůl, pergamen s malou mapou (Impérium nahoře, Aliance dole, Železný Brod na řece), osm cest dole, menu jako levý sloupec hry s barevnými položkami. Animovaná noční scéna zmizela (i kvůli trhání obrazu na tabletech).
- **Levý sloupec** ve hře je roztažený na celou výšku: větší ikony, popisek pod nimi.
- Správa se vejde na obrazovku (mřížky `minmax(0,…)`), překreslení proti trhání na Androidu se opakuje po přepnutí pohledu.

## 26. Jeden velký strom se zoomem, nesouměrné větvení, víc zaměření, body (20. iterace)
Hráč: „ať jde stavět více zaměření najednou“, „ať to vypadá jako rozvětvení, ne skupina tabulek“, „delší strom a víc větvení“, „za celou hru ať otevřu 1/3 stromu“, „jeden velký společný strom, kde budu moct zoomovat“, „větvení nedělej symetrické“.
- **Jeden společný strom** (`views/SkillsView.tsx`): uprostřed vaše dílna (ukazuje volné body), z ní paprskovitě vyrůstá osm cest, každá ve vlastní výseči a barvě. Uzly jsou kruhy s ikonou, čáry ukazují, co na čem závisí (naučené = plná barevná, otevřené = čárkovaná barevná, zamčené = hnědá). Uzel, který jde hned naučit, pulzuje.
- **Zoom a posun:** kolečko myši, dva prsty, tažení, dvojklik, tlačítka + / − / ⤢ (celý strom). Od přiblížení ~80 % jsou vidět jména uzlů. Na malém telefonu začíná pohled přiblížený kolem dílny. Čipy cest v záhlaví a učící se uzly přeskočí na své místo ve stromu. Detail uzlu je vpravo (tablet/PC) nebo jako spodní list (telefon) a umí i „★ Zaměřit tuto cestu“.
- **Každá cesta má 9 uzlů a vlastní, nesouměrný tvar** (`SHAPES` v `engine/skills.ts`): *dlouhá větev* (spojka vede k vrcholu, druhá větev končí slepě), *vidlička* (větev se dělí znovu), *trojzubec* (tři výhonky z kořene, prostřední živí oba krajní), *krátká větev* (opírá se o druhou, odbočka do strany). Čtyři tvary, každý jednou rovně a jednou zrcadlově → 8 různých cest. Cena a doba uzlu se řídí jeho hloubkou (120/200/300/420 zl., vrchol 650 zl. a 2 body).
- **Víc zaměření najednou:** až 3 (první zdarma, druhé 350 zl., třetí 700 zl.). Každé dá kořen hned, uzly své cesty −35 % a o den rychleji a **+1 učební místo** — učí se souběžně víc uzlů.
- **Body dovedností:** 2 na startu, +1 každý druhý den → za 45 dní 24 bodů, tj. zhruba **třetina** ze 72 uzlů. Kořeny zaměření jsou zdarma. Každá válka je tak volba, ne sbírání všeho.
- Účinky jsou teď součty klíčů (`mod()`), takže se uzly v jedné cestě sčítají (např. tři uzly snižující odhalení sabotáže). Nové účinky: delší fronta dílny, úspora surovin, šance na mistrovskou dávku, levnější suroviny, úrok z pokladny, dražší zprávy, delší termíny zakázek, výsada od nižší důvěry, levnější nájem a rozšíření dílen, výhodnější prodej surovin, pověst z poctivého prodeje…
- **Oprava po hraní (iPhone):** tlačítka + / − / ⤢ po tažení stromu nereagovala (klepnutí spolkla ochrana proti „klik po tažení“) — opraveno.
- **Specializace se musí zasloužit:** druhé zaměření se otevře až po 3 naučených uzlech, třetí po 6 (400 / 800 zl.). Každý naučený uzel zdraží další o 8 %, takže sbírat všechno je drahé a hloubka jedné cesty se vyplatí.
- Vybraný uzel zvýrazní celou cestu k němu od dílny a detail napíše, kolik uzlů a bodů to ještě stojí.
- Starší uložené hry se převedou (krok 1 → kořen, 2 → první uzel větve A, 3 → B, 4 → druhý uzel A; jedno zaměření → seznam).

## 27. Spojení zaměření, dovednosti tam, kde působí (21. iterace)
- **Spojení zaměření** (`COMBOS` v `engine/skills.ts`): deset dvojic cest, které se k sobě hodí. Když máte obě jako zaměření, dostanete bonus navíc — např. Zbrojíř + Kupec = *Řemeslný trh* (mistrovské +10 %, město +2 ks), Zbrojíř + Sabotér = *Dílna stínů*, Pašerák + Sabotér = *Noční cech*, Bankéř + Diplomat = *Válečný úvěr*, Průmyslník + Zbrojíř = *Vlastní huť*, Vynálezce + Zbrojíř = *Experimentální dílna*, Kupec + Pašerák = *Dvojí pult*, Diplomat + Vynálezce = *Dvorní inženýr*, Průmyslník + Bankéř = *Akciová společnost*, Kupec + Diplomat = *Obchodní mise*. Ve stromu je aktivní spojení vidět jako zlatý oblouk kolem dílny, seznam je v panelu vpravo a detail uzlu cizí cesty napíše, jaké spojení by zaměření přineslo. Dává to důvod volit druhé a třetí zaměření promyšleně.
- **„✦ Dovednosti“ pruh** v Manufaktuře (dávka, fronta, rychlé ruce, úspora surovin, mistrovská šance, vývoj), na Městském trhu (poptávka, ceny, šizení, zdroje) a na Pultu zpravodajství (důvěra, smlouvání, zakázky, odhalení, podezření). Ukazuje skutečné součty a klepnutím otevře strom.
- Úklid po mistrech: karta dílny místo „Bez mistra — najměte ve Správě“ ukazuje velikost dávky a obsazenost fronty, Rýsovna odkazuje na cestu Vynálezce. Odznak Dovedností rozlišuje „Nic se neučíte“ a „Volné učební místo“.

## 28. Vizuální přestavba: mosaz, medailony, pečeť (22. iterace)
Hráč: „zaměř se čistě na vizuál a pořádně ho brutálně vylepši“. Cíl: aby hra vypadala jako vybavený velitelský stůl, ne jako tmavé tabulky.
- **Panely** (`Panel`, třídy `.frame`, `.plaque`, `.gem`): mosazné lemování s tmavou spárou, nýty ve všech čtyřech rozích, vnitřní vinětace a stín. Hlavička je kovový štítek tónovaný barvou sekce, s drahokamem vlevo, rytým nadpisem a zářící linkou pod sebou. Karty uvnitř dostaly jemné vystouplé hrany.
- **Tlačítka:** mosazná jsou vypouklá (gradient, světlá hrana nahoře, tmavá dole), běžná jako leštěné dřevo, barevná mají reliéf. **Přepínače** jsou zapuštěná lišta, aktivní volba svítí barvou.
- **Levý sloupec** (`.rail`, `.medal`): kožený pruh s kulatými medailony v barvě sekce; aktivní medailon je rozsvícený a září, řádek má barevný přechod a světelný pruh.
- **Horní lišta** (`.topbar`): den jako mosazná destička s velkým číslem, pokladna jako vypouklá mince, **„Ukončit den ▶“ jako zlatá pečeť**.
- **Správa:** místo osmi prázdných pruhů živý náhled celého stromu dovedností (`SkillTreeMini`).
- **Dílny** mají kulaté rozpálené výhně v barvě dílny, **zdroje surovin** kulaté medailony, barevnou záři a velký vodoznak suroviny; běžící zdroj bliká.
- **Frakce** mají v hlavičce erb (👑 Impérium, 🕊 Aliance) a štítek tónovaný jejich barvou.
- **Okna** (Modal) mají rám s nýty, rozmazané pozadí a příletovou animaci; **oznámení** mají zářící kulatou ikonu a barevný přechod.

## 29. Balanc se stromem a doly, hra do PC, hudba, velké obrazovky (23. iterace)

**Balanc (boti, kteří se učí dovednosti a staví doly; 30 her na strategii):**
| strategie | před | po |
|---|---|---|
| balancer bez dovedností | 13,7 tis. | 13,7 tis. |
| Průmyslník + Zbrojíř + Bankéř + doly | 31,5 tis., **30/30 TYCOON** | 22,3 tis., 3/30 TYCOON |
| Zbrojíř + Průmyslník + Kupec + doly | 25,0 tis. | 17,5 tis. |
| Diplomat + Bankéř + Zbrojíř | 10,4 tis. (horší než bez stromu) | 13,9 tis. |
| Sabotér + Zbrojíř + Pašerák | 15,8 tis. | 17,8 tis. |

- Doly se splatily za dva týdny (≈ 360 zl./den suroviny za 72 zl. údržby). Údržba +50–80 %, stavba +15 %.
- **Sklad dolu:** 25 ks na úroveň. Plný sklad = důl stojí. Nepoužité suroviny se tak nehromadí jako „jmění zadarmo“.
- Průmyslník: plošné „+1 ks na každý důl“ (sčítalo se s komby až na +3) nahrazeno násobiči ×1,1. Velmistr dává mzdy a údržbu, ne další výnos. Kombo Vlastní huť dává −15 % surovin a ×1,1.
- Zdražování uzlů 8 % → 5 %. Při 25 uzlech se strom jinak nevyplácel skoro nikomu.
- Diplomat: zakázky +5 % už od kořene, Dvorní dodavatel a Velvyslanec +15 %.
- Obtížnosti víc od sebe. Balancer: Učeň 17,0 · Mistr 13,8 · Cechmistr 10,4 · Železná pěst 7,9 tis. (dřív 14,8 → 10,2). Učeň má víc zlata a lepší ceny, Železná pěst dražší mzdy a horší ceny.
- **Karta dolu** ukazuje, o které provincie se musí bojovat, aby důl stál („stojí při boji o: Železné doly“). Dnes stojí s důvodem „boj o X“. Dál ukazuje plný sklad a stav skladu x/y. Hráč nevěděl, že doly při boji stojí.

**Hra do PC:** `npm run build` dělá i `balance-of-iron.html`: jeden soubor se vším (kód, styly, font), hraje se offline dvojklikem. Na úvodní obrazovce je „Hra do počítače · Stáhnout“, a kde to prohlížeč nabízí, i „Nainstalovat“ (PWA).

**Velké obrazovky:**
- Na PC bylo vše drobné, protože rozvržení je laděné pro telefon na šířku. Na obrazovkách ≥ 1100×640 se teď celé rozhraní zvětší (CSS zoom): na 1920×1080 asi 1,4×.
- V Nastavení je „Velikost rozhraní“ (Menší / Běžná / Větší / Největší).
- Ctrl + kolečko a sevření prstů na touchpadu už nezvětšují celou stránku. Zoomuje jen strom dovedností a drží bod pod kurzorem.
- Strom se při posunu a zoomu nepřekresluje (memo), rámy panelů nemají drahý rozmazaný vnitřní stín.

**Úvodní obrazovka:** soumrak nad frontou. Citadela impéria s rudými praporci, přístav aliance, řeka a žhnoucí kovárna Železného Brodu, z které létají jiskry. Zlatý vyrytý titul, menu v mosazném rámu s medailony, osm cest jako medailony.

**Hudba:** procedurální středověká kapela v dórské D, rytmus 6/8 (estampie):
- loutna (Karplus–Strong), zobcová flétna s dechem a vibratem, niněra jako bordun, rámový buben;
- sedm ručně psaných frází se náhodně skládá do písní s pauzami;
- v klidu přidá žalozpěv, při napětí války fanfáru, rychlejší tempo a hustší buben.
- Na přání hráče vážnější a hladší: pomalejší tempo, tři nové chorálové fráze s dlouhými tóny (i s temným B), legatová flétna bez ostrého nádechu, klidná loutna (jen opěrné tóny), buben jen jako tlumený tep, teplejší bordun. Poskakující a fanfárové fráze jen při vysokém napětí.
- Druhé doladění: to bylo až moc pomalé a hluboké „mručení“ (bordun niněry i basový tón výhně) vadilo. Tempo je teď uprostřed (osmina 0,255 s), bordun i tón výhně jsou pryč, vítr je tišší. Zůstaly flétna, loutna, tlumený buben a občasné údery kladiv.
- Aby se hudba neopakovala: 19 frází (9 nových). Píseň má 6–8 frází, téma se uprostřed vrátí obměněné (ozdobné tóny, jiný nástroj) a závěr je pokaždé jiný. Nedávno hrané fráze (posledních 30) se vybírají méně. Mezi písněmi je 18–35 s jen zvuků dílny. Opravena chyba, kvůli které pauza mezi písněmi skoro nenastala, a fráze „ornament“, které chyběl půl takt.
- Velikost na PC: výběr startu se vykresloval mimo zvětšený kořen (portál do body), teď do #root. Šířky a výšky ve vw/vh (dialogy, průvodce, detail dovednosti) se počítají z velikosti hry místo okna, mapa dělí výšku okna zoomem.

## 30. PC = zvětšený tablet, strom přes celou šířku (24. iterace)

- Hráč na PC: „každá stránka má nějakou vadu, jaká na tabletu není“. Příčina: breakpointy Tailwindu se řídí skutečnou šířkou okna, kdežto zvětšené rozvržení má šířku tabletu. Na 1920 px se tak zapnulo desktopové rozvržení (pravý sloupec s frontou, víc úzkých sloupců v Audienční síni), které se po zvětšení nevešlo.
- Teď se `desk:` neřídí šířkou okna (media query), ale třídou `html.desk`. Tu nastaví main.tsx, jen když je samotné rozvržení široké aspoň 1400 px. Zvětšení cílí na asi 1280×800 px rozvržení, takže PC ukazuje přesně tabletový vzhled, jen větší. Desktopové sloupce se vrátí, když si hráč na velké obrazovce zvolí „Menší“ rozhraní.
- Strom dovedností: panel „Jak strom funguje“ vedle stromu překážel. Panel se teď ukáže jen po klepnutí na uzel, pravidla a komba jsou pod tlačítkem „📖 Pravidla a komba“. Pravý sloupec s frontou je na stránce stromu skrytý, strom má celou šířku.
- Klepnutí na uzel při přiblížení strom oddálilo: otevřený panel zúžil plochu a ResizeObserver volal výchozí pohled. Teď se při změně velikosti zachová zoom a pohled se jen posune o polovinu změny šířky.

## 31. Pašeráci jako nouzová dodávka (25. iterace)

- Hráč občas nestihne vyrobit. U podepsané zakázky, na kterou není dost zboží ve skladu, je teď tlačítko „🏴 Koupit u pašeráků N× · −cena (výsledek)“. Chybějící kusy se koupí a hned dodají.
- Zboží je **náhražka**: v boji ×0,8, na bojišti ji lze odhalit, důvěra za dodávku je jen poloviční a kupec dostane +3 podezření (s dovedností „Bez řečí“ ne). Zakázky, které chtějí standard, náhražku přijmou, ale přejímka srazí cenu o 30 %.
- Cena = 110 % toho, co armáda zaplatí (včetně dovedností a expresu), a roste s horkostí černého trhu. Je to vždy ztráta, test to hlídá. Zachrání termín a důvěru, ale není to stroj na peníze. První verze stála 80 % a dala se z ní dělat čistá výroba zisku bez dílny.
- Nejde to, pokud vás pašeráci nesnáší (po udání), při posledním vzdoru, u odhalené frakce a u nepodepsané zakázky.


## 32. Čitelnější suroviny ve výrobě + pevné bonusy dolů

- **Dílna:** čipy materiálu v konfigurátoru mají popisky „potřeba N“ (světlé) a „máte N“ (zelené, při nedostatku červené). Když něco chybí, ukáže se červený štítek „chybí K“ a čip dostane červený okraj; jinak zelená ✓. Dřív stálo jen „n/má“ v podobných barvách a hráč to pletl.
- **Strom dovedností:** procentní bonus dolů (siteMult +10 %) se u malých výnosů zaokrouhloval na nic a nebyl jasný. Nově:
  - Bohatší žíly (R): +1 surovina denně u každého zdroje.
  - Hlubší štoly (A2): sklad +50 % a údržba −10 %.
  - Kombo Vlastní huť: jen −20 % surovin.
  - Bilance průmyslu zůstává ~22,7k (dřív 22,3k).

## 33. Dvanáct kroků k 10/10 (26. iterace)
- **Ohlasy z fronty** (`engine/legacy.ts`): když hráčovo zboží tvoří ≥ 45 % síly vítězné armády, přijde dopis od generála (důvěra, odměna). Odhalená tajná operace = hanebný čin a frakce drží zášť 6 dní (smlouvy ×0,88). Činy jsou ve Zpravodaji a v deníku.
- **Grimm má tvář**: portrét s náladou, citát, skupuje železo (tlak na cenu) a dá se uplatit („Zaplatit za klid“ – 5 dní nic nedělá).
- **Nové konce** HERO (Kovář vítězství), PUPPETEER (Loutkář), BARON (Železný baron); záložka deníku „Cesty ke konci“ ukazuje postup ke všem cílům; na konci se vypráví kronika války.
- **Noční scéna** po „Ukončit den“: hvězdy, měsíc, výheň, načítání příjmů/výdajů (kliknutím přeskočit, 1,7 s).
- **Krize války** jednou za hru (den 17–25, podle seedu): obléhání, stávka tovaryšů, nebo mor v dolech – tři těžké volby bez správné odpovědi.
- **Vícekolové smlouvání**: až 3 kola, každé kolo −12 % šance; těsné nezdary přinesou protinabídku („Plácnout si“).
- **Výzva dne**: stejný seed a balíček pro všechny, obtížnost Mistr, série dnů. **18 úspěchů** na konci hry a v Síni slávy. **Graf jmění** proti nejlepší hře.
- **Náhled zítřka** (najetí na „Ukončit den“ a v potvrzení): mzdy, hotové zakázky, propadlé smlouvy, bitva, krize.
- **Barvoslepý režim** (SVG filtr přes celou aplikaci, červená→oranžová, zelená→modrá). **3 pozice uložení** a **vrátit den** (max. 3×, ne v Železném režimu ani ve výzvě dne).
- Bilance: HERO a PUPPETEER jsou vzácné (pár % běhů), BARON hlavně pro průmyslníka (10 úrovní dolů + 19k jmění).

## 34. Každá válka jen čtyři styly hry (27. iterace)
- Hráč chtěl, aby nešlo v každé hře hrát všechno: hra má být specifičtější a volba zajímavější.
- **Zbrojíř** (výroba a zakázky) je otevřený vždy, jeho kořen umíte od začátku.
- K němu si otevřete **2 hlavní cesty** (2. za 300 zl., 3. za 700 zl. po 3 naučených uzlech) — ty se dají vylepšovat celé.
- A **1 vedlejší cestu** (350 zl., až po 2. hlavní): dá jen styl hry a kořen, dál se nevylepšuje. Celkem 4 styly z 8, 3 z nich rostou.
- Co která cesta odemyká (`PATH_UNLOCKS` v `skills.ts`, kontrola `requirePath` v akcích):
  - Sabotér: sabotáž šarží, noční návštěva u Grimma, padělatel, důkazy, prodej zpráv.
  - Pašerák: černý trh (nouzové pašování zakázek zůstává všem).
  - Bankéř: dluhopisy a sázky (zděděné dluhopisy se dají prodat i bez něj).
  - Diplomat: smlouvání na víc kol, protinabídky, úplatek Grimmovi; bez něj jedno kolo.
  - Průmyslník: stavba dolů. Vynálezce: recepty 2. a 3. řady Rýsovny. Kupec: městský trh.
- Zamčené věci ukazuje `PathLock` (🔒 + odkaz do Dovedností); denní cíle a rádce zamčené věci nenabízejí. Ve stromu je pruh „Vaše cesty“ se 4 místy.
- Cvičná hra a starší uložené hry zůstávají bez zámků (`skills.gated`).
- Bilance (boti se zámky, `GATED=0` vypne): poctivý 18,1k, balancer 16,2k, skilled-industry 25,3k (TYCOON 17, BARON 12), skilled-shadow 22,8k (SHADOW 23). Jmění vzrostlo hlavně proto, že boti bez Vynálezce neutrácejí za drahé recepty, které se jim nevyplácely.

## 35. Zabedněné styly hry a výřez iPhonu (28. iterace)
- Hráči vadilo, že na začátku hry vidí všude zámky. Teď se nezobrazuje nic, co patří k neotevřené cestě:
  - drobné ovládací prvky (sabotáž v zadání výroby, černý trh u šarže, sázky, úplatek, noční návštěva, padělatel a důkazy, prodej městu) se vůbec nevykreslí;
  - velké sekce (Městský trh, vlastní doly, Zachycené zprávy, Válečné dluhopisy, pokročilé recepty Rýsovny) jsou zabedněné prkny s cedulkou, která říká, co je pod nimi a která cesta to otevře (`WoodCover`, `Boarded` v `PathLock.tsx`).
- V den, kdy cestu otevřete, prkna při prvním pohledu na sekci odpadnou (animace `plank-fall`; den se ukládá do `flags.opened_<cesta>`).
- Výřez a zaoblené rohy iPhonu: překryvná okna (události, hlášení, potvrzení, nápověda, spodní panel stromu, upozornění) jsou `position: fixed`, takže nebrala v úvahu odsazení `#root`. Dostala třídy `safe-fixed`, `safe-bottom`, `safe-m`. Okraje se čtou z proměnných `--sat/--sar/--sab/--sal` (= `env(safe-area-inset-*)`), takže je jde v testech nasimulovat.

- Černý trh byl schovaný (tlačítko až po klepnutí na šarži), hráč ho nenašel a myslel, že Pašerák umí jen nouzově dodat náhražky. Ve Skladu je teď karta „🕯 Černý trh · pašerák Šklíba“ (cena, aktuální úroveň cen, co to stojí na podezření) a u každé šarže její cena 🕯. Každá cesta má `PATH_WHERE` — kde ve hře svůj styl najdete (karty cest, detail, zpráva při otevření).

- „Ukončit den“ občas nereagoval: otevřený panel surovin (a panel rovnováhy války) má neviditelnou vrstvu přes celou obrazovku (`fixed inset-0 z-30`), která ležela i nad horní lištou, takže první klepnutí jen zavřelo panel. Tlačítko je teď nad ní (`z-[35]`) a panel samo zavře. Když čeká událost dne, tlačítko ji vytáhne dopředu (zavře ranní hlášení/úvod), místo aby jen ukázalo chybu.

## 36. Válka na 25 dní + nekonečná válka do 100. dne (29. iterace)

- **Kratší válka:** řádná válka trvá `WAR_DAYS = 25` dní (zkušební hra dál 15). Kdo ji přežije, vyhrál; i „Šedý obchodník“ je teď vítězství. Kdo přežije, ale jeho jmění je pod počátečním kapitálem obtížnosti, končí bankrotem. Nečinný hráč tak dál prohrává (25 z 30 her).
- **Nekonečná válka:** po konci 25. dne (Magnát, Kovář vítězství, Loutkář, Železný baron, Šedý obchodník; ne výzva dne ani zkušební hra) nabídne obrazovka konce tlačítko **∞ Pokračovat**. Nabídku najdete i na titulní obrazovce. `continueEndless` uloží první konec do `warEnding`, nastaví `endless` a `maxDays = 100` a vygeneruje zakázky na nový den. Vítězství se už zapsalo do síně slávy; konec na 100. den se zapíše znovu. V horní liště je u dne značka ∞.
- **Cesta navíc:** v nekonečné válce lze otevřít **4. hlavní cestu** (`maxFocus`, `OPEN_COST[3] = 1200`, `OPEN_NEED[3] = 6`). Strom dovedností pro ni ukazuje pátý slot.
- **Hranice konců pro 25 dní:**

  | Konec | Řádná válka | Nekonečná válka (100. den) |
  |---|---|---|
  | Magnát | 15 000 | 45 000 |
  | Stín, dluhopisy | 9 000 | 18 000 |
  | Kovář vítězství, bitev | 3 | 8 |
  | Loutkář, bitev | 2 | 6 |
  | Baron | 10 úrovní, 10 000 | 15 úrovní, 30 000 |

  Funkce `victoryFor(s)` a `endingsFor(s)`.
- **Body dovedností:** start 3 a pak 2 body za každé 3 dny (`POINTS.every = 1.5`), za 25 dní 19 bodů.
- **Krize:** dny 10–16; v nekonečné válce druhá, jiného druhu, o 40 dní později.
- **Tajné zakázky:** zmenšené cíle (truhla 2,2× startu, pašeráci 3, zprávy 4, poctivé šarže 13).
- **Nový úspěch:** „Stoletá válka“.
- **Bilance (30 her, 25 dní):**
  - honest 10,6k (vše Šedý obchodník);
  - shark 13,8k (+ Magnát, Loutkář, Hrdina);
  - banker 14,1k (Stín 19×);
  - skilled-arms 9,8k (Baron 16×);
  - skilled-industry 8,6k (Baron 8×);
  - idle 2,0k (bankrot / pád města).
  - V nekonečné válce boti hlavní město často neuhlídají, takže 100 dní je opravdová výzva.
- **Oprava:** obrazovka konce na nízkém displeji (iPhone na šířku) byla vycentrovaná a její začátek nešlo odscrollovat. Nově `items-start` + `my-auto`.

## 37. Vizuální pročištění: úvodní obrazovka, Město, Správa (30. iterace)

- **Úvodní obrazovka – jasná hierarchie místo šesti stejně velkých tlačítek:**
  - jedno hlavní tlačítko (Pokračovat / Nekonečná válka / Nová válka);
  - tři menší volby (Nová válka, Výzva dne, Zkušební hra);
  - dole tichý řádek ikon: Síň slávy, Nastavení, 💾 hra do PC, CZ/EN.
  - Pryč: horní lišta s duplicitním názvem, karta s tipem, velká karta „Hra do počítače“ a úvodní odstavec.
  - Tlačítka se už neroztahují na výšku okna; panel je svisle vycentrovaný a velký podle obsahu (i panel Nové války).
  - Řada osmi cest je menší a ztmavení pod ní se k pravému okraji ztrácí, takže nemá tvrdou hranu.
- **Město:** když nejsou otevřené cesty Obchodník ani Průmyslník, místo dvou stěn prken na celou výšku je klidná výloha. Má nadpis „Město má zatím zavřeno“, dvě menší zabedněné cedule a tlačítko do stromu. Je-li zavřená jen jedna polovina, zabednění má pevnou výšku a neroztahuje se.
- **Správa:** zmenšenina celého stromu (na mobilu nečitelná) je nahrazená kartou „Cesty dovedností“. Ukazuje štítky otevřených cest s postupem x/9, volné body a co se učíte.
- **Mapa:** záložky a „den 22“ v hlášeních se už nelámou na dva řádky.
- Na výšku (telefon i tablet) hra dál ukazuje výzvu k otočení: je navržená na šířku.

## 38. Kdo jen odklikává dny, prohraje válku (31. iterace)

Podnět: hráč jen odklikával dny a přežil skoro 20 dní, a když padl, tak bankrotem. Prohra má ale přijít hlavně z války, kterou hráč ovlivňuje.

- **Válka bez hráče padne rychleji na jednu stranu.** Setrvačnost vítězství `edgeOnCapture 0.04→0.06`, `edgeOnRepel 0.04→0.05`. Gumička slabší: zásobovací postih `0.12→0.07` za uzel (minimum ×0.72), domácí bonus obránce `0.1→0.05`.
- **Výchozí nerovnováha armád zmírněná na těžších obtížnostech**, aby tamní aktivní hráči neprohrávali naslepo: Učeň 0.12→0.16, Cechmistr 0.27→0.22, Železná pěst 0.34→0.27, Mistr beze změny 0.2.
- **Nový konec `COLD_FORGE` „Vyhaslá výheň“** (prohra) místo zavádějícího „bankrotu“: přežili jste, ale jmění je pod 1,2× počátečního zlata (`SURVIVE_GAIN`). Bankrot znamená zase jen skutečný dluh.
- **Test v simulation.test.ts:** odklikávač na Mistrovi vyhraje nejvýš 4 z 20 her a pád hlavního města je u něj častější než bankrot.

Výsledky odklikávače, 40 her:

| Obtížnost | Pád hlavního města | Bankrot / vyhaslá výheň | Přežil | Medián dne konce |
|---|---|---|---|---|
| Mistr | 22 | 13 | 5 | 22 |
| Cechmistr | 19 | 16 | 5 | 22 |
| Železná pěst | 27 | 8 | 5 | 16 |

Aktivní boti na Mistrovi přežívají 15–20 z 20 her, nejhůř žralok, který hraje jen pro zisk.

## 39. Volání o pomoc (32. iterace)

Navazuje na 38: když válka bez hráče padá, hráč musí mít jasnou páku, jak pád hlavního města zvrátit.

- **Kdy přijde volání:** strana, která brání hlavní město nebo poslední uzel před ním, pošle zakázku „🔥 Volání o pomoc“. Je to věc, kterou obránci nejvíc potřebují: 2–4 kusy za 1,35× základní ceny s rozumným termínem (`PLEA` v economy.ts).
- **Pravidla zakázky:** jde o nepodepsanou nabídku. Konkurence (Grimm) ji nesebere a propadne bez trestu. Smlouvat se o ní nedá. Stejná strana zavolá znovu nejdřív za 5 dní.
- **Splnění celé zakázky:** obránci dostanou morálku +10, válečnou sílu +6 % a důvěru +4. Kronika to zapíše a za první vyslyšené volání je úspěch „Na hradbách“.
- **UI:**
  - **Diplomacie:** karta má červený rámeček a štítek „Volání o pomoc“ a řadí se hned za expresní zakázky.
  - **Kontrolní seznam dne:** u obleženého města ukazuje, co přesně dodat.
  - **Text o obležení:** říká, že pád ukončí hru a že dodávky obráncům ho mohou zachránit.

Na bilanci to aktivním hráčům pomáhá s udržením války: žralok už s hlavním městem neprohrává. Odklikávače to neovlivní, protože nic nedodává.

## 40. Nápady do budoucna
- Druhý syndikát (konkurenční zbrojíř), který přebírá zakázky, když je hráč nespolehlivý.
- Pašerácká trasa přes bažiny jako alternativní trh se surovinami.
- Vícekolové vyjednávání ceny místo jednoho hodu.
