import { JournalButton } from './Journal';
import { RESOURCE_COLOR, SECTION, WORKSHOP_COLOR } from '../theme';
import { overviewLines } from '../engine/overview';
import { CHART } from '../art/charts';
import { useEffect, useState } from 'react';
import { CATALOG, RESOURCE_INFO, STAGE_INFO, WEATHER_INFO, lotName } from '../engine/catalog';
import { FACTION_INFO, NODES, currentStage } from '../engine/campaign';
import { netWorth } from '../engine/simulation';
import { dayChecklist, warTension } from '../engine/advisor';
import { RESOURCES, WORKSHOPS } from '../engine/types';
import { useGame, type ViewId } from '../store/gameStore';
import { Btn, DeadlinePill, Pill, cx, fmt, Panel } from './ui';
import { Coin, ItemIcon, ResourceIcon, WeatherIcon, WorkshopIcon } from '../art/icons';
import { ForceBars, Ring } from '../art/charts';

export function NavIcon({ id, className }: { id: ViewId | 'gear' | 'sound' | 'mute'; className?: string }) {
  const p = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg viewBox="0 0 24 24" className={cx('h-5 w-5 shrink-0', className)} aria-hidden>
      {id === 'map' && (
        <g {...p}>
          <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" />
          <path d="M9 4v14M15 6v14" />
          <circle cx="12" cy="11" r="1.6" fill="currentColor" />
        </g>
      )}
      {id === 'workshop' && (
        <g {...p}>
          <path d="M3 10h12l-1.5 3H7z" />
          <path d="M8 13h5l1.5 4h-8z" />
          <path d="M5 20h12" />
          <path d="M15 4l5 5M17.5 2.5l-4 4 3 3 4-4" />
        </g>
      )}
      {id === 'diplomacy' && (
        <g {...p}>
          <path d="M12 3v18M5 21h14" />
          <path d="M4 7h16" />
          <path d="M6 7l-3 7a3 3 0 006 0zM18 7l-3 7a3 3 0 006 0z" />
        </g>
      )}
      {id === 'management' && (
        <g {...p}>
          <path d="M5 3h11l3 3v15H5z" />
          <path d="M8 9h8M8 13h8M8 17h5" />
        </g>
      )}
      {id === 'gear' && (
        <g {...p}>
          <circle cx="12" cy="12" r="3" />
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" />
        </g>
      )}
      {(id === 'sound' || id === 'mute') && (
        <g {...p}>
          <path d="M4 9h4l5-4v14l-5-4H4z" />
          {id === 'sound' ? <path d="M16 9a4 4 0 010 6M18.5 6.5a7.5 7.5 0 010 11" /> : <path d="M16 9l5 6M21 9l-5 6" />}
        </g>
      )}
    </svg>
  );
}

