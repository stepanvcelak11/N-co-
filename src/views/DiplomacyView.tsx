import { isMod, rivalCooldownLeft, rivalSabotageCost } from '../engine/daily';
import { Boarded, isLocked } from '../components/PathLock';
import { cx } from '../components/ui';
import { SkillPerks } from '../components/SkillPerks';
import { useState } from 'react';
import { CATALOG, QUALITY_INFO, lotName } from '../engine/catalog';
import { FACTION_INFO, enemyOf } from '../engine/campaign';
import { ECONOMY } from '../engine/economy';
import { MOOD_INFO, envoyLine, envoyMood } from '../engine/envoys';
import { ESPIONAGE, forgerCost, plantCost } from '../engine/espionage';
import { mod } from '../engine/skills';
import { acceptContract, buyBonds, capacityOf, productionPlan, deliver, acceptCounter, haggle, haggleChance, haggleCounterChance, HAGGLE, HAGGLE_ROUNDS, bribeRival, hireForger, isExposed, plantEvidence, redeemBonds, sabotageRival, sellIntel, smuggleDeliver, smuggleQuote, SMUGGLE } from '../engine/simulation';
import { inspectionRisk, RIVAL, rivalBribeCost, rivalBribed, rivalBribeWait, rivalLine, rivalTrustDrain } from '../engine/rival';
import type { Contract, Faction, GameState, HaggleTier, WorkshopId } from '../engine/types';
import { WORKSHOPS } from '../engine/types';
import { useGame } from '../store/gameStore';
import { EnvoyPortrait, GrimmPortrait } from '../art/portraits';
import { CHART, Ring } from '../art/charts';
import { ItemIcon, Coin } from '../art/icons';
import { Btn, DeadlinePill, Empty, InfoTip, Panel, Pill, Seg, Tag, fmt } from '../components/ui';
import { LotTags } from './WorkshopView';
import { L, GOLD } from '../i18n';

