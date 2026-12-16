import { useState } from 'react';
import { CATALOG, QUALITY_INFO, lotName } from '../engine/catalog';
import { FACTION_INFO, enemyOf } from '../engine/campaign';
import { ECONOMY } from '../engine/economy';
import { MOOD_INFO, envoyLine, envoyMood } from '../engine/envoys';
import { ESPIONAGE, forgerCost } from '../engine/espionage';
import { acceptContract, buyBonds, deliver, haggle, hireForger, isExposed, plantEvidence, redeemBonds, sellIntel } from '../engine/simulation';
import type { Contract, Faction, GameState } from '../engine/types';
import { useGame } from '../store/gameStore';
import { Btn, Empty, Meter, Panel, Seg, Tag, cx, fmt } from '../components/ui';
import { LotTags } from './WorkshopView';

function Portrait({ f }: { f: Faction }) {
  const c = FACTION_INFO[f].color;
  return (
    <svg viewBox="0 0 48 48" className="h-10 w-10 shrink-0 tab:h-12 tab:w-12" aria-hidden>
      <rect width="48" height="48" rx="6" fill={`${c}22`} stroke={c} />
      {f === 'EMPIRE' ? (
        <g fill="none" stroke={c} strokeWidth="2">
          <path d="M14 40v-6a10 10 0 0120 0v6" />
          <circle cx="24" cy="18" r="7" />
          <path d="M17 13l7-6 7 6" />
          <path d="M24 7v-3M20 30l4 4 4-4" />
        </g>
      ) : (
        <g fill="none" stroke={c} strokeWidth="2">
          <path d="M14 40v-6a10 10 0 0120 0v6" />
          <circle cx="24" cy="19" r="7" />
          <path d="M16 17c2-8 14-8 16 0" />
          <path d="M24 30v8M20 34h8" />
        </g>
      )}
    </svg>
  );
}

