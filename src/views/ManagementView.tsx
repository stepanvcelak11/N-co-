import { FACTION_INFO } from '../engine/campaign';
import { useState } from 'react';
import { CATALOG, RESOURCE_INFO, WORKSHOP_INFO } from '../engine/catalog';
import { LAST_STAND } from '../engine/espionage';
import { ECONOMY, SYMPATHY_NAME, TRAIT_INFO } from '../engine/economy';
import {
  VICTORY,
  bondValue,
  buyMaterial,
  capacityOf,
  configureLabourer,
  dailyWages,
  dismissGuard,
  dismissLabourer,
  hireGuard,
  GUARD_HIRE,
  hireLabourer,
  dismissMaster,
  hireMaster,
  materialsValue,
  netWorth,
  payBonus,
  sellMaterial,
  stockValue,
  totalBonds,
} from '../engine/simulation';
import type { ChronicleKind, GameState, Master, Resource, WorkshopId } from '../engine/types';
import { RESOURCES } from '../engine/types';
import { useGame } from '../store/gameStore';
import { Coin, ResourceIcon, WorkshopIcon } from '../art/icons';
import { MasterAvatar } from '../art/portraits';
import { CHART, LedgerChart } from '../art/charts';
import { Btn, Empty, InfoTip, Panel, Pill, Seg, Sparkline, Tag, cx, fmt } from '../components/ui';
import { KIND_STYLE, RESOURCE_COLOR, STATUS, WORKSHOP_COLOR } from '../theme';
import { ledgerLook } from '../components/ledgerIcon';
import { SITES, siteHalted, siteLevel } from '../engine/sites';
import { CHEAP_LIMIT, LABOURER_WAGE, suggestTargets, workshopOpen } from '../engine/tech';
import { L, GOLD, dayN } from '../i18n';

function Stepper({ value, onChange, step = 1, min = 0, max = 99, label, color }: { value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; label: string; color?: string }) {
  return (
    <span className="inline-flex items-center rounded border border-slate-edge" aria-label={label}>
      <button type="button" aria-label={`${label} −${step}`} className="h-7 w-7 text-sm hover:bg-slate-raised disabled:opacity-30" disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}>
        −
      </button>
      <span className="min-w-[2.2rem] text-center font-mono text-[11px] font-semibold" style={{ color: color ?? '#f2e8cf' }}>
        {fmt(value)}
      </span>
      <button type="button" aria-label={`${label} +${step}`} className="h-7 w-7 text-sm hover:bg-slate-raised disabled:opacity-30" disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>
        +
      </button>
    </span>
  );
}

/** What your own site adds every morning (built in the Town); nothing when there is none. */
function SiteLine({ game, r }: { game: GameState; r: Resource }) {
  const def = SITES[r];
  const lvl = siteLevel(game, r);
  if (!lvl) return null;
  const halted = siteHalted(game, r);
  const c = RESOURCE_COLOR[r];
  return (
    <span
      className="flex shrink-0 items-center gap-0.5 rounded px-1 py-0.5 font-mono text-[11px] font-semibold"
      style={{ background: `${c}22`, color: halted ? STATUS.warn : c }}
      title={halted ? L(`${def.name}: dnes stojí, poblíž se bojuje`, `${def.name}: idle today, fighting nearby`) : L(`${def.name}: každé ráno +${lvl * def.out} zdarma`, `${def.name}: +${lvl * def.out} free every morning`)}
    >
      <span aria-hidden>{halted ? '⛔' : '🏭'}</span>+{lvl * def.out}/{L('den', 'day')}
    </span>
  );
}

