import { DayCard } from '../components/DayCard';
import { BetCard } from '../components/BetCard';
import { FrontNews } from '../components/FrontNews';
import { PrivilegeCard } from '../components/PrivilegeCard';
import { isKnown } from '../engine/tech';
import { useState } from 'react';
import { STATUS } from '../theme';
import { CATALOG, STAGE_INFO, WEATHER_INFO, contextMultiplier } from '../engine/catalog';
import { BATTLE, FACTION_INFO, NODES, currentStage, enemyOf } from '../engine/campaign';
import { forecastBattle } from '../engine/simulation';
import type { BattleReport, Faction } from '../engine/types';
import { ITEM_IDS } from '../engine/catalog';
import { warTension } from '../engine/advisor';
import { useGame } from '../store/gameStore';
import { CampaignMap } from '../art/map';
import { edgeLabel } from '../engine/scenarios';
import { CHART, CHART_TROOPS, ForceBars } from '../art/charts';
import { ItemIcon, WeatherIcon, Coin } from '../art/icons';
import { Meter, Panel, Pill, Tag, cx, fmt } from '../components/ui';
import { L, isEn } from '../i18n';

const ownerColor = (o: Faction | null) => (o === 'EMPIRE' ? '#dc4a3b' : o === 'ALLIANCE' ? '#2ea67d' : '#9ba4b8');

/** Front line with a fixed orientation everywhere in the game: Impérium left, Aliance right.
 *  The marker is the front; the attacker pushes it into the defender's half. */