function ContractCard({ c, game }: { c: Contract; game: GameState }) {
  const run = useGame((s) => s.run);
  const lots = game.stock.filter((l) => l.itemId === c.itemId);
  const left = c.deadlineDay - game.day;
  const missing = c.qty - c.delivered;
  return (
    <li className={cx('rounded border p-1.5', c.express ? 'border-warn/60 bg-warn/5' : c.accepted ? 'border-brass/40 bg-slate-raised/40' : 'border-slate-edge bg-slate-raised/20')}>
      <div className="flex items-center gap-1.5">
        <span>{CATALOG[c.itemId].icon}</span>
        <span className="min-w-0 flex-1 truncate text-[11px] font-semibold tab:text-xs">{CATALOG[c.itemId].name}</span>
        <span className="font-mono text-[11px]">
          {c.delivered}/{c.qty}
        </span>
      </div>
      <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px]">
        {c.express && <Tag color="#d97724">Expres +50 %</Tag>}
        {c.accepted && !c.express && <Tag color="#d4a359">Podepsáno</Tag>}
        {c.minQuality && <Tag color="#b84438" title="Inspektor odmítne náhražky">bez náhražek</Tag>}
        <span className="font-mono text-brass">{fmt(c.pricePerUnit)} zl./ks</span>
        <span className={cx('ml-auto', left <= 0 ? 'text-warn' : 'text-ash')}>{left <= 0 ? 'dnes!' : `${left} d`}</span>
      </div>
      <p className="mt-0.5 text-[10px] italic text-ash">{c.note}</p>
      <div className="mt-1 flex flex-wrap gap-1">
        {!c.accepted && !c.express && (
          <Btn small variant="brass" onClick={() => run((s) => acceptContract(s, c.id), 'paper')}>
            ✍ Podepsat
          </Btn>
        )}
        {!c.haggled && (
          <Btn small onClick={() => run((s) => haggle(s, c.id), 'paper')} title="Šance roste s důvěrou. Neúspěch: −6 důvěry.">
            ⚖ Smlouvat
          </Btn>
        )}
        {lots.map((l) => {
          const n = Math.min(l.qty, missing);
          const rejected = c.minQuality === 'STANDARD' && l.quality === 'SUBSTITUTE';
          return (
            <Btn
              key={l.id}
              small
              variant={l.sabotage !== 'NONE' ? 'warn' : FACTION_INFO[c.faction].short === 'Impérium' ? 'empire' : 'alliance'}
              disabled={rejected}
              onClick={() => run((s) => deliver(s, c.id, l.id), 'coins')}
              title={`${lotName(l.itemId, l.quality)} — ${fmt(c.pricePerUnit * QUALITY_INFO[l.quality].priceMult * n)} zl.`}
            >
              Dodat {n}× <LotTags quality={l.quality} sabotage={l.sabotage} />
            </Btn>
          );
        })}
        {!lots.length && <span className="self-center text-[10px] text-ash">Ve skladu nic odpovídajícího.</span>}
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
        <Portrait f={f} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <span className="font-display text-xs text-parchment tab:text-sm">{info.envoy}</span>
            <Tag color={MOOD_INFO[mood].color}>{MOOD_INFO[mood].name}</Tag>
          </div>
          <p className="mt-0.5 text-[10px] italic leading-snug text-parchment/85 tab:text-[11px]">{envoyLine(game, f)}</p>
        </div>
      </div>
      <div className="mt-1.5 grid grid-cols-2 gap-x-2 gap-y-1">
        <Meter value={fs.trust} color={info.color} label="Důvěra" right={`${Math.round(fs.trust)} %`} />
        <Meter value={fs.suspicion} color={fs.suspicion >= 70 ? '#b84438' : '#d97724'} label="Podezření" right={`${Math.round(fs.suspicion)} %`} />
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

function IntelDesk({ game }: { game: GameState }) {
  const run = useGame((s) => s.run);
  const cost = forgerCost(game);
  return (
    <Panel title="Pult zpravodajství" className="min-h-0 flex-1" bodyClass="min-h-0 space-y-2 overflow-y-auto p-1.5 tab:p-2">
      <div>
        <div className="mb-1 text-[10px] uppercase tracking-wide text-ash">Zpravodajské střípky</div>
        {game.intel.length === 0 ? (
          <Empty>Když frakce objedná strategické vybavení (pontony, praky, beranidla, pláty, šifry), dozvíte se o tom.</Empty>
        ) : (
          <ul className="space-y-1">
            {game.intel.map((i) => {
              const buyer = enemyOf(i.about);
              return (
                <li key={i.id} className="rounded border border-slate-edge bg-[#12151b] p-1.5 text-[11px]">
                  <p className="italic text-parchment/90">„{i.text}“</p>
                  <div className="mt-1 flex items-center gap-1">
                    <Tag color={FACTION_INFO[i.about].color}>o {FACTION_INFO[i.about].short}</Tag>
                    <span className="text-[10px] text-ash">platí do {i.expiresDay}. dne</span>
                    <Btn small className="ml-auto" variant={buyer === 'EMPIRE' ? 'empire' : 'alliance'} disabled={isExposed(game, buyer)} onClick={() => run((s) => sellIntel(s, i.id), 'coins')}>
                      Prodat {FACTION_INFO[buyer].short} · {fmt(i.value)}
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
        <div className="mb-1 text-[10px] uppercase tracking-wide text-ash">Manipulace s podezřením</div>
        <div className="grid grid-cols-2 gap-1">
          {(['EMPIRE', 'ALLIANCE'] as Faction[]).map((f) => (
            <div key={f} className="space-y-1 rounded border border-slate-edge p-1">
              <div className="text-[10px]" style={{ color: FACTION_INFO[f].color }}>
                {FACTION_INFO[f].short} · podezření {Math.round(game.factions[f].suspicion)}
              </div>
              <Btn small className="w-full" disabled={game.gold < cost} onClick={() => run((s) => hireForger(s, f), 'paper')} title="Padělatel účetních knih: −20 podezření">
                Padělatel −{ESPIONAGE.forgerReduction} · {cost}
              </Btn>
              <Btn small variant="warn" className="w-full" disabled={game.gold < ESPIONAGE.plantCost} onClick={() => run((s) => plantEvidence(s, f), 'paper')} title="Podstrčit důkazy zkorumpovanému důstojníkovi: −30 podezření, 25 % riziko prozrazení">
                Podstrčit důkazy −{ESPIONAGE.plantReduction} · {ESPIONAGE.plantCost}
              </Btn>
            </div>
          ))}
        </div>
      </div>
      <div>
        <div className="mb-1 text-[10px] uppercase tracking-wide text-ash">Válečné dluhopisy</div>
        <div className="grid grid-cols-2 gap-1">
          {(['EMPIRE', 'ALLIANCE'] as Faction[]).map((f) => (
            <div key={f} className="space-y-1 rounded border border-slate-edge p-1">
              <div className="text-[10px]" style={{ color: FACTION_INFO[f].color }}>
                {FACTION_INFO[f].short} · drženo {fmt(game.factions[f].bondsHeld)}
              </div>
              <Btn small className="w-full" disabled={game.gold < ECONOMY.bondTranche || game.factions[f].trust < 30} onClick={() => run((s) => buyBonds(s, f), 'coins')}>
                Koupit {fmt(ECONOMY.bondTranche)}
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
            { value: 'intel', label: `Zpravodajství a dluhopisy${game.intel.length ? ` (${game.intel.length})` : ''}` },
          ]}
        />
      </div>
      <div className="hidden min-h-0 flex-1 grid-cols-[1fr_0.9fr_1fr] gap-2 desk:grid">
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
