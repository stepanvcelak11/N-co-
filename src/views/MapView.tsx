import { useState } from 'react';
import { CATALOG, STAGE_INFO, WEATHER_INFO, contextMultiplier } from '../engine/catalog';
import { BATTLE, CAPITAL, FACTION_INFO, NODES, currentStage, enemyOf } from '../engine/campaign';
import { forecastBattle } from '../engine/simulation';
import type { BattleReport, Faction, GameState } from '../engine/types';
import { ITEM_IDS } from '../engine/catalog';
import { warTension } from '../engine/advisor';
import { useGame } from '../store/gameStore';
import { Meter, Panel, Tag, cx, fmt } from '../components/ui';

const ownerColor = (o: Faction | null) => (o === 'EMPIRE' ? '#b84438' : o === 'ALLIANCE' ? '#388265' : '#8b909c');

function TacticalMap({ game, selected, onSelect }: { game: GameState; selected: number; onSelect: (n: number) => void }) {
  const op = game.operation;
  const front = op.nodeId;
  const routes = (f: Faction) => {
    const cap = CAPITAL[f];
    const ids = cap < front ? NODES.slice(cap, front + 1) : NODES.slice(front, cap + 1).reverse();
    return ids.map((n, i) => `${i ? 'L' : 'M'}${n.x},${n.y}`).join(' ');
  };
  return (
    <svg viewBox="0 0 1000 340" className="h-full w-full" role="img" aria-label="Taktická mapa">
      <defs>
        <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M40 0H0V40" fill="none" stroke="#1c2029" strokeWidth="1" />
        </pattern>
        <radialGradient id="glow">
          <stop offset="0%" stopColor="#d97724" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#d97724" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="1000" height="340" fill="url(#grid)" />
      {/* river */}
      <path d="M470 0 C520 80 440 150 520 220 S 470 300 540 340" fill="none" stroke="#1f3a4a" strokeWidth="18" opacity="0.6" />
      <text x="548" y="300" fill="#3c6378" fontSize="13" fontStyle="italic">Rudá řeka</text>
      {/* swamp hatching */}
      <g opacity="0.35" stroke="#2f5a46">
        {Array.from({ length: 9 }).map((_, i) => (
          <path key={i} d={`M${600 + i * 12} ${80 + (i % 3) * 14}h10`} />
        ))}
      </g>
      {/* links */}
      {NODES.slice(1).map((n, i) => (
        <line key={n.id} x1={NODES[i].x} y1={NODES[i].y} x2={n.x} y2={n.y} stroke="#2a2f3a" strokeWidth="5" strokeLinecap="round" />
      ))}
      {/* animated supply routes */}
      {(['EMPIRE', 'ALLIANCE'] as Faction[]).map((f) => (
        <path key={f} d={routes(f)} fill="none" stroke={FACTION_INFO[f].color} strokeWidth="2.5" strokeDasharray="6 10" className="animate-[dash_1.6s_linear_infinite]" opacity="0.85" />
      ))}
      {/* battle glow */}
      <circle cx={NODES[front].x} cy={NODES[front].y} r="62" fill="url(#glow)" className={op.regroupDays === 0 ? 'animate-pulse' : ''} />
      {NODES.map((n) => {
        const owner = game.nodeOwner[n.id];
        const isFront = n.id === front;
        const isCap = n.id === 0 || n.id === 6;
        const isRes = n.id === 1 || n.id === 5;
        return (
          <g key={n.id} onClick={() => onSelect(n.id)} className="cursor-pointer">
            <circle cx={n.x} cy={n.y} r={isCap ? 30 : 24} fill="#0d0f12" stroke={ownerColor(owner)} strokeWidth={isFront ? 5 : 3} />
            {selected === n.id && <circle cx={n.x} cy={n.y} r={isCap ? 38 : 32} fill="none" stroke="#d4a359" strokeWidth="1.5" strokeDasharray="3 4" />}
            <text x={n.x} y={n.y + 7} textAnchor="middle" fontSize={isCap ? 24 : 20} fill={ownerColor(owner)}>
              {isCap ? '♜' : isRes ? (n.id === 1 ? '⛏' : '◆') : n.terrain === 'FORTRESS' ? '⛫' : n.terrain === 'BRIDGE' ? '⌒' : '≈'}
            </text>
            {isFront && op.regroupDays === 0 && (
              <text x={n.x + 22} y={n.y - 20} fontSize="22">
                ⚔
              </text>
            )}
            <text x={n.x} y={n.y + (n.y > 200 ? 52 : -40)} textAnchor="middle" fontSize="17" fill={isFront ? '#d4a359' : '#c9c0aa'} fontWeight={isFront ? 700 : 400}>
              {n.name}
            </text>
            {isRes && owner && (
              <text x={n.x} y={n.y + (n.y > 200 ? 70 : -24)} textAnchor="middle" fontSize="12" fill={ownerColor(owner)}>
                {n.id === 1 ? 'železo' : 'uhlí'}: {FACTION_INFO[owner].short}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function TugOfWar({ progress, attacker }: { progress: number; attacker: Faction }) {
  const def = enemyOf(attacker);
  const pct = (progress + 100) / 2;
  return (
    <div>
      <div className="mb-0.5 flex justify-between text-[10px] tab:text-[11px]">
        <span style={{ color: FACTION_INFO[def].color }}>◀ {FACTION_INFO[def].short} (obrana)</span>
        <span className="font-mono text-parchment">{progress > 0 ? '+' : ''}{Math.round(progress)}</span>
        <span style={{ color: FACTION_INFO[attacker].color }}>{FACTION_INFO[attacker].short} (útok) ▶</span>
      </div>
      <div className="relative h-3 overflow-hidden rounded-sm bg-[#0a0c0f] ring-1 ring-slate-edge">
        <div className="absolute inset-y-0 left-0" style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${FACTION_INFO[def].color}cc, ${FACTION_INFO[def].color}66)` }} />
        <div className="absolute inset-y-0 right-0" style={{ width: `${100 - pct}%`, background: `linear-gradient(90deg, ${FACTION_INFO[attacker].color}66, ${FACTION_INFO[attacker].color}cc)` }} />
        <div className="absolute inset-y-0 w-0.5 bg-parchment transition-all duration-700" style={{ left: `calc(${pct}% - 1px)` }} />
        {[-BATTLE.winThreshold, BATTLE.winThreshold].map((t) => (
          <div key={t} className="absolute inset-y-0 w-px bg-brass/70" style={{ left: `${(t + 100) / 2}%` }} />
        ))}
      </div>
      <div className="mt-0.5 flex justify-between text-[9px] text-ash">
        <span>odražení &lt; −15</span>
        <span>pat</span>
        <span>dobytí &gt; +15</span>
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
    <div className="grid h-full min-h-0 grid-cols-2 gap-1.5 p-1.5 tab:grid-cols-[45fr_55fr] tab:gap-2 tab:p-2">
      <div className="flex min-h-0 flex-col gap-1.5 tab:gap-2">
        <Panel title="Taktická mapa" right={<span className="text-[10px] text-ash">{WEATHER_INFO[game.weather].icon} {WEATHER_INFO[game.weather].name}</span>} className="min-h-0 flex-[3] desk:flex-[4]" bodyClass="min-h-0 p-1">
          <TacticalMap game={game} selected={selected} onSelect={setSelected} />
        </Panel>
        <Panel title={sel.name} right={<Tag color={ownerColor(game.nodeOwner[sel.id])}>{game.nodeOwner[sel.id] ? FACTION_INFO[game.nodeOwner[sel.id]!].short : 'sporné'}</Tag>} className="min-h-0 flex-[2]" bodyClass="min-h-0 overflow-y-auto p-2 text-[11px] leading-snug tab:text-xs">
          <p className="text-parchment/90">{sel.description}</p>
          <p className="mt-1 text-ash">
            Fáze: {sel.stages.map((s) => STAGE_INFO[s].name).join(' → ')} · obrana ×{sel.defenseBonus} · příjem {sel.income} zl./den
          </p>
        </Panel>
      </div>
      <div className="flex min-h-0 flex-col gap-1.5 overflow-y-auto tab:gap-2">
        <Panel
          title={`Operace: ${node.name}`}
          right={<span className="font-mono text-[10px] text-ash">od {op.startedDay}. dne</span>}
          accent={FACTION_INFO[op.attacker].color}
          className="shrink-0"
        >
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
              <>Armády se přeskupují. Útok {FACTION_INFO[op.attacker].short} začne zítra fází <b>{STAGE_INFO[op.stages[0]].name}</b>.</>
            ) : (
              <>
                <b className="text-brass">Den {op.stageIndex + 1}/{total}: {STAGE_INFO[stage].name}.</b> {STAGE_INFO[stage].desc}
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
          <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
            {([op.attacker, enemyOf(op.attacker)] as Faction[]).map((f) => (
              <div key={f} className="space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: FACTION_INFO[f].color }}>
                  {FACTION_INFO[f].short} {f === op.attacker ? '· útok' : '· obrana'}
                </div>
                <Meter value={game.factions[f].morale} color={FACTION_INFO[f].color} label="Morálka" right={Math.round(game.factions[f].morale)} thin />
                <Meter value={game.factions[f].troops} max={110} color="#8b909c" label="Živá síla" right={`${Math.round(game.factions[f].troops)} %`} thin />
                <div className="text-[10px] text-ash">
                  Odhad síly: <span className="font-mono text-parchment">{fmt(f === op.attacker ? fc.att : fc.def)}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1 text-[10px] text-ash tab:text-[11px]">
            <span>Počasí: {WEATHER_INFO[game.weather].icon} {WEATHER_INFO[game.weather].name} → zítra {WEATHER_INFO[game.weatherForecast].icon} {WEATHER_INFO[game.weatherForecast].name}</span>
            <span className="mx-1">·</span>
            <span>Nejúčinnější dnes:</span>
            {bestItems.map((b) => (
              <Tag key={b.id} color="#d4a359">
                {CATALOG[b.id].short} ×{b.m.toFixed(1)}
              </Tag>
            ))}
          </div>
        </Panel>
        <Panel
          title="Taktický report"
          className="min-h-[140px] flex-1"
          bodyClass="min-h-0 overflow-y-auto p-2"
          right={
            reports.length > 0 && (
              <span className="flex items-center gap-1 text-[10px] text-ash">
                <button type="button" className="px-1.5 py-1 hover:text-brass disabled:opacity-30" disabled={reportIdx >= reports.length - 1} onClick={() => setReportIdx(reportIdx + 1)}>
                  ◀
                </button>
                den {report?.day}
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
                <Tag color={FACTION_INFO[report.attacker].color}>útok {fmt(report.powerAttacker)}</Tag>
                <Tag color={FACTION_INFO[enemyOf(report.attacker)].color}>obrana {fmt(report.powerDefender)}</Tag>
                <Tag color="#d4a359">
                  {report.progressBefore} → {report.progressAfter}
                </Tag>
                {report.outcome && <Tag color="#d97724">{report.outcome === 'CAPTURED' ? 'Uzel dobyt' : report.outcome === 'REPELLED' ? 'Útok odražen' : 'Pat'}</Tag>}
              </div>
              <ReportLines report={report} />
            </>
          ) : (
            <p className="text-[11px] italic text-ash">Zatím žádné hlášení. První bitevní den začne po přeskupení armád.</p>
          )}
        </Panel>
      </div>
    </div>
  );
}
