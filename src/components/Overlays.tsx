import { DayCard } from './DayCard';
import { DAY_MODS } from '../engine/daily';
import { useEffect, useRef, useState } from 'react';
import { sound } from '../audio/soundEngine';
import { haptics } from '../audio/haptics';
import { STAGE_INFO } from '../engine/catalog';
import { FACTION_INFO, nodes } from '../engine/campaign';
import { getEvent } from '../engine/events';
import { canGoEndless, continueEndless, ENDING_INFO, ENDLESS_DAYS, exportSave, netWorth, resolveEvent } from '../engine/simulation';
import { readHall, useGame } from '../store/gameStore';
import { dayChecklist } from '../engine/advisor';
import { DIFFICULTY } from '../engine/difficulty';
import type { DifficultyId, StartPackId } from '../engine/types';
import { SECRET_INFO, SECRET_REWARD } from '../engine/variety';
import { PackPicker } from './PackShowcase';
import { Btn, Modal, Pill, cx, fmt } from './ui';
import { hintChips, hintTone, safestOption } from './hintChips';
import { Medallion, TownScene } from '../art/scenes';
import { CHART, FrontStrip, GoldJourney } from '../art/charts';
import { KIND_STYLE, SECTION, STATUS } from '../theme';
import { ledgerLook } from './ledgerIcon';
import type { BattleReport } from '../engine/types';
import { ItemIcon } from '../art/icons';

import { warTension } from '../engine/advisor';
import { L, GOLD, dayN } from '../i18n';
import { LangSwitch } from './LangSwitch';
import { AchievementWall, DayPreview, NightScene, WorthChart } from './Legacy';
import { endingStory } from '../engine/legacy';
import { bestToCompare, dailyLabel, readAch, rewindCount, REWIND_MAX, canRewind, SLOTS, readSlot, saveSlot, loadSlot } from '../store/meta';