export function TopBar() {
  const game = useGame((s) => s.game);
  const muted = useGame((s) => s.muted);
  const toggleMute = useGame((s) => s.toggleMute);
  const nextDay = useGame((s) => s.nextDay);
  const setShowSettings = useGame((s) => s.setShowSettings);
  const w = WEATHER_INFO[game.weather];
  const wf = WEATHER_INFO[game.weatherForecast];
  const nw = netWorth(game);
  const maxSusp = Math.max(game.factions.EMPIRE.suspicion, game.factions.ALLIANCE.suspicion);
  const setConfirmEnd = useGame((s) => s.setConfirmEnd);
  const requestEnd = () => {
    if (dayChecklist(game).length) setConfirmEnd(true);
    else nextDay();
  };
  return (
    <header className="flex h-10 shrink-0 items-center gap-1.5 border-b border-slate-edge bg-[#11141a] px-1.5 tab:h-12 tab:gap-3 tab:px-3">
      <div className="flex items-baseline gap-1 font-display">
        <span className="hidden text-sm tracking-wide text-brass desk:inline">Balance of Iron</span>
        <span className="rounded border border-brass/40 bg-brass/10 px-1.5 py-0.5 font-mono text-[11px] text-brass tab:text-xs" title="Den kampaně">
          Den {Math.min(game.day, game.maxDays)}/{game.maxDays}
        </span>
      </div>
      <div className="flex items-center gap-1 rounded-full bg-brass/15 px-1.5 py-0.5 font-mono text-xs font-semibold ring-1 ring-brass/40 tab:text-sm" title="Pokladna manufaktury">
        <Coin size={14} />
        <span key={Math.round(game.gold)} className={cx('inline-block animate-[coinPop_.35s_ease-out]', game.gold < 300 ? 'text-warn' : 'text-parchment')}>{fmt(game.gold)}</span>
        <span className="hidden text-ash tab:inline">zl.</span>
      </div>
      <div className="hidden items-center gap-1 font-mono text-[11px] text-ash desk:flex" title="Čisté jmění (zlato + dluhopisy + sklad + suroviny)">
        jmění <span className="text-parchment">{fmt(nw)}</span>
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden tab:gap-3">
        {RESOURCES.map((r) => (
          <span
            key={r}
            className="flex items-center gap-0.5 rounded-full px-1 py-px font-mono text-[10px] font-semibold tab:gap-1 tab:px-1.5 tab:text-xs"
            style={{ background: `${RESOURCE_COLOR[r]}1f`, color: game.materials[r] < 3 ? '#f0a33c' : RESOURCE_COLOR[r], boxShadow: `inset 0 0 0 1px ${RESOURCE_COLOR[r]}40` }}
            title={`${RESOURCE_INFO[r].name}: ${game.materials[r]} ks (cena ${game.prices[r]} zl.)`}
          >
            <ResourceIcon id={r} size={14} />
            <span>{game.materials[r]}</span>
          </span>
        ))}
      </div>
      <div className="hidden items-center gap-1 text-[11px] text-ash tab:flex" title={`${w.name} → zítra ${wf.name}`}>
        <WeatherIcon id={game.weather} size={18} />
        <span className="hidden desk:inline">{w.name}</span>
        <span className="opacity-60">→</span>
        <WeatherIcon id={game.weatherForecast} size={14} className="opacity-70" />
      </div>
      <TensionMeter />
      {maxSusp >= 60 && (
        <span className="hidden animate-pulse rounded border border-warn/60 px-1 text-[10px] text-warn tab:inline" title="Vysoké podezření">
          ⚠ {Math.round(maxSusp)}
        </span>
      )}
      <JournalButton />
      <button type="button" onClick={toggleMute} className="grid h-8 w-8 place-items-center rounded text-ash hover:text-parchment" title={muted ? 'Zapnout zvuk' : 'Ztlumit'} aria-label={muted ? 'Zapnout zvuk' : 'Ztlumit'}>
        <NavIcon id={muted ? 'mute' : 'sound'} />
      </button>
      <button type="button" onClick={() => setShowSettings(true)} className="grid h-8 w-8 place-items-center rounded text-ash hover:text-parchment" title="Nastavení a uložení" aria-label="Nastavení a uložení">
        <NavIcon id="gear" />
      </button>
      <span data-tut="end-day" className="inline-flex">
      <Btn variant="brass" onClick={requestEnd} disabled={!!game.ending} className="!min-h-[30px] whitespace-nowrap tab:!min-h-[34px]">
        <span className="hidden tab:inline">Ukončit den</span>
        <span className="tab:hidden">Den ▸</span>
      </Btn>
      </span>
    </header>
  );
}

