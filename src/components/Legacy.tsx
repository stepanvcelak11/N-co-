// Legacy UI: letters from the front, paths to each ending, the run's net-worth curve,
// the night between two days, tomorrow's preview and the achievement wall.
import { useEffect, useState } from 'react';
import { ACHIEVEMENTS } from '../engine/achievements';
import { FACTION_INFO } from '../engine/campaign';
import { dayPreview, endingProgress, grudgeLeft, type Deed } from '../engine/legacy';
import { bondValue, dailyWages, netWorth, victoryFor } from '../engine/simulation';
import type { Faction, GameState } from '../engine/types';
import { readAch } from '../store/meta';
import { STATUS } from '../theme';
import { cx, fmt } from './ui';
import { L, GOLD } from '../i18n';

const DEED_LOOK: Record<Deed['kind'], { icon: string; color: string; title: string }> = {
  HERO: { icon: '🎖', color: '#e8b04a', title: L('Dopis od generála', 'A letter from the general') },
  SECRET: { icon: '🕯', color: '#ff7ab8', title: L('Tajná zpráva', 'A secret note') },
  SHAME: { icon: '💥', color: '#ff5f4f', title: L('Generál vás viní', 'The general blames you') },
  TOWN: { icon: '🏘', color: '#7fd1c6', title: L('Brod vzpomíná', 'Ironford remembers') },
};

/** Yesterday's deeds as sealed letters (shown on top of the front news). */
export function DeedLetters({ game }: { game: GameState }) {
  const deeds = (game.legacy?.deeds ?? []).filter((d) => d.day === game.day - 1);
  const grudges = (['EMPIRE', 'ALLIANCE'] as Faction[]).filter((f) => grudgeLeft(game, f) > 0);
  if (!deeds.length && !grudges.length) return null;
  return (
    <div className="space-y-1">
      {deeds.map((d, i) => {
        const look = DEED_LOOK[d.kind];
        return (
          <div key={i} data-deed={d.kind} className="relative flex gap-2 overflow-hidden rounded border p-1.5 text-[11px] leading-snug tab:text-xs" style={{ borderColor: `${look.color}99`, background: `linear-gradient(100deg, ${look.color}26, #1a1009 70%)` }}>
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-base shadow-lg" style={{ background: `radial-gradient(circle at 35% 30%, ${look.color}, ${look.color}55)`, boxShadow: `0 0 10px ${look.color}66` }} aria-hidden>
              {look.icon}
            </span>
            <span className="min-w-0">
              <b className="block font-display text-[12px] tab:text-[13px]" style={{ color: look.color }}>
                {look.title}
                {d.f && <span className="ml-1 font-sans text-[10px] font-normal" style={{ color: FACTION_INFO[d.f].color }}>· {FACTION_INFO[d.f].short}</span>}
              </b>
              <span className="text-parchment/95">{d.text}</span>
            </span>
          </div>
        );
      })}
      {grudges.map((f) => (
        <div key={f} className="rounded px-1.5 py-0.5 text-[10px] text-[#f3c0b8]" style={{ background: '#ff5f4f1c', boxShadow: 'inset 3px 0 0 #ff5f4f' }}>
          💥 {L(`${FACTION_INFO[f].short} vám ještě ${grudgeLeft(game, f)} d platí o 12 % méně.`, `${FACTION_INFO[f].short} still pays you 12 % less for ${grudgeLeft(game, f)} d.`)}
        </div>
      ))}
    </div>
  );
}

