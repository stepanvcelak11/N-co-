import { useState } from 'react';
import { CATALOG, QUALITY_INFO, lotName } from '../engine/catalog';
import { FACTION_INFO, enemyOf } from '../engine/campaign';
import { ECONOMY } from '../engine/economy';
import { MOOD_INFO, envoyLine, envoyMood } from '../engine/envoys';
import { ESPIONAGE, forgerCost } from '../engine/espionage';
import { acceptContract, buyBonds, capacityOf, productionPlan, deliver, haggle, haggleChance, HAGGLE, hireForger, isExposed, plantEvidence, redeemBonds, sabotageRival, sellIntel } from '../engine/simulation';
import { inspectionRisk, RIVAL, rivalTrustDrain } from '../engine/rival';
import { DIFFICULTY } from '../engine/difficulty';
import type { Contract, Faction, GameState, HaggleTier, WorkshopId } from '../engine/types';
import { WORKSHOPS } from '../engine/types';
import { useGame } from '../store/gameStore';
import { EnvoyPortrait } from '../art/portraits';
import { Dial, CHART } from '../art/charts';
import { ItemIcon, Coin } from '../art/icons';
import { Btn, DeadlinePill, Empty, Meter, Panel, Pill, Seg, Tag, cx, fmt } from '../components/ui';
import { LotTags } from './WorkshopView';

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
      className={cx('rounded border p-1.5', c.express ? 'border-warn/60 bg-warn/10' : c.accepted ? '' : 'border-slate-edge bg-slate-raised/40')}
      style={{ boxShadow: `inset 3px 0 0 ${c.express ? '#f0a33c' : fc}`, ...(c.accepted && !c.express ? { borderColor: `${fc}99`, background: `${fc}14` } : {}) }}
    >
      <div className="flex items-center gap-1.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded border border-slate-edge bg-[#0f1216]">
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
          <div className="mt-0.5 flex items-center gap-[2px]" title={`Dodáno ${c.delivered} z ${c.qty}`}>
            {Array.from({ length: c.qty }, (_, i) => (
              <span key={i} className="h-2 flex-1 rounded-sm" style={{ background: i < c.delivered ? fc : i < c.delivered + have ? `${fc}66` : '#2e3442' }} />
            ))}
            <span className="ml-1 font-mono text-[10px] text-ash">
              {c.delivered}/{c.qty}
            </span>
          </div>
        </div>
      </div>
      <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px]">
        {c.express && <Pill kind="warn" solid>⚡ Expres +50 %</Pill>}
        {c.accepted && !c.express && <Pill color={fc} solid>✍ Podepsáno</Pill>}
        {!c.accepted && !c.express && <Pill kind="muted">nabídka</Pill>}
        {c.minQuality && <Tag color="#e5584a" title="Inspektor odmítne náhražky">bez náhražek</Tag>}
        {have > 0 && <Pill kind="good">📦 skladem {have}</Pill>}
        {missing > have && need === 0 && <Pill kind="info">⚒ ve výrobě</Pill>}
        {plan && (
          <Pill
            kind={inTime ? 'good' : 'bad'}
            title={`Dílna dělá ${plan.cap} ks za dávku. Na ${need} ks potřebujete ${plan.batches} ${plan.batches === 1 ? 'dávku' : 'dávky'}${plan.busy ? ` a fronta je obsazená ještě ${plan.busy} d` : ''}. Hotovo ráno ${plan.finishDay}. dne, termín je ${c.deadlineDay}. den.`}
          >
            {inTime ? `✓ stihnete · ${plan.batches}× dávka` : !plan.fits ? '⚠ plná fronta' : `⚠ nestihnete (až ${plan.finishDay}. den)`}
          </Pill>
        )}
        <span className="ml-auto">
          <DeadlinePill days={left} />
        </span>
      </div>
      <p className="mt-0.5 text-[10px] italic text-ash">{c.note}</p>
      <div className="mt-1 flex flex-wrap gap-1">
        {!c.accepted && !c.express && (
          <span data-tut={`sign-${c.faction}`} className="inline-flex">
            <Btn small variant="brass" onClick={() => run((s) => acceptContract(s, c.id), 'paper')}>
              ✍ Podepsat
            </Btn>
          </span>
        )}
        {!c.haggled && !haggling && (
          <Btn small onClick={() => setHaggling(true)} title="Vyberte, jak tvrdě smlouvat.">
            ⚖ Smlouvat…
          </Btn>
        )}
        {!c.haggled &&
          haggling &&
          (Object.keys(HAGGLE) as HaggleTier[]).map((t) => {
            const p = haggleChance(game, c.id, t);
            return (
              <Btn
                key={t}
                small
                variant={t === 'GREEDY' ? 'warn' : 'ghost'}
                onClick={() => {
                  setHaggling(false);
                  run((s) => haggle(s, c.id, t), 'paper');
                }}
                title={`Neúspěch: −${HAGGLE[t].trustLoss} důvěry${HAGGLE[t].cancel ? `, ${Math.round(HAGGLE[t].cancel * 100)} % že vyslanec nabídku stáhne` : ''}.`}
              >
                {HAGGLE[t].name} · {Math.round(p * 100)} %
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
            title="Otevře dílnu s předvyplněným receptem."
          >
            ⚒ Vyrobit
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
              variant={l.sabotage !== 'NONE' ? 'warn' : FACTION_INFO[c.faction].short === 'Impérium' ? 'empire' : 'alliance'}
              disabled={rejected}
              onClick={() => run((s) => deliver(s, c.id, l.id), 'coins')}
              title={`${lotName(l.itemId, l.quality)} — ${fmt(c.pricePerUnit * QUALITY_INFO[l.quality].priceMult * n)} zl.${risk > 0 ? ` Riziko přejímky: ${Math.round(risk * 100)} % (zabavení, +podezření).` : ''}`}
            >
              Dodat {n}× <LotTags quality={l.quality} sabotage={l.sabotage} />
              {risk > 0 && <span className="ml-0.5 font-mono text-[9px] text-[#ffd2c9]">🔍{Math.round(risk * 100)}%</span>}
            </Btn>
            </span>
          );
        })}
        {!lots.length && <span className="self-center text-[10px] text-ash/70">Ve skladu nic odpovídajícího.</span>}
      </div>
    </li>
  );
}