/** Tug-of-war gauge: where the front leans and how close a capital is to falling. */
export function TensionMeter({ wide = false }: { wide?: boolean }) {
  const game = useGame((s) => s.game);
  const t = warTension(game);
  const pct = 50 + t.pressure * 50;
  const crit = t.level === 'CRITICAL' || t.level === 'HIGH';
  return (
    <div data-tut="tension" className={cx('flex shrink-0 items-center gap-1', wide ? 'w-full' : 'w-16 tab:w-28 desk:w-36')} title={t.text}>
      <span className="hidden text-[9px] font-bold tab:inline" style={{ color: FACTION_INFO.ALLIANCE.color }}>
        {FACTION_INFO.ALLIANCE.short.slice(0, 3)}
      </span>
      <div className={cx('relative h-2.5 flex-1 overflow-hidden rounded-full border', crit ? 'border-warn ring-1 ring-warn' : 'border-slate-edge')}>
        <div className="absolute inset-y-0 left-0 w-1/2" style={{ background: `${FACTION_INFO.ALLIANCE.color}33` }} />
        <div className="absolute inset-y-0 right-0 w-1/2" style={{ background: `${FACTION_INFO.EMPIRE.color}33` }} />
        <div
          className="absolute inset-y-0"
          style={{ left: `${Math.min(50, pct)}%`, width: `${Math.abs(pct - 50)}%`, background: pct >= 50 ? '#cf4f3c' : '#24a89a' }}
        />
        <div className="absolute inset-y-0 left-1/2 w-px bg-brass/70" />
        <div
          className="absolute top-1/2 h-3.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-sm bg-parchment shadow transition-[left] duration-700"
          style={{ left: `${pct}%` }}
        />
      </div>
      <span className="hidden text-[9px] font-bold tab:inline" style={{ color: FACTION_INFO.EMPIRE.color }}>
        {FACTION_INFO.EMPIRE.short.slice(0, 3)}
      </span>
    </div>
  );
}

const NAV: { id: ViewId; label: string; sub: string }[] = [
  { id: 'map', label: 'Mapa', sub: 'Fronta a operace' },
  { id: 'workshop', label: 'Manufaktura', sub: 'Výroba a sklad' },
  { id: 'diplomacy', label: 'Audienční síň', sub: 'Zakázky a zprávy' },
  { id: 'management', label: 'Správa', sub: 'Trh, lidé, kronika' },
];

export function Rail() {
  const view = useGame((s) => s.view);
  const setView = useGame((s) => s.setView);
  const game = useGame((s) => s.game);
  const briefingStep = useGame((s) => s.briefingStep);
  const idle = WORKSHOPS.filter((w) => game.workshops[w].queue.length === 0).length;
  const express = game.contracts.filter((c) => c.express).length;
  const offers = game.contracts.length;
  const unhappy = game.masters.filter((m) => m.loyalty < 35).length;
  const badge: Record<ViewId, { n: number; color: string } | null> = {
    map: game.operation.regroupDays === 0 ? { n: game.operation.stageIndex + 1, color: '#b84438' } : null,
    workshop: idle ? { n: idle, color: '#d97724' } : null,
    diplomacy: offers ? { n: offers, color: express ? '#d97724' : '#d4a359' } : null,
    management: unhappy ? { n: unhappy, color: '#b84438' } : null,
  };
  const highlight: Record<number, ViewId> = { 1: 'map', 2: 'workshop', 3: 'diplomacy', 4: 'management' };
  return (
    <nav className="flex w-14 shrink-0 flex-col gap-1 border-r border-slate-edge bg-[#11141a] p-1 tab:w-40 tab:p-2 desk:w-48">
      {NAV.map((n) => {
        const b = badge[n.id];
        const active = view === n.id;
        const sc = SECTION[n.id].color;
        return (
          <button
            type="button"
            key={n.id}
            data-tut={`nav-${n.id}`}
            aria-current={active ? 'page' : undefined}
            aria-label={n.label}
            onClick={() => setView(n.id)}
            className={cx(
              'relative flex min-h-[44px] items-center justify-center gap-2 rounded border px-1 text-left transition-colors tab:justify-start tab:px-2',
              active ? 'font-semibold' : 'border-transparent text-parchment/75 hover:bg-slate-raised hover:text-parchment',
              highlight[briefingStep] === n.id && 'ring-2 ring-brass animate-pulse',
            )}
            title={n.label}
            style={active ? { borderColor: `${sc}99`, background: `${sc}24`, color: sc, boxShadow: `inset 3px 0 0 ${sc}` } : undefined}
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded" style={{ color: sc, background: active ? `${sc}30` : `${sc}14` }}>
              <NavIcon id={n.id} />
            </span>
            <span className="hidden min-w-0 tab:block">
              <span className="block truncate text-[12px] leading-tight desk:text-[13px]">{n.label}</span>
              <span className="block truncate text-[10px] leading-tight text-ash">{n.sub}</span>
            </span>
            {b && (
              <span className="absolute right-0.5 top-0.5 grid h-4 min-w-[16px] place-items-center rounded-full px-1 font-mono text-[9px] font-bold text-coal tab:static tab:ml-auto" style={{ background: b.color }}>
                {b.n}
              </span>
            )}
          </button>
        );
      })}
      <div className="mt-auto hidden rounded border border-slate-edge p-2 text-[10px] leading-snug text-ash tab:block">
        <div className="font-display text-[11px] text-brass">Železný Brod</div>
        Manufaktura U Kovadliny
        <div className="mt-1">Fronta: {NODES[game.operation.nodeId].name}</div>
      </div>
    </nav>
  );
}