export function EventModal() {
  const game = useGame((s) => s.game);
  const run = useGame((s) => s.run);
  const dayReport = useGame((s) => s.dayReport);
  const briefing = useGame((s) => s.briefingStep);
  const active = !!game.pendingEventId && !dayReport && briefing < 0 && !game.ending;
  // Number keys 1–4 pick an option.
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key);
      const g = useGame.getState().game;
      const evt = g.pendingEventId ? getEvent(g.pendingEventId) : undefined;
      if (!evt || !(n >= 1 && n <= evt.options.length)) return;
      const o = evt.options[n - 1];
      if (o.available && !o.available(g)) return;
      e.preventDefault();
      useGame.getState().run((st) => resolveEvent(st, n - 1), 'paper');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);
  if (!active) return null;
  const ev = getEvent(game.pendingEventId!);
  if (!ev) return null;
  // Beginners (trial game, or the first few events of a war) get Hollis's reading of the options.
  const coach = !!game.tutorial || Object.keys(game.eventHistory).length <= 3;
  const parsed = ev.options.map((o) => ({ chips: hintChips(o.hint, o.label), ok: !o.available || o.available(game) }));
  const tip = coach ? safestOption(parsed) : -1;
  return (
    <Modal z="z-50">
      <div className="shrink-0 border-b border-slate-edge">
        <TownScene weather={game.weather} mood={ev.crisis ? 'fire' : warTension(game).level === 'CRITICAL' ? 'war' : 'calm'} height={ev.crisis ? 104 : 84}>
          <div className="flex h-full items-end gap-3 px-3 pb-2">
            <Medallion size={52}>{ev.art}</Medallion>
            <div className="pb-0.5">
              <div className={cx('text-[10px] uppercase tracking-[0.2em]', ev.crisis ? 'w-fit animate-pulse rounded bg-[#d8432f] px-1.5 font-bold text-white' : 'text-parchment/95')}>{ev.crisis ? L('🔥 Krize války · jednou za hru', '🔥 War crisis · once per game') : L('Událost', 'Event')} · {dayN(game.day)}</div>
              <h2 className="font-display text-base text-brass drop-shadow tab:text-lg">{ev.title}</h2>
            </div>
          </div>
        </TownScene>
      </div>
      <div className="min-h-0 overflow-y-auto p-3">
        <p className="mb-3 font-display text-[13px] leading-relaxed text-parchment/95 tab:text-[15px]">{ev.text(game)}</p>
        {coach && (
          <div className="mb-2 flex gap-2 rounded border border-brass/40 bg-brass/10 p-1.5 text-[10px] leading-snug text-parchment/90 tab:text-[11px]">
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brass/25 font-display text-brass" aria-hidden>
              H
            </span>
            <span>
              <b className="text-brass">{L('Hollis radí:', "Hollis advises:")}</b> {L(' Události přicházejí ráno a vyberete vždy jednu možnost. Špatná odpověď neexistuje, jen různé ceny. Štítky ukazují dopad:', " Events come in the morning and you always pick one option. There is no wrong answer, only different prices. The tags show the impact:")}{' '}
              <span style={{ color: STATUS.good }}>{L('zelená vám pomůže', "green helps you")}</span>, <span style={{ color: STATUS.bad }}>{L('červená uškodí', "red hurts")}</span>, <span style={{ color: STATUS.warn }}>{L('🎲 je sázka', "🎲 is a gamble")}</span>, {L('⚔ mění jen válku.', '⚔ only changes the war.')}
              {tip >= 0 && L(' Nejbezpečnější volbu jsem označil 💡.', " I've marked the safest choice with 💡.")}
            </span>
          </div>
        )}
        <div className="grid gap-1.5">
          {ev.options.map((o, i) => {
            const ok = !o.available || o.available(game);
            const chips = parsed[i].chips;
            const tone = STATUS[hintTone(chips) === 'neutral' ? 'muted' : hintTone(chips) as 'good' | 'bad' | 'warn'];
            return (
              <button
                type="button"
                key={i}
                data-event-option
                disabled={!ok}
                onClick={() => run((s) => resolveEvent(s, i), 'paper')}
                className={cx('flex min-h-[44px] items-start gap-2 rounded border px-2 py-1.5 text-left transition-colors', ok ? 'border-slate-edge bg-slate-raised hover:border-brass/60 hover:bg-brass/10' : 'cursor-not-allowed border-slate-edge/50 opacity-40')}
                style={ok ? { boxShadow: `inset 3px 0 0 ${tone}` } : undefined}
              >
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded border border-slate-edge font-mono text-[10px] text-ash" aria-hidden>
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold text-parchment tab:text-sm">
                    {o.label}
                    {i === tip && (
                      <span className="ml-1.5 rounded-full bg-brass/25 px-1.5 text-[10px] font-semibold text-brass" title={L("Hollis by volil tohle", "Hollis would choose this")}>
                        {L('💡 bezpečná volba', "💡 safe choice")}
                      </span>
                    )}
                  </span>
                  {chips.length > 0 ? (
                    <span className="mt-0.5 flex flex-wrap gap-1">
                      {chips.map((c, k) => (
                        <Pill key={k} kind={c.kind === 'neutral' ? 'muted' : c.kind}>
                          {c.icon} {c.text}
                        </Pill>
                      ))}
                    </span>
                  ) : (
                    <span className="block text-[10px] text-ash tab:text-[11px]">{L('Bez zjevných následků', "No obvious consequences")}</span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}

export function DayReportModal() {
  const game = useGame((s) => s.game);
  const open = useGame((s) => s.dayReport);
  const close = useGame((s) => s.setDayReport);
  const lowFx = useGame((s) => s.lowFx);
  const [night, setNight] = useState<number | null>(null);
  // Each new report opens with the night; the scene ends by itself or on a tap.
  useEffect(() => {
    if (open) setNight(game.day);
  }, [open, game.day]);
  if (!open || game.ending) return null;
  if (night === game.day) return <NightScene game={game} lowFx={lowFx} onDone={() => setNight(-1)} />;
  const yesterday = game.day - 1;
  const report = game.reports.find((r) => r.day === yesterday);
  // Today's character has its own card above; leave its chronicle line out here.
  const chron = game.chronicle.filter((c) => c.day >= yesterday && c.kind !== 'WAR' && !Object.values(DAY_MODS).some((m) => c.text.startsWith(`${m.icon} ${m.name}`))).slice(-6);
  const war = game.chronicle.filter((c) => c.day >= yesterday && c.kind === 'WAR');
  const ledger = game.ledger[game.ledger.length - 1];
  const newContracts = game.contracts.filter((c) => c.issuedDay === game.day);
  return (
    <Modal onClose={() => close(false)} wide z="z-40">
      <div className="shrink-0 border-b border-slate-edge">
        <TownScene weather={game.weather} mood={report ? 'war' : 'dawn'} height={64}>
          <div className="flex h-full items-end justify-between px-3 pb-1.5">
            <h2 className="font-display text-sm text-brass drop-shadow tab:text-base">{L('Ranní hlášení', 'Morning report')} · {dayN(game.day)}</h2>
            <span className={cx('rounded bg-coal/70 px-1.5 font-mono text-xs', ledger && ledger.income - ledger.expenses >= 0 ? 'text-[#7fd1c6]' : 'text-[#f0a69c]')}>
              {L('včera ', "yesterday ")} {ledger && ledger.income - ledger.expenses >= 0 ? '+' : ''}
              {ledger ? fmt(ledger.income - ledger.expenses) : 0} {GOLD}
            </span>
          </div>
        </TownScene>
      </div>
      <div className="grid min-h-0 flex-1 gap-2 overflow-y-auto p-2 tab:grid-cols-2 tab:gap-3 tab:p-3">
        <div className="space-y-2">
          {/* battle tile */}
          <div className="rounded-md border border-slate-edge bg-[#1a1009] p-2">
            <div className="mb-1 flex items-center gap-1.5 text-[11px] tab:text-xs">
              <span className="text-base" aria-hidden>
                ⚔
              </span>
              {report ? (
                <>
                  <b className="text-brass">{nodes(game)[report.nodeId].name}</b>
                  <span className="text-ash">· {STAGE_INFO[report.stage].name}</span>
                  {report.outcome && <span className="ml-auto rounded bg-[#f08a24]/20 px-1.5 font-semibold text-[#f08a24]">{report.outcome === 'CAPTURED' ? L('🏴 dobyto', '🏴 captured') : report.outcome === 'REPELLED' ? L('🛡 odraženo', '🛡 repelled') : L('⚖ pat', '⚖ stalemate')}</span>}
                </>
              ) : (
                <span className="text-ash">{L('Armády se přeskupovaly.', 'The armies were regrouping.')}</span>
              )}
            </div>
            {report && <TugOfWar from={report.progressBefore} to={report.progressAfter} attacker={report.attacker} />}
            {war.slice(-2).map((c, i) => (
              <p key={i} className="mt-1 line-clamp-2 text-[11px] text-[#f0b67f]">
                {c.text}
              </p>
            ))}
          </div>
          <DayCard game={game} compact />
        </div>
        <div className="space-y-2">
          {/* money tile */}
          {ledger && (ledger.income > 0 || ledger.expenses > 0) && (
            <div className="rounded-md border border-slate-edge bg-[#1a1009] p-2">
              <div className="flex items-center gap-2">
                <span className="text-base" aria-hidden>
                  💰
                </span>
                <span className="font-mono text-sm font-semibold text-[#3fd68f]" title={L('Příjmy', 'Income')}>
                  +{fmt(ledger.income)}
                </span>
                <span className="font-mono text-sm font-semibold text-[#ff5f4f]" title={L('Výdaje', 'Expenses')}>
                  −{fmt(ledger.expenses)}
                </span>
                <span className="ml-auto flex h-2 w-20 overflow-hidden rounded-full bg-slate-edge">
                  <span style={{ width: `${(ledger.income / Math.max(1, ledger.income + ledger.expenses)) * 100}%`, background: '#3fd68f' }} />
                  <span className="flex-1" style={{ background: '#ff5f4f' }} />
                </span>
              </div>
              <div className="mt-1 flex flex-wrap gap-1">
                {[...ledger.items]
                  .sort((x, y) => Math.abs(y.amount) - Math.abs(x.amount))
                  .slice(0, 4)
                  .map((it, i) => (
                    <span key={i} title={it.label} className="flex items-center gap-1 rounded-full bg-black/30 py-0.5 pl-1 pr-1.5 text-[10px] tab:text-[11px]">
                      <span style={{ color: ledgerLook(it.label, it.amount).color }} aria-hidden>
                        {ledgerLook(it.label, it.amount).icon}
                      </span>
                      <span className={cx('font-mono', it.amount >= 0 ? 'text-[#3fd68f]' : 'text-[#ff5f4f]')}>
                        {it.amount >= 0 ? '+' : '−'}
                        {fmt(Math.abs(it.amount))}
                      </span>
                    </span>
                  ))}
              </div>
            </div>
          )}
          {/* what happened */}
          {chron.length > 0 && (
            <ul className="space-y-1 text-[11px] tab:text-xs">
              {chron.slice(-4).map((c, i) => {
                const col = c.tone === 'bad' ? '#ff5f4f' : c.tone === 'good' ? '#3fd68f' : c.tone === 'warn' ? '#ffae3d' : '#6fa8d6';
                return (
                  <li key={i} title={c.text} className="flex gap-1.5 rounded px-1.5 py-1 leading-snug text-parchment/90" style={{ background: `${col}14`, boxShadow: `inset 3px 0 0 ${col}` }}>
                    <span className="shrink-0" style={{ color: KIND_STYLE[c.kind].color }} aria-hidden>
                      {KIND_STYLE[c.kind].icon}
                    </span>
                    <span className="line-clamp-2">{c.text}</span>
                  </li>
                );
              })}
            </ul>
          )}
          {newContracts.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-base" title={L('Nové poptávky', 'New requests')} aria-hidden>
                📜
              </span>
              {newContracts.map((c) => (
                <span
                  key={c.id}
                  className="flex items-center gap-1 rounded-full py-0.5 pl-0.5 pr-2 text-[10px] font-semibold"
                  style={{ background: `${CHART[c.faction]}22`, color: CHART[c.faction], boxShadow: `inset 0 0 0 1px ${CHART[c.faction]}66` }}
                >
                  <ItemIcon id={c.itemId} size={18} />
                  {c.qty}× · {FACTION_INFO[c.faction].short}
                  {c.express && ' ⚡'}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="flex justify-end border-t border-slate-edge p-2">
        <Btn variant="brass" onClick={() => close(false)}>
          {L('K práci', "To work")}
        </Btn>
      </div>
    </Modal>
  );
}

/** Animated rope: the marker slides from yesterday's progress to today's. */
/** Yesterday's shift of the front. Fixed orientation: Impérium left, Aliance right. */
export function TugOfWar({ from, to, attacker }: { from: number; to: number; attacker: 'EMPIRE' | 'ALLIANCE' }) {
  const [pos, setPos] = useState(from);
  useEffect(() => {
    setPos(from);
    const t = setTimeout(() => setPos(to), 250);
    return () => clearTimeout(t);
  }, [from, to]);
  const dir = attacker === 'EMPIRE' ? 1 : -1;
  const pct = (v: number) => 50 + dir * Math.max(-50, Math.min(50, v / 2));
  const delta = to - from;
  const gainer = delta > 0 ? attacker : attacker === 'EMPIRE' ? 'ALLIANCE' : 'EMPIRE';
  const E = FACTION_INFO.EMPIRE;
  const A = FACTION_INFO.ALLIANCE;
  const role = (f: 'EMPIRE' | 'ALLIANCE') => (f === attacker ? L('útočník', "attacker") : L('obránce', "defender"));
  const right = pct(to) > pct(from);
  return (
    <div className="mb-2">
      <div className="flex justify-between text-[10px] uppercase tracking-wide">
        <span style={{ color: E.color }}>◀ {E.short} · {role('EMPIRE')}</span>
        <span className="font-mono" style={{ color: delta ? FACTION_INFO[gainer].color : '#d2be96' }}>
          {delta === 0 ? L('■ beze změny', "■ no change") : `${right ? '▶' : '◀'} ${FACTION_INFO[gainer].short} ${Math.abs(delta)}`}
        </span>
        <span style={{ color: A.color }}>{A.short} · {role('ALLIANCE')} ▶</span>
      </div>
      <div className="relative mt-0.5 h-4 overflow-hidden rounded border border-slate-edge bg-coal">
        <div className="absolute inset-y-0 left-0" style={{ width: '42.5%', background: `${E.color}33` }} />
        <div className="absolute inset-y-0 right-0" style={{ width: '42.5%', background: `${A.color}33` }} />
        <div className="absolute inset-y-0 left-1/2 w-px bg-brass/50" />
        <div className="absolute inset-y-0 left-[42.5%] w-px bg-ash/40" />
        <div className="absolute inset-y-0 left-[57.5%] w-px bg-ash/40" />
        <div className="absolute top-1/2 h-[2px] w-full -translate-y-1/2 bg-[repeating-linear-gradient(90deg,#8a6d3e_0_6px,#5c4826_6px_9px)]" />
        {delta !== 0 && (
          <div
            className="absolute inset-y-[3px] rounded-sm"
            title={delta > 0 ? L('Útočník postoupil', "The attacker advanced") : L('Obránce zatlačil útok zpět', "The defender pushed the attack back")}
            style={{ left: `${Math.min(pct(from), pct(to))}%`, width: `${Math.abs(pct(to) - pct(from))}%`, background: `${FACTION_INFO[gainer].color}88` }}
          />
        )}
        <div className="absolute top-1/2 h-4 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-sm border border-dashed border-brass/70" style={{ left: `${pct(from)}%` }} title={L("Včera", "Yesterday")} />
        <div
          className="absolute top-1/2 h-5 w-2 -translate-x-1/2 -translate-y-1/2 rounded-sm border border-coal bg-brass shadow-lg transition-[left] duration-[1400ms] ease-out"
          style={{ left: `${pct(pos)}%` }}
        />
      </div>
    </div>
  );
}

export function ConfirmEndModal() {
  const open = useGame((s) => s.confirmEnd);
  const setOpen = useGame((s) => s.setConfirmEnd);
  const nextDay = useGame((s) => s.nextDay);
  const game = useGame((s) => s.game);
  const setView = useGame((s) => s.setView);
  if (!open || game.ending) return null;
  const items = dayChecklist(game);
  return (
    <Modal onClose={() => setOpen(false)} z="z-50">
      <div className="border-b border-slate-edge bg-[#22160c] px-3 py-2 font-display text-brass">{L('Mistrova kontrola před soumrakem', "The master's check before dusk")}</div>
      <div className="min-h-0 overflow-y-auto p-3">
        <p className="mb-2 text-[11px] text-ash">{L('Účetní Hollis vám šeptá do ucha, než zhasnete výhně:', "Accountant Hollis whispers in your ear before you put out the forges:")}</p>
        <ul className="space-y-1">
          {items.map((it, i) => (
            <li key={i} className={cx('rounded border px-2 py-1 text-[11px] tab:text-xs', it.level === 'danger' ? 'border-empire/60 bg-empire/10 text-[#f0b0a6]' : 'border-warn/40 bg-warn/5 text-[#f0c89a]')}>
              {it.level === 'danger' ? '☠ ' : '⚠ '}
              {it.text}
            </li>
          ))}
        </ul>
        <h3 className="mb-1 mt-3 text-[10px] uppercase tracking-widest text-ash">{L('Co přinese noc', 'What the night brings')}</h3>
        <DayPreview game={game} />
      </div>
      <div className="flex flex-wrap justify-end gap-2 border-t border-slate-edge p-2">
        <Btn
          onClick={() => {
            setOpen(false);
            setView('workshop');
          }}
        >
          {L('Do dílny', "To the workshop")}
        </Btn>
        <Btn onClick={() => setOpen(false)}>{L('Ještě ne', "Not yet")}</Btn>
        <Btn variant="danger" onClick={nextDay}>
          {L('Přesto ukončit den', "End the day anyway")}
        </Btn>
      </div>
    </Modal>
  );
}

export function DifficultyPicker({ value, onChange, columns = 4 }: { value: DifficultyId; onChange: (d: DifficultyId) => void; columns?: 2 | 4 }) {
  return (
    <div className={cx('grid grid-cols-2 gap-1.5', columns === 4 && 'desk:grid-cols-4')}>
      {(Object.keys(DIFFICULTY) as DifficultyId[]).map((d) => (
        <button
          type="button"
          key={d}
          onClick={() => onChange(d)}
          className={cx('min-h-[44px] rounded border px-2 py-1 text-left', value === d ? 'border-brass bg-brass/10' : 'border-slate-edge hover:border-brass/50')}
        >
          <div className={cx('font-display text-xs', value === d ? 'text-brass' : 'text-parchment')}>{DIFFICULTY[d].name}</div>
          <div className="text-[10px] leading-snug text-ash">{DIFFICULTY[d].desc}</div>
        </button>
      ))}
    </div>
  );
}

const DIFF_COLOR: Record<string, string> = {
  // Hall entries keep the name in the language they were played in.
  Učeň: '#3fd68f',
  Apprentice: '#3fd68f',
  Mistr: '#6fa8d6',
  Master: '#6fa8d6',
  Cechmistr: '#ffae3d',
  Guildmaster: '#ffae3d',
  'Železná pěst': '#ff5f4f',
  'Iron Fist': '#ff5f4f',
};

export function HallOfFame({ max = 8, summary = true }: { max?: number; summary?: boolean }) {
  const all = readHall();
  const hall = all.slice(0, max);
  if (!hall.length) return <p className="text-[11px] italic text-ash">{L('Síň slávy je zatím prázdná. Zapište se do dějin Železného Brodu.', "The hall of fame is empty so far. Write yourself into the history of Ironford.")}</p>;
  const wins = all.filter((h) => h.win).length;
  const best = Math.max(1, ...all.map((h) => h.gold));
  const rate = wins / all.length;
  const R = 15;
  const C = 2 * Math.PI * R;
  return (
    <div className="space-y-1.5">
      {summary && (
        <div className="flex items-center gap-2 rounded border border-slate-edge bg-coal/40 p-1.5">
          <svg width="40" height="40" viewBox="0 0 40 40" role="img" aria-label={L(`Úspěšnost ${Math.round(rate * 100)} %`, `Success rate ${Math.round(rate * 100)} %`)}>
            <circle cx="20" cy="20" r={R} fill="none" stroke="#ff5f4f55" strokeWidth="5" />
            <circle cx="20" cy="20" r={R} fill="none" stroke="#e8b04a" strokeWidth="5" strokeDasharray={`${C * rate} ${C}`} transform="rotate(-90 20 20)" strokeLinecap="round" />
            <text x="20" y="24" textAnchor="middle" fontSize="11" fill="#e9dfc7" fontFamily="'BoI Icons', monospace">
              {Math.round(rate * 100)}%
            </text>
          </svg>
          <div className="grid flex-1 grid-cols-3 gap-1 text-center text-[10px]">
            <div>
              <div className="font-mono text-sm text-parchment">{all.length}</div>
              <div className="text-ash">{L('válek', 'wars')}</div>
            </div>
            <div>
              <div className="font-mono text-sm text-brass">★ {wins}</div>
              <div className="text-ash">{L('vítězství', 'victories')}</div>
            </div>
            <div>
              <div className="font-mono text-sm text-[#ffcc4d]">{fmt(best)}</div>
              <div className="text-ash">{L('nejvíc zlata', 'most gold')}</div>
            </div>
          </div>
        </div>
      )}
      <ul className="space-y-1">
        {hall.map((h) => {
          const c = h.win ? '#e8b04a' : '#e07a6e';
          const dc = DIFF_COLOR[h.difficulty] ?? STATUS.muted;
          return (
            <li key={h.at} className="rounded border border-slate-edge bg-slate-raised/40 px-1.5 py-1 text-[10px] tab:text-[11px]" style={{ boxShadow: `inset 3px 0 0 ${c}` }}>
              <div className="flex items-center gap-1.5 pl-1">
                <span className="w-4 text-center" style={{ color: c }} aria-hidden>
                  {h.win ? '★' : '✝'}
                </span>
                <span className="min-w-0 flex-1 truncate font-semibold" style={{ color: c }}>
                  {h.title}
                </span>
                {h.goal && (
                  <span className="shrink-0" style={{ color: h.goalDone ? '#e8b04a' : '#8a7a5e' }} title={`${L('Tajná zakázka', 'Secret commission')}: ${h.goal}${h.goalDone ? ' ✓' : ''}`}>
                    {h.goalDone ? '✦' : '✧'}
                  </span>
                )}
                <span className="shrink-0 rounded-full px-1.5 text-[10px]" style={{ color: dc, background: `${dc}22`, boxShadow: `inset 0 0 0 1px ${dc}55` }}>
                  {h.difficulty}
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 pl-6">
                <span className="w-12 shrink-0 font-mono text-ash">{L('den', 'day')} {h.day}</span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#0f0905]" title={`${fmt(h.gold)} ${GOLD}`}>
                  <div className="h-full rounded-full bg-[#ffcc4d]" style={{ width: `${Math.max(2, (h.gold / best) * 100)}%` }} />
                </div>
                <span className="w-16 shrink-0 text-right font-mono text-[#ffcc4d]">{fmt(h.gold)}</span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function EndingScreen() {
  const game = useGame((s) => s.game);
  if (!game.ending) return null;
  return <EndingBody key={game.seed} />;
}

function EndingBody() {
  const game = useGame((s) => s.game);
  const newGame = useGame((s) => s.newGame);
  const setScreen = useGame((s) => s.setScreen);
  const [d, setD] = useState<DifficultyId>(game.tutorial ? 'MASTER' : game.difficulty);
  const [pack, setPack] = useState<StartPackId | undefined>(undefined);
  const info = ENDING_INFO[game.ending!];
  const st = game.stats;
  const [best] = useState(() => bestToCompare(game));
  const [fresh] = useState(() => {
    const have = readAch();
    const started = Date.now() - 1000 * 60 * 60 * 24 * 7;
    // "New in this war": unlocked during the last session of play (since the war began on this device).
    return new Set(Object.keys(have).filter((k) => have[k] > Math.max(started, game.flags.startedAt ?? 0)));
  });
  const daily = game.flags.dailyDate;
  return (
    <div className="safe-fixed fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-coal/95 p-3">
      <div className="my-auto w-full max-w-3xl overflow-hidden wood rounded border-2 border-[#8a6a3a] shadow-2xl" style={{ borderTop: `3px solid ${info.win ? '#e8b04a' : '#ee5f4c'}` }}>
        <TownScene weather={game.weather} mood={info.win ? 'dawn' : 'fire'} height={110} />
        <div className="p-4 pt-1 tab:p-6 tab:pt-1">
        <div className="text-[10px] uppercase tracking-[0.3em] text-ash">{info.win ? L('Vítězství', "Victory") : L('Konec', "End")} · {dayN(Math.min(game.day, game.maxDays))}</div>
        <h1 className={cx('mt-1 font-display text-xl tab:text-3xl', info.win ? 'text-brass' : 'text-[#e07a6e]')}>{info.title}</h1>
        <p className="mt-2 font-display text-[13px] leading-relaxed text-parchment/90 tab:text-base">{game.endingText}</p>
        {game.warEnding && (
          <p className="mt-1 text-[11px] text-ash tab:text-[13px]">∞ {L('Nekonečná válka', 'Endless war')} · {L(`konec řádné války: ${ENDING_INFO[game.warEnding].title}`, `end of the regular war: ${ENDING_INFO[game.warEnding].title}`)}</p>
        )}
        {canGoEndless(game) && (
          <div data-endless-offer className="mt-3 flex flex-wrap items-center gap-3 rounded border-2 border-brass/70 bg-brass/10 p-2.5">
            <span className="text-3xl leading-none text-brass" aria-hidden>∞</span>
            <div className="min-w-[12rem] flex-1 text-[12px] leading-snug text-parchment tab:text-[13px]">
              <b className="font-display text-[14px] text-brass tab:text-base">{L('Válka nekončí — chcete pokračovat?', 'The war goes on — keep playing?')}</b>
              <div>{L(`Nekonečná válka až do ${ENDLESS_DAYS}. dne. Vítězství máte zapsané; navíc otevřete ještě jednu cestu dovedností. Konce na ${ENDLESS_DAYS}. den chtějí víc.`, `An endless war until day ${ENDLESS_DAYS}. Your victory is recorded; you may open one more skill path. Endings on day ${ENDLESS_DAYS} ask for more.`)}</div>
            </div>
            <Btn variant="brass" onClick={() => useGame.getState().run(continueEndless, 'gong')}>
              {L('∞ Pokračovat', '∞ Play on')}
            </Btn>
          </div>
        )}
        {game.secretGoal && (
          <p className="mt-1 text-[11px] tab:text-[13px]" style={{ color: game.secretGoal.done ? '#e8b04a' : '#b9a882' }}>
            {game.secretGoal.done ? '✦' : '✧'} {L('Tajná zakázka', 'Secret commission')}: <b>{SECRET_INFO[game.secretGoal.id].title}</b> · {game.secretGoal.done ? L(`splněna, +${SECRET_REWARD} zl.`, `fulfilled, +${SECRET_REWARD} g`) : L('nesplněna', 'not fulfilled')}
          </p>
        )}
        <EndingStory />
        {game.lastStand && game.lastStand.log.length > 0 && (
          <ul className="mt-2 max-h-28 space-y-0.5 overflow-y-auto text-[11px] text-[#f0b67f]">
            {game.lastStand.log.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
        )}
        <div className="mt-3 grid gap-3 sm:grid-cols-[1.4fr_1fr]">
          <div className="rounded border border-slate-edge bg-coal/40 p-2">
            <div className="mb-1 flex items-center justify-between text-[10px] uppercase tracking-wide text-ash">
              <span>{(game.legacy?.worth.length ?? 0) > 1 ? L('Jmění během války', 'Net worth during the war') : L('Pokladna během války', "Treasury during the war")}</span>
              <span className="font-mono normal-case text-[#ffcc4d]">● {fmt(game.gold)} {GOLD}</span>
            </div>
            {(game.legacy?.worth.length ?? 0) > 1 ? <WorthChart worth={game.legacy!.worth} best={best?.worth} /> : <GoldJourney ledger={game.ledger} today={game.todayLedger} gold={game.gold} />}
            {best && (
              <div className="mt-1 text-[10px] text-ash">
                {netWorth(game) > best.final ? L(`🏆 Nový rekord! Předchozí nejlepší: ${fmt(best.final)} ${GOLD} (${best.title}).`, `🏆 New record! Previous best: ${fmt(best.final)} ${GOLD} (${best.title}).`) : L(`Nejlepší válka: ${fmt(best.final)} ${GOLD} (${best.title}).`, `Best war: ${fmt(best.final)} ${GOLD} (${best.title}).`)}
              </div>
            )}
          </div>
          <div className="space-y-2 rounded border border-slate-edge bg-coal/40 p-2">
            <div className="text-[10px] uppercase tracking-wide text-ash">{L('Fronta na konci', "Front at the end")}</div>
            <FrontStrip owners={game.nodeOwner} names={nodes(game).map((n) => n.name)} />
            <div className="text-[10px] uppercase tracking-wide text-ash">{L(`Bitvy (posledních ${game.reports.length})`, `Battles (last ${game.reports.length})`)}</div>
            <BattleTally reports={game.reports} />
          </div>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-1.5 text-[11px] sm:grid-cols-5">
          {(
            [
              ['💰', L('Čisté jmění', "Net worth"), fmt(netWorth(game)), '#ffcc4d'],
              ['★', L('Nejvíc zlata', "Most gold"), fmt(st.peakGold), '#e8b04a'],
              ['📦', L('Dodávek', "Deliveries"), st.batchesDelivered, STATUS.good],
              ['☠', L('Sabotovaných', "Sabotaged"), st.sabotagedDelivered, st.sabotagedDelivered ? STATUS.bad : STATUS.muted],
              ['💥', L('Rozpadlo se', "Fell apart"), st.brittleShattered, st.brittleShattered ? STATUS.warn : STATUS.muted],
              ['🕯', L('Prodaných zpráv', "Reports sold"), st.intelSold, '#c08cff'],
              ['⚖', L('Zabaveno', "Confiscated"), st.confiscated, st.confiscated ? STATUS.bad : STATUS.muted],
              ['🌑', L('Černý trh', "Black market"), st.blackMarketSales, st.blackMarketSales ? '#c08cff' : STATUS.muted],
              ['⚔', L('Uzlů dobyto', "Nodes captured"), st.capturedNodes, STATUS.info],
              ['🎚', L('Obtížnost', "Difficulty"), DIFFICULTY[game.difficulty].name, STATUS.muted],
            ] as [string, string, string | number, string][]
          ).map(([ic, k, v, c]) => (
            <div key={k} className="flex items-center gap-1.5 rounded border border-slate-edge bg-slate-raised/60 p-1.5" style={{ borderLeft: `3px solid ${c}` }}>
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded text-sm" style={{ background: `${c}22`, color: c }}>{ic}</span>
              <div className="min-w-0">
                <div className="truncate font-mono text-sm leading-tight" style={{ color: c === STATUS.muted ? '#e9dfc7' : c }}>{v}</div>
                <div className="truncate text-[10px] text-ash">{k}</div>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-3 rounded border border-slate-edge bg-coal/40 p-2">
          <AchievementWall fresh={fresh} small />
        </div>
        {daily ? (
          <div className="mt-2 flex flex-wrap items-center gap-2 rounded border border-[#6fa8d6]/50 bg-[#6fa8d6]/10 p-2 text-[11px] text-parchment">
            <span>☀ {L(`Výzva dne ${dailyLabel(daily)}`, `Daily challenge ${dailyLabel(daily)}`)}: <b className="text-brass">{info.title}</b> · {fmt(netWorth(game))} {GOLD}</span>
            <Btn
              small
              onClick={() => {
                const t = L(`Balance of Iron · výzva ${dailyLabel(daily)} · ${info.title} · ${fmt(netWorth(game))} zl.`, `Balance of Iron · daily ${dailyLabel(daily)} · ${info.title} · ${fmt(netWorth(game))} g`);
                navigator.clipboard?.writeText(t).then(() => useGame.getState().toast(L('Výsledek zkopírován — pošlete ho kamarádům.', 'Result copied — send it to your friends.'), 'good')).catch(() => useGame.getState().toast(t, 'neutral'));
              }}
            >
              {L('⧉ Sdílet výsledek', '⧉ Share result')}
            </Btn>
          </div>
        ) : null}
        <div className="mt-3 grid gap-3 desk:grid-cols-2">
          <div>
            <h3 className="mb-1 text-[10px] uppercase tracking-wide text-ash">{L('Další válka · obtížnost', "Next war · difficulty")}</h3>
            <DifficultyPicker value={d} onChange={setD} />
            <h3 className="mb-1 mt-2 text-[10px] uppercase tracking-wide text-ash">{L('Čím začnete', 'Your start')}</h3>
            <PackPicker value={pack} onChange={setPack} />
          </div>
          <div>
            <h3 className="mb-1 text-[10px] uppercase tracking-wide text-ash">{L('Síň slávy', "Hall of fame")}</h3>
            <HallOfFame max={4} summary={false} />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Btn variant="brass" onClick={() => newGame(undefined, d, { pack })}>
            {game.tutorial ? L('Začít opravdovou válku', "Start the real war") : L('Nová válka', "New war")}
          </Btn>
          <Btn onClick={() => setScreen('title')}>{L('Hlavní menu', "Main menu")}</Btn>
          <Btn onClick={() => downloadSave(exportSave(game), L(`balance-of-iron-konec-den${game.day}.json`, `balance-of-iron-end-day${game.day}.json`))}>{L('Exportovat záznam', "Export record")}</Btn>
        </div>
        </div>
      </div>
    </div>
  );
}

function EndingStory() {
  const game = useGame((s) => s.game);
  const lines = endingStory(game);
  if (!lines.length) return null;
  return (
    <div data-ending-story className="mt-2 rounded border border-brass/30 bg-[#22160c]/80 p-2 font-display text-[12px] leading-relaxed text-parchment/90 tab:text-[14px]">
      <div className="mb-0.5 font-sans text-[10px] uppercase tracking-[0.2em] text-brass">{L('Kronika vaší války', 'The chronicle of your war')}</div>
      {lines.map((l, i) => (
        <p key={i}>{l}</p>
      ))}
    </div>
  );
}

function BattleTally({ reports }: { reports: BattleReport[] }) {
  const done = reports.filter((r) => r.outcome && r.outcome !== 'STALEMATE');
  if (done.length === 0) return <div className="text-[11px] text-ash">{L('Žádná rozhodnutá bitva.', "No decided battle.")}</div>;
  const won = (f: 'EMPIRE' | 'ALLIANCE') => done.filter((r) => (r.outcome === 'CAPTURED' ? r.attacker === f : r.attacker !== f)).length;
  const e = won('EMPIRE');
  const a = won('ALLIANCE');
  return (
    <div>
      <div className="flex h-3 overflow-hidden rounded-sm">
        <div style={{ width: `${(e / (e + a)) * 100}%`, background: CHART.EMPIRE }} />
        <div style={{ width: `${(a / (e + a)) * 100}%`, background: CHART.ALLIANCE }} />
      </div>
      <div className="mt-0.5 flex justify-between text-[10px]">
        <span style={{ color: CHART.EMPIRE }}>⚔ {e} {L('vítězství', 'victories')}</span>
        <span style={{ color: CHART.ALLIANCE }}>{a} {L('vítězství', 'victories')} ⚔</span>
      </div>
    </div>
  );
}

function downloadSave(json: string, name: string) {
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Three save slots and the "undo a day" button. */
function SlotsAndRewind({ onMsg }: { onMsg: (m: string | null) => void }) {
  const game = useGame((s) => s.game);
  const importGame = useGame((s) => s.importGame);
  const rewind = useGame((s) => s.rewind);
  const [, bump] = useState(0);
  const n = rewindCount(game);
  const allowed = canRewind(game);
  return (
    <div className="space-y-1.5">
      <div className="grid gap-1.5 sm:grid-cols-3">
        {Array.from({ length: SLOTS }, (_, i) => {
          const meta = readSlot(i + 1);
          return (
            <div key={i} data-slot={i + 1} className="rounded border border-slate-edge bg-coal/40 p-1.5">
              <div className="text-[10px] uppercase tracking-wide text-ash">{L(`Pozice ${i + 1}`, `Slot ${i + 1}`)}</div>
              <div className="truncate text-[11px] text-parchment">{meta ? L(`den ${meta.day} · ${fmt(meta.gold)} zl.`, `day ${meta.day} · ${fmt(meta.gold)} g`) : L('prázdná', 'empty')}</div>
              {meta && <div className="text-[10px] text-ash">{new Date(meta.at).toLocaleString()}</div>}
              <div className="mt-1 flex gap-1">
                <Btn
                  small
                  onClick={() => {
                    saveSlot(i + 1, game);
                    bump((x) => x + 1);
                    onMsg(L(`Uloženo do pozice ${i + 1}.`, `Saved to slot ${i + 1}.`));
                  }}
                >
                  {L('💾 Uložit', '💾 Save')}
                </Btn>
                <Btn
                  small
                  disabled={!meta}
                  onClick={() => {
                    const j = loadSlot(i + 1);
                    onMsg(j ? importGame(j) : L('Pozice je prázdná.', 'The slot is empty.'));
                  }}
                >
                  {L('🗂 Načíst', '🗂 Load')}
                </Btn>
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Btn data-rewind disabled={!allowed || n === 0} onClick={rewind} title={L('Vrátí hru na ráno předchozího dne. Pamatuje si poslední 3 dny.', 'Takes the game back to the morning of the previous day. Remembers the last 3 days.')}>
          {L(`↶ Vrátit den (${n}/${REWIND_MAX})`, `↶ Undo a day (${n}/${REWIND_MAX})`)}
        </Btn>
        {!allowed && <span className="text-[10px] text-ash">{L('Na Železné pěsti a ve výzvě dne se vracet nedá.', 'No undo on Iron Fist or in the daily challenge.')}</span>}
      </div>
    </div>
  );
}

function SetHead({ icon, color, children }: { icon: string; color: string; children: React.ReactNode }) {
  return (
    <h3 className="-mb-1 flex items-center gap-1.5 border-t border-slate-edge pt-2.5 text-[10px] font-semibold uppercase tracking-wider first:border-t-0 first:pt-0" style={{ color }}>
      <span aria-hidden>{icon}</span>
      {children}
    </h3>
  );
}

/** On/off row with a visual switch instead of "zap./vyp." button text. */
function Toggle({ icon, label, on, onClick, title }: { icon: string; label: string; on: boolean; onClick: () => void; title?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onClick}
      title={title}
      className="flex min-h-[40px] items-center gap-2 rounded border border-slate-edge bg-slate-raised/50 px-2 text-left hover:border-brass/50"
    >
      <span aria-hidden>{icon}</span>
      <span className="flex-1 text-parchment">{label}</span>
      <span className={cx('relative h-5 w-9 shrink-0 rounded-full transition-colors', on ? 'bg-[#3fd68f]' : 'bg-[#5a4128]')}>
        <span className={cx('absolute top-0.5 h-4 w-4 rounded-full bg-parchment shadow transition-[left]', on ? 'left-[18px]' : 'left-0.5')} />
      </span>
    </button>
  );
}

export function SettingsModal() {
  const show = useGame((s) => s.showSettings);
  const setShow = useGame((s) => s.setShowSettings);
  const game = useGame((s) => s.game);
  const importGame = useGame((s) => s.importGame);
  const newGame = useGame((s) => s.newGame);
  const setBriefing = useGame((s) => s.setBriefingStep);
  const muted = useGame((s) => s.muted);
  const toggleMute = useGame((s) => s.toggleMute);
  const fileRef = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [vol, setVol] = useState(sound.volume);
  const [d, setD] = useState<DifficultyId>(game.difficulty);
  const music = useGame((s) => s.music);
  const homeOnNewDay = useGame((s) => s.homeOnNewDay);
  const toggleHome = useGame((s) => s.toggleHomeOnNewDay);
  const lowFx = useGame((s) => s.lowFx);
  const toggleLowFx = useGame((s) => s.toggleLowFx);
  const toggleMusic = useGame((s) => s.toggleMusic);
  const haptic = useGame((s) => s.haptic);
  const toggleHaptic = useGame((s) => s.toggleHaptic);
  const cb = useGame((s) => s.cb);
  const toggleCb = useGame((s) => s.toggleCb);
  useGame((s) => s.lowFx);
  if (!show) return null;
  return (
    <Modal onClose={() => setShow(false)} z="z-50">
      <div className="border-b border-slate-edge bg-[#22160c] px-3 py-2 font-display text-brass">{L('Pracovna · uložení a nastavení', "Study · saving and settings")}</div>
      <div className="space-y-3 overflow-y-auto p-3 text-xs">
        <SetHead icon="💾" color="#6fa8d6">{L('Uložená hra', "Saved game")}</SetHead>
        <p className="text-ash">{L('Hra se ukládá automaticky do prohlížeče po každé akci. Pro přenos mezi zařízeními exportujte pozici do souboru JSON.', "The game saves automatically in the browser after every action. To move between devices, export the position to a JSON file.")}</p>
        <div className="flex flex-wrap gap-2">
          <Btn variant="brass" onClick={() => downloadSave(exportSave(game), L(`balance-of-iron-den${game.day}.json`, `balance-of-iron-day${game.day}.json`))}>
            {L('⤓ Exportovat pozici', "⤓ Export position")}
          </Btn>
          <Btn
            onClick={() => {
              navigator.clipboard
                ?.writeText(exportSave(game))
                .then(() => setErr(L('Pozice zkopírována do schránky.', "Position copied to the clipboard.")))
                .catch(() => setErr(L('Schránka není dostupná — použijte export do souboru.', "Clipboard unavailable — use export to file.")));
            }}
          >
            {L('⧉ Kopírovat pozici', "⧉ Copy position")}
          </Btn>
          <Btn onClick={() => fileRef.current?.click()}>{L('⤒ Importovat pozici', "⤒ Import position")}</Btn>

          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const text = await f.text();
              setErr(importGame(text));
              e.target.value = '';
            }}
          />
        </div>
        {err && <p className="text-empire">{err}</p>}
        <SlotsAndRewind onMsg={setErr} />
        <SetHead icon="🔊" color="#46d690">{L('Zvuk a ovládání', "Sound and controls")}</SetHead>
        <div className="flex items-center justify-between gap-2 rounded border border-slate-edge px-2 py-1">
          <span className="text-ash">{L('Jazyk · hra se znovu načte (rozehraná hra zůstane)', 'Language · the game reloads (your game in progress is kept)')}</span>
          <LangSwitch />
        </div>
        <div className="grid gap-1.5 sm:grid-cols-2">
          <Toggle icon="🔊" label={L("Zvuk", "Sound")} on={!muted} onClick={toggleMute} />
          <Toggle icon="🎵" label={L("Hudba", "Music")} on={music} onClick={toggleMusic} />
          {haptics.supported && <Toggle icon="📳" label={L("Vibrace", "Vibration")} on={haptic} onClick={toggleHaptic} title={L("Krátké zavibrování při bitvě, dobytí uzlu, hotové výrobě a chybě", "A short vibration on battles, captured nodes, finished production and errors")} />}
          <Toggle icon="🗺" label={L('Nový den začít na Mapě', 'Start each day on the Map')} on={homeOnNewDay} onClick={toggleHome} title={L('Po ukončení dne hra přepne na Mapu, kde je zpravodaj z fronty a hlášení z bitvy.', 'After you end the day the game switches to the Map with the front news and the battle report.')} />
          <Toggle icon="🪶" label={L("Úsporné efekty", "Low effects")} on={lowFx} onClick={toggleLowFx} title={L("Vypne animace — pomůže, pokud se obraz trhá nebo hra seká", "Turns off animations — helps if the picture tears or the game stutters")} />
          <Toggle icon="👁" label={L('Barvy pro barvoslepé', 'Colour-blind palette')} on={cb} onClick={toggleCb} title={L('Zelenou (dobré) posune do modré, aby se nepletla s červenou (špatné). Pomůže při červeno-zelené barvosleposti.', 'Shifts green (good) towards blue so it is not confused with red (bad). Helps with red-green colour blindness.')} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex min-w-[180px] flex-1 items-center gap-2 text-ash">
            {L('🔉 Hlasitost', "🔉 Volume")}
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={vol}
              onChange={(e) => {
                const v = Number(e.target.value);
                setVol(v);
                sound.setVolume(v);
              }}
              className="flex-1 accent-[#e8b04a]"
            />
          </label>
          <Btn small onClick={() => sound.play('hammer')}>
            {L('▶ test', "▶ test")}
          </Btn>
          <Btn small onClick={() => useGame.getState().setShowKeys(true)} title={L("Přehled klávesových zkratek (klávesa ?)", "Keyboard shortcuts (key ?)")}>
            {L('⌨ Zkratky', "⌨ Shortcuts")}
          </Btn>
        </div>
        <div>
          <SetHead icon="🎚" color="#ffae3d">
            {L('Obtížnost nové hry · současná', 'Difficulty of a new game · current')}: {DIFFICULTY[game.difficulty].name}
          </SetHead>
          <DifficultyPicker value={d} onChange={setD} />
        </div>
        <SetHead icon="🧭" color="#c08cff">{L('Hra', "Game")}</SetHead>
        <div className="flex flex-wrap gap-2">
          <Btn
            onClick={() => {
              setBriefing(0);
              setShow(false);
            }}
          >
            {L('Znovu spustit briefing', "Replay the briefing")}
          </Btn>
          <Btn
            onClick={() => {
              setShow(false);
              useGame.getState().setScreen('title');
            }}
          >
            {L('Hlavní menu', "Main menu")}
          </Btn>
          {confirm ? (
            <Btn variant="danger" onClick={() => newGame(undefined, d)}>
              {L('Opravdu zahodit současnou hru?', "Really discard the current game?")}
            </Btn>
          ) : (
            <Btn variant="danger" onClick={() => setConfirm(true)}>
              {L('Nová hra', "New game")}
            </Btn>
          )}
        </div>
        <div>
          <SetHead icon="🏆" color="#e8b04a">{L('Síň slávy', "Hall of fame")}</SetHead>
          <HallOfFame />
        </div>
        <p className="text-[10px] text-ash">
          {L('Seed kampaně', 'Campaign seed')}: {game.seed} · {L('klávesové zkratky ukáže klávesa ?', 'press ? for keyboard shortcuts')}
        </p>
      </div>
    </Modal>
  );
}

const BRIEFING = [
  {
    title: L('Vítejte v Železném Brodě', "Welcome to Ironford"),
    text: L('Zdědili jste manufakturu U Kovadliny ve svobodném městě mezi dvěma válčícími mocnostmi — karmínovým Severním impériem a měděnou Svobodnou aliancí. Máte 45 dní. Kujte pro obě strany, ale nikdy nedovolte, aby jedna vyhrála: dobytí hlavního města znamená konec vaší neutrality.', "You have inherited the Anvil manufactory in a free city between two warring powers — the crimson Northern Empire and the copper Free Alliance. You have 45 days. Forge for both sides, but never let one win: the fall of a capital means the end of your neutrality."),
    view: 'map' as const,
  },
  {
    title: L('1 · Taktická mapa', "1 · Tactical map"),
    text: L('Fronta postupuje vícedenními operacemi po fázích (Průzkum → Přechod → Udržení…). Každá fáze zvýhodňuje jiné vybavení. Ukazatel přetahované ukazuje, kdo vyhrává: nad +15 útočník dobude uzel, pod −15 obránce útok odrazí.', "The front advances in multi-day operations, phase by phase (Recon → Crossing → Hold…). Each phase favours different equipment. The tug-of-war meter shows who is winning: above +15 the attacker takes the node, below −15 the defender repels the attack."),
    view: 'map' as const,
  },
  {
    title: L('2 · Manufaktura', '2 · Manufactory'),
    text: L('Čtyři dílny vyrábějí 12 výrobků. U receptu vidíte jeho účinnost pro dnešní fázi bitvy. Volíte kvalitu (Mistrovská = vyšší cena a důvěra) a případně skrytou sabotáž. Sabotovaná šarže se prodává za plnou cenu… dokud ji někdo neodhalí.', "Four workshops make 12 products. Each recipe shows its effectiveness for today's battle phase. You choose quality (Masterwork = higher price and trust) and possibly hidden sabotage. A sabotaged batch sells at full price… until someone uncovers it."),
    view: 'workshop' as const,
  },
  {
    title: L('3 · Audienční síň', "3 · Audience Hall"),
    text: L('Generál Vane a komisařka Lyra vypisují zakázky. Podepsané zakázky musíte splnit, jinak ztratíte důvěru. Expresní poptávky z fronty platí +50 %. Zde také prodáváte zpravodajství a kupujete válečné dluhopisy. Důvěra 0 = poprava.', "General Vane and Commissioner Lyra issue orders. You must fulfil signed orders or lose trust. Express requests from the front pay +50 %. Here you also sell intelligence and buy war bonds. Trust 0 = execution."),
    view: 'diplomacy' as const,
  },
  {
    title: L('4 · Správa', "4 · Management"),
    text: L('Nakupujte suroviny (ceny se hýbou podle toho, kdo drží doly a pánve), v kolonce Dovednosti si zvolte styl hry. Každý večer platíte mzdy — záporná pokladna znamená bankrot. Pak stiskněte „Ukončit den“.', "Buy materials (prices move with who holds the mines and basins), pick your play style in the Skills tab. Every evening you pay wages — a negative treasury means bankruptcy. Then press \"End day\"."),
    view: 'management' as const,
  },
  {
    title: L('Cesty k vítězství', "Paths to victory"),
    text: L('Přežijte 25 dní s manufakturou, která vydělává, a vyhrajete. Kdo jen odklikává dny, nechá válku padnout na jednu stranu. Magnát: 15 000 zl. jmění na konci války. Architekt míru: vysajte obě pokladny pod 300 zl. s frontou na Kamenném mostě. Stínový vládce: důvěra ≥ 90 u obou a dluhopisy za 9 000 zl. A pokud vás odhalí obě strany najednou… připravte si sklad na poslední vzdor.', "Survive 25 days with a manufactory that earns and you win. Whoever just clicks through the days lets the war fall to one side. Magnate: 15,000 g net worth at the end of the war. Architect of peace: drain both treasuries below 300 g with the front at the Stone Bridge. Shadow ruler: trust ≥ 90 with both and bonds worth 9,000 g. And if both sides expose you at once… get your warehouse ready for a last stand."),
    view: 'map' as const,
  },
];

const VIEW_ICON = { map: '🗺', workshop: '⚒', diplomacy: '⚖', management: '📜' } as const;

export function Briefing() {
  const step = useGame((s) => s.briefingStep);
  const setStep = useGame((s) => s.setBriefingStep);
  const setView = useGame((s) => s.setView);
  const game = useGame((s) => s.game);
  if (step < 0) return null;
  const b = BRIEFING[step];
  const sec = SECTION[b.view];
  const last = step === BRIEFING.length - 1;
  const go = (n: number) => {
    if (n >= BRIEFING.length) {
      setStep(-1);
      setView('map');
      return;
    }
    setStep(n);
    setView(BRIEFING[n].view);
  };
  return (
    <div className="safe-bottom pointer-events-none fixed inset-x-0 bottom-0 z-[55] flex justify-center p-2 tab:p-4">
      <div className="pointer-events-auto w-full max-w-xl overflow-hidden rounded-md border bg-[#24180d]/95 shadow-2xl shadow-black" style={{ borderColor: `${sec.color}99`, boxShadow: `inset 0 3px 0 ${sec.color}` }}>
        {step === 0 && <TownScene weather="CLEAR" mood="night" height={70} />}
        <div className="p-3">
        <div className="flex items-center gap-2">
          {step > 0 && (
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded text-base" style={{ background: `${sec.color}26`, color: sec.color }} aria-hidden>
              {VIEW_ICON[b.view]}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <h3 className="font-display text-sm tab:text-base" style={{ color: step > 0 ? sec.color : '#e8b04a' }}>
              {b.title}
            </h3>
          </div>
          <span className="flex shrink-0 gap-1" aria-label={L(`Krok ${step + 1} z ${BRIEFING.length}`, `Step ${step + 1} of ${BRIEFING.length}`)}>
            {BRIEFING.map((x, i) => (
              <span key={i} className="h-1.5 w-4 rounded-full" style={{ background: i <= step ? SECTION[x.view].color : '#6b4e2c', opacity: i === step ? 1 : i < step ? 0.55 : 1 }} />
            ))}
          </span>
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-parchment/90 tab:text-[13px]">{b.text}</p>
          {step === 0 && game.scenario && (
            <div className="mt-2 rounded border px-2 py-1.5" style={{ borderColor: FACTION_INFO[game.scenario.favored].color }}>
              <div className="font-display text-[12px] tab:text-sm" style={{ color: FACTION_INFO[game.scenario.favored].color }}>
                {L('Situace', 'Situation')}: {game.scenario.title}
              </div>
              <p className="text-[11px] leading-snug text-parchment/95 tab:text-xs">{game.scenario.text}</p>
              <p className="mt-0.5 text-[10px] text-brass">{L(`Když nebudete jednat, ${FACTION_INFO[game.scenario.favored].short} válku vyhraje. Posilujte slabšího.`, `If you don't act, ${FACTION_INFO[game.scenario.favored].short} will win the war. Strengthen the weaker side.`)}</p>
            </div>
          )}
        <div className="mt-2 flex justify-end gap-2">
          <Btn small onClick={() => setStep(-1)}>
            {L('Přeskočit', "Skip")}
          </Btn>
          {step > 0 && (
            <Btn small onClick={() => go(step - 1)}>
              {L('Zpět', "Back")}
            </Btn>
          )}
          <Btn small variant="brass" onClick={() => go(step + 1)}>
            {last ? L('Do práce!', "To work!") : L('Další', "Next")}
          </Btn>
        </div>
        </div>
      </div>
    </div>
  );
}

export function Toasts() {
  const toasts = useGame((s) => s.toasts);
  // Click-through on purpose: a toast must never block a button underneath it.
  return (
    <div className="pointer-events-none fixed inset-x-0 top-11 z-[70] mx-auto flex w-[min(calc(var(--app-w,100vw)*0.86),340px)] flex-col gap-1 tab:top-14" style={{ marginTop: 'var(--sat)' }} aria-live="polite">
      {toasts.slice(-2).map((t) => {
        const c = t.tone === 'bad' ? '#ff5f4f' : t.tone === 'good' ? '#3fd68f' : '#6fa8d6';
        return (
          <div
            key={t.id}
            className="flex animate-[toastIn_.18s_ease-out] items-center gap-2 rounded-lg px-2 py-1.5 text-[11px] leading-snug text-parchment tab:text-xs"
            style={{
              background: `linear-gradient(90deg, ${c}30, #24180df2 40%)`,
              boxShadow: `0 0 0 1px #0d0804, 0 0 0 2px ${c}aa, 0 0 18px -4px ${c}, 0 8px 16px -6px #000`,
              backdropFilter: 'blur(4px)',
            }}
          >
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-[12px] font-bold text-coal" style={{ background: `radial-gradient(circle at 35% 30%, #fff, ${c} 55%)`, boxShadow: `0 0 8px ${c}` }}>
              {t.tone === 'bad' ? '⚠' : t.tone === 'good' ? '✓' : '•'}
            </span>
            <span className="line-clamp-2">{t.text}</span>
            {(t.count ?? 1) > 1 && <span className="ml-auto shrink-0 self-start rounded-full bg-white/10 px-1.5 font-mono text-[10px]">×{t.count}</span>}
          </div>
        );
      })}
    </div>
  );
}

export function LastStandBanner() {
  const game = useGame((s) => s.game);
  if (!game.lastStand || game.ending) return null;
  return (
    <div className="shrink-0 border-b-2 border-empire bg-empire/30 px-2 font-semibold py-1 text-center text-[11px] text-[#f3c0b8] tab:text-xs">
      {L(
        `⚔ POSLEDNÍ VZDOR · den ${game.lastStand.day}/3 · hradby dílny ${Math.round(game.lastStand.wallHp)} % · bráníte se zásobami ze skladu (${game.stock.reduce((a, l) => a + l.qty, 0)} ks) a ${game.guards} strážemi`,
        `⚔ LAST STAND · day ${game.lastStand.day}/3 · workshop walls ${Math.round(game.lastStand.wallHp)} % · you defend with stock from the warehouse (${game.stock.reduce((a, l) => a + l.qty, 0)} pcs) and ${game.guards} guards`,
      )}
    </div>
  );
}