function ContractCard({ c, game }: { c: Contract; game: GameState }) {
  const run = useGame((s) => s.run);
  const setDraft = useGame((s) => s.setDraft);
  const setView = useGame((s) => s.setView);
  const [haggling, setHaggling] = useState(false);
  const lots = game.stock.filter((l) => l.itemId === c.itemId);
  const wsFor = CATALOG[c.itemId].workshop as WorkshopId;
  const left = c.deadlineDay - game.day;
  const missing = c.qty - c.delivered;
  const fc = c.faction === 'EMPIRE' ? CHART.EMPIRE : CHART.ALLIANCE;
  const have = lots.reduce((a, l) => a + l.qty, 0);
  const queued = game.workshops[wsFor].queue.filter((o) => o.itemId === c.itemId).reduce((a, o) => a + o.qty, 0);
  const need = Math.max(0, missing - have - queued);
  const plan = need > 0 ? productionPlan(game, wsFor, c.itemId, need) : null;
  const inTime = plan ? plan.fits && plan.finishDay <= c.deadlineDay : true;
  return (
    <li
      className="rounded border bg-[#1a1009] p-1.5"
      title={c.note}
      style={{ boxShadow: `inset 4px 0 0 ${c.express ? '#ffae3d' : c.plea ? '#ff5f4f' : fc}${c.plea ? ', 0 0 0 1px #ff5f4f55' : ''}`, borderColor: c.express ? '#ffae3d99' : c.plea ? '#ff5f4fcc' : c.accepted ? `${fc}99` : '#6b4e2c' }}
    >
      <div className="flex items-center gap-1.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded border border-slate-edge bg-[#1a1009]">
          <ItemIcon id={c.itemId} size={28} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <span className="min-w-0 flex-1 truncate text-[11px] font-semibold tab:text-xs">{CATALOG[c.itemId].name}</span>
            <span className="flex items-center gap-0.5 font-mono text-[11px] text-brass">
              <Coin size={11} />
              {fmt(c.pricePerUnit)}
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-[2px]" title={L(`Dodáno ${c.delivered} z ${c.qty}`, `Delivered ${c.delivered} of ${c.qty}`)}>
            {Array.from({ length: c.qty }, (_, i) => (
              <span key={i} className="h-2 flex-1 rounded-sm" style={{ background: i < c.delivered ? fc : i < c.delivered + have ? `${fc}66` : '#6b4e2c' }} />
            ))}
            <span className="ml-1 font-mono text-[10px] text-ash">
              {c.delivered}/{c.qty}
            </span>
          </div>
        </div>
      </div>
      <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px]">
        {c.plea && (
          <Pill kind="bad" solid title={L('Obležené město prosí o zbraně. Splněním celé zakázky dostanou obránci morálku a sílu navíc.', 'The besieged city begs for arms. Filling the whole order gives the defenders extra morale and strength.')}>
            {L('🔥 Volání o pomoc', '🔥 Call for help')}
          </Pill>
        )}
        {c.express && <Pill kind="warn" solid>{L('⚡ Expres +50 %', "⚡ Express +50 %")}</Pill>}
        {c.accepted && !c.express && <Pill color={fc} solid>{L('✍ Podepsáno', "✍ Signed")}</Pill>}
        {!c.accepted && !c.express && !c.plea && <Pill kind="muted">{L('nabídka', "offer")}</Pill>}
        {c.minQuality && <Tag color="#ff5f4f" title={L("Inspektor odmítne náhražky", "The inspector will refuse substitutes")}>{L('bez náhražek', "no substitutes")}</Tag>}
        {have > 0 && <Pill kind="good">{L('📦 skladem ', "📦 in stock ")} {have}</Pill>}
        {missing > have && need === 0 && <Pill kind="info">{L('⚒ ve výrobě', "⚒ in production")}</Pill>}
        {plan && (
          <Pill
            kind={inTime ? 'good' : 'bad'}
            title={L(
              `Dílna dělá ${plan.cap} ks za dávku. Na ${need} ks potřebujete ${plan.batches} ${plan.batches === 1 ? 'dávku' : 'dávky'}${plan.busy ? ` a fronta je obsazená ještě ${plan.busy} d` : ''}. Hotovo ráno ${plan.finishDay}. dne, termín je ${c.deadlineDay}. den.`,
              `The workshop makes ${plan.cap} pcs per batch. For ${need} pcs you need ${plan.batches} ${plan.batches === 1 ? 'batch' : 'batches'}${plan.busy ? ` and the queue is busy for another ${plan.busy} d` : ''}. Ready on the morning of day ${plan.finishDay}, due on day ${c.deadlineDay}.`,
            )}
          >
            {inTime ? L(`✓ stihnete · ${plan.batches}× dávka`, `✓ in time · ${plan.batches}× batch`) : !plan.fits ? L('⚠ plná fronta', "⚠ queue full") : L(`⚠ nestihnete (až ${plan.finishDay}. den)`, `⚠ too late (day ${plan.finishDay})`)}
          </Pill>
        )}
        <span className="ml-auto">
          <DeadlinePill days={left} />
        </span>
      </div>
      <div className="mt-1 flex flex-wrap gap-1">
        {!c.accepted && !c.express && (
          <span data-tut={`sign-${c.faction}`} className="inline-flex">
            <Btn small variant="brass" onClick={() => run((s) => acceptContract(s, c.id), 'paper')}>
              {L('✍ Podepsat', "✍ Sign")}
            </Btn>
          </span>
        )}
        {!c.haggled && (c.haggleRound ?? 0) > 0 && (
          <span className="flex items-center gap-0.5 text-[10px] text-ash" title={L('Kola smlouvání: každé další je riskantnější', 'Haggling rounds: each further one is riskier')}>
            {Array.from({ length: HAGGLE_ROUNDS }, (_, i) => (
              <span key={i} className="h-2 w-2 rounded-full" style={{ background: i < (c.haggleRound ?? 0) ? '#e8b04a' : '#4a3520' }} />
            ))}
          </span>
        )}
        {c.counter && (
          <span data-counter className="flex w-full flex-wrap items-center gap-1 rounded border border-[#e8b04a]/60 bg-[#e8b04a]/10 px-1.5 py-1 text-[11px] text-parchment">
            <span>
              🤝 {FACTION_INFO[c.faction].envoy}: <b className="font-mono text-brass">{fmt(c.counter)}</b> {L('zl./ks', 'g/pc')}
              <span className="text-ash"> ({L('teď', 'now')} {fmt(c.pricePerUnit)})</span>
            </span>
            <Btn small variant="brass" onClick={() => run((s) => acceptCounter(s, c.id), 'paper')}>
              {L('✓ Plácnout si', '✓ Shake on it')}
            </Btn>
          </span>
        )}
        {!c.haggled && !haggling && (
          <Btn small onClick={() => setHaggling(true)} title={isLocked(game, 'DIPLOMAT') ? L('Jedno kolo smlouvání. Víc kol a protinabídky dává cesta Diplomata.', 'One round of haggling. More rounds and counter-offers come with the Diplomat path.') : L("Vyberte, jak tvrdě smlouvat. Až tři kola: úspěch zvedne cenu, těsný nezdar přinese protinabídku, velký nezdar smlouvání ukončí.", "Choose how hard to haggle. Up to three rounds: success raises the price, a near miss brings a counter-offer, a clear miss ends the talks.")}>
            {c.counter ? L('⚖ Tlačit dál…', '⚖ Push further…') : (c.haggleRound ?? 0) > 0 ? L('⚖ Smlouvat dál…', '⚖ Haggle more…') : L('⚖ Smlouvat…', "⚖ Haggle…")}
          </Btn>
        )}
        {!c.haggled &&
          haggling &&
          (Object.keys(HAGGLE) as HaggleTier[]).map((t) => {
            const p = haggleChance(game, c.id, t);
            const pc = haggleCounterChance(game, c.id, t);
            return (
              <Btn
                key={t}
                small
                variant={t === 'GREEDY' ? 'warn' : 'ghost'}
                onClick={() => {
                  setHaggling(false);
                  run((s) => haggle(s, c.id, t), 'paper');
                }}
                title={L(
                  `${Math.round(p * 100)} % přikývne${pc > p ? `, ${Math.round((pc - p) * 100)} % protinabídka` : ''}, jinak konec smlouvání: −${HAGGLE[t].trustLoss} důvěry${HAGGLE[t].cancel ? `, ${Math.round(HAGGLE[t].cancel * 100)} % že vyslanec nabídku stáhne` : ''}.`,
                  `${Math.round(p * 100)} % nods${pc > p ? `, ${Math.round((pc - p) * 100)} % counter-offer` : ''}, otherwise talks end: −${HAGGLE[t].trustLoss} trust${HAGGLE[t].cancel ? `, ${Math.round(HAGGLE[t].cancel * 100)} % that the envoy withdraws the offer` : ''}.`,
                )}
              >
                {HAGGLE[t].name} · {Math.round(p * 100)} %{pc > p && <span className="text-ash"> (+{Math.round((pc - p) * 100)} % 🤝)</span>}
              </Btn>
            );
          })}
        {WORKSHOPS.includes(wsFor) && missing > lots.reduce((a, l) => a + l.qty, 0) && (
          <Btn
            small
            onClick={() => {
              setDraft({ workshop: wsFor, item: c.itemId, qty: Math.max(1, Math.min(need || missing, plan?.maxQty || capacityOf(game, wsFor))) });
              setView('workshop');
            }}
            title={L("Otevře dílnu s předvyplněným receptem.", "Opens the workshop with the recipe preset.")}
          >
            {L('⚒ Vyrobit', "⚒ Make")}
          </Btn>
        )}
        {lots.map((l) => {
          const n = Math.min(l.qty, missing);
          const rejected = c.minQuality === 'STANDARD' && l.quality === 'SUBSTITUTE';
          const risk = inspectionRisk(game, c.faction, l);
          return (
            <span key={l.id} data-tut="deliver" className="inline-flex">
            <Btn
              small
              variant={l.sabotage !== 'NONE' ? 'warn' : c.faction === 'EMPIRE' ? 'empire' : 'alliance'}
              disabled={rejected}
              onClick={() => run((s) => deliver(s, c.id, l.id), 'coins')}
              title={`${lotName(l.itemId, l.quality)} — ${fmt(c.pricePerUnit * QUALITY_INFO[l.quality].priceMult * n)} ${GOLD}${risk > 0 ? L(` Riziko přejímky: ${Math.round(risk * 100)} % (zabavení, +podezření).`, ` Inspection risk: ${Math.round(risk * 100)} % (confiscation, +suspicion).`) : ''}`}
            >
              {L('Dodat', 'Deliver')} {n}× <LotTags quality={l.quality} sabotage={l.sabotage} />
              {risk > 0 && <span className="ml-0.5 font-mono text-[10px] text-[#ffd2c9]">🔍{Math.round(risk * 100)}%</span>}
            </Btn>
            </span>
          );
        })}
        {c.accepted && missing > lots.reduce((a, l) => a + l.qty, 0) && <SmuggleButton game={game} c={c} />}
        {!lots.length && <span className="self-center text-[10px] text-ash">{L('Ve skladu nic odpovídajícího.', "Nothing matching in stock.")}</span>}
      </div>
    </li>
  );
}

