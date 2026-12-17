import { DayCard } from '../components/DayCard';
import { VarietyCard } from '../components/VarietyCard';
import { GENERAL_TRAITS } from '../engine/mods';
import { BetCard } from '../components/BetCard';
import { FrontNews } from '../components/FrontNews';
import { PrivilegeCard } from '../components/PrivilegeCard';
import { isKnown } from '../engine/tech';
import { useEffect, useState } from 'react';
import { STATUS } from '../theme';
import { CATALOG, STAGE_INFO, contextMultiplier } from '../engine/catalog';
import { FACTION_INFO, nodes, currentStage, enemyOf } from '../engine/campaign';
import { forecastBattle } from '../engine/simulation';
import type { BattleReport, Faction, GameState } from '../engine/types';
import { ITEM_IDS } from '../engine/catalog';
import { useGame } from '../store/gameStore';
import { SHORT, WarMap } from '../art/warMap';
import { edgeLabel } from '../engine/scenarios';
import { CHART, ForceBars } from '../art/charts';
import { ItemIcon, Coin } from '../art/icons';
import { InfoTip, Panel, Pill, Tag, cx, fmt } from '../components/ui';
import { L } from '../i18n';

const ownerColor = (o: Faction | null) => (o === 'EMPIRE' ? '#ee5f4c' : o === 'ALLIANCE' ? '#34b98b' : '#d2be96');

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