function TugOfWar({ progress, attacker }: { progress: number; attacker: Faction }) {
  const dir = attacker === 'EMPIRE' ? 1 : -1;
  const pct = 50 + (dir * progress) / 2;
  const E = FACTION_INFO.EMPIRE;
  const A = FACTION_INFO.ALLIANCE;
  const role = (f: Faction) => (f === attacker ? L('útok', "attack") : L('obrana', 'defence'));
  const capture = L(`dobytí ${dir > 0 ? '▶' : '◀'}`, `capture ${dir > 0 ? '▶' : '◀'}`);
  const repel = L('odražení', "repelled");
  return (
    <div>
      <div className="mb-0.5 flex justify-between text-[10px] tab:text-[11px]">
        <span style={{ color: E.color }}>◀ {E.short} ({role('EMPIRE')})</span>
        <span className="font-mono text-parchment" title={L("Postup útočníka v této operaci", "Attacker's progress in this operation")}>
          {FACTION_INFO[attacker].short} {progress > 0 ? '+' : ''}
          {Math.round(progress)}
        </span>
        <span style={{ color: A.color }}>{A.short} ({role('ALLIANCE')}) ▶</span>
      </div>
      <div className="relative h-3 overflow-hidden rounded-sm bg-[#0a0c0f] ring-1 ring-slate-edge">
        <div className="absolute inset-y-0 left-0" style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${E.color}cc, ${E.color}66)` }} />
        <div className="absolute inset-y-0 right-0" style={{ width: `${100 - pct}%`, background: `linear-gradient(90deg, ${A.color}66, ${A.color}cc)` }} />
        <div className="absolute inset-y-0 w-0.5 bg-parchment transition-all duration-700" style={{ left: `calc(${pct}% - 1px)` }} />
        {[-BATTLE.winThreshold, BATTLE.winThreshold].map((t) => (
          <div key={t} className="absolute inset-y-0 w-px bg-brass/70" style={{ left: `${50 + t / 2}%` }} />
        ))}
      </div>
      <div className="mt-0.5 flex justify-between text-[9px] text-ash">
        <span>{dir > 0 ? repel : capture.replace('▶', '◀')}</span>
        <span>{L('pat', "stalemate")}</span>
        <span>{dir > 0 ? capture : repel}</span>
      </div>
    </div>
  );
}

export function ReportLines({ report, max }: { report: BattleReport; max?: number }) {
  return (
    <ul className="space-y-1 text-[11px] leading-snug tab:text-xs">
      {report.lines.slice(0, max ?? 99).map((l, i) => (
        <li key={i} className={cx('border-l-2 pl-1.5', l.tone === 'sabotage' ? 'border-warn text-[#f0b67f]' : l.tone === 'bad' ? 'border-empire/60 text-[#d9a49d]' : l.tone === 'good' ? 'border-alliance/70 text-[#9fd6bf]' : 'border-slate-edge text-parchment/90')}>
          {l.side !== 'NEUTRAL' && <span style={{ color: FACTION_INFO[l.side].color }}>■ </span>}
          {l.text}
        </li>
      ))}
    </ul>
  );
}

export function MapView() {
  const game = useGame((s) => s.game);
  const [selected, setSelected] = useState(game.operation.nodeId);
  const [reportIdx, setReportIdx] = useState(0);
  const op = game.operation;
  const stage = op.regroupDays > 0 ? op.stages[0] : currentStage(op);
  const total = op.stages.length + op.extraDays;
  const node = NODES[op.nodeId];
  const sel = NODES[selected];
  const fc = forecastBattle(game);
  const reports = [...game.reports].reverse();
  const report = reports[reportIdx];
  const timeline = [...op.stages, ...Array.from({ length: op.extraDays }, () => 'ATTRITION' as const)];
  const bestItems = ITEM_IDS.map((id) => ({ id, m: contextMultiplier(id, stage, node.terrain, game.weather, 'ATTACK') }))
    .sort((a, b) => b.m - a.m)
    .slice(0, 3);
  return (
    <div className="grid h-full min-h-0 grid-cols-2 gap-1.5 p-1.5 tab:grid-cols-[45fr_55fr] tab:gap-2 tab:p-2 desk:grid-cols-[1fr_1fr] desk:grid-rows-[minmax(0,1.25fr)_auto_minmax(0,1fr)]">
      <div className="flex min-h-0 flex-col gap-1.5 tab:gap-2 desk:contents">
        <Panel icon="🗺️" title={L("Taktická mapa", "Tactical map")} right={
            <span className="flex items-center gap-1 text-[10px] text-ash">
              <WeatherIcon id={game.weather} size={16} /> {WEATHER_INFO[game.weather].name} → <WeatherIcon id={game.weatherForecast} size={14} />
            </span>
          } className="min-h-0 flex-[3] tab:flex-none desk:col-span-2 desk:row-start-1" bodyClass="min-h-0 p-1">
          <CampaignMap game={game} selected={selected} onSelect={setSelected} />
        </Panel>
        <Panel title={sel.name} right={<Tag color={ownerColor(game.nodeOwner[sel.id])}>{game.nodeOwner[sel.id] ? FACTION_INFO[game.nodeOwner[sel.id]!].short : L('sporné', "contested")}</Tag>} className="min-h-0 flex-[2] desk:col-start-1 desk:row-start-2" bodyClass="min-h-0 overflow-y-auto p-2 text-[11px] leading-snug tab:text-xs">
          <p className="text-parchment/90">{sel.description}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            {sel.stages.map((st, i) => (
              <span key={i} className="flex items-center gap-1">
                {i > 0 && <span className="text-ash">›</span>}
                <span className="rounded-sm border border-slate-edge bg-[#0c1019] px-1.5 py-0.5 text-[10px]">{STAGE_INFO[st].name}</span>
              </span>
            ))}
          </div>
          <div className="mt-1.5 flex gap-3 text-[10px] text-ash">
            <span className="flex items-center gap-1" title={L("Bonus obránce", "Defender's bonus")}>
              <svg viewBox="0 0 16 16" className="h-3.5 w-3.5"><path d="M8 1l6 2v5c0 4-3 6-6 7-3-1-6-3-6-7V3z" fill="#4a505c" stroke="#9ba4b8" /></svg>
              {L('obrana', 'defence')} <span className="font-mono text-parchment">×{sel.defenseBonus}</span>
            </span>
            <span className="flex items-center gap-1" title={L("Denní příjem držitele", "Holder's daily income")}>
              <Coin /> <span className="font-mono text-parchment">{sel.income}</span>{L('/den', '/day')}
            </span>
          </div>
          <TerritoryOverview game={game} selected={sel.id} onSelect={setSelected} />
          <div className="mt-2">
            <PrivilegeCard game={game} />
          </div>
        </Panel>
      </div>
      <div className="flex min-h-0 flex-col gap-1.5 overflow-y-auto tab:gap-2 desk:contents">
        <Panel
          title={`${L('Operace', 'Operation')}: ${node.name}`}
          right={<span className="font-mono text-[10px] text-ash">{L(`od ${op.startedDay}. dne`, `since day ${op.startedDay}`)}</span>}
          accent={FACTION_INFO[op.attacker].color}
          className="shrink-0 desk:col-start-2 desk:row-span-2 desk:row-start-2 desk:min-h-0 desk:overflow-y-auto"
        >
          <div className="mb-2">
            <DayCard game={game} />
          </div>
          <div className="mb-2">
            <FrontNews game={game} />
          </div>
          <div className="mb-1.5 flex flex-wrap gap-1">
            {timeline.map((s, i) => {
              const done = op.regroupDays === 0 && i < op.stageIndex;
              const now = op.regroupDays === 0 && i === op.stageIndex;
              return (
                <span key={i} className={cx('rounded-sm border px-1.5 py-0.5 text-[10px] tab:text-[11px]', now ? 'border-brass bg-brass/15 text-brass' : done ? 'border-slate-edge text-ash line-through' : 'border-slate-edge text-parchment/80')}>
                  {i + 1}. {STAGE_INFO[s].name}
                </span>
              );
            })}
          </div>
          <p className="mb-1.5 text-[11px] text-parchment/90 tab:text-xs">
            {op.regroupDays > 0 ? (
              isEn ? (
                <>The armies are regrouping. The {FACTION_INFO[op.attacker].short} attack starts tomorrow with the <b>{STAGE_INFO[op.stages[0]].name}</b> phase.</>
              ) : (
                <>Armády se přeskupují. Útok {FACTION_INFO[op.attacker].short} začne zítra fází <b>{STAGE_INFO[op.stages[0]].name}</b>.</>
              )
            ) : (
              <>
                <b className="text-brass">{L('Den', 'Day')} {op.stageIndex + 1}/{total}: {STAGE_INFO[stage].name}.</b> {STAGE_INFO[stage].desc}
              </>
            )}
          </p>
          <TugOfWar progress={op.progress} attacker={op.attacker} />
          {(() => {
            const t = warTension(game);
            return (
              <p
                className={cx(
                  'mt-1 rounded border px-1.5 py-0.5 text-[10px] tab:text-[11px]',
                  t.level === 'CRITICAL' ? 'animate-pulse border-empire/70 bg-empire/15 text-[#f3c0b8]' : t.level === 'HIGH' ? 'border-warn/60 bg-warn/10 text-[#f0c89a]' : 'border-slate-edge text-ash',
                )}
              >
                ⚖ {t.text}
              </p>
            );
          })()}
          <div className="mt-2">
            <BetCard game={game} />
          </div>
          <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
            {([op.attacker, enemyOf(op.attacker)] as Faction[]).map((f) => (
              <div key={f} className="space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: FACTION_INFO[f].color }}>
                  {FACTION_INFO[f].short} {f === op.attacker ? L('· útok', "· attack") : L('· obrana', '· defence')}
                </div>
                <Meter value={game.factions[f].morale} color={FACTION_INFO[f].color} label={L("Morálka", "Morale")} right={Math.round(game.factions[f].morale)} thin />
                <Meter value={game.factions[f].troops} max={110} color={CHART_TROOPS[f]} label={L("Živá síla", "Manpower")} right={`${Math.round(game.factions[f].troops)} %`} thin />
                <div className="text-[10px] text-ash">
                  {L('Odhad síly', 'Estimated strength')}: <span className="font-mono text-parchment">{fmt(f === op.attacker ? fc.att : fc.def)}</span>
                </div>
                <div className="flex items-center gap-1.5 text-[10px]" title={L("Válečná hybnost: veteráni, sklady, velení. Roste vítězstvími, pomalu vyprchává.", "War momentum: veterans, supplies, command. Grows with victories, slowly fades.")}>
                  <span className="text-ash">{L('Hybnost', "Momentum")}</span>
                  <span className="relative h-2 flex-1 overflow-hidden rounded-full bg-[#0a0c0f] ring-1 ring-slate-edge">
                    <span className="absolute inset-y-0 left-1/2 w-px bg-ash/60" />
                    {(() => {
                      const e = game.factions[f].edge ?? 0;
                      const w = Math.min(50, Math.abs(e) * 100);
                      return <span className="absolute inset-y-0" style={{ left: e >= 0 ? '50%' : `${50 - w}%`, width: `${w}%`, background: e >= 0 ? '#3fd68f' : '#ff5f4f' }} />;
                    })()}
                  </span>
                  <Pill kind={(game.factions[f].edge ?? 0) >= 0.1 ? 'good' : (game.factions[f].edge ?? 0) <= -0.08 ? 'bad' : 'muted'}>
                    {edgeLabel(game.factions[f].edge)} {(game.factions[f].edge ?? 0) >= 0 ? '+' : ''}
                    {Math.round((game.factions[f].edge ?? 0) * 100)}%
                  </Pill>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1 text-[10px] text-ash tab:text-[11px]">
            <span>{L('Nejúčinnější dnes:', 'Most effective today:')}</span>
            {bestItems.map((b) => (
              <span key={b.id} className="flex items-center gap-1 rounded border border-brass/40 bg-brass/5 py-0.5 pl-0.5 pr-1.5" title={CATALOG[b.id].name}>
                <ItemIcon id={b.id} size={18} />
                <span className="text-parchment">{CATALOG[b.id].short}</span>
                {!isKnown(game, b.id) && <span title={L("Recept zatím neznáte (Rýsovna)", "Recipe not known yet (drafting room)")}>🔒</span>}
                <span className="font-mono text-brass">×{b.m.toFixed(1)}</span>
              </span>
            ))}
          </div>
        </Panel>
        <Panel
          title={L("Taktický report", "Tactical report")}
          className="min-h-[140px] flex-1 desk:col-start-1 desk:row-start-3 desk:min-h-0"
          bodyClass="min-h-0 overflow-y-auto p-2"
          right={
            reports.length > 0 && (
              <span className="flex items-center gap-1 text-[10px] text-ash">
                <button type="button" className="px-1.5 py-1 hover:text-brass disabled:opacity-30" disabled={reportIdx >= reports.length - 1} onClick={() => setReportIdx(reportIdx + 1)}>
                  ◀
                </button>
                {L('den', 'day')} {report?.day}
                <button type="button" className="px-1.5 py-1 hover:text-brass disabled:opacity-30" disabled={reportIdx === 0} onClick={() => setReportIdx(reportIdx - 1)}>
                  ▶
                </button>
              </span>
            )
          }
        >
          {report ? (
            <>
              <div className="mb-1 flex flex-wrap gap-1 text-[10px] text-ash">
                <Tag>{NODES[report.nodeId].name}</Tag>
                <Tag>{STAGE_INFO[report.stage].name}</Tag>
                <Tag>{WEATHER_INFO[report.weather].name}</Tag>
                <Tag color="#e8b04a">
                  {report.progressBefore} → {report.progressAfter}
                </Tag>
                {report.outcome && <Tag color="#f08a24">{report.outcome === 'CAPTURED' ? L('Uzel dobyt', "Node captured") : report.outcome === 'REPELLED' ? L('Útok odražen', "Attack repelled") : 'Pat'}</Tag>}
              </div>
              {report.forces ? (
                <div className="mb-2 rounded border border-slate-edge bg-[#0c1019] p-1.5">
                  <ForceBars report={report} />
                </div>
              ) : (
                <p className="mb-1 font-mono text-[10px] text-ash">
                  {L('útok', 'attack')} {fmt(report.powerAttacker)} · {L('obrana', 'defence')} {fmt(report.powerDefender)}
                </p>
              )}
              <ReportLines report={report} />
            </>
          ) : (
            <>
              <p className="mb-2 text-[11px] italic text-ash">{L('Zatím žádné hlášení. První bitevní den začne po přeskupení armád.', "No report yet. The first battle day starts after the armies regroup.")}</p>
              <ForecastBlock att={fc.att} def={fc.def} attacker={op.attacker} />
            </>
          )}
        </Panel>
      </div>
    </div>
  );
}

/** Who holds what: one row per territory along the front line, west → east. */
function TerritoryOverview({ game, selected, onSelect }: { game: ReturnType<typeof useGame.getState>['game']; selected: number; onSelect: (id: number) => void }) {
  const count = (f: Faction) => game.nodeOwner.filter((o) => o === f).length;
  const income = (f: Faction) => NODES.reduce((a, n) => a + (game.nodeOwner[n.id] === f ? n.income : 0), 0);
  const e = count('EMPIRE');
  const a = count('ALLIANCE');
  const contested = NODES.length - e - a;
  return (
    <div className="mt-3 border-t border-slate-edge pt-2">
      <div className="mb-1 flex items-center justify-between text-[10px] uppercase tracking-widest text-ash">
        <span>{L('Území', "Territory")}</span>
        <span className="normal-case tracking-normal">
          <span style={{ color: CHART.EMPIRE }}>{e}</span> : <span style={{ color: CHART.ALLIANCE }}>{a}</span>
          {contested > 0 && <span> · {L('sporná', 'contested')} {contested}</span>}
        </span>
      </div>
      <div className="mb-1.5 flex h-2.5 overflow-hidden rounded-full">
        <span style={{ width: `${(e / NODES.length) * 100}%`, background: CHART.EMPIRE }} />
        <span style={{ width: `${(contested / NODES.length) * 100}%`, background: '#4a505c' }} />
        <span className="flex-1" style={{ background: CHART.ALLIANCE }} />
      </div>
      <ul className="grid gap-0.5">
        {NODES.map((n) => {
          const o = game.nodeOwner[n.id];
          const front = game.operation.nodeId === n.id;
          return (
            <li key={n.id}>
              <button
                type="button"
                onClick={() => onSelect(n.id)}
                className={cx('flex w-full items-center gap-1.5 rounded px-1.5 py-0.5 text-left text-[10px] tab:text-[11px]', selected === n.id ? 'bg-slate-raised' : 'hover:bg-slate-raised/60')}
                style={{ boxShadow: `inset 3px 0 0 ${ownerColor(o)}` }}
              >
                <span className="flex-1 truncate">{n.name}</span>
                {front && <Pill kind="bad">{L('⚔ fronta', "⚔ front")}</Pill>}
                <span className="flex items-center gap-0.5 font-mono text-ash">
                  <Coin size={10} />
                  {n.income}
                </span>
                <span className="w-16 text-right font-semibold" style={{ color: ownerColor(o) === '#9ba4b8' ? '#9ba4b8' : o === 'EMPIRE' ? CHART.EMPIRE : CHART.ALLIANCE }}>
                  {o ? FACTION_INFO[o].short : L('sporné', "contested")}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-1 flex justify-between text-[10px] text-ash">
        <span>
          {L('Příjem z území', 'Territory income')}: <span style={{ color: CHART.EMPIRE }}>{fmt(income('EMPIRE'))}</span>
        </span>
        <span>
          <span style={{ color: CHART.ALLIANCE }}>{fmt(income('ALLIANCE'))}</span> {L('zl./den', 'g/day')}
        </span>
      </div>
    </div>
  );
}

/** Tomorrow's expected clash, as two bars and a plain-language verdict. */
function ForecastBlock({ att, def, attacker }: { att: number; def: number; attacker: Faction }) {
  const defender = enemyOf(attacker);
  const max = Math.max(att, def, 1);
  const r = att / Math.max(1, def);
  const verdict =
    r > 1.25
      ? { text: L(`${FACTION_INFO[attacker].short} nejspíš prolomí obranu. Chcete-li to zastavit, posilte ${FACTION_INFO[defender].short}.`, `${FACTION_INFO[attacker].short} will probably break through. To stop it, strengthen ${FACTION_INFO[defender].short}.`), kind: 'bad' as const }
      : r < 0.8
        ? { text: L(`Obrana ${FACTION_INFO[defender].short} útok nejspíš odrazí.`, `The ${FACTION_INFO[defender].short} defence will probably repel the attack.`), kind: 'good' as const }
        : { text: L('Vyrovnaný střet. O výsledku rozhodnou dodávky a počasí.', "An even clash. Deliveries and weather will decide."), kind: 'warn' as const };
  const row = (f: Faction, v: number, role: string) => (
    <div>
      <div className="mb-0.5 flex justify-between text-[10px]">
        <span className="font-semibold" style={{ color: CHART[f] }}>
          {FACTION_INFO[f].short} · {role}
        </span>
        <span className="font-mono text-parchment">{fmt(v)}</span>
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-[#0a0c0f] ring-1 ring-slate-edge">
        <div className="h-full rounded-full" style={{ width: `${(v / max) * 100}%`, background: CHART[f] }} />
      </div>
    </div>
  );
  return (
    <div className="space-y-1.5 rounded border border-slate-edge bg-[#0c1019] p-2">
      <div className="text-[10px] uppercase tracking-widest text-ash">{L('Předpověď střetu', "Clash forecast")}</div>
      {row(attacker, att, L('útok', "attack"))}
      {row(defender, def, L('obrana', 'defence'))}
      <p className="rounded px-2 py-1 text-[11px] font-semibold leading-snug" style={{ color: STATUS[verdict.kind], background: `${STATUS[verdict.kind]}1f`, boxShadow: `inset 0 0 0 1px ${STATUS[verdict.kind]}55` }}>
        {verdict.text}
      </p>
      <p className="text-[10px] text-ash">{L('Počítá se s vojskem, morálkou, hybností a zbraněmi, které strany už mají. Vaše dodávky pruhy posunou.', "Counts troops, morale, momentum and the weapons the sides already have. Your deliveries move the bars.")}</p>
    </div>
  );
}