/** Emergency: buy the missing pieces from the smugglers and deliver them as substitutes. */
function SmuggleButton({ game, c }: { game: GameState; c: Contract }) {
  const run = useGame((s) => s.run);
  const q = smuggleQuote(game, c.id);
  if (game.flags.smugglerEnemy) return null;
  const net = q.pay - q.cost;
  return (
    <span data-smuggle className="inline-flex">
    <Btn
      small
      variant="ghost"
      disabled={!!q.reason}
      onClick={() => run((s) => smuggleDeliver(s, c.id), 'coins')}
      title={
        q.reason ??
        L(
          `Pašeráci seženou ${q.qty}× hned, ale jako náhražky: v boji slabší (×0,8), důvěra jen poloviční, +${SMUGGLE.suspicion} podezření.${c.minQuality === 'STANDARD' ? ' Zakázka chce standard, přejímka srazí cenu o 30 %.' : ''} Zaplatíte ${q.cost}, dostanete ${q.pay} zl.`,
          `The smugglers get ${q.qty}× at once, but as substitutes: weaker in battle (×0.8), only half the trust, +${SMUGGLE.suspicion} suspicion.${c.minQuality === 'STANDARD' ? ' The order wants standard; the inspector knocks 30 % off.' : ''} You pay ${q.cost}, you get ${q.pay} g.`,
        )
      }
    >
      🏴 {L('Koupit u pašeráků', 'Buy from smugglers')} {q.qty}× · <span className="font-mono">−{fmt(q.cost)}</span>
      <span className="ml-0.5 font-mono text-[10px]" style={{ color: net >= 0 ? '#7fe0a8' : '#ff9a8a' }}>
        ({net >= 0 ? '+' : ''}
        {fmt(net)})
      </span>
    </Btn>
    </span>
  );
}

