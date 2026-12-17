// Sázková kancelář: bet on who gets the upper hand in today's battle.
import { BETTING, betChance, betOdds, canBet, placeBet } from '../engine/simulation';
import { FACTION_INFO, enemyOf } from '../engine/campaign';
import type { Faction, GameState } from '../engine/types';
import { useGame } from '../store/gameStore';
import { CHART } from '../art/charts';
import { Btn, cx, fmt } from './ui';
import { L, GOLD } from '../i18n';
import { useState } from 'react';

export function BetCard({ game }: { game: GameState }) {
  const run = useGame((s) => s.run);
  const [stake, setStake] = useState(100);
  const op = game.operation;
  const bet = game.bet && game.bet.day === game.day ? game.bet : null;
  const c = '#ffcc4d';
  if (op.regroupDays > 0 || game.lastStand) {
    return (
      <div className="rounded border border-dashed border-slate-edge px-2 py-1 text-[10px] text-ash tab:text-[11px]">
        🎲 {L('Sázková kancelář: dnes se nebojuje, sázet půjde v první bitevní den.', 'Bookmaker: no battle today, betting opens on the first battle day.')}
      </div>
    );
  }
  const sides: Faction[] = [op.attacker, enemyOf(op.attacker)];
  return (
    <div data-tut="bets" className="rounded border p-1.5 text-[10px] tab:p-2 tab:text-[11px]" style={{ borderColor: `${c}66`, background: `linear-gradient(110deg, ${c}1f, transparent 60%)`, boxShadow: `inset 3px 0 0 ${c}` }}>
      <div className="flex items-center gap-1.5">
        <span className="text-base" aria-hidden>
          🎲
        </span>
        <b className="font-display text-[12px]" style={{ color: c }}>
          {L('Sázková kancelář', 'Bookmaker')}
        </b>
        <span className="ml-auto text-ash">{L('Sámo z hospody U Mostu', 'Sámo from the Bridge tavern')}</span>
      </div>
      {bet ? (
        <p className="mt-1 rounded bg-[#0c1019] px-1.5 py-1 text-parchment">
          {L('Vsazeno', 'Bet placed')}: <b>{fmt(bet.stake)} {GOLD}</b> {L('na', 'on')}{' '}
          <b style={{ color: CHART[bet.side] }}>{FACTION_INFO[bet.side].short}</b> · {L('kurz', 'odds')} {bet.odds.toFixed(2)} → {L('výhra', 'pays')}{' '}
          <b className="text-[#ffcc4d]">{fmt(Math.round(bet.stake * bet.odds))} {GOLD}</b>{' · '}
          <span className="text-ash">{L('Výsledek po bitvě, v ranním hlášení. Dodávkou té straně jí ještě dnes můžete pomoct.', 'Result after the battle, in the morning report. A delivery to that side today can still help it.')}</span>
        </p>
      ) : (
        <>
          <p className="mt-0.5 leading-snug text-ash">
            {L('Kdo dnes získá navrch? Kurz je podle předpovědi střetu a platí, jak ho vsadíte. Pak můžete výsledek „trochu postrčit“ dodávkami. Velká sázka proti straně se tam doslechne.', 'Who gets the upper hand today? Odds follow the clash forecast and are locked in when you bet. Then you can "nudge" the result with deliveries. A big bet against a side gets back to them.')}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1">
            <span className="text-ash">{L('Vklad', 'Stake')}:</span>
            {BETTING.stakes.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setStake(v)}
                className={cx('rounded-full px-2 py-0.5 font-mono', stake === v ? 'font-semibold text-coal' : 'text-parchment/80')}
                style={stake === v ? { background: c } : { boxShadow: 'inset 0 0 0 1px #2f3b55' }}
              >
                {v}
              </button>
            ))}
            {stake >= BETTING.rumourStake && <span className="text-[#ffae3d]">⚠ {L(`+${BETTING.rumourSuspicion} podezření u soupeře`, `+${BETTING.rumourSuspicion} suspicion with the other side`)}</span>}
          </div>
          <div className="mt-1 grid grid-cols-2 gap-1">
            {sides.map((f) => {
              const odds = betOdds(game, f);
              const sure = betChance(game, f) > BETTING.maxChance;
              return (
                <Btn
                  key={f}
                  small
                  variant={f === 'EMPIRE' ? 'empire' : 'alliance'}
                  disabled={!canBet(game) || game.gold < stake || sure}
                  onClick={() => run((s) => placeBet(s, f, stake), 'coins')}
                  title={L(`Odhad šance ${Math.round(betChance(game, f) * 100)} %`, `Estimated chance ${Math.round(betChance(game, f) * 100)} %`)}
                >
                  {FACTION_INFO[f].short} {f === op.attacker ? L('(útok)', '(attack)') : L('(obrana)', '(defence)')} · {sure ? L('jistota, Sámo nebere', 'a sure thing, no bets') : `×${odds.toFixed(2)} → ${fmt(Math.round(stake * odds))}`}
                </Btn>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
