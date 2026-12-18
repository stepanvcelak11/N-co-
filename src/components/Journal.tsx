import { DeedList, EndingPaths } from './Legacy';
import { useState } from 'react';
import { dayChecklist, warTension } from '../engine/advisor';
import { overviewLines, strength, type Line } from '../engine/overview';
import { FACTION_INFO } from '../engine/campaign';
import type { Faction, GameState } from '../engine/types';
import { useGame } from '../store/gameStore';
import { CHART } from '../art/charts';
import { Btn, Modal, Seg, cx, fmt } from './ui';
import { ledgerLook } from './ledgerIcon';
import { KIND_STYLE } from '../theme';
import { L } from '../i18n';

type Tab = 'overview' | 'plan' | 'done' | 'paths';

const NOTE_IDEAS = (g: GameState): string[] => {
  const weak: Faction = strength(g, 'EMPIRE') < strength(g, 'ALLIANCE') ? 'EMPIRE' : 'ALLIANCE';
  return [
    L(`Podepsat zakázku pro ${FACTION_INFO[weak].short}`, `Sign an order for ${FACTION_INFO[weak].short}`),
    L('Dokoupit železo, než zdraží', "Buy iron before it gets dearer"),
    L('Naučit se další dovednost', 'Learn another skill'),
    L('Prodat zprávy na Pultu zpravodajství', "Sell reports at the Intelligence desk"),
  ];
};

const TONE: Record<NonNullable<Line['tone']>, string> = {
  danger: 'border-empire/60 bg-empire/10 text-[#f3c0b8]',
  warn: 'border-warn/50 bg-warn/10 text-[#f5cf9f]',
  good: 'border-alliance/60 bg-alliance/10 text-[#a9e0cf]',
  info: 'border-slate-edge bg-coal/40 text-parchment/90',
};

function Lines({ lines, empty }: { lines: Line[]; empty: string }) {
  if (!lines.length) return <p className="px-1 py-1 text-[11px] italic text-ash tab:text-xs">{empty}</p>;
  return (
    <ul className="flex flex-col gap-1">
      {lines.map((l, i) => (
        <li key={i} className={cx('flex gap-1.5 rounded border px-2 py-1 text-[11px] leading-snug tab:text-xs', TONE[l.tone ?? 'info'])}>
          <span className="shrink-0">{l.icon}</span>
          <span>{l.text}</span>
        </li>
      ))}
    </ul>
  );
}