function EnvoyPanel({ f, game }: { f: Faction; game: GameState }) {
  const fs = game.factions[f];
  const info = FACTION_INFO[f];
  const mood = envoyMood(game, f);
  const contracts = game.contracts.filter((c) => c.faction === f).sort((a, b) => Number(b.express) - Number(a.express) || Number(!!b.plea) - Number(!!a.plea) || a.deadlineDay - b.deadlineDay);
  const exposed = isExposed(game, f);
  return (
    <Panel title={info.name} accent={info.color} icon={f === 'EMPIRE' ? '👑' : '🕊'} className="min-h-0" bodyClass="min-h-0 overflow-y-auto p-1.5 tab:p-2">
      <div className="flex gap-2">
        <EnvoyPortrait f={f} mood={mood} size={60} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <span className="font-display text-xs text-parchment tab:text-sm">{info.envoy}</span>
            <Tag color={MOOD_INFO[mood].color}>{MOOD_INFO[mood].name}</Tag>
          </div>
          <p className="mt-0.5 text-[10px] italic leading-snug text-parchment/95 tab:text-[11px]">{envoyLine(game, f)}</p>
        </div>
      </div>
      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
        <StatBar icon="🤝" label={L('Důvěra', 'Trust')} value={fs.trust} color={CHART[f]} tip={L('Jak moc vám strana věří. Vysoká důvěra = lepší ceny a víc zakázek, pod 15 přestane obchodovat.', 'How much the side trusts you. High trust = better prices and more orders; below 15 it stops trading.')} />
        <StatBar icon="🔍" label={L('Podezření', 'Suspicion')} value={fs.suspicion} color={suspColor(fs.suspicion)} tip={L('Jak moc tuší, že zbrojíte i nepříteli. Na 100 vás obviní. Snížíte ho na Pultu zpravodajství.', 'How strongly they suspect you also arm the enemy. At 100 they accuse you. Lower it at the Intelligence desk.')} />
        <StatBar icon="💰" label={L('Pokladna', 'Treasury')} value={Math.min(100, (Math.max(0, fs.treasury) / 15000) * 100)} shown={fmt(fs.treasury)} color="#e8b04a" tip={L('Kolik zlata má armáda na zaplacení vašich dodávek. Prázdná pokladna platí dluhopisy.', "How much gold the army has to pay for your deliveries. An empty treasury pays in bonds.")} />
        <StatBar icon="📜" label={L('Vaše dluhopisy', 'Your bonds')} value={Math.min(100, (fs.bondsHeld / 8000) * 100)} shown={`${fmt(fs.bondsHeld)}${fs.defaulted ? ' ⚠' : ''}`} color="#d2be96" tip={L('Půjčili jste této straně. Každý den vám platí úrok, na konci války ho splatí (poražený nemusí).', 'You lent this side money. It pays you interest every day and repays at the end of the war (the loser may not).')} />
      </div>
      {exposed && <p className="mt-1 rounded border border-empire/60 bg-empire/10 p-1 text-[10px] text-[#f0a69c]">{L(`Odhalen! Frakce s vámi neobchoduje do ${fs.exposedUntil}. dne.`, `Exposed! The faction won't trade with you until day ${fs.exposedUntil}.`)}</p>}
      <div className="mt-2 mb-1 flex items-center justify-between text-[10px] uppercase tracking-wide text-ash">
        <span>{L('Zakázky', 'Orders')} ({contracts.length})</span>
        <InfoTip>{L('Nabídku podepište, pak vyrobte a dodejte do termínu. Nepodepsané nabídky propadají bez sankce. Expres platí +50 %, ale chce zboží hned.', 'Sign an offer, then make and deliver it before the deadline. Unsigned offers lapse without penalty. Express pays +50 % but wants the goods right away.')}</InfoTip>
      </div>
      {contracts.length ? <ul className="space-y-1">{contracts.map((c) => <ContractCard key={c.id} c={c} game={game} />)}</ul> : <Empty>{L('Žádné zakázky.', "No orders.")}</Empty>}
    </Panel>
  );
}