function EnvoyPanel({ f, game }: { f: Faction; game: GameState }) {
  const fs = game.factions[f];
  const info = FACTION_INFO[f];
  const mood = envoyMood(game, f);
  const contracts = game.contracts.filter((c) => c.faction === f).sort((a, b) => Number(b.express) - Number(a.express) || a.deadlineDay - b.deadlineDay);
  const exposed = isExposed(game, f);
  return (
    <Panel title={info.name} accent={info.color} className="min-h-0" bodyClass="min-h-0 overflow-y-auto p-1.5 tab:p-2">
      <div className="flex gap-2">
        <EnvoyPortrait f={f} mood={mood} size={60} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <span className="font-display text-xs text-parchment tab:text-sm">{info.envoy}</span>
            <Tag color={MOOD_INFO[mood].color}>{MOOD_INFO[mood].name}</Tag>
          </div>
          <p className="mt-0.5 text-[10px] italic leading-snug text-parchment/85 tab:text-[11px]">{envoyLine(game, f)}</p>
        </div>
      </div>
      <div className="mt-1.5 flex items-start justify-around">
        <Dial value={fs.trust} color={CHART[f]} label="Důvěra" danger={fs.trust < 15} />
        <Dial value={fs.suspicion} color={fs.suspicion >= 70 ? '#cf4f3c' : '#d97724'} label="Podezření" danger={fs.suspicion >= 85} />
      </div>
      <div className="mt-1 grid grid-cols-2 gap-x-2 gap-y-1">
        <Meter value={Math.max(0, fs.treasury)} max={15000} color="#d4a359" label="Pokladna" right={`${fmt(fs.treasury)} zl.`} />
        <Meter value={fs.bondsHeld} max={8000} color="#8b909c" label="Vaše dluhopisy" right={`${fmt(fs.bondsHeld)}${fs.defaulted ? ' ⚠' : ''}`} />
      </div>
      {exposed && <p className="mt-1 rounded border border-empire/60 bg-empire/10 p-1 text-[10px] text-[#f0a69c]">Odhalen! Frakce s vámi neobchoduje do {fs.exposedUntil}. dne.</p>}
      <div className="mt-2 mb-1 flex items-center justify-between text-[10px] uppercase tracking-wide text-ash">
        <span>Zakázky ({contracts.length})</span>
        <span className="normal-case">nepodepsané nabídky propadají bez sankce</span>
      </div>
      {contracts.length ? <ul className="space-y-1">{contracts.map((c) => <ContractCard key={c.id} c={c} game={game} />)}</ul> : <Empty>Žádné zakázky.</Empty>}
    </Panel>
  );
}