/** Nádeník: hire once, set target stocks, and he restocks every morning. */
function LabourerCard({ game }: { game: GameState }) {
  const run = useGame((s) => s.run);
  const l = game.labourer;
  if (!l) return null;
  const accent = '#9fb4c8';
  if (!l.hired) {
    return (
      <div data-tut="labourer" className="mb-1.5 flex items-center gap-1.5 rounded border border-dashed px-1.5 py-1 text-[11px] tab:py-2 tab:text-sm" style={{ borderColor: `${accent}66`, background: `${accent}0d` }}>
        <span className="text-lg" aria-hidden>
          🧺
        </span>
        <span className="min-w-0 flex-1 truncate font-semibold text-parchment">
          {L('Nádeník Vojta', 'Vojta the labourer')}
          <InfoTip>{L('Každé ráno dokoupí suroviny podle vašeho seznamu. Nemusíte to řešit sami.', "Every morning he buys materials from your list. You don't have to deal with it yourself.")}</InfoTip>
        </span>
        <Btn small variant="alliance" onClick={() => run((s) => hireLabourer(s), 'coins')} title={L(`Mzda ${LABOURER_WAGE} zl. denně`, `Wage ${LABOURER_WAGE} g a day`)}>
          {L('Najmout', 'Hire')} · {LABOURER_WAGE}
          {L('/den', '/day')}
        </Btn>
      </div>
    );
  }
  const set = (patch: Parameters<typeof configureLabourer>[1]) => run((s) => configureLabourer(s, patch));
  const suggest = () => set({ targets: suggestTargets(game, (ws) => capacityOf(game, ws)) });
  const last = l.last;
  const spent = last ? last.bought.reduce((a, b) => a + b.cost, 0) : 0;
  const lastText = last
    ? `${L('Den', 'Day')} ${last.day}: ${last.bought.length ? last.bought.map((b) => `${RESOURCE_INFO[b.res].name} ×${b.qty}`).join(', ') + L(` za ${fmt(spent)} zl.`, ` for ${fmt(spent)} g.`) : L('nic nekupoval.', 'bought nothing.')}${last.skipped.length ? L(` Vynechal: ${last.skipped.join(', ')}.`, ` Skipped: ${last.skipped.join(', ')}.`) : ''}`
    : L('Zatím nenakupoval.', 'No purchases yet.');
  return (
    <div data-tut="labourer" className="mb-1.5 flex flex-wrap items-center gap-1.5 rounded border px-1.5 py-1 text-[11px] tab:py-2 tab:text-sm" style={{ borderColor: `${accent}66`, background: `${accent}0d`, boxShadow: `inset 3px 0 0 ${accent}` }}>
      <span className="text-lg" aria-hidden title={lastText}>
        🧺
      </span>
      <span className="font-semibold text-parchment" title={lastText}>
        {L('Vojta', 'Vojta')} <span className="font-mono text-ash">{LABOURER_WAGE}{L('/den', '/day')}</span>
      </span>
      {last && last.bought.length > 0 && (
        <span className="font-mono text-[#ffcc4d]" title={lastText}>
          −{fmt(spent)}
        </span>
      )}
      <span className="text-ash" title={L('Pod tuto částku nádeník nenakupuje', "The labourer won't buy below this amount")}>
        {L('rezerva', 'reserve')}
      </span>
      <Stepper label={L('Rezerva', 'Reserve')} value={l.reserve} step={100} max={20000} onChange={(v) => set({ reserve: v })} color="#ffcc4d" />
      <button
        type="button"
        role="switch"
        aria-checked={l.cheapOnly}
        onClick={() => set({ cheapOnly: !l.cheapOnly })}
        className="flex min-h-[30px] items-center gap-1 rounded border border-slate-edge px-1.5 hover:border-brass/50"
        title={L(`Vynechá surovinu, která je o víc než ${Math.round((CHEAP_LIMIT - 1) * 100)} % dražší než obvykle`, `Skips a material that is more than ${Math.round((CHEAP_LIMIT - 1) * 100)} % dearer than usual`)}
      >
        <span className={cx('relative h-4 w-7 shrink-0 rounded-full transition-colors', l.cheapOnly ? 'bg-[#3fd68f]' : 'bg-[#5a4128]')}>
          <span className={cx('absolute top-0.5 h-3 w-3 rounded-full bg-parchment transition-[left]', l.cheapOnly ? 'left-[14px]' : 'left-0.5')} />
        </span>
        {L('levně', 'cheap')}
      </button>
      <Btn small onClick={suggest} title={L('Cíle podle receptů, které umíte: jedna plná dávka pro každou otevřenou dílnu. Cíl každé suroviny nastavíte u ní (🧺); ráno dokoupí rozdíl.', 'Targets from the recipes you know: one full batch for each open workshop. Set each material’s target next to it (🧺); in the morning he buys the difference.')}>
        {L('✨ Cíle', '✨ Targets')}
      </Btn>
      <button type="button" className="ml-auto min-h-[30px] px-1 text-ash hover:text-empire" onClick={() => run((s) => dismissLabourer(s))} title={L('Propustit nádeníka', 'Dismiss the labourer')}>
        ✕
      </button>
    </div>
  );
}

