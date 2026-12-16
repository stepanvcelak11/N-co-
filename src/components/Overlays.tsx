import { useRef, useState } from 'react';
import { sound } from '../audio/soundEngine';
import { STAGE_INFO } from '../engine/catalog';
import { FACTION_INFO, NODES } from '../engine/campaign';
import { getEvent } from '../engine/events';
import { ENDING_INFO, exportSave, netWorth, resolveEvent } from '../engine/simulation';
import { useGame } from '../store/gameStore';
import { ReportLines } from '../views/MapView';
import { Btn, Modal, cx, fmt } from './ui';

export function EventModal() {
  const game = useGame((s) => s.game);
  const run = useGame((s) => s.run);
  const dayReport = useGame((s) => s.dayReport);
  const briefing = useGame((s) => s.briefingStep);
  if (!game.pendingEventId || dayReport || briefing >= 0 || game.ending) return null;
  const ev = getEvent(game.pendingEventId);
  if (!ev) return null;
  return (
    <Modal z="z-50">
      <div className="flex items-center gap-3 border-b border-slate-edge bg-[#12151b] px-3 py-2">
        <span className="text-2xl tab:text-3xl">{ev.art}</span>
        <div>
          <div className="text-[10px] uppercase tracking-[0.2em] text-ash">Událost · {game.day}. den</div>
          <h2 className="font-display text-base text-brass tab:text-lg">{ev.title}</h2>
        </div>
      </div>
      <div className="min-h-0 overflow-y-auto p-3">
        <p className="mb-3 font-display text-[13px] leading-relaxed text-parchment/95 tab:text-[15px]">{ev.text(game)}</p>
        <div className="grid gap-1.5">
          {ev.options.map((o, i) => {
            const ok = !o.available || o.available(game);
            return (
              <button
                type="button"
                key={i}
                disabled={!ok}
                onClick={() => run((s) => resolveEvent(s, i), 'paper')}
                className={cx('min-h-[44px] rounded border px-3 py-1.5 text-left transition-colors', ok ? 'border-slate-edge bg-slate-raised hover:border-brass/60 hover:bg-brass/10' : 'cursor-not-allowed border-slate-edge/50 opacity-40')}
              >
                <div className="text-xs font-semibold text-parchment tab:text-sm">{o.label}</div>
                <div className="text-[10px] text-ash tab:text-[11px]">{o.hint}</div>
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
  if (!open || game.ending) return null;
  const yesterday = game.day - 1;
  const report = game.reports.find((r) => r.day === yesterday);
  const chron = game.chronicle.filter((c) => c.day >= yesterday && c.kind !== 'WAR').slice(-6);
  const war = game.chronicle.filter((c) => c.day >= yesterday && c.kind === 'WAR');
  const ledger = game.ledger[game.ledger.length - 1];
  const newContracts = game.contracts.filter((c) => c.issuedDay === game.day);
  return (
    <Modal onClose={() => close(false)} wide z="z-40">
      <div className="flex items-center justify-between border-b border-slate-edge bg-[#12151b] px-3 py-2">
        <h2 className="font-display text-sm text-brass tab:text-base">Ranní hlášení · {game.day}. den</h2>
        <span className={cx('font-mono text-xs', ledger && ledger.income - ledger.expenses >= 0 ? 'text-alliance' : 'text-empire')}>
          včera {ledger && ledger.income - ledger.expenses >= 0 ? '+' : ''}
          {ledger ? fmt(ledger.income - ledger.expenses) : 0} zl.
        </span>
      </div>
      <div className="grid min-h-0 flex-1 gap-3 overflow-y-auto p-3 tab:grid-cols-2">
        <div>
          <h3 className="mb-1 text-[10px] uppercase tracking-wide text-ash">Bojiště</h3>
          {report ? (
            <>
              <p className="mb-1 text-[11px] text-brass">
                {NODES[report.nodeId].name} · {STAGE_INFO[report.stage].name} · {report.progressBefore} → {report.progressAfter}
              </p>
              <ReportLines report={report} max={8} />
            </>
          ) : (
            <p className="text-[11px] italic text-ash">Armády se přeskupovaly. Na frontě klid před bouří.</p>
          )}
          {war.map((c, i) => (
            <p key={i} className="mt-1 text-[11px] text-[#f0b67f]">
              {c.text}
            </p>
          ))}
        </div>
        <div>
          <h3 className="mb-1 text-[10px] uppercase tracking-wide text-ash">Manufaktura a obchod</h3>
          <ul className="space-y-0.5 text-[11px]">
            {chron.map((c, i) => (
              <li key={i} className={cx(c.tone === 'bad' ? 'text-[#e0a49b]' : c.tone === 'good' ? 'text-[#9fd6bf]' : c.tone === 'warn' ? 'text-[#f0b67f]' : 'text-parchment/85')}>
                {c.text}
              </li>
            ))}
          </ul>
          {newContracts.length > 0 && (
            <p className="mt-2 text-[11px] text-parchment/90">
              Nové poptávky: {newContracts.map((c) => `${FACTION_INFO[c.faction].short}${c.express ? ' (expres)' : ''}`).join(', ')}.
            </p>
          )}
        </div>
      </div>
      <div className="flex justify-end border-t border-slate-edge p-2">
        <Btn variant="brass" onClick={() => close(false)}>
          K práci
        </Btn>
      </div>
    </Modal>
  );
}

export function EndingScreen() {
  const game = useGame((s) => s.game);
  const newGame = useGame((s) => s.newGame);
  if (!game.ending) return null;
  const info = ENDING_INFO[game.ending];
  const st = game.stats;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-coal/95 p-3">
      <div className="w-full max-w-3xl rounded-md border border-slate-edge bg-slate-panel p-4 shadow-2xl tab:p-6" style={{ borderTop: `3px solid ${info.win ? '#d4a359' : '#b84438'}` }}>
        <div className="text-[10px] uppercase tracking-[0.3em] text-ash">{info.win ? 'Vítězství' : 'Konec'} · {Math.min(game.day, game.maxDays)}. den</div>
        <h1 className={cx('mt-1 font-display text-xl tab:text-3xl', info.win ? 'text-brass' : 'text-[#e07a6e]')}>{info.title}</h1>
        <p className="mt-2 font-display text-[13px] leading-relaxed text-parchment/90 tab:text-base">{game.endingText}</p>
        {game.lastStand && game.lastStand.log.length > 0 && (
          <ul className="mt-2 max-h-28 space-y-0.5 overflow-y-auto text-[11px] text-[#f0b67f]">
            {game.lastStand.log.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
        )}
        <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px] tab:grid-cols-6">
          {[
            ['Čisté jmění', fmt(netWorth(game))],
            ['Nejvíc zlata', fmt(st.peakGold)],
            ['Dodávek', st.batchesDelivered],
            ['Sabotovaných', st.sabotagedDelivered],
            ['Rozpadlo se', st.brittleShattered],
            ['Prodaných zpráv', st.intelSold],
          ].map(([k, v]) => (
            <div key={k as string} className="rounded border border-slate-edge p-1.5">
              <div className="font-mono text-sm text-parchment">{v}</div>
              <div className="text-ash">{k}</div>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Btn variant="brass" onClick={() => newGame()}>
            Nová válka
          </Btn>
          <Btn onClick={() => downloadSave(exportSave(game), `balance-of-iron-konec-den${game.day}.json`)}>Exportovat záznam</Btn>
        </div>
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
  if (!show) return null;
  return (
    <Modal onClose={() => setShow(false)} z="z-50">
      <div className="border-b border-slate-edge bg-[#12151b] px-3 py-2 font-display text-brass">Pracovna · uložení a nastavení</div>
      <div className="space-y-3 overflow-y-auto p-3 text-xs">
        <p className="text-ash">Hra se ukládá automaticky do prohlížeče po každé akci. Pro přenos mezi zařízeními exportujte pozici do souboru JSON.</p>
        <div className="flex flex-wrap gap-2">
          <Btn variant="brass" onClick={() => downloadSave(exportSave(game), `balance-of-iron-den${game.day}.json`)}>
            ⤓ Exportovat pozici
          </Btn>
          <Btn onClick={() => fileRef.current?.click()}>⤒ Importovat pozici</Btn>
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
        <div className="flex items-center gap-2">
          <Btn onClick={toggleMute}>{muted ? 'Zapnout zvuk' : 'Ztlumit zvuk'}</Btn>
          <label className="flex flex-1 items-center gap-2 text-ash">
            Hlasitost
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
              className="flex-1 accent-[#d4a359]"
            />
          </label>
          <Btn small onClick={() => sound.play('hammer')}>
            ▶ test
          </Btn>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-slate-edge pt-3">
          <Btn
            onClick={() => {
              setBriefing(0);
              setShow(false);
            }}
          >
            Znovu spustit briefing
          </Btn>
          {confirm ? (
            <Btn variant="danger" onClick={() => newGame()}>
              Opravdu zahodit současnou hru?
            </Btn>
          ) : (
            <Btn variant="danger" onClick={() => setConfirm(true)}>
              Nová hra
            </Btn>
          )}
        </div>
        <p className="text-[10px] text-ash">Seed kampaně: {game.seed}</p>
      </div>
    </Modal>
  );
}

const BRIEFING = [
  {
    title: 'Vítejte v Železném Brodě',
    text: 'Zdědili jste manufakturu U Kovadliny ve svobodném městě mezi dvěma válčícími mocnostmi — karmínovým Severním impériem a měděnou Svobodnou aliancí. Máte 45 dní. Kujte pro obě strany, ale nikdy nedovolte, aby jedna vyhrála: dobytí hlavního města znamená konec vaší neutrality.',
    view: 'map' as const,
  },
  {
    title: '1 · Taktická mapa',
    text: 'Fronta postupuje vícedenními operacemi po fázích (Průzkum → Přechod → Udržení…). Každá fáze zvýhodňuje jiné vybavení. Ukazatel přetahované ukazuje, kdo vyhrává: nad +15 útočník dobude uzel, pod −15 obránce útok odrazí. Sledujte počasí — déšť ničí plátovou zbroj i řecký oheň.',
    view: 'map' as const,
  },
  {
    title: '2 · Manufaktura',
    text: 'Čtyři dílny vyrábějí 12 výrobků. U receptu vidíte jeho účinnost pro dnešní fázi bitvy. Volíte kvalitu (Mistrovská = vyšší cena a důvěra) a případně skrytou sabotáž. Sabotovaná šarže se prodává za plnou cenu… dokud ji někdo neodhalí.',
    view: 'workshop' as const,
  },
  {
    title: '3 · Audienční síň',
    text: 'Generál Vane a komisařka Lyra vypisují zakázky. Podepsané zakázky musíte splnit, jinak ztratíte důvěru. Expresní poptávky z fronty platí +50 %. Zde také prodáváte zpravodajství a kupujete válečné dluhopisy. Důvěra 0 = poprava.',
    view: 'diplomacy' as const,
  },
  {
    title: '4 · Správa',
    text: 'Nakupujte suroviny (ceny se hýbou podle toho, kdo drží doly a pánve), najímejte mistry a hlídejte jejich loajalitu. Každý večer platíte mzdy — záporná pokladna znamená bankrot. Pak stiskněte „Ukončit den“.',
    view: 'management' as const,
  },
  {
    title: 'Cesty k vítězství',
    text: 'Magnát: 25 000 zl. jmění po 45 dnech. Architekt míru: vysajte obě pokladny pod 300 zl. s frontou na Kamenném mostě. Stínový vládce: důvěra ≥ 90 u obou a dluhopisy za 15 000 zl. A pokud vás odhalí obě strany najednou… připravte si sklad na poslední vzdor.',
    view: 'map' as const,
  },
];

export function Briefing() {
  const step = useGame((s) => s.briefingStep);
  const setStep = useGame((s) => s.setBriefingStep);
  const setView = useGame((s) => s.setView);
  if (step < 0) return null;
  const b = BRIEFING[step];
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
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[55] flex justify-center p-2 tab:p-4">
      <div className="pointer-events-auto w-full max-w-xl rounded-md border border-brass/60 bg-[#14171d]/95 p-3 shadow-2xl shadow-black backdrop-blur">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm text-brass tab:text-base">{b.title}</h3>
          <span className="font-mono text-[10px] text-ash">
            {step + 1}/{BRIEFING.length}
          </span>
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-parchment/90 tab:text-[13px]">{b.text}</p>
        <div className="mt-2 flex justify-end gap-2">
          <Btn small onClick={() => setStep(-1)}>
            Přeskočit
          </Btn>
          {step > 0 && (
            <Btn small onClick={() => go(step - 1)}>
              Zpět
            </Btn>
          )}
          <Btn small variant="brass" onClick={() => go(step + 1)}>
            {last ? 'Do práce!' : 'Další'}
          </Btn>
        </div>
      </div>
    </div>
  );
}

export function Toasts() {
  const toasts = useGame((s) => s.toasts);
  const dismiss = useGame((s) => s.dismissToast);
  return (
    <div className="pointer-events-none fixed bottom-2 right-2 z-[70] flex w-[min(92vw,380px)] flex-col gap-1">
      {toasts.map((t) => (
        <button
          type="button"
          key={t.id}
          onClick={() => dismiss(t.id)}
          className={cx(
            'pointer-events-auto animate-[toastIn_.18s_ease-out] rounded border px-2.5 py-1.5 text-left text-[11px] shadow-lg shadow-black/60 tab:text-xs',
            t.tone === 'bad' ? 'border-empire/60 bg-[#2a1614] text-[#f0b0a6]' : t.tone === 'good' ? 'border-alliance/50 bg-[#13221c] text-[#bfe8d6]' : 'border-slate-edge bg-slate-panel text-parchment',
          )}
        >
          {t.text}
        </button>
      ))}
    </div>
  );
}

export function LastStandBanner() {
  const game = useGame((s) => s.game);
  if (!game.lastStand || game.ending) return null;
  return (
    <div className="shrink-0 animate-pulse border-b border-empire/60 bg-empire/20 px-2 py-1 text-center text-[11px] text-[#f3c0b8] tab:text-xs">
      ⚔ POSLEDNÍ VZDOR · den {game.lastStand.day}/3 · hradby dílny {Math.round(game.lastStand.wallHp)} % · bráníte se zásobami ze skladu ({game.stock.reduce((a, l) => a + l.qty, 0)} ks) a {game.guards} strážemi
    </div>
  );
}