function RivalBox({ game }: { game: GameState }) {
  const run = useGame((s) => s.run);
  const r = game.rival;
  const cooldown = Math.max(0, RIVAL.sabotageCooldown - (game.day - (game.flags.rivalSabotageDay ?? -99)));
  const shut = r.sabotagedUntil > game.day;
  const rep = Math.round(r.reputation);
  return (
    <div data-tut="intel" className="rounded border border-[#5d4b7a]/60 bg-[#5d4b7a]/10 p-1.5">
      <div className="flex items-center gap-1">
        <span className="text-base">🏭</span>
        <span className="font-display text-xs text-[#c9b5ec]">{r.name}</span>
        {r.cartel && <Tag color="#d4a359">kartel</Tag>}
        {shut && <Tag color="#388265">stojí do {r.sabotagedUntil}. d</Tag>}
        <span className="ml-auto text-[10px] text-ash">{DIFFICULTY[game.difficulty].name}</span>
      </div>
      <div className="mt-1">
        <Meter value={rep} color={rep > 60 ? '#b84438' : '#8f7bb8'} label="Pověst konkurence" right={`${rep} %`} />
      </div>
      <p className="mt-0.5 text-[10px] leading-snug text-ash">
        {shut
          ? 'Výhně Grimmů vychladly. Nepodepsané nabídky jsou dočasně v bezpečí.'
          : `Grimmovi odchytávají nepodepsané nabídky (${r.contractsTaken} dosud) a jejich pověst ukusuje důvěru vyslanců (−${rivalTrustDrain(game).toFixed(2)}/den).`}
      </p>
      <Btn
        small
        variant="warn"
        className="mt-1 w-full"
        disabled={cooldown > 0 || game.gold < RIVAL.sabotageCost || shut}
        onClick={() => run(sabotageRival, 'hammer')}
        title={`${Math.round(RIVAL.sabotageSuccess * 100)} % úspěch (+10 % s Tichým mistrem). Nezdar: +8 podezření u obou.`}
      >
        {cooldown > 0 ? `🌙 Noční návštěva za ${cooldown} d` : <CostLabel label="🌙 Noční návštěva u Grimmů" cost={RIVAL.sabotageCost} />}
      </Btn>
    </div>
  );
}

