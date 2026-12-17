// Dnešní den: today's character and the daily challenge with its reward.
import { DAY_MODS, GOAL_INFO, dayMod, goalProgress, goalText, rewardText } from '../engine/daily';
import type { GameState } from '../engine/types';
import { cx } from './ui';
import { L } from '../i18n';

export function DayCard({ game, compact }: { game: GameState; compact?: boolean }) {
  const mod = DAY_MODS[dayMod(game)];
  const goals = game.daily && game.daily.day === game.day ? game.daily.goals : [];
  const c = mod.color;
  return (
    <div
      data-tut="day-card"
      className="rounded-md border p-1.5 text-[10px] tab:p-2 tab:text-[11px]"
      style={{ borderColor: `${c}88`, background: `linear-gradient(110deg, ${c}2e, ${c}0a 55%, transparent)`, boxShadow: `inset 4px 0 0 ${c}` }}
    >
      <div className={cx('flex gap-2', dayMod(game) === 'CALM' ? 'items-center' : 'items-start')}>
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-lg" style={{ background: `${c}33`, boxShadow: `0 0 12px ${c}55` }} aria-hidden>
          {mod.icon}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-1.5">
            <b className="font-display text-[12px] tab:text-sm" style={{ color: c }}>
              {mod.name}
            </b>
          </div>
          {dayMod(game) !== 'CALM' && <p className="line-clamp-2 leading-snug text-parchment/95" title={mod.text}>{mod.text}</p>}
        </div>
      </div>
      {goals.length > 0 && (
        <>
          <div className="mt-1.5 flex items-center gap-1.5 text-[10px] uppercase tracking-[0.14em] text-ash">
            <span aria-hidden>🎯</span>
            <span>{L('Výzva dne', 'Daily challenge')}</span>
            <span className="h-px flex-1 bg-slate-edge" />
          </div>
          {compact ? (
            <div className="mt-1 flex flex-wrap gap-1">
              {goals.map((g, i) => {
                const p = Math.min(g.target, goalProgress(game, g));
                const done = g.done || p >= g.target;
                return (
                  <span key={i} title={`${goalText(g)} · ${rewardText(g)}`} className="flex items-center gap-1 rounded-full py-0.5 pl-1 pr-1.5" style={{ background: done ? '#3fd68f22' : '#1a1009', boxShadow: `inset 0 0 0 1px ${done ? '#3fd68f77' : '#6b4e2c'}` }}>
                    <span aria-hidden>{done ? '✅' : GOAL_INFO[g.kind].icon}</span>
                    {g.target > 1 && <span className="font-mono text-[10px] text-ash">{p}/{g.target}</span>}
                    <span className="font-mono text-[10px] font-semibold" style={{ color: done ? '#7fe0ad' : '#ffcc4d' }}>
                      {rewardText(g)}
                    </span>
                  </span>
                );
              })}
            </div>
          ) : (
          <ul className="mt-1 space-y-1">
            {goals.map((g, i) => {
              const p = Math.min(g.target, goalProgress(game, g));
              const done = g.done || p >= g.target;
              return (
                <li
                  key={i}
                  title={`→ ${GOAL_INFO[g.kind].where} · ${L('odměna se vyplácí večer', 'rewards are paid in the evening')}`}
                  className={cx('flex items-center gap-1.5 rounded px-1.5', compact ? 'py-0.5' : 'py-1', done ? 'bg-[#3fd68f22]' : 'bg-[#1a1009]/80')}
                  style={{ boxShadow: done ? 'inset 0 0 0 1px #3fd68f77' : 'inset 0 0 0 1px #6b4e2c' }}
                >
                  <span className="w-5 shrink-0 text-center text-sm" aria-hidden>
                    {done ? '✅' : GOAL_INFO[g.kind].icon}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cx('block leading-tight', done ? 'text-[#9fe0bf]' : 'text-parchment')}>{goalText(g)}</span>
                  </span>
                  {g.target > 1 && (
                    <span className="font-mono text-[10px]" style={{ color: done ? '#3fd68f' : '#e8b04a' }}>
                      {p}/{g.target}
                    </span>
                  )}
                  <span className="shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold tab:text-[10px]" style={{ background: done ? '#3fd68f33' : '#e8b04a26', color: done ? '#7fe0ad' : '#ffcc4d' }}>
                    {rewardText(g)}
                  </span>
                </li>
              );
            })}
          </ul>
          )}
        </>
      )}
    </div>
  );
}