/** Desktop-only right column: production queue + latest frontline report. */
export function Dashboard() {
  const game = useGame((s) => s.game);
  const last = game.reports[game.reports.length - 1];
  const op = game.operation;
  return (
    <aside className="hidden w-72 shrink-0 flex-col gap-2 overflow-hidden border-l border-slate-edge bg-[#0f1216] p-2 desk:flex">
      <Panel icon="⚙️" title="Výrobní fronta" className="shrink-0">
        <ul className="space-y-1.5 text-xs">
          {WORKSHOPS.map((w) => {
            const q = game.workshops[w].queue;
            const o = q[0];
            return (
              <li key={w} className="flex items-center gap-2 rounded py-0.5 pl-1.5 pr-1" style={{ boxShadow: `inset 3px 0 0 ${WORKSHOP_COLOR[w]}`, background: `${WORKSHOP_COLOR[w]}0d` }}>
                <WorkshopIcon id={w} size={20} className={o ? '' : 'opacity-40 grayscale'} />
                {o ? (
                  <>
                    <Ring value={o.daysTotal - o.daysRemaining} max={o.daysTotal} size={26} color={o.sabotage !== 'NONE' ? '#d97724' : WORKSHOP_COLOR[w]}>
                      <ItemIcon id={o.itemId} size={14} />
                    </Ring>
                    <span className="min-w-0 flex-1 truncate">
                      {lotName(o.itemId, o.quality)} ×{o.qty}
                      {o.sabotage !== 'NONE' && <span className="text-warn"> ⚠</span>}
                    </span>
                  </>
                ) : (
                  <span className="flex-1">
                    <Pill kind="warn">💤 nečinná</Pill>
                  </span>
                )}
                {o && (
                  <Pill kind={o.daysRemaining <= 1 ? 'good' : 'info'}>
                    ⧗ {o.daysRemaining}d{q.length > 1 ? ` +${q.length - 1}` : ''}
                  </Pill>
                )}
              </li>
            );
          })}
        </ul>
      </Panel>
      <Panel icon="⚡" title="Expresní poptávky" className="shrink-0">
        {game.contracts.filter((c) => c.express).length === 0 ? (
          <p className="text-[11px] italic text-ash">Fronta zatím nic nežádá.</p>
        ) : (
          <ul className="space-y-1 text-[11px]">
            {game.contracts
              .filter((c) => c.express)
              .map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-1.5 rounded py-0.5 pl-1.5 pr-1" style={{ boxShadow: `inset 3px 0 0 ${CHART[c.faction]}`, background: `${CHART[c.faction]}12` }} title={FACTION_INFO[c.faction].name}>
                  <ItemIcon id={c.itemId} size={18} />
                  <span className="flex-1 truncate">
                    {c.qty - c.delivered}× {CATALOG[c.itemId].short} <span style={{ color: CHART[c.faction] }}>· {FACTION_INFO[c.faction].short}</span>
                  </span>
                  <span className="flex items-center gap-0.5 font-mono text-brass">
                    <Coin size={10} />
                    {c.pricePerUnit}
                  </span>
                  <DeadlinePill days={c.deadlineDay - game.day} />
                </li>
              ))}
          </ul>
        )}
      </Panel>
      <DeskTodo />
      <Panel icon="📯" title="Poslední hlášení" className="min-h-0 flex-1" bodyClass="min-h-0 overflow-y-auto p-2">
        <p className="mb-1 text-[11px] text-ash">
          {NODES[op.nodeId].name} · {op.regroupDays > 0 ? 'přeskupení' : STAGE_INFO[currentStage(op)].name}
        </p>
        {last?.forces && (
          <div className="mb-2">
            <ForceBars report={last} compact />
          </div>
        )}
        {last ? (
          <ul className="space-y-1 text-[11px] leading-snug">
            {last.lines.slice(0, 7).map((l, i) => (
              <li key={i} className={cx(l.tone === 'sabotage' ? 'text-warn' : l.tone === 'bad' ? 'text-[#d48a80]' : l.tone === 'good' ? 'text-[#8fd0b4]' : 'text-parchment/85')}>
                {l.text}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[11px] italic text-ash">Fronta mlčí. Armády se řadí k útoku.</p>
        )}
      </Panel>
    </aside>
  );
}

export function OrientationGuard() {
  const [portrait, setPortrait] = useState(false);
  useEffect(() => {
    const check = () => setPortrait(window.innerHeight > window.innerWidth);
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);
  if (!portrait) return null;
  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-6 bg-coal p-8 text-center">
      <svg viewBox="0 0 120 120" className="h-32 w-32" aria-hidden>
        <g className="origin-center animate-[rotateDevice_2.4s_ease-in-out_infinite]" style={{ transformOrigin: '60px 60px' }}>
          <rect x="38" y="18" width="44" height="84" rx="7" fill="none" stroke="#d4a359" strokeWidth="3" />
          <rect x="44" y="28" width="32" height="60" rx="2" fill="#161920" stroke="#2a2f3a" />
          <circle cx="60" cy="95" r="2.5" fill="#d4a359" />
          <path d="M50 58h20M55 50h10M53 66h14" stroke="#7a8190" strokeWidth="2.5" />
        </g>
        <path d="M100 40a44 44 0 01-8 52" fill="none" stroke="#388265" strokeWidth="2.5" strokeDasharray="4 4" />
        <path d="M88 88l4 5 5-4" fill="none" stroke="#388265" strokeWidth="2.5" />
      </svg>
      <p className="max-w-xs font-display text-lg text-brass">Otočte zařízení na šířku pro vstup do manufaktury</p>
      <p className="text-xs text-ash">Balance of Iron je navržena jako taktický pracovní stůl na šířku.</p>
    </div>
  );
}

/** Always-visible short version of the journal's "Na stole" on wide screens. */
function DeskTodo() {
  const game = useGame((s) => s.game);
  const open = useGame((s) => s.setShowJournal);
  const { todo } = overviewLines(game);
  const plan = (game.notes ?? []).filter((n) => !n.done);
  const tone = { danger: '#e5584a', warn: '#f0a33c', good: '#4cc38a', info: '#5aa9e6' } as const;
  return (
    <Panel
      icon="📖"
      title="Na stole"
      accent="#f2c14e"
      className="shrink-0"
      right={
        <button type="button" className="text-[10px] text-ash hover:text-parchment" onClick={() => open(true)}>
          zápisník ›
        </button>
      }
    >
      {todo.length === 0 && plan.length === 0 ? (
        <p className="text-[11px] italic text-[#8fd8b2]">✓ Nic nehoří. Den můžete ukončit.</p>
      ) : (
        <ul className="space-y-1 text-[11px] leading-snug">
          {todo.slice(0, 4).map((l, i) => (
            <li key={i} className="flex gap-1.5 rounded px-1.5 py-0.5" style={{ boxShadow: `inset 3px 0 0 ${tone[l.tone ?? 'info']}`, background: `${tone[l.tone ?? 'info']}12` }}>
              <span>{l.icon}</span>
              <span className="line-clamp-2">{l.text}</span>
            </li>
          ))}
          {plan.slice(0, 3).map((n) => (
            <li key={`n${n.id}`} className="flex gap-1.5 px-1.5 text-parchment/80">
              <span>☐</span>
              <span className="truncate">{n.text}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