function IntelDesk({ game }: { game: GameState }) {
  const run = useGame((s) => s.run);
  const cost = forgerCost(game);
  return (
    <Panel icon="🕯️" title="Pult zpravodajství" className="min-h-0 flex-1" bodyClass="min-h-0 space-y-2 overflow-y-auto p-1.5 tab:p-2">
      <RivalBox game={game} />
      <div>
        <SectionHead icon="🕯" color="#b48cf2" title="Zpravodajské střípky" hint="prodejte zprávu soupeři té strany, o které je" />
        {game.intel.length === 0 ? (
          <Empty>Když frakce objedná strategické vybavení (pontony, praky, beranidla, pláty, šifry), dozvíte se o tom.</Empty>
        ) : (
          <ul className="space-y-1">
            {game.intel.map((i) => {
              const buyer = enemyOf(i.about);
              return (
                <li key={i.id} className="rounded border border-slate-edge bg-[#12151b] p-1.5 text-[11px]" style={{ boxShadow: `inset 3px 0 0 ${CHART[buyer]}` }}>
                  <p className="italic text-parchment/90">„{i.text}“</p>
                  <div className="mt-1 flex items-center gap-1">
                    <Tag color={FACTION_INFO[i.about].color}>o {FACTION_INFO[i.about].short}</Tag>
                    <span className="text-[10px] text-ash">platí do {i.expiresDay}. dne</span>
                    <Btn small className="ml-auto" variant={buyer === 'EMPIRE' ? 'empire' : 'alliance'} disabled={isExposed(game, buyer)} onClick={() => run((s) => sellIntel(s, i.id), 'coins')}>
                      <CostLabel label={`Prodat → ${FACTION_INFO[buyer].short}`} cost={i.value} />
                    </Btn>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-1 text-[10px] text-ash">Kupec získá +15 % v příští fázi bitvy. {Math.round(ESPIONAGE.intelSuspicionLeak * 100)} % riziko úniku (+{ESPIONAGE.intelLeakAmount} podezření u zrazené strany).</p>
      </div>
      <div>
        <SectionHead icon="🔍" color="#f0a33c" title="Manipulace s podezřením" hint={`padělatel −${ESPIONAGE.forgerReduction} · důkazy −${ESPIONAGE.plantReduction} (riziko) · při 100 % vás obviní`} />
        <div className="grid grid-cols-2 gap-1">
          {(['EMPIRE', 'ALLIANCE'] as Faction[]).map((f) => (
            <div key={f} className="space-y-1 rounded border p-1.5" style={{ borderColor: `${CHART[f]}55`, background: `${CHART[f]}0f`, boxShadow: `inset 3px 0 0 ${CHART[f]}` }}>
              <div className="flex items-center justify-between text-[10px] font-semibold" style={{ color: CHART[f] }}>
                <span>{FACTION_INFO[f].short}</span>
                <span className="font-mono" style={{ color: suspColor(game.factions[f].suspicion) }}>
                  🔍 {Math.round(game.factions[f].suspicion)} %
                </span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-[#0a0c0f]">
                <div className="h-full rounded-full" style={{ width: `${game.factions[f].suspicion}%`, background: suspColor(game.factions[f].suspicion) }} />
              </div>
              <Btn small className="w-full" disabled={game.gold < cost} onClick={() => run((s) => hireForger(s, f), 'paper')} title="Padělatel účetních knih: −20 podezření">
                <CostLabel label="🖋 Padělatel" cost={cost} />
              </Btn>
              <Btn small variant="warn" className="w-full" disabled={game.gold < ESPIONAGE.plantCost} onClick={() => run((s) => plantEvidence(s, f), 'paper')} title="Podstrčit důkazy zkorumpovanému důstojníkovi: −30 podezření, 25 % riziko prozrazení">
                <CostLabel label="🗂 Důkazy" cost={ESPIONAGE.plantCost} />
              </Btn>
            </div>
          ))}
        </div>
      </div>
      <div>
        <SectionHead icon="📜" color="#f2c14e" title="Válečné dluhopisy" hint={`kupon ${ECONOMY.bondCoupon * 100} % denně`} />
        <div className="grid grid-cols-2 gap-1">
          {(['EMPIRE', 'ALLIANCE'] as Faction[]).map((f) => (
            <div key={f} className="space-y-1 rounded border p-1.5" style={{ borderColor: `${CHART[f]}55`, background: `${CHART[f]}0f`, boxShadow: `inset 3px 0 0 ${CHART[f]}` }}>
              <div className="flex items-center justify-between text-[10px] font-semibold" style={{ color: CHART[f] }}>
                <span>{FACTION_INFO[f].short}</span>
                <span className="flex items-center gap-0.5 font-mono text-[#f2c14e]">
                  <Coin size={10} />
                  {fmt(game.factions[f].bondsHeld)}
                </span>
              </div>
              <Btn small variant="alliance" className="w-full" disabled={game.gold < ECONOMY.bondTranche || game.factions[f].trust < 30} onClick={() => run((s) => buyBonds(s, f), 'coins')}>
                <CostLabel label="📜 Koupit" cost={ECONOMY.bondTranche} />
              </Btn>
              <Btn small className="w-full" disabled={game.factions[f].bondsHeld <= 0} onClick={() => run((s) => redeemBonds(s, f), 'coins')}>
                Odprodat (90 %)
              </Btn>
            </div>
          ))}
        </div>
        <p className="mt-1 text-[10px] text-ash">Kupon {ECONOMY.bondCoupon * 100} % denně. Nákup posílí pokladnu frakce; odprodej ji vysává. Prázdná pokladna platí dodávky dluhopisy.</p>
      </div>
    </Panel>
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
            { value: 'envoys', label: 'Vyslanci a zakázky' },
            { value: 'intel', label: <span data-tut="intel">{`Zpravodajství a dluhopisy${game.intel.length ? ` (${game.intel.length})` : ''}`}</span> },
          ]}
        />
      </div>
      <div className="hidden min-h-0 flex-1 grid-cols-[1fr_1fr_1fr] gap-2 desk:grid">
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

function suspColor(v: number) {
  return v >= 85 ? '#e5584a' : v >= 60 ? '#f0a33c' : v >= 30 ? '#e3cf4a' : '#4cc38a';
}

function SectionHead({ icon, color, title, hint }: { icon: string; color: string; title: string; hint?: string }) {
  return (
    <div className="mb-1 flex items-center gap-1.5 rounded px-1.5 py-1" style={{ background: `linear-gradient(90deg, ${color}26, transparent)` }}>
      <span className="text-sm leading-none" aria-hidden>
        {icon}
      </span>
      <div className="min-w-0 leading-tight">
        <div className="whitespace-nowrap text-[10px] font-semibold uppercase tracking-wider" style={{ color }}>
          {title}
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
