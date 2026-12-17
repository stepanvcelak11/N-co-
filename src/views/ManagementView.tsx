import { useState } from 'react';
import { CATALOG, RESOURCE_INFO, WORKSHOP_INFO } from '../engine/catalog';
import { LAST_STAND } from '../engine/espionage';
import { ECONOMY, SYMPATHY_NAME, TRAIT_INFO } from '../engine/economy';
import {
  VICTORY,
  bondValue,
  buildSite,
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
import { Btn, Empty, InfoTip, Meter, Panel, Pill, Seg, Sparkline, Tag, cx, fmt } from '../components/ui';
import { KIND_STYLE, RESOURCE_COLOR, STATUS, WORKSHOP_COLOR } from '../theme';
import { ledgerLook } from '../components/ledgerIcon';
import { SITES, SITE_MAX, siteHalted, siteLevel } from '../engine/sites';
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

/** Own material site for one resource: build / upgrade, output and upkeep. */
function SiteLine({ game, r }: { game: GameState; r: Resource }) {
  const run = useGame((s) => s.run);
  const def = SITES[r];
  const lvl = siteLevel(game, r);
  const halted = lvl > 0 && siteHalted(game, r);
  const next = lvl < SITE_MAX ? def.cost[lvl] : 0;
  const c = RESOURCE_COLOR[r];
  return (
    <div className="mt-1 flex flex-wrap items-center gap-1 rounded px-1 py-0.5 text-[10px]" style={{ background: lvl ? `${c}14` : 'transparent', boxShadow: lvl ? `inset 0 0 0 1px ${c}40` : undefined }} title={def.flavor}>
      <span aria-hidden>{def.icon}</span>
      <span className={cx('min-w-0 flex-1 truncate', lvl ? 'text-parchment' : 'text-ash')}>
        {def.name}
        {lvl > 0 && (
          <span className="ml-1 inline-flex gap-0.5 align-middle">
            {[1, 2, 3].map((l) => (
              <span key={l} className="inline-block h-1.5 w-1.5 rotate-45" style={{ background: l <= lvl ? c : '#2f3b55' }} />
            ))}
          </span>
        )}
      </span>
      {lvl > 0 && (halted ? <Pill kind="warn">{L('⛔ dnes stojí', "⛔ idle today")}</Pill> : <Pill color={c}>+{lvl * def.out}{L('/den', '/day')}</Pill>)}
      {lvl > 0 && <span className="font-mono text-ash">−{lvl * def.upkeep} {GOLD}</span>}
      {lvl < SITE_MAX && (
        <Btn small variant={lvl ? 'ghost' : 'alliance'} onClick={() => run((s) => buildSite(s, r), 'hammer')} disabled={game.gold < next} title={L(`${lvl ? 'Rozšířit' : 'Postavit'} za ${next} zl.: +${def.out}/den, údržba +${def.upkeep} zl./den`, `${lvl ? 'Expand' : 'Build'} for ${next} g: +${def.out}/day, upkeep +${def.upkeep} g/day`)}>
          {lvl ? '⇧' : L('🏭 Postavit', '🏭 Build')} {fmt(next)}
        </Btn>
      )}
    </div>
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
      <div data-tut="labourer" className="mb-1.5 flex items-center gap-2 rounded border border-dashed p-1.5 text-[10px] tab:text-[11px]" style={{ borderColor: `${accent}66`, background: `${accent}0d` }}>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded text-xl" style={{ background: `${accent}22` }} aria-hidden>
          🧺
        </span>
        <div className="min-w-0 flex-1 text-ash">
          <div className="font-semibold text-parchment">{L('Nádeník Vojta', "Vojta the labourer")}</div>
          {L('Každé ráno dokoupí suroviny podle vašeho seznamu. Nemusíte to řešit sami.', "Every morning he buys materials from your list. You don't have to deal with it yourself.")}
        </div>
        <Btn small variant="alliance" onClick={() => run((s) => hireLabourer(s), 'coins')} title={L(`Mzda ${LABOURER_WAGE} zl. denně`, `Wage ${LABOURER_WAGE} g a day`)}>
          {L('Najmout', 'Hire')} · {LABOURER_WAGE}{L('/den', '/day')}
        </Btn>
      </div>
    );
  }
  const set = (patch: Parameters<typeof configureLabourer>[1]) => run((s) => configureLabourer(s, patch));
  const suggest = () => set({ targets: suggestTargets(game, (ws) => capacityOf(game, ws)) });
  const last = l.last;
  const spent = last ? last.bought.reduce((a, b) => a + b.cost, 0) : 0;
  return (
    <div data-tut="labourer" className="mb-1.5 space-y-1 rounded border p-1.5 text-[10px] tab:text-[11px]" style={{ borderColor: `${accent}66`, background: `${accent}0d`, boxShadow: `inset 3px 0 0 ${accent}` }}>
      <div className="flex items-center gap-1.5">
        <span className="text-base" aria-hidden>
          🧺
        </span>
        <span className="font-semibold text-parchment">{L('Nádeník Vojta', "Vojta the labourer")}</span>
        <Pill kind="muted">{LABOURER_WAGE} {L('zl./den', 'g/day')}</Pill>
        <button type="button" className="ml-auto px-1 text-ash hover:text-empire" onClick={() => run((s) => dismissLabourer(s))} title={L("Propustit nádeníka", "Dismiss the labourer")}>
          {L('Propustit', "Dismiss")}
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-ash" title={L("Pod tuto částku nádeník nenakupuje", "The labourer won't buy below this amount")}>
          {L('Rezerva', "Reserve")}
        </span>
        <Stepper label={L("Rezerva", "Reserve")} value={l.reserve} step={100} max={20000} onChange={(v) => set({ reserve: v })} color="#ffcc4d" />
        <button
          type="button"
          role="switch"
          aria-checked={l.cheapOnly}
          onClick={() => set({ cheapOnly: !l.cheapOnly })}
          className="flex items-center gap-1 rounded border border-slate-edge px-1.5 py-1 hover:border-brass/50"
          title={L(`Vynechá surovinu, která je o víc než ${Math.round((CHEAP_LIMIT - 1) * 100)} % dražší než obvykle`, `Skips a material that is more than ${Math.round((CHEAP_LIMIT - 1) * 100)} % dearer than usual`)}
        >
          <span className={cx('relative h-4 w-7 shrink-0 rounded-full transition-colors', l.cheapOnly ? 'bg-[#3fd68f]' : 'bg-[#3a3f4b]')}>
            <span className={cx('absolute top-0.5 h-3 w-3 rounded-full bg-parchment transition-[left]', l.cheapOnly ? 'left-[14px]' : 'left-0.5')} />
          </span>
          {L('jen levně', "only cheap")}
        </button>
        <Btn small onClick={suggest} title={L("Cíle podle receptů, které umíte: jedna plná dávka pro každou otevřenou dílnu", "Targets from the recipes you know: one full batch for each open workshop")}>
          {L('✨ Navrhnout cíle', "✨ Suggest targets")}
        </Btn>
      </div>
      <p className="text-ash">{L('Cíl skladu nastavíte u každé suroviny níže (🧺). Ráno dokoupí rozdíl.', 'Set the stock target for each material below (🧺). In the morning he buys the difference.')}</p>
      {last && (
        <p className={cx('rounded bg-[#0c1019] px-1.5 py-1', last.bought.length ? 'text-parchment' : 'text-ash')}>
          <span className="text-ash">{L('Den', 'Day')} {last.day}: </span>
          {last.bought.length ? last.bought.map((b) => `${RESOURCE_INFO[b.res].name} ×${b.qty}`).join(', ') + L(` za ${fmt(spent)} zl.`, ` for ${fmt(spent)} g.`) : L('nic nekupoval.', 'bought nothing.')}
          {last.skipped.length > 0 && <span style={{ color: STATUS.warn }}> Vynechal: {last.skipped.join(', ')}.</span>}
        </p>
      )}
    </div>
  );
}

