import { useEffect, useRef, useState } from 'react';
import { sound } from '../audio/soundEngine';
import { COACH } from '../tutorial/coach';
import { useGame } from '../store/gameStore';
import { cx } from './ui';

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
    if (!target || min) return;
    let els: Element[] = [];
    const apply = () => {
      els.forEach((e) => e.classList.remove('tut-hl'));
      els = [...document.querySelectorAll(`[data-tut="${target}"]`)];
      els.forEach((e) => e.classList.add('tut-hl'));
      const vis = els.find((e) => (e as HTMLElement).offsetParent !== null);
      vis?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };
    apply();
    // Keep the guide out of the way of the thing it points at.
    const dodge = () => {
      const b = box.current?.getBoundingClientRect();
      if (!b) return;
      const hit = els.some((e) => {
        const r = e.getBoundingClientRect();
        if (!r.width) return false;
        const leftBox = { l: 8, r: 8 + b.width, t: b.top, btm: b.bottom };
        return r.left < leftBox.r && r.right > leftBox.l && r.top < leftBox.btm && r.bottom > leftBox.t;
      });
      setRight(hit);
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
      els.forEach((e) => e.classList.remove('tut-hl'));
    };
  }, [target, min, view, journal]);

  if (!cur) return null;
  if (min)
    return (
      <button
        type="button"
        onClick={() => setMin(false)}
        className="fixed bottom-2 left-2 z-[45] flex min-h-[40px] items-center gap-2 rounded-full border border-brass/70 bg-[#14171d] px-3 text-xs text-brass shadow-lg shadow-black"
      >
        <span className="grid h-6 w-6 place-items-center rounded-full bg-brass font-display text-coal">H</span>
        Průvodce · {step + 1}/{COACH.length} ▴
      </button>
    );
  return (
    <div
      ref={box}
      className={cx(
        'fixed bottom-2 z-[45] w-[300px] rounded-lg tab:w-[360px] border border-brass/70 bg-[#14171d] shadow-2xl shadow-black tab:bottom-3',
        right ? 'right-2 tab:right-3' : 'left-2 tab:left-3',
      )}
    >
      <div className="flex items-center gap-2 border-b border-slate-edge px-2.5 py-1.5">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brass font-display text-sm text-coal" title="Mistr Hollis">
          H
        </span>
        <div className="min-w-0 flex-1">
          {cur.day && <div className="text-[9px] uppercase tracking-widest text-ash">Den {cur.day} z 5 s průvodcem</div>}
          <div className="truncate font-display text-[13px] text-brass tab:text-sm">{cur.title}</div>
          <div className="mt-0.5 flex gap-[2px]">
            {COACH.map((_, i) => (
              <span key={i} className={cx('h-1 flex-1 rounded-full', i < step ? 'bg-brass' : i === step ? 'bg-brass/60' : 'bg-slate-edge')} />
            ))}
          </div>
        </div>
        <button type="button" className="grid h-8 w-8 place-items-center text-ash hover:text-parchment" onClick={() => setMin(true)} title="Sbalit" aria-label="Sbalit">
          ▾
        </button>
      </div>
      <p className="max-h-[32vh] overflow-y-auto px-2.5 py-2 text-[11px] leading-relaxed text-parchment/95 tab:text-[13px]">{cur.text(ctx)}</p>
      <div className="flex items-center gap-1.5 border-t border-slate-edge px-2 py-1.5">
        {cur.done ? (
          <span className={cx('flex-1 text-[10px]', isDone ? 'text-[#7fd1c6]' : 'text-ash')}>{isDone ? '✓ Hotovo!' : '◌ Čekám, až to uděláte…'}</span>
        ) : (
          <span className="flex-1" />
        )}
        {step > 0 && (
          <button type="button" className="min-h-[34px] rounded px-2 text-[11px] text-ash hover:text-parchment" onClick={() => setStep(step - 1)}>
            Zpět
          </button>
        )}
        <button
          type="button"
          className={cx('min-h-[34px] rounded px-3 text-[11px]', cur.done ? 'border border-slate-edge text-ash hover:text-parchment' : 'bg-brass font-semibold text-coal')}
          onClick={() => setStep(step + 1)}
        >
          {cur.done ? 'Přeskočit' : step === COACH.length - 1 ? 'Rozumím' : 'Pokračovat'}
        </button>
        <button type="button" className="min-h-[34px] rounded px-1.5 text-[11px] text-ash hover:text-empire" title="Ukončit průvodce" aria-label="Ukončit průvodce" onClick={() => setStep(COACH.length)}>
          ✕
        </button>
      </div>
    </div>
  );
}
