import { DayCard } from '../components/DayCard';
import { activeFx, holderName, provinceFx, provinceShort, type Fx, type FxTone } from '../engine/territory';
import { VarietyCard } from '../components/VarietyCard';
import { GENERAL_TRAITS } from '../engine/mods';
import { FrontNews } from '../components/FrontNews';
import { PrivilegeCard } from '../components/PrivilegeCard';
import { useEffect, useState } from 'react';
import { STATUS } from '../theme';
import { STAGE_INFO } from '../engine/catalog';
import { FACTION_INFO, nodes, currentStage, enemyOf } from '../engine/campaign';
import { forecastBattle } from '../engine/simulation';
import type { BattleReport, Faction, GameState } from '../engine/types';
import { useGame } from '../store/gameStore';
import { SHORT, WarMap } from '../art/warMap';
import { edgeLabel } from '../engine/scenarios';
import { CHART, ForceBars } from '../art/charts';
import { Coin } from '../art/icons';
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
  const [tab, setTab] = useState<'news' | 'node' | 'land'>('news');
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
    <div className="flex h-full min-h-0 flex-col gap-1.5 overflow-y-auto p-1.5 tab:grid tab:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] tab:gap-2 min-[1180px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] tab:overflow-hidden tab:p-2">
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
                  ['land', L('🗺 Co to dělá', '🗺 Effects')],
                  ['node', `📍 ${wide ? SHORT[sel.tpl ?? sel.id] ?? sel.name : sel.name}`],
                ] as const
              ).map(([id, label]) => (
                <button key={id} type="button" onClick={() => setTab(id)} className={cx('whitespace-nowrap rounded px-1.5 py-0.5 uppercase tracking-[0.06em]', tab === id ? 'bg-black/30 text-parchment' : 'opacity-60 hover:opacity-100')}>
                  {label}
                </button>
              ))}
            </span>
          }
          right={
            tab === 'news' && reports.length > 0 ? (
              <span className="flex shrink-0 items-center gap-0.5 whitespace-nowrap text-[10px] text-ash">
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
          {tab === 'land' ? (
            <LandTab game={game} onSelect={selectNode} />
          ) : tab === 'news' ? (
            <>
              <div className="mb-2">
                <FrontNews game={game} compact />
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
                  <details className="group rounded border border-slate-edge bg-coal/30 px-1.5 py-1">
                    <summary className="cursor-pointer list-none text-[10px] uppercase tracking-wide text-ash hover:text-parchment">
                      <span className="group-open:hidden">▸ </span>
                      <span className="hidden group-open:inline">▾ </span>
                      {L('Průběh bitvy podrobně', 'Battle details')}
                    </summary>
                    <div className="mt-1">
                      <ReportLines report={report} max={99} />
                    </div>
                  </details>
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
              <FxList fx={provinceFx(game, sel.id)} />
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
        <div className="flex flex-wrap items-center gap-1">
          {timeline.map((st, i) => {
            const done = op.regroupDays === 0 && i < op.stageIndex;
            const now = op.regroupDays === 0 && i === op.stageIndex;
            return (
              <span key={i} className={cx('rounded-sm border px-1.5 py-0.5 text-[10px] tab:text-[11px]', now ? 'border-brass bg-brass/15 text-brass' : done ? 'border-slate-edge text-ash line-through' : 'border-slate-edge text-parchment/95')}>
                {i + 1}. {STAGE_INFO[st].name}
              </span>
            );
          })}
          <InfoTip>{op.regroupDays > 0 ? L('Armády se přeskupují, bojovat se začne zítra.', 'The armies are regrouping; fighting starts tomorrow.') : STAGE_INFO[stage].desc}</InfoTip>
        </div>
        <ArmyCompare game={game} power={power} attacker={op.attacker} />
      </Panel>
      </div>
    </div>
  );
}

const FX_COLOR: Record<FxTone, string> = { good: '#3fd68f', bad: '#ff7a6a', warn: '#ffae3d', neutral: '#d2be96' };

function FxList({ fx }: { fx: Fx[] }) {
  return (
    <ul className="mt-1.5 space-y-1">
      {fx.map((f, i) => (
        <li key={i} className="flex gap-1.5 rounded px-1.5 py-1" style={{ background: `${FX_COLOR[f.tone]}14`, boxShadow: `inset 3px 0 0 ${FX_COLOR[f.tone]}` }}>
          <span className="shrink-0 text-sm leading-none" aria-hidden>
            {f.icon}
          </span>
          <span style={{ color: f.tone === 'neutral' ? '#f2e8cf' : FX_COLOR[f.tone] }}>{f.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** What the map does to you now, then every province with its holder and role. */
function LandTab({ game, onSelect }: { game: GameState; onSelect: (id: number) => void }) {
  const map = nodes(game);
  return (
    <div className="space-y-2">
      <div>
        <div className="text-[10px] font-semibold uppercase tracking-wider text-brass">{L('Právě teď na vás působí', 'Working on you right now')}</div>
        <FxList fx={activeFx(game)} />
      </div>
      <div>
        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-brass">{L('Kdo co drží', 'Who holds what')}</div>
        <ul className="space-y-1">
          {map.map((n) => {
            const h = game.nodeOwner[n.id];
            const c = ownerColor(h);
            const fx = provinceFx(game, n.id);
            const short = provinceShort(game, n.id);
            return (
              <li key={n.id}>
                <button type="button" onClick={() => onSelect(n.id)} className="flex w-full items-center gap-1.5 rounded border border-slate-edge bg-[#1a1009] px-1.5 py-1 text-left hover:border-brass/60" style={{ boxShadow: `inset 4px 0 0 ${c}` }}>
                  <span className="shrink-0 text-sm" aria-hidden>
                    {fx[0].icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-parchment">{n.name}</span>
                    <span className="block truncate text-[10px]" style={{ color: FX_COLOR[short.tone] }}>{short.text}</span>
                  </span>
                  <span className="shrink-0 rounded px-1 text-[10px] font-semibold" style={{ background: `${c}26`, color: c }}>
                    {holderName(h)}
                  </span>
                  <span className="shrink-0 font-mono text-[10px] text-brass">+{n.income}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

/** The two armies side by side: every row is one clearly named measure, bars grow outwards. */
function ArmyCompare({ game, power, attacker }: { game: GameState; power: Record<Faction, number>; attacker: Faction }) {
  const E = game.factions.EMPIRE;
  const A = game.factions.ALLIANCE;
  const tot = Math.max(1, power.EMPIRE + power.ALLIANCE);
  const rows: { icon: string; label: string; tip: string; e: number; a: number; max: number; fmt: (v: number) => string }[] = [
    {
      icon: '⚔',
      label: L('Síla na zítřek', 'Strength tomorrow'),
      tip: L('Kolik z celkové síly obou armád připadne na stranu v zítřejším střetu. Vaše dodávky ji posunou.', "Each side's share of both armies' strength in tomorrow's clash. Your deliveries move it."),
      e: (power.EMPIRE / tot) * 100,
      a: (power.ALLIANCE / tot) * 100,
      max: 100,
      fmt: (v) => `${Math.round(v)}%`,
    },
    {
      icon: '👥',
      label: L('Vojáci', 'Soldiers'),
      tip: L('Živá síla armády. Klesá ztrátami v boji, doplňuje se posilami.', "The army's manpower. Battle losses lower it, reinforcements refill it."),
      e: E.troops,
      a: A.troops,
      max: Math.max(120, E.troops, A.troops),
      fmt: (v) => `${Math.round(v)}`,
    },
    {
      icon: '❤',
      label: L('Morálka', 'Morale'),
      tip: L('Chuť bojovat. Roste vítězstvími a dobrými zbraněmi, padá porážkami a sabotáží.', 'Will to fight. Victories and good arms raise it, defeats and sabotage lower it.'),
      e: E.morale,
      a: A.morale,
      max: 100,
      fmt: (v) => `${Math.round(v)}`,
    },
  ];
  const side = (f: Faction) => {
    const g = game.generals?.[f];
    const e = game.factions[f].edge ?? 0;
    return (
      <div className={cx('min-w-0 flex-1', f === 'ALLIANCE' && 'text-right')}>
        <div className="truncate font-display text-[13px] font-bold tab:text-sm" style={{ color: FACTION_INFO[f].color }}>
          {f === attacker && game.operation.regroupDays === 0 ? '⚔ ' : ''}
          {FACTION_INFO[f].short}
        </div>
        <div className={cx('flex flex-wrap gap-1', f === 'ALLIANCE' && 'justify-end')}>
          {g && (
            <Pill kind="muted" title={`${g.name}: ${GENERAL_TRAITS[g.trait].name}. ${GENERAL_TRAITS[g.trait].desc}`}>
              {GENERAL_TRAITS[g.trait].icon} {GENERAL_TRAITS[g.trait].name}
            </Pill>
          )}
          {Math.abs(e) >= 0.04 && (
            <Pill kind={e > 0 ? 'good' : 'bad'} title={L('Válečná hybnost: vítězství posilují armádu, pomalu vyprchává.', 'War momentum: victories strengthen the army; it slowly fades.')}>
              {e > 0 ? '▲' : '▼'} {edgeLabel(e)}
            </Pill>
          )}
        </div>
      </div>
    );
  };
  return (
    <div className="rounded border border-slate-edge bg-coal/40 p-1.5">
      <div className="mb-1 flex items-start gap-2">
        {side('EMPIRE')}
        {side('ALLIANCE')}
      </div>
      <div className="space-y-1.5">
        {rows.map((r) => (
          <div key={r.label} title={r.tip}>
            <div className="text-center text-[10px] leading-tight text-ash tab:text-[11px]">
              <span aria-hidden>{r.icon}</span> {r.label}
            </div>
            <div className="grid grid-cols-[2.2rem_1fr_1fr_2.2rem] items-center gap-1">
              <span className="text-right font-mono text-[11px] text-parchment tab:text-xs">{r.fmt(r.e)}</span>
              <div className="flex h-3 justify-end overflow-hidden rounded-l-full bg-[#0f0905]">
                <div className="h-full rounded-l-full" style={{ width: `${Math.min(100, (r.e / r.max) * 100)}%`, background: CHART.EMPIRE }} />
              </div>
              <div className="h-3 overflow-hidden rounded-r-full bg-[#0f0905]">
                <div className="h-full rounded-r-full" style={{ width: `${Math.min(100, (r.a / r.max) * 100)}%`, background: CHART.ALLIANCE }} />
              </div>
              <span className="font-mono text-[11px] text-parchment tab:text-xs">{r.fmt(r.a)}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** What the marks on the map mean. */
function MapLegend() {
  return (
    <InfoTip label={L('legenda', 'legend')} className="relative">
      {L(
        'Barva provincie = kdo ji drží (červená Impérium, zelená Aliance). Erb uprostřed = co v ní je, korunka = hlavní město, číslo pod názvem = denní příjem. Červená čára se zoubky = fronta, zoubky míří na obránce, 💥 = místo bitvy. Žetony = armády a jejich síla na zítřejší střet v %. Čtverečky nahoře = kolik provincií strana drží. Tečkované čáry = zásobování z hlavních měst.',
        'Province colour = who holds it (red Empire, green Alliance). Emblem = what is there, crown = capital, number under the name = daily income. Red toothed line = the front, the teeth point at the defender, 💥 = where the battle is. Counters = armies and their strength in tomorrow\'s clash in %. Squares at the top = how many provinces a side holds. Dotted lines = supply from the capitals.',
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