export function JournalModal() {
  const open = useGame((s) => s.showJournal);
  const setOpen = useGame((s) => s.setShowJournal);
  const game = useGame((s) => s.game);
  const addNote = useGame((s) => s.addNote);
  const toggleNote = useGame((s) => s.toggleNote);
  const removeNote = useGame((s) => s.removeNote);
  const [tab, setTab] = useState<Tab>('overview');
  const [draft, setDraft] = useState('');
  if (!open) return null;
  const { todo, running } = overviewLines(game);
  const notes = game.notes ?? [];
  const t = warTension(game);
  const days = [game.day, game.day - 1, game.day - 2, game.day - 3].filter((d) => d >= 1);
  const submit = () => {
    addNote(draft);
    setDraft('');
  };
  return (
    <Modal onClose={() => setOpen(false)} wide z="z-40">
      <div className="flex items-center gap-2 border-b border-slate-edge px-3 py-2">
        <span className="text-lg">📖</span>
        <h2 className="flex-1 font-display text-base tracking-wide text-brass tab:text-lg">{L('Zápisník', 'Journal')} · {L('den', 'day')} {Math.min(game.day, game.maxDays)}</h2>
        <button type="button" className="grid h-8 w-8 place-items-center text-ash hover:text-parchment" onClick={() => setOpen(false)} title={L("Zavřít (J)", "Close (J)")} aria-label={L("Zavřít (J)", "Close (J)")}>
          ✕
        </button>
      </div>
      <div className="border-b border-slate-edge px-3 py-1.5">
        <Seg<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'overview', label: `${L('Na stole', 'On the table')}${todo.length ? ` (${todo.length})` : ''}` },
            { value: 'plan', label: <span data-tut="journal-plan">{`${L('Můj plán', 'My plan')}${notes.filter((n) => !n.done).length ? ` (${notes.filter((n) => !n.done).length})` : ''}`}</span> },
            { value: 'done', label: L('Co se stalo', "What happened") },
            { value: 'paths', label: <span data-journal-paths>{L('⚑ Cesty ke konci', '⚑ Paths to the end')}</span> },
          ]}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {tab === 'overview' && (
          <div className="grid gap-3 tab:grid-cols-2">
            <section>
              <h3 className="mb-1 text-[10px] uppercase tracking-widest text-ash">{L('Čeká na vás', "Waiting for you")}</h3>
              <Lines lines={todo} empty={L("Nic naléhavého. Můžete klidně ukončit den.", "Nothing urgent. You can safely end the day.")} />
              <h3 className="mb-1 mt-3 text-[10px] uppercase tracking-widest text-ash">{L('Válka', "War")}</h3>
              <StrengthBar game={game} note={t.threatened ? t.text : ""} />
            </section>
            <section>
              <h3 className="mb-1 text-[10px] uppercase tracking-widest text-ash">{L('Rozběhnuté', "Running")}</h3>
              <Lines lines={running} empty={L("Žádná výroba ani podepsaná zakázka. Dílny stojí!", "No production and no signed order. The workshops are idle!")} />
              {notes.some((n) => !n.done) && (
                <>
                  <h3 className="mb-1 mt-3 text-[10px] uppercase tracking-widest text-ash">{L('Z vašeho plánu', "From your plan")}</h3>
                  <Lines lines={notes.filter((n) => !n.done).map((n) => ({ icon: '☐', text: n.text }))} empty="" />
                </>
              )}
            </section>
          </div>
        )}
        {tab === 'paths' && (
          <div className="grid gap-3 tab:grid-cols-2">
            <section>
              <h3 className="mb-1 text-[10px] uppercase tracking-widest text-ash">{L('Jak může válka skončit', 'How the war can end')}</h3>
              <EndingPaths game={game} />
            </section>
            <section>
              <h3 className="mb-1 text-[10px] uppercase tracking-widest text-ash">{L('Ohlasy z fronty', 'Word from the front')}</h3>
              <DeedList game={game} />
            </section>
          </div>
        )}
        {tab === 'plan' && (
          <div className="flex flex-col gap-2">
            <p className="text-[11px] text-ash tab:text-xs">{L('Poznamenejte si, co chcete udělat. Zápisník si to pamatuje i po zavření hry.', "Note down what you want to do. The journal remembers it even after you close the game.")}</p>
            <form
              className="flex gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <input
                data-tut="journal-add"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={L("Např. zítra dodat kuše Alianci…", "E.g. deliver crossbows to the Alliance tomorrow…")}
                maxLength={140}
                className="min-h-[36px] min-w-0 flex-1 rounded border border-slate-edge bg-coal px-2 text-sm text-parchment placeholder:text-ash focus:border-brass focus:outline-none"
              />
              <Btn variant="brass" onClick={submit} disabled={!draft.trim()}>
                {L('Přidat', "Add")}
              </Btn>
            </form>
            <div className="flex flex-wrap gap-1">
              {NOTE_IDEAS(game).map((idea) => (
                <button key={idea} type="button" onClick={() => addNote(idea)} className="rounded-full border border-slate-edge px-2 py-0.5 text-[10px] text-ash hover:border-brass hover:text-parchment tab:text-[11px]">
                  + {idea}
                </button>
              ))}
            </div>
            {notes.length === 0 ? (
              <p className="py-3 text-center text-xs italic text-ash">{L('Plán je zatím prázdný.', "The plan is empty so far.")}</p>
            ) : (
              <ul className="flex flex-col gap-1">
                {[...notes].sort((a, b) => Number(a.done) - Number(b.done) || b.id - a.id).map((n) => (
                  <li key={n.id} className="flex items-center gap-2 rounded border border-slate-edge bg-coal/40 px-2 py-1">
                    <button type="button" onClick={() => toggleNote(n.id)} className={cx('grid h-7 w-7 shrink-0 place-items-center rounded border', n.done ? 'border-alliance bg-alliance/30 text-parchment' : 'border-slate-edge text-ash')} title={L("Hotovo", "Done")} aria-label={L("Hotovo", "Done")}>
                      {n.done ? '✓' : ''}
                    </button>
                    <span className={cx('flex-1 text-xs tab:text-sm', n.done && 'text-ash line-through')}>{n.text}</span>
                    <span className="text-[10px] text-ash">{L('den', 'day')} {n.day}</span>
                    <button type="button" onClick={() => removeNote(n.id)} className="grid h-7 w-7 place-items-center text-ash hover:text-empire" title={L("Smazat", "Delete")} aria-label={L("Smazat", "Delete")}>
                      🗑
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {tab === 'done' && (
          <div className="flex flex-col gap-3">
            {days.map((d) => {
              const ledger = d === game.day ? game.todayLedger : game.ledger.find((l) => l.day === d);
              const chron = game.chronicle.filter((c) => c.day === d);
              if (!ledger?.items.length && !chron.length) return null;
              return (
                <section key={d}>
                  <h3 className="mb-1 flex items-baseline gap-2 text-[10px] uppercase tracking-widest text-ash">
                    {d === game.day ? L('Dnes', 'Today') : `${L('Den', 'Day')} ${d}`}
                    {ledger && (ledger.income || ledger.expenses) ? (
                      <span className="font-mono normal-case tracking-normal">
                        <span className="text-[#7fd1c6]">+{fmt(ledger.income)}</span> / <span className="text-[#e59a8f]">−{fmt(ledger.expenses)}</span>
                      </span>
                    ) : null}
                  </h3>
                  <ul className="flex flex-col gap-0.5 text-[11px] leading-snug tab:text-xs">
                    {ledger?.items.map((it, i) => (
                      <li key={`l${i}`} className="flex items-center gap-1.5">
                        <span className={cx('w-16 shrink-0 text-right font-mono', it.amount >= 0 ? 'text-[#7fd1c6]' : 'text-[#e59a8f]')}>
                          {it.amount >= 0 ? '+' : '−'}
                          {fmt(Math.abs(it.amount))}
                        </span>
                        <span className="w-4 shrink-0 text-center" style={{ color: ledgerLook(it.label, it.amount).color }} aria-hidden>
                          {ledgerLook(it.label, it.amount).icon}
                        </span>
                        <span>{it.label}</span>
                      </li>
                    ))}
                    {chron.map((c, i) => (
                      <li key={`c${i}`} className={cx('flex items-start gap-1.5', c.tone === 'bad' ? 'text-[#f3c0b8]' : c.tone === 'good' ? 'text-[#a9e0cf]' : 'text-parchment/95')}>
                        <span className="w-16 shrink-0" />
                        <span className="w-4 shrink-0 text-center" style={{ color: KIND_STYLE[c.kind].color }} aria-hidden>
                          {KIND_STYLE[c.kind].icon}
                        </span>
                        <span>{c.text}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}

/** Top bar button with a badge of open items. */
export function JournalButton() {
  const game = useGame((s) => s.game);
  const setOpen = useGame((s) => s.setShowJournal);
  const n = dayChecklist(game).length + (game.notes ?? []).filter((x) => !x.done).length;
  return (
    <span data-tut="journal" className="inline-flex">
      <button type="button" onClick={() => setOpen(true)} className="relative grid h-8 min-w-[32px] place-items-center rounded px-1 text-ash hover:text-parchment tab:gap-1 tab:px-2" title={L("Zápisník: přehled, plán, historie (J)", "Journal: overview, plan, history (J)")} aria-label={L("Zápisník: přehled, plán, historie (J)", "Journal: overview, plan, history (J)")}>
        <span className="flex items-center gap-1">
          <span>📖</span>
          <span className="hidden text-xs desk:inline">{L('Zápisník', "Journal")}</span>
        </span>
        {n > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-[16px] place-items-center rounded-full bg-warn px-0.5 font-mono text-[10px] text-coal">{n}</span>}
      </button>
    </span>
  );
}

/** Two-coloured bar comparing the armies' real strength (momentum × troops × morale). */
function StrengthBar({ game, note }: { game: GameState; note: string }) {
  const e = strength(game, 'EMPIRE');
  const a = strength(game, 'ALLIANCE');
  const pe = (e / (e + a)) * 100;
  const ratio = Math.max(e, a) / Math.max(1, Math.min(e, a));
  const strong: Faction = e >= a ? 'EMPIRE' : 'ALLIANCE';
  const weak: Faction = strong === 'EMPIRE' ? 'ALLIANCE' : 'EMPIRE';
  const verdict =
    ratio < 1.12
      ? L('Síly jsou zhruba vyrovnané.', "The forces are roughly even.")
      : ratio < 1.5
        ? L(`${FACTION_INFO[strong].short} má navrch. Podpořte ${FACTION_INFO[weak].short}.`, `${FACTION_INFO[strong].short} has the upper hand. Support ${FACTION_INFO[weak].short}.`)
        : L(`${FACTION_INFO[strong].short} má drtivou převahu! ${FACTION_INFO[weak].short} potřebuje zbraně hned.`, `${FACTION_INFO[strong].short} has crushing superiority! ${FACTION_INFO[weak].short} needs weapons now.`);
  return (
    <div className="rounded border border-slate-edge bg-coal/40 px-2 py-1.5 text-[11px] leading-snug tab:text-xs">
      <div className="mb-1 flex justify-between font-semibold">
        <span style={{ color: CHART.EMPIRE }}>{FACTION_INFO.EMPIRE.short} {e.toFixed(0)}</span>
        <span style={{ color: CHART.ALLIANCE }}>{a.toFixed(0)} {FACTION_INFO.ALLIANCE.short}</span>
      </div>
      <div className="relative flex h-3 overflow-hidden rounded-full">
        <span style={{ width: `${pe}%`, background: CHART.EMPIRE }} />
        <span className="flex-1" style={{ background: CHART.ALLIANCE }} />
        <span className="absolute inset-y-0 left-1/2 w-0.5 bg-parchment/80" />
      </div>
      <p className={cx('mt-1 font-semibold', ratio >= 1.5 ? 'text-[#f3c0b8]' : ratio >= 1.12 ? 'text-[#f5cf9f]' : 'text-[#a9e0cf]')}>{verdict}</p>
      {note && <p className="font-semibold text-[#ffae3d]">⚠ {note}</p>}
    </div>
  );
}
