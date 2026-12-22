import { DayPreview } from './Legacy';
import { JournalButton } from './Journal';
import { SKILLS, pathOpen, pointCost, pointsLeft, skillCost, skillState, slots } from '../engine/skills';
import { RESOURCE_COLOR, SECTION, WORKSHOP_COLOR } from '../theme';
import { overviewLines } from '../engine/overview';
import { CHART } from '../art/charts';
import { useEffect, useState } from 'react';
import { CATALOG, RESOURCE_INFO, STAGE_INFO, lotName } from '../engine/catalog';
import { FACTION_INFO, nodes, currentStage } from '../engine/campaign';
import { netWorth } from '../engine/simulation';
import { workshopOpen } from '../engine/tech';
import { PrivilegeCard } from './PrivilegeCard';
import { dayChecklist, warTension } from '../engine/advisor';
import { RESOURCES, WORKSHOPS } from '../engine/types';
import { useGame, type ViewId } from '../store/gameStore';
import { Btn, DeadlinePill, Pill, cx, fmt, Panel } from './ui';
import { Coin, ItemIcon, ResourceIcon, WorkshopIcon } from '../art/icons';
import { ForceBars, Ring } from '../art/charts';
import { townOpen, townQty, townState } from '../engine/town';
import { DAY_MODS, dayMod, goalProgress } from '../engine/daily';
import { L, GOLD, dayN, plural } from '../i18n';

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
      {id === 'skills' && (
        <g {...p}>
          <path d="M12 21v-7M12 14l-5-4M12 14l5-4M7 10V6M17 10V6M12 14V8" />
          <circle cx="7" cy="5" r="1.8" fill="currentColor" />
          <circle cx="17" cy="5" r="1.8" fill="currentColor" />
          <circle cx="12" cy="7" r="1.8" fill="currentColor" />
          <path d="M8 21h8" />
        </g>
      )}
      {id === 'management' && (
        <g {...p}>
          <path d="M5 3h11l3 3v15H5z" />
          <path d="M8 9h8M8 13h8M8 17h5" />
        </g>
      )}
      {id === 'town' && (
        <g {...p}>
          <path d="M3 21h18" />
          <path d="M5 21V11l4-3 4 3v10" />
          <path d="M13 21V8l3-4 3 4v13" />
          <path d="M8 14h2M8 17h2M15 11h2M15 15h2" />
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
  const nw = netWorth(game);
  const maxSusp = Math.max(game.factions.EMPIRE.suspicion, game.factions.ALLIANCE.suspicion);
  const setConfirmEnd = useGame((s) => s.setConfirmEnd);
  const setView = useGame((s) => s.setView);
  const [resOpen, setResOpen] = useState(false);
  const setDayReport = useGame((s) => s.setDayReport);
  const setBriefingStep = useGame((s) => s.setBriefingStep);
  const requestEnd = () => {
    // The button sits above popover backdrops, so close any popover it would otherwise hide behind.
    setResOpen(false);
    if (game.pendingEventId) {
      // The event modal waits behind the morning report or the briefing: bring it forward.
      setDayReport(false);
      setBriefingStep(-1);
      return;
    }
    if (dayChecklist(game).length) setConfirmEnd(true);
    else nextDay();
  };
  return (
    <header className="topbar relative flex h-10 shrink-0 items-center gap-1.5 px-1.5 tab:h-14 tab:gap-3 tab:px-3">
      <div className="flex items-baseline gap-1 font-display">
        <span className="hidden text-sm tracking-wide text-brass desk:inline">Balance of Iron</span>
        <span className="flex items-baseline gap-1 rounded-md border border-[#b8863a] bg-gradient-to-b from-[#3a2614] to-[#1a1009] px-1.5 py-0.5 text-brass shadow-[inset_0_1px_0_#ffe2a033,0_2px_4px_-1px_#000] tab:px-2.5" title={L("Den kampaně", "Campaign day")}>
          <span className="hidden font-sans text-[10px] uppercase tracking-widest text-ash tab:inline">{L('Den', 'Day')}</span>
          <span className="font-display text-[15px] font-bold leading-none tab:text-[22px]" style={{ textShadow: '0 0 10px #e8b04a88' }}>{Math.min(game.day, game.maxDays)}</span>
          <span className="font-mono text-[10px] text-ash tab:text-xs">/{game.maxDays}</span>
          {game.endless && <span className="font-sans text-[11px] font-bold leading-none text-[#ffcc4d] tab:text-sm" title={L('Nekonečná válka', 'Endless war')}>∞</span>}
        </span>
        {(() => {
          const m = DAY_MODS[dayMod(game)];
          const left = game.daily && game.daily.day === game.day ? game.daily.goals.filter((g) => !g.done && goalProgress(game, g) < g.target).length : 0;
          return (
            <button
              type="button"
              onClick={() => setView('map')}
              className="flex items-center gap-1 rounded-full px-1.5 py-0.5 font-sans text-[11px] font-semibold"
              style={{ background: `${m.color}2a`, color: m.color, boxShadow: `inset 0 0 0 1px ${m.color}77` }}
              title={`${m.name}: ${m.text}`}
            >
              <span aria-hidden>{m.icon}</span>
              <span className="hidden desk:inline">{m.name}</span>
              {left > 0 && <span className="rounded-full bg-[#ffcc4d] px-1 font-mono text-[10px] text-coal" title={L('Nesplněné úkoly dne', 'Unfinished daily goals')}>{left}</span>}
            </button>
          );
        })()}
      </div>
      <div className="flex items-center gap-1 rounded-full border border-[#b8863a] bg-gradient-to-b from-[#4a3119] to-[#1f140a] px-2 py-0.5 font-mono text-xs font-bold shadow-[inset_0_1px_0_#ffe2a044,0_0_12px_-2px_#e8b04a66] tab:px-3 tab:py-1 tab:text-[17px]" title={L("Pokladna manufaktury", "Manufactory treasury")}>
        <Coin size={18} />
        <span key={Math.round(game.gold)} className={cx('inline-block animate-[coinPop_.35s_ease-out]', game.gold < 300 ? 'text-warn' : 'text-parchment')}>{fmt(game.gold)}</span>
        <span className="hidden text-ash tab:inline">{GOLD}</span>
      </div>
      <div className="hidden items-center gap-1 font-mono text-[11px] text-ash desk:flex" title={L("Čisté jmění (zlato + dluhopisy + sklad + suroviny)", "Net worth (gold + bonds + stock + materials)")}>
        {L('jmění', 'worth')} <span className="text-parchment">{fmt(nw)}</span>
      </div>
      <button
        type="button"
        onClick={() => setResOpen(!resOpen)}
        aria-expanded={resOpen}
        aria-label={L('Suroviny: sklad a ceny', 'Materials: stock and prices')}
        className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden rounded-full py-0.5 hover:bg-slate-raised/60 tab:gap-2"
        title={L("Suroviny: klepněte pro názvy a ceny", "Materials: tap for names and prices")}
      >
        {RESOURCES.map((r) => (
          <span
            key={r}
            className="flex items-center gap-0.5 rounded-full py-px pl-0.5 pr-1.5 font-mono text-[11px] font-semibold tab:gap-1 tab:text-xs"
            style={{ background: `${RESOURCE_COLOR[r]}2a`, color: game.materials[r] < 3 ? '#ffae3d' : RESOURCE_COLOR[r], boxShadow: `inset 0 0 0 1px ${RESOURCE_COLOR[r]}66` }}
          >
            <span className="grid place-items-center rounded-full" style={{ background: '#120b06aa' }}>
              <ResourceIcon id={r} size={18} className="tab:h-5 tab:w-5" />
            </span>
            <span className="hidden font-sans text-[10px] font-normal opacity-80 desk:inline">{RESOURCE_INFO[r].name}</span>
            <span>{game.materials[r]}</span>
          </span>
        ))}
        <span className="text-[10px] text-ash" aria-hidden>
          {resOpen ? '▴' : '▾'}
        </span>
      </button>
      {resOpen && <ResourcePopover onClose={() => setResOpen(false)} />}
      <TensionMeter />
      {maxSusp >= 60 && (
        <span className="hidden animate-pulse rounded border border-warn/60 px-1 text-[10px] text-warn tab:inline" title={L("Vysoké podezření", "High suspicion")}>
          ⚠ {Math.round(maxSusp)}
        </span>
      )}
      <JournalButton />
      <button type="button" onClick={toggleMute} className="grid h-8 w-8 place-items-center rounded text-ash hover:text-parchment" title={muted ? L('Zapnout zvuk', "Unmute") : L('Ztlumit', "Mute")} aria-label={muted ? L('Zapnout zvuk', "Unmute") : L('Ztlumit', "Mute")}>
        <NavIcon id={muted ? 'mute' : 'sound'} />
      </button>
      <button type="button" onClick={() => setShowSettings(true)} className="grid h-8 w-8 place-items-center rounded text-ash hover:text-parchment" title={L("Nastavení a uložení", "Settings and saving")} aria-label={L("Nastavení a uložení", "Settings and saving")}>
        <NavIcon id="gear" />
      </button>
      <span data-tut="end-day" className="group relative z-[35] inline-flex">
      <button
        type="button"
        onClick={requestEnd}
        disabled={!!game.ending}
        className="seal-btn flex min-h-[30px] items-center gap-1.5 whitespace-nowrap rounded-full px-3 font-display text-[13px] font-bold transition active:translate-y-px disabled:opacity-50 tab:min-h-[40px] tab:px-5 tab:text-[16px]"
      >
        <span className="hidden tab:inline">{L('Ukončit den', "End day")}</span>
        <span className="tab:hidden">{L('Den', "Day")}</span>
        <span aria-hidden className="text-[11px] tab:text-sm">▶</span>
      </button>
      {!game.ending && (
        <div data-end-preview className="pointer-events-none absolute right-0 top-full z-40 mt-1.5 hidden w-80 rounded-lg border border-slate-edge bg-[#24180d] p-2 shadow-2xl shadow-black [@media(hover:hover)]:group-hover:block">
          <div className="mb-1 text-[10px] uppercase tracking-widest text-ash">{L('Co přinese noc', 'What the night brings')}</div>
          <DayPreview game={game} compact />
        </div>
      )}
      </span>
    </header>
  );
}

/** Tug-of-war gauge: where the front leans and how close a capital is to falling. */
/** Drop-down under the top bar: every material with its name, stock and today's price. */
function ResourcePopover({ onClose }: { onClose: () => void }) {
  const game = useGame((s) => s.game);
  const setView = useGame((s) => s.setView);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <>
      <div className="fixed inset-0 z-30" onClick={onClose} aria-hidden />
      <div role="dialog" aria-label={L("Suroviny", "Materials")} className="absolute left-1/2 top-full z-40 mt-1 w-[min(420px,calc(var(--app-w,100vw)*0.96))] -translate-x-1/2 rounded-lg border border-slate-edge bg-[#24180d] p-2 shadow-2xl shadow-black">
        <div className="mb-1 flex items-center text-[10px] uppercase tracking-wide text-ash">
          <span className="flex-1">{L('Surovina', "Material")}</span>
          <span className="w-16 text-right">{L('sklad', "stock")}</span>
          <span className="w-20 text-right">{L('cena / ks', "price / pc")}</span>
        </div>
        <ul className="space-y-1">
          {RESOURCES.map((r) => {
            const info = RESOURCE_INFO[r];
            const hist = game.priceHistory[r];
            const prev = hist[hist.length - 2] ?? info.basePrice;
            const ch = game.prices[r] - prev;
            const vs = game.prices[r] / info.basePrice;
            return (
              <li key={r} className="flex items-center gap-2 rounded px-1 py-1" style={{ background: `${RESOURCE_COLOR[r]}14`, boxShadow: `inset 3px 0 0 ${RESOURCE_COLOR[r]}` }}>
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded" style={{ background: `${RESOURCE_COLOR[r]}26` }}>
                  <ResourceIcon id={r} size={30} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold" style={{ color: RESOURCE_COLOR[r] }}>
                    {info.name}
                  </span>
                  <span className="block truncate text-[10px] text-ash">{info.flavor}</span>
                </span>
                <span className={cx('w-16 text-right font-mono text-sm font-semibold', game.materials[r] < 3 ? 'text-warn' : 'text-parchment')}>{game.materials[r]} {L('ks', 'pcs')}</span>
                <span className="w-20 text-right">
                  <span className="flex items-center justify-end gap-0.5 font-mono text-sm font-semibold text-parchment">
                    <Coin size={12} />
                    {game.prices[r]}
                  </span>
                  <span className="block font-mono text-[10px]" style={{ color: ch > 0 ? '#ff5f4f' : ch < 0 ? '#3fd68f' : '#d2be96' }}>
                    {ch > 0 ? '▲' : ch < 0 ? '▼' : '•'} {Math.abs(ch)} · {vs > 1.3 ? L('drahé', "dear") : vs < 0.9 ? L('levné', "cheap") : L('běžná', "normal")}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
        <Btn
          small
          variant="alliance"
          className="mt-1.5 w-full"
          onClick={() => {
            setView('management');
            onClose();
          }}
        >
          {L('⚖ Otevřít trh (nákup a nádeník)', '⚖ Open the market (buying and labourer)')}
        </Btn>
      </div>
    </>
  );
}

/** War balance: Impérium always on the left, Aliance on the right (as on the map).
 *  The marker is the "front": the leading side pushes it into the other half. */
export function TensionMeter({ wide = false }: { wide?: boolean }) {
  const game = useGame((s) => s.game);
  const [open, setOpen] = useState(false);
  const t = warTension(game);
  const emp = Math.round(50 + t.pressure * 50);
  const crit = t.level === 'CRITICAL' || t.level === 'HIGH';
  return (
    <div className={cx('relative shrink-0', wide ? 'w-full' : 'w-24 tab:w-40 desk:w-48')}>
      <button
        type="button"
        data-tut="tension"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={L(`Rovnováha války: Impérium ${emp} %, Aliance ${100 - emp} %. Klepnutím graf vývoje.`, `War balance: Empire ${emp} %, Alliance ${100 - emp} %. Tap for the trend chart.`)}
        className="flex w-full items-center gap-1 rounded px-0.5 py-0.5 hover:bg-slate-raised/60"
        title={L(`${t.text} Klepnutím zobrazíte graf vývoje.`, `${t.text} Tap to show the trend chart.`)}
      >
        <span className="font-mono text-[10px] font-bold tab:text-[10px]" style={{ color: CHART.EMPIRE }}>
          <span className="hidden tab:inline">{L('Imp', 'Emp')} </span>
          {emp}%
        </span>
        <div className={cx('relative h-2.5 flex-1 overflow-hidden rounded-full border', crit ? 'border-warn ring-1 ring-warn' : 'border-slate-edge')}>
          <div className="absolute inset-y-0 left-0 transition-[width] duration-700" style={{ width: `${emp}%`, background: `${CHART.EMPIRE}cc` }} />
          <div className="absolute inset-y-0 right-0 transition-[width] duration-700" style={{ width: `${100 - emp}%`, background: `${CHART.ALLIANCE}cc` }} />
          <div className="absolute inset-y-0 left-1/2 w-px bg-coal/80" />
          <div className="absolute top-1/2 h-3.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-sm bg-parchment shadow transition-[left] duration-700" style={{ left: `${emp}%` }} />
        </div>
        <span className="font-mono text-[10px] font-bold tab:text-[10px]" style={{ color: CHART.ALLIANCE }}>
          {100 - emp}%<span className="hidden tab:inline"> {L('Ali', 'All')}</span>
        </span>
      </button>
      {open && <BalancePopover onClose={() => setOpen(false)} />}
    </div>
  );
}

/** Day-by-day chart of the war balance (share of the upper hand, Impérium above, Aliance below). */
function BalancePopover({ onClose }: { onClose: () => void }) {
  const game = useGame((s) => s.game);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  const t = warTension(game);
  const log = [...(game.balanceLog ?? []).filter((p) => p.day < game.day), { day: game.day, v: t.pressure }];
  const W = 360;
  const H = 130;
  const P = { l: 30, r: 8, t: 10, b: 18 };
  const d0 = log[0].day;
  const d1 = Math.max(d0 + 1, log[log.length - 1].day);
  const x = (d: number) => P.l + ((d - d0) / (d1 - d0)) * (W - P.l - P.r);
  const y = (v: number) => P.t + ((1 - v) / 2) * (H - P.t - P.b);
  const pts = log.map((p) => `${x(p.day).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const mid = y(0);
  const area = `${x(log[0].day)},${mid} ${pts} ${x(log[log.length - 1].day)},${mid}`;
  const emp = Math.round(50 + t.pressure * 50);
  const owned = (f: 'EMPIRE' | 'ALLIANCE') => game.nodeOwner.filter((o) => o === f).length;
  const ticks = Array.from(new Set([d0, Math.round((d0 + d1) / 2), d1]));
  return (
    <>
      <div className="fixed inset-0 z-30" onClick={onClose} aria-hidden />
      <div role="dialog" aria-label={L("Vývoj rovnováhy války", "War balance trend")} className="safe-m fixed right-2 top-12 z-40 w-[min(400px,calc(var(--app-w,100vw)*0.96))] rounded-lg border border-slate-edge bg-[#24180d] p-2 shadow-2xl shadow-black">
        <div className="mb-1 flex items-center gap-2">
          <span className="font-display text-xs uppercase tracking-[0.15em] text-brass">{L('⚖ Rovnováha války', "⚖ War balance")}</span>
          <button type="button" className="ml-auto px-1 text-ash hover:text-parchment" onClick={onClose} aria-label={L("Zavřít", "Close")}>
            ✕
          </button>
        </div>
        <div className="mb-1 flex items-center gap-2 text-xs">
          <span className="font-mono font-bold" style={{ color: CHART.EMPIRE }}>
            {L('Impérium', 'Empire')} {emp} %
          </span>
          <div className="relative h-3 flex-1 overflow-hidden rounded-full">
            <div className="absolute inset-y-0 left-0" style={{ width: `${emp}%`, background: CHART.EMPIRE }} />
            <div className="absolute inset-y-0 right-0" style={{ width: `${100 - emp}%`, background: CHART.ALLIANCE }} />
            <div className="absolute inset-y-0 left-1/2 w-px bg-coal" />
          </div>
          <span className="font-mono font-bold" style={{ color: CHART.ALLIANCE }}>
            {100 - emp} % {L('Aliance', 'Alliance')}
          </span>
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={L("Graf vývoje rovnováhy po dnech", "Chart of the war balance by day")}>
          <defs>
            <clipPath id="bal-top">
              <rect x="0" y="0" width={W} height={mid} />
            </clipPath>
            <clipPath id="bal-bot">
              <rect x="0" y={mid} width={W} height={H - mid} />
            </clipPath>
          </defs>
          <rect x={P.l} y={P.t} width={W - P.l - P.r} height={mid - P.t} fill={`${CHART.EMPIRE}12`} />
          <rect x={P.l} y={mid} width={W - P.l - P.r} height={H - P.b - mid} fill={`${CHART.ALLIANCE}12`} />
          <text x={P.l + 4} y={P.t + 10} fontSize="9" fill={CHART.EMPIRE}>
            {L('Impérium vede ▲', 'Empire leads ▲')}
          </text>
          <text x={P.l + 4} y={H - P.b - 4} fontSize="9" fill={CHART.ALLIANCE}>
            {L('Aliance vede ▼', 'Alliance leads ▼')}
          </text>
          {[1, 0.5, 0, -0.5, -1].map((v) => (
            <g key={v}>
              <line x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} stroke={v === 0 ? '#e8b04a' : '#6b4e2c'} strokeWidth={v === 0 ? 1 : 0.6} strokeDasharray={v === 0 ? '3 3' : undefined} />
              <text x={P.l - 4} y={y(v) + 3} fontSize="8" fill="#d2be96" textAnchor="end">
                {Math.round(50 + v * 50)}%
              </text>
            </g>
          ))}
          <polygon points={area} fill={CHART.EMPIRE} opacity="0.35" clipPath="url(#bal-top)" />
          <polygon points={area} fill={CHART.ALLIANCE} opacity="0.35" clipPath="url(#bal-bot)" />
          <polyline points={pts} fill="none" stroke="#f2e8cf" strokeWidth="1.6" strokeLinejoin="round" />
          {log.length > 0 && <circle cx={x(log[log.length - 1].day)} cy={y(log[log.length - 1].v)} r="3" fill="#f2e8cf" />}
          {ticks.map((d) => (
            <text key={d} x={x(d)} y={H - 4} fontSize="8" fill="#d2be96" textAnchor="middle">
              {dayN(d)}
            </text>
          ))}
        </svg>
        {log.length < 3 && <p className="text-[10px] italic text-ash">{L('Graf se plní každým dnem války.', "The chart fills up with every day of war.")}</p>}
        <div className="mt-1 flex justify-between text-[10px]">
          <span style={{ color: CHART.EMPIRE }}>■ {L('území Impéria', 'Empire territory')}: {owned('EMPIRE')}</span>
          <span style={{ color: CHART.ALLIANCE }}>{L('území Aliance', 'Alliance territory')}: {owned('ALLIANCE')} ■</span>
        </div>
        <p className="mt-1 text-[11px] text-parchment/90">{t.text}</p>
        <div className="mt-1">
          <PrivilegeCard game={game} />
        </div>
        <p className="mt-0.5 text-[10px] text-ash">{L('Procenta ukazují, kdo má navrch: kombinace polohy fronty a síly armád (vojsko, morálka, hybnost). 50 : 50 je dokonalá rovnováha.', 'The percentages show who has the upper hand: a mix of the front position and army strength (troops, morale, momentum). 50 : 50 is perfect balance.')}</p>
      </div>
    </>
  );
}

const NAV: { id: ViewId; label: string; sub: string }[] = [
  { id: 'map', label: L('Mapa', "Map"), sub: L('Fronta a operace', 'Front and operations') },
  { id: 'workshop', label: L('Manufaktura', "Manufactory"), sub: L('Výroba a sklad', "Production and stock") },
  { id: 'diplomacy', label: L('Audienční síň', "Audience Hall"), sub: L('Zakázky a zprávy', "Orders and reports") },
  { id: 'management', label: L('Správa', "Management"), sub: L('Suroviny, stráž, kronika', "Materials, guards, chronicle") },
  { id: 'town', label: L('Město', 'Town'), sub: L('Městský trh, vlastní zdroje', 'Town market, own sites') },
  { id: 'skills', label: L('Dovednosti', 'Skills'), sub: L('Váš styl hry', 'Your play style') },
];

export function Rail() {
  const view = useGame((s) => s.view);
  const setView = useGame((s) => s.setView);
  const game = useGame((s) => s.game);
  const briefingStep = useGame((s) => s.briefingStep);
  const idle = WORKSHOPS.filter((w) => workshopOpen(game, w) && game.workshops[w].queue.length === 0).length;
  const express = game.contracts.filter((c) => c.express).length;
  const offers = game.contracts.filter((c) => !c.accepted && !c.express).length;
  const signed = game.contracts.filter((c) => c.accepted && !c.express).length;
  const unhappy = game.masters.filter((m) => m.loyalty < 35).length;
  const sk = game.skills;
  const canLearn = !!sk && sk.training.length < slots(game) && SKILLS.some((x) => skillState(game, x.id) === 'available' && pointsLeft(game) >= pointCost(x.id) && game.gold >= skillCost(game, x.id) + 150);
  const fight = game.operation.regroupDays === 0;
  const sellable = townOpen(game) && pathOpen(game, 'MERCHANT') ? Math.min(Math.floor(townState(game).demand), game.stock.reduce((a, l) => a + townQty(game, l), 0)) : 0;
  // Every badge says why it is there: the reason replaces the subtitle and is the tooltip.
  const badge: Record<ViewId, { n: number | string; color: string; why: string } | null> = {
    map: fight ? { n: '!', color: '#ee5f4c', why: L(`Dnes bitva: ${STAGE_INFO[currentStage(game.operation)].name}`, `Battle today: ${STAGE_INFO[currentStage(game.operation)].name}`) } : null,
    workshop: idle ? { n: idle, color: '#f08a24', why: `${idle} ${plural(idle, ['dílna nic nedělá', 'dílny nic nedělají', 'dílen nic nedělá'], ['workshop is idle', 'workshops are idle'])}` } : null,
    diplomacy:
      offers + express
        ? {
            n: offers + express,
            color: express ? '#f08a24' : '#e8b04a',
            why: `${offers ? `${offers} ${plural(offers, ['nová nabídka', 'nové nabídky', 'nových nabídek'], ['new offer', 'new offers'])}` : ''}${offers && express ? ' · ' : ''}${express ? `${express} ${L('expres', 'express')}` : ''}${signed ? ` · ${signed} ${L('podeps.', 'signed')}` : ''}`,
          }
        : null,
    town: sellable ? { n: sellable, color: '#2fd4bf', why: L(`${sellable} ks koupí město`, `town buys ${sellable} pcs`) } : null,
    skills: sk && !sk.focus.length ? { n: '★', color: '#f27ad0', why: L('Vyberte si zaměření', 'Pick your focus') } : canLearn ? { n: '+', color: '#f27ad0', why: sk!.training.length ? L('Volné učební místo', 'A learning slot is free') : L('Nic se neučíte', 'Learning nothing') } : null,
    management: unhappy ? { n: unhappy, color: '#ee5f4c', why: `${unhappy} ${plural(unhappy, ['mistr je nespokojený', 'mistři jsou nespokojení', 'mistrů je nespokojených'], ['master is unhappy', 'masters are unhappy'])}` } : null,
  };
  const highlight: Record<number, ViewId> = { 1: 'map', 2: 'workshop', 3: 'diplomacy', 4: 'management' };
  return (
    <nav className="rail z-[4] flex w-14 shrink-0 flex-col gap-1 p-1 tab:w-40 tab:gap-1.5 tab:p-2 desk:w-48">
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
              'relative flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-lg border px-1 text-left transition-all tab:max-h-[124px] tab:flex-col tab:justify-center tab:gap-1.5 tab:px-2 tab:text-center',
              active ? 'font-semibold' : 'border-transparent text-parchment/95 hover:bg-[#ffffff0a] hover:text-parchment',
              highlight[briefingStep] === n.id && 'ring-2 ring-brass animate-pulse',
            )}
            title={b ? `${n.label}: ${b.why}` : n.label}
            style={{
              ['--sc' as string]: sc,
              ...(active ? { borderColor: `${sc}aa`, background: `linear-gradient(90deg, ${sc}3a, ${sc}10 70%, transparent)`, color: '#fff6dd', boxShadow: `inset 4px 0 0 ${sc}, 0 0 16px -6px ${sc}` } : {}),
            }}
          >
            <span className={cx('medal grid h-8 w-8 shrink-0 place-items-center tab:h-12 tab:w-12', active && 'medal-on')} style={{ color: active ? '#1c1006' : sc }}>
              <NavIcon id={n.id} />
            </span>
            <span className="hidden min-w-0 max-w-full tab:block">
              <span className="block truncate text-[13px] leading-tight desk:text-[14px]">{n.label}</span>
              <span className="block truncate text-[10px] leading-tight" style={{ color: b ? b.color : '#d2be96' }}>
                {b ? b.why : n.sub}
              </span>
            </span>
            {b && (
              <span className="absolute right-0.5 top-0.5 grid h-4 min-w-[16px] place-items-center rounded-full px-1 font-mono text-[10px] font-bold text-coal tab:right-1.5 tab:top-1.5 tab:h-5 tab:min-w-[20px] tab:text-[11px]" style={{ background: b.color }}>
                {b.n}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}

/** Desktop-only right column: production queue + latest frontline report. */
export function Dashboard() {
  const game = useGame((s) => s.game);
  const last = game.reports[game.reports.length - 1];
  const op = game.operation;
  return (
    <aside className="hidden w-72 shrink-0 flex-col gap-2 overflow-hidden wood border-l border-[#6b4e2c] p-2 desk:flex">
      <Panel icon="⚙️" title={L("Výrobní fronta", "Production queue")} className="shrink-0">
        <ul className="space-y-1.5 text-xs">
          {WORKSHOPS.map((w) => {
            const q = game.workshops[w].queue;
            const o = q[0];
            return (
              <li key={w} className="flex items-center gap-2 rounded py-0.5 pl-1.5 pr-1" style={{ boxShadow: `inset 3px 0 0 ${WORKSHOP_COLOR[w]}`, background: `${WORKSHOP_COLOR[w]}0d` }}>
                <WorkshopIcon id={w} size={20} className={o ? '' : 'opacity-40 grayscale'} />
                {o ? (
                  <>
                    <Ring value={o.daysTotal - o.daysRemaining} max={o.daysTotal} size={26} color={o.sabotage !== 'NONE' ? '#f08a24' : WORKSHOP_COLOR[w]}>
                      <ItemIcon id={o.itemId} size={14} />
                    </Ring>
                    <span className="min-w-0 flex-1 truncate">
                      {lotName(o.itemId, o.quality)} ×{o.qty}
                      {o.sabotage !== 'NONE' && <span className="text-warn"> ⚠</span>}
                    </span>
                  </>
                ) : (
                  <span className="flex-1">
                    <Pill kind="warn">{L('💤 nečinná', "💤 idle")}</Pill>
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
      <Panel icon="⚡" title={L("Expresní poptávky", "Express requests")} className="shrink-0">
        {game.contracts.filter((c) => c.express).length === 0 ? (
          <p className="text-[11px] italic text-ash">{L('Fronta zatím nic nežádá.', "The front wants nothing yet.")}</p>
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
      <Panel icon="📯" title={L("Poslední hlášení", "Latest report")} className="min-h-0 flex-1" bodyClass="min-h-0 overflow-y-auto p-2">
        <p className="mb-1 text-[11px] text-ash">
          {nodes(game)[op.nodeId].name} · {op.regroupDays > 0 ? L('přeskupení', "regrouping") : STAGE_INFO[currentStage(op)].name}
        </p>
        {last?.forces && (
          <div className="mb-2">
            <ForceBars report={last} compact />
          </div>
        )}
        {last ? (
          <ul className="space-y-1 text-[11px] leading-snug">
            {last.lines.slice(0, 7).map((l, i) => (
              <li key={i} className={cx(l.tone === 'sabotage' ? 'text-warn' : l.tone === 'bad' ? 'text-[#d48a80]' : l.tone === 'good' ? 'text-[#8fd0b4]' : 'text-parchment/95')}>
                {l.text}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[11px] italic text-ash">{L('Fronta mlčí. Armády se řadí k útoku.', "The front is silent. The armies are forming up to attack.")}</p>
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
    <div className="safe-fixed fixed inset-0 z-[100] flex flex-col items-center justify-center gap-6 bg-coal p-8 text-center">
      <svg viewBox="0 0 120 120" className="h-32 w-32" aria-hidden>
        <g className="origin-center animate-[rotateDevice_2.4s_ease-in-out_infinite]" style={{ transformOrigin: '60px 60px' }}>
          <rect x="38" y="18" width="44" height="84" rx="7" fill="none" stroke="#e8b04a" strokeWidth="3" />
          <rect x="44" y="28" width="32" height="60" rx="2" fill="#24180d" stroke="#4a3420" />
          <circle cx="60" cy="95" r="2.5" fill="#e8b04a" />
          <path d="M50 58h20M55 50h10M53 66h14" stroke="#7a8190" strokeWidth="2.5" />
        </g>
        <path d="M100 40a44 44 0 01-8 52" fill="none" stroke="#34b98b" strokeWidth="2.5" strokeDasharray="4 4" />
        <path d="M88 88l4 5 5-4" fill="none" stroke="#34b98b" strokeWidth="2.5" />
      </svg>
      <p className="max-w-xs font-display text-lg text-brass">{L('Otočte zařízení na šířku pro vstup do manufaktury', "Turn your device to landscape to enter the manufactory")}</p>
      <p className="text-xs text-ash">{L('Balance of Iron je navržena jako taktický pracovní stůl na šířku.', "Balance of Iron is designed as a landscape tactical workbench.")}</p>
    </div>
  );
}

/** Always-visible short version of the journal's "Na stole" on wide screens. */
function DeskTodo() {
  const game = useGame((s) => s.game);
  const open = useGame((s) => s.setShowJournal);
  const { todo } = overviewLines(game);
  const plan = (game.notes ?? []).filter((n) => !n.done);
  const tone = { danger: '#ff5f4f', warn: '#ffae3d', good: '#3fd68f', info: '#6fa8d6' } as const;
  return (
    <Panel
      icon="📖"
      title={L("Na stole", "On the table")}
      accent="#ffcc4d"
      className="shrink-0"
      right={
        <button type="button" className="text-[10px] text-ash hover:text-parchment" onClick={() => open(true)}>
          {L('zápisník ›', "journal ›")}
        </button>
      }
    >
      {todo.length === 0 && plan.length === 0 ? (
        <p className="text-[11px] italic text-[#8fd8b2]">{L('✓ Nic nehoří. Den můžete ukončit.', "✓ Nothing is burning. You can end the day.")}</p>
      ) : (
        <ul className="space-y-1 text-[11px] leading-snug">
          {todo.slice(0, 4).map((l, i) => (
            <li key={i} className="flex gap-1.5 rounded px-1.5 py-0.5" style={{ boxShadow: `inset 3px 0 0 ${tone[l.tone ?? 'info']}`, background: `${tone[l.tone ?? 'info']}12` }}>
              <span>{l.icon}</span>
              <span className="line-clamp-2">{l.text}</span>
            </li>
          ))}
          {plan.slice(0, 3).map((n) => (
            <li key={`n${n.id}`} className="flex gap-1.5 px-1.5 text-parchment/95">
              <span>☐</span>
              <span className="truncate">{n.text}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
