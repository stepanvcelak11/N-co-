import { useEffect, useRef, useState } from 'react';
import { sound } from '../audio/soundEngine';
import { COACH } from '../tutorial/coach';
import { useGame } from '../store/gameStore';
import { cx } from './ui';
import { L } from '../i18n';

/** Floating guide for the trial game. Highlights the element it talks about and
 *  advances by itself once the player has done what it asked. */
export function Coach() {
  const game = useGame((s) => s.game);
  const view = useGame((s) => s.view);
  const dayReport = useGame((s) => s.dayReport);
  const step = useGame((s) => s.coachStep);
  const min = useGame((s) => s.coachMin);
  const setStep = useGame((s) => s.setCoachStep);
  const setMin = useGame((s) => s.setCoachMin);
  const screen = useGame((s) => s.screen);
  const journal = useGame((s) => s.showJournal);
  const active = !!game.tutorial && screen === 'game' && !game.ending && step < COACH.length;
  const cur = active ? COACH[step] : undefined;
  const ctx = { game, view, dayReport, journal };
  const target = cur?.target?.(ctx);
  const isDone = !!cur?.done?.(ctx);
  const box = useRef<HTMLDivElement>(null);
  const [right, setRight] = useState(false);
  /** Bottom corners would cover something clickable: sit at the top instead. */
  const [top, setTop] = useState(false);

  // Auto-advance once the objective is met.
  useEffect(() => {
    if (!cur || !isDone) return;
    const t = setTimeout(() => {
      sound.play('coins');
      setStep(step + 1);
    }, 700);
    return () => clearTimeout(t);
  }, [cur, isDone, step, setStep]);

  // Highlight the element being talked about.
  useEffect(() => {
    if (min) return;
    let els: Element[] = [];
    const apply = () => {
      els.forEach((e) => e.classList.remove('tut-hl'));
      if (!target) return;
      els = [...document.querySelectorAll(`[data-tut="${target}"]`)];
      els.forEach((e) => e.classList.add('tut-hl'));
      const vis = els.find((e) => (e as HTMLElement).offsetParent !== null);
      vis?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };
    apply();
    // Keep the guide out of the way of the thing it points at.
    // Avoid the highlighted target and every button of an open dialog (day report, event).
    const dodge = () => {
      const b = box.current?.getBoundingClientRect();
      if (!b) return;
      const avoid = [...els, ...document.querySelectorAll('[role="dialog"] button')];
      const count = (l: number, t: number) =>
        avoid.filter((e) => {
          const r = e.getBoundingClientRect();
          if (!r.width) return false;
          return r.left < l + b.width && r.right > l && r.top < t + b.height && r.bottom > t;
        }).length;
      const LX = 8;
      const R = window.innerWidth - 8 - b.width;
      const B = window.innerHeight - 8 - b.height;
      const T = 48; // below the top bar
      // Prefer bottom-left, then bottom-right, top-left, top-right; else the least covering corner.
      const spots: [boolean, boolean, number][] = [
        [false, false, count(LX, B)],
        [true, false, count(R, B)],
        [false, true, count(LX, T)],
        [true, true, count(R, T)],
      ];
      const best = spots.find((x) => x[2] === 0) ?? [...spots].sort((a, c) => a[2] - c[2])[0];
      setRight(best[0]);
      setTop(best[1]);
    };
    dodge();
    const iv = setInterval(dodge, 400);
    const obs = new MutationObserver(() => {
      if (els.some((e) => !e.isConnected) || !els.length) apply();
    });
    obs.observe(document.body, { childList: true, subtree: true });
    return () => {
      obs.disconnect();
      clearInterval(iv);
      setRight(false);
      setTop(false);
      els.forEach((e) => e.classList.remove('tut-hl'));
    };
  }, [target, min, view, journal]);

  if (!cur) return null;
  if (min)
    return (
      <button
        type="button"
        onClick={() => setMin(false)}
        className="safe-m fixed bottom-2 left-2 z-[45] flex min-h-[40px] items-center gap-2 rounded-full border border-brass/70 bg-[#24180d] px-3 text-xs text-brass shadow-lg shadow-black"
      >
        <span className="grid h-6 w-6 place-items-center rounded-full bg-brass font-display text-coal">H</span>
        {L('Průvodce', 'Guide')} · {step + 1}/{COACH.length} ▴
      </button>
    );
  return (
    <div
      ref={box}
      className={cx(
        'safe-m fixed z-[45] w-[300px] rounded-lg tab:w-[360px] border border-brass/70 bg-[#24180d] shadow-2xl shadow-black',
        top ? 'top-12' : 'bottom-2 tab:bottom-3',
        right ? 'right-2 tab:right-3' : 'left-2 tab:left-3',
      )}
    >
      <div className="flex items-center gap-2 border-b border-slate-edge px-2.5 py-1.5">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brass font-display text-sm text-coal" title={L('Mistr Hollis', 'Master Hollis')}>
          H
        </span>
        <div className="min-w-0 flex-1">
          {cur.day && <div className="text-[10px] uppercase tracking-widest text-ash">{L(`Den ${cur.day} z 5 s průvodcem`, `Day ${cur.day} of 5 with the guide`)}</div>}
          <div className="truncate font-display text-[13px] text-brass tab:text-sm">{cur.title}</div>
          <div className="mt-0.5 flex gap-[2px]">
            {COACH.map((_, i) => (
              <span key={i} className={cx('h-1 flex-1 rounded-full', i < step ? 'bg-brass' : i === step ? 'bg-brass/60' : 'bg-slate-edge')} />
            ))}
          </div>
        </div>
        <button type="button" className="grid h-8 w-8 place-items-center text-ash hover:text-parchment" onClick={() => setMin(true)} title={L("Sbalit", "Collapse")} aria-label={L("Sbalit", "Collapse")}>
          ▾
        </button>
      </div>
      <p className="max-h-[calc(var(--app-h,100vh)*0.32)] overflow-y-auto px-2.5 py-2 text-[11px] leading-relaxed text-parchment/95 tab:text-[13px]">{cur.text(ctx)}</p>
      <div className="flex items-center gap-1.5 border-t border-slate-edge px-2 py-1.5">
        {cur.done ? (
          <span className={cx('flex-1 text-[10px]', isDone ? 'text-[#7fd1c6]' : 'text-ash')}>{isDone ? L('✓ Hotovo!', '✓ Done!') : L('◌ Čekám, až to uděláte…', "◌ Waiting for you to do it…")}</span>
        ) : (
          <span className="flex-1" />
        )}
        {step > 0 && (
          <button type="button" className="min-h-[34px] rounded px-2 text-[11px] text-ash hover:text-parchment" onClick={() => setStep(step - 1)}>
            {L('Zpět', "Back")}
          </button>
        )}
        <button
          type="button"
          className={cx('min-h-[34px] rounded px-3 text-[11px]', cur.done ? 'border border-slate-edge text-ash hover:text-parchment' : 'bg-brass font-semibold text-coal')}
          onClick={() => setStep(step + 1)}
        >
          {cur.done ? L('Přeskočit', "Skip") : step === COACH.length - 1 ? L('Rozumím', "Got it") : L('Pokračovat', "Continue")}
        </button>
        <button type="button" className="min-h-[34px] rounded px-1.5 text-[11px] text-ash hover:text-empire" title={L("Ukončit průvodce", "End the guide")} aria-label={L("Ukončit průvodce", "End the guide")} onClick={() => setStep(COACH.length)}>
          ✕
        </button>
      </div>
    </div>
  );
}