function RivalBox({ game }: { game: GameState }) {
  const run = useGame((s) => s.run);
  const r = game.rival;
  const cooldown = rivalCooldownLeft(game);
  const cost = rivalSabotageCost(game);
  const convoy = isMod(game, 'GRIMM_CONVOY');
  const shut = r.sabotagedUntil > game.day;
  const rep = Math.round(r.reputation);
  const odds = Math.round((RIVAL.sabotageSuccess + (convoy ? 0.15 : 0)) * 100);
  const line = rivalLine(game);
  const bribed = rivalBribed(game);
  const bribeCost = rivalBribeCost(game);
  const bribeWait = rivalBribeWait(game);
  return (
    <div data-tut="intel" className="rounded border border-[#8f7bb8]/60 bg-[#1a1009] p-1.5" style={{ boxShadow: 'inset 4px 0 0 #8f7bb8' }}>
      <div className="flex items-center gap-2">
        <GrimmPortrait mood={line.mood} size={52} idle={shut || bribed} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <span className="truncate font-display text-[13px] text-[#d9c8f5]">{r.name}</span>
            <InfoTip>
              {L(
                'Konkurenční slévárna. Když nabídku nepodepíšete včas, Grimmovi ji přeberou. Čím vyšší jejich síla, tím víc vám ukusují důvěru u vyslanců. Noční návštěvou je na pár dní zastavíte; nezdar přidá podezření u obou stran.',
                "A rival foundry. If you don't sign an offer in time, the Grimms take it. The stronger they are, the more they eat into your trust with the envoys. A night visit stops them for a few days; a failure adds suspicion with both sides.",
              )}
            </InfoTip>
            {r.cartel && <Tag color="#e8b04a">{L('kartel', 'cartel')}</Tag>}
          </div>
          <div className="mt-0.5 flex flex-wrap gap-1">
            <Pill kind={shut ? 'good' : 'warn'}>{shut ? L(`💤 stojí do ${r.sabotagedUntil}. dne`, `💤 idle until day ${r.sabotagedUntil}`) : L('🔥 pracuje', '🔥 working')}</Pill>
            <Pill kind="muted" title={L('Nabídky, které vám Grimmovi přebrali', 'Offers the Grimms took from you')}>
              📄 {r.contractsTaken}
            </Pill>
            {!shut && (
              <Pill kind="bad" title={L('Kolik důvěry u vyslanců denně ztrácíte kvůli Grimmům', 'Trust you lose with the envoys each day because of the Grimms')}>
                🤝 −{rivalTrustDrain(game).toFixed(1)}/{L('den', 'day')}
              </Pill>
            )}
          </div>
        </div>
      </div>
      <p data-grimm-line className="mt-1 rounded bg-[#8f7bb8]/10 px-1.5 py-0.5 font-display text-[11px] italic leading-snug text-[#d9c8f5]">{line.text}</p>
      {bribed && <p className="mt-1 text-[10px] text-[#9fe0bf]">🤝 {L(`Zaplaceno: Grimm se do ${game.rival.bribedUntil}. dne vašich zakázek nedotkne.`, `Paid: Grimm won't touch your orders until day ${game.rival.bribedUntil}.`)}</p>}
      <div className="mt-1.5">
        <StatBar icon="⚒" label={L('Síla konkurence', "Rival's strength")} value={rep} color={rep > 60 ? '#ee5f4c' : '#8f7bb8'} tip={L('Pověst Grimmů. Roste s každou přebranou zakázkou.', "The Grimms' reputation. It grows with every order they take.")} />
      </div>
      {(!isLocked(game, 'DIPLOMAT') || !isLocked(game, 'SABOTEUR')) && <div className={cx('mt-1.5 grid gap-1', !isLocked(game, 'DIPLOMAT') && !isLocked(game, 'SABOTEUR') ? 'grid-cols-2' : 'grid-cols-1')}>
      {!isLocked(game, 'DIPLOMAT') && <Btn small className="w-full" disabled={bribed || bribeWait > 0 || game.gold < bribeCost} onClick={() => run(bribeRival, 'paper')} title={L(`Grimm ${RIVAL.bribeDays} dní nepřebere žádnou nabídku a neskupuje železo. Bez rizika, bez podezření, ale draze.`, `For ${RIVAL.bribeDays} days Grimm takes no offers and buys up no iron. No risk, no suspicion, but dear.`)}>
        {bribeWait > 0 ? L(`🤝 Dohoda za ${bribeWait} d`, `🤝 Deal in ${bribeWait} d`) : <CostLabel label={L('🤝 Zaplatit za klid', '🤝 Pay for peace')} cost={bribeCost} />}
      </Btn>}
      {!isLocked(game, 'SABOTEUR') && <Btn small variant="warn" className="w-full" disabled={cooldown > 0 || game.gold < cost || shut} onClick={() => run(sabotageRival, 'hammer')} title={L(`${odds} % úspěch (+10 % s Tichým mistrem). Nezdar: +8 podezření u obou.`, `${odds} % success (+10 % with a Discreet master). Failure: +8 suspicion with both.`)}>
        {cooldown > 0 ? L(`🌙 Noční návštěva za ${cooldown} d`, `🌙 Night visit in ${cooldown} d`) : <CostLabel label={L(`🌙 Noční návštěva · ${odds} %`, `🌙 Night visit · ${odds} %`)} cost={cost} />}
      </Btn>}
      </div>}
      {convoy && !shut && <p className="mt-1 rounded bg-[#ff5f4f22] px-1.5 py-0.5 text-[10px] text-[#f3c0b8]">🛒 {L('Grimmův konvoj: dnes za poloviční cenu a s vyšší šancí.', "Grimm's convoy: half price today, with a better chance.")}</p>}
    </div>
  );
}