/** True from the tablet breakpoint up: the map then stands upright on the left. */
function useWide() {
  const q = '(min-width: 900px)';
  const [wide, setWide] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(q).matches);
  useEffect(() => {
    if (typeof matchMedia === 'undefined') return;
    const m = matchMedia(q);
    const f = () => setWide(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  return wide;
}

export function MapView() {
  const game = useGame((s) => s.game);
  const [selected, setSelected] = useState(game.operation.nodeId);
  const [reportIdx, setReportIdx] = useState(0);
  const [tab, setTab] = useState<'news' | 'node'>('news');
  const op = game.operation;
  const stage = op.regroupDays > 0 ? op.stages[0] : currentStage(op);
  const total = op.stages.length + op.extraDays;
  const node = nodes(game)[op.nodeId];
  const sel = nodes(game)[selected];
  const fc = forecastBattle(game);
  const defender = enemyOf(op.attacker);
  const power = { [op.attacker]: fc.att, [defender]: fc.def } as Record<Faction, number>;
  const reports = [...game.reports].reverse();
  const report = reports[reportIdx];
  const timeline = [...op.stages, ...Array.from({ length: op.extraDays }, () => 'ATTRITION' as const)];
  const bestItems = ITEM_IDS.map((id) => ({ id, m: contextMultiplier(id, stage, node.terrain, game.weather, 'ATTACK') }))
    .sort((a, b) => b.m - a.m)
    .slice(0, 3);
  const hud = {
    title: `${FACTION_INFO[op.attacker].short} ⚔ ${node.name}`,
    sub: op.regroupDays > 0 ? L('přeskupení · útok začne zítra', 'regrouping · attack starts tomorrow') : `${L('Den', 'Day')} ${op.stageIndex + 1}/${total}: ${STAGE_INFO[stage].name}`,
  };
  const selectNode = (id: number) => {
    setSelected(id);
    setTab('node');
  };
  const wide = useWide();
  return (
    <div className="flex h-full min-h-0 flex-col gap-1.5 overflow-y-auto p-1.5 tab:grid tab:grid-cols-[5fr_7fr] tab:gap-2 min-[1180px]:grid-cols-2 tab:overflow-hidden tab:p-2">
        <Panel
          icon="🗺️"
          title={wide ? L('Mapa', 'Map') : L('Taktická mapa', 'Tactical map')}
          right={
            <span className="flex items-center gap-2 text-[10px] text-ash">
              <MapLegend />
            </span>
          }
          className="shrink-0 tab:min-h-0"
          bodyClass="!flex-none p-0.5 tab:!flex-1"
        >
          <WarMap game={game} selected={selected} onSelect={selectNode} power={power} hud={hud} orient={wide ? 'portrait' : 'landscape'} />
        </Panel>
      <div className="grid shrink-0 grid-cols-2 gap-1.5 tab:min-h-0 tab:gap-2">
        <Panel
          title={
            <span className="flex gap-1">
              {(
                [
                  ['news', L('📰 Hlášení', '📰 Reports')],
                  ['node', `📍 ${wide ? SHORT[sel.tpl ?? sel.id] ?? sel.name : sel.name}`],
                ] as const
              ).map(([id, label]) => (
                <button key={id} type="button" onClick={() => setTab(id)} className={cx('rounded px-1.5 py-0.5 uppercase tracking-[0.1em]', tab === id ? 'bg-black/30 text-parchment' : 'opacity-60 hover:opacity-100')}>
                  {label}
                </button>
              ))}
            </span>
          }
          right={
            tab === 'news' && reports.length > 0 ? (
              <span className="flex items-center gap-1 text-[10px] text-ash">
                <button type="button" className="px-1.5 py-1 hover:text-brass disabled:opacity-30" disabled={reportIdx >= reports.length - 1} onClick={() => setReportIdx(reportIdx + 1)}>
                  ◀
                </button>
                {L('den', 'day')} {report?.day}
                <button type="button" className="px-1.5 py-1 hover:text-brass disabled:opacity-30" disabled={reportIdx === 0} onClick={() => setReportIdx(reportIdx - 1)}>
                  ▶
                </button>
              </span>
            ) : tab === 'node' ? (
              <Tag color={ownerColor(game.nodeOwner[sel.id])}>{game.nodeOwner[sel.id] ? FACTION_INFO[game.nodeOwner[sel.id]!].short : L('sporné', 'contested')}</Tag>
            ) : undefined
          }
          className="min-h-[240px] tab:min-h-0"
          bodyClass="min-h-0 overflow-y-auto p-2 text-[11px] leading-snug tab:text-xs"
        >
          {tab === 'news' ? (
            <>
              <div className="mb-2">
                <FrontNews game={game} compact={!wide} />
              </div>
              {report ? (
                <>
                  <div className="mb-1 flex flex-wrap gap-1 text-[10px] text-ash">
                    <Tag>{nodes(game)[report.nodeId].name}</Tag>
                    <Tag>{STAGE_INFO[report.stage].name}</Tag>
                    <Tag color="#e8b04a">
                      {report.progressBefore} → {report.progressAfter}
                    </Tag>
                    {report.outcome && <Tag color="#f08a24">{report.outcome === 'CAPTURED' ? L('Uzel dobyt', 'Node captured') : report.outcome === 'REPELLED' ? L('Útok odražen', 'Attack repelled') : 'Pat'}</Tag>}
                  </div>
                  {report.forces && (
                    <div className="mb-2 rounded border border-slate-edge bg-[#1a1009] p-1.5">
                      <ForceBars report={report} />
                    </div>
                  )}
                  <ReportLines report={report} max={wide ? 99 : 5} />
                </>
              ) : (
                <ForecastBlock att={fc.att} def={fc.def} attacker={op.attacker} />
              )}
            </>
          ) : (
            <>
              <p className="text-parchment/90">{sel.description}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1">
                {sel.stages.map((st, i) => (
                  <span key={i} className="flex items-center gap-1">
                    {i > 0 && <span className="text-ash">›</span>}
                    <span className="rounded-sm border border-slate-edge bg-[#1a1009] px-1.5 py-0.5 text-[10px]">{STAGE_INFO[st].name}</span>
                  </span>
                ))}
              </div>
              <div className="mt-1.5 flex gap-3 text-[10px] text-ash">
                <span className="flex items-center gap-1" title={L('Bonus obránce', "Defender's bonus")}>
                  🛡 {L('obrana', 'defence')} <span className="font-mono text-parchment">×{sel.defenseBonus}</span>
                </span>
                <span className="flex items-center gap-1" title={L('Denní příjem držitele', "Holder's daily income")}>
                  <Coin /> <span className="font-mono text-parchment">{sel.income}</span>
                  {L('/den', '/day')}
                </span>
              </div>
              <div className="mt-2">
                <PrivilegeCard game={game} />
              </div>
            </>
          )}
        </Panel>
      <Panel
        title={L('Dnes', 'Today')}
        icon="⚔"
        right={<span className="font-mono text-[10px] text-ash">{L(`${game.day}. den`, `day ${game.day}`)}</span>}
        accent={FACTION_INFO[op.attacker].color}
        className="min-h-[240px] tab:min-h-0"
        bodyClass="min-h-0 space-y-2 overflow-y-auto p-2"
      >
        <DayCard game={game} />
        <VarietyCard game={game} />
        <div>
          <div className="mb-1 flex flex-wrap gap-1">
            {timeline.map((s, i) => {
              const done = op.regroupDays === 0 && i < op.stageIndex;
              const now = op.regroupDays === 0 && i === op.stageIndex;
              return (
                <span key={i} className={cx('rounded-sm border px-1.5 py-0.5 text-[10px] tab:text-[11px]', now ? 'border-brass bg-brass/15 text-brass' : done ? 'border-slate-edge text-ash line-through' : 'border-slate-edge text-parchment/95')}>
                  {i + 1}. {STAGE_INFO[s].name}
                </span>
              );
            })}
            <InfoTip>{op.regroupDays > 0 ? L('Armády se přeskupují, bojovat se začne zítra.', 'The armies are regrouping; fighting starts tomorrow.') : STAGE_INFO[stage].desc}</InfoTip>
          </div>
          <div className="space-y-1">
            {([op.attacker, defender] as Faction[]).map((f) => (
              <SideRow key={f} game={game} f={f} attack={f === op.attacker} />
            ))}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[10px] text-ash tab:text-[11px]">
            <span title={L('Dnes nejvíc zabírá', 'Works best today')}>✨</span>
            {bestItems.map((b) => (
              <span key={b.id} className="flex items-center gap-1 rounded border border-brass/40 bg-brass/5 py-0.5 pl-0.5 pr-1.5" title={CATALOG[b.id].name}>
                <ItemIcon id={b.id} size={18} />
                <span className="text-parchment">{CATALOG[b.id].short}</span>
                {!isKnown(game, b.id) && <span title={L('Recept zatím neznáte (Rýsovna)', 'Recipe not known yet (drafting room)')}>🔒</span>}
                <span className="font-mono text-brass">×{b.m.toFixed(1)}</span>
              </span>
            ))}
          </div>
        </div>
        <BetCard game={game} />
      </Panel>
      </div>
    </div>
  );
}

/** One compact line per side: morale, manpower and momentum as pills. */
function SideRow({ game, f, attack }: { game: GameState; f: Faction; attack: boolean }) {
  const fs = game.factions[f];
  const e = fs.edge ?? 0;
  const m = Math.round(fs.morale);
  const g = game.generals?.[f];
  return (
    <div className="flex flex-wrap items-center gap-1 rounded px-1.5 py-1 text-[10px] tab:text-[11px]" style={{ background: `${FACTION_INFO[f].color}14`, boxShadow: `inset 3px 0 0 ${FACTION_INFO[f].color}` }}>
      <b className="mr-auto" style={{ color: FACTION_INFO[f].color }}>
        {attack ? '⚔' : '🛡'} {FACTION_INFO[f].short}
      </b>
      {g && (
        <Pill kind="muted" title={`${g.name}: ${GENERAL_TRAITS[g.trait].name}. ${GENERAL_TRAITS[g.trait].desc}`}>
          {GENERAL_TRAITS[g.trait].icon} {GENERAL_TRAITS[g.trait].name}
        </Pill>
      )}
      <Pill kind={m < 40 ? 'bad' : m < 65 ? 'warn' : 'good'} title={L('Morálka', 'Morale')}>
        ❤ {m}
      </Pill>
      <Pill kind="muted" title={L('Živá síla', 'Manpower')}>
        👥 {Math.round(fs.troops)} %
      </Pill>
      <Pill kind={e >= 0.1 ? 'good' : e <= -0.08 ? 'bad' : 'muted'} title={L('Válečná hybnost: veteráni, sklady, velení. Roste vítězstvími, pomalu vyprchává.', 'War momentum: veterans, supplies, command. Grows with victories, slowly fades.')}>
        {edgeLabel(fs.edge)} {e >= 0 ? '+' : ''}
        {Math.round(e * 100)}%
      </Pill>
    </div>
  );
}

/** What the marks on the map mean. */
function MapLegend() {
  return (
    <InfoTip label={L('legenda', 'legend')} className="relative">
      {L(
        'Barva provincie = kdo ji drží (červená Impérium, zelená Aliance). Erb uprostřed = co v ní je, korunka = hlavní město, číslo pod názvem = denní příjem. Červená čára se zoubky = fronta, zoubky míří na obránce; velká šipka = útok. Žetony = armády: síla na zítřejší střet v %, pruh morálky, tečky = živá síla, pod nimi zbraně v arzenálu (žlutá tečka = i od vás). Tečkované čáry = zásobování z hlavních měst.',
        'Province colour = who holds it (red Empire, green Alliance). Emblem = what is there, crown = capital, number under the name = daily income. Red toothed line = the front, the teeth point at the defender; big arrow = the attack. Counters = armies: strength for tomorrow\'s clash in %, morale bar, dots = manpower, weapons in the arsenal below (yellow dot = some are yours). Dotted lines = supply from the capitals.',
      )}
    </InfoTip>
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
        : { text: L('Vyrovnaný střet. O výsledku rozhodnou dodávky.', "An even clash. Deliveries will decide."), kind: 'warn' as const };
  const row = (f: Faction, v: number, role: string) => (
    <div>
      <div className="mb-0.5 flex justify-between text-[10px]">
        <span className="font-semibold" style={{ color: CHART[f] }}>
          {FACTION_INFO[f].short} · {role}
        </span>
        <span className="font-mono text-parchment">{fmt(v)}</span>
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-[#0f0905] ring-1 ring-slate-edge">
        <div className="h-full rounded-full" style={{ width: `${(v / max) * 100}%`, background: CHART[f] }} />
      </div>
    </div>
  );
  return (
    <div className="space-y-1.5 rounded border border-slate-edge bg-[#1a1009] p-2">
      <div className="text-[10px] uppercase tracking-widest text-ash">
        {L('Předpověď střetu', 'Clash forecast')}
        <InfoTip>{L('Počítá se s vojskem, morálkou, hybností a zbraněmi, které strany už mají. Vaše dodávky pruhy posunou.', 'Counts troops, morale, momentum and the weapons the sides already have. Your deliveries move the bars.')}</InfoTip>
      </div>
      {row(attacker, att, L('útok', "attack"))}
      {row(defender, def, L('obrana', 'defence'))}
      <p className="rounded px-2 py-1 text-[11px] font-semibold leading-snug" style={{ color: STATUS[verdict.kind], background: `${STATUS[verdict.kind]}1f`, boxShadow: `inset 0 0 0 1px ${STATUS[verdict.kind]}55` }}>
        {verdict.text}
      </p>
    </div>
  );
}