function Market({ game }: { game: GameState }) {
  const run = useGame((s) => s.run);
  return (
    <Panel icon="⚖️" title={L("Komoditní trh", "Commodity market")} right={game.day < game.marketBlockedUntil ? <Tag color="#f08a24">{L('cizinecká přirážka', "foreigner's surcharge")}</Tag> : undefined} className="min-h-0" bodyClass="min-h-0 overflow-y-auto p-1.5 tab:p-2">
      <LabourerCard game={game} />
      <ul data-tut="market" className="space-y-1.5">
        {RESOURCES.map((r) => {
          const info = RESOURCE_INFO[r];
          const hist = [...game.priceHistory[r]].slice(-10);
          const prev = hist[hist.length - 2] ?? info.basePrice;
          const change = ((game.prices[r] - prev) / prev) * 100;
          const vsBase = game.prices[r] / info.basePrice;
          return (
            <li key={r} className="rounded border border-slate-edge bg-slate-raised/40 p-1.5" style={{ boxShadow: `inset 3px 0 0 ${RESOURCE_COLOR[r]}` }}>
              <div className="flex items-center gap-1.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded" style={{ background: `${RESOURCE_COLOR[r]}22` }}>
                  <ResourceIcon id={r} size={26} />
                </span>
                <span className="w-14 text-[11px] font-semibold tab:w-16 tab:text-xs" style={{ color: RESOURCE_COLOR[r] }}>
                  {info.name}
                </span>
                <span className="flex items-center gap-0.5 font-mono text-xs font-semibold text-parchment tab:text-sm">
                  <Coin size={12} />
                  {game.prices[r]}
                </span>
                <Pill kind={change > 0.5 ? 'bad' : change < -0.5 ? 'good' : 'muted'} title={L("Změna ceny od včerejška", "Price change since yesterday")}>
                  {change > 0.5 ? '▲' : change < -0.5 ? '▼' : '•'}
                  {Math.abs(change).toFixed(0)}%
                </Pill>
                {vsBase > 1.3 && <Pill kind="warn" title={L("Výrazně nad běžnou cenou", "Well above the usual price")}>{L('drahé', "dear")}</Pill>}
                {vsBase < 0.9 && <Pill kind="good" title={L("Pod běžnou cenou", "Below the usual price")}>{L('levné', "cheap")}</Pill>}
                <span className="ml-auto">
                  <Sparkline data={hist} width={96} height={24} color={RESOURCE_COLOR[r]} />
                </span>
              </div>
              <div className="mt-1 flex items-center gap-1">
                <span className="mr-auto flex items-center gap-1.5 text-[10px] text-ash" title={L("Zásoba ve skladu", "Stock in the warehouse")}>
                  {L('sklad', 'stock')}
                  <span className="relative h-2 w-14 overflow-hidden rounded-full tab:w-20" style={{ background: `${RESOURCE_COLOR[r]}22` }}>
                    <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(100, (game.materials[r] / 30) * 100)}%`, background: game.materials[r] < 3 ? '#ffae3d' : RESOURCE_COLOR[r] }} />
                  </span>
                  <span className="font-mono font-semibold text-parchment">{game.materials[r]}</span>
                </span>
                {game.labourer?.hired && (
                  <span className="mr-1 flex items-center gap-0.5" title={L(`Nádeník drží ve skladu aspoň tolik ${info.name.toLowerCase()}`, `The labourer keeps at least this much ${info.name.toLowerCase()} in stock`)}>
                    <span aria-hidden>🧺</span>
                    <Stepper
                      label={L(`Cíl ${info.name}`, `Target ${info.name}`)}
                      value={game.labourer.targets[r]}
                      onChange={(v) => run((s) => configureLabourer(s, { targets: { [r]: v } }))}
                      color={game.labourer.targets[r] > 0 ? RESOURCE_COLOR[r] : '#9ba4b8'}
                    />
                  </span>
                )}
                {[1, 5, 10].map((n) => (
                  <Btn key={n} small variant="alliance" onClick={() => run((s) => buyMaterial(s, r, n), 'coins')} disabled={game.gold < game.prices[r] * n} title={L(`Koupit ${n} ks za ~${fmt(game.prices[r] * n)} zl.`, `Buy ${n} pcs for ~${fmt(game.prices[r] * n)} g`)}>
                    +{n}
                  </Btn>
                ))}
                <Btn small variant="danger" onClick={() => run((s) => sellMaterial(s, r, Math.min(5, s.materials[r])), 'coins')} disabled={game.materials[r] <= 0} title={L(`Výkup za ${Math.round(ECONOMY.sellBackRatio * 100)} % ceny`, `Buy-back at ${Math.round(ECONOMY.sellBackRatio * 100)} % of the price`)}>
                  −5
                </Btn>
              </div>
              <SiteLine game={game} r={r} />
            </li>
          );
        })}
      </ul>
      <p className="mt-1.5 text-[10px] leading-snug text-ash">
        {L(
          `Vlastní zdroj (🏭) vyrábí surovinu každé ráno sám, za malou denní údržbu; přehled je v sekci Město. Když se bojuje poblíž, ten den stojí. Cena = základ × kontrola dolů/pánví × válečná poptávka × výkyvy. Velké nákupy zvedají cenu (tlak trhu slábne každý den). Výkup za ${Math.round(ECONOMY.sellBackRatio * 100)} %.`,
          `An own site (🏭) produces material every morning by itself, for a small daily upkeep; the overview is in the Town section. When there is fighting nearby, it stops that day. Price = base × control of mines/basins × war demand × swings. Large purchases raise the price (market pressure eases every day). Buy-back at ${Math.round(ECONOMY.sellBackRatio * 100)} %.`,
        )}
      </p>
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
  return (
    <li className="rounded border border-slate-edge bg-slate-raised/40 p-1.5 text-[11px]" style={{ boxShadow: `inset 3px 0 0 ${wc}` }}>
      <div className="flex items-center gap-1.5 pl-1">
        <div className="relative shrink-0">
          <MasterAvatar m={m} size={38} />
          <span className="absolute -bottom-1 -right-1 grid h-4 w-4 place-items-center rounded-full border border-coal" style={{ background: wc }}>
            <WorkshopIcon id={m.specialty} size={11} />
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <span className="truncate font-semibold text-parchment">{m.name}</span>
            <span className="shrink-0 text-[10px]" style={{ color: wc }}>
              · {WORKSHOP_INFO[m.specialty].name}
            </span>
          </div>
          <p className="truncate text-[10px] italic text-ash">{m.bio}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-0.5">
          <Pill color={sympColor} title={L("Sympatie mistra — sabotáž této strany mu bere loajalitu", "The master's sympathy — sabotaging this side costs loyalty")}>
            {m.sympathy === 'NEUTRAL' ? '◯' : '⚑'} {SYMPATHY_NAME[m.sympathy]}
          </Pill>
          <Pill color="#e8b04a" title={TRAIT_INFO[m.trait].desc}>
            ✦ {TRAIT_INFO[m.trait].name}
          </Pill>
        </div>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1 pl-1">
        <Pill color="#ffcc4d" title={L("Denní mzda", "Daily wage")}>
          <Coin size={9} /> {m.dailyWage}{L('/den', '/day')}
        </Pill>
        <Pill kind="info" title={L("Šance zkrátit výrobu o den", "Chance to cut production by a day")}>
          ⚡ +{Math.round(m.speedBonus * 100)} %
        </Pill>
        {hired && m.loyalty < 25 && (
          <Pill kind="bad" solid title={L("Pod 15 loajality mistr uteče a prozradí vás", "Below 15 loyalty the master flees and gives you away")}>
            {L('⚠ hrozí útěk', "⚠ about to flee")}
          </Pill>
        )}
        <div className="min-w-[110px] flex-1">
          <Meter value={m.loyalty} color={lc} label={L("Loajalita", "Loyalty")} right={Math.round(m.loyalty)} thin />
        </div>
      </div>
      <div className="mt-1 flex gap-1 pl-1">
        {hired ? (
          <>
            <Btn small variant="brass" onClick={() => run((s) => payBonus(s, m.id), 'coins')} disabled={game.gold < 150}>
              {L('🎁 Prémie 150 zl.', "🎁 Bonus 150 g")}
            </Btn>
            <Btn small variant="danger" onClick={() => run((s) => dismissMaster(s, m.id))}>
              {L('Propustit', "Dismiss")}
            </Btn>
          </>
        ) : (
          (() => {
            const researching = !!game.tech?.researching && CATALOG[game.tech.researching.item].workshop === m.specialty;
            const closed = !workshopOpen(game, m.specialty) && !researching;
            return (
              <Btn
                small
                variant="brass"
                onClick={() => run((s) => hireMaster(s, m.id), 'hammer')}
                disabled={slotTaken || closed || game.gold < m.dailyWage * 3}
                title={closed ? L('Dílna je zavřená. Otevře ji první recept z Rýsovny (Manufaktura › Vývoj).', "The workshop is closed. Its first recipe from the drafting room opens it (Manufactory › Research).") : researching && !workshopOpen(game, m.specialty) ? L('Dílna se právě vyvíjí. Mistr zkrátí vývoj o den.', "The workshop is being researched right now. A master shortens research by a day.") : undefined}
              >
                {slotTaken ? L(`${WORKSHOP_INFO[m.specialty].name} obsazena`, `${WORKSHOP_INFO[m.specialty].name} taken`) : closed ? L(`🔒 ${WORKSHOP_INFO[m.specialty].name} zavřená`, `🔒 ${WORKSHOP_INFO[m.specialty].name} closed`) : L(`🤝 Najmout (nástupné ${m.dailyWage * 3})`, `🤝 Hire (signing fee ${m.dailyWage * 3})`)}
              </Btn>
            );
          })()
        )}
      </div>
    </li>
  );
}

/** One tile per workshop: who runs it, or an empty dashed slot. */
function MasterSlots({ game }: { game: GameState }) {
  return (
    <div className="grid grid-cols-4 gap-1">
      {(Object.keys(WORKSHOP_INFO) as WorkshopId[]).map((id) => {
        const wc = WORKSHOP_COLOR[id];
        const m = game.masters.find((x) => x.id === game.workshops[id].masterId);
        return (
          <div
            key={id}
            className={cx('flex flex-col items-center gap-0.5 rounded p-1 text-center', !m && 'border border-dashed')}
            style={m ? { background: `${wc}1a`, boxShadow: `inset 0 2px 0 ${wc}` } : { borderColor: `${wc}66` }}
            title={m ? `${m.name} — ${WORKSHOP_INFO[id].name}` : L(`${WORKSHOP_INFO[id].name}: bez mistra`, `${WORKSHOP_INFO[id].name}: no master`)}
          >
            <div className="flex items-center gap-1 text-[10px] font-semibold" style={{ color: wc }}>
              <WorkshopIcon id={id} size={12} />
              <span className="truncate">{WORKSHOP_INFO[id].name}</span>
            </div>
            {m ? (
              <>
                <MasterAvatar m={m} size={30} />
                <div className="w-full truncate text-[10px] text-parchment">{m.name.split(' ')[0]}</div>
                <div className="h-1 w-full overflow-hidden rounded-full bg-[#0a0c0f]">
                  <div className="h-full" style={{ width: `${m.loyalty}%`, background: loyaltyColor(m.loyalty) }} />
                </div>
              </>
            ) : (
              <>
                <div className="grid h-[30px] w-[30px] place-items-center rounded-full border border-dashed text-sm" style={{ borderColor: `${wc}66`, color: `${wc}aa` }}>
                  +
                </div>
                <div className="text-[10px] text-ash">{L('volné místo', "vacant")}</div>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

function StaffHead({ icon, color, children }: { icon: string; color: string; children: React.ReactNode }) {
  return (
    <div className="mb-1 flex items-center gap-1.5 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider" style={{ color, background: `linear-gradient(90deg, ${color}22, transparent)` }}>
      <span aria-hidden>{icon}</span>
      {children}
    </div>
  );
}

function Guards({ game }: { game: GameState }) {
  const run = useGame((s) => s.run);
  const g = game.guards;
  const c = '#7fa8e0';
  const perks: [string, string, boolean][] = [
    ['🌙', L('Noční zloději: s 1 strážným ukradnou polovinu, se 2 a víc se neodváží.', "Night thieves: with 1 guard they steal half, with 2 or more they don't dare."), g >= 2],
    ['🔥', L('Požár skladu: se 2 a víc strážemi pomohou hasit a shoří jen polovina šarže.', "Warehouse fire: with 2 or more guards they help put it out and only half the batch burns."), g >= 2],
    ['⚔', L(`Poslední vzdor: každý strážný brání dílnu silou ${LAST_STAND.guardPower} (mistr ${LAST_STAND.masterPower}).`, `Last stand: each guard defends the workshop with strength ${LAST_STAND.guardPower} (master ${LAST_STAND.masterPower}).`), g >= 1],
  ];
  return (
    <div>
      <StaffHead icon="🛡" color={c}>
        {L('Stráž dílny', 'Workshop guard')} · {g} × {ECONOMY.guardWage} {L('zl./den', 'g/day')}
      </StaffHead>
      <div className="rounded border border-slate-edge bg-slate-raised/40 p-1.5 text-[10px] tab:text-[11px]" style={{ boxShadow: `inset 3px 0 0 ${c}` }}>
        <div className="flex items-center gap-1.5">
          <span className="flex gap-0.5" aria-label={L(`${g} stráží`, `${g} guards`)}>
            {Array.from({ length: 6 }, (_, i) => (
              <span key={i} className={cx('text-base', i >= g && 'opacity-20 grayscale')} aria-hidden>
                🛡
              </span>
            ))}
          </span>
          <span className="ml-auto flex gap-1">
            <Btn small onClick={() => run((s) => dismissGuard(s))} disabled={g <= 0}>
              −1
            </Btn>
            <Btn small variant="alliance" onClick={() => run((s) => hireGuard(s), 'coins')} disabled={g >= 6 || game.gold < GUARD_HIRE} title={L(`Závdavek ${GUARD_HIRE} zl., pak ${ECONOMY.guardWage} zl./den`, `Advance ${GUARD_HIRE} g, then ${ECONOMY.guardWage} g/day`)}>
              +1 · {GUARD_HIRE} {GOLD}
            </Btn>
          </span>
        </div>
        <ul className="mt-1 space-y-0.5">
          {perks.map(([icon, text, on]) => (
            <li key={icon} className="flex gap-1.5" style={{ color: on ? '#cfe3d6' : '#9ba4b8' }}>
              <span aria-hidden>{icon}</span>
              <span className="flex-1">{text}</span>
              <span style={{ color: on ? STATUS.good : STATUS.muted }}>{on ? '✓' : '—'}</span>
            </li>
          ))}
        </ul>
        <div className="mt-1 text-[10px] text-ash">{L('K čemu to je', 'What it is for')}<InfoTip>{L('Stráž se hodí hlavně, když máte plný sklad nebo vysoké podezření (hrozí obléhání dílny). Jinak je to jen mzda navíc.', 'Guards pay off mainly when your warehouse is full or suspicion is high (a siege of the workshop looms). Otherwise they are just extra wages.')}</InfoTip></div>
      </div>
    </div>
  );
}

function Staff({ game }: { game: GameState }) {
  const wages = game.masters.reduce((a, m) => a + m.dailyWage, 0);
  return (
    <div data-tut="staff" className="space-y-2">
      <div>
        <StaffHead icon="🏭" color="#46d690">
          {L('Obsazení dílen', 'Workshop staffing')} ({game.masters.length}/4) · {L('mzdy mistrů', 'master wages')} {wages} {L('zl./den', 'g/day')}
        </StaffHead>
        <MasterSlots game={game} />
      </div>
      <div>
        <StaffHead icon="👷" color="#ff8f3a">{L('Vaši mistři', "Your masters")}</StaffHead>
        {game.masters.length ? <ul className="space-y-1">{game.masters.map((m) => <MasterRow key={m.id} m={m} hired game={game} />)}</ul> : <Empty>{L('Žádní mistři — najměte je v hostinci níže.', "No masters — hire them in the tavern below.")}</Empty>}
      </div>
      <div>
        <StaffHead icon="🍺" color="#e8b04a">{L('Hostinec U Rezavé podkovy — uchazeči', "The Rusty Horseshoe tavern — applicants")}</StaffHead>
        {game.masterPool.length ? <ul className="space-y-1">{game.masterPool.map((m) => <MasterRow key={m.id} m={m} hired={false} game={game} />)}</ul> : <Empty>{L('Nikdo nečeká.', "Nobody is waiting.")}</Empty>}
      </div>
      <Guards game={game} />
      <div className="mt-1 text-[10px] text-ash">{L('K čemu to je', 'What it is for')}<InfoTip>{L('Mistr dává šanci zkrátit výrobu o den a v Rýsovně zkrátí vývoj receptů své dílny. Sabotáž pro stranu, se kterou sympatizuje, mu bere 20 loajality; pod 15 uteče a prozradí vás (+30 podezření).', 'A master gives a chance to cut production by a day and shortens recipe research for their workshop. Sabotage for a side they sympathise with costs 20 loyalty; below 15 they flee and give you away (+30 suspicion).')}</InfoTip></div>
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
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#0a0c0f]" title={L(`Nejslabší podmínka: ${Math.round(overall * 100)} %`, `Weakest condition: ${Math.round(overall * 100)} %`)}>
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
              <span className="shrink-0 font-mono" style={{ color: c.ok ? STATUS.good : '#9ba4b8' }}>
                {c.text}
              </span>
            </div>
            <div className="ml-4 mt-px h-1 overflow-hidden rounded-full bg-[#0a0c0f]">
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
                <span className="hidden h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-[#0a0c0f] sm:block">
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
    { k: L('Suroviny', "Materials"), v: materialsValue(game), c: '#9ba4b8' },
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
  { value: 'EVENT', label: L('Události', "Events"), icon: '📜', color: '#4fb3ff' },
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
              style={on ? { borderColor: k.color, background: `${k.color}26`, color: k.color } : { borderColor: '#2f3b55', color: `${k.color}bb` }}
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
    <div className="grid h-full min-h-0 grid-cols-2 gap-1.5 p-1.5 tab:grid-cols-[45fr_55fr] tab:gap-2 tab:p-2">
      <Market game={game} />
      <Panel
        title={tab === 'staff' ? L('Personál', "Staff") : tab === 'ledger' ? L('Účetní rozvaha', "Balance sheet") : L('Kronika války', "War chronicle")}
        className="min-h-0"
        bodyClass="min-h-0 overflow-y-auto p-1.5 tab:p-2"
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