/** Small faction badge for the flow graphics. */
function Side({ f }: { f: Faction }) {
  return (
    <span className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-semibold" style={{ background: `${CHART[f]}26`, color: CHART[f], boxShadow: `inset 0 0 0 1px ${CHART[f]}66` }}>
      {f === 'EMPIRE' ? '🦅' : '⚓'} {FACTION_INFO[f].short}
    </span>
  );
}

function IntelDesk({ game }: { game: GameState }) {
  const run = useGame((s) => s.run);
  const cost = forgerCost(game);
  return (
    <Panel icon="🕯️" title={L('Pult zpravodajství', 'Intelligence desk')} className="min-h-0 flex-1" bodyClass="min-h-0 space-y-2 overflow-y-auto p-1.5 tab:p-2">
      <SkillPerks game={game} area="aud" />
      <RivalBox game={game} />

      <Boarded path="SABOTEUR" game={game} title={L('Zachycené zprávy', 'Intercepted reports')} minH={80}>
      <div>
        <SectionHead
          icon="🕯"
          color="#c08cff"
          title={L('Zachycené zprávy', 'Intercepted reports')}
          info={L(
            `Když strana objedná strategickou zbraň, dozvíte se to. Zprávu prodáte jejímu nepříteli: kupec má v další fázi bitvy +15 %. ${Math.round(ESPIONAGE.intelSuspicionLeak * 100)} % riziko, že se to provalí (+${ESPIONAGE.intelLeakAmount} podezření u zrazené strany).`,
            `When a side orders a strategic weapon, you hear about it. Sell the report to its enemy: the buyer gets +15 % in the next battle phase. ${Math.round(ESPIONAGE.intelSuspicionLeak * 100)} % risk it leaks (+${ESPIONAGE.intelLeakAmount} suspicion with the betrayed side).`,
          )}
        />
        {game.intel.length === 0 ? (
          <Empty>{L('Zatím žádné. Přijdou, až některá strana objedná pontony, praky, beranidla, pláty nebo šifry.', 'None yet. They come when a side orders pontoons, catapults, rams, plate or ciphers.')}</Empty>
        ) : (
          <ul className="grid gap-1 sm:grid-cols-2">
            {game.intel.map((i) => {
              const buyer = enemyOf(i.about);
              return (
                <li key={i.id} className="rounded border border-slate-edge bg-[#1a1009] p-1.5" title={i.text}>
                  <div className="flex items-center gap-1.5">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded border border-[#c08cff]/50 bg-[#c08cff]/10">{i.itemId ? <ItemIcon id={i.itemId} size={26} /> : <span className="text-lg">🕯</span>}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1 text-[10px]">
                        <Side f={i.about} />
                        <span className="text-ash">➜</span>
                        <Side f={buyer} />
                      </div>
                      <div className="mt-0.5 text-[10px] text-ash">⏳ {L(`do ${i.expiresDay}. dne`, `until day ${i.expiresDay}`)}</div>
                    </div>
                  </div>
                  <Btn small className="mt-1 w-full" variant={buyer === 'EMPIRE' ? 'empire' : 'alliance'} disabled={isExposed(game, buyer)} onClick={() => run((s) => sellIntel(s, i.id), 'coins')}>
                    <CostLabel label={L(`Prodat ${FACTION_INFO[buyer].short}`, `Sell to ${FACTION_INFO[buyer].short}`)} cost={i.value} />
                  </Btn>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      </Boarded>

      <div>
        <SectionHead
          icon="🧹"
          color="#ffae3d"
          title={L('Zametání stop', 'Covering your tracks')}
          info={L(
            `Podezření roste, když zbrojíte oběma stranám nebo sabotujete. Na 100 vás strana obviní. Padělatel přepíše účetní knihy (−${ESPIONAGE.forgerReduction}, příště zdraží). Podstrčené důkazy svedou vinu na důstojníka (−${ESPIONAGE.plantReduction}), ale v ${Math.round(ESPIONAGE.plantBackfire * 100)} % se to provalí.`,
            `Suspicion grows when you arm both sides or sabotage. At 100 the side accuses you. A forger rewrites the ledgers (−${ESPIONAGE.forgerReduction}, dearer next time). Planted evidence pins the blame on an officer (−${ESPIONAGE.plantReduction}), but ${Math.round(ESPIONAGE.plantBackfire * 100)} % of the time it backfires.`,
          )}
        />
        <div className="grid grid-cols-2 gap-1.5">
          {(['EMPIRE', 'ALLIANCE'] as Faction[]).map((f) => {
            const v = Math.round(game.factions[f].suspicion);
            return (
              <div key={f} className="rounded border border-slate-edge bg-[#1a1009] p-1.5" style={{ boxShadow: `inset 4px 0 0 ${CHART[f]}` }}>
                <div className="flex items-center gap-2">
                  <Ring value={v} max={100} size={46} color={suspColor(v)}>
                    <span className="font-mono text-[12px] font-bold" style={{ color: suspColor(v) }}>
                      {v}
                    </span>
                  </Ring>
                  <div className="min-w-0">
                    <Side f={f} />
                    <div className="mt-0.5 text-[10px] text-ash">🔍 {L('podezření', 'suspicion')}</div>
                  </div>
                </div>
                {isLocked(game, 'SABOTEUR') ? null : <div className="mt-1 grid grid-cols-2 gap-1">
                  <ActionTile icon="🖋" title={L('Padělatel', 'Forger')} effect={`−${ESPIONAGE.forgerReduction}`} cost={cost} disabled={game.gold < cost || v <= 0} onClick={() => run((s) => hireForger(s, f), 'paper')} />
                  <ActionTile icon="🗂" title={L('Důkazy', 'Evidence')} effect={`−${ESPIONAGE.plantReduction}`} risk={`${mod(game, 'plantSafe') ? 0 : Math.round(ESPIONAGE.plantBackfire * 100)} %`} cost={plantCost(game)} disabled={game.gold < plantCost(game) || v <= 0} onClick={() => run((s) => plantEvidence(s, f), 'paper')} />
                </div>}
              </div>
            );
          })}
        </div>
      </div>

      {/* inherited bonds stay visible (to sell) even without the Banker path */}
      {(
        <Boarded path={isLocked(game, 'BANKER') && game.factions.EMPIRE.bondsHeld + game.factions.ALLIANCE.bondsHeld > 0 ? 'ARMS' : 'BANKER'} game={game} title={L('Válečné dluhopisy', 'War bonds')} minH={80}>
      <div>
        <SectionHead
          icon="📜"
          color="#ffcc4d"
          title={L('Válečné dluhopisy', 'War bonds')}
          info={L(
            `Půjčíte straně ${fmt(ECONOMY.bondTranche)} zl. Každý den vám vyplácí ${ECONOMY.bondCoupon * 100} % úrok a její pokladna zesílí. Odprodej vrátí 90 %. Kupovat jde jen při důvěře aspoň 30. Když strana zbankrotuje, vrátí jen polovinu.`,
            `You lend a side ${fmt(ECONOMY.bondTranche)} g. It pays you ${ECONOMY.bondCoupon * 100} % interest every day and its treasury grows stronger. Selling back returns 90 %. You can only buy with trust of at least 30. If the side goes bankrupt, it repays only half.`,
          )}
        />
        <div className="grid grid-cols-2 gap-1.5">
          {(['EMPIRE', 'ALLIANCE'] as Faction[]).map((f) => {
            const held = game.factions[f].bondsHeld;
            const papers = Math.min(6, Math.ceil(held / ECONOMY.bondTranche));
            const lowTrust = game.factions[f].trust < 30;
            return (
              <div key={f} className="rounded border border-slate-edge bg-[#1a1009] p-1.5" style={{ boxShadow: `inset 4px 0 0 ${CHART[f]}` }}>
                <div className="flex items-center justify-between">
                  <Side f={f} />
                  <span className="font-mono text-[11px] text-[#7fe0ae]" title={L('Úrok, který vám denně chodí', 'Interest you receive each day')}>
                    +{fmt(Math.round(held * ECONOMY.bondCoupon))}/{L('den', 'day')}
                  </span>
                </div>
                <div className="my-1 flex h-9 items-end gap-0.5" aria-hidden>
                  {papers === 0 ? (
                    <span className="self-center text-[10px] italic text-ash">{L('žádné dluhopisy', 'no bonds')}</span>
                  ) : (
                    Array.from({ length: papers }, (_, i) => (
                      <span key={i} className="grid h-8 w-6 place-items-center rounded-sm border border-[#b08a4a] bg-[#e9dcb8] text-[11px] shadow" style={{ transform: `rotate(${(i % 3) - 1}deg)` }}>
                        📜
                      </span>
                    ))
                  )}
                  <span className="ml-auto flex items-center gap-0.5 font-mono text-sm font-semibold text-[#ffcc4d]">
                    <Coin size={12} />
                    {fmt(held)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {!isLocked(game, 'BANKER') && <Btn small variant="alliance" disabled={game.gold < ECONOMY.bondTranche || lowTrust} onClick={() => run((s) => buyBonds(s, f), 'coins')} title={lowTrust ? L('Potřebujete důvěru aspoň 30.', 'You need trust of at least 30.') : undefined}>
                    + {fmt(ECONOMY.bondTranche)}
                  </Btn>}
                  <Btn small disabled={held <= 0} onClick={() => run((s) => redeemBonds(s, f), 'coins')} title={L('Odprodat za 90 %', 'Sell back for 90 %')}>
                    {L('Prodat', 'Sell')}
                  </Btn>
                </div>
                {lowTrust && <div className="mt-0.5 text-[10px] text-[#f0a69c]">🔒 {L('chce důvěru 30+', 'needs trust 30+')}</div>}
              </div>
            );
          })}
        </div>
      </div>
        </Boarded>
      )}
    </Panel>
  );
}

/** A square action: icon, name, effect, optional risk and the price. */
function ActionTile({ icon, title, effect, risk, cost, disabled, onClick }: { icon: string; title: string; effect: string; risk?: string; cost: number; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex min-h-[64px] flex-col items-center justify-center gap-0.5 rounded border border-slate-edge bg-slate-raised/50 p-1 text-center hover:border-brass disabled:opacity-55"
    >
      <span className="text-lg leading-none" aria-hidden>
        {icon}
      </span>
      <span className="text-[10px] font-semibold leading-tight text-parchment">{title}</span>
      <span className="font-mono text-[10px] leading-tight text-[#7fe0ae]">
        🔍{effect}
        {risk && <span className="text-[#ffae3d]"> ⚠{risk}</span>}
      </span>
      <span className="flex items-center gap-0.5 font-mono text-[10px] text-[#ffcc4d]">
        <Coin size={9} />
        {fmt(cost)}
      </span>
    </button>
  );
}

export function DiplomacyView() {
  const game = useGame((s) => s.game);
  const [tab, setTab] = useState<'envoys' | 'intel'>('envoys');
  return (
    <div className="flex h-full min-h-0 flex-col gap-1.5 p-1.5 tab:gap-2 tab:p-2">
      <div className="desk:hidden">
        <Seg
          value={tab}
          onChange={setTab}
          options={[
            { value: 'envoys', label: L('Vyslanci a zakázky', "Envoys and orders") },
            { value: 'intel', label: <span data-tut="intel">{`${L('Zpravodajství a dluhopisy', 'Intelligence and bonds')}${game.intel.length ? ` (${game.intel.length})` : ''}`}</span> },
          ]}
        />
      </div>
      <div className="hidden min-h-0 flex-1 grid-cols-[repeat(3,minmax(0,1fr))] gap-2 desk:grid">
        <EnvoyPanel f="EMPIRE" game={game} />
        <IntelDesk game={game} />
        <EnvoyPanel f="ALLIANCE" game={game} />
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-1.5 tab:gap-2 desk:hidden">
        {tab === 'envoys' ? (
          <>
            <EnvoyPanel f="EMPIRE" game={game} />
            <EnvoyPanel f="ALLIANCE" game={game} />
          </>
        ) : (
          <div className="col-span-2 flex min-h-0 flex-col">
            <IntelDesk game={game} />
          </div>
        )}
      </div>
    </div>
  );
}

/** One named measure: icon, label, bar and the number beside it (never under a needle). */
function StatBar({ icon, label, value, color, tip, shown }: { icon: string; label: string; value: number; color: string; tip: string; shown?: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div title={tip} className="min-w-0">
      <div className="flex items-center justify-between gap-1 text-[10px] tab:text-[11px]">
        <span className="truncate text-ash">
          <span aria-hidden>{icon}</span> {label}
        </span>
        <span className="shrink-0 font-mono font-semibold text-parchment">{shown ?? Math.round(v)}</span>
      </div>
      <div className="mt-0.5 h-2.5 overflow-hidden rounded-full bg-[#0f0905] ring-1 ring-slate-edge">
        <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${v}%`, background: color }} />
      </div>
    </div>
  );
}

function suspColor(v: number) {
  return v >= 85 ? '#ff5f4f' : v >= 60 ? '#ffae3d' : v >= 30 ? '#e3cf4a' : '#3fd68f';
}

function SectionHead({ icon, color, title, hint, info }: { icon: string; color: string; title: string; hint?: string; info?: string }) {
  return (
    <div className="mb-1 flex items-center gap-1.5 rounded px-1.5 py-1" style={{ background: `linear-gradient(90deg, ${color}26, transparent)` }}>
      <span className="text-sm leading-none" aria-hidden>
        {icon}
      </span>
      <div className="min-w-0 leading-tight">
        <div className="whitespace-nowrap text-[10px] font-semibold uppercase tracking-wider" style={{ color }}>
          {title}
          {info && <InfoTip className="whitespace-normal font-normal normal-case tracking-normal">{info}</InfoTip>}
        </div>
        {hint && <div className="text-[10px] text-ash">{hint}</div>}
      </div>
    </div>
  );
}

/** Button label with the action on the left and its price on the right. */
function CostLabel({ label, cost }: { label: string; cost: number }) {
  return (
    <span className="flex w-full items-center justify-between gap-2 whitespace-nowrap">
      <span className="truncate">{label}</span>
      <span className="flex shrink-0 items-center gap-0.5 font-mono">
        <Coin size={10} />
        {fmt(cost)}
      </span>
    </span>
  );
}