/** Progress bars toward every ending. */
export function EndingPaths({ game }: { game: GameState }) {
  const goals = endingProgress(game, netWorth(game), bondValue(game), (() => { const V = victoryFor(game); return { tycoon: V.tycoonNetWorth, shadowTrust: V.shadowTrust, shadowBonds: V.shadowBonds, peaceTreasury: V.peaceTreasury, peaceNode: V.peaceNode }; })());
  const best = goals.reduce((a, b) => (b.pct > a.pct ? b : a), goals[0]);
  return (
    <ul className="space-y-1" data-ending-paths>
      {goals.map((g) => (
        <li key={g.id} className={cx('rounded border px-1.5 py-1', g === best ? 'border-brass/70 bg-brass/10' : 'border-slate-edge bg-coal/40')} title={g.hint}>
          <div className="flex items-center gap-1.5 text-[11px] tab:text-xs">
            <span aria-hidden>{g.icon}</span>
            <b className="flex-1" style={{ color: g.color }}>
              {g.title}
              {g === best && <span className="ml-1 rounded-full bg-brass/25 px-1 text-[10px] font-normal text-brass">{L('nejblíž', 'closest')}</span>}
            </b>
            <span className="font-mono text-parchment">{Math.round(g.pct * 100)} %</span>
          </div>
          <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-[#0f0905]">
            <div className="h-full rounded-full" style={{ width: `${Math.max(2, g.pct * 100)}%`, background: g.color }} />
          </div>
          <div className="mt-0.5 text-[10px] leading-tight text-ash">{g.hint}</div>
        </li>
      ))}
    </ul>
  );
}

export function DeedList({ game }: { game: GameState }) {
  const deeds = [...(game.legacy?.deeds ?? [])].reverse();
  if (!deeds.length) return <p className="text-[11px] italic text-ash">{L('Zatím žádný ohlas z fronty. Až vaše zbraně rozhodnou bitvu, dozvíte se to tady.', 'No word from the front yet. When your weapons decide a battle, you will read about it here.')}</p>;
  return (
    <ul className="space-y-1 text-[11px] leading-snug tab:text-xs">
      {deeds.map((d, i) => (
        <li key={i} className="flex gap-1.5 rounded px-1.5 py-1" style={{ background: `${DEED_LOOK[d.kind].color}14`, boxShadow: `inset 3px 0 0 ${DEED_LOOK[d.kind].color}` }}>
          <span aria-hidden>{DEED_LOOK[d.kind].icon}</span>
          <span className="w-10 shrink-0 font-mono text-[10px] text-ash">{L('den', 'day')} {d.day}</span>
          <span className="text-parchment/95">{d.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** This run's net worth per day, against the best run so far. */
export function WorthChart({ worth, best, height = 120 }: { worth: number[]; best?: number[] | null; height?: number }) {
  const a = worth.filter((v) => typeof v === 'number');
  if (a.length < 2) return null;
  const b = (best ?? []).filter((v) => typeof v === 'number');
  const n = Math.max(a.length, b.length);
  const max = Math.max(1000, ...a, ...b) * 1.08;
  const W = 560;
  const P = 34;
  const x = (i: number) => P + (i / Math.max(1, n - 1)) * (W - P - 8);
  const y = (v: number) => height - 16 - (v / max) * (height - 26);
  const path = (vs: number[]) => vs.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
  const ticks = [0, 0.5, 1].map((t) => Math.round((max / 1.08) * t / 1000) * 1000);
  return (
    <svg viewBox={`0 0 ${W} ${height}`} className="w-full" role="img" aria-label={L('Jmění během války', 'Net worth during the war')}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={P} x2={W - 8} y1={y(t)} y2={y(t)} stroke="#4a3520" strokeDasharray="3 4" />
          <text x={P - 4} y={y(t) + 3} textAnchor="end" fontSize="10" fill="#b9a882">{t >= 1000 ? `${t / 1000}k` : t}</text>
        </g>
      ))}
      {b.length > 1 && <path d={path(b)} fill="none" stroke="#8a7a5e" strokeWidth="2" strokeDasharray="5 4" />}
      <path d={`${path(a)}L${x(a.length - 1)},${y(0)}L${x(0)},${y(0)}z`} fill="#ffcc4d22" />
      <path d={path(a)} fill="none" stroke="#ffcc4d" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx={x(a.length - 1)} cy={y(a[a.length - 1])} r="4" fill="#ffcc4d" />
      <text x={W - 10} y="12" textAnchor="end" fontSize="11" fill="#ffcc4d">● {L('tato válka', 'this war')}</text>
      {b.length > 1 && <text x={W - 10} y="26" textAnchor="end" fontSize="11" fill="#b9a882">┄ {L('nejlepší dosud', 'best so far')}</text>}
      <text x={P} y={height - 3} fontSize="10" fill="#b9a882">{L('den 1', 'day 1')}</text>
      <text x={W - 8} y={height - 3} textAnchor="end" fontSize="10" fill="#b9a882">{L(`den ${n}`, `day ${n}`)}</text>
    </svg>
  );
}

/** Counts a number up from zero. */
function useCount(target: number, ms: number, start: boolean): number {
  const [v, setV] = useState(start ? 0 : target);
  useEffect(() => {
    if (!start) {
      setV(target);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      setV(Math.round(target * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms, start]);
  return v;
}

/** The night between two days: moon over Ironford while yesterday's books are tallied. */
export function NightScene({ game, onDone, lowFx }: { game: GameState; onDone: () => void; lowFx?: boolean }) {
  const ledger = game.ledger[game.ledger.length - 1];
  const inc = useCount(ledger?.income ?? 0, 900, !lowFx);
  const exp = useCount(ledger?.expenses ?? 0, 900, !lowFx);
  const net = (ledger?.income ?? 0) - (ledger?.expenses ?? 0);
  useEffect(() => {
    const t = setTimeout(onDone, lowFx ? 700 : 1700);
    return () => clearTimeout(t);
  }, [onDone, lowFx]);
  const fought = game.reports.some((r) => r.day === game.day - 1);
  return (
    <button type="button" data-night onClick={onDone} className="fixed inset-0 z-[45] block w-full cursor-pointer overflow-hidden text-left" style={{ background: 'linear-gradient(180deg,#070b1c 0%,#141a36 55%,#2a1a20 100%)' }} aria-label={L('Přeskočit noc', 'Skip the night')}>
      <svg viewBox="0 0 800 450" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full" aria-hidden>
        {Array.from({ length: 60 }, (_, i) => (
          <circle key={i} cx={(i * 137) % 800} cy={(i * 59) % 230} r={i % 7 === 0 ? 1.6 : 0.9} fill="#fff" opacity={0.3 + ((i * 31) % 50) / 100} className={lowFx ? '' : 'night-star'} style={{ animationDelay: `${(i % 9) * 0.25}s` }} />
        ))}
        <defs>
          <mask id="moon-cut">
            <rect width="800" height="450" fill="#fff" />
            <circle cx="654" cy="82" r="32" fill="#000" />
          </mask>
          <radialGradient id="front-glow" cx="50%" cy="100%" r="60%">
            <stop offset="0" stopColor="#ff7a2a" stopOpacity="0.55" />
            <stop offset="1" stopColor="#ff7a2a" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="640" cy="90" r="34" fill="#f3e6c0" mask="url(#moon-cut)" />
        {fought && <ellipse cx="120" cy="330" rx="200" ry="70" fill="url(#front-glow)" className={lowFx ? '' : 'night-forge'} />}
        <path d="M0 330l70-40 60 25 80-55 70 45 90-30 80 40 90-50 80 35 90-28 90 30v150H0z" fill="#10142a" />
        {/* Ironford: rows of roofs, the church and the Anvil's chimney */}
        <g fill="#0b0e1d">
          {Array.from({ length: 16 }, (_, i) => {
            const x = i * 52 - 10;
            const h = 26 + ((i * 37) % 22);
            return <path key={i} d={`M${x} 450V${400 - h}l26-${16 + (i % 3) * 4} 26 ${16 + (i % 3) * 4}V450z`} />;
          })}
          <path d="M560 450V300l18-34 18 34v150z" />
          <path d="M380 450V318h22v-30h14v30h12v132z" />
        </g>
        {[
          [62, 392],
          [170, 386],
          [222, 402],
          [330, 394],
          [470, 388],
          [574, 330],
          [640, 396],
          [742, 390],
        ].map(([cx, cy], i) => (
          <rect key={i} x={cx} y={cy} width="7" height="9" rx="1" fill="#ffb347" opacity={0.55 + (i % 3) * 0.15} className={lowFx ? '' : 'night-window'} style={{ animationDelay: `${i * 0.4}s` }} />
        ))}
        <circle cx="405" cy="287" r="4" fill="#ffb347" opacity="0.8" className={lowFx ? '' : 'night-forge'} />
        {!lowFx && <path d="M409 280q8-20-2-40t4-40" stroke="#5a6080" strokeWidth="5" fill="none" opacity="0.35" strokeLinecap="round" />}
      </svg>
      <div className="absolute inset-x-0 top-[18%] flex flex-col items-center gap-2 px-4 text-center">
        <div className="font-display text-[11px] uppercase tracking-[0.4em] text-[#b9c3ea]">{L('Noc nad Brodem', 'Night over Ironford')}</div>
        <div className="font-display text-2xl text-[#f3e6c0] drop-shadow tab:text-4xl">{L(`Den ${game.day - 1} končí`, `Day ${game.day - 1} ends`)}</div>
        <div className="mt-2 flex items-center gap-4 font-mono text-lg tab:text-2xl">
          <span style={{ color: STATUS.good }}>+{fmt(inc)}</span>
          <span style={{ color: STATUS.bad }}>−{fmt(exp)}</span>
        </div>
        <div className={cx('rounded-full px-3 py-0.5 font-mono text-sm tab:text-base', net >= 0 ? 'bg-[#3fd68f22] text-[#7fe0ad]' : 'bg-[#ff5f4f22] text-[#ff9a8f]')}>
          {net >= 0 ? '+' : '−'}
          {fmt(Math.abs(net))} {GOLD} · {L('pokladna', 'treasury')} {fmt(game.gold)}
        </div>
        <div className="mt-6 text-[10px] text-[#8a93b8]">{L('klepnutím přeskočíte', 'tap to skip')}</div>
      </div>
    </button>
  );
}

/** What ending the day will bring. */
export function DayPreview({ game, compact }: { game: GameState; compact?: boolean }) {
  const lines = dayPreview(game, dailyWages(game));
  const col = { good: STATUS.good, bad: STATUS.bad, warn: STATUS.warn, neutral: '#c9b896' } as const;
  return (
    <ul data-preview className={cx('space-y-0.5', compact ? 'text-[11px]' : 'text-[11px] tab:text-xs')}>
      {lines.map((l, i) => (
        <li key={i} className="flex gap-1.5 rounded px-1.5 py-0.5 leading-snug" style={{ background: `${col[l.tone]}14`, boxShadow: `inset 3px 0 0 ${col[l.tone]}` }}>
          <span aria-hidden>{l.icon}</span>
          <span style={{ color: l.tone === 'neutral' ? '#f2e8cf' : col[l.tone] }}>{l.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** Wall of achievements; `fresh` highlights those unlocked in this war. */
export function AchievementWall({ fresh, small }: { fresh?: Set<string>; small?: boolean }) {
  const have = readAch();
  const got = ACHIEVEMENTS.filter((a) => have[a.id]).length;
  return (
    <div>
      <div className="mb-1 flex items-center gap-2 text-[10px] uppercase tracking-wide text-ash">
        <span>🏆 {L('Úspěchy', 'Achievements')}</span>
        <span className="font-mono normal-case text-brass">
          {got}/{ACHIEVEMENTS.length}
        </span>
        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#0f0905]">
          <span className="block h-full rounded-full bg-brass" style={{ width: `${(got / ACHIEVEMENTS.length) * 100}%` }} />
        </span>
      </div>
      <ul className={cx('grid gap-1', small ? 'grid-cols-6 tab:grid-cols-9' : 'grid-cols-3 tab:grid-cols-6')}>
        {ACHIEVEMENTS.map((a) => {
          const on = !!have[a.id];
          const isNew = fresh?.has(a.id);
          return (
            <li
              key={a.id}
              title={`${a.title} — ${a.text}${on ? '' : L(' (zamčeno)', ' (locked)')}`}
              className={cx('flex flex-col items-center gap-0.5 rounded border p-1 text-center', on ? 'border-brass/60 bg-brass/10' : 'border-slate-edge bg-coal/40 opacity-45 grayscale', isNew && 'animate-pulse ring-2 ring-brass')}
            >
              <span className="text-lg" aria-hidden>
                {a.icon}
              </span>
              {!small && <span className="line-clamp-2 text-[10px] leading-tight text-parchment">{a.title}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