function Market({ game }: { game: GameState }) {
  const run = useGame((s) => s.run);
  return (
    <Panel
      icon="⚖️"
      title={L('Komoditní trh', 'Commodity market')}
      right={
        <span className="flex items-center gap-1">
          {game.day < game.marketBlockedUntil && <Tag color="#f08a24">{L('přirážka', 'surcharge')}</Tag>}
          <InfoTip label={L('Jak trh funguje', 'How the market works')}>
            {L(
              `🏭 +N/den = surovina z vlastního zdroje (stavíte je ve Městě). Cena = základ × kontrola dolů/pánví × válečná poptávka × výkyvy. Velké nákupy zvedají cenu (tlak trhu slábne každý den). Prodej zpět za ${Math.round(ECONOMY.sellBackRatio * 100)} %.`,
              `🏭 +N/day = material from your own site (you build them in the Town). Price = base × control of mines/basins × war demand × swings. Large purchases raise the price (market pressure eases every day). Selling back pays ${Math.round(ECONOMY.sellBackRatio * 100)} %.`,
            )}
          </InfoTip>
        </span>
      }
      className="min-h-0"
      bodyClass="flex min-h-0 flex-col overflow-y-auto p-1.5 tab:p-2"
    >
      <LabourerCard game={game} />
      <ul data-tut="market" className="flex flex-1 flex-col gap-1 tab:gap-1.5">
        {RESOURCES.map((r) => {
          const info = RESOURCE_INFO[r];
          const c = RESOURCE_COLOR[r];
          const hist = [...game.priceHistory[r]].slice(-10);
          const prev = hist[hist.length - 2] ?? info.basePrice;
          const change = ((game.prices[r] - prev) / prev) * 100;
          const vsBase = game.prices[r] / info.basePrice;
          return (
            <li key={r} className="flex max-h-[150px] flex-1 flex-col justify-center gap-1 rounded border border-slate-edge bg-slate-raised/40 px-1.5 py-1 tab:gap-2 tab:px-2.5" style={{ boxShadow: `inset 3px 0 0 ${c}` }}>
              <div className="flex items-center gap-1.5">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded tab:h-10 tab:w-10" style={{ background: `${c}22` }} title={info.name}>
                  <ResourceIcon id={r} size={28} />
                </span>
                <span className="w-14 truncate text-xs font-semibold tab:w-20 tab:text-base" style={{ color: c }}>
                  {info.name}
                </span>
                <span className="flex items-center gap-0.5 font-mono text-sm font-semibold text-parchment tab:text-lg">
                  <Coin size={14} />
                  {game.prices[r]}
                </span>
                <Pill kind={change > 0.5 ? 'bad' : change < -0.5 ? 'good' : 'muted'} title={L('Změna ceny od včerejška', 'Price change since yesterday')}>
                  {change > 0.5 ? '▲' : change < -0.5 ? '▼' : '•'}
                  {Math.abs(change).toFixed(0)}%
                </Pill>
                {vsBase > 1.3 && <Pill kind="warn" title={L('Výrazně nad běžnou cenou', 'Well above the usual price')}>{L('drahé', 'dear')}</Pill>}
                {vsBase < 0.9 && <Pill kind="good" title={L('Pod běžnou cenou', 'Below the usual price')}>{L('levné', 'cheap')}</Pill>}
                {(game.priceMods?.[r] ?? 1) > 1 && <Pill kind="bad" title={L('Letos je téhle suroviny málo: celou válku o 30 % dražší.', 'This material is scarce this year: 30 % dearer all war.')}>{L('vzácné', 'scarce')}</Pill>}
                {(game.priceMods?.[r] ?? 1) < 1 && <Pill kind="good" title={L('Letos je téhle suroviny všude dost: celou válku o 20 % levnější.', 'This material is plentiful this year: 20 % cheaper all war.')}>{L('hojné', 'plentiful')}</Pill>}
                <span className="ml-auto hidden sm:block">
                  <Sparkline data={hist} width={96} height={28} color={c} />
                </span>
                <SiteLine game={game} r={r} />
              </div>
              <div className="flex items-center gap-1">
                <span className="mr-auto flex min-w-0 items-center gap-1 text-[11px] tab:text-sm" title={L('Zásoba ve skladu', 'Stock in the warehouse')}>
                  <span className="text-[10px] text-ash tab:text-[11px]">📦 {L('skladem', 'in stock')}</span>
                  <span className="relative h-2 w-10 overflow-hidden rounded-full tab:h-2.5 tab:w-28" style={{ background: `${c}22` }}>
                    <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(100, (game.materials[r] / 30) * 100)}%`, background: game.materials[r] < 3 ? '#ffae3d' : c }} />
                  </span>
                  <span className="font-mono font-semibold text-parchment">{game.materials[r]}</span>
                </span>
                {game.labourer?.hired && (
                  <span className="flex items-center gap-0.5" title={L(`Nádeník drží ve skladu aspoň tolik ${info.name.toLowerCase()}`, `The labourer keeps at least this much ${info.name.toLowerCase()} in stock`)}>
                    <span aria-hidden>🧺</span>
                    <Stepper
                      label={L(`Cíl ${info.name}`, `Target ${info.name}`)}
                      value={game.labourer.targets[r]}
                      onChange={(v) => run((s) => configureLabourer(s, { targets: { [r]: v } }))}
                      color={game.labourer.targets[r] > 0 ? c : '#d2be96'}
                    />
                  </span>
                )}
                <span className="text-[10px] text-ash">{L('koupit', 'buy')}</span>
                {[1, 5, 10].map((n) => (
                  <Btn key={n} small variant="alliance" onClick={() => run((s) => buyMaterial(s, r, n), 'coins')} disabled={game.gold < game.prices[r] * n} title={L(`Koupit ${n} ks za ~${fmt(game.prices[r] * n)} zl.`, `Buy ${n} pcs for ~${fmt(game.prices[r] * n)} g`)}>
                    +{n}
                  </Btn>
                ))}
                <Btn small variant="danger" onClick={() => run((s) => sellMaterial(s, r, Math.min(5, s.materials[r])), 'coins')} disabled={game.materials[r] <= 0} title={L(`Výkup za ${Math.round(ECONOMY.sellBackRatio * 100)} % ceny`, `Buy-back at ${Math.round(ECONOMY.sellBackRatio * 100)} % of the price`)}>
                  {L('prodat 5', 'sell 5')}
                </Btn>
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

function loyaltyColor(v: number) {
  return v < 25 ? STATUS.bad : v < 45 ? STATUS.warn : STATUS.good;
}

function MasterRow({ m, hired, game }: { m: Master; hired: boolean; game: GameState }) {
  const run = useGame((s) => s.run);
  const sympColor = m.sympathy === 'NEUTRAL' ? STATUS.muted : CHART[m.sympathy];
  const slotTaken = !!game.workshops[m.specialty].masterId;
  const wc = WORKSHOP_COLOR[m.specialty];
  const lc = loyaltyColor(m.loyalty);
  const wname = WORKSHOP_INFO[m.specialty].name;
  const wideScreen = typeof matchMedia !== 'undefined' && matchMedia('(min-width: 900px)').matches;
  const action = hired ? (
    <>
      <Btn small variant="brass" onClick={() => run((s) => payBonus(s, m.id), 'coins')} disabled={game.gold < 150} title={L('Prémie 150 zl. zvedne loajalitu', 'A 150 g bonus raises loyalty')}>
        🎁 150
      </Btn>
      <Btn small variant="danger" onClick={() => run((s) => dismissMaster(s, m.id))} title={L('Propustit', 'Dismiss')}>
        ✕
      </Btn>
    </>
  ) : (
    (() => {
      const researching = !!game.tech?.researching && CATALOG[game.tech.researching.item].workshop === m.specialty;
      const closed = !workshopOpen(game, m.specialty) && !researching;
      return (
        <Btn
          small
          variant={slotTaken || closed ? 'ghost' : 'brass'}
          onClick={() => run((s) => hireMaster(s, m.id), 'hammer')}
          disabled={slotTaken || closed || game.gold < m.dailyWage * 3}
          title={
            closed
              ? L('Dílna je zavřená. Otevře ji první recept z Rýsovny (Manufaktura › Vývoj).', 'The workshop is closed. Its first recipe from the drafting room opens it (Manufactory › Research).')
              : slotTaken
                ? L(`${wname} už má mistra`, `${wname} already has a master`)
                : researching && !workshopOpen(game, m.specialty)
                  ? L('Dílna se právě vyvíjí. Mistr zkrátí vývoj o den.', 'The workshop is being researched right now. A master shortens research by a day.')
                  : L(`Najmout, nástupné ${m.dailyWage * 3} zl.`, `Hire, signing fee ${m.dailyWage * 3} g`)
          }
        >
          {slotTaken ? L('obsazeno', 'taken') : closed ? L('🔒 zavřeno', '🔒 closed') : L(`🤝 Najmout ${m.dailyWage * 3}`, `🤝 Hire ${m.dailyWage * 3}`)}
        </Btn>
      );
    })()
  );
  return (
    <li className="flex max-h-[150px] flex-1 flex-col justify-center rounded border border-slate-edge bg-slate-raised/40 px-1.5 py-1 text-[11px] tab:px-2.5 tab:text-sm" style={{ boxShadow: `inset 3px 0 0 ${wc}` }} title={m.bio}>
      <div className="flex items-center gap-1.5 pl-0.5 tab:gap-2.5">
        <div className="relative shrink-0">
          <MasterAvatar m={m} size={wideScreen ? 38 : 30} />
          <span className="absolute -bottom-1 -right-1 grid h-4 w-4 place-items-center rounded-full border border-coal" style={{ background: wc }} title={wname}>
            <WorkshopIcon id={m.specialty} size={11} />
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <span className="truncate font-semibold text-parchment">{m.name}</span>
            <span className="shrink-0 truncate text-[10px] tab:text-xs" style={{ color: wc }}>
              {wname}
            </span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1">
            <Pill color={sympColor} title={L(`Sympatie: ${SYMPATHY_NAME[m.sympathy]} — sabotáž této strany mu bere loajalitu`, `Sympathy: ${SYMPATHY_NAME[m.sympathy]} — sabotaging this side costs loyalty`)}>
              {m.sympathy === 'NEUTRAL' ? L('◯ neutrál', '◯ neutral') : `⚑ ${FACTION_INFO[m.sympathy].short}`}
            </Pill>
            <Pill color="#e8b04a" title={TRAIT_INFO[m.trait].desc}>
              ✦ {TRAIT_INFO[m.trait].name}
            </Pill>
            <Pill color="#ffcc4d" title={L('Denní mzda', 'Daily wage')}>
              <Coin size={9} /> {m.dailyWage}/{L('den', 'day')}
            </Pill>
            <Pill kind="info" title={L('Šance zkrátit výrobu o den', 'Chance to cut production by a day')}>
              ⚡{Math.round(m.speedBonus * 100)}% {L('rychleji', 'faster')}
            </Pill>
            <span className="font-mono text-[10px] tab:hidden" style={{ color: lc }} title={L('Loajalita', 'Loyalty')}>
              ❤{Math.round(m.loyalty)}
            </span>
            {hired && m.loyalty < 25 && (
              <Pill kind="bad" solid title={L('Pod 15 loajality mistr uteče a prozradí vás', 'Below 15 loyalty the master flees and gives you away')}>
                ⚠
              </Pill>
            )}
          </div>
        </div>
        <div className="hidden w-20 shrink-0 tab:block tab:w-28" title={L(`Loajalita ${Math.round(m.loyalty)}`, `Loyalty ${Math.round(m.loyalty)}`)}>
          <div className="flex justify-between text-[10px] text-ash">
            <span>❤ {L('věrnost', 'loyalty')}</span>
            <span className="font-mono text-parchment">{Math.round(m.loyalty)}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-[#0f0905] tab:h-2">
            <div className="h-full" style={{ width: `${m.loyalty}%`, background: lc }} />
          </div>
        </div>
        <div className="flex shrink-0 gap-1">{action}</div>
      </div>
    </li>
  );
}

function StaffHead({ icon, color, children, right }: { icon: string; color: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-1 flex items-center gap-1.5 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider" style={{ color, background: `linear-gradient(90deg, ${color}22, transparent)` }}>
      <span aria-hidden>{icon}</span>
      {children}
      {right && <span className="ml-auto normal-case tracking-normal">{right}</span>}
    </div>
  );
}

function Guards({ game }: { game: GameState }) {
  const run = useGame((s) => s.run);
  const g = game.guards;
  const c = '#7fa8e0';
  const perks: [string, string, boolean][] = [
    ['🌙', L('Noční zloději: s 1 strážným ukradnou polovinu, se 2 a víc se neodváží.', "Night thieves: with 1 guard they steal half, with 2 or more they don't dare."), g >= 2],
    ['🔥', L('Požár skladu: se 2 a víc strážemi pomohou hasit a shoří jen polovina šarže.', 'Warehouse fire: with 2 or more guards they help put it out and only half the batch burns.'), g >= 2],
    ['⚔', L(`Poslední vzdor: každý strážný brání dílnu silou ${LAST_STAND.guardPower} (mistr ${LAST_STAND.masterPower}).`, `Last stand: each guard defends the workshop with strength ${LAST_STAND.guardPower} (master ${LAST_STAND.masterPower}).`), g >= 1],
  ];
  const names = [L('zloději', 'thieves'), L('požár', 'fire'), L('obrana', 'defence')];
  return (
    <div className="rounded border bg-[#1a1009] p-1.5 text-[11px] tab:p-2" style={{ borderColor: `${c}77`, boxShadow: `inset 4px 0 0 ${c}` }}>
      <div className="flex items-center gap-1.5 whitespace-nowrap">
        <span className="font-display text-[13px] tab:text-sm" style={{ color: c }}>
          🛡 {L('Stráž dílny', 'Workshop guard')}
        </span>
        <span className="font-mono text-parchment">{g}/6</span>
        {g > 0 && (
          <span className="text-[10px] text-ash">
            · {g * ECONOMY.guardWage} {L('zl./den', 'g/day')}
          </span>
        )}
        <InfoTip>{L('Strážní chrání sklad před zloději a požárem a při obléhání dílny bojují. Hodí se hlavně s plným skladem nebo vysokým podezřením. Jinak je to jen mzda navíc.', 'Guards protect the warehouse from thieves and fire and fight if the workshop is besieged. Worth it mainly with a full warehouse or high suspicion. Otherwise they are just extra wages.')}</InfoTip>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1.5">
        <span className="flex gap-0.5" aria-label={L(`${g} stráží`, `${g} guards`)}>
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} className={cx('text-lg leading-none', i >= g && 'opacity-25 grayscale')} aria-hidden>
              🛡
            </span>
          ))}
        </span>
        {perks.map(([icon, text, on], i) => (
          <span key={icon} title={text} className="rounded px-1.5 py-0.5 text-[10px]" style={{ background: on ? '#3fd68f22' : '#00000033', color: on ? STATUS.good : STATUS.muted }}>
            {icon} {names[i]} {on ? '✓' : '✗'}
          </span>
        ))}
        <span className="ml-auto flex gap-1">
          <Btn small onClick={() => run((s) => dismissGuard(s))} disabled={g <= 0}>
            {L('Propustit', 'Dismiss')}
          </Btn>
          <Btn small variant="alliance" onClick={() => run((s) => hireGuard(s), 'coins')} disabled={g >= 6 || game.gold < GUARD_HIRE} title={L(`Závdavek ${GUARD_HIRE} zl., pak ${ECONOMY.guardWage} zl./den`, `Advance ${GUARD_HIRE} g, then ${ECONOMY.guardWage} g/day`)}>
            {L('Najmout', 'Hire')} · {GUARD_HIRE}
          </Btn>
        </span>
      </div>
    </div>
  );
}

function Staff({ game }: { game: GameState }) {
  const wages = game.masters.reduce((a, m) => a + m.dailyWage, 0);
  const vacant = (Object.keys(WORKSHOP_INFO) as WorkshopId[]).filter((id) => !game.workshops[id].masterId);
  return (
    <div data-tut="staff" className="flex min-h-full flex-col gap-1.5">
      <Guards game={game} />
      <div className="flex flex-col" style={{ flexGrow: Math.max(1, game.masters.length) }}>
        <StaffHead
          icon="👷"
          color="#ff8f3a"
          right={
            <InfoTip>
              {L('Mistr dává šanci zkrátit výrobu o den a v Rýsovně zkrátí vývoj receptů své dílny. Sabotáž pro stranu, se kterou sympatizuje, mu bere 20 loajality; pod 15 uteče a prozradí vás (+30 podezření).', 'A master gives a chance to cut production by a day and shortens recipe research for their workshop. Sabotage for a side they sympathise with costs 20 loyalty; below 15 they flee and give you away (+30 suspicion).')}
            </InfoTip>
          }
        >
          {L('Mistři', 'Masters')} {game.masters.length}/4 · <Coin size={9} /> {wages}
          {L('/den', '/day')}
        </StaffHead>
        {game.masters.length ? <ul className="flex flex-1 flex-col gap-1">{game.masters.map((m) => <MasterRow key={m.id} m={m} hired game={game} />)}</ul> : <Empty>{L('Žádní mistři — najměte je níže.', 'No masters — hire them below.')}</Empty>}
        {vacant.length > 0 && (
          <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px] text-ash">
            {L('Volno:', 'Vacant:')}
            {vacant.map((id) => (
              <span key={id} className="flex items-center gap-0.5 rounded border border-dashed px-1 py-0.5" style={{ borderColor: `${WORKSHOP_COLOR[id]}66`, color: WORKSHOP_COLOR[id] }}>
                <WorkshopIcon id={id} size={11} />
                {WORKSHOP_INFO[id].name}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="flex flex-col" style={{ flexGrow: Math.max(1, game.masterPool.length) }}>
        <StaffHead icon="🍺" color="#e8b04a">{L('Hostinec — uchazeči', 'Tavern — applicants')}</StaffHead>
        {game.masterPool.length ? <ul className="flex flex-1 flex-col gap-1">{game.masterPool.map((m) => <MasterRow key={m.id} m={m} hired={false} game={game} />)}</ul> : <Empty>{L('Nikdo nečeká.', 'Nobody is waiting.')}</Empty>}
      </div>
    </div>
  );
}

interface Goal {
  name: string;
  icon: string;
  color: string;
  conds: { label: string; v: number; ok: boolean; text: string; c?: string }[];
}

/** A victory path: overall progress = its weakest condition, then each condition with its own bar. */
function GoalCard({ g }: { g: Goal }) {
  const done = g.conds.filter((c) => c.ok).length;
  const overall = Math.min(...g.conds.map((c) => Math.max(0, Math.min(1, c.v))));
  return (
    <div className="rounded border border-slate-edge bg-slate-raised/40 p-1.5" style={{ boxShadow: `inset 0 2px 0 ${g.color}` }}>
      <div className="flex items-center gap-1.5">
        <span className="grid h-6 w-6 shrink-0 place-items-center rounded text-sm" style={{ background: `${g.color}22` }} aria-hidden>
          {g.icon}
        </span>
        <span className="min-w-0 flex-1 truncate text-[11px] font-semibold" style={{ color: g.color }}>
          {g.name}
        </span>
        <Pill color={done === g.conds.length ? STATUS.good : g.color} solid={done === g.conds.length}>
          {done}/{g.conds.length}
        </Pill>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#0f0905]" title={L(`Nejslabší podmínka: ${Math.round(overall * 100)} %`, `Weakest condition: ${Math.round(overall * 100)} %`)}>
        <div className="h-full rounded-full" style={{ width: `${Math.max(2, overall * 100)}%`, background: g.color }} />
      </div>
      <ul className="mt-1 space-y-0.5">
        {g.conds.map((c) => (
          <li key={c.label} className="text-[10px]">
            <div className="flex items-center gap-1">
              <span className="w-3 shrink-0 text-center" style={{ color: c.ok ? STATUS.good : STATUS.muted }} aria-label={c.ok ? L('splněno', "met") : L('nesplněno', "not met")}>
                {c.ok ? '✓' : '○'}
              </span>
              <span className="min-w-0 flex-1 truncate" style={{ color: c.c ?? '#e9dfc7' }}>
                {c.label}
              </span>
              <span className="shrink-0 font-mono" style={{ color: c.ok ? STATUS.good : '#d2be96' }}>
                {c.text}
              </span>
            </div>
            <div className="ml-4 mt-px h-1 overflow-hidden rounded-full bg-[#0f0905]">
              <div className="h-full rounded-full" style={{ width: `${Math.max(0, Math.min(1, c.v)) * 100}%`, background: c.ok ? STATUS.good : (c.c ?? g.color) }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** One day's money movements: icon per kind, amount bar relative to the day's biggest item. */
function DayBlock({ title, l }: { title: string; l?: GameState['todayLedger'] }) {
  const net = l ? l.income - l.expenses : 0;
  const max = l ? Math.max(1, ...l.items.map((i) => Math.abs(i.amount))) : 1;
  return (
    <div className="rounded border border-slate-edge p-1.5">
      <div className="mb-1 flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-ash">
        <span className="flex-1">{title}</span>
        {l && l.items.length > 0 && (
          <>
            <span className="font-mono normal-case text-[#3fd68f]">+{fmt(l.income)}</span>
            <span className="font-mono normal-case text-[#ff5f4f]">−{fmt(l.expenses)}</span>
            <Pill kind={net >= 0 ? 'good' : 'bad'} solid>
              {net >= 0 ? '+' : ''}
              {fmt(net)}
            </Pill>
          </>
        )}
      </div>
      {l && l.items.length ? (
        <ul className="space-y-0.5 text-[10px] tab:text-[11px]">
          {l.items.map((i, k) => {
            const look = ledgerLook(i.label, i.amount);
            const pos = i.amount >= 0;
            return (
              <li key={k} className="flex items-center gap-1.5">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded text-[11px]" style={{ background: `${look.color}22`, color: look.color }} aria-hidden>
                  {look.icon}
                </span>
                <span className="min-w-0 flex-1 truncate text-parchment/90">{i.label}</span>
                <span className="hidden h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-[#0f0905] sm:block">
                  <span className="block h-full rounded-full" style={{ width: `${(Math.abs(i.amount) / max) * 100}%`, background: pos ? '#3fd68f' : '#ff5f4f', marginLeft: pos ? 0 : 'auto' }} />
                </span>
                <span className={cx('w-14 shrink-0 text-right font-mono', pos ? 'text-[#8fd0b4]' : 'text-[#e99a90]')}>
                  {pos ? '+' : ''}
                  {fmt(i.amount)}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-[10px] italic text-ash">{L('Bez pohybů.', "No transactions.")}</p>
      )}
    </div>
  );
}

function Ledger({ game }: { game: GameState }) {
  const y = game.ledger[game.ledger.length - 1];
  const t = game.todayLedger;
  const nw = netWorth(game);
  const E = game.factions.EMPIRE;
  const A = game.factions.ALLIANCE;
  const under = (v: number, lim: number) => (v < lim ? 1 : Math.min(1, lim / Math.max(1, v)));
  const goals: Goal[] = [
    {
      name: L('Válečný magnát', "War Magnate"),
      icon: '💰',
      color: '#e8b04a',
      conds: [
        { label: L('Čisté jmění', "Net worth"), v: nw / VICTORY.tycoonNetWorth, ok: nw >= VICTORY.tycoonNetWorth, text: `${fmt(nw)} / ${fmt(VICTORY.tycoonNetWorth)}` },
        { label: L('Přežít válku', "Survive the war"), v: game.day / game.maxDays, ok: game.day >= game.maxDays, text: `${game.day} / ${game.maxDays}` },
      ],
    },
    {
      name: L('Architekt míru', "Architect of Peace"),
      icon: '🕊',
      color: '#3fd68f',
      conds: [
        { label: L('Pokladna Impéria', "Empire treasury"), v: under(E.treasury, VICTORY.peaceTreasury), ok: E.treasury < VICTORY.peaceTreasury, text: `${fmt(E.treasury)} < ${VICTORY.peaceTreasury}`, c: CHART.EMPIRE },
        { label: L('Pokladna Aliance', 'Alliance treasury'), v: under(A.treasury, VICTORY.peaceTreasury), ok: A.treasury < VICTORY.peaceTreasury, text: `${fmt(A.treasury)} < ${VICTORY.peaceTreasury}`, c: CHART.ALLIANCE },
        { label: L('Fronta u mostu', 'Front at the bridge'), v: game.operation.nodeId === VICTORY.peaceNode ? 1 : 0, ok: game.operation.nodeId === VICTORY.peaceNode, text: game.operation.nodeId === VICTORY.peaceNode ? L('ano', 'yes') : L('ne', 'no') },
      ],
    },
    {
      name: L('Stínový vládce', "Shadow Ruler"),
      icon: '🎭',
      color: '#c08cff',
      conds: [
        { label: L('Důvěra Impéria', "Empire trust"), v: E.trust / VICTORY.shadowTrust, ok: E.trust >= VICTORY.shadowTrust, text: `${Math.round(E.trust)} / ${VICTORY.shadowTrust}`, c: CHART.EMPIRE },
        { label: L('Důvěra Aliance', "Alliance trust"), v: A.trust / VICTORY.shadowTrust, ok: A.trust >= VICTORY.shadowTrust, text: `${Math.round(A.trust)} / ${VICTORY.shadowTrust}`, c: CHART.ALLIANCE },
        { label: L('Dluhopisy', "Bonds"), v: totalBonds(game) / VICTORY.shadowBonds, ok: totalBonds(game) >= VICTORY.shadowBonds, text: `${fmt(totalBonds(game))} / ${fmt(VICTORY.shadowBonds)}` },
      ],
    },
  ];
  const comp = [
    { k: L('Zlato', "Gold"), v: Math.max(0, game.gold), c: '#e8b04a' },
    { k: L('Dluhopisy', "Bonds"), v: bondValue(game), c: '#8f7bb8' },
    { k: L('Sklad', "Stock"), v: stockValue(game), c: '#1fc4ae' },
    { k: L('Suroviny', "Materials"), v: materialsValue(game), c: '#d2be96' },
  ];
  const compSum = comp.reduce((a, x) => a + x.v, 0) || 1;
  return (
    <div className="space-y-2">
      <div className="rounded border border-brass/40 bg-brass/5 p-1.5">
        <div className="flex items-baseline justify-between">
          <span className="text-[10px] uppercase tracking-wide text-brass">{L('Čisté jmění', "Net worth")}</span>
          <span className="font-display text-lg text-brass">{fmt(nw)} {GOLD}</span>
        </div>
        <div className="mt-1 flex h-3 w-full gap-[2px]">
          {comp
            .filter((x) => x.v > 0)
            .map((x) => (
              <div key={x.k} className="h-full first:rounded-l last:rounded-r" style={{ width: `${(x.v / compSum) * 100}%`, background: x.c }} title={`${x.k}: ${fmt(x.v)} ${GOLD}`} />
            ))}
        </div>
        <div className="mt-1 grid grid-cols-2 gap-x-2 text-[10px] tab:grid-cols-4">
          {comp.map((x) => (
            <span key={x.k} className="flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-sm" style={{ background: x.c }} />
              <span className="text-ash">{x.k}</span>
              <span className="ml-auto font-mono text-parchment">{fmt(x.v)}</span>
            </span>
          ))}
        </div>
      </div>
      <div className="rounded border border-slate-edge p-1.5">
        <div className="mb-0.5 text-[10px] uppercase tracking-wide text-ash">{L('Příjmy a výdaje · posledních 14 dní', "Income and expenses · last 14 days")}</div>
        <LedgerChart ledger={game.ledger} />
      </div>
      <div className="grid grid-cols-2 gap-1 text-[10px] tab:text-[11px]">
        <div className="col-span-2 flex justify-between px-1.5 text-ash">
          <span>{L('Denní fixní náklady (mzdy, nájem, stráže)', 'Daily fixed costs (wages, rent, guards)')}</span>
          <span className="font-mono text-empire">−{fmt(dailyWages(game))}</span>
        </div>
      </div>
      <div>
        <div className="mb-1 text-[10px] uppercase tracking-wide text-ash">{L('Cesty k vítězství', "Paths to victory")}</div>
        <div className="grid gap-1 sm:grid-cols-3">
          {goals.map((g) => (
            <GoalCard key={g.name} g={g} />
          ))}
        </div>
      </div>
      <DayBlock title={L(`Dnes (${game.day}. den)`, `Today (day ${game.day})`)} l={t} />
      <DayBlock title={L(`Včera (${y?.day ?? '-'}. den)`, `Yesterday (day ${y?.day ?? '-'})`)} l={y} />
    </div>
  );
}

const KINDS: { value: ChronicleKind | 'ALL'; label: string; icon: string; color: string }[] = [
  { value: 'ALL', label: L('Vše', "All"), icon: '✦', color: '#46d690' },
  { value: 'WAR', label: L('Válka', "War"), icon: '⚔', color: '#ef6a52' },
  { value: 'TRADE', label: L('Obchod', "Trade"), icon: '💰', color: '#ffcc4d' },
  { value: 'WORKSHOP', label: L('Dílna', "Workshop"), icon: '⚒', color: '#ff8f3a' },
  { value: 'INTRIGUE', label: L('Intriky', "Intrigue"), icon: '🕯', color: '#c08cff' },
  { value: 'EVENT', label: L('Události', "Events"), icon: '📜', color: '#6fa8d6' },
];
const TONE_COLOR = { good: '#3fd68f', bad: '#ff5f4f', warn: '#ffae3d', neutral: '' } as const;

function Chronicle({ game }: { game: GameState }) {
  const [kind, setKind] = useState<ChronicleKind | 'ALL'>('ALL');
  const entries = [...game.chronicle].reverse().filter((e) => kind === 'ALL' || e.kind === kind || (kind === 'TRADE' && e.kind === 'FINANCE'));
  const days: { day: number; items: typeof entries }[] = [];
  for (const e of entries) {
    const last = days[days.length - 1];
    if (last && last.day === e.day) last.items.push(e);
    else days.push({ day: e.day, items: [e] });
  }
  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-1">
        {KINDS.map((k) => {
          const on = kind === k.value;
          const n = k.value === 'ALL' ? game.chronicle.length : game.chronicle.filter((e) => e.kind === k.value || (k.value === 'TRADE' && e.kind === 'FINANCE')).length;
          return (
            <button
              type="button"
              key={k.value}
              onClick={() => setKind(k.value)}
              className="flex min-h-[30px] items-center gap-1 rounded-full border px-2.5 text-[10px] font-semibold tab:text-[11px]"
              style={on ? { borderColor: k.color, background: `${k.color}26`, color: k.color } : { borderColor: '#6b4e2c', color: `${k.color}bb` }}
            >
              <span>{k.icon}</span>
              {k.label}
              <span className="font-mono opacity-70">{n}</span>
            </button>
          );
        })}
      </div>
      {days.map((d) => (
        <section key={d.day} className="mb-2">
          <div className="mb-1 flex items-center gap-2">
            <span className="rounded-full bg-slate-raised px-2 py-0.5 font-mono text-[10px] font-semibold text-parchment ring-1 ring-slate-edge">{dayN(d.day)}</span>
            <span className="h-px flex-1 bg-slate-edge" />
          </div>
          <ul className="space-y-1">
            {d.items.map((e, i) => {
              const ks = KIND_STYLE[e.kind];
              const tc = (e.tone && TONE_COLOR[e.tone]) || ks.color;
              return (
                <li key={i} className="flex gap-1.5 rounded px-1.5 py-1 text-[10px] leading-snug tab:text-[11px]" style={{ boxShadow: `inset 3px 0 0 ${tc}`, background: `${tc}10` }}>
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded text-[11px]" style={{ background: `${ks.color}22`, color: ks.color }}>
                    {ks.icon}
                  </span>
                  <span className={cx(e.tone === 'good' ? 'text-[#a9e0cf]' : e.tone === 'bad' ? 'text-[#f3c0b8]' : e.tone === 'warn' ? 'text-[#f5cf9f]' : 'text-parchment/90')}>{e.text}</span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {!entries.length && <Empty>{L('Kronika mlčí.', "The chronicle is silent.")}</Empty>}
    </div>
  );
}

export function ManagementView() {
  const game = useGame((s) => s.game);
  const [tab, setTab] = useState<'staff' | 'ledger' | 'chronicle'>('staff');
  return (
    <div className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-1.5 p-1.5 tab:grid-cols-[minmax(0,45fr)_minmax(0,55fr)] tab:gap-2 tab:p-2">
      <Market game={game} />
      <Panel
        title={tab === 'staff' ? L('Personál', "Staff") : tab === 'ledger' ? L('Účetní rozvaha', "Balance sheet") : L('Kronika války', "War chronicle")}
        className="min-h-0"
        bodyClass="min-h-0 overflow-y-auto p-1.5 tab:p-2 [&>*]:min-h-full"
        right={
          <Seg
            className="!w-auto"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'staff', label: <span className="px-1">{L('Lidé', "People")}</span> },
              { value: 'ledger', label: <span className="px-1">{L('Rozvaha', "Balance")}</span> },
              { value: 'chronicle', label: <span className="px-1">{L('Kronika', "Chronicle")}</span> },
            ]}
          />
        }
      >
        {tab === 'staff' && <Staff game={game} />}
        {tab === 'ledger' && <Ledger game={game} />}
        {tab === 'chronicle' && <Chronicle game={game} />}
      </Panel>
    </div>
  );
}
